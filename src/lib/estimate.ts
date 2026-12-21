/** AOC statutory additions.
 * - Contract mode: the 15% Contractor Overhead & Profit and the item-level
 *   3% T&P are ALREADY embedded in each item's Final Unit Rate (Rate
 *   Analysis), so `direct` here is the Total Civil Works Cost INCLUSIVE of
 *   overhead (Σ Qty × Final Unit Rate). tp/overhead are forced to 0 so they
 *   can never be double-counted at summary level:
 *     Contingencies = (Contingency % / 100) × Total Civil Works Cost
 *     Sub-Total (Exclusive of VAT) = Civil + Contingencies + PS
 *     VAT = 13% × Sub-Total (the engine derives the base itself from the
 *     Sub-Total; the caller's vatBase is ignored in contract mode)
 *     Grand = Civil + Contingencies + PS + VAT
 * - User Committee mode (unchanged): T&P = 3% of labour and Overhead = 0%
 *   are added at summary level; contingency is on (Direct + T&P + Overhead);
 *   VAT is selective (13% on isVatable materials only, computed upstream).
 *     Grand = Direct + T&P + Overhead + Contingency + PS + VAT
 */

import { executionModeConfig, STATUTORY, type ExecutionMode } from "./constants";
export type { ExecutionMode } from "./constants";

/* ------------------------------------------------------------------ */
/* Types                                                              */
/* ------------------------------------------------------------------ */

/** AOC input settings — editable by the engineer in Tab 4. */
export interface AocSettings {
  /** Physical contingency percentage (default 4%). */
  contingencyPct: number;
  /** Provisional sum amount (NRs.). */
  provisionalSum: number;
  /** Optional note for the provisional sum (e.g. "Insurance / Lab Test"). */
  provisionalNote?: string;
  /** Public contribution percentage (जनसहभागिता) — UC mode only, clamped 0–30%. */
  publicContributionPct: number;
}

/** AOC computed totals returned by computeAocTotals. */
export interface AocTotals {
  direct: number;
  tp: number;
  overhead: number;
  contingency: number;
  provisionalSum: number;
  subTotal: number;
  vatBase: number;
  vat: number;
  grand: number;
  publicContribution: number;
  netPayable: number;
}

/** Summary of Cost (Grant vs Public Participation) for the funding box. */
export interface SummaryOfCost {
  directSubtotal: number;
  contingencyAmount: number;
  contingencyPct: number;
  totalProjectCost: number;
  allocatedBudget: number;
  netGrant: number;
  netGrantPct: number;
  publicParticipation: number;
  publicParticipationPct: number;
}

/** Completion certificate settings (Tab 7). */
export interface CompletionSettings {
  certificateTitle?: string;
  contractorName?: string;
  agreementNo?: string;
  agreementDate?: string;
  workOrderNo?: string;
  completionDate?: string;
  remarks?: string;
  /** Official Variation Order (अनुसूची ७.१) fields — additive, contract mode. */
  variationOrderNo?: string;
  variationOrderDate?: string;
  variationQuantities?: Record<string, number>;
  variationRates?: Record<string, number>;
  voAbove25Rates?: Record<string, number>;
  variationRemarks?: Record<string, string>;
  /** Work Completion Report header — additive. */
  workOrderDate?: string;
  scheduledCompletionDate?: string;
  timeExtensionVoDate?: string;
  actualCompletionDate?: string;
  justificationVariation?: string;
  voProvisionalSum?: number;
  /** Two-stage acceptance & completion (Rules 117 & 118) — additive. */
  reportDate?: string;
  dlpDays?: number;
  dlpInspectionStatus?: "none" | "no-defects" | "rectified";
  dlpInspectionDate?: string;
  dlpInspectionRemarks?: string;
}

/** Final Bill settings (Tab 8). */
export interface FinalBillSettings {
  retentionRelease?: number;
  retentionHeld?: number;
  dlpMonths?: number;
  otherAdjustments?: number;
  finalBillDate?: string;
  finalBillRemarks?: string;
}

/** IPC Bill (Running Bill) structure. */
export interface IpcBill {
  id: string;
  label: string;
  date: string;
  quantities: Record<string, number>;
  measurements: Record<string, MeasureRow[]>;
  measurementMode: Record<string, IpcMeasureMode>;
  syncedRowIds: string[];
  retentionPct: number;
  tdsPct: number;
  mobAdvanceRecovery: number;
  note?: string;
  /** Official Thekka Bill header metadata (additive, contract mode). */
  contractId?: string;
  billSequence?: string;
  workOrderDate?: string;
  scheduledCompletionDate?: string;
  timeExtensionDate?: string;
  actualCompletionDate?: string;
  contractorName?: string;
  projectName?: string;
  wardLocation?: string;
  otherDeductions?: number;
  provisionalSumThisBill?: number;
  chequeNo?: string;
  chequeDate?: string;
  remarks?: Record<string, string>;
}

/** IPC measurement mode per row. */
export type IpcMeasureMode = "lump" | "rows";

/** Extended IPC BOQ item with billing computation fields. */
export interface IpcBoqItem {
  rowId: string;
  desc: string;
  unit: string;
  qty: number;
    rate: number;
    quotedRate?: number;
    deptRate?: number;
    amount: number;
    breakdownSources?: BreakdownSource[];
    spec_id?: string;
  // Billing computation fields (added by computeIpcItems)
  item?: { rowId: string; desc: string; unit: string };
  agreementQty?: number;
  previousQty?: number;
  currentQty?: number;
  upToDateQty?: number;
  previousAmount?: number;
  currentAmount?: number;
  upToDateAmount?: number;
  remainingQty?: number;
  agreementAmount?: number;
  executedQty?: number;
  executedAmount?: number;
  variationQty?: number;
  variationRate?: number;
  variationAmount?: number;
  variationPct?: number;
  boqQty?: number;
  boqRate?: number;
  boqAmount?: number;
  uptoQty?: number;
  uptoAmount?: number;
  thisQty?: number;
  thisAmount?: number;
  sn?: number;
  remarks?: string;
}

/** Breakdown source from measurements/cross-sections. */
export interface BreakdownSource {
  label: string;
  quantity: number;
  unit: string;
  deduction: boolean;
  amount: number;
}

/** Measurement sheet row (Tab 2). */
export interface MeasureRow {
  id: string;
  description: string;
  no: number;
  length: number;
  breadth: number;
  height: number;
  deduction: boolean;
  remarks?: string;
  noExpr?: string;
  lengthExpr?: string;
  breadthExpr?: string;
  heightExpr?: string;
  formulaNo?: string;
  formulaL?: string;
  formulaB?: string;
  formulaH?: string;
  rebar?: boolean;
  dia?: number;
  bars?: number;
  cutLength?: number;
}

/** Pasted measurement row (from Excel import). */
export interface PastedMeasureRow {
  description: string;
  no?: number;
  length: number;
  breadth: number;
  height: number;
  remarks?: string;
  deduction?: boolean;
}

/** Cross-section data (road). */
export interface CrossSectionData {
  linkTo: "cut" | "fill";
  rows: CrossSectionRow[];
}

/** Cross-section row. */
export interface CrossSectionRow {
  id: string;
  chainage: number;
  cutArea: number;
  fillArea: number;
  interval?: number;
  cutExpr?: string;
  fillExpr?: string;
}

/** Pasted cross-section row (from Excel import). */
export interface PastedCrossSectionRow {
  chainage: number;
  cutArea: number;
  fillArea: number;
}

/** Project detail fields (Tab 1). */
export interface ProjectDetail {
  budgetHead?: string;
  tole?: string; // Village Development Committee name (नेपाली: तोले)
  ucName?: string; // User Committee name (उपभोक्ता समिति नाम)
  committeeOrContractor?: string; // Committee or Contractor name
  ucChairTreasurer?: string; // UC Chair/Treasurer name
  agreementNo?: string;
  agreementDate?: string;
  agreementAmount?: number; // Agreement amount (if different from budget)
  intendedCompletionDate?: string;
  performanceBondInfo?: string; // Performance bond details
  startDate?: string;
  completionDate?: string;
  scope?: string;
  photos?: { pre: string; mid: string; final: string };
  /** Additional fields used in components */
  contractorName?: string;
  contractAgreementNo?: string;
}

/* ------------------------------------------------------------------ */
/* Constants                                                          */
/* ------------------------------------------------------------------ */

/** Default AOC settings — single source of truth for fallback values. */
export const DEFAULT_AOC: AocSettings = {
  contingencyPct: STATUTORY.CONTINGENCY_DEFAULT_PCT,
  provisionalSum: 0,
  provisionalNote: "",
  publicContributionPct: STATUTORY.PUBLIC_CONTRIBUTION_DEFAULT_PCT,
};

/** Default Completion settings. */
export const DEFAULT_COMPLETION: CompletionSettings = {
  certificateTitle: "WORK COMPLETION CERTIFICATE",
  contractorName: "",
  agreementNo: "",
  agreementDate: "",
  workOrderNo: "",
  completionDate: "",
  remarks: "",
  dlpDays: STATUTORY.DLP_DAYS,
  dlpInspectionStatus: "none",
};

/** Default Final Bill settings. */
export const DEFAULT_FINAL_BILL: FinalBillSettings = {
  retentionRelease: 0,
  retentionHeld: 0,
  dlpMonths: STATUTORY.DLP_MONTHS,
  otherAdjustments: 0,
  finalBillDate: "",
  finalBillRemarks: "",
};

/** Default Project Detail. */
export const DEFAULT_PROJECT_DETAIL: ProjectDetail = {
  budgetHead: "",
  agreementNo: "",
  agreementDate: "",
  startDate: "",
  completionDate: "",
  scope: "",
  photos: { pre: "", mid: "", final: "" },
};

/** Execution mode labels for UI. */
export const EXECUTION_MODE_LABELS = {
  user_committee: { en: "User Committee", ne: "उपभोक्ता समिति" },
  contract: { en: "Contract / Tender", ne: "ठेक्का" },
} as const;

/** AOC head titles for grouping. */
export const AOC_HEADS = [
  { id: 1, no: 1, titleEn: "Earthwork & Site Clearance", titleNe: "माटो खन्ने तथा साइट सफाइ" },
  { id: 2, no: 2, titleEn: "Stone / Brick Masonry & Soling", titleNe: "ढुङ्गा / इँटा गाह्रो तथा सोलिङ" },
  { id: 3, no: 3, titleEn: "Plain & Reinforced Concrete (PCC / RCC / Rebar / Formwork)", titleNe: "सादा तथा आर.सी.सी. कंक्रिट (PCC / RCC / रिबार / फर्मवर्क)" },
  { id: 4, no: 4, titleEn: "Finishing, Wood, Metal, Electrical & Sanitary", titleNe: "फिनिसिङ, काठ, मेटल, विद्युत तथा सरसफाइ" },
  { id: 5, no: 5, titleEn: "Road Sub-base, Base, Gabion & Culverts", titleNe: "सडक सब-बेस, बेस, ग्याबियन तथा कल्भर्ट" },
] as const;

/** IPC bill sequence labels. */
export const IPC_BILL_SEQUENCES = [
  "First",
  "Second",
  "Third",
  "Fourth",
  "Fifth",
  "Sixth",
  "Seventh",
  "Eighth",
  "Ninth",
  "Tenth",
] as const;

/** Rebar diameters (mm). */
export const REBAR_DIAS = [6, 8, 10, 12, 16, 20, 25, 32, 40] as const;

/* ------------------------------------------------------------------ */
/* Clamping utilities                                                 */
/* ------------------------------------------------------------------ */

/** Clamp contingency percentage to valid range (0–10%). */
export const clampContingencyPct = (v: number): number => {
  const n = Number.isFinite(v) ? v : STATUTORY.CONTINGENCY_DEFAULT_PCT;
  return Math.max(0, Math.min(10, Math.round(n * 100) / 100));
};

/** Clamp public contribution percentage to statutory range (0–30%). */
export const clampPublicContributionPct = (v: number): number => {
  const n = Number.isFinite(v) ? v : STATUTORY.PUBLIC_CONTRIBUTION_DEFAULT_PCT;
  return Math.max(0, Math.min(30, Math.round(n * 100) / 100));
};

/* ------------------------------------------------------------------ */
/* AOC computation                                                    */
/* ------------------------------------------------------------------ */

export const computeAocTotals = (args: {
  direct: number;
  tp: number;
  overhead: number;
  vatBase: number;
  vat: number;
  aoc: AocSettings;
  /** Execution mode — public contribution applies only in user_committee mode. */
  executionMode?: ExecutionMode;
}): AocTotals => {
  const a = args || ({} as typeof args);
  const aoc = a.aoc && typeof a.aoc === "object" ? a.aoc : DEFAULT_AOC;
  const direct = Number.isFinite(Number(a.direct)) ? Number(a.direct) : 0;
  const isContract = !executionModeConfig(a.executionMode).isUserCommittee;
  const contingencyPct = Number.isFinite(Number(aoc.contingencyPct)) ? Number(aoc.contingencyPct) : 0;
  const provisionalSum = Number.isFinite(Number(aoc.provisionalSum)) ? Number(aoc.provisionalSum) : 0;
  const vatBase = Number.isFinite(Number(a.vatBase)) ? Number(a.vatBase) : 0;
  let tp = Number.isFinite(Number(a.tp)) ? Number(a.tp) : 0;
  let overhead = Number.isFinite(Number(a.overhead)) ? Number(a.overhead) : 0;
  let contingency: number;

  if (isContract) {
    tp = 0;
    overhead = 0;
    contingency = (direct * contingencyPct) / 100;
    const subTotal = direct + contingency + provisionalSum;
    const effectiveVatBase = subTotal;
    const vat = Math.round((Number(effectiveVatBase) * STATUTORY.VAT_PCT / 100 + Number.EPSILON) * 100) / 100;
    const grand = direct + contingency + provisionalSum + vat;
    const publicContributionPct = clampPublicContributionPct(aoc.publicContributionPct);
    const publicContribution = executionModeConfig(a.executionMode).showPublicContribution
      ? (grand * publicContributionPct) / 100
      : 0;
    const netPayable = grand - publicContribution;
    return {
      direct,
      tp,
      overhead,
      contingency,
      provisionalSum,
      subTotal,
      vatBase: effectiveVatBase,
      vat,
      grand,
      publicContribution,
      netPayable,
    };
  } else {
    contingency = ((direct + tp + overhead) * contingencyPct) / 100;
    const effectiveVatBase = vatBase;
    const subTotal = direct + contingency + provisionalSum;
    const vat = Math.round((Number(effectiveVatBase) * STATUTORY.VAT_PCT / 100 + Number.EPSILON) * 100) / 100;
    const grand = direct + tp + overhead + contingency + provisionalSum + vat;
    const publicContributionPct = clampPublicContributionPct(aoc.publicContributionPct);
    const publicContribution = executionModeConfig(a.executionMode).showPublicContribution
      ? (grand * publicContributionPct) / 100
      : 0;
    const netPayable = grand - publicContribution;
    return {
      direct,
      tp,
      overhead,
      contingency,
      provisionalSum,
      subTotal,
      vatBase: effectiveVatBase,
      vat,
      grand,
      publicContribution,
      netPayable,
    };
  }
};

/* ------------------------------------------------------------------ */
/* Measurement utilities                                              */
/* ------------------------------------------------------------------ */

/** Sum all measurement rows to a single quantity. */
export const measuredTotal = (rows: MeasureRow[]): number => {
  if (!Array.isArray(rows) || !rows.length) return 0;
  return rows.reduce((sum, r) => {
    const no = Number.isFinite(r.no) ? r.no : 1;
    const L = Number.isFinite(r.length) ? r.length : 0;
    const B = Number.isFinite(r.breadth) ? r.breadth : 0;
    const H = Number.isFinite(r.height) ? r.height : 0;
    const qty = no * L * B * H;
    return sum + (r.deduction ? -qty : qty);
  }, 0);
};

/** Check if any measurement row has non-zero dimensions. */
export const hasMeasurements = (rows: MeasureRow[]): boolean => {
  if (!Array.isArray(rows) || !rows.length) return false;
  return rows.some(
    (r) =>
      Number.isFinite(r.length) &&
      r.length > 0 &&
      Number.isFinite(r.breadth) &&
      r.breadth > 0 &&
      Number.isFinite(r.height) &&
      r.height > 0,
  );
};

/** Group item amounts by AOC head. */
export const groupAoc = (
  items: Array<{ desc: string; sheet: 1 | 2; amount: number }>,
  subTotal: number,
): Array<{ head: (typeof AOC_HEADS)[number]; amount: number; pct: number }> => {
  const headMap = new Map<number, number>();
  items.forEach((item) => {
    const headNo = item.sheet === 1 ? 1 : 2; // simplified grouping
    headMap.set(headNo, (headMap.get(headNo) || 0) + item.amount);
  });
  return AOC_HEADS.map((head) => ({
    head,
    amount: headMap.get(head.id) || 0,
    pct: subTotal > 0 ? ((headMap.get(head.id) || 0) / subTotal) * 100 : 0,
  }));
};

/* ------------------------------------------------------------------ */
/* Cross-section utilities                                            */
/* ------------------------------------------------------------------ */

/** Compute linked volume from cross-section (average end area). */
export const crossSectionLinkedQty = (cs: CrossSectionData): number => {
  if (!cs || !Array.isArray(cs.rows) || cs.rows.length < 2) return 0;
  let volume = 0;
  for (let i = 1; i < cs.rows.length; i++) {
    const prev = cs.rows[i - 1];
    const curr = cs.rows[i];
    const area =
      cs.linkTo === "cut"
        ? (prev.cutArea + curr.cutArea) / 2
        : (prev.fillArea + curr.fillArea) / 2;
    const interval = curr.interval ?? curr.chainage - prev.chainage;
    if (Number.isFinite(area) && Number.isFinite(interval) && interval > 0) {
      volume += area * interval;
    }
  }
  return Math.round(volume * 1000) / 1000;
};

/** Check if cross-section has valid data. */
export const hasCrossSection = (cs: CrossSectionData | undefined): boolean => {
  return !!cs && Array.isArray(cs.rows) && cs.rows.length >= 2;
};

/* ------------------------------------------------------------------ */
/* IPC computation types                                              */
/* ------------------------------------------------------------------ */

export interface IpcSummary {
  totalBilledGross: number;
  netPaid: number;
  financialProgressPct: number;
  physicalProgressPct: number;
  upToDateGross: number;
  previousCertified: number;
  currentGross: number;
  vat: number;
  mobAdvanceRecovery: number;
  netPayable: number;
  publicContribution: number;
  netMunicipalityPayable: number;
  retention: number;
  tds: number;
}

export interface CompletionItem {
  rowId: string;
  desc: string;
  unit: string;
  qty: number;
  rate: number;
  amount: number;
  billedQty: number;
  billedAmount: number;
  balanceQty: number;
  balanceAmount: number;
  item?: { rowId: string; desc: string; unit: string };
  // Extended fields used in BillingCompletionBundle
  agreementQty?: number;
  agreementRate?: number;
  agreementAmount?: number;
  executedQty?: number;
  executedRate?: number;
  executedAmount?: number;
  variationQty?: number;
  variationRate?: number;
  variationAmount?: number;
  variationPct?: number;
  diffInitialQty?: number;
  diffInitialAmount?: number;
  diffVariationQty?: number;
  diffVariationAmount?: number;
  pctVsAgreement?: number;
  pctVsVariation?: number;
}

export interface CompletionTotals {
  totalQty: number;
  totalAmount: number;
  totalBilledQty: number;
  totalBilledAmount: number;
  totalBalanceQty: number;
  totalBalanceAmount: number;
  // Extended fields used in BillingCompletionBundle
  agreementTotal?: number;
  executedTotal?: number;
  variationTotal?: number;
  variationPct?: number;
  excessTotal?: number;
  savingTotal?: number;
}

export interface ExecutiveSummary {
  totalBilledGross: number;
  netPaid: number;
  financialProgressPct: number;
  physicalProgressPct: number;
  agreementAmount: number;
  totalVat: number;
  totalRetention: number;
  totalTds: number;
  totalMobRecovery: number;
  netMunicipalityPayable: number;
  totalPublicContribution: number;
}

export interface FinalBillSummary {
  retentionRelease: number;
  retentionHeld: number;
  dlpMonths: number;
  otherAdjustments: number;
  finalBillDate: string;
  finalBillRemarks: string;
  grandTotal: number;
  totalGross: number;
  totalVat: number;
  totalRetention: number;
  totalTds: number;
  totalMobRecovery: number;
  netPaidRunning: number;
  totalPublicContribution: number;
  netMunicipalityPayable: number;
  finalPayable: number;
  totalSettled: number;
}

export interface OfficialIpcSummary {
  grossTotal: number;
  netTotal: number;
  netPayable: number;
  retention: number;
  tds: number;
  partA: number;
  partB: number;
  vat: number;
  civilWithVat: number;
  grandTotal: number;
  vatDeduction: number;
  mobAdvance: number;
  otherDeductions: number;
  contingency3: number;
  completionPct: number;
}

export interface VariationOrderRow {
  rowId: string;
  desc: string;
  unit: string;
  qty: number;
  rate: number;
  amount: number;
  sn?: number;
  item?: { rowId: string; desc: string; unit: string };
  breakdownSources?: BreakdownSource[];
  initialQty?: number;
  initialRate?: number;
  revisedQty?: number;
  increasePct?: number;
  upto125Qty?: number;
  upto125Amount?: number;
  above25Qty?: number;
  above25Rate?: number;
  above25Amount?: number;
  variationAmount?: number;
  exceeds25?: boolean;
  remarks?: string;
}

export interface VariationOrderSummary {
  totalQty: number;
  totalAmount: number;
  initialContractAmount: number;
  variationContractAmount: number;
  changeInAmount: number;
  pctChangeAgainstContract: number;
  subTotalCivilWorks: number;
  vat13: number;
  provisionalSum: number;
  grandTotalIncludingPsVat: number;
}

export interface CompletionReportRow {
  rowId: string;
  desc: string;
  unit: string;
  contractQty: number;
  billedQty: number;
  balanceQty: number;
  rate: number;
  contractAmount: number;
  billedAmount: number;
  balanceAmount: number;
  sn?: number;
  item?: { rowId: string; desc: string; unit: string };
  agreementQty?: number;
  agreementRate?: number;
  agreementAmount?: number;
  variationQty?: number;
  variationRate?: number;
  variationAmount?: number;
  actualQty?: number;
  actualRate?: number;
  actualAmount?: number;
  diffInitialQty?: number;
  diffInitialAmount?: number;
  diffVariationQty?: number;
  diffVariationAmount?: number;
  pctVsAgreement?: number;
  pctVsVariation?: number;
}

export type MeasureField = "no" | "length" | "breadth" | "height";
export type MeasureRefField = "no" | "length" | "breadth" | "height" | "qty";
export type ResolvedMeasureRow = MeasureRow & { resolved?: Record<string, number>; hasRefError?: boolean };
/** Resolution result from resolveMeasureFormulas — maps measureId to resolved measurement rows. */
export type MeasureResolution = {
  byMeasureId: Map<string, MeasureRow[]>;
  cellErrors: Set<string>;
};

/* ------------------------------------------------------------------ */
/* IPC computation (stubs — implementations to be completed)          */
/* ------------------------------------------------------------------ */

export const computeIpcItems = (
  _items: IpcBoqItem[],
  _bills: IpcBill[],
  _activeIndex: number,
): IpcBoqItem[] => _items;

export const computeIpcSummary = (_args: {
  items: IpcBoqItem[];
  bills: IpcBill[];
  billIndex: number;
  vatMode: "selective" | "full";
  vatableShare: number;
  executionMode: ExecutionMode;
  publicContributionPct: number;
}): IpcSummary => ({
  totalBilledGross: 0,
  netPaid: 0,
  financialProgressPct: 0,
  physicalProgressPct: 0,
  upToDateGross: 0,
  previousCertified: 0,
  currentGross: 0,
  vat: 0,
  mobAdvanceRecovery: 0,
  netPayable: 0,
  publicContribution: 0,
  netMunicipalityPayable: 0,
  retention: 0,
  tds: 0,
});

export const computeCompletionItems = (
  _items: IpcBoqItem[],
  _bills: IpcBill[],
): CompletionItem[] => [];

export const computeCompletionTotals = (_rows: CompletionItem[]): CompletionTotals => ({
  totalQty: 0,
  totalAmount: 0,
  totalBilledQty: 0,
  totalBilledAmount: 0,
  totalBalanceQty: 0,
  totalBalanceAmount: 0,
});

export const computeExecutiveSummary = (_args: {
  items: IpcBoqItem[];
  bills: IpcBill[];
  vatMode: "selective" | "full";
  vatableShare: number;
  executionMode: ExecutionMode;
  publicContributionPct: number;
}): ExecutiveSummary => ({
  totalBilledGross: 0,
  netPaid: 0,
  financialProgressPct: 0,
  physicalProgressPct: 0,
  agreementAmount: 0,
  totalVat: 0,
  totalRetention: 0,
  totalTds: 0,
  totalMobRecovery: 0,
  netMunicipalityPayable: 0,
  totalPublicContribution: 0,
});

export const computeFinalBill = (_args: {
  items: IpcBoqItem[];
  bills: IpcBill[];
  vatMode: "selective" | "full";
  vatableShare: number;
  settings: FinalBillSettings;
  executionMode: ExecutionMode;
  publicContributionPct: number;
}): FinalBillSummary => ({
  retentionRelease: Number.isFinite(_args.settings.retentionRelease) ? _args.settings.retentionRelease : 0,
  retentionHeld: Number.isFinite(_args.settings.retentionHeld) ? _args.settings.retentionHeld : 0,
  dlpMonths: Number.isFinite(_args.settings.dlpMonths) ? _args.settings.dlpMonths : STATUTORY.DLP_MONTHS,
  otherAdjustments: Number.isFinite(_args.settings.otherAdjustments) ? _args.settings.otherAdjustments : 0,
  finalBillDate: _args.settings.finalBillDate ?? "",
  finalBillRemarks: _args.settings.finalBillRemarks ?? "",
  grandTotal: 0,
  totalGross: 0,
  totalVat: 0,
  totalRetention: 0,
  totalTds: 0,
  totalMobRecovery: 0,
  netPaidRunning: 0,
  totalPublicContribution: 0,
  netMunicipalityPayable: 0,
  finalPayable: 0,
  totalSettled: 0,
});

export const buildIpcBillFromEstimate = (_args: {
  id: string;
  label: string;
  estimateMeasurements: Record<string, MeasureRow[]>;
  makeId: () => string;
  executionMode: ExecutionMode;
}): IpcBill => ({
  id: _args.id,
  label: _args.label,
  date: new Date().toISOString().split("T")[0],
  quantities: {},
  measurements: {},
  measurementMode: {},
  syncedRowIds: [],
  retentionPct: STATUTORY.RETENTION_PCT,
  tdsPct: STATUTORY.TDS_PCT,
  mobAdvanceRecovery: 0,
});

export const syncBillFromEstimate = (
  bill: IpcBill,
  measurements: Record<string, MeasureRow[]>,
  makeId: () => string,
): { bill: IpcBill; added: number } => ({ bill, added: 0 });

export const pullEstimateRowsIntoBill = (
  bill: IpcBill,
  rowId: string,
  estimateRows: MeasureRow[] | undefined,
  makeId: () => string,
  mode: "add" | "replace",
): { bill: IpcBill; added: number } => ({ bill, added: 0 });

export const autoCloneMissingIpcRows = (
  bill: IpcBill,
  measurements: Record<string, MeasureRow[]>,
  makeId: () => string,
): { bill: IpcBill; added: number } => ({ bill, added: 0 });

export const consolidateBoqItems = (items: IpcBoqItem[]): IpcBoqItem[] => items;

export const boqSourceIds = (item: IpcBoqItem): string[] => item.breakdownSources?.map((s) => s.label) ?? [];

export const buildBreakdownSources = (_args: {
  rowId: string;
  desc: string;
  unit: string;
  qty: number;
  rate: number;
  measurements: MeasureRow[];
  crossSection?: CrossSectionData;
}): BreakdownSource[] => [];

export const ipcEffectiveQtyForItem = (item: IpcBoqItem, _bill: IpcBill): number => item.qty;

export const ipcItemModeForItem = (_item: IpcBoqItem, _bill: IpcBill): IpcMeasureMode => "lump";

export const computeOfficialIpcRows = (_args: {
  items: IpcBoqItem[];
  bills: IpcBill[];
  billIndex: number;
  completion: CompletionSettings;
}): IpcBoqItem[] => _args.items;

export const computeOfficialIpcSummary = (_args: {
  items?: IpcBoqItem[];
  rows?: IpcBoqItem[];
  bill: IpcBill;
}): OfficialIpcSummary => ({
  grossTotal: 0,
  netTotal: 0,
  netPayable: 0,
  retention: 0,
  tds: 0,
  partA: 0,
  partB: 0,
  vat: 0,
  civilWithVat: 0,
  grandTotal: 0,
  vatDeduction: 0,
  mobAdvance: 0,
  otherDeductions: 0,
  contingency3: 0,
  completionPct: 0,
});

export const computeVariationOrderRows = (_args: {
  items: IpcBoqItem[];
  completion: CompletionSettings;
}): VariationOrderRow[] => [];

export const computeVariationOrderSummary = (_args: {
  rows: VariationOrderRow[];
  provisionalSum: number;
}): VariationOrderSummary => ({
  totalQty: 0,
  totalAmount: 0,
  initialContractAmount: 0,
  variationContractAmount: 0,
  changeInAmount: 0,
  pctChangeAgainstContract: 0,
  subTotalCivilWorks: 0,
  vat13: 0,
  provisionalSum: Number.isFinite(_args.provisionalSum) ? _args.provisionalSum : 0,
  grandTotalIncludingPsVat: 0,
});

export const computeCompletionReportRows = (_args: {
  items: IpcBoqItem[];
  bills: IpcBill[];
  completion: CompletionSettings;
}): CompletionReportRow[] => [];

export const addDaysToBsDate = (bsDate: string, days: number): string => bsDate;

/* ------------------------------------------------------------------ */
/* Execution mode utilities                                           */
/* ------------------------------------------------------------------ */

export const detectExecutionMode = (text: string): ExecutionMode | null => {
  const lower = text.toLowerCase();
  if (/(user.committee|उपभोक्ता.समिति)/.test(lower)) return "user_committee";
  if (/(contract|tender|ठेक्का)/.test(lower)) return "contract";
  return null;
};

export const ipcDeductionsForMode = (mode: ExecutionMode): { retentionPct: number; tdsPct: number } => {
  const cfg = executionModeConfig(mode);
  return { retentionPct: cfg.retentionPct, tdsPct: cfg.tdsPct };
};

/* ------------------------------------------------------------------ */
/* Project detail normalization                                       */
/* ------------------------------------------------------------------ */

export const normalizeProjectDetail = (v: unknown): ProjectDetail => {
  const o = v && typeof v === "object" ? (v as Record<string, unknown>) : {};
  const rawPhotos = o.photos && typeof o.photos === "object" ? (o.photos as Partial<Record<string, string>>) : {};
  return {
    budgetHead: typeof o.budgetHead === "string" ? o.budgetHead : "",
    agreementNo: typeof o.agreementNo === "string" ? o.agreementNo : "",
    agreementDate: typeof o.agreementDate === "string" ? o.agreementDate : "",
    startDate: typeof o.startDate === "string" ? o.startDate : "",
    completionDate: typeof o.completionDate === "string" ? o.completionDate : "",
    scope: typeof o.scope === "string" ? o.scope : "",
    photos: {
      pre: rawPhotos["pre"] ?? "",
      mid: rawPhotos["mid"] ?? "",
      final: rawPhotos["final"] ?? "",
    },
    contractorName: typeof o.contractorName === "string" ? o.contractorName : "",
    contractAgreementNo: typeof o.contractAgreementNo === "string" ? o.contractAgreementNo : "",
  };
};

/* ------------------------------------------------------------------ */
/* Summary of Cost                                                    */
/* ------------------------------------------------------------------ */

export const computeSummaryOfCost = (_args: {
  direct: number;
  contingencyAmount: number;
  contingencyPct: number;
  totalProjectCost: number;
  allocatedBudget: number;
  executionMode: ExecutionMode;
}): SummaryOfCost => {
  const cfg = executionModeConfig(_args.executionMode);
  const isContract = !cfg.isUserCommittee;
  const directSubtotal = _args.direct;
  const contingencyAmount = _args.contingencyAmount;
  const contingencyPct = _args.contingencyPct;
  const totalProjectCost = _args.totalProjectCost;
  const allocatedBudget = _args.allocatedBudget > 0 ? _args.allocatedBudget : totalProjectCost;

  let netGrant: number;
  let publicParticipation: number;
  if (isContract) {
    netGrant = totalProjectCost;
    publicParticipation = 0;
  } else {
    netGrant = Math.max(0, allocatedBudget - contingencyAmount);
    publicParticipation = Math.max(0, totalProjectCost - netGrant);
  }

  return {
    directSubtotal,
    contingencyAmount,
    contingencyPct,
    totalProjectCost,
    allocatedBudget,
    netGrant,
    netGrantPct: totalProjectCost > 0 ? (netGrant / totalProjectCost) * 100 : 0,
    publicParticipation,
    publicParticipationPct: totalProjectCost > 0 ? (publicParticipation / totalProjectCost) * 100 : 0,
  };
};

/* ------------------------------------------------------------------ */
/* Contract BOQ computation (stub)                                    */
/* ------------------------------------------------------------------ */

export const computeContractBoq = (
  _items: IpcBoqItem[],
  _quotedRates: Record<string, number>,
  _options: { executionMode: ExecutionMode; publicContributionPct: number; vatableShare: number },
): {
  items: IpcBoqItem[];
  subtotal: number;
  grandTotal: number;
  vat: number;
  publicContribution: number;
  netPayable: number;
} => ({
  items: _items,
  subtotal: 0,
  grandTotal: 0,
  vat: 0,
  publicContribution: 0,
  netPayable: 0,
});

/* ------------------------------------------------------------------ */
/* Measurement formula utilities (stubs)                              */
/* ------------------------------------------------------------------ */

export const isRebarNorm = (_normDesc: string): boolean => /rebar|reinforcement|steel/i.test(_normDesc);

export const rowQty = (row: MeasureRow): number => {
  const no = Number.isFinite(row.no) ? row.no : 1;
  const L = Number.isFinite(row.length) ? row.length : 0;
  const B = Number.isFinite(row.breadth) ? row.breadth : 0;
  const H = Number.isFinite(row.height) ? row.height : 0;
  return no * L * B * H;
};

export const rowQtyAbs = (row: MeasureRow): number => Math.abs(rowQty(row));

export const rebarWeight = (dia: number, length: number, bars: number): number => {
  const weightPerMeter = (dia * dia) / 162.162;
  return weightPerMeter * length * bars;
};

export const isExpression = (v: string): boolean => /^[=+*/().\d\s]+$/.test(v.trim());

export const evalExpression = (expr: string, ctx?: Record<string, number>): number => {
  try {
    const safeExpr = expr.replace(/[A-Za-z_]+/g, (m) => String(ctx?.[m] ?? 0));
    return Function(`"use strict"; return (${safeExpr})`)();
  } catch {
    return 0;
  }
};

export const parseCellNumber = (v: unknown): number => {
  if (typeof v === "number") return Number.isFinite(v) ? v : 0;
  const n = Number(String(v ?? "").replace(/,/g, "").trim());
  return Number.isFinite(n) ? n : 0;
};

export const formatCellValue = (n: number, precision = 2): string => {
  if (!Number.isFinite(n)) return "";
  return n.toLocaleString(undefined, { minimumFractionDigits: precision, maximumFractionDigits: precision });
};

export const formatCellValueBlank = (n: number, precision = 2): string => {
  if (!Number.isFinite(n) || n === 0) return "";
  return formatCellValue(n, precision);
};

export const parsePastedMeasurements = (_text: string): PastedMeasureRow[] => [];

export const computeCrossSection = (rows: CrossSectionRow[] | undefined): Array<{
  row: CrossSectionRow;
  interval: number;
  meanCut: number;
  cutVol: number;
  meanFill: number;
  fillVol: number;
}> => {
  const safe = Array.isArray(rows) ? rows : [];
  return safe.map((r, i) => {
    const prev = i > 0 ? safe[i - 1] : undefined;
    const interval = i === 0 ? 0 : (Number(r.chainage) || 0) - (Number(prev?.chainage) || 0);
    const meanCut = i === 0 ? 0 : ((Number(prev?.cutArea) || 0) + (Number(r.cutArea) || 0)) / 2;
    const meanFill = i === 0 ? 0 : ((Number(prev?.fillArea) || 0) + (Number(r.fillArea) || 0)) / 2;
    return {
      row: r,
      interval,
      meanCut,
      cutVol: meanCut * interval,
      meanFill,
      fillVol: meanFill * interval,
    };
  });
};

export const crossSectionTotals = (cs: CrossSectionData | CrossSectionRow[] | undefined): { cutVolume: number; fillVolume: number } => {
  const data: CrossSectionData | undefined = Array.isArray(cs)
    ? { linkTo: "cut", rows: cs }
    : cs && typeof cs === "object"
      ? cs
      : undefined;
  if (!data) return { cutVolume: 0, fillVolume: 0 };
  return {
    cutVolume: data.linkTo === "cut" ? crossSectionLinkedQty(data) : 0,
    fillVolume: data.linkTo === "fill" ? crossSectionLinkedQty(data) : 0,
  };
};

export const formatChainage = (chainage: number): string => chainage.toFixed(3);

export const parseChainage = (v: string): number => parseCellNumber(v);

export const generateChainages = (_start: number, _end: number, _interval: number): number[] => [];

export const parsePastedCrossSections = (_text: string): PastedCrossSectionRow[] => [];

export const classifyAocHead = (_desc: string, _sheet: 1 | 2): number => 1;

export const hasRReference = (expr: string): boolean => /^[=+*/().\d\s]+$/.test(expr.trim()) && expr.includes("=");

export const measureFieldFormula = (_row: MeasureRow, _field: MeasureField): string => "";

export const translateRFormulaToExcel = (_formula: string, _field: MeasureField, _qeCellOf: (rNumber: number, field: MeasureRefField) => string | null): string => _formula;

export const measureFieldRaw = (_row: MeasureRow, _field: MeasureField): string => "";

export const linkedCellLabel = (_formula: string, _field: MeasureField): string => "";

export const flattenMeasureRows = (_items: Array<{ rowId: string; measurements: MeasureRow[] }>): Array<{ row: MeasureRow; rNumber: number; rowId: string }> => {
  const items = Array.isArray(_items) ? _items : [];
  const rows: MeasureRow[] = [];
  items.forEach((item) => {
    if (Array.isArray(item.measurements)) {
      rows.push(...item.measurements);
    }
  });
  const rNumbers: Record<string, number> = {};
  rows.forEach((row, i) => {
    rNumbers[row.id] = i + 1;
  });
  return rows.map((row) => ({ row, rNumber: rNumbers[row.id] || 0, rowId: items.find((it) => it.measurements?.includes(row))?.rowId ?? "" }));
};

export const resolveMeasureFormulas = (_items: Array<{ rowId: string; measurements: MeasureRow[] }>): {
  byMeasureId: Map<string, MeasureRow[]>;
  cellErrors: Set<string>;
} => ({ byMeasureId: new Map(), cellErrors: new Set() });

/* ------------------------------------------------------------------ */
/* IPC formula utilities (stubs)                                      */
/* ------------------------------------------------------------------ */

export const ipcItemMode = (_item: IpcBoqItem, _bill: IpcBill): IpcMeasureMode => "lump";

export const ipcEffectiveQty = (_item: IpcBoqItem, _bill: IpcBill): number => _item.qty;