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
 *                           (Rate in D, Is_Vatable TRUE/FALSE in E, Total Qty
 *                           Used as a live SUMPRODUCT over Rate_Analysis ×
 *                           Quantity_Estimate) — the single source
 *                           Rate_Analysis prices against.
 *   3. Rate_Analysis      — norm-by-norm breakdown: resource amount
 *                           `=C<row>*District_Rates!D<row>` (the coefficient
 *                           cell itself, so editing it recalculates; a Tab 3
 *                           per-row override, when present, is embedded
 *                           statically instead), Sub-Total `=SUM(...)`,
 *                           Contractor Overhead `=ROUND(SubTotal * STATUTORY.OVERHEAD_PCT/100, 2)`
 *                           (contract) or `0` (user_committee), Final
 *                           Approved Unit Rate `=ROUND(SubTotal + Overhead,
 *                           2)` — coefficients are already per-unit-output,
 *                           so no base-quantity division (mirrors unitCost).
 *   4. Quantity_Estimate  — No × L × B × H measurement grid; every row qty is
 *                           `=ROUND(IF(ISBLANK(No),1,No)*IF(ISBLANK(L),1,L)*
 *                           IF(ISBLANK(B),1,B)*IF(ISBLANK(H),1,H), 3)` (an
 *                           all-blank row contributes 0; deductions are
 *                           negated) and section sub-totals are `=SUM(...)`.
 *                           Measurement rows take precedence over
 *                           cross-section volumes, mirroring the app engine.
 *   5. AoC                — Abstract & Summary of Cost: Quantity via direct
 *                           cell-sum references to the Quantity_Estimate
 *                           sub-total cells of the line's source rows (the
 *                           displayed description is the full generated
 *                           spec, so it is never keyed on description text),
 *                           Rate linked to the Rate_Analysis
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
  measureFieldFormula,
  translateRFormulaToExcel,
  resolveMeasureFormulas,
  type MeasureField,
  type MeasureRefField,
} from "@/lib/estimate";
import { normalizeLetterhead, type LetterheadSettings } from "@/lib/letterhead";
import { letterheadLinesFromMunicipality, normalizeMunicipality, type MunicipalityProfile } from "@/lib/municipality";
import { generateSmartItemDescription, smartSpecItemKey, type SmartSpecInput } from "@/lib/smartSpec";
import type { MasterSpecification } from "@/types/masterSpecification";
import { formatDisplayProjectCode } from "@/lib/projects";
import { executionModeConfig, STATUTORY } from "@/lib/constants";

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
  /** Master Specifications library (master_settings.specifications) — when a
      spec resolves for an item, its filled template drives the AoC/BoQ
      description text. Optional: absent → existing generator unchanged. */
  masterSpecifications?: MasterSpecification[];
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

const MONEY_FMT = "#,##0.00";
const QTY_FMT = "#,##0.000";
const PCT_FMT = "0.00%";

/**
 * Write a TRUE live Excel formula cell into a worksheet.
 *
 * SheetJS (`xlsx`) only registers a formula when the cell object carries
 * `{ t: 'n', f: '<formula WITHOUT leading "=">', v: <cached value> }`:
 *  - `f` MUST NOT start with "=" (e.g. `ROUND(E10*F10,2)`, not `=ROUND(...)`).
 *  - `t` MUST be 'n' (numeric) — 's' would render the formula as text.
 *  - `v` is the cached result so the file displays correct numbers before
 *    Excel recalculates; `fullCalcOnLoad` (set on the workbook) then forces
 *    Excel to recompute every formula on open, and any upstream edit
 *    (measurement, coefficient, district rate) recalculates live.
 */
const setFormulaCell = (
  ws: XLSX.WorkSheet,
  rowIdx: number,
  colIdx: number,
  formulaWithoutEquals: string,
  cachedNumberValue: number,
  numFmt = "#,##0.00",
): void => {
  const cleanFormula = String(formulaWithoutEquals ?? "").replace(/^=/, "").trim();
  const addr = XLSX.utils.encode_cell({ r: rowIdx, c: colIdx });
  const v = Number(cachedNumberValue);
  ws[addr] = { t: "n", f: cleanFormula, v: Number.isFinite(v) ? v : 0, z: numFmt };
};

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
  const isUC = executionModeConfig(input.executionMode).isUserCommittee;
  // Sheet language follows the execution mode strictly (UC = pure Nepali,
  // contract = pure English), regardless of the current UI language.
  const lang: "en" | "ne" = isUC ? "ne" : "en";
  const num0 = (v: number): number => (num(v) === 0 ? 0 : num(v));

  /* ---- Letterhead lines (official, mode-pure) ---- */
  const lh = normalizeLetterhead(input.letterhead ?? undefined);
  const muniLines = letterheadLinesFromMunicipality(normalizeMunicipality(input.municipality ?? undefined));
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

  /* ---- District_Rates: every resource used by the project norms ----
     Layout (columns): A S.N. · B Description · C Description (other lang) ·
     D Rate (NRs.) · E Is_Vatable (TRUE/FALSE boolean) · F Unit ·
     G Category · H Key · I Total Qty Used (live SUMPRODUCT, set below).
     Rate_Analysis prices every resource against District_Rates!D<row>. */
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
  const drRows: Array<Array<string | number | boolean>> = [];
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
      !!(item?.isVatable ?? input.isVatableOf(key)),
      item?.unit || input.rateUnit(key),
      catLabel,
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

  /* ---- Rate_Analysis blocks (one per BOQ row, in row order) ----
     The AOA carries plain cached values only; every calculated cell is
     overwritten afterwards with setFormulaCell ({t:'n', f, v, z}) so the
     workbook holds TRUE live formulas:
       Rate (D)   = District_Rates!D<row>            (master rate link)
       Amount (F) = C<row>*District_Rates!D<row>     (coefficient cell × rate)
       Sub-Total  = SUM(F<first>:F<last>)
       Overhead   = ROUND(F<subtotal>*STATUTORY.OVERHEAD_PCT/100,2)  (contract) / 0 (UC)
       Final Rate = ROUND(F<subtotal>+F<overhead>,2)
     A Tab 3 per-row override (when present) is embedded statically in the
     Rate cell instead of the District_Rates link, mirroring effectiveRate. */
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
    /** Overhead-free subtotal rate — the AoC line rate (engine parity). */
    subtotalRate: number;
    /** Cached JS mirrors for the formula cells (display before recalc). */
    subtotal: number;
    overhead: number;
    /** Per-resource cached amounts, keyed by Excel row. */
    amountByRow: Map<number, number>;
  };
  const raBlocks: RaBlock[] = [];
  const raRows: Array<Array<string | number>> = [];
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
    const amountByRow = new Map<number, number>();
    Object.entries(norm.resources || {}).forEach(([k, coeff]) => {
      const dr = rateRowOf.get(k);
      const cat = input.rateCategoryOf(k);
      const overridden = hasOverride(row.id, k);
      const rateVal = num0(effRate(row.id, k));
      const amountVal = num(coeff) * rateVal;
      amountByRow.set(raRow, amountVal);
      raRows.push([
        input.rateLabel(k, lang),
        k,
        num(coeff),
        rateVal,
        input.rateUnit(k),
        amountVal,
        cat === "labour" ? (isUC ? "जनशक्ति" : "Manpower") : cat === "equipment" ? (isUC ? "उपकरण" : "Equipment") : isUC ? "सामग्री" : "Material",
      ]);
      raRow += 1;
    });
    const lastResRow = raRow - 1;
    const subtotalRow = raRow;
    const subtotalVal = unitCostOf(norm, row.id);
    raRows.push([
      isUC ? "उप-जम्मा (स्रोत लागत)" : "Sub-Total (Resource Cost)",
      "",
      "",
      "",
      "",
      subtotalVal,
      "",
    ]);
    raRow += 1;
    const overheadRow = raRow;
    const overheadVal = overheadApplies ? r2(subtotalVal * (STATUTORY.OVERHEAD_PCT / 100)) : 0;
    raRows.push([
      isUC ? "ठेकेदार ओभरहेड (०%)" : "Contractor Overhead (15%)",
      "",
      "",
      "",
      "",
      overheadVal,
      "",
    ]);
    raRow += 1;
    const finalRow = raRow;
    const finalVal = r2(subtotalVal + overheadVal);
    raRows.push([
      isUC ? "अन्तिम स्वीकृत एकाइ दर" : "Final Approved Unit Rate",
      "",
      baseQty,
      norm.unit,
      "",
      finalVal,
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
      finalRate: finalVal,
      subtotalRate: r2(subtotalVal),
      subtotal: subtotalVal,
      overhead: overheadVal,
      amountByRow,
    });
  });
  const raBlockByRowId = new Map<string, RaBlock>();
  raBlocks.forEach((b) => raBlockByRowId.set(b.rowId, b));

  /* ---- Quantity_Estimate grid (No × L × B × H) ----
     The work description is repeated on every measurement row for display;
     the AoC quantity links to each section's sub-total cell directly (see
     the AoC builder below), and the sub-total row carries a blank
     description (display only, never double-counted).
     Columns: A S.N. · B Description · C Unit · D Sub-Description ·
     E No. · F L · G B · H H · I Quantity (live formula) · J Remarks.
     Every measurement row qty is a live product formula handling blank
     L/B/H (counts as 1) and negative deductions; section totals are SUM. */
  const qeRows: Array<Array<string | number>> = [];
  const qeTotalCellByRowId = new Map<string, string>(); // rowId -> "I<row>" subtotal cell
  const qeTotalQtyByRowId = new Map<string, number>(); // rowId -> cached JS total
  type QeFormula = { row: number; formula: string; cached: number };
  const qeFormulas: QeFormula[] = [];
  /* R-reference linking: R1, R2, … are assigned positionally across every
     measurement row in display order (building then road) — the same
     numbering as the Quantity Estimate grid. Each linked No/L/B/H cell is
     written as a TRUE live Excel formula (e.g. =F8, =F8-0.3) pointing at
     the target row's cell in this sheet; the cached value is the app's
     evaluated numeric so the file reads correctly before recalculation. */
  const qeResolution = resolveMeasureFormulas(
    input.rows.map((row) => ({ rowId: row.id, measurements: input.measurements[row.id] || [] })),
  );
  const qeCellFormulas: Array<{ row: number; col: number; formula: string; cached: number }> = [];
  const qeExcelRowByRNumber = new Map<number, number>(); // R number -> Excel row
  const qeFieldCol: Record<MeasureRefField, number> = { no: 4, length: 5, breadth: 6, height: 7, qty: 8 };
  const qeFieldLetter: Record<MeasureRefField, string> = { no: "E", length: "F", breadth: "G", height: "H", qty: "I" };
  const qeCellOf = (rNumber: number, field: MeasureRefField): string | null => {
    const excelRow = qeExcelRowByRNumber.get(rNumber);
    if (!excelRow) return null;
    /* Cell-level check (not row-level): =R1.B stays a live formula even if
       R1.L is broken. Qty errors already propagate from dimension errors
       in the resolver, so checking the exact cell key is sufficient. */
    const cellLabel: Record<MeasureRefField, string> = { no: "No", length: "L", breadth: "B", height: "H", qty: "Qty" };
    if (qeResolution.cellErrors.has(`R${rNumber}.${cellLabel[field]}`)) return null;
    /* A Qty reference to a rebar row has no No×L×B×H cells in E–H; its
       quantity lives in column I, so =R<n>.Qty still maps to I<row>. */
    return `${qeFieldLetter[field]}${excelRow}`;
  };
  /* Pre-pass: assign every measurement row its Excel row BEFORE translating
     any formula, so forward references (=R10 from an earlier row) also
     become live Excel formulas. Mirrors the main loop's row accounting:
     measurement items emit one Excel row per measurement row + a sub-total;
     cross-section / plain items emit a single row (their measurement rows,
     if any, still consume R numbers in the resolver's numbering). */
  {
    let simRow = QE_HDR + 1;
    let simR = 0;
    input.rows.forEach((row) => {
      const meas = input.measurements[row.id] || [];
      if (!hasMeasurements(meas)) {
        simR += meas.length;
        simRow += 1;
        return;
      }
      meas.forEach(() => {
        simR += 1;
        qeExcelRowByRNumber.set(simR, simRow);
        simRow += 1;
      });
      simRow += 1; // section sub-total row
    });
  }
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
      const csQty = num0(crossSectionLinkedQty(cs));
      qeRows.push([idx + 1, desc, unit, isUC ? "सडक क्रस-सेक्सन (औसत अन्त क्षेत्रफल)" : "Road Cross-Section (Average End Area)", "", "", "", "", csQty, ""]);
      qeTotalCellByRowId.set(row.id, `I${qeRow}`);
      qeTotalQtyByRowId.set(row.id, csQty);
      qeRow += 1;
      return;
    }
    if (!hasMeas) {
      const plainQty = num0(row.quantity);
      qeRows.push([idx + 1, desc, unit, "", "", "", "", "", plainQty, ""]);
      qeTotalCellByRowId.set(row.id, `I${qeRow}`);
      qeTotalQtyByRowId.set(row.id, plainQty);
      qeRow += 1;
      return;
    }
    const firstRow = qeRow;
    let sectionTotal = 0;
    meas.forEach((m, mi) => {
      const r = qeRow;
      const isRebar = !!m.rebar;
      /* Global R number for this measurement row (display order across all
         items) — the pre-pass above already mapped it to this Excel row. */
      const resolvedM = qeResolution.byMeasureId.get(m.id) ?? m;
            // Normalize to MeasureRow (resolution map may return MeasureRow[]; take first)
            const resolvedRow = Array.isArray(resolvedM) ? resolvedM[0] : resolvedM;
            // Mirror rowQty(): an all-blank No×L×B×H row contributes 0 (not 1);
      // otherwise blank/0 dimensions count as 1. Rebar: bars × cutLength ×
      // (dia²/162) / 1000, 0 when bars/cutLength are blank.
      const allBlank = !isRebar && num(resolvedRow.no) === 0 && num(resolvedRow.length) === 0 && num(resolvedRow.breadth) === 0 && num(resolvedRow.height) === 0;
      const qtyFormula = isRebar
        ? `IF(OR(ISBLANK(E${r}),ISBLANK(F${r})),0,ROUND(E${r}*F${r}*(G${r}^2/162)/1000,3))`
        : allBlank
          ? "0"
          : `ROUND(IF(OR(ISBLANK(E${r}),E${r}=0),1,E${r})*IF(OR(ISBLANK(F${r}),F${r}=0),1,F${r})*IF(OR(ISBLANK(G${r}),G${r}=0),1,G${r})*IF(OR(ISBLANK(H${r}),H${r}=0),1,H${r}),3)`;
      const signed = m.deduction ? `-${qtyFormula}` : qtyFormula;
      // Cached JS mirror of the signed formula (rowQty semantics).
      const cachedQty = isRebar
        ? (num(m.bars) * num(m.cutLength) * ((num(m.dia) || 12) ** 2 / 162)) / 1000
        : allBlank
                  ? 0
                  : (num(resolvedRow.no) || 1) * (num(resolvedRow.length) || 1) * (num(resolvedRow.breadth) || 1) * (num(resolvedRow.height) || 1);
      const signedCached = m.deduction ? -cachedQty : cachedQty;
      sectionTotal += signedCached;
      qeFormulas.push({ row: r, formula: signed, cached: signedCached });
      /* Linked dimension cells (=R1, =R1.L-0.30, …) become live Excel
         formulas in E/F/G/H pointing at the referenced row's cell. The
         cached value is the app-evaluated numeric (resolvedM). Rebar rows
         keep their static helper values (BBS untouched). */
      if (!isRebar) {
              (["no", "length", "breadth", "height"] as unknown as MeasureField[]).forEach((field) => {
          const rawFormula = measureFieldFormula(m, field);
          if (!rawFormula) return;
          const excelFormula = translateRFormulaToExcel(rawFormula, field, qeCellOf);
          if (!excelFormula) return;
          qeCellFormulas.push({
                      row: r,
                      col: qeFieldCol[field],
                      formula: excelFormula,
                      cached: num0(Number(resolvedRow[field]) || 0),
                    });
        });
      }
      qeRows.push([
        mi === 0 ? idx + 1 : "",
        desc,
        unit,
        `${m.description || ""}${isRebar ? ` (Ø${num(m.dia) || 12}mm × ${num(m.bars)} bars × ${num(m.cutLength)} m)` : ""}`,
        isRebar ? num(m.bars) : num(resolvedRow.no) === 0 ? "" : num(resolvedRow.no),
                isRebar ? num(m.cutLength) : num(resolvedRow.length) === 0 ? "" : num(resolvedRow.length),
                isRebar ? num(m.dia) || 12 : num(resolvedRow.breadth) === 0 ? "" : num(resolvedRow.breadth),
                isRebar ? "" : num(resolvedRow.height) === 0 ? "" : num(resolvedRow.height),
        signedCached,
        m.remarks || "",
      ]);
      qeRow += 1;
    });
    const lastRow = qeRow - 1;
    qeRows.push(["", "", "", qeSubtotalLabel, "", "", "", "", sectionTotal, ""]);
    qeFormulas.push({ row: qeRow, formula: `SUM(I${firstRow}:I${lastRow})`, cached: sectionTotal });
    qeTotalCellByRowId.set(row.id, `I${qeRow}`);
    qeTotalQtyByRowId.set(row.id, sectionTotal);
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
    /* AoC line rate = overhead-free subtotal rate (engine parity):
       overhead is added once at summary level, never embedded here. */
    const rate = block ? block.subtotalRate : r2(unitCostOf(norm, row.id));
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

  /* Clean FIDIC/PPMO description for an AoC line — identical on the AoC and
     BoQ sheets: manual edits verbatim, otherwise re-synthesized from the
     Rate Analysis (mirrors SmartSpecCell.resolveText). The AoC quantity
     link sums the Quantity_Estimate sub-total cells of the line's source
     rows directly (never SUMIF on the description text), so the displayed
     text can be the full generated spec without breaking links. */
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
        ? generateSmartItemDescription(
            input.masterSpecifications?.length
              ? { ...specInput, masterSpecifications: input.masterSpecifications }
              : specInput,
            input.executionMode,
          )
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
  const tpJS = input.fees.tp ? r2(labourCost * (STATUTORY.TP_PCT / 100)) : 0;
  // Engine parity (Index.tsx): overhead is added ONCE at summary level —
  // unitCost() is overhead-free, so Direct here is overhead-free too.
  // Contingency = (Direct + T&P + Overhead) × pct; VAT base (contract) =
  // Direct + T&P + Overhead + Contingency + PS; Grand = Direct + T&P +
  // Overhead + Contingency + PS + VAT. The Rate_Analysis sheet shows the
  // per-item overhead breakdown for display only — its final rate is NOT
  // used as the AoC line rate (that would double-count overhead).
  const contPct = clampContingencyPct(input.aoc.contingencyPct);
  const overheadJS = overheadApplies ? r2((directJS + tpJS) * (STATUTORY.OVERHEAD_PCT / 100)) : 0;
  const contJS = r2(((directJS + tpJS + overheadJS) * contPct) / 100);
  const psJS = num0(input.aoc.provisionalSum);
  const vatBaseJS = isUC ? r2(vatableMaterialCost + tpJS) : r2(directJS + tpJS + overheadJS + contJS + psJS);
  const vatJS = input.fees.vat ? r2(vatBaseJS * (STATUTORY.VAT_PCT / 100)) : 0;
  const grandJS = r2(directJS + tpJS + overheadJS + contJS + psJS + vatJS);
  // UC funding split mirrors computeSummaryOfCost (Net Grant = Allocated −
  // Contingency; Public = Grand − Net Grant) when the caller supplies it.
  const allocJS = num0(input.allocatedBudget) > 0 ? num0(input.allocatedBudget) : grandJS;
  const grantJS = input.summaryOfCost ? num0(input.summaryOfCost.netGrant) : isUC ? Math.max(0, allocJS - contJS) : grandJS;
  const publicJS = input.summaryOfCost ? num0(input.summaryOfCost.publicParticipation) : isUC ? Math.max(0, grandJS - grantJS) : 0;

  /* ---- Assemble sheets ---- */
  const wb = XLSX.utils.book_new();
  const metaRows: Array<Array<string | number>> = [
    [isUC ? "योजनाको नाम" : "Project Name", input.project.name],
    [isUC ? "योजना कोड" : "Project Code", formatDisplayProjectCode(input.project.code)],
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
      isUC ? "भ्याट लाग्ने" : "Is_Vatable",
      isUC ? "एकाइ" : "Unit",
      isUC ? "वर्ग" : "Category",
      isUC ? "कुञ्जी" : "Key",
      isUC ? "कुल प्रयोग परिमाण" : "Total Qty Used",
    ],
    ...drRows,
  ]);
  drSheet["!cols"] = [{ wch: 7 }, { wch: 38 }, { wch: 38 }, { wch: 16 }, { wch: 12 }, { wch: 10 }, { wch: 14 }, { wch: 26 }, { wch: 16 }];
  for (let r = drFirstData; r <= drLastData; r++) {
    fmtCell(drSheet, `D${r}`, MONEY_FMT);
    fmtCell(drSheet, `I${r}`, QTY_FMT);
  }
  // Total Qty Used (I) is a LIVE SUMPRODUCT: Σ over every Rate_Analysis
  // resource row with this key of Coefficient × (that BOQ row's
  // Quantity_Estimate total). Editing any coefficient or measurement in
  // Excel therefore flows straight into District_Rates — and the UC VAT
  // base SUMPRODUCT on the AoC sheet prices against it.
  if (raBlocks.length && drLastData >= drFirstData) {
    const raFirst = raBlocks[0].firstResRow;
    const raLast = raBlocks[raBlocks.length - 1].lastResRow;
    const qeFirst = qeFirstData;
    const qeLast = qeLastData;
    rateRowOf.forEach((drExcelRow, key) => {
      const terms = raBlocks
        .filter((b) => b.amountByRow.size > 0 && Object.prototype.hasOwnProperty.call(b.norm.resources || {}, key))
        .map((b) => {
          // Coefficient cells for this key inside the block (usually one).
          const coeffCells: string[] = [];
          for (let r = b.firstResRow; r <= b.lastResRow; r++) {
            const rowArr = raRows[r - (RA_HDR + 1)];
            if (rowArr && rowArr[1] === key) coeffCells.push(`C${r}`);
          }
          const qeCell = qeTotalCellByRowId.get(b.rowId) || "I1";
          const coeffExpr = coeffCells.length ? coeffCells.join("+") : "0";
          return `(${coeffExpr})*'Quantity_Estimate'!${qeCell}`;
        });
      if (terms.length) {
        setFormulaCell(drSheet, drExcelRow - 1, 8, terms.join("+"), num0(qtyUsedByKey.get(key) || 0), QTY_FMT);
      }
      void raFirst;
      void raLast;
      void qeFirst;
      void qeLast;
    });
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
      // Rate (D): live link to the District_Rates master rate cell — unless
      // this BOQ row carries a Tab 3 override, which stays a static value.
      const key = (raRows[r - (RA_HDR + 1)] || [])[1] as string | undefined;
      const dr = key ? rateRowOf.get(key) : undefined;
      if (key && dr && !hasOverride(b.rowId, key)) {
        setFormulaCell(raSheet, r - 1, 3, `District_Rates!D${dr}`, num0(effRate(b.rowId, key)), MONEY_FMT);
      }
      // Amount (F): coefficient cell × District_Rates rate (override rows
      // price against the static override Rate cell D instead).
      if (key && dr && !hasOverride(b.rowId, key)) {
        setFormulaCell(raSheet, r - 1, 5, `C${r}*District_Rates!D${dr}`, b.amountByRow.get(r) || 0, MONEY_FMT);
      } else if (key) {
        setFormulaCell(raSheet, r - 1, 5, `C${r}*D${r}`, b.amountByRow.get(r) || 0, MONEY_FMT);
      }
    }
    // Sub-Total / Overhead / Final Approved Unit Rate — all live formulas.
    if (b.lastResRow >= b.firstResRow) {
      setFormulaCell(raSheet, b.subtotalRow - 1, 5, `SUM(F${b.firstResRow}:F${b.lastResRow})`, b.subtotal, MONEY_FMT);
    }
    setFormulaCell(
      raSheet,
      b.overheadRow - 1,
      5,
      overheadApplies ? `ROUND(F${b.subtotalRow}*${STATUTORY.OVERHEAD_PCT / 100},2)` : "0",
      b.overhead,
      MONEY_FMT,
    );
    setFormulaCell(raSheet, b.finalRow - 1, 5, `ROUND(F${b.subtotalRow}+F${b.overheadRow},2)`, b.finalRate, MONEY_FMT);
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
  // Quantity (I): every measurement row + section sub-total is a live
  // formula (product of No×L×B×H with blank/0-as-1, or SUM of the section).
  qeFormulas.forEach(({ row, formula, cached }) => {
    setFormulaCell(qeSheet, row - 1, 8, formula, cached, QTY_FMT);
  });
  // Linked dimension cells (E/F/G/H): true live Excel formulas translated
  // from =R<n> references (e.g. =F8, =F8-0.3), cached with the evaluated
  // numeric so the sheet reads correctly before Excel recalculates.
  qeCellFormulas.forEach(({ row, col, formula, cached }) => {
    setFormulaCell(qeSheet, row - 1, col, formula, cached, QTY_FMT);
  });
  setupPrint(qeSheet, { orientation: "landscape", repeatRows: `${QE_HDR}:${QE_HDR}` });
  XLSX.utils.book_append_sheet(wb, qeSheet, "Quantity_Estimate");

  /* ================= 5. AoC =================
     Columns: A S.N. · B Description · C Unit · D Quantity · E Rate ·
     F Amount. The AOA carries plain cached values; every calculated cell
     is overwritten with setFormulaCell afterwards:
       Quantity = 'Quantity_Estimate'!I<total> (+ … for merged sources)
       Rate     = 'Rate_Analysis'!F<finalRow>
       Amount   = ROUND(D<row>*E<row>,2)
       Direct   = SUM(F<first>:F<last>)
       T&P      = ROUND(SUMPRODUCT(labour rows)*STATUTORY.TP_PCT/100,2)  (live, see below)
       Conting. = ROUND((F<direct>+F<tp>)*<pct>/100,2)
       VAT Base = UC: SUMPRODUCT over District_Rates (Category=सामग्री,
                  Is_Vatable=TRUE) × Total Qty Used × Rate + T&P
                  Contract: Direct+T&P+Contingency+PS
       VAT      = ROUND(F<vatBase>*STATUTORY.VAT_PCT/100,2)
       Grand    = Direct+T&P+Contingency+PS+VAT
       Grant    = MAX(0,AllocatedBudget-F<contingency>)   (UC)
       Public   = MAX(0,F<grand>-F<grant>)                (UC)
       Public % = IF(F<grand>=0,0,F<public>/F<grand>)     (UC) */
  const aocFirstData = AOC_HDR + 1;
  const aocRows: Array<Array<string | number>> = [];
  const aocRowByLine = new Map<AocLine, number>();
  type AocFormula = { row: number; col: number; formula: string; cached: number; fmt?: string };
  const aocFormulas: AocFormula[] = [];
  let aocRow = aocFirstData;
  aocLines.forEach((line) => {
    const block = raBlockByRowId.get(line.sourceRowIds[0]);
    /* Quantity links to the Quantity_Estimate sub-total cells of this
       line's source rows directly — the displayed description is the full
       generated spec, which never matches the raw norm text in column B,
       so a description-keyed SUMIF would return zero. */
    const qtyFormula = line.sourceRowIds
      .map((id) => `'Quantity_Estimate'!${qeTotalCellByRowId.get(id) || "I1"}`)
      .join("+");
    const qtyCached = line.sourceRowIds.reduce((s, id) => s + (qeTotalQtyByRowId.get(id) || 0), 0);
    aocFormulas.push({ row: aocRow, col: 3, formula: qtyFormula, cached: qtyCached, fmt: QTY_FMT });
    if (block) {
      aocFormulas.push({ row: aocRow, col: 4, formula: `'Rate_Analysis'!F${block.subtotalRow}`, cached: block.subtotalRate, fmt: MONEY_FMT });
    }
    aocFormulas.push({ row: aocRow, col: 5, formula: `ROUND(D${aocRow}*E${aocRow},2)`, cached: line.amount, fmt: MONEY_FMT });
    aocRows.push([
      aocRow - aocFirstData + 1,
      excelDescForLine(line),
      line.unit,
      qtyCached,
      line.rate,
      line.amount,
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
    directJS,
  ]);
  if (aocLastData >= aocFirstData) {
    aocFormulas.push({ row: aocDirectRow, col: 5, formula: `SUM(F${aocFirstData}:F${aocLastData})`, cached: directJS, fmt: MONEY_FMT });
  }
  aocRow += 1;
  const aocTpRow = aocRow;
  aocRows.push([
    "",
    isUC ? "औजार तथा उपकरण (श्रम लागतको ३%)" : "Tools & Plants (3% on Labour)",
    "",
    "",
    "",
    tpJS,
  ]);
  // T&P = 3% of labour cost, LIVE: SUMPRODUCT over District_Rates labour
  // rows (Category = जनशक्ति/Manpower) × Total Qty Used × Rate. Falls back
  // to a static 0 formula when the T&P fee toggle is off.
  const labourCatLabel = isUC ? "जनशक्ति" : "Manpower";
  const tpFormula = input.fees.tp && drLastData >= drFirstData
    ? `ROUND(SUMPRODUCT((District_Rates!$G$${drFirstData}:$G$${drLastData}="${labourCatLabel}")*District_Rates!$I$${drFirstData}:$I$${drLastData}*District_Rates!$D$${drFirstData}:$D$${drLastData})*${STATUTORY.TP_PCT / 100},2)`
    : "0";
  aocFormulas.push({ row: aocTpRow, col: 5, formula: tpFormula, cached: tpJS, fmt: MONEY_FMT });
  aocRow += 1;
  const aocOhRow = aocRow;
  aocRows.push([
    "",
    isUC ? "ठेकेदार ओभरहेड (०%)" : "Contractor Overhead (15%)",
    "",
    "",
    "",
    overheadJS,
  ]);
  aocFormulas.push({
    row: aocOhRow,
    col: 5,
    formula: overheadApplies ? `ROUND((F${aocDirectRow}+F${aocTpRow})*${STATUTORY.OVERHEAD_PCT / 100},2)` : "0",
    cached: overheadJS,
    fmt: MONEY_FMT,
  });
  aocRow += 1;
  const aocContRow = aocRow;
  aocRows.push([
    "",
    isUC ? `भौतिक आकस्मिकता (${contPct}%)` : `Physical Contingency (${contPct}%)`,
    "",
    "",
    "",
    contJS,
  ]);
  aocFormulas.push({ row: aocContRow, col: 5, formula: `ROUND((F${aocDirectRow}+F${aocTpRow}+F${aocOhRow})*${contPct}/100,2)`, cached: contJS, fmt: MONEY_FMT });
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
    psJS,
  ]);
  aocRow += 1;
  const aocVatBaseRow = aocRow;
  // UC: 13% VAT only on vatable materials — live SUMPRODUCT over
  // District_Rates (Category = सामग्री, Is_Vatable = TRUE) × Total Qty Used
  // × Rate, plus T&P. Contract: VAT on the full pre-VAT total (Direct +
  // T&P + Overhead + Contingency + PS) — engine parity (Index.tsx).
  const ucVatBaseFormula = `ROUND(SUMPRODUCT((District_Rates!$G$${drFirstData}:$G$${drLastData}="सामग्री")*(District_Rates!$E$${drFirstData}:$E$${drLastData}=TRUE)*District_Rates!$I$${drFirstData}:$I$${drLastData}*District_Rates!$D$${drFirstData}:$D$${drLastData})+F${aocTpRow},2)`;
  aocRows.push([
    "",
    isUC ? "भ्याट आधार (भ्याट लाग्ने सामग्री मात्र)" : "VAT Base",
    "",
    "",
    "",
    vatBaseJS,
  ]);
  aocFormulas.push({
    row: aocVatBaseRow,
    col: 5,
    formula: isUC ? ucVatBaseFormula : `F${aocDirectRow}+F${aocTpRow}+F${aocOhRow}+F${aocContRow}+F${aocPsRow}`,
    cached: vatBaseJS,
    fmt: MONEY_FMT,
  });
  aocRow += 1;
  const aocVatRow = aocRow;
  aocRows.push([
    "",
    isUC ? "भ्याट (१३%)" : "VAT (13%)",
    "",
    "",
    "",
    vatJS,
  ]);
  aocFormulas.push({
    row: aocVatRow,
    col: 5,
    formula: input.fees.vat ? `ROUND(F${aocVatBaseRow}*${STATUTORY.VAT_PCT / 100},2)` : "0",
    cached: vatJS,
    fmt: MONEY_FMT,
  });
  aocRow += 1;
  const aocGrandRow = aocRow;
  // Grand = Direct + T&P + Overhead + Contingency + PS + VAT (engine
  // parity). In UC mode the VAT base is selective, so the grand total
  // must NOT be VatBase + VAT — it is the full pre-VAT total + VAT.
  aocRows.push([
    "",
    isUC ? "कुल लागत (भ्याट सहित)" : "GRAND TOTAL COST",
    "",
    "",
    "",
    grandJS,
  ]);
  aocFormulas.push({
    row: aocGrandRow,
    col: 5,
    formula: `F${aocDirectRow}+F${aocTpRow}+F${aocOhRow}+F${aocContRow}+F${aocPsRow}+F${aocVatRow}`,
    cached: grandJS,
    fmt: MONEY_FMT,
  });
  aocRow += 1;
  let aocGrantRow = 0;
  let aocPublicRow = 0;
  let aocPublicPctRow = 0;
  let aocNetRow = 0;
  if (isUC) {
    // Mirror computeSummaryOfCost: Net Grant = Allocated − Contingency
    // (floored at 0); Public = Grand − Net Grant. Allocated falls back to
    // the Grand Total when no budget is set (public = contingency share).
    // Allocated Budget lives on the Summary sheet (C<H+16>) so editing it
    // in Excel re-splits Grant/Public live; falls back to the Grand Total
    // cell when no budget was set in the app.
    const allocCell = num0(input.allocatedBudget) > 0 ? `Summary!C${H + 16}` : `F${aocGrandRow}`;
    aocGrantRow = aocRow;
    aocRows.push([
      "",
      "गाउँपालिका अनुदान",
      "",
      "",
      "",
      grantJS,
    ]);
    aocFormulas.push({ row: aocGrantRow, col: 5, formula: `MAX(0,${allocCell}-F${aocContRow})`, cached: grantJS, fmt: MONEY_FMT });
    aocRow += 1;
    aocPublicRow = aocRow;
    aocRows.push([
      "",
      "जनसहभागिता रकम",
      "",
      "",
      "",
      publicJS,
    ]);
    aocFormulas.push({ row: aocPublicRow, col: 5, formula: `MAX(0,F${aocGrandRow}-F${aocGrantRow})`, cached: publicJS, fmt: MONEY_FMT });
    aocRow += 1;
    aocPublicPctRow = aocRow;
    aocRows.push([
      "",
      "जनसहभागिता प्रतिशत",
      "",
      "",
      "",
      grandJS > 0 ? publicJS / grandJS : 0,
    ]);
    aocFormulas.push({ row: aocPublicPctRow, col: 5, formula: `IF(F${aocGrandRow}=0,0,F${aocPublicRow}/F${aocGrandRow})`, cached: grandJS > 0 ? publicJS / grandJS : 0, fmt: PCT_FMT });
    aocRow += 1;
    aocNetRow = aocRow;
    aocRows.push([
      "",
      "खुद गाउँपालिका भुक्तानी रकम",
      "",
      "",
      "",
      grantJS,
    ]);
    aocFormulas.push({ row: aocNetRow, col: 5, formula: `F${aocGrantRow}`, cached: grantJS, fmt: MONEY_FMT });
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
  // Overwrite every calculated AoC cell with a TRUE live formula object.
  aocFormulas.forEach(({ row, col, formula, cached, fmt }) => {
    setFormulaCell(aocSheet, row - 1, col, formula, cached, fmt || MONEY_FMT);
  });
  setupPrint(aocSheet, { orientation: "portrait", repeatRows: `${AOC_HDR}:${AOC_HDR}` });
  XLSX.utils.book_append_sheet(wb, aocSheet, "AoC");

  /* ================= 6. BoQ =================
     Columns: A S.N. · B Description · C Unit · D Quantity · E Rate ·
     F Amount (UC) — contract adds F Contractor Quoted Rate (editable
     input) and G Amount. Every calculated cell is a live formula:
       Quantity = 'AoC'!D<row> · Rate = 'AoC'!E<row>
       Amount   = ROUND(D<row>*E<row>,2)  (UC) / ROUND(D<row>*F<row>,2) (contract)
       Sub-Total / VAT / Grand Total link to the AoC totals. */
  const boqFirstData = BOQ_HDR + 1;
  const boqRows: Array<Array<string | number>> = [];
  type BoqFormula = { row: number; col: number; formula: string; cached: number; fmt?: string };
  const boqFormulas: BoqFormula[] = [];
  let boqRow = boqFirstData;
  aocLines.forEach((line, i) => {
    const aocExcelRow = aocRowByLine.get(line) || 0;
    /* Identical clean phrasing as the AoC sheet (excelDescForLine). */
    const fullDesc = excelDescForLine(line);
    if (aocExcelRow) {
      boqFormulas.push({ row: boqRow, col: 3, formula: `'AoC'!D${aocExcelRow}`, cached: line.qty, fmt: QTY_FMT });
      boqFormulas.push({ row: boqRow, col: 4, formula: `'AoC'!E${aocExcelRow}`, cached: line.rate, fmt: MONEY_FMT });
    }
    if (isUC) {
      boqFormulas.push({ row: boqRow, col: 5, formula: `ROUND(D${boqRow}*E${boqRow},2)`, cached: line.amount, fmt: MONEY_FMT });
      boqRows.push([i + 1, fullDesc, line.unit, line.qty, line.rate, line.amount]);
    } else {
      const quoted = num(input.quotedRates[line.sourceRowIds[0]]);
      const quotedCell = quoted > 0 ? quoted : num0(line.rate);
      const quotedAmount = r2(line.qty * quotedCell);
      boqFormulas.push({ row: boqRow, col: 6, formula: `ROUND(D${boqRow}*F${boqRow},2)`, cached: quotedAmount, fmt: MONEY_FMT });
      boqRows.push([
        i + 1,
        fullDesc,
        line.unit,
        line.qty,
        line.rate,
        quotedCell,
        quotedAmount,
      ]);
    }
    boqRow += 1;
  });
  const boqLastData = boqRow - 1;
  const boqSubtotalRow = boqRow;
  const boqDirectCached = directJS;
  if (isUC) {
    boqRows.push(["", "प्रत्यक्ष लागत उप-जम्मा", "", "", "", boqDirectCached]);
    if (boqLastData >= boqFirstData) {
      boqFormulas.push({ row: boqSubtotalRow, col: 5, formula: `SUM(F${boqFirstData}:F${boqLastData})`, cached: boqDirectCached, fmt: MONEY_FMT });
    }
  } else {
    const quotedSubtotal = r2(aocLines.reduce((s, l) => {
      const q = num(input.quotedRates[l.sourceRowIds[0]]);
      return s + l.qty * (q > 0 ? q : l.rate);
    }, 0));
    boqRows.push(["", "Direct Cost Sub-Total", "", "", "", "", quotedSubtotal]);
    if (boqLastData >= boqFirstData) {
      boqFormulas.push({ row: boqSubtotalRow, col: 6, formula: `SUM(G${boqFirstData}:G${boqLastData})`, cached: quotedSubtotal, fmt: MONEY_FMT });
    }
  }
  boqRow += 1;
  const boqVatRow = boqRow;
  if (isUC) {
    boqRows.push(["", "भ्याट (१३%)", "", "", "", vatJS]);
    boqFormulas.push({ row: boqVatRow, col: 5, formula: `'AoC'!F${aocVatRow}`, cached: vatJS, fmt: MONEY_FMT });
  } else {
    const quotedSubtotal = r2(aocLines.reduce((s, l) => {
      const q = num(input.quotedRates[l.sourceRowIds[0]]);
      return s + l.qty * (q > 0 ? q : l.rate);
    }, 0));
    const boqVatCached = input.fees.vat ? r2(quotedSubtotal * (STATUTORY.VAT_PCT / 100)) : 0;
    boqRows.push(["", `VAT (${STATUTORY.VAT_PCT}%)`, "", "", "", "", boqVatCached]);
    boqFormulas.push({
      row: boqVatRow,
      col: 6,
      formula: input.fees.vat ? `ROUND(G${boqSubtotalRow}*${STATUTORY.VAT_PCT / 100},2)` : "0",
      cached: boqVatCached,
      fmt: MONEY_FMT,
    });
  }
  boqRow += 1;
  const boqGrandRow = boqRow;
  if (isUC) {
    boqRows.push(["", "कुल जम्मा", "", "", "", grandJS]);
    boqFormulas.push({ row: boqGrandRow, col: 5, formula: `'AoC'!F${aocGrandRow}`, cached: grandJS, fmt: MONEY_FMT });
  } else {
    const quotedSubtotal = r2(aocLines.reduce((s, l) => {
      const q = num(input.quotedRates[l.sourceRowIds[0]]);
      return s + l.qty * (q > 0 ? q : l.rate);
    }, 0));
    const boqVatCached = input.fees.vat ? r2(quotedSubtotal * (STATUTORY.VAT_PCT / 100)) : 0;
    boqRows.push(["", "GRAND TOTAL", "", "", "", "", r2(quotedSubtotal + boqVatCached)]);
    boqFormulas.push({ row: boqGrandRow, col: 6, formula: `G${boqSubtotalRow}+G${boqVatRow}`, cached: r2(quotedSubtotal + boqVatCached), fmt: MONEY_FMT });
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
  // Overwrite every calculated BoQ cell with a TRUE live formula object.
  boqFormulas.forEach(({ row, col, formula, cached, fmt }) => {
    setFormulaCell(boqSheet, row - 1, col, formula, cached, fmt || MONEY_FMT);
  });
  setupPrint(boqSheet, { orientation: "landscape", repeatRows: `${BOQ_HDR}:${BOQ_HDR}` });
  XLSX.utils.book_append_sheet(wb, boqSheet, "BoQ");

  /* ================= 1. Summary (built last, appended first) =================
     Every financial figure is a live cross-sheet formula into the AoC
     sheet (Direct Cost, T&P, Contingency, PS, VAT, Grand Total, and for
     UC the Allocated Budget / Grant / Public Contribution split). */
  const sumTitle = isUC ? "योजना सारांश" : "Project Summary";
  const sig = input.signatures;
  const sumRows: Array<Array<string | number>> = [
    ...headerLines.map((l) => [l]),
    [sumTitle],
    ...metaRows,
    [],
    [isUC ? "वित्तीय सारांश" : "Financial Summary", "", isUC ? "रकम (रु.)" : "Amount (NRs.)"],
    [isUC ? "प्रत्यक्ष लागत" : "Direct Cost", "", directJS],
    [isUC ? "औजार तथा उपकरण" : "Tools & Plants", "", tpJS],
    [isUC ? `भौतिक आकस्मिकता (${contPct}%)` : `Physical Contingency (${contPct}%)`, "", contJS],
    [isUC ? "प्रावधान रकम (PS)" : "Provisional Sum (PS)", "", psJS],
    [isUC ? "भ्याट (१३%)" : "VAT (13%)", "", vatJS],
    [isUC ? "कुल लागत" : "Grand Total", "", grandJS],
  ];
  if (isUC) {
    sumRows.push(
      ["विनियोजित बजेट", "", allocJS],
      ["गाउँपालिका अनुदान", "", grantJS],
      ["जनसहभागिता रकम", "", publicJS],
      ["जनसहभागिता प्रतिशत", "", grandJS > 0 ? publicJS / grandJS : 0],
      ["खुद गाउँपालिका भुक्तानी रकम", "", grantJS],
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
    fmtCell(sumSheet, `C${sumDirectRow + 5}`, MONEY_FMT); // allocated budget
    fmtCell(sumSheet, `C${sumDirectRow + 6}`, MONEY_FMT); // grant
    fmtCell(sumSheet, `C${sumDirectRow + 7}`, MONEY_FMT); // public amount
    fmtCell(sumSheet, `C${sumDirectRow + 8}`, PCT_FMT); // public %
    fmtCell(sumSheet, `C${sumDirectRow + 9}`, MONEY_FMT); // net payable
  }
  // Overwrite every Summary financial cell with a TRUE live formula object
  // linked to the AoC sheet. Row map (1-based Excel rows, col C = idx 2):
  //   Direct = sumDirectRow-1 · T&P = +0 · Contingency = +1 · PS = +2 ·
  //   VAT = +3 · Grand = +4 · Allocated = +5 · Grant = +6 · Public = +7 ·
  //   Public % = +8 · Net Payable = +9.
  // (Allocated Budget is an editable input cell the AoC grant formula
  // reads back, so editing it in Excel re-splits the grant live.)
  setFormulaCell(sumSheet, sumDirectRow - 1, 2, `'AoC'!F${aocDirectRow}`, directJS, MONEY_FMT);
  setFormulaCell(sumSheet, sumDirectRow, 2, `'AoC'!F${aocTpRow}`, tpJS, MONEY_FMT);
  setFormulaCell(sumSheet, sumDirectRow + 1, 2, `'AoC'!F${aocContRow}`, contJS, MONEY_FMT);
  setFormulaCell(sumSheet, sumDirectRow + 2, 2, `'AoC'!F${aocPsRow}`, psJS, MONEY_FMT);
  setFormulaCell(sumSheet, sumDirectRow + 3, 2, `'AoC'!F${aocVatRow}`, vatJS, MONEY_FMT);
  setFormulaCell(sumSheet, sumDirectRow + 4, 2, `'AoC'!F${aocGrandRow}`, grandJS, MONEY_FMT);
  if (isUC) {
    // Allocated Budget (row sumDirectRow+5 = H+16): editable input cell
    // the AoC grant formula reads back (Summary!C<H+16>), so changing it
    // in Excel instantly re-splits Grant vs Public Contribution. When no
    // budget was set in the app it mirrors the AoC Grand Total live (app
    // fallback: allocated = grand) instead of a frozen number.
    if (!(num0(input.allocatedBudget) > 0)) {
      setFormulaCell(sumSheet, sumDirectRow + 5, 2, `'AoC'!F${aocGrandRow}`, allocJS, MONEY_FMT);
    }
    setFormulaCell(sumSheet, sumDirectRow + 6, 2, `'AoC'!F${aocGrantRow}`, grantJS, MONEY_FMT);
    setFormulaCell(sumSheet, sumDirectRow + 7, 2, `'AoC'!F${aocPublicRow}`, publicJS, MONEY_FMT);
    setFormulaCell(sumSheet, sumDirectRow + 8, 2, `'AoC'!F${aocPublicPctRow}`, grandJS > 0 ? publicJS / grandJS : 0, PCT_FMT);
    setFormulaCell(sumSheet, sumDirectRow + 9, 2, `'AoC'!F${aocNetRow}`, grantJS, MONEY_FMT);
  }
  setupPrint(sumSheet, { orientation: "portrait" });
  // Insert Summary as the FIRST sheet while keeping the append order above.
  wb.SheetNames.unshift("Summary");
  wb.Sheets["Summary"] = sumSheet;

  // Force Excel to recalculate every formula on open (cached `v` values
  // display immediately; fullCalcOnLoad then verifies/recomputes live).
  // SheetJS `WBProps` types omit CalcPr, so assign via a structural cast.
  (wb as { Workbook?: unknown }).Workbook = { CalcPr: { fullCalcOnLoad: true } };

  return wb;
};

/** Build and download `<Project_Code>_Estimate_Workbook.xlsx`. */
export const downloadEstimateWorkbook = (input: WorkbookInput): string => {
  const wb = buildEstimateWorkbook(input);
  const code = slug(formatDisplayProjectCode(input.project.code) || input.project.name || "estimate");
  const fileName = `${code}_Estimate_Workbook.xlsx`;
  // Belt-and-braces: ensure the calc flag is present even if the builder
  // changes, so Excel always recalculates on load.
  (wb as { Workbook?: unknown }).Workbook = { CalcPr: { fullCalcOnLoad: true } };
  XLSX.writeFile(wb, fileName);
  return fileName;
};
