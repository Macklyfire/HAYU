/**
 * Dynamically linked multi-sheet Excel workbook export (SheetJS / `xlsx`).
 *
 * Builds `<Project_Code>_Estimate_Workbook.xlsx` with six interconnected
 * worksheets whose cells carry LIVE Excel formulas (cross-sheet references,
 * SUM / SUMIF / PRODUCT / ROUND / MIN / MAX) instead of flat values:
 *
 *   1. Summary            — project metadata + letterhead + financial summary
 *                           linked to the AoC totals + signature blocks.
 *   2. District_Rates     — every manpower / material / equipment rate used
 *                           (Unit, Rate, Is_Vatable) — the single source the
 *                           Rate_Analysis sheet prices against.
 *   3. Rate_Analysis      — norm-by-norm breakdown: resource amount
 *                           `=Coeff * District_Rates!D<row>`, Sub-Total
 *                           `=SUM(...)`, Contractor Overhead
 *                           `=ROUND(SubTotal * 0.15, 2)` (contract) or `0`
 *                           (user_committee), Final Approved Unit Rate
 *                           `=ROUND((SubTotal + Overhead) / BaseQty, 2)`.
 *   4. Quantity_Estimate  — No × L × B × H measurement grid; every row qty is
 *                           `=ROUND(No * IF(L="",1,L) * IF(B="",1,B) *
 *                           IF(H="",1,H), 3)` (negative No = deduction) and
 *                           section sub-totals are `=SUM(...)`.
 *   5. AoC                — Abstract & Summary of Cost: Quantity via
 *                           `=SUMIF(Quantity_Estimate!$B$8:$B$500, B8,
 *                           Quantity_Estimate!$I$8:$I$500)`, Rate linked to
 *                           the Rate_Analysis final-rate cell, Amount
 *                           `=ROUND(Qty * Rate, 2)`, Direct Cost Sub-Total
 *                           `=SUM(...)`, VAT 13% per execution mode, and for
 *                           user_committee the live Municipality Grant
 *                           `=MIN(GrandTotal, AllocatedBudget)` /
 *                           Public Contribution (जनसहभागिता)
 *                           `=MAX(0, GrandTotal - AllocatedBudget)` split.
 *   6. BoQ                — Bill of Quantities with full WH-question
 *                           technical descriptions + `[Norms: …, Spec: …]`,
 *                           quantities linked to AoC cells, and (contract
 *                           mode) an editable Contractor Quoted Rate column
 *                           with `=ROUND(Qty * QuotedRate, 2)`.
 *
 * Mode rules are preserved exactly:
 *   - user_committee → pure Nepali headers/labels, 0% overhead, 13% VAT only
 *     on `isVatable === true` materials, auto जनसहभागिता split.
 *   - contract       → pure English headers/labels, 15% overhead, full 13%
 *     VAT, editable Contractor Quoted Rates.
 *
 * This module is a pure presentation layer: it only READS the workspace /
 * master data handed to it and never writes `workspace_state` or
 * `master_settings`.
 */

import * as XLSX from "xlsx";
import {
  AOC_HEADS,
  classifyAocHead,
  type AocSettings,
  type CrossSectionData,
  type ExecutionMode,
  type MeasureRow,
} from "@/lib/estimate";
import { normalizeLetterhead, type LetterheadSettings } from "@/lib/letterhead";
import { letterheadLinesFromMunicipality, type MunicipalityProfile } from "@/lib/municipality";
import { generateSmartItemDescription, smartSpecItemKey, type SmartSpecInput } from "@/lib/smartSpec";

/* ------------------------------------------------------------------ */
/* Input shapes (structural — mirrors Index.tsx state, no page import) */
/* ------------------------------------------------------------------ */

export type WorkbookRateItem = {
  key: string;
  category: "material" | "labour" | "equipment";
  name_ne: string;
  name_en: string;
  unit: string;
  rate: number;
  isVatable: boolean;
};

export type WorkbookNorm = {
  id: string;
  sheet: 1 | 2;
  desc: string;
  unit: string;
  resources: Record<string, number>;
  nrmId?: string;
  dorCode?: string;
  nameNe?: string;
  /** DWRI/DOR/DUDBC authority + base quantity (optional, preserved when present). */
  authority?: string;
  baseQuantity?: number;
  outputUnit?: string;
};

export type WorkbookRow = {
  id: string;
  normId: string;
  quantity: number;
  sheet: 1 | 2;
};

export type WorkbookSignature = { name: string; designation: string; date: string };

export type WorkbookInput = {
  executionMode: ExecutionMode;
  /** Interface language — drives pure-language sheet headers. */
  language: "en" | "ne";
  project: {
    name: string;
    code: string;
    location: string;
    year: string;
    prepared: string;
    officeName: string;
    municipality: string;
    officeAddress: string;
    reportDate: string;
  };
  /** Allocated budget (NRs.) — the UC grant cap. */
  allocatedBudget: number;
  letterhead?: LetterheadSettings | null;
  municipality?: MunicipalityProfile | null;
  signatures: { prepared: WorkbookSignature; checked: WorkbookSignature; approved: WorkbookSignature };
  /** Master rate registry (effective rates + VAT flags). */
  rateRegistry: WorkbookRateItem[];
  /** Flat master rates map (fallback rate resolution). */
  rates: Record<string, number>;
  /** Per-row Tab 3 rate overrides (rowId → resourceKey → NRs.). */
  rateOverrides?: Record<string, Record<string, number>>;
  /** Resolve the effective master rate for a resource key (0 when unmapped). */
  resolveRate: (key: string) => number;
  /** True when the resource key carries a mapped master rate. */
  hasMappedRate: (key: string) => boolean;
  /** Display label for a resource key in the given language. */
  rateLabel: (key: string, lang: "en" | "ne") => string;
  /** Unit for a resource key. */
  rateUnit: (key: string) => string;
  /** Category of a resource key. */
  rateCategoryOf: (key: string) => "material" | "labour" | "equipment";
  /** VAT-applicable flag for a resource key. */
  isVatableOf: (key: string) => boolean;
  /** All norms in the project (building + road rows reference these). */
  norms: WorkbookNorm[];
  /** BOQ rows in display order (building first, then road). */
  rows: WorkbookRow[];
  /** Measurement sub-rows per BOQ row id. */
  measurements: Record<string, MeasureRow[]>;
  /** Road cross-section data per BOQ row id (Average End Area). */
  crossSections: Record<string, CrossSectionData>;
  /** AoC settings (contingency %, provisional sum, public contribution %). */
  aoc: AocSettings;
  /** Contractor quoted rates per BOQ row id (contract mode). */
  quotedRates: Record<string, number>;
  /** Engineer-edited BoQ/AoC descriptions keyed by smartSpecItemKey. */
  customDescriptions?: Record<string, string>;
  /** Smart-spec inputs per BOQ row id (WH-question description synthesis). */
  specInputs: Record<string, SmartSpecInput>;
  /** Amount-in-words helpers (English / Nepali). */
  amountInWordsEn: (n: number) => string;
  amountInWordsNe: (n: number) => string;
  /** Fee toggles (T&P / overhead / VAT) — mirrors the app engine. */
  fees: { tp: boolean; overhead: boolean; vat: boolean };
};

/* ------------------------------------------------------------------ */
/* Small helpers                                                       */
/* ------------------------------------------------------------------ */

const num = (v: unknown): number => {
  const n = Number(v);
  return Number.isFinite(n) ? n : 0;
};
const r2 = (v: number): number => Math.round((num(v) + Number.EPSILON) * 100) / 100;
const r3 = (v: number): number => Math.round((num(v) + Number.EPSILON) * 1000) / 1000;

/** Excel cell object carrying a live formula (SheetJS `{ f }` convention). */
type FCell = { f: string };
const F = (f: string): FCell => ({ f });

const MONEY_FMT = "#,##0.00";
const QTY_FMT = "#,##0.000";
const PCT_FMT = "0.00%";

/** Apply an accounting number format to a cell (formula or value). */
const fmtCell = (ws: XLSX.WorkSheet, ref: string, z: string): void => {
  const c = ws[ref];
  if (c) c.z = z;
};

/** A4 print setup: fit to 1 page wide, standard margins, repeating header rows. */
const setupPrint = (
  ws: XLSX.WorkSheet,
  opts: { orientation: "portrait" | "landscape"; fitToWidth?: number; fitToHeight?: number; repeatRows?: string },
): void => {
  ws["!pageSetup"] = {
    paperSize: 9, // A4
    orientation: opts.orientation,
    fitToWidth: opts.fitToWidth ?? 1,
    fitToHeight: opts.fitToHeight ?? 0,
  };
  ws["!margins"] = { left: 0.4, right: 0.4, top: 0.5, bottom: 0.5, header: 0.3, footer: 0.3 };
  ws["!printOptions"] = { horizontalCentered: true };
  if (opts.repeatRows) ws["!printTitleRows"] = opts.repeatRows;
};

/** Filename-safe slug for the project code / name. */
const slug = (s: string): string =>
  String(s ?? "")
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 60) || "project";

/* ------------------------------------------------------------------ */
/* Workbook builder                                                    */
/* ------------------------------------------------------------------ */

export const buildEstimateWorkbook = (input: WorkbookInput): XLSX.WorkBook => {
  const isUC = input.executionMode === "user_committee";
  const lang = input.language;
  const ne = lang === "ne";
  const cur = isUC ? "रु." : "NRs.";
  const num0 = (v: number): number => (num(v) === 0 ? 0 : num(v));

  /* ---- Letterhead lines (official, mode-pure) ---- */
  const lh = normalizeLetterhead(input.letterhead ?? undefined);
  const muniLines = letterheadLinesFromMunicipality(input.municipality ?? undefined);
  const lhLines = lh.enabled
    ? [lh.line1, lh.line2, lh.line3, lh.line4].map((s) => s.trim()).filter(Boolean)
    : [];
  const headerLines = lhLines.length ? lhLines : [muniLines.line1, muniLines.line2, muniLines.line3, muniLines.line4].filter(Boolean);

  /* ---- Norm lookup + effective per-row rates ---- */
  const normById = new Map<string, WorkbookNorm>();
  input.norms.forEach((n) => normById.set(n.id, n));
  const effRate = (rowId: string | undefined, key: string): number => {
    const ov = rowId ? input.rateOverrides?.[rowId]?.[key] : undefined;
    if (ov !== undefined) return num(ov);
    return num(input.resolveRate(key));
  };
  const unitCostOf = (norm: WorkbookNorm, rowId?: string): number =>
    Object.entries(norm.resources || {}).reduce((s, [k, v]) => s + num(v) * effRate(rowId, k), 0);

  /* ---- District_Rates: every resource used by the project norms ---- */
  const usedKeys = new Set<string>();
  input.rows.forEach((r) => {
    const n = normById.get(r.normId);
    if (n) Object.keys(n.resources || {}).forEach((k) => usedKeys.add(k));
  });
  const registryByKey = new Map<string, WorkbookRateItem>();
  input.rateRegistry.forEach((r) => registryByKey.set(r.key, r));
  const rateRowOf = new Map<string, number>(); // resource key -> District_Rates Excel row
  const drRows: Array<Array<string | number>> = [];
  const DR_HEADER_ROW = 7; // rows 1-6: letterhead/title/meta, row 7 = header
  let drRow = DR_HEADER_ROW + 1;
  const drPush = (key: string): void => {
    const item = registryByKey.get(key);
    const nameEn = item?.name_en || input.rateLabel(key, "en") || key;
    const nameNp = item?.name_ne || input.rateLabel(key, "ne") || key;
    const cat = item?.category || input.rateCategoryOf(key);
    const catLabel = isUC
      ? cat === "labour"
        ? "जनशक्ति"
        : cat === "equipment"
          ? "उपकरण"
          : "सामग्री"
      : cat === "labour"
        ? "Manpower"
        : cat === "equipment"
          ? "Equipment"
          : "Material";
    drRows.push([
      drRows.length + 1,
      isUC ? nameNp : nameEn,
      isUC ? nameEn : nameNp,
      num0(item?.rate ?? input.resolveRate(key)),
      item?.unit || input.rateUnit(key),
      catLabel,
      (item?.isVatable ?? input.isVatableOf(key)) ? "Yes" : "No",
      key,
    ]);
    rateRowOf.set(key, drRow);
    drRow += 1;
  };
  (["labour", "material", "equipment"] as const).forEach((cat) => {
    Array.from(usedKeys)
      .filter((k) => (registryByKey.get(k)?.category || input.rateCategoryOf(k)) === cat)
      .sort((a, b) => a.localeCompare(b))
      .forEach(drPush);
  });
  // Any used key whose category resolution missed the buckets above.
  Array.from(usedKeys)
    .filter((k) => !rateRowOf.has(k))
    .sort((a, b) => a.localeCompare(b))
    .forEach(drPush);
  const drFirstData = DR_HEADER_ROW + 1;
  const drLastData = drRow - 1;

  /* ---- Rate_Analysis blocks (one per BOQ row, in row order) ---- */
  type RaBlock = {
    rowId: string;
    norm: WorkbookNorm;
    firstResRow: number;
    lastResRow: number;
    subtotalRow: number;
    overheadRow: number;
    finalRow: number;
    baseQty: number;
    finalRate: number;
  };
  const raBlocks: RaBlock[] = [];
  const raRows: Array<Array<string | number | FCell>> = [];
  const RA_HEADER_ROW = 7;
  let raRow = RA_HEADER_ROW + 1;
  const raTitle = (n: WorkbookNorm): string =>
    isUC ? `दर विश्लेषण — ${n.desc}` : `Rate Analysis — ${n.desc}`;
  input.rows.forEach((row) => {
    const norm = normById.get(row.normId);
    if (!norm) return;
    const baseQty = num(norm.baseQuantity) > 0 ? num(norm.baseQuantity) : 1;
    raRows.push([raTitle(norm), norm.unit, `Base Qty: ${baseQty}`, "", "", "", ""]);
    raRow += 1;
    const firstResRow = raRow;
    Object.entries(norm.resources || {}).forEach(([k, coeff]) => {
      const dr = rateRowOf.get(k);
      const rateRef = dr ? `District_Rates!D${dr}` : "0";
      const amt: string | number | FCell = dr ? F(`ROUND(${num(coeff)}*${rateRef},2)`) : 0;
      raRows.push([
        input.rateLabel(k, lang),
        k,
        num(coeff),
        dr ? F(rateRef) : num0(effRate(row.id, k)),
        input.rateUnit(k),
        amt,
        input.rateCategoryOf(k) === "labour" ? (isUC ? "जनशक्ति" : "Manpower") : input.rateCategoryOf(k) === "equipment" ? (isUC ? "उपकरण" : "Equipment") : isUC ? "सामग्री" : "Material",
      ]);
      raRow += 1;
    });
    const lastResRow = raRow - 1;
    const subtotalRow = raRow;
    raRows.push([
      isUC ? "उप-जम्मा (स्रोत लागत)" : "Sub-Total (Resource Cost)",
      "",
      "",
      "",
      "",
      lastResRow >= firstResRow ? F(`SUM(F${firstResRow}:F${lastResRow})`) : 0,
      "",
    ]);
    raRow += 1;
    const overheadRow = raRow;
    const overheadFormula =
      !isUC && input.fees.overhead ? `ROUND(F${subtotalRow}*0.15,2)` : "0";
    raRows.push([
      isUC ? "ठेकेदार ओभरहेड (०%)" : "Contractor Overhead (15%)",
      "",
      "",
      "",
      "",
      F(overheadFormula),
      "",
    ]);
    raRow += 1;
    const finalRow = raRow;
    raRows.push([
      isUC ? "अन्तिम स्वीकृत एकाइ दर" : "Final Approved Unit Rate",
      "",
      baseQty,
      norm.unit,
      "",
      F(`ROUND((F${subtotalRow}+F${overheadRow})/C${finalRow},2)`),
      "",
    ]);
    raRow += 1;
    raRows.push([]);
    raRow += 1;
    raBlocks.push({
      rowId: row.id,
      norm,
      firstResRow,
      lastResRow,
      subtotalRow,
      overheadRow,
      finalRow,
      baseQty,
      finalRate: r2(unitCostOf(norm, row.id) * (isUC ? 1 : 1.15) / baseQty),
    });
  });
  const raBlockByRowId = new Map<string, RaBlock>();
  raBlocks.forEach((b) => raBlockByRowId.set(b.rowId, b));

  /* ---- Quantity_Estimate grid (No × L × B × H) ---- */
  const QE_HEADER_ROW = 7;
  const qeRows: Array<Array<string | number | FCell>> = [];
  const qeTotalCellByRowId = new Map<string, string>(); // rowId -> "I<row>" subtotal cell
  let qeRow = QE_HEADER_ROW + 1;
  input.rows.forEach((row, idx) => {
    const norm = normById.get(row.normId);
    const desc = norm?.desc || "";
    const unit = norm?.unit || "";
    const cs = input.crossSections[row.id];
    const hasCS = !!cs && Array.isArray(cs.rows) && cs.rows.length > 0;
    const meas = input.measurements[row.id] || [];
    if (hasCS) {
      // Cross-section linked volume: single row carrying the app-computed
      // linked quantity (Average End Area totals live in the app engine).
      const linkedQty = num(row.quantity);
      qeRows.push([idx + 1, desc, unit, isUC ? "सडक क्रस-सेक्सन (औसत अन्त क्षेत्रफल)" : "Road Cross-Section (Average End Area)", "", "", "", "", num0(linkedQty), ""]);
      qeTotalCellByRowId.set(row.id, `I${qeRow}`);
      qeRow += 1;
      return;
    }
    if (!meas.length) {
      qeRows.push([idx + 1, desc, unit, "", "", "", "", "", num0(row.quantity), ""]);
      qeTotalCellByRowId.set(row.id, `I${qeRow}`);
      qeRow += 1;
      return;
    }
    const firstRow = qeRow;
    meas.forEach((m, mi) => {
      const r = qeRow;
      const isRebar = !!m.rebar;
      const qtyFormula = isRebar
        ? `IF(OR(E${r}="",F${r}=""),0,ROUND(E${r}*F${r}*(G${r}^2/162)/1000,3))`
        : `ROUND(IF(E${r}="",1,E${r})*IF(F${r}="",1,F${r})*IF(G${r}="",1,G${r})*IF(H${r}="",1,H${r}),3)`;
      const signed = m.deduction ? `-${qtyFormula}` : qtyFormula;
      qeRows.push([
        mi === 0 ? idx + 1 : "",
        mi === 0 ? desc : "",
        mi === 0 ? unit : "",
        `${m.description || ""}${isRebar ? ` (Ø${num(m.dia) || 12}mm × ${num(m.bars)} bars × ${num(m.cutLength)} m)` : ""}`,
        isRebar ? "" : num(m.no) === 0 ? "" : num(m.no),
        isRebar ? "" : num(m.length) === 0 ? "" : num(m.length),
        isRebar ? num(m.dia) || 12 : num(m.breadth) === 0 ? "" : num(m.breadth),
        isRebar ? num(m.bars) : num(m.height) === 0 ? "" : num(m.height),
        F(signed),
        m.remarks || "",
      ]);
      qeRow += 1;
    });
    const lastRow = qeRow - 1;
    // Section sub-total on the last measurement row (column I).
    const last = qeRows[qeRows.length - 1];
    if (last) last[8] = F(`SUM(I${firstRow}:I${lastRow})`);
    qeTotalCellByRowId.set(row.id, `I${lastRow}`);
  });
  const qeLastData = qeRow - 1;

  /* ---- AoC lines: consolidated BOQ lines (desc + unit + rate) ---- */
  type AocLine = {
    desc: string;
    unit: string;
    rate: number;
    qty: number;
    amount: number;
    headId: number;
    sourceRowIds: string[];
    norm: WorkbookNorm | null;
  };
  const aocLineMap = new Map<string, AocLine>();
  input.rows.forEach((row) => {
    const norm = normById.get(row.normId);
    if (!norm) return;
    const block = raBlockByRowId.get(row.id);
    const rate = block ? block.finalRate : r2(unitCostOf(norm, row.id));
    const key = `${norm.desc.trim().toLowerCase()}|${norm.unit.trim().toLowerCase()}|${Math.round(rate * 100)}`;
    const existing = aocLineMap.get(key);
    if (existing) {
      existing.qty += num(row.quantity);
      existing.amount = r2(existing.qty * existing.rate);
      existing.sourceRowIds.push(row.id);
    } else {
      aocLineMap.set(key, {
        desc: norm.desc,
        unit: norm.unit,
        rate,
        qty: num(row.quantity),
        amount: r2(num(row.quantity) * rate),
        headId: classifyAocHead(norm.desc, norm.sheet),
        sourceRowIds: [row.id],
        norm,
      });
    }
  });
  const aocLines = Array.from(aocLineMap.values());
  const directCost = r2(aocLines.reduce((s, l) => s + l.amount, 0));

  /* Vatable material cost (UC VAT base) — live from District_Rates via
     Rate_Analysis resource amounts: Σ over vatable materials of
     coeff × rate × qty, computed here as the static seed for the
     AoC "Vatable Material Cost" helper cell. */
  const vatableMaterialCost = r2(
    input.rows.reduce((sum, row) => {
      const norm = normById.get(row.normId);
      if (!norm) return sum;
      return (
        sum +
        Object.entries(norm.resources || {}).reduce((s, [k, v]) => {
          if (input.rateCategoryOf(k) !== "material") return s;
          if (!input.isVatableOf(k)) return s;
          return s + num(v) * num(row.quantity) * effRate(row.id, k);
        }, 0)
      );
    }, 0),
  );
  const labourCost = r2(
    input.rows.reduce((sum, row) => {
      const norm = normById.get(row.normId);
      if (!norm) return sum;
      return (
        sum +
        Object.entries(norm.resources || {}).reduce((s, [k, v]) => {
          if (input.rateCategoryOf(k) !== "labour") return s;
          return s + num(v) * num(row.quantity) * effRate(row.id, k);
        }, 0)
      );
    }, 0),
  );

  /* ---- Assemble sheets ---- */
  const wb = XLSX.utils.book_new();
  const metaRows: Array<Array<string | number>> = [
    [isUC ? "आयोजनाको नाम" : "Project Name", input.project.name],
    [isUC ? "आयोजना कोड" : "Project Code", input.project.code],
    [isUC ? "वडा / स्थान" : "Ward / Location", input.project.location],
    [isUC ? "आर्थिक वर्ष" : "Fiscal Year", input.project.year],
    [isUC ? "कार्यान्वयन विधि" : "Execution Mode", isUC ? "उपभोक्ता समिति" : "Contract / Tender"],
    [isUC ? "तयार गर्ने" : "Prepared By", input.project.prepared],
    [isUC ? "मिति" : "Date", input.project.reportDate || new Date().toLocaleDateString("en-GB")],
  ];

  /* ================= 2. District_Rates ================= */
  const drTitle = isUC ? "जिल्ला दररेट — जनशक्ति, सामग्री तथा उपकरण" : "District Rates — Manpower, Materials & Equipment";
  const drSheet = XLSX.utils.aoa_to_sheet([
    ...headerLines.map((l) => [l]),
    [drTitle],
    ...metaRows.slice(0, 4),
    [],
    [
      isUC ? "क्र.सं." : "S.N.",
      isUC ? "विवरण" : "Description",
      isUC ? "विवरण (अङ्ग्रेजी)" : "Description (Nepali)",
      isUC ? "दर (रु.)" : "Rate (NRs.)",
      isUC ? "एकाइ" : "Unit",
      isUC ? "वर्ग" : "Category",
      isUC ? "भ्याट लाग्ने" : "Is_Vatable",
      isUC ? "कुञ्जी" : "Key",
    ],
    ...drRows,
  ]);
  drSheet["!cols"] = [{ wch: 7 }, { wch: 38 }, { wch: 38 }, { wch: 16 }, { wch: 10 }, { wch: 14 }, { wch: 12 }, { wch: 26 }];
  for (let r = drFirstData; r <= drLastData; r++) fmtCell(drSheet, `D${r}`, MONEY_FMT);
  setupPrint(drSheet, { orientation: "portrait", repeatRows: `${DR_HEADER_ROW}:${DR_HEADER_ROW}` });
  XLSX.utils.book_append_sheet(wb, drSheet, "District_Rates");

  /* ================= 3. Rate_Analysis ================= */
  const raTitleText = isUC ? "दर विश्लेषण" : "Rate Analysis";
  const raSheet = XLSX.utils.aoa_to_sheet([
    ...headerLines.map((l) => [l]),
    [raTitleText],
    ...metaRows.slice(0, 4),
    [],
    [
      isUC ? "स्रोत विवरण" : "Resource Description",
      isUC ? "कुञ्जी" : "Key",
      isUC ? "गुणाङ्क / आधार परिमाण" : "Coefficient / Base Qty",
      isUC ? "दर (रु.)" : "Rate (NRs.)",
      isUC ? "एकाइ" : "Unit",
      isUC ? "रकम (रु.)" : "Amount (NRs.)",
      isUC ? "वर्ग" : "Category",
    ],
    ...raRows,
  ]);
  raSheet["!cols"] = [{ wch: 46 }, { wch: 24 }, { wch: 20 }, { wch: 16 }, { wch: 10 }, { wch: 18 }, { wch: 14 }];
  raBlocks.forEach((b) => {
    for (let r = b.firstResRow; r <= b.lastResRow; r++) {
      fmtCell(raSheet, `C${r}`, "#,##0.0000");
      fmtCell(raSheet, `D${r}`, MONEY_FMT);
      fmtCell(raSheet, `F${r}`, MONEY_FMT);
    }
    fmtCell(raSheet, `F${b.subtotalRow}`, MONEY_FMT);
    fmtCell(raSheet, `F${b.overheadRow}`, MONEY_FMT);
    fmtCell(raSheet, `F${b.finalRow}`, MONEY_FMT);
  });
  setupPrint(raSheet, { orientation: "portrait", repeatRows: `${RA_HEADER_ROW}:${RA_HEADER_ROW}` });
  XLSX.utils.book_append_sheet(wb, raSheet, "Rate_Analysis");

  /* ================= 4. Quantity_Estimate ================= */
  const qeTitle = isUC ? "विस्तृत परिमाण अनुमान (नापी विवरण)" : "Detailed Quantity Estimate (Measurement Sheet)";
  const qeSheet = XLSX.utils.aoa_to_sheet([
    ...headerLines.map((l) => [l]),
    [qeTitle],
    ...metaRows.slice(0, 4),
    [],
    [
      isUC ? "क्र.सं." : "S.N.",
      isUC ? "नर्म्स नं. तथा कार्य विवरण" : "Norms No. & Work Description",
      isUC ? "एकाइ" : "Unit",
      isUC ? "उप-विवरण / स्थान" : "Sub-Description / Location",
      isUC ? "संख्या" : "No.",
      isUC ? "लम्बाइ (L)" : "Length (L)",
      isUC ? "चौडाइ (B)" : "Breadth (B)",
      isUC ? "उचाइ / गहिराइ (H)" : "Height / Depth (H)",
      isUC ? "परिमाण" : "Quantity",
      isUC ? "टिप्पणी" : "Remarks",
    ],
    ...qeRows,
  ]);
  qeSheet["!cols"] = [{ wch: 7 }, { wch: 44 }, { wch: 10 }, { wch: 36 }, { wch: 9 }, { wch: 12 }, { wch: 12 }, { wch: 16 }, { wch: 16 }, { wch: 26 }];
  for (let r = QE_HEADER_ROW + 1; r <= qeLastData; r++) {
    fmtCell(qeSheet, `E${r}`, QTY_FMT);
    fmtCell(qeSheet, `F${r}`, QTY_FMT);
    fmtCell(qeSheet, `G${r}`, QTY_FMT);
    fmtCell(qeSheet, `H${r}`, QTY_FMT);
    fmtCell(qeSheet, `I${r}`, QTY_FMT);
  }
  setupPrint(qeSheet, { orientation: "landscape", repeatRows: `${QE_HEADER_ROW}:${QE_HEADER_ROW}` });
  XLSX.utils.book_append_sheet(wb, qeSheet, "Quantity_Estimate");

  /* ================= 5. AoC ================= */
  const AOC_HEADER_ROW = 7;
  const aocFirstData = AOC_HEADER_ROW + 1;
  const aocRows: Array<Array<string | number | FCell>> = [];
  const aocRowByLine = new Map<AocLine, number>();
  let aocRow = aocFirstData;
  const qeRange = `Quantity_Estimate!$B$8:$B$500`;
  const qeQtyRange = `Quantity_Estimate!$I$8:$I$500`;
  aocLines.forEach((line) => {
    const block = raBlockByRowId.get(line.sourceRowIds[0]);
    const qtyFormula = F(`SUMIF(${qeRange},B${aocRow},${qeQtyRange})`);
    const rateFormula = block ? F(`'Rate_Analysis'!F${block.finalRow}`) : num0(line.rate);
    aocRows.push([
      aocRow - aocFirstData + 1,
      line.desc,
      line.unit,
      qtyFormula,
      rateFormula,
      F(`ROUND(D${aocRow}*E${aocRow},2)`),
    ]);
    aocRowByLine.set(line, aocRow);
    aocRow += 1;
  });
  const aocLastData = aocRow - 1;
  const aocDirectRow = aocRow;
  aocRows.push([
    "",
    isUC ? "प्रत्यक्ष लागत उप-जम्मा" : "Direct Cost Sub-Total",
    "",
    "",
    "",
    aocLastData >= aocFirstData ? F(`SUM(F${aocFirstData}:F${aocLastData})`) : 0,
  ]);
  aocRow += 1;
  const aocTpRow = aocRow;
  aocRows.push([
    "",
    isUC ? "औजार तथा उपकरण (श्रम लागतको ३%)" : "Tools & Plants (3% on Labour)",
    "",
    "",
    "",
    input.fees.tp ? F(`ROUND(${r2(labourCost)}*0.03,2)`) : 0,
  ]);
  aocRow += 1;
  const aocOhRow = aocRow;
  aocRows.push([
    "",
    isUC ? "ठेकेदार ओभरहेड (०%)" : "Contractor Overhead (15%)",
    "",
    "",
    "",
    !isUC && input.fees.overhead ? F(`ROUND((F${aocDirectRow}+F${aocTpRow})*0.15,2)`) : 0,
  ]);
  aocRow += 1;
  const aocContRow = aocRow;
  const contPct = num(input.aoc.contingencyPct);
  aocRows.push([
    "",
    isUC ? `भौतिक आकस्मिकता (${contPct}%)` : `Physical Contingency (${contPct}%)`,
    "",
    "",
    "",
    F(`ROUND((F${aocDirectRow}+F${aocTpRow}+F${aocOhRow})*${contPct}/100,2)`),
  ]);
  aocRow += 1;
  const aocPsRow = aocRow;
  aocRows.push([
    "",
    isUC
      ? `प्रावधान रकम (PS)${input.aoc.provisionalNote ? ` — ${input.aoc.provisionalNote}` : ""}`
      : `Provisional Sum (PS)${input.aoc.provisionalNote ? ` — ${input.aoc.provisionalNote}` : ""}`,
    "",
    "",
    "",
    num0(input.aoc.provisionalSum),
  ]);
  aocRow += 1;
  const aocVatBaseRow = aocRow;
  aocRows.push([
    "",
    isUC ? "भ्याट आधार (भ्याट लाग्ने सामग्री मात्र)" : "VAT Base",
    "",
    "",
    "",
    isUC
      ? F(`ROUND(${r2(vatableMaterialCost)}+F${aocTpRow},2)`)
      : F(`F${aocDirectRow}+F${aocTpRow}+F${aocOhRow}+F${aocContRow}+F${aocPsRow}`),
  ]);
  aocRow += 1;
  const aocVatRow = aocRow;
  aocRows.push([
    "",
    isUC ? "भ्याट (१३%)" : "VAT (13%)",
    "",
    "",
    "",
    input.fees.vat ? F(`ROUND(F${aocVatBaseRow}*0.13,2)`) : 0,
  ]);
  aocRow += 1;
  const aocGrandRow = aocRow;
  aocRows.push([
    "",
    isUC ? "कुल लागत (भ्याट सहित)" : "GRAND TOTAL COST",
    "",
    "",
    "",
    F(`F${aocDirectRow}+F${aocTpRow}+F${aocOhRow}+F${aocContRow}+F${aocPsRow}+F${aocVatRow}`),
  ]);
  aocRow += 1;
  let aocGrantRow = 0;
  let aocPublicRow = 0;
  let aocPublicPctRow = 0;
  let aocNetRow = 0;
  if (isUC) {
    aocGrantRow = aocRow;
    aocRows.push([
      "",
      "गाउँपालिका अनुदान",
      "",
      "",
      "",
      F(`MIN(F${aocGrandRow},${r2(input.allocatedBudget)})`),
    ]);
    aocRow += 1;
    aocPublicRow = aocRow;
    aocRows.push([
      "",
      "जनसहभागिता रकम",
      "",
      "",
      "",
      F(`MAX(0,F${aocGrandRow}-${r2(input.allocatedBudget)})`),
    ]);
    aocRow += 1;
    aocPublicPctRow = aocRow;
    aocRows.push([
      "",
      "जनसहभागिता प्रतिशत",
      "",
      "",
      "",
      F(`IF(F${aocGrandRow}=0,0,F${aocPublicRow}/F${aocGrandRow})`),
    ]);
    aocRow += 1;
    aocNetRow = aocRow;
    aocRows.push([
      "",
      "खुद गाउँपालिका भुक्तानी रकम",
      "",
      "",
      "",
      F(`F${aocGrantRow}`),
    ]);
    aocRow += 1;
  }
  const aocTitle = isUC ? "लागत सार-संक्षेप (AoC)" : "Abstract & Summary of Cost (AoC)";
  const aocSheet = XLSX.utils.aoa_to_sheet([
    ...headerLines.map((l) => [l]),
    [aocTitle],
    ...metaRows.slice(0, 5),
    [],
    [
      isUC ? "क्र.सं." : "S.N.",
      isUC ? "कार्य विवरण" : "Description of Work",
      isUC ? "एकाइ" : "Unit",
      isUC ? "परिमाण" : "Quantity",
      isUC ? "दर (रु.)" : "Rate (NRs.)",
      isUC ? "रकम (रु.)" : "Amount (NRs.)",
    ],
    ...aocRows,
  ]);
  aocSheet["!cols"] = [{ wch: 7 }, { wch: 58 }, { wch: 10 }, { wch: 16 }, { wch: 16 }, { wch: 20 }];
  for (let r = aocFirstData; r <= aocRow - 1; r++) {
    fmtCell(aocSheet, `D${r}`, QTY_FMT);
    fmtCell(aocSheet, `E${r}`, MONEY_FMT);
    fmtCell(aocSheet, `F${r}`, MONEY_FMT);
  }
  if (isUC && aocPublicPctRow) fmtCell(aocSheet, `F${aocPublicPctRow}`, PCT_FMT);
  setupPrint(aocSheet, { orientation: "portrait", repeatRows: `${AOC_HEADER_ROW}:${AOC_HEADER_ROW}` });
  XLSX.utils.book_append_sheet(wb, aocSheet, "AoC");

  /* ================= 6. BoQ ================= */
  const BOQ_HEADER_ROW = 7;
  const boqFirstData = BOQ_HEADER_ROW + 1;
  const boqRows: Array<Array<string | number | FCell>> = [];
  let boqRow = boqFirstData;
  aocLines.forEach((line, i) => {
    const aocExcelRow = aocRowByLine.get(line) || 0;
    const specInput = line.sourceRowIds[0] ? input.specInputs[line.sourceRowIds[0]] : undefined;
    const smartKey = smartSpecItemKey({ desc: line.desc, unit: line.unit, rate: line.rate });
    const custom = input.customDescriptions?.[smartKey];
    const fullDesc = custom
      ? custom
      : specInput
        ? generateSmartItemDescription(specInput, input.executionMode)
        : line.desc;
    const qtyCell: string | number | FCell = aocExcelRow ? F(`'AoC'!D${aocExcelRow}`) : num0(line.qty);
    if (isUC) {
      boqRows.push([i + 1, fullDesc, line.unit, qtyCell, F(`'AoC'!E${aocExcelRow}`), F(`ROUND(D${boqRow}*E${boqRow},2)`)]);
    } else {
      const quoted = num(input.quotedRates[line.sourceRowIds[0]]);
      const quotedCell: string | number = quoted > 0 ? quoted : num0(line.rate);
      boqRows.push([
        i + 1,
        fullDesc,
        line.unit,
        qtyCell,
        F(`'AoC'!E${aocExcelRow}`),
        quotedCell,
        F(`ROUND(D${boqRow}*F${boqRow},2)`),
      ]);
    }
    boqRow += 1;
  });
  const boqLastData = boqRow - 1;
  const boqSubtotalRow = boqRow;
  boqRows.push([
    "",
    isUC ? "प्रत्यक्ष लागत उप-जम्मा" : "Direct Cost Sub-Total",
    "",
    "",
    "",
    ...(isUC ? [F(`SUM(F${boqFirstData}:F${boqLastData})`)] : [F(`SUM(G${boqFirstData}:G${boqLastData})`)]),
  ]);
  boqRow += 1;
  const boqVatRow = boqRow;
  boqRows.push([
    "",
    isUC ? "भ्याट (१३%)" : "VAT (13%)",
    "",
    "",
    "",
    ...(isUC
      ? [F(`'AoC'!F${aocVatRow}`)]
      : [F(`ROUND(F${boqSubtotalRow}*0.13,2)`)]),
  ]);
  boqRow += 1;
  const boqGrandRow = boqRow;
  boqRows.push([
    "",
    isUC ? "कुल जम्मा" : "GRAND TOTAL",
    "",
    "",
    "",
    ...(isUC
      ? [F(`'AoC'!F${aocGrandRow}`)]
      : [F(`F${boqSubtotalRow}+F${boqVatRow}`)]),
  ]);
  boqRow += 1;
  if (!isUC) {
    boqRows.push([
      "",
      "Total Contract Agreement Amount (Qty × Quoted Rate)",
      "",
      "",
      "",
      F(`F${boqGrandRow}`),
    ]);
    boqRow += 1;
  }
  const boqTitle = isUC ? "परिमाण तथा दररेट विवरण (BoQ)" : "Bill of Quantities (BoQ)";
  const boqSheet = XLSX.utils.aoa_to_sheet([
    ...headerLines.map((l) => [l]),
    [boqTitle],
    ...metaRows.slice(0, 5),
    [],
    isUC
      ? [
          "क्र.सं.",
          "कार्य विवरण",
          "एकाइ",
          "परिमाण",
          "दर (रु.)",
          "रकम (रु.)",
        ]
      : [
          "S.N.",
          "Description of Work",
          "Unit",
          "Quantity",
          "Departmental Rate (NRs.)",
          "Contractor Quoted Rate (NRs.)",
          "Amount (NRs.)",
        ],
    ...boqRows,
  ]);
  boqSheet["!cols"] = isUC
    ? [{ wch: 7 }, { wch: 72 }, { wch: 10 }, { wch: 16 }, { wch: 16 }, { wch: 20 }]
    : [{ wch: 7 }, { wch: 64 }, { wch: 10 }, { wch: 16 }, { wch: 20 }, { wch: 22 }, { wch: 20 }];
  for (let r = boqFirstData; r <= boqRow - 1; r++) {
    fmtCell(boqSheet, `C${r}`, QTY_FMT);
    if (isUC) {
      fmtCell(boqSheet, `D${r}`, QTY_FMT);
      fmtCell(boqSheet, `E${r}`, MONEY_FMT);
      fmtCell(boqSheet, `F${r}`, MONEY_FMT);
    } else {
      fmtCell(boqSheet, `D${r}`, QTY_FMT);
      fmtCell(boqSheet, `E${r}`, MONEY_FMT);
      fmtCell(boqSheet, `F${r}`, MONEY_FMT);
      fmtCell(boqSheet, `G${r}`, MONEY_FMT);
    }
  }
  setupPrint(boqSheet, { orientation: "landscape", repeatRows: `${BOQ_HEADER_ROW}:${BOQ_HEADER_ROW}` });
  XLSX.utils.book_append_sheet(wb, boqSheet, "BoQ");

  /* ================= 1. Summary (built last, appended first) ================= */
  const sumTitle = isUC ? "आयोजना सारांश" : "Project Summary";
  const sig = input.signatures;
  const sumRows: Array<Array<string | number | FCell>> = [
    ...headerLines.map((l) => [l]),
    [sumTitle],
    ...metaRows,
    [],
    [isUC ? "वित्तीय सारांश" : "Financial Summary", "", isUC ? "रकम (रु.)" : "Amount (NRs.)"],
    [isUC ? "प्रत्यक्ष लागत" : "Direct Cost", "", F(`'AoC'!F${aocDirectRow}`)],
    [isUC ? "औजार तथा उपकरण" : "Tools & Plants", "", F(`'AoC'!F${aocTpRow}`)],
    [isUC ? "ठेकेदार ओभरहेड" : "Contractor Overhead", "", F(`'AoC'!F${aocOhRow}`)],
    [isUC ? `भौतिक आकस्मिकता (${contPct}%)` : `Physical Contingency (${contPct}%)`, "", F(`'AoC'!F${aocContRow}`)],
    [isUC ? "प्रावधान रकम (PS)" : "Provisional Sum (PS)", "", F(`'AoC'!F${aocPsRow}`)],
    [isUC ? "भ्याट (१३%)" : "VAT (13%)", "", F(`'AoC'!F${aocVatRow}`)],
    [isUC ? "कुल लागत" : "Grand Total", "", F(`'AoC'!F${aocGrandRow}`)],
  ];
  if (isUC) {
    sumRows.push(
      [isUC ? "विनियोजित बजेट" : "Allocated Budget", "", num0(input.allocatedBudget)],
      ["गाउँपालिका अनुदान", "", F(`'AoC'!F${aocGrantRow}`)],
      ["जनसहभागिता रकम", "", F(`'AoC'!F${aocPublicRow}`)],
      ["जनसहभागिता प्रतिशत", "", F(`'AoC'!F${aocPublicPctRow}`)],
      ["खुद गाउँपालिका भुक्तानी रकम", "", F(`'AoC'!F${aocNetRow}`)],
    );
  }
  sumRows.push(
    [],
    [isUC ? "रकम शब्दमा" : "Amount in Words", isUC ? input.amountInWordsNe(r2(directCost)) : input.amountInWordsEn(r2(directCost))],
    [],
    [isUC ? "हस्ताक्षर" : "Signatures"],
    [isUC ? "तयार गर्ने" : "Prepared By", sig.prepared.name, sig.prepared.designation, sig.prepared.date],
    [isUC ? "जाँच गर्ने" : "Checked By", sig.checked.name, sig.checked.designation, sig.checked.date],
    [isUC ? "स्वीकृत गर्ने" : "Approved By", sig.approved.name, sig.approved.designation, sig.approved.date],
  );
  const sumSheet = XLSX.utils.aoa_to_sheet(sumRows);
  sumSheet["!cols"] = [{ wch: 34 }, { wch: 34 }, { wch: 22 }, { wch: 18 }];
  // Money formats on the financial summary amount column (C).
  const sumFirstMoney = headerLines.length + 1 + metaRows.length + 2; // 1-based row of "Direct Cost"
  for (let r = sumFirstMoney; r <= sumFirstMoney + 6; r++) fmtCell(sumSheet, `C${r}`, MONEY_FMT);
  if (isUC) {
    fmtCell(sumSheet, `C${sumFirstMoney + 7}`, MONEY_FMT); // allocated budget
    fmtCell(sumSheet, `C${sumFirstMoney + 8}`, MONEY_FMT); // grant
    fmtCell(sumSheet, `C${sumFirstMoney + 9}`, MONEY_FMT); // public amount
    fmtCell(sumSheet, `C${sumFirstMoney + 10}`, PCT_FMT); // public %
    fmtCell(sumSheet, `C${sumFirstMoney + 11}`, MONEY_FMT); // net payable
  }
  setupPrint(sumSheet, { orientation: "portrait" });
  // Insert Summary as the FIRST sheet while keeping the append order above.
  wb.SheetNames.unshift("Summary");
  wb.Sheets["Summary"] = sumSheet;

  return wb;
};

/** Build and download `<Project_Code>_Estimate_Workbook.xlsx`. */
export const downloadEstimateWorkbook = (input: WorkbookInput): string => {
  const wb = buildEstimateWorkbook(input);
  const code = slug(input.project.code || input.project.name || "estimate");
  const fileName = `${code}_Estimate_Workbook.xlsx`;
  XLSX.writeFile(wb, fileName);
  return fileName;
};
