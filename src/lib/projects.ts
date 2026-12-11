import {
  computeContractBoq,
  computeExecutiveSummary,
  computeAocTotals,
  clampPublicContributionPct,
  clampContingencyPct,
  DEFAULT_AOC,
  DEFAULT_COMPLETION,
  DEFAULT_FINAL_BILL,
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
import { safeNumber, type Precision } from "@/lib/format";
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
import {
  normalizeDistrictEquipmentInputs,
  type DistrictEquipmentInputs,
} from "@/data/dorEquipment";
import { enrichNormsWithOfficialCodes } from "@/data/norms";

export type { LetterheadSettings };

/* ------------------------------------------------------------------ */
/* Shared types (mirrored from Index.tsx so the portfolio layer can   */
/* compute financials without importing the page component).          */
/* ------------------------------------------------------------------ */

export type Res = Record<string, number>;
export type Norm = {
  id: string;
  sheet: 1 | 2;
  desc: string;
  unit: string;
  resources: Res;
  /** Official NRM ID (e.g. "NRM514") — Golanjor F/Y 2083/84. Optional for legacy/custom norms. */
  nrmId?: string;
  /** DOR / DUDBC reference code (e.g. "DOR 26.3 (C)", "DUDBC D1 7-2"). Optional for legacy/custom norms. */
  dorCode?: string;
  /** Nepali work name alias used for picker search. Optional. */
  nameNe?: string;
  /** Approved User Committee rate (NRs.) — F/Y 2083/84 Rate Summary Schedule. Optional. */
  ucRate?: number;
  /** Approved Contractor rate (NRs.) — F/Y 2083/84 Rate Summary Schedule. Optional. */
  contractorRate?: number;
};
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
  /** DoR Plant & Machinery district input rates (diesel, heating oil, electricity, crew daily rates). Optional for legacy saves. */
  dorEquipmentInputs?: DistrictEquipmentInputs;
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
  /** DoR Plant & Machinery district input rates (shared; Engineer/Admin editable, others view-only). */
  dorEquipmentInputs: DistrictEquipmentInputs;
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
  "dorEquipmentInputs",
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

/* ------------------------------------------------------------------ */
/* Defensive normalization (Supabase JSONB + legacy localStorage)      */
/*                                                                     */
/* Cloud rows and old caches can carry `null` / missing JSONB columns  */
/* (workspace_state, signatures, rates, norms, vat_overrides …). Every */
/* value that crosses into the dashboard passes through these helpers  */
/* so the render tree always sees objects/arrays/numbers — never null. */
/* ------------------------------------------------------------------ */

const isPlainObj = (v: unknown): v is Record<string, unknown> =>
  typeof v === "object" && v !== null && !Array.isArray(v);

const asObj = (v: unknown): Record<string, unknown> => (isPlainObj(v) ? v : {});

const asArr = <T,>(v: unknown): T[] => (Array.isArray(v) ? (v as T[]) : []);

const asStr = (v: unknown): string => (typeof v === "string" ? v : v == null ? "" : String(v));

/** Coerce a rates map: every value becomes a finite number (null → 0). */
const normalizeRatesMap = (v: unknown): Record<string, number> => {
  const out: Record<string, number> = {};
  Object.entries(asObj(v)).forEach(([k, val]) => {
    // `dor_equipment_inputs` is a nested object (district DoR inputs), not a
    // numeric rate — keep it out of the numeric rates map so it is never
    // coerced to 0 or treated as a resource rate.
    if (k === "dor_equipment_inputs") return;
    // Legacy key migration: pre-Golanjor saves used `hdpe_110mm`; the
    // canonical key is now `hdpe_110mm_rm` (DWSSM 17-2 (IV)).
    const key = k === "hdpe_110mm" ? "hdpe_110mm_rm" : k;
    out[key] = safeNumber(val);
  });
  return out;
};

/**
 * Read the district DoR equipment inputs from a raw `master_settings.rates`
 * payload (`rates.dor_equipment_inputs`), falling back to the legacy
 * `norms.dorEquipmentInputs` location. Non-destructive: existing numeric
 * rates are never touched.
 */
export const dorEquipmentInputsFromRates = (
  rates: unknown,
  fallback?: unknown,
): DistrictEquipmentInputs =>
  normalizeDistrictEquipmentInputs(
    asObj(rates).dor_equipment_inputs ?? fallback,
  );

/** Coerce a boolean map (vat_overrides): non-boolean values are dropped. */
const normalizeBoolMap = (v: unknown): Record<string, boolean> => {
  const out: Record<string, boolean> = {};
  Object.entries(asObj(v)).forEach(([k, val]) => {
    if (typeof val === "boolean") out[k] = val;
  });
  return out;
};

/** Coerce a number map (quotedRates): every value becomes a finite number. */
const normalizeNumberMap = (v: unknown): Record<string, number> => {
  const out: Record<string, number> = {};
  Object.entries(asObj(v)).forEach(([k, val]) => {
    // Legacy key migration (see normalizeRatesMap).
    const key = k === "hdpe_110mm" ? "hdpe_110mm_rm" : k;
    out[key] = safeNumber(val);
  });
  return out;
};

const normalizeSignature = (v: unknown): Signature => {
  const o = asObj(v);
  return { name: asStr(o.name), designation: asStr(o.designation), date: asStr(o.date) };
};

const normalizeSignatures = (v: unknown): State["signatures"] => {
  const o = asObj(v);
  return {
    prepared: normalizeSignature(o.prepared),
    checked: normalizeSignature(o.checked),
    approved: normalizeSignature(o.approved),
  };
};

const normalizeNorm = (v: unknown): Norm | null => {
  const o = asObj(v);
  if (!o.id && !o.desc) return null;
  return {
    id: asStr(o.id),
    sheet: o.sheet === 2 ? 2 : 1,
    desc: asStr(o.desc),
    unit: asStr(o.unit),
    resources: normalizeNumberMap(o.resources),
    nrmId: typeof o.nrmId === "string" && o.nrmId.trim() ? o.nrmId : undefined,
    dorCode: typeof o.dorCode === "string" && o.dorCode.trim() ? o.dorCode : undefined,
    nameNe: typeof o.nameNe === "string" && o.nameNe.trim() ? o.nameNe : undefined,
    ucRate: typeof o.ucRate === "number" && Number.isFinite(o.ucRate) ? o.ucRate : undefined,
    contractorRate:
      typeof o.contractorRate === "number" && Number.isFinite(o.contractorRate) ? o.contractorRate : undefined,
  };
};

const normalizeNorms = (v: unknown): Norm[] =>
  enrichNormsWithOfficialCodes(
    asArr<unknown>(v)
      .map(normalizeNorm)
      .filter((n): n is Norm => n !== null),
  );

const normalizeRateItem = (v: unknown): RateItem | null => {
  const o = asObj(v);
  const key = asStr(o.key);
  if (!key) return null;
  const category: RateCategory =
    o.category === "labour" || o.category === "equipment" ? o.category : "material";
  return {
    key,
    category,
    name_ne: asStr(o.name_ne),
    name_en: asStr(o.name_en),
    unit: asStr(o.unit),
    rate: safeNumber(o.rate),
    isDefault: o.isDefault === true,
    isVatable: typeof o.isVatable === "boolean" ? o.isVatable : true,
  };
};

const normalizeRateItems = (v: unknown): RateItem[] =>
  asArr<unknown>(v)
    .map(normalizeRateItem)
    .filter((r): r is RateItem => r !== null);

const normalizeRows = (v: unknown): State["rows"] => {
  const o = asObj(v);
  const list = (arr: unknown): Row[] =>
    asArr<unknown>(arr)
      .filter((r) => isPlainObj(r))
      .map((r) => {
        const ro = r as Record<string, unknown>;
        return { id: asStr(ro.id), normId: asStr(ro.normId), quantity: safeNumber(ro.quantity) };
      });
  return { building: list(o.building), road: list(o.road) };
};

const normalizeMeasureRowsMap = (v: unknown): Record<string, MeasureRow[]> => {
  const out: Record<string, MeasureRow[]> = {};
  Object.entries(asObj(v)).forEach(([k, val]) => {
    out[k] = asArr<unknown>(val)
      .filter((r) => isPlainObj(r))
      .map((r) => {
        const ro = r as Record<string, unknown>;
        return {
          id: asStr(ro.id),
          description: asStr(ro.description),
          no: safeNumber(ro.no),
          length: safeNumber(ro.length),
          breadth: safeNumber(ro.breadth),
          height: safeNumber(ro.height),
          deduction: ro.deduction === true,
          remarks: typeof ro.remarks === "string" ? ro.remarks : undefined,
          noExpr: typeof ro.noExpr === "string" ? ro.noExpr : undefined,
          lengthExpr: typeof ro.lengthExpr === "string" ? ro.lengthExpr : undefined,
          breadthExpr: typeof ro.breadthExpr === "string" ? ro.breadthExpr : undefined,
          heightExpr: typeof ro.heightExpr === "string" ? ro.heightExpr : undefined,
          rebar: ro.rebar === true ? true : undefined,
          dia: ro.dia !== undefined ? safeNumber(ro.dia) : undefined,
          bars: ro.bars !== undefined ? safeNumber(ro.bars) : undefined,
          cutLength: ro.cutLength !== undefined ? safeNumber(ro.cutLength) : undefined,
        } as MeasureRow;
      });
  });
  return out;
};

const normalizeCrossSectionsMap = (v: unknown): Record<string, CrossSectionData> => {
  const out: Record<string, CrossSectionData> = {};
  Object.entries(asObj(v)).forEach(([k, val]) => {
    const o = asObj(val);
    out[k] = {
      linkTo: o.linkTo === "fill" ? "fill" : "cut",
      rows: asArr<unknown>(o.rows)
        .filter((r) => isPlainObj(r))
        .map((r) => {
          const ro = r as Record<string, unknown>;
          return {
            id: asStr(ro.id),
            chainage: safeNumber(ro.chainage),
            cutArea: safeNumber(ro.cutArea),
            fillArea: safeNumber(ro.fillArea),
            interval: ro.interval !== undefined && ro.interval !== null ? safeNumber(ro.interval) : undefined,
            cutExpr: typeof ro.cutExpr === "string" ? ro.cutExpr : undefined,
            fillExpr: typeof ro.fillExpr === "string" ? ro.fillExpr : undefined,
          };
        }),
    };
  });
  return out;
};

const normalizeIpcBills = (v: unknown): IpcBill[] =>
  asArr<unknown>(v)
    .filter((b) => isPlainObj(b))
    .map((b) => {
      const bo = b as Record<string, unknown>;
      return {
        id: asStr(bo.id),
        label: asStr(bo.label),
        date: asStr(bo.date),
        quantities: normalizeNumberMap(bo.quantities),
        measurements: normalizeMeasureRowsMap(bo.measurements),
        measurementMode: asObj(bo.measurementMode) as IpcBill["measurementMode"],
        syncedRowIds: asArr<unknown>(bo.syncedRowIds).map((x) => asStr(x)),
        retentionPct: safeNumber(bo.retentionPct),
        tdsPct: safeNumber(bo.tdsPct),
        mobAdvanceRecovery: safeNumber(bo.mobAdvanceRecovery),
        note: typeof bo.note === "string" ? bo.note : undefined,
        /* Official Thekka Bill header metadata (additive, contract mode) —
           preserved when present, undefined for legacy bills. */
        contractId: typeof bo.contractId === "string" ? bo.contractId : undefined,
        billSequence: typeof bo.billSequence === "string" ? bo.billSequence : undefined,
        workOrderDate: typeof bo.workOrderDate === "string" ? bo.workOrderDate : undefined,
        scheduledCompletionDate: typeof bo.scheduledCompletionDate === "string" ? bo.scheduledCompletionDate : undefined,
        timeExtensionDate: typeof bo.timeExtensionDate === "string" ? bo.timeExtensionDate : undefined,
        actualCompletionDate: typeof bo.actualCompletionDate === "string" ? bo.actualCompletionDate : undefined,
        contractorName: typeof bo.contractorName === "string" ? bo.contractorName : undefined,
        projectName: typeof bo.projectName === "string" ? bo.projectName : undefined,
        wardLocation: typeof bo.wardLocation === "string" ? bo.wardLocation : undefined,
        otherDeductions: bo.otherDeductions !== undefined ? safeNumber(bo.otherDeductions) : undefined,
        provisionalSumThisBill: bo.provisionalSumThisBill !== undefined ? safeNumber(bo.provisionalSumThisBill) : undefined,
        chequeNo: typeof bo.chequeNo === "string" ? bo.chequeNo : undefined,
        chequeDate: typeof bo.chequeDate === "string" ? bo.chequeDate : undefined,
        remarks: isPlainObj(bo.remarks)
          ? Object.fromEntries(Object.entries(bo.remarks as Record<string, unknown>).map(([k, v]) => [k, asStr(v)]))
          : undefined,
      } as IpcBill;
    });

const normalizeAoc = (v: unknown): AocSettings => {
  const o = asObj(v);
  return {
    contingencyPct: clampContingencyPct(safeNumber(o.contingencyPct ?? DEFAULT_AOC.contingencyPct)),
    provisionalSum: safeNumber(o.provisionalSum),
    provisionalNote: asStr(o.provisionalNote),
    publicContributionPct: clampPublicContributionPct(safeNumber(o.publicContributionPct ?? DEFAULT_AOC.publicContributionPct)),
  };
};

const normalizeCompletion = (v: unknown): CompletionSettings => {
  const o = asObj(v);
  const numMap = (x: unknown): Record<string, number> =>
    isPlainObj(x) ? normalizeNumberMap(x) : {};
  const strMap = (x: unknown): Record<string, string> =>
    isPlainObj(x)
      ? Object.fromEntries(Object.entries(x as Record<string, unknown>).map(([k, val]) => [k, asStr(val)]))
      : {};
  return {
    certificateTitle: asStr(o.certificateTitle) || DEFAULT_COMPLETION.certificateTitle,
    contractorName: asStr(o.contractorName),
    agreementNo: asStr(o.agreementNo),
    agreementDate: asStr(o.agreementDate),
    workOrderNo: asStr(o.workOrderNo),
    completionDate: asStr(o.completionDate),
    remarks: asStr(o.remarks),
    /* Official Variation Order (अनुसूची ७.१) fields — additive, contract mode. */
    variationOrderNo: asStr(o.variationOrderNo),
    variationOrderDate: asStr(o.variationOrderDate),
    variationQuantities: numMap(o.variationQuantities),
    variationRates: numMap(o.variationRates),
    voAbove25Rates: numMap(o.voAbove25Rates),
    variationRemarks: strMap(o.variationRemarks),
    /* Work Completion Report (कार्य स्वीकार प्रतिवेदन) header — additive. */
    workOrderDate: asStr(o.workOrderDate),
    scheduledCompletionDate: asStr(o.scheduledCompletionDate),
    timeExtensionVoDate: asStr(o.timeExtensionVoDate),
    actualCompletionDate: asStr(o.actualCompletionDate),
    justificationVariation: asStr(o.justificationVariation),
    voProvisionalSum:
      o.voProvisionalSum !== undefined && o.voProvisionalSum !== null && Number.isFinite(Number(o.voProvisionalSum))
        ? Number(o.voProvisionalSum)
        : undefined,
    /* Two-stage acceptance & completion (Rules 117 & 118) — additive. */
    reportDate: asStr(o.reportDate),
    dlpDays:
      o.dlpDays !== undefined && o.dlpDays !== null && Number.isFinite(Number(o.dlpDays)) && Number(o.dlpDays) > 0
        ? Number(o.dlpDays)
        : DEFAULT_COMPLETION.dlpDays,
    dlpInspectionStatus:
      o.dlpInspectionStatus === "no-defects" || o.dlpInspectionStatus === "rectified"
        ? o.dlpInspectionStatus
        : "none",
    dlpInspectionDate: asStr(o.dlpInspectionDate),
    dlpInspectionRemarks: asStr(o.dlpInspectionRemarks),
  };
};

const normalizeFinalBill = (v: unknown): FinalBillSettings => {
  const o = asObj(v);
  return {
    retentionRelease: safeNumber(o.retentionRelease),
    retentionHeld: safeNumber(o.retentionHeld),
    dlpMonths: safeNumber(o.dlpMonths ?? DEFAULT_FINAL_BILL.dlpMonths),
    otherAdjustments: safeNumber(o.otherAdjustments),
    finalBillDate: asStr(o.finalBillDate),
    finalBillRemarks: asStr(o.finalBillRemarks),
  };
};

/**
 * Coerce any workspace-shaped value (Supabase `workspace_state` JSONB,
 * legacy localStorage, backup file) into a complete WorkspaceState.
 * Missing/null sections default to empty objects/arrays — never null.
 */
export const normalizeWorkspaceState = (v: unknown): WorkspaceState => {
  const o = asObj(v);
  const p = asObj(o.project);
  const bills = normalizeIpcBills(o.ipcBills);
  return {
    project: {
      name: asStr(p.name),
      location: asStr(p.location),
      year: asStr(p.year),
      prepared: asStr(p.prepared),
      title: asStr(p.title),
      municipality: asStr(p.municipality),
      officeName: asStr(p.officeName),
      officeAddress: asStr(p.officeAddress),
      reportDate: asStr(p.reportDate),
    },
    signatures: normalizeSignatures(o.signatures),
    rows: normalizeRows(o.rows),
    measurements: normalizeMeasureRowsMap(o.measurements),
    crossSections: normalizeCrossSectionsMap(o.crossSections),
    aoc: normalizeAoc(o.aoc),
    ipcBills: bills,
    activeIpcIndex: Math.min(
      Math.max(0, Math.trunc(safeNumber(o.activeIpcIndex))),
      Math.max(0, bills.length - 1),
    ),
    completion: normalizeCompletion(o.completion),
    finalBill: normalizeFinalBill(o.finalBill),
    quotedRates: normalizeNumberMap(o.quotedRates),
    executionMode: o.executionMode === "user_committee" ? "user_committee" : "contract",
    workflow: normalizeWorkflow(o.workflow),
    detail: normalizeProjectDetail(o.detail),
  };
};

/**
 * Coerce any global-shaped value (Supabase `master_settings`, legacy
 * localStorage, backup file) into a complete GlobalData. Missing/null
 * sections default to empty objects/arrays — never null.
 */
export const normalizeGlobalData = (v: unknown): GlobalData => {
  const o = asObj(v);
  const fees = asObj(o.fees);
  return {
    rates: normalizeRatesMap(o.rates),
    customRates: normalizeRateItems(o.customRates),
    removedRateKeys: asArr<unknown>(o.removedRateKeys).map((x) => asStr(x)),
    vatOverrides: normalizeBoolMap(o.vatOverrides),
    vatMode: o.vatMode === "full" ? "full" : "selective",
    norms: normalizeNorms(o.norms),
    custom: normalizeNorms(o.custom),
    fees: {
      tp: fees.tp !== false,
      overhead: fees.overhead !== false,
      vat: fees.vat !== false,
    },
    precision: ([2, 3, 4] as Precision[]).includes(o.precision as Precision)
      ? (o.precision as Precision)
      : 2,
    totalWards: normalizeTotalWards(o.totalWards),
    letterhead: normalizeLetterhead(o.letterhead),
    dorEquipmentInputs: dorEquipmentInputsFromRates(o.rates, o.dorEquipmentInputs),
    projects: asArr<unknown>(o.projects)
      .filter((p) => isPlainObj(p))
      .map((p) => {
        const po = p as Record<string, unknown>;
        return {
          id: asStr(po.id),
          name: asStr(po.name),
          location: asStr(po.location),
          year: asStr(po.year),
          executionMode: (po.executionMode === "user_committee" ? "user_committee" : "contract") as ExecutionMode,
        };
      }),
  };
};

/**
 * Coerce any project-record-shaped value into a safe ProjectRecord:
 * strings default to "", allocatedBudget via Number(val) || 0, and the
 * workspace is fully normalized. Accepts both camelCase (app) and
 * snake_case (Supabase row) keys.
 */
export const normalizeProjectRecord = (v: unknown): ProjectRecord => {
  const o = asObj(v);
  const workspaceState = normalizeWorkspaceState(o.workspaceState ?? o.workspace_state);
  const allocatedBudget = safeNumber(o.allocatedBudget ?? o.allocated_budget);
  const statusRaw = o.status;
  const status: ProjectStatus =
    statusRaw === "Estimate Ready" || statusRaw === "Ongoing (IPC)" || statusRaw === "Completed"
      ? statusRaw
      : "Not Started";
  return {
    id: asStr(o.id),
    projectCode: asStr(o.projectCode ?? o.project_code),
    projectName: asStr(o.projectName ?? o.project_name) || workspaceState.project.name,
    wardLocation: asStr(o.wardLocation ?? o.ward_location) || workspaceState.project.location,
    fiscalYear: asStr(o.fiscalYear ?? o.fiscal_year) || workspaceState.project.year,
    allocatedBudget,
    status,
    workflowStatus: workflowStatusOf(workspaceState),
    workspaceState,
  };
};

/**
 * Coerce any portfolio-shaped value (localStorage `golanjor-portfolio-v1`,
 * backup file) into a safe PortfolioData. Returns null when the shape is
 * unusable (no globalData object / projectsList array) so callers can fall
 * back to legacy migration. Always lands on the Project List (activeProjectId
 * preserved only when it still exists).
 */
export const normalizePortfolioData = (v: unknown): PortfolioData | null => {
  if (!isPlainObj(v) || !isPlainObj(v.globalData) || !Array.isArray(v.projectsList)) return null;
  const projectsList = (v.projectsList as unknown[])
    .map(normalizeProjectRecord)
    .filter((p) => p.id !== "");
  const activeRaw = typeof v.activeProjectId === "string" ? v.activeProjectId : null;
  return {
    version: 1,
    globalData: normalizeGlobalData(v.globalData),
    projectsList,
    activeProjectId: activeRaw && projectsList.some((p) => p.id === activeRaw) ? activeRaw : null,
  };
};

/** Split a full State into its global part (shared) and workspace part (per project). */
export const splitState = (s: State): { globalData: GlobalData; workspaceState: WorkspaceState } => {
  const safe = (s ?? {}) as State;
  const globalData: GlobalData = {
    rates: normalizeRatesMap(safe.rates),
    customRates: normalizeRateItems(safe.customRates),
    removedRateKeys: asArr<unknown>(safe.removedRateKeys).map((x) => asStr(x)),
    vatOverrides: normalizeBoolMap(safe.vatOverrides),
    vatMode: safe.vatMode === "full" ? "full" : "selective",
    norms: normalizeNorms(safe.norms),
    custom: normalizeNorms(safe.custom),
    fees: {
      tp: safe.fees?.tp !== false,
      overhead: safe.fees?.overhead !== false,
      vat: safe.fees?.vat !== false,
    },
    precision: ([2, 3, 4] as Precision[]).includes(safe.precision) ? safe.precision : 2,
    totalWards: normalizeTotalWards(safe.totalWards),
    letterhead: normalizeLetterhead(safe.letterhead),
    dorEquipmentInputs: dorEquipmentInputsFromRates(safe.rates, safe.dorEquipmentInputs),
    projects: asArr<unknown>(safe.projects)
      .filter((p) => isPlainObj(p))
      .map((p) => {
        const po = p as Record<string, unknown>;
        return {
          id: asStr(po.id),
          name: asStr(po.name),
          location: asStr(po.location),
          year: asStr(po.year),
          executionMode: (po.executionMode === "user_committee" ? "user_committee" : "contract") as ExecutionMode,
        };
      }),
  };
  const workspaceState: WorkspaceState = normalizeWorkspaceState({
    project: safe.project,
    signatures: safe.signatures,
    rows: safe.rows,
    measurements: safe.measurements,
    crossSections: safe.crossSections,
    aoc: safe.aoc,
    ipcBills: safe.ipcBills,
    activeIpcIndex: safe.activeIpcIndex,
    completion: safe.completion,
    finalBill: safe.finalBill,
    quotedRates: safe.quotedRates,
    executionMode: safe.executionMode,
    workflow: safe.workflow,
    detail: safe.detail,
  });
  return { globalData, workspaceState };
};

/** Reassemble the full State the workspace engine expects. */
export const mergeState = (g: GlobalData, w: WorkspaceState): State => {
  const globalData = normalizeGlobalData(g);
  const workspace = normalizeWorkspaceState(w);
  return {
    ...workspace,
    detail: normalizeProjectDetail(workspace.detail),
    rates: globalData.rates,
    customRates: globalData.customRates,
    removedRateKeys: globalData.removedRateKeys,
    vatOverrides: globalData.vatOverrides,
    vatMode: globalData.vatMode,
    norms: globalData.norms,
    custom: globalData.custom,
    fees: globalData.fees,
    precision: globalData.precision,
    totalWards: normalizeTotalWards(globalData.totalWards),
    letterhead: normalizeLetterhead(globalData.letterhead),
    dorEquipmentInputs: normalizeDistrictEquipmentInputs(globalData.dorEquipmentInputs),
    projects: globalData.projects,
  };
};

/** A blank workspace for a brand-new project (project particulars pre-filled). */
export const emptyWorkspace = (base: State, meta: { name: string; location: string; year: string }): WorkspaceState => {
  const safeBase = normalizeWorkspaceState(base as unknown);
  return {
    project: { ...safeBase.project, name: meta.name, location: meta.location, year: meta.year || safeBase.project.year },
    signatures: safeBase.signatures,
    rows: { building: [], road: [] },
    measurements: {},
    crossSections: {},
    aoc: safeBase.aoc,
    ipcBills: [],
    activeIpcIndex: 0,
    completion: safeBase.completion,
    finalBill: safeBase.finalBill,
    quotedRates: {},
    executionMode: safeBase.executionMode,
    workflow: { ...DEFAULT_WORKFLOW },
    detail: { ...DEFAULT_PROJECT_DETAIL, photos: { ...DEFAULT_PROJECT_DETAIL.photos } },
  };
};

/* ------------------------------------------------------------------ */
/* Status derivation                                                   */
/* ------------------------------------------------------------------ */

/** Approval workflow status of a workspace (defaults to Draft for legacy saves). */
export const workflowStatusOf = (w: WorkspaceState | null | undefined): WorkflowStatus =>
  normalizeWorkflow(w?.workflow).status;

/** Derive the portfolio status from a workspace snapshot. */
export const deriveStatus = (w: WorkspaceState | null | undefined): ProjectStatus => {
  const ws = normalizeWorkspaceState(w);
  const hasRows = ws.rows.building.length > 0 || ws.rows.road.length > 0;
  if (!hasRows) return "Not Started";
  if (ws.completion.completionDate) return "Completed";
  if (ws.ipcBills.length > 0) return "Ongoing (IPC)";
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
  const safeGlobal = normalizeGlobalData(globalData);
  const safeWorkspace = normalizeWorkspaceState(workspace);
  const rates = safeGlobal.rates;
  const normById = new Map<string, Norm>();
  [...safeGlobal.norms, ...safeGlobal.custom].forEach((n) => normById.set(n.id, n));

  // Function declaration (hoisted) — declared before `flat`/`subTotal`/
  // `deptItems` below so it can never be accessed before initialization.
  function unitCost(norm: Norm): number {
    return Object.entries(norm.resources || {}).reduce((sum, [k, v]) => {
      const c = safeNumber(v) * safeNumber(rates[k]);
      return sum + (Number.isFinite(c) ? c : 0);
    }, 0);
  }

  const flat = [
    ...safeWorkspace.rows.building.map((r) => ({ ...r, sheet: 1 as const })),
    ...safeWorkspace.rows.road.map((r) => ({ ...r, sheet: 2 as const })),
  ]
    .map((r) => ({ ...r, norm: normById.get(r.normId) }))
    .filter((r) => r.norm);

  const totals: Record<string, number> = {};
  flat.forEach((r) =>
    Object.entries(r.norm!.resources || {}).forEach(([k, v]) => {
      const qty = safeNumber(v) * safeNumber(r.quantity);
      if (Number.isFinite(qty) && qty !== 0) totals[k] = (totals[k] || 0) + qty;
    }),
  );

  const isLabour = (k: string) => k.endsWith("_md");
  const isVatable = (k: string) => {
    const ov = safeGlobal.vatOverrides?.[k];
    if (typeof ov === "boolean") return ov;
    const custom = safeGlobal.customRates.find((r) => r.key === k);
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

  const executionMode = safeWorkspace.executionMode === "user_committee" ? "user_committee" : "contract";
  // VAT mode derives from the project's execution mode - the shared global vatMode must never leak across projects.
  const effectiveVatMode = executionMode === "user_committee" ? "selective" : "full";
  const publicContributionPct = clampPublicContributionPct(safeWorkspace.aoc?.publicContributionPct ?? 10);

  const subTotal = flat.reduce((s, r) => s + safeNumber(r.quantity) * unitCost(r.norm!), 0);
  const labour = Object.entries(totals)
    .filter(([k]) => isLabour(k))
    .reduce((s, [k, v]) => s + safeNumber(v) * safeNumber(rates[k]), 0);
  const tp = safeGlobal.fees?.tp ? labour * 0.03 : 0;
  // User Committee: contractor overhead is 0% (mirrors the workspace engine).
  const overhead = executionMode === "user_committee" ? 0 : (subTotal + tp) * 0.15;
  const localCost = Object.entries(totals)
    .filter(([k]) => !isVatable(k))
    .reduce((s, [k, v]) => s + safeNumber(v) * safeNumber(rates[k]), 0);
  const vatableCost = subTotal - localCost;
  const vatBase =
    effectiveVatMode === "full"
      ? subTotal + tp + overhead
      : vatableCost + tp + overhead * (subTotal > 0 ? vatableCost / subTotal : 0);
  const vat = safeGlobal.fees?.vat ? vatBase * 0.13 : 0;
  // Route through the workspace AOC engine so contingency + provisional sum
  // (and the user-committee public contribution) match the Estimate tab exactly.
  const aocTotals = computeAocTotals({
    direct: subTotal,
    tp,
    overhead,
    vatBase,
    vat,
    aoc: safeWorkspace.aoc,
    executionMode,
  });
  const estimateGrand = aocTotals.grand;

  const deptItems: IpcBoqItem[] = flat.map((r) => ({
    rowId: r.id,
    desc: r.norm!.desc,
    unit: r.norm!.unit,
    qty: safeNumber(r.quantity),
    rate: unitCost(r.norm!),
  }));
  const vatableShare = subTotal > 0 ? vatableCost / subTotal : 1;
  const contract = computeContractBoq(deptItems, safeWorkspace.quotedRates, { executionMode, publicContributionPct, vatableShare });
  const contractGrand = contract.grandTotal;
  const exec = computeExecutiveSummary({
    items: contract.items,
    bills: safeWorkspace.ipcBills || [],
    vatMode: effectiveVatMode,
    vatableShare,
    executionMode,
    publicContributionPct,
  });

  const budget = safeNumber(allocatedBudget);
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
