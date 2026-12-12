/**
 * Dynamically linked multi-sheet Excel workbook export (SheetJS / `xlsx`).
 *
 * Builds `<Project_Code>_Estimate_Workbook.xlsx` with six interconnected
 * worksheets whose cells carry LIVE Excel formulas (cross-sheet references,
 * SUM / SUMIF / SUMPRODUCT / ROUND / MIN / MAX) instead of flat values:
 *
 *   1. Summary            — project metadata + letterhead + financial summary
 *                           linked to the AoC totals + signature blocks.
 *   2. District_Rates     — every manpower / material / equipment rate used
 *                           (Unit, Rate, Is_Vatable, Total Qty Used) — the
 *                           single source Rate_Analysis prices against.
 *   3. Rate_Analysis      — norm-by-norm breakdown: resource amount
 *                           `=Coeff * District_Rates!D<row>` (a Tab 3
 *                           per-row override, when present, is embedded
 *                           statically instead), Sub-Total `=SUM(...)`,
 *                           Contractor Overhead `=ROUND(SubTotal * 0.15, 2)`
 *                           (contract) or `0` (user_committee), Final
 *                           Approved Unit Rate `=ROUND(SubTotal + Overhead,
 *                           2)` — coefficients are already per-unit-output,
 *                           so no base-quantity division (mirrors unitCost).
 *   4. Quantity_Estimate  — No × L × B × H measurement grid; every row qty is
 *                           `=ROUND(IF(No="",1,No)*IF(L="",1,L)*IF(B="",1,B)*
 *                           IF(H="",1,H), 3)` (an all-blank row contributes
 *                           0; deductions are negated) and section
 *                           sub-totals are `=SUM(...)`. Measurement rows
 *                           take precedence over cross-section volumes,
 *                           mirroring the app engine.
 *   5. AoC                — Abstract & Summary of Cost: Quantity via
 *                           `=SUMIF(Quantity_Estimate!$B$<first>:$B$<last>, B8,
 *                           Quantity_Estimate!$I$<first>:$I$<last>)` (direct
 *                           cell-sum references when two lines share one
 *                           description), Rate linked to the Rate_Analysis
 *                           final-rate cell, Amount `=ROUND(Qty * Rate, 2)`,
 *                           Direct Cost Sub-Total `=SUM(...)`, VAT 13% per
 *                           execution mode, and for user_committee the live
 *                           Municipality Grant `=MAX(0, AllocatedBudget -
 *                           Contingency)` / Public Contribution
 *                           (जनसहभागिता) `=MAX(0, GrandTotal - Grant)`
 *                           split (mirrors computeSummaryOfCost).
 *                           Contractor overhead is embedded in the
 *                           Rate_Analysis unit rates, so the AoC carries no
 *                           separate overhead row.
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
  type AocSettings,
  type CrossSectionData,
  type ExecutionMode,
  type MeasureRow,
  clampContingencyPct,
  crossSectionLinkedQty,
  hasCrossSection,
  hasMeasurements,
} from "@/lib/estimate";
import { normalizeLetterhead, type LetterheadSettings } from "@/lib/letterhead";
import { letterheadLinesFromMunicipality, type MunicipalityProfile } from "@/lib/municipality";
import { generateSmartItemDescription, smartSpecItemKey, type SmartSpecInput } from "@/lib/smartSpec";
import { formatDisplayProjectCode } from "@/lib/projects";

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
  /** Interface language (sheet language is derived from the execution mode). */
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
  /**
   * App-engine Summary of Cost (computeSummaryOfCost) — the UC grant/public
   * split mirrors this exactly (Net Grant = Allocated − Contingency;
   * Public = Grand − Net Grant). Optional: when absent the builder falls
   * back to the same arithmetic from `allocatedBudget` + contingency.
   */
  summaryOfCost?: {
    allocatedBudget: number;
    netGrant: number;
    publicParticipation: number;
    publicParticipationPct: number;
  };
  /** Contractor quoted rates per BOQ row id (contract mode). */
  quotedRates: Record<string, number>;
  /** Engineer-edited BoQ/AoC descriptions keyed by smartSpecItemKey. */
  customDescriptions?: Record<string, string>;
  /** Item keys manually edited by the engineer (preserved verbatim in
   *  exports); auto-generated descriptions are re-synthesized fresh. */
  manualDescriptions?: Record<string, boolean>;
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
  opts: { orientation: "portrait" | "landscape"; repeatRows?: string },
): void => {
  ws["!pageSetup"] = {
    paperSize: 9, // A4
    orientation: opts.orientation,
    fitToWidth: 1,
    fitToHeight: 0,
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
  // Sheet language follows the execution mode strictly (UC = pure Nepali,
  // contract = pure English), regardless of the current UI language.
  const lang: "en" | "ne" = isUC ? "ne" : "en";
  const num0 = (v: number): number => (num(v) === 0 ? 0 : num(v));

  /* ---- Letterhead lines (official, mode-pure) ---- */
  const lh = normalizeLetterhead(input.letterhead ?? undefined);
  const muniLines = letterheadLinesFromMunicipality(input.municipality ?? undefined);
  const lhLines = lh.enabled
    ? [lh.line1, lh.line2, lh.line3, lh.line4].map((s) => s.trim()).filter(Boolean)
    : [];
  const headerLines = lhLines.length ? lhLines : [muniLines.line1, muniLines.line2, muniLines.line3, muniLines.line4].filter(Boolean);
  const H = headerLines.length;
  // Header-row offsets (1-based Excel rows). Every sheet starts with the H
  // letterhead lines, then title, meta rows, a blank row, then the header.
  const DR_HDR = H + 7; // title + 4 meta + blank + header
  const RA_HDR = H + 7;
  const QE_HDR = H + 7;
  const AOC_HDR = H + 8; // title + 5 meta + blank + header
  const BOQ_HDR = H + 8;

  /* ---- Norm lookup + effective per-row rates ---- */
  const normById = new Map<string, WorkbookNorm>();
  input.norms.forEach((n) => normById.set(n.id, n));
  const effRate = (rowId: string | undefined, key: string): number => {
    const ov = rowId ? input.rateOverrides?.[rowId]?.[key] : undefined;
    if (ov !== undefined) return num(ov);
    return num(input.resolveRate(key));
  };
  /** True when this BOQ row carries a Tab 3 per-row rate override for `key`. */
  const hasOverride = (rowId: string, key: string): boolean =>
    input.rateOverrides?.[rowId]?.[key] !== undefined;
  const unitCostOf = (norm: WorkbookNorm, rowId?: string): number =>
    Object.entries(norm.resources || {}).reduce((s, [k, v]) => s + num(v) * effRate(rowId, k), 0);

  /* ---- District_Rates: every resource used by the project norms ---- */
  const usedKeys = new Set<string>();
  const qtyUsedByKey = new Map<string, number>();
  input.rows.forEach((r) => {
    const n = normById.get(r.normId);
    if (!n) return;
    Object.entries(n.resources || {}).forEach(([k, v]) => {
      usedKeys.add(k);
      qtyUsedByKey.set(k, (qtyUsedByKey.get(k) || 0) + num(v) * num(r.quantity));
    });
  });
  const registryByKey = new Map<string, WorkbookRateItem>();
  input.rateRegistry.forEach((r) => registryByKey.set(r.key, r));
  const rateRowOf = new Map<string, number>(); // resource key -> District_Rates Excel row
  const drRows: Array<Array<string | number>> = [];
  let drRow = DR_HDR + 1;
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
      num0(qtyUsedByKey.get(key) || 0),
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
  const drFirstData = DR_HDR + 1;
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
  let raRow = RA_HDR + 1;
  const overheadApplies = !isUC && input.fees.overhead;
  input.rows.forEach((row) => {
    const norm = normById.get(row.normId);
    if (!norm) return;
    // Coefficients are already per-unit-output (pending-norm approval
    // divides by baseQuantity), so the final rate is Sub-Total + Overhead
    // with NO division — mirroring the app engine's unitCost().
    const baseQty = num(norm.baseQuantity) > 0 ? num(norm.baseQuantity) : 1;
    raRows.push([
      isUC ? `दर विश्लेषण — ${norm.desc}` : `Rate Analysis — ${norm.desc}`,
      norm.unit,
      isUC ? `आधार परिमाण: ${baseQty}` : `Base Qty: ${baseQty}`,
      "",
      "",
      "",
      "",
    ]);
    raRow += 1;
    const firstResRow = raRow;
    Object.entries(norm.resources || {}).forEach(([k, coeff]) => {
      const dr = rateRowOf.get(k);
      const cat = input.rateCategoryOf(k);
      // A Tab 3 per-row override wins over the master District_Rates cell
      // (mirrors effectiveRate) — the override value is embedded statically
      // so the Excel final rate matches the app's unitCost exactly.
      const overridden = hasOverride(row.id, k);
      const rateCell: string | number | FCell = overridden
        ? num0(effRate(row.id, k))
        : dr
          ? F(`District_Rates!D${dr}`)
          : num0(effRate(row.id, k));
      const amountCell: string | number | FCell = overridden
        ? F(`${num(coeff)}*D${raRow}`)
        : dr
          ? F(`${num(coeff)}*District_Rates!D${dr}`)
          : 0;
      raRows.push([
        input.rateLabel(k, lang),
        k,
        num(coeff),
        rateCell,
        input.rateUnit(k),
        amountCell,
        cat === "labour" ? (isUC ? "जनशक्ति" : "Manpower") : cat === "equipment" ? (isUC ? "उपकरण" : "Equipment") : isUC ? "सामग्री" : "Material",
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
    raRows.push([
      isUC ? "ठेकेदार ओभरहेड (०%)" : "Contractor Overhead (15%)",
      "",
      "",
      "",
      "",
      F(overheadApplies ? `ROUND(F${subtotalRow}*0.15,2)` : "0"),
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
      F(`ROUND(F${subtotalRow}+F${overheadRow},2)`),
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
      // JS mirror of the Excel final-rate formula (grouping / words only).
      // Coefficients are already per-unit-output, so no baseQty division.
      finalRate: r2(unitCostOf(norm, row.id) * (overheadApplies ? 1.15 : 1)),
    });
  });
  const raBlockByRowId = new Map<string, RaBlock>();
  raBlocks.forEach((b) => raBlockByRowId.set(b.rowId, b));

  /* ---- Quantity_Estimate grid (No × L × B × H) ----
     The work description is repeated on every measurement row so the AoC
     SUMIF over column B totals the whole section; the section sub-total
     row carries a blank description (display only, never double-counted). */
  const qeRows: Array<Array<string | number | FCell>> = [];
  const qeTotalCellByRowId = new Map<string, string>(); // rowId -> "I<row>" subtotal cell
  let qeRow = QE_HDR + 1;
  const qeSubtotalLabel = isUC ? "उप-जम्मा" : "Sub-Total";
  input.rows.forEach((row, idx) => {
    const norm = normById.get(row.normId);
    const desc = norm?.desc || "";
    const unit = norm?.unit || "";
    const cs = input.crossSections[row.id];
    // Mirror the app engine precedence (buildBreakdownSources): detailed
    // measurements win; cross-section volume only when no measurement row
    // contributes; otherwise the plain BOQ quantity.
    const meas = input.measurements[row.id] || [];
    const hasMeas = hasMeasurements(meas);
    if (!hasMeas && hasCrossSection(cs)) {
      // Cross-section linked volume: single row carrying the app-computed
      // linked quantity (Average End Area totals live in the app engine).
      qeRows.push([idx + 1, desc, unit, isUC ? "सडक क्रस-सेक्सन (औसत अन्त क्षेत्रफल)" : "Road Cross-Section (Average End Area)", "", "", "", "", num0(crossSectionLinkedQty(cs)), ""]);
      qeTotalCellByRowId.set(row.id, `I${qeRow}`);
      qeRow += 1;
      return;
    }
    if (!hasMeas) {
      qeRows.push([idx + 1, desc, unit, "", "", "", "", "", num0(row.quantity), ""]);
      qeTotalCellByRowId.set(row.id, `I${qeRow}`);
      qeRow += 1;
      return;
    }
    const firstRow = qeRow;
    meas.forEach((m, mi) => {
      const r = qeRow;
      const isRebar = !!m.rebar;
      // Mirror rowQty(): an all-blank No×L×B×H row contributes 0 (not 1);
      // otherwise blank/0 dimensions count as 1. Rebar: bars × cutLength ×
      // (dia²/162) / 1000, 0 when bars/cutLength are blank.
      const allBlank = !isRebar && num(m.no) === 0 && num(m.length) === 0 && num(m.breadth) === 0 && num(m.height) === 0;
      const qtyFormula = isRebar
        ? `IF(OR(E${r}="",F${r}=""),0,ROUND(E${r}*F${r}*(G${r}^2/162)/1000,3))`
        : allBlank
          ? "0"
          : `ROUND(IF(E${r}="",1,E${r})*IF(F${r}="",1,F${r})*IF(G${r}="",1,G${r})*IF(H${r}="",1,H${r}),3)`;
      const signed = m.deduction ? `-${qtyFormula}` : qtyFormula;
      qeRows.push([
        mi === 0 ? idx + 1 : "",
        desc,
        unit,
        `${m.description || ""}${isRebar ? ` (Ø${num(m.dia) || 12}mm × ${num(m.bars)} bars × ${num(m.cutLength)} m)` : ""}`,
        isRebar ? num(m.bars) : num(m.no) === 0 ? "" : num(m.no),
        isRebar ? num(m.cutLength) : num(m.length) === 0 ? "" : num(m.length),
        isRebar ? num(m.dia) || 12 : num(m.breadth) === 0 ? "" : num(m.breadth),
        isRebar ? "" : num(m.height) === 0 ? "" : num(m.height),
        F(signed),
        m.remarks || "",
      ]);
      qeRow += 1;
    });
    const lastRow = qeRow - 1;
    qeRows.push(["", "", "", qeSubtotalLabel, "", "", "", "", F(`SUM(I${firstRow}:I${lastRow})`), ""]);
    qeTotalCellByRowId.set(row.id, `I${qeRow}`);
    qeRow += 1;
  });
  const qeFirstData = QE_HDR + 1;
  const qeLastData = qeRow - 1;

  /* ---- AoC lines: consolidated BOQ lines (desc + unit + rate) ---- */
  type AocLine = {
    desc: string;
    unit: string;
    rate: number;
    qty: number;
    amount: number;
    sourceRowIds: string[];
    norm: WorkbookNorm | null;
  };
  const aocLineMap = new Map<string, AocLine>();
  input.rows.forEach((row) => {
    const norm = normById.get(row.normId);
    if (!norm) return;
    const block = raBlockByRowId.get(row.id);
    const rate = block ? block.finalRate : r2(unitCostOf(norm, row.id));
    // Mirror consolidateBoqItems grouping exactly (trim/collapse/lowercase).
    const key = `${norm.desc.trim().replace(/\s+/g, " ").toLowerCase()}|${norm.unit.trim().toLowerCase()}|${Math.round(rate * 100)}`;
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
        sourceRowIds: [row.id],
        norm,
      });
    }
  });
  const aocLines = Array.from(aocLineMap.values());
  // Descriptions shared by more than one AoC line cannot use SUMIF safely
  // (it would merge both lines) — those fall back to direct cell sums.
  const descLineCount = new Map<string, number>();
  aocLines.forEach((l) => descLineCount.set(l.desc, (descLineCount.get(l.desc) || 0) + 1));

  /* Clean FIDIC/PPMO description for an AoC line — identical on the AoC and
     BoQ sheets: manual edits verbatim, otherwise re-synthesized from the
     Rate Analysis (mirrors SmartSpecCell.resolveText). The SUMIF quantity
     link stays keyed on the raw norm description (line.desc), so the
     displayed text can be the full generated spec without breaking links. */
  const excelDescForLine = (line: AocLine): string => {
    const specInput = line.sourceRowIds[0] ? input.specInputs[line.sourceRowIds[0]] : undefined;
    const srcRow = input.rows.find((r) => r.id === line.sourceRowIds[0]);
    const srcNorm = srcRow ? normById.get(srcRow.normId) : undefined;
    const deptRate = srcNorm ? r2(unitCostOf(srcNorm, line.sourceRowIds[0])) : line.rate;
    const smartKey = smartSpecItemKey({ desc: line.desc, unit: line.unit, rate: deptRate });
    const custom = input.customDescriptions?.[smartKey];
    const isManual = !!input.manualDescriptions?.[smartKey];
    return isManual && custom
      ? custom
      : specInput
        ? generateSmartItemDescription(specInput, input.executionMode)
        : custom ?? line.desc;
  };

  /* JS mirrors (Summary amount-in-words + static seeds). The Excel cells
     themselves are live formulas; these only mirror the same arithmetic. */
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
  const directJS = r2(aocLines.reduce((s, l) => s + l.amount, 0));
  const tpJS = input.fees.tp ? r2(labourCost * 0.03) : 0;
  // Mirror computeAocTotals: contingency on (Direct + T&P + Overhead) and
  // Grand = Direct + T&P + Overhead + Contingency + PS + VAT. Overhead is
  // embedded in the Rate_Analysis unit rates (contract), so the AoC sheet
  // carries no separate overhead row — the JS mirror adds it back here.
  const contPct = clampContingencyPct(input.aoc.contingencyPct);
  const overheadJS = overheadApplies ? r2((directJS + tpJS) * 0.15) : 0;
  const contJS = r2(((directJS + tpJS + overheadJS) * contPct) / 100);
  const psJS = num0(input.aoc.provisionalSum);
  const vatBaseJS = isUC ? r2(vatableMaterialCost + tpJS) : r2(directJS + tpJS + overheadJS + contJS + psJS);
  const vatJS = input.fees.vat ? r2(vatBaseJS * 0.13) : 0;
  const grandJS = r2(directJS + tpJS + overheadJS + contJS + psJS + vatJS);
  // UC funding split mirrors computeSummaryOfCost (Net Grant = Allocated −
  // Contingency; Public = Grand − Net Grant) when the caller supplies it.
  const allocJS = num0(input.allocatedBudget) > 0 ? num0(input.allocatedBudget) : grandJS;
  const grantJS = input.summaryOfCost ? num0(input.summaryOfCost.netGrant) : isUC ? Math.max(0, allocJS - contJS) : grandJS;
  const publicJS = input.summaryOfCost ? num0(input.summaryOfCost.publicParticipation) : isUC ? Math.max(0, grandJS - grantJS) : 0;

  /* ---- Assemble sheets ---- */
  const wb = XLSX.utils.book_new();
  const metaRows: Array<Array<string | number>> = [
    [isUC ? "आयोजनाको नाम" : "Project Name", input.project.name],
    [isUC ? "आयोजना कोड" : "Project Code", formatDisplayProjectCode(input.project.code)],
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
      isUC ? "कुल प्रयोग परिमाण" : "Total Qty Used",
    ],
    ...drRows,
  ]);
  drSheet["!cols"] = [{ wch: 7 }, { wch: 38 }, { wch: 38 }, { wch: 16 }, { wch: 10 }, { wch: 14 }, { wch: 12 }, { wch: 26 }, { wch: 16 }];
  for (let r = drFirstData; r <= drLastData; r++) {
    fmtCell(drSheet, `D${r}`, MONEY_FMT);
    fmtCell(drSheet, `I${r}`, QTY_FMT);
  }
  setupPrint(drSheet, { orientation: "portrait", repeatRows: `${DR_HDR}:${DR_HDR}` });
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
  setupPrint(raSheet, { orientation: "portrait", repeatRows: `${RA_HDR}:${RA_HDR}` });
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
  for (let r = qeFirstData; r <= qeLastData; r++) {
    fmtCell(qeSheet, `E${r}`, QTY_FMT);
    fmtCell(qeSheet, `F${r}`, QTY_FMT);
    fmtCell(qeSheet, `G${r}`, QTY_FMT);
    fmtCell(qeSheet, `H${r}`, QTY_FMT);
    fmtCell(qeSheet, `I${r}`, QTY_FMT);
  }
  setupPrint(qeSheet, { orientation: "landscape", repeatRows: `${QE_HDR}:${QE_HDR}` });
  XLSX.utils.book_append_sheet(wb, qeSheet, "Quantity_Estimate");

  /* ================= 5. AoC ================= */
  const aocFirstData = AOC_HDR + 1;
  const aocRows: Array<Array<string | number | FCell>> = [];
  const aocRowByLine = new Map<AocLine, number>();
  let aocRow = aocFirstData;
  const qeDescRange = `Quantity_Estimate!$B$${qeFirstData}:$B$${qeLastData}`;
  const qeQtyRange = `Quantity_Estimate!$I$${qeFirstData}:$I$${qeLastData}`;
  aocLines.forEach((line) => {
    const block = raBlockByRowId.get(line.sourceRowIds[0]);
    const uniqueDesc = (descLineCount.get(line.desc) || 0) <= 1;
    const qtyFormula: string | number | FCell = uniqueDesc
      ? F(`SUMIF(${qeDescRange},B${aocRow},${qeQtyRange})`)
      : F(line.sourceRowIds.map((id) => `'Quantity_Estimate'!${qeTotalCellByRowId.get(id) || "I1"}`).join("+"));
    const rateFormula: string | number | FCell = block ? F(`'Rate_Analysis'!F${block.finalRow}`) : num0(line.rate);
    aocRows.push([
      aocRow - aocFirstData + 1,
      excelDescForLine(line),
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
  const aocContRow = aocRow;
  aocRows.push([
    "",
    isUC ? `भौतिक आकस्मिकता (${contPct}%)` : `Physical Contingency (${contPct}%)`,
    "",
    "",
    "",
    F(`ROUND((F${aocDirectRow}+F${aocTpRow})*${contPct}/100,2)`),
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
  // UC: 13% VAT only on vatable materials — live SUMPRODUCT over
  // District_Rates (Category = सामग्री, Is_Vatable = Yes) × Total Qty Used
  // × Rate, plus T&P. Contract: VAT on the full pre-VAT total (Direct +
  // T&P + Overhead + Contingency + PS). Overhead is embedded in the
  // Rate_Analysis unit rates, so the contract base is Direct + T&P +
  // Contingency + PS with contingency computed on (Direct + T&P) — the
  // embedded overhead is already inside Direct.
  const ucVatBaseFormula = `ROUND(SUMPRODUCT((District_Rates!$F$${drFirstData}:$F$${drLastData}="सामग्री")*(District_Rates!$G$${drFirstData}:$G$${drLastData}="Yes")*District_Rates!$I$${drFirstData}:$I$${drLastData}*District_Rates!$D$${drFirstData}:$D$${drLastData})+F${aocTpRow},2)`;
  aocRows.push([
    "",
    isUC ? "भ्याट आधार (भ्याट लाग्ने सामग्री मात्र)" : "VAT Base",
    "",
    "",
    "",
    F(isUC ? ucVatBaseFormula : `F${aocDirectRow}+F${aocTpRow}+F${aocContRow}+F${aocPsRow}`),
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
  // Grand = Direct + T&P + Contingency + PS + VAT (overhead embedded in
  // the unit rates). In UC mode the VAT base is selective, so the grand
  // total must NOT be VatBase + VAT — it is the full pre-VAT total + VAT.
  aocRows.push([
    "",
    isUC ? "कुल लागत (भ्याट सहित)" : "GRAND TOTAL COST",
    "",
    "",
    "",
    F(`F${aocDirectRow}+F${aocTpRow}+F${aocContRow}+F${aocPsRow}+F${aocVatRow}`),
  ]);
  aocRow += 1;
  let aocGrantRow = 0;
  let aocPublicRow = 0;
  let aocPublicPctRow = 0;
  let aocNetRow = 0;
  if (isUC) {
    // Mirror computeSummaryOfCost: Net Grant = Allocated − Contingency
    // (floored at 0); Public = Grand − Net Grant. Allocated falls back to
    // the Grand Total when no budget is set (public = contingency share).
    const allocCell = num0(input.allocatedBudget) > 0 ? `${r2(input.allocatedBudget)}` : `F${aocGrandRow}`;
    aocGrantRow = aocRow;
    aocRows.push([
      "",
      "गाउँपालिका अनुदान",
      "",
      "",
      "",
      F(`MAX(0,${allocCell}-F${aocContRow})`),
    ]);
    aocRow += 1;
    aocPublicRow = aocRow;
    aocRows.push([
      "",
      "जनसहभागिता रकम",
      "",
      "",
      "",
      F(`MAX(0,F${aocGrandRow}-F${aocGrantRow})`),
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
  setupPrint(aocSheet, { orientation: "portrait", repeatRows: `${AOC_HDR}:${AOC_HDR}` });
  XLSX.utils.book_append_sheet(wb, aocSheet, "AoC");

  /* ================= 6. BoQ ================= */
  const boqFirstData = BOQ_HDR + 1;
  const boqRows: Array<Array<string | number | FCell>> = [];
  let boqRow = boqFirstData;
  aocLines.forEach((line, i) => {
    const aocExcelRow = aocRowByLine.get(line) || 0;
    /* Identical clean phrasing as the AoC sheet (excelDescForLine). */
    const fullDesc = excelDescForLine(line);
    const qtyCell: string | number | FCell = aocExcelRow ? F(`'AoC'!D${aocExcelRow}`) : num0(line.qty);
    const rateCell: string | number | FCell = aocExcelRow ? F(`'AoC'!E${aocExcelRow}`) : num0(line.rate);
    if (isUC) {
      boqRows.push([i + 1, fullDesc, line.unit, qtyCell, rateCell, F(`ROUND(D${boqRow}*E${boqRow},2)`)]);
    } else {
      const quoted = num(input.quotedRates[line.sourceRowIds[0]]);
      const quotedCell: string | number = quoted > 0 ? quoted : num0(line.rate);
      boqRows.push([
        i + 1,
        fullDesc,
        line.unit,
        qtyCell,
        rateCell,
        quotedCell,
        F(`ROUND(D${boqRow}*F${boqRow},2)`),
      ]);
    }
    boqRow += 1;
  });
  const boqLastData = boqRow - 1;
  const boqSubtotalRow = boqRow;
  if (isUC) {
    boqRows.push(["", isUC ? "प्रत्यक्ष लागत उप-जम्मा" : "Direct Cost Sub-Total", "", "", "", boqLastData >= boqFirstData ? F(`SUM(F${boqFirstData}:F${boqLastData})`) : 0]);
  } else {
    boqRows.push(["", "Direct Cost Sub-Total", "", "", "", "", boqLastData >= boqFirstData ? F(`SUM(G${boqFirstData}:G${boqLastData})`) : 0]);
  }
  boqRow += 1;
  const boqVatRow = boqRow;
  if (isUC) {
    boqRows.push(["", "भ्याट (१३%)", "", "", "", F(`'AoC'!F${aocVatRow}`)]);
  } else {
    boqRows.push(["", "VAT (13%)", "", "", "", "", input.fees.vat ? F(`ROUND(G${boqSubtotalRow}*0.13,2)`) : 0]);
  }
  boqRow += 1;
  const boqGrandRow = boqRow;
  if (isUC) {
    boqRows.push(["", "कुल जम्मा", "", "", "", F(`'AoC'!F${aocGrandRow}`)]);
  } else {
    boqRows.push(["", "GRAND TOTAL", "", "", "", "", F(`G${boqSubtotalRow}+G${boqVatRow}`)]);
  }
  boqRow += 1;
  void boqGrandRow;
  const boqTitle = isUC ? "परिमाण तथा दररेट विवरण (BoQ)" : "Bill of Quantities (BoQ)";
  const boqSheet = XLSX.utils.aoa_to_sheet([
    ...headerLines.map((l) => [l]),
    [boqTitle],
    ...metaRows.slice(0, 5),
    [],
    isUC
      ? ["क्र.सं.", "कार्य विवरण", "एकाइ", "परिमाण", "दर (रु.)", "रकम (रु.)"]
      : ["S.N.", "Description of Work", "Unit", "Quantity", "Departmental Rate (NRs.)", "Contractor Quoted Rate (NRs.)", "Amount (NRs.)"],
    ...boqRows,
  ]);
  boqSheet["!cols"] = isUC
    ? [{ wch: 7 }, { wch: 72 }, { wch: 10 }, { wch: 16 }, { wch: 16 }, { wch: 20 }]
    : [{ wch: 7 }, { wch: 64 }, { wch: 10 }, { wch: 16 }, { wch: 20 }, { wch: 22 }, { wch: 20 }];
  for (let r = boqFirstData; r <= boqRow - 1; r++) {
    fmtCell(boqSheet, `D${r}`, QTY_FMT);
    if (isUC) {
      fmtCell(boqSheet, `E${r}`, MONEY_FMT);
      fmtCell(boqSheet, `F${r}`, MONEY_FMT);
    } else {
      fmtCell(boqSheet, `E${r}`, MONEY_FMT);
      fmtCell(boqSheet, `F${r}`, MONEY_FMT);
      fmtCell(boqSheet, `G${r}`, MONEY_FMT);
    }
  }
  setupPrint(boqSheet, { orientation: "landscape", repeatRows: `${BOQ_HDR}:${BOQ_HDR}` });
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
    [isUC ? `भौतिक आकस्मिकता (${contPct}%)` : `Physical Contingency (${contPct}%)`, "", F(`'AoC'!F${aocContRow}`)],
    [isUC ? "प्रावधान रकम (PS)" : "Provisional Sum (PS)", "", F(`'AoC'!F${aocPsRow}`)],
    [isUC ? "भ्याट (१३%)" : "VAT (13%)", "", F(`'AoC'!F${aocVatRow}`)],
    [isUC ? "कुल लागत" : "Grand Total", "", F(`'AoC'!F${aocGrandRow}`)],
  ];
  if (isUC) {
    sumRows.push(
      ["विनियोजित बजेट", "", num0(allocJS)],
      ["गाउँपालिका अनुदान", "", F(`'AoC'!F${aocGrantRow}`)],
      ["जनसहभागिता रकम", "", F(`'AoC'!F${aocPublicRow}`)],
      ["जनसहभागिता प्रतिशत", "", F(`'AoC'!F${aocPublicPctRow}`)],
      ["खुद गाउँपालिका भुक्तानी रकम", "", F(`'AoC'!F${aocNetRow}`)],
    );
  }
  sumRows.push(
    [],
    [isUC ? "रकम शब्दमा" : "Amount in Words", isUC ? input.amountInWordsNe(grandJS) : input.amountInWordsEn(grandJS)],
    [],
    [isUC ? "हस्ताक्षर" : "Signatures"],
    [isUC ? "तयार गर्ने" : "Prepared By", sig.prepared.name, sig.prepared.designation, sig.prepared.date],
    [isUC ? "जाँच गर्ने" : "Checked By", sig.checked.name, sig.checked.designation, sig.checked.date],
    [isUC ? "स्वीकृत गर्ने" : "Approved By", sig.approved.name, sig.approved.designation, sig.approved.date],
  );
  const sumSheet = XLSX.utils.aoa_to_sheet(sumRows);
  sumSheet["!cols"] = [{ wch: 34 }, { wch: 34 }, { wch: 22 }, { wch: 18 }];
  // Money formats on the financial summary amount column (C). Direct Cost
  // sits at row H+11 (H letterhead + title + 7 meta + blank + fin. header).
  const sumDirectRow = H + 11;
  for (let r = sumDirectRow; r <= sumDirectRow + 5; r++) fmtCell(sumSheet, `C${r}`, MONEY_FMT);
  if (isUC) {
    fmtCell(sumSheet, `C${sumDirectRow + 6}`, MONEY_FMT); // allocated budget
    fmtCell(sumSheet, `C${sumDirectRow + 7}`, MONEY_FMT); // grant
    fmtCell(sumSheet, `C${sumDirectRow + 8}`, MONEY_FMT); // public amount
    fmtCell(sumSheet, `C${sumDirectRow + 9}`, PCT_FMT); // public %
    fmtCell(sumSheet, `C${sumDirectRow + 10}`, MONEY_FMT); // net payable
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
  const code = slug(formatDisplayProjectCode(input.project.code) || input.project.name || "estimate");
  const fileName = `${code}_Estimate_Workbook.xlsx`;
  XLSX.writeFile(wb, fileName);
  return fileName;
};
