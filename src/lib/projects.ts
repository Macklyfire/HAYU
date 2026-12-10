import {
  computeContractBoq,
  computeExecutiveSummary,
  computeAocTotals,
  clampPublicContributionPct,
  type IpcBill,
  type IpcBoqItem,
  type MeasureRow,
  type CrossSectionData,
  type AocSettings,
  type CompletionSettings,
  type FinalBillSettings,
  type ExecutionMode,
  type ProjectDetail,
  DEFAULT_PROJECT_DETAIL,
  normalizeProjectDetail,
} from "@/lib/estimate";
import type { Precision } from "@/lib/format";
import {
  DEFAULT_WORKFLOW,
  normalizeWorkflow,
  type WorkflowState,
  type WorkflowStatus,
} from "@/lib/auth";
import {
  DEFAULT_LETTERHEAD,
  normalizeLetterhead,
  type LetterheadSettings,
} from "@/lib/letterhead";

export type { LetterheadSettings };

/* ------------------------------------------------------------------ */
/* Shared types (mirrored from Index.tsx so the portfolio layer can   */
/* compute financials without importing the page component).          */
/* ------------------------------------------------------------------ */

export type Res = Record<string, number>;
export type Norm = { id: string; sheet: 1 | 2; desc: string; unit: string; resources: Res };
export type Row = { id: string; normId: string; quantity: number };
export type Signature = { name: string; designation: string; date: string };
export type RateCategory = "material" | "labour" | "equipment";
export type RateItem = {
  key: string;
  category: RateCategory;
  name_ne: string;
  name_en: string;
  unit: string;
  rate: number;
  isDefault: boolean;
  isVatable: boolean;
};
export type VatMode = "selective" | "full";

/** The full single-workbook state (unchanged shape — Index.tsx keeps using it). */
export type State = {
  project: {
    name: string;
    location: string;
    year: string;
    prepared: string;
    title: string;
    municipality: string;
    officeName: string;
    officeAddress: string;
    reportDate: string;
  };
  signatures: { prepared: Signature; checked: Signature; approved: Signature };
  rates: Record<string, number>;
  customRates: RateItem[];
  removedRateKeys: string[];
  vatOverrides: Record<string, boolean>;
  vatMode: VatMode;
  rows: { building: Row[]; road: Row[] };
  norms: Norm[];
  custom: Norm[];
  fees: { tp: boolean; overhead: boolean; vat: boolean };
  precision: Precision;
  measurements: Record<string, MeasureRow[]>;
  crossSections: Record<string, CrossSectionData>;
  aoc: AocSettings;
  ipcBills: IpcBill[];
  activeIpcIndex: number;
  completion: CompletionSettings;
  finalBill: FinalBillSettings;
  quotedRates: Record<string, number>;
  executionMode: ExecutionMode;
  /** Approval workflow (Sub-Engineer -> Engineer -> CAO). Optional for legacy saves. */
  workflow?: WorkflowState;
  /** Tab 1 project-detail fields (budget head, dates, scope, photos). Optional for legacy saves. */
  detail?: ProjectDetail;
  /** Total number of wards (कुल वडा संख्या) — Admin-configurable, 1–35. Optional for legacy saves. */
  totalWards?: number;
  projects: Array<{ id: string; name: string; location: string; year: string; executionMode: ExecutionMode }>;
};

/* ------------------------------------------------------------------ */
/* Global vs Workspace split                                           */
/* ------------------------------------------------------------------ */

/** Shared across ALL projects: master rates, norms library, VAT overrides. */
export type GlobalData = {
  rates: Record<string, number>;
  customRates: RateItem[];
  removedRateKeys: string[];
  vatOverrides: Record<string, boolean>;
  vatMode: VatMode;
  norms: Norm[];
  custom: Norm[];
  fees: { tp: boolean; overhead: boolean; vat: boolean };
  precision: Precision;
  /** Total number of wards (कुल वडा संख्या) — Admin-configurable, 1–35, default 7. */
  totalWards: number;
  /** Official print letterhead (shared across all projects; Engineer/Admin editable). */
  letterhead: LetterheadSettings;
  /** Lightweight registry of project names/modes (kept in sync with projectsList). */
  projects: State["projects"];
};

/** Isolated per project: BOQ, measurements, IPC bills, signatures, metadata. */
export type WorkspaceState = {
  project: State["project"];
  signatures: State["signatures"];
  rows: State["rows"];
  measurements: State["measurements"];
  crossSections: State["crossSections"];
  aoc: State["aoc"];
  ipcBills: State["ipcBills"];
  activeIpcIndex: number;
  completion: State["completion"];
  finalBill: State["finalBill"];
  quotedRates: State["quotedRates"];
  executionMode: State["executionMode"];
  /** Approval workflow state for this project (Draft -> Submitted -> Checked -> Approved). */
  workflow: WorkflowState;
  /** Tab 1 project-detail fields (budget head, dates, scope, photos). Optional for legacy saves — normalized on merge. */
  detail?: ProjectDetail;
};

export type ProjectStatus = "Not Started" | "Estimate Ready" | "Ongoing (IPC)" | "Completed";

export type ProjectRecord = {
  id: string;
  projectCode: string;
  projectName: string;
  wardLocation: string;
  fiscalYear: string;
  allocatedBudget: number;
  status: ProjectStatus;
  /** Approval workflow status (mirrors workspaceState.workflow.status). */
  workflowStatus?: WorkflowStatus;
  workspaceState: WorkspaceState;
};

export type PortfolioData = {
  version: 1;
  globalData: GlobalData;
  projectsList: ProjectRecord[];
  activeProjectId: string | null;
};

export const GLOBAL_KEYS: (keyof State)[] = [
  "rates",
  "customRates",
  "removedRateKeys",
  "vatOverrides",
  "vatMode",
  "norms",
  "custom",
  "fees",
  "precision",
  "totalWards",
  "letterhead",
  "projects",
];

export const WORKSPACE_KEYS: (keyof State)[] = [
  "project",
  "signatures",
  "rows",
  "measurements",
  "crossSections",
  "aoc",
  "ipcBills",
  "activeIpcIndex",
  "completion",
  "finalBill",
  "quotedRates",
  "executionMode",
  "workflow",
  "detail",
];

/* ------------------------------------------------------------------ */
/* Ward configuration (कुल वडा संख्या)                                  */
/* ------------------------------------------------------------------ */

export const DEFAULT_TOTAL_WARDS = 7;
export const MIN_TOTAL_WARDS = 1;
export const MAX_TOTAL_WARDS = 35;

/** Clamp any stored value into the valid 1–35 range (default 7). */
export const normalizeTotalWards = (v: unknown): number => {
  const n = typeof v === "number" ? v : Number(v);
  if (!Number.isFinite(n)) return DEFAULT_TOTAL_WARDS;
  return Math.min(MAX_TOTAL_WARDS, Math.max(MIN_TOTAL_WARDS, Math.round(n)));
};

/** Devanagari digits for ward labels (१, २, ३ …). */
export const toDevanagari = (n: number): string =>
  String(n).replace(/[0-9]/g, (d) => "०१२३४५६७८९"[Number(d)]);

/** Standardized ward option value stored on a project (e.g. "वडा नं. ३ (Ward No. 3)"). */
export const wardOptionValue = (n: number): string => `वडा नं. ${toDevanagari(n)} (Ward No. ${n})`;

/** Municipal-level option appended after all wards. */
export const MUNICIPAL_WARD_VALUE = "गाउँपालिका स्तरीय / मुख्य कार्यालय (Municipal Level)";

/**
 * Generate the standardized ward dropdown options from the configured
 * total: वडा नं. १ … वडा नं. {totalWards}, plus Municipal Level at the end.
 */
export const buildWardOptions = (totalWards: number): string[] => {
  const total = normalizeTotalWards(totalWards);
  const options: string[] = [];
  for (let i = 1; i <= total; i++) options.push(wardOptionValue(i));
  options.push(MUNICIPAL_WARD_VALUE);
  return options;
};

/** Split a full State into its global part (shared) and workspace part (per project). */
export const splitState = (s: State): { globalData: GlobalData; workspaceState: WorkspaceState } => {
  const globalData: GlobalData = {
    rates: s.rates,
    customRates: s.customRates,
    removedRateKeys: s.removedRateKeys,
    vatOverrides: s.vatOverrides,
    vatMode: s.vatMode,
    norms: s.norms,
    custom: s.custom,
    fees: s.fees,
    precision: s.precision,
    totalWards: normalizeTotalWards(s.totalWards),
    letterhead: normalizeLetterhead(s.letterhead),
    projects: s.projects,
  };
  const workspaceState: WorkspaceState = {
    project: s.project,
    signatures: s.signatures,
    rows: s.rows,
    measurements: s.measurements,
    crossSections: s.crossSections,
    aoc: s.aoc,
    ipcBills: s.ipcBills,
    activeIpcIndex: s.activeIpcIndex,
    completion: s.completion,
    finalBill: s.finalBill,
    quotedRates: s.quotedRates,
    executionMode: s.executionMode,
    workflow: normalizeWorkflow(s.workflow),
    detail: normalizeProjectDetail(s.detail),
  };
  return { globalData, workspaceState };
};

/** Reassemble the full State the workspace engine expects. */
export const mergeState = (g: GlobalData, w: WorkspaceState): State => ({
  ...w,
  detail: normalizeProjectDetail(w.detail),
  rates: g.rates,
  customRates: g.customRates,
  removedRateKeys: g.removedRateKeys,
  vatOverrides: g.vatOverrides,
  vatMode: g.vatMode,
  norms: g.norms,
  custom: g.custom,
  fees: g.fees,
  precision: g.precision,
  totalWards: normalizeTotalWards(g.totalWards),
  letterhead: normalizeLetterhead(g.letterhead),
  projects: g.projects,
});

/** A blank workspace for a brand-new project (project particulars pre-filled). */
export const emptyWorkspace = (base: State, meta: { name: string; location: string; year: string }): WorkspaceState => ({
  project: { ...base.project, name: meta.name, location: meta.location, year: meta.year || base.project.year },
  signatures: base.signatures,
  rows: { building: [], road: [] },
  measurements: {},
  crossSections: {},
  aoc: base.aoc,
  ipcBills: [],
  activeIpcIndex: 0,
  completion: base.completion,
  finalBill: base.finalBill,
  quotedRates: {},
  executionMode: base.executionMode,
  workflow: { ...DEFAULT_WORKFLOW },
  detail: { ...DEFAULT_PROJECT_DETAIL, photos: { ...DEFAULT_PROJECT_DETAIL.photos } },
});

/* ------------------------------------------------------------------ */
/* Status derivation                                                   */
/* ------------------------------------------------------------------ */

/** Approval workflow status of a workspace (defaults to Draft for legacy saves). */
export const workflowStatusOf = (w: WorkspaceState): WorkflowStatus =>
  normalizeWorkflow(w.workflow).status;

/** Derive the portfolio status from a workspace snapshot. */
export const deriveStatus = (w: WorkspaceState): ProjectStatus => {
  const hasRows = w.rows.building.length > 0 || w.rows.road.length > 0;
  if (!hasRows) return "Not Started";
  if (w.completion.completionDate) return "Completed";
  if (w.ipcBills.length > 0) return "Ongoing (IPC)";
  return "Estimate Ready";
};

/* ------------------------------------------------------------------ */
/* Per-project financials (for the landing dashboard + budget bar)     */
/* ------------------------------------------------------------------ */

export type ProjectFinancials = {
  /** Departmental estimate grand total incl. T&P, overhead & VAT (NRs.). */
  estimateGrand: number;
  /** Contract agreement amount incl. VAT (NRs.) — falls back to estimate when no quoted rates. */
  contractGrand: number;
  /** Total billed gross across all IPCs (NRs.). */
  billedGross: number;
  /** Total net paid to contractor across all IPCs (NRs.). */
  netPaid: number;
  /** Financial progress % (executed ÷ agreement). */
  financialProgressPct: number;
  /** Physical progress % (executed qty ÷ agreement qty). */
  physicalProgressPct: number;
  /** True when the estimate/contract exceeds the allocated budget. */
  overBudget: boolean;
  /** Allocated − contract (negative when over budget). */
  balance: number;
};

/**
 * Compute a project's financials from its workspace snapshot + the shared
 * global rates/norms. Mirrors the workspace engine's own math:
 * unit rate = Σ resource qty × master rate; T&P 3% of labour; overhead 15%;
 * VAT 13% (selective share or full); contract via quoted rates.
 */
export const computeProjectFinancials = (
  globalData: GlobalData,
  workspace: WorkspaceState,
  allocatedBudget: number,
): ProjectFinancials => {
  const rates = globalData.rates || {};
  const normById = new Map<string, Norm>();
  [...(globalData.norms || []), ...(globalData.custom || [])].forEach((n) => normById.set(n.id, n));

  const unitCost = (norm: Norm): number =>
    Object.entries(norm.resources).reduce((sum, [k, v]) => {
      const c = v * (rates[k] || 0);
      return sum + (Number.isFinite(c) ? c : 0);
    }, 0);

  const flat = [
    ...workspace.rows.building.map((r) => ({ ...r, sheet: 1 as const })),
    ...workspace.rows.road.map((r) => ({ ...r, sheet: 2 as const })),
  ]
    .map((r) => ({ ...r, norm: normById.get(r.normId) }))
    .filter((r) => r.norm);

  const totals: Record<string, number> = {};
  flat.forEach((r) =>
    Object.entries(r.norm!.resources).forEach(([k, v]) => {
      const qty = v * r.quantity;
      if (Number.isFinite(qty) && qty !== 0) totals[k] = (totals[k] || 0) + qty;
    }),
  );

  const isLabour = (k: string) => k.endsWith("_md");
  const isVatable = (k: string) => {
    const ov = globalData.vatOverrides?.[k];
    if (typeof ov === "boolean") return ov;
    const custom = (globalData.customRates || []).find((r) => r.key === k);
    if (custom) return custom.isVatable;
    // Mirror Index.tsx defaultIsVatable: local natural materials & labour are exempt.
    const LOCAL = new Set([
      "sand_cum", "fine_sand_cum", "round_agg_40mm", "round_agg_20mm", "round_agg_10mm",
      "broken_agg_40mm", "broken_agg_20mm", "broken_agg_10mm", "stone_dust", "boulder_cum",
      "quarry_stone_cum", "crushed_stone_cum", "clay_cum", "borrow_soil", "capping_soil",
      "subbase_mat", "water_kl", "skilled_md", "semiskilled_md", "unskilled_md",
    ]);
    return !LOCAL.has(k);
  };

  const executionMode = workspace.executionMode === "user_committee" ? "user_committee" : "contract";
  // VAT mode derives from the project's execution mode - the shared global vatMode must never leak across projects.
  const effectiveVatMode = executionMode === "user_committee" ? "selective" : "full";
  const publicContributionPct = clampPublicContributionPct(workspace.aoc?.publicContributionPct ?? 10);

  const subTotal = flat.reduce((s, r) => s + r.quantity * unitCost(r.norm!), 0);
  const labour = Object.entries(totals)
    .filter(([k]) => isLabour(k))
    .reduce((s, [k, v]) => s + v * (rates[k] || 0), 0);
  const tp = globalData.fees?.tp ? labour * 0.03 : 0;
  // User Committee: contractor overhead is 0% (mirrors the workspace engine).
  const overhead = executionMode === "user_committee" ? 0 : (subTotal + tp) * 0.15;
  const localCost = Object.entries(totals)
    .filter(([k]) => !isVatable(k))
    .reduce((s, [k, v]) => s + v * (rates[k] || 0), 0);
  const vatableCost = subTotal - localCost;
  const vatBase =
    effectiveVatMode === "full"
      ? subTotal + tp + overhead
      : vatableCost + tp + overhead * (subTotal > 0 ? vatableCost / subTotal : 0);
  const vat = globalData.fees?.vat ? vatBase * 0.13 : 0;
  // Route through the workspace AOC engine so contingency + provisional sum
  // (and the user-committee public contribution) match the Estimate tab exactly.
  const aocTotals = computeAocTotals({
    direct: subTotal,
    tp,
    overhead,
    vatBase,
    vat,
    aoc: workspace.aoc,
    executionMode,
  });
  const estimateGrand = aocTotals.grand;

  const deptItems: IpcBoqItem[] = flat.map((r) => ({
    rowId: r.id,
    desc: r.norm!.desc,
    unit: r.norm!.unit,
    qty: r.quantity,
    rate: unitCost(r.norm!),
  }));
  const vatableShare = subTotal > 0 ? vatableCost / subTotal : 1;
  const contract = computeContractBoq(deptItems, workspace.quotedRates, { executionMode, publicContributionPct, vatableShare });
  const contractGrand = contract.grandTotal;
  const exec = computeExecutiveSummary({
    items: contract.items,
    bills: workspace.ipcBills || [],
    vatMode: effectiveVatMode,
    vatableShare,
    executionMode,
    publicContributionPct,
  });

  const budget = Number.isFinite(allocatedBudget) ? allocatedBudget : 0;
  const reference = contractGrand > 0 ? contractGrand : estimateGrand;
  return {
    estimateGrand,
    contractGrand,
    billedGross: exec.totalBilledGross,
    netPaid: exec.netPaid,
    financialProgressPct: exec.financialProgressPct,
    physicalProgressPct: exec.physicalProgressPct,
    overBudget: budget - reference < 0,
    balance: budget - reference,
  };
};

/** Parse a money cell: strips commas, currency symbols and spaces. */
export const parseMoney = (v: unknown): number => {
  if (typeof v === "number") return Number.isFinite(v) ? v : 0;
  const s = String(v ?? "").replace(/[,रु\s]/g, "").replace(/nr?s\.?/gi, "").trim();
  const n = Number(s);
  return Number.isFinite(n) ? n : 0;
};
