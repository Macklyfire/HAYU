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
import { normalizeExecutionMode, executionModeConfig, STATUTORY } from "@/lib/constants";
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
  demoProjectStrings,
  letterheadLinesFromMunicipality,
  normalizeMunicipality,
  type MunicipalityProfile,
} from "@/lib/municipality";
import {
  normalizeDistrictEquipmentInputs,
  type DistrictEquipmentInputs,
} from "@/lib/data/dorEquipment";
import { enrichNormsWithOfficialCodes, withNormSpecBracket } from "@/lib/data/norms";
import { normalizePendingNorms, type PendingNorm } from "@/lib/norms-types";
import {
  normalizeMasterSpecifications,
  type MasterSpecification,
} from "@/types/masterSpecification";
import {
  normalizeTechnicalSpecifications,
  type TechnicalSpecifications,
} from "@/lib/techSpec";

export type { LetterheadSettings };
export type { MunicipalityProfile };

/* ------------------------------------------------------------------ */
/* Shared types (mirrored from src/pms/pages/Index.tsx so the portfolio layer can   */
/* compute financials without importing the page component).          */
/* ------------------------------------------------------------------ */

export type Res = Record<string, number>;
export type Norm = {
  id: string;
  sheet: 1 | 2;
  desc: string;
  unit: string;
  resources: Res;
  /** Official NRM ID (e.g. "NRM514") — Demo F/Y 2083/84. Optional for legacy/custom norms. */
  nrmId?: string;
  /** DOR / DUDBC reference code (e.g. "DOR 26.3 (C)", "DUDBC D1 7-2"). Optional for legacy/custom norms. */
  dorCode?: string;
  /** Nepali work name alias used for picker search. Optional. */
  nameNe?: string;
  /** Approved User Committee rate (NRs.) — F/Y 2083/84 Rate Summary Schedule. Optional. */
  ucRate?: number;
  /** Approved Contractor rate (NRs.) — F/Y 2083/84 Rate Summary Schedule. Optional. */
  contractorRate?: number;
  /** Master Specification linked to this norm (master_settings.specifications.spec_id) — carried from a pending-norm proposal on approval. Optional for legacy norms. */
  linked_spec_id?: string;
  /* --- Extended DWRI 2081 / DOR 2075 / DUDBC fields (optional, preserved
     through normalization so cloud `items` never lose their identity) --- */
  authority?: string;
  normRefCode?: string;
  category?: string;
  descriptionEn?: string;
  descriptionNp?: string;
  nameEn?: string;
  nameNp?: string;
  baseQuantity?: number;
  outputUnit?: string;
  toolsAndPlantsPct?: number;
  source?: string;
  variant?: string;
  subItems?: unknown[];
  section?: string;
  remarks?: { en?: string; np?: string };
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
  /** Official print letterhead (shared across all projects). Optional for legacy saves. */
  letterhead?: LetterheadSettings;
  /** Palika profile (shared across all projects). Optional for legacy saves. */
  municipality?: MunicipalityProfile;
  /** Grouped district master rates (shared; preserved verbatim on save). Optional for legacy saves. */
  districtRates?: DistrictRatesPayload | null;
  /** DoR Plant & Machinery district input rates (diesel, heating oil, electricity, crew daily rates). Optional for legacy saves. */
  dorEquipmentInputs?: DistrictEquipmentInputs;
  /** Per-project Tab 3 rate overrides (rowId → resourceKey → NRs.) — editable per project, never written to master_settings. Optional for legacy saves. */
  rateOverrides?: Record<string, Record<string, number>>;
  /** Engineer-edited Tab 4 (AoC) / Tab 5 (BoQ) item descriptions, keyed by
   *  smartSpecItemKey (normalized desc + unit + rate). Optional for legacy saves. */
  customDescriptions?: Record<string, string>;
  /** Item keys whose description was manually edited by the engineer.
   *  "Regenerate Spec" refreshes auto-generated text but preserves these.
   *  Optional for legacy saves. */
  manualDescriptions?: Record<string, boolean>;
  /** Engineer-edited Technical Specification (Bid Document Section VI)
   *  overrides — general clauses, item-wise fields and custom clauses.
   *  Optional for legacy saves. */
  technicalSpecifications?: TechnicalSpecifications;
  /** Pending custom-norm proposals (shared; mirrored from GlobalData). Optional for legacy saves. */
  pendingNorms?: PendingNorm[];
  /** Master Specifications library (shared; mirrored from GlobalData). Optional for legacy saves. */
  specifications?: MasterSpecification[];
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
  /** Total number of wards (कुल वडा संख्या) — Admin-configurable, 1–35, default 7.
      Mirrored from `municipality.totalWards` (single source of truth). */
  totalWards: number;
  /** Official print letterhead (shared across all projects; Engineer/Admin editable). */
  letterhead: LetterheadSettings;
  /** Palika profile (shared across all projects; Engineer/Admin editable).
      `municipality.totalWards` is the single source of truth for wards. */
  municipality: MunicipalityProfile;
  /** DoR Plant & Machinery district input rates (shared; Engineer/Admin editable, others view-only). */
  dorEquipmentInputs: DistrictEquipmentInputs;
  /** Grouped district master rates (master_settings.rates.manpower/materials/equipment_rental/transportation) — preserved verbatim on save so the grouped shape is never lost. */
  districtRates?: DistrictRatesPayload;
  /** Custom norms proposed by sub_engineers awaiting engineer_admin verification
      (master_settings.norms.pending_norms) — NEVER merged into live `norms`
      until approved. Optional for legacy saves. */
  pendingNorms?: PendingNorm[];
  /** Master Specifications library (master_settings.specifications) — shared
      technical reference clauses. Optional for legacy saves; defaults to []. */
  specifications?: MasterSpecification[];
  /** Lightweight registry of project names/modes (kept in sync with projectsList). */
  projects: State["projects"];
};

/* ------------------------------------------------------------------ */
/* District master rates (grouped master_settings.rates shape)         */
/* ------------------------------------------------------------------ */

/** One grouped district rate item (master_settings.rates.<group>.<key>). */
export type DistrictRateItem = {
  key: string;
  nameEn: string;
  nameNp: string;
  unit: string;
  rate: number;
  isVatable: boolean;
};

/** The four grouped sections of the Demo district rate schedule. */
export type DistrictRatesPayload = {
  manpower: Record<string, DistrictRateItem>;
  materials: Record<string, DistrictRateItem>;
  equipment_rental: Record<string, DistrictRateItem>;
  transportation: Record<string, DistrictRateItem>;
  fiscal_year?: string;
  municipality?: string;
};

export const DISTRICT_RATE_GROUPS = ["manpower", "materials", "equipment_rental", "transportation"] as const;
export type DistrictRateGroup = (typeof DISTRICT_RATE_GROUPS)[number];

/** Group → app RateCategory (transportation is equipment hire). */
export const DISTRICT_GROUP_CATEGORY: Record<DistrictRateGroup, RateCategory> = {
  manpower: "labour",
  materials: "material",
  equipment_rental: "equipment",
  transportation: "equipment",
};

/** Keys inside `master_settings.rates` that are NOT numeric resource rates. */
export const DISTRICT_NON_RATE_KEYS = new Set<string>([
  "dor_equipment_inputs",
  "manpower",
  "materials",
  "equipment_rental",
  "transportation",
  "fiscal_year",
  "municipality",
]);

/* ------------------------------------------------------------------ */
/* Name → rate-key mapping (nested district schedule keys)             */
/*                                                                     */
/* The district schedule stores rates under canonical keys such as     */
/* `LAB_UNSKILLED` / `EQP_EXCAVATOR_DRY` / `MAT_CEMENT_OPC_53` inside   */
/* `rates.manpower` / `rates.equipment_rental` / `rates.materials`.    */
/* Norm resources, however, reference the app's flat keys              */
/* (`unskilled_md`, `excavator_hr`, `cement_tonne`, …). This mapping   */
/* bridges the two so a norm line named e.g. "Unskilled" resolves to   */
/* the nested `rates.manpower.LAB_UNSKILLED` value instead of 0.       */
/* ------------------------------------------------------------------ */

/** Display name (as shown in norms / rate tables) → canonical district rate key. */
export const RESOURCE_NAME_TO_RATE_KEY: Record<string, string> = {
  Unskilled: "LAB_UNSKILLED",
  Skilled: "LAB_SKILLED",
  "Semi-Skilled": "LAB_SEMI_SKILLED",
  Excavator: "EQP_EXCAVATOR_DRY",
  Dozer: "EQP_DOZER_DRY",
  "Mixture machine": "EQP_MIXER",
  Vibrator: "EQP_VIBRATOR_WET",
  "OPC Cement": "MAT_CEMENT_OPC_53",
  "Clean Sand": "MAT_SAND_CRUSHER",
  "Boulder Stone": "MAT_BOULDER",
  "TMT Steel": "MAT_TMT_MAIN",
  Water: "MAT_WATER",
};

/** Canonical district rate key → app flat resource key (inverse of the name map). */
export const RATE_KEY_TO_FLAT_KEY: Record<string, string> = {
  LAB_UNSKILLED: "unskilled_md",
  LAB_SKILLED: "skilled_md",
  LAB_SEMI_SKILLED: "semiskilled_md",
  EQP_EXCAVATOR_DRY: "excavator_hr",
  EQP_DOZER_DRY: "dozer_hr",
  EQP_MIXER: "mixer_hr",
  EQP_VIBRATOR_WET: "vibrator_hr",
  MAT_CEMENT_OPC_53: "cement_tonne",
  MAT_SAND_CRUSHER: "crusher_sand_cum",
  MAT_BOULDER: "boulder_cum",
  MAT_TMT_MAIN: "rebar_tonne",
  MAT_WATER: "water_kl",
};

/** App flat resource key → canonical district rate key (inverse of RATE_KEY_TO_FLAT_KEY). */
export const FLAT_KEY_TO_RATE_KEY: Record<string, string> = Object.fromEntries(
  Object.entries(RATE_KEY_TO_FLAT_KEY).map(([rateKey, flatKey]) => [flatKey, rateKey]),
);

/** Normalize a resource display name for mapping lookups (trim + collapse spaces). */
const normalizeResourceName = (name: string): string =>
  String(name ?? "").trim().replace(/\s+/g, " ");

/**
 * Resolve a resource display name (e.g. "Unskilled", "OPC Cement") to its
 * canonical district rate key (`LAB_UNSKILLED`, `MAT_CEMENT_OPC_53`, …).
 * Returns null when the name has no mapping — callers must show
 * "No rate mapped" instead of silently using 0.
 */
export const rateKeyForResourceName = (name: string): string | null =>
  RESOURCE_NAME_TO_RATE_KEY[normalizeResourceName(name)] ?? null;

/**
 * Resolve any resource reference — a display name ("Unskilled"), a canonical
 * district key ("LAB_UNSKILLED"), or an app flat key ("unskilled_md") — to
 * the canonical district rate key. Returns null when unmapped.
 */
export const canonicalRateKey = (ref: string): string | null => {
  const name = normalizeResourceName(ref);
  if (!name) return null;
  if (RESOURCE_NAME_TO_RATE_KEY[name]) return RESOURCE_NAME_TO_RATE_KEY[name];
  if (RATE_KEY_TO_FLAT_KEY[name]) return name;
  if (FLAT_KEY_TO_RATE_KEY[name]) return FLAT_KEY_TO_RATE_KEY[name];
  return null;
};

/** Group that owns a canonical district rate key. */
export const districtGroupForRateKey = (rateKey: string): DistrictRateGroup | null => {
  if (rateKey.startsWith("LAB_")) return "manpower";
  if (rateKey.startsWith("EQP_")) return "equipment_rental";
  if (rateKey.startsWith("MAT_")) return "materials";
  if (rateKey.startsWith("TRN_")) return "transportation";
  return null;
};

/**
 * Read one nested district rate (`rates.<group>.<rateKey>.rate`) from a raw
 * `master_settings.rates` payload. Accepts the canonical object shape
 * (`{ rate: 924 }`) and plain numeric values. Returns undefined when the
 * group/key is absent or the group was corrupted to a number (the
 * `manpower: 0` bug) — never coerces a corrupted group to 0.
 */
export const nestedDistrictRate = (rates: unknown, rateKey: string): number | undefined => {
  const group = districtGroupForRateKey(rateKey);
  if (!group) return undefined;
  const section = asObj(rates)[group];
  if (!isPlainObj(section)) return undefined;
  const raw = section[rateKey];
  if (typeof raw === "number") return Number.isFinite(raw) ? raw : undefined;
  if (isPlainObj(raw)) {
    const n = Number(raw.rate ?? raw.value ?? raw.amount);
    return Number.isFinite(n) ? n : undefined;
  }
  return undefined;
};

/**
 * Resolve the effective rate for a resource reference (display name,
 * canonical district key, or app flat key) against a flat rates map and/or
 * a raw nested `master_settings.rates` payload.
 *
 * Resolution order: explicit flat value → nested district value (via the
 * name→rate-key mapping) → undefined ("No rate mapped"). A flat value of 0
 * is treated as unset when a nested value exists, so a corrupted/zeroed
 * flat entry can never mask the real district rate.
 */
export const resolveResourceRate = (
  ref: string,
  flatRates: Record<string, number> | null | undefined,
  nestedRates?: unknown,
): number | undefined => {
  const flat = flatRates ?? {};
  const direct = flat[ref];
  if (typeof direct === "number" && Number.isFinite(direct) && direct !== 0) return direct;
  const rateKey = canonicalRateKey(ref);
  if (rateKey) {
    const flatKey = RATE_KEY_TO_FLAT_KEY[rateKey];
    const viaFlat = flat[flatKey];
    if (typeof viaFlat === "number" && Number.isFinite(viaFlat) && viaFlat !== 0) return viaFlat;
    const viaNested = nestedRates !== undefined ? nestedDistrictRate(nestedRates, rateKey) : undefined;
    if (viaNested !== undefined) return viaNested;
  }
  return typeof direct === "number" && Number.isFinite(direct) ? direct : undefined;
};

/**
 * Sanitize a raw `master_settings.rates` payload for writing: the four
 * grouped sections (`manpower`, `materials`, `equipment_rental`,
 * `transportation`) must ALWAYS be objects — never numbers. A corrupted
 * numeric group (the `manpower: 0` overwrite bug) is replaced by the
 * matching group from `fallback` (the existing DB row) when available,
 * otherwise by an empty object. Flat numeric rates pass through untouched;
 * non-finite flat values are dropped rather than coerced to 0.
 */
export const sanitizeRatesForWrite = (
  rates: unknown,
  fallback?: unknown,
): Record<string, unknown> => {
  const out: Record<string, unknown> = { ...asObj(rates) };
  const fb = asObj(fallback);
  DISTRICT_RATE_GROUPS.forEach((group) => {
    if (!isPlainObj(out[group])) {
      out[group] = isPlainObj(fb[group]) ? { ...(fb[group] as Record<string, unknown>) } : {};
    }
  });
  Object.keys(out).forEach((key) => {
    if (DISTRICT_NON_RATE_KEYS.has(key)) return;
    const v = out[key];
    if (typeof v !== "number" || !Number.isFinite(v)) delete out[key];
  });
  return out;
};

const districtItemFromRaw = (key: string, raw: unknown, group: DistrictRateGroup): DistrictRateItem | null => {
  const o = asObj(raw);
  const rate = safeNumber(o.rate ?? o.value ?? o.amount);
  const nameEn = asStr(o.nameEn ?? o.name_en ?? o.name ?? o.labelEn);
  const nameNp = asStr(o.nameNp ?? o.name_ne ?? o.labelNp);
  if (!nameEn && !nameNp && rate === 0 && !("rate" in o)) return null;
  return {
    key,
    nameEn: nameEn || nameNp || key,
    nameNp: nameNp || nameEn || key,
    unit: asStr(o.unit) || (group === "manpower" ? "md" : group === "materials" ? "No" : "Hour"),
    rate,
    isVatable: typeof o.isVatable === "boolean" ? o.isVatable : true,
  };
};

/**
 * Parse the grouped district sections out of a raw `master_settings.rates`
 * payload. Accepts both the canonical object shape
 * (`{ manpower: { skilled_md: { rate, unit, nameEn, nameNp, isVatable } } }`)
 * and a flat numeric map per group. Returns null when no grouped section
 * carries any item (legacy flat-only rows).
 */
export const districtRatesFromRates = (rates: unknown): DistrictRatesPayload | null => {
  const o = asObj(rates);
  const payload: DistrictRatesPayload = { manpower: {}, materials: {}, equipment_rental: {}, transportation: {} };
  let found = false;
  DISTRICT_RATE_GROUPS.forEach((group) => {
    const section = o[group];
    if (Array.isArray(section)) {
      section.forEach((raw) => {
        const item = districtItemFromRaw(asStr(asObj(raw).key), raw, group);
        if (item && item.key) { payload[group][item.key] = item; found = true; }
      });
    } else if (isPlainObj(section)) {
      Object.entries(section).forEach(([key, raw]) => {
        const item = isPlainObj(raw)
          ? districtItemFromRaw(key, raw, group)
          : { key, nameEn: key, nameNp: key, unit: group === "manpower" ? "md" : "No", rate: safeNumber(raw), isVatable: true };
        if (item) { payload[group][item.key] = item; found = true; }
      });
    }
  });
  if (!found) return null;
  const fy = o.fiscal_year;
  if (typeof fy === "string" && fy.trim()) payload.fiscal_year = fy;
  const muni = o.municipality;
  if (typeof muni === "string" && muni.trim()) payload.municipality = muni;
  return payload;
};

/**
 * Flatten grouped district rates into the app's flat `rates` map +
 * `vatOverrides` + registry `RateItem`s. Flat numeric keys already present
 * in `rates` WIN over grouped values (existing state/custom overrides are
 * never overwritten); grouped items only fill gaps and register metadata
 * (names/unit/VAT) for keys the app does not know yet.
 */
export const flattenDistrictRates = (
  payload: DistrictRatesPayload | null | undefined,
  flatRates: Record<string, number>,
  vatOverrides: Record<string, boolean>,
): { rates: Record<string, number>; vatOverrides: Record<string, boolean>; items: RateItem[] } => {
  const rates = { ...flatRates };
  const overrides = { ...vatOverrides };
  const items: RateItem[] = [];
  if (!payload) return { rates, vatOverrides: overrides, items };
  DISTRICT_RATE_GROUPS.forEach((group) => {
    Object.values(payload[group] ?? {}).forEach((item) => {
      const key = item.key === "hdpe_110mm" ? "hdpe_110mm_rm" : item.key;
      if (rates[key] === undefined) rates[key] = item.rate;
      if (overrides[key] === undefined) overrides[key] = item.isVatable;
      items.push({
        key,
        category: DISTRICT_GROUP_CATEGORY[group],
        name_ne: item.nameNp,
        name_en: item.nameEn,
        unit: item.unit,
        rate: rates[key] ?? item.rate,
        isDefault: false,
        isVatable: overrides[key] ?? item.isVatable,
      });
    });
  });
  /* Bridge canonical district keys (LAB_UNSKILLED, MAT_CEMENT_OPC_53, …)
     to the app's flat resource keys so norms referencing `unskilled_md` /
     `cement_tonne` / … resolve non-zero rates from the nested schedule.
     Flat values already present always win; a flat 0 never masks a real
     nested rate. */
  Object.entries(RATE_KEY_TO_FLAT_KEY).forEach(([rateKey, flatKey]) => {
    const nested = nestedDistrictRate(payload as unknown, rateKey);
    if (nested === undefined) return;
    if (rates[flatKey] === undefined || rates[flatKey] === 0) rates[flatKey] = nested;
  });
  return { rates, vatOverrides: overrides, items };
};

/**
 * Rebuild the grouped district payload from the live flat rates + registry
 * so a save writes BOTH shapes consistently. Existing grouped items keep
 * their names/unit; flat-only keys are appended to their category group.
 * `dor_equipment_inputs` is never touched here.
 */
export const buildDistrictRatesPayload = (
  existing: DistrictRatesPayload | null | undefined,
  flatRates: Record<string, number>,
  registry: RateItem[],
  vatOverrides: Record<string, boolean>,
): DistrictRatesPayload => {
  const payload: DistrictRatesPayload = {
    manpower: { ...(existing?.manpower ?? {}) },
    materials: { ...(existing?.materials ?? {}) },
    equipment_rental: { ...(existing?.equipment_rental ?? {}) },
    transportation: { ...(existing?.transportation ?? {}) },
    fiscal_year: existing?.fiscal_year,
    municipality: existing?.municipality,
  };
  const groupOf = (item: RateItem): DistrictRateGroup =>
    item.category === "labour" ? "manpower" : item.category === "equipment" ? "equipment_rental" : "materials";
  registry.forEach((item) => {
    const group = groupOf(item);
    const prev = payload[group][item.key];
    payload[group][item.key] = {
      key: item.key,
      nameEn: prev?.nameEn || item.name_en || item.key,
      nameNp: prev?.nameNp || item.name_ne || item.key,
      unit: prev?.unit || item.unit,
      rate: flatRates[item.key] ?? item.rate,
      isVatable: vatOverrides[item.key] ?? item.isVatable,
    };
  });
  /* Mirror mapped flat rates into their canonical nested keys
     (unskilled_md → manpower.LAB_UNSKILLED, cement_tonne →
     materials.MAT_CEMENT_OPC_53, …) so both shapes stay consistent and
     the nested schedule is never left empty/zeroed by a flat-only save. */
  Object.entries(FLAT_KEY_TO_RATE_KEY).forEach(([flatKey, rateKey]) => {
    const group = districtGroupForRateKey(rateKey);
    if (!group) return;
    const flatValue = flatRates[flatKey];
    const prev = payload[group][rateKey];
    if (flatValue === undefined && !prev) return;
    payload[group][rateKey] = {
      key: rateKey,
      nameEn: prev?.nameEn || flatKey,
      nameNp: prev?.nameNp || flatKey,
      unit: prev?.unit || (group === "manpower" ? "md" : group === "materials" ? "No" : "Hour"),
      rate: flatValue ?? prev?.rate ?? 0,
      isVatable: vatOverrides[flatKey] ?? prev?.isVatable ?? true,
    };
  });
  return payload;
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
  /** Per-project Tab 3 rate overrides (rowId → resourceKey → NRs.). Optional for legacy saves. */
  rateOverrides?: Record<string, Record<string, number>>;
  /** Engineer-edited Tab 4 (AoC) / Tab 5 (BoQ) item descriptions, keyed by
   *  smartSpecItemKey (normalized desc + unit + rate). Optional for legacy saves. */
  customDescriptions?: Record<string, string>;
  /** Item keys whose description was manually edited by the engineer.
   *  "Regenerate Spec" refreshes auto-generated text but preserves these.
   *  Optional for legacy saves. */
  manualDescriptions?: Record<string, boolean>;
  /** Engineer-edited Technical Specification (Bid Document Section VI)
   *  overrides — general clauses, item-wise fields and custom clauses.
   *  Optional for legacy saves. */
  technicalSpecifications?: TechnicalSpecifications;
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
  /**
   * Auth user id of the creator (`projects.created_by`). Only this owner
   * may delete the project (enforced by RLS + the Delete-button rule).
   * Null for legacy rows created before ownership tracking — nobody can
   * delete those until an admin backfills created_by via SQL.
   */
  createdBy?: string | null;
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
  "pendingNorms",
  "specifications",
  "fees",
  "precision",
  "totalWards",
  "letterhead",
  "municipality",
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
  "rateOverrides",
  "customDescriptions",
  "manualDescriptions",
  "technicalSpecifications",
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

/**
 * Municipal-level option appended after all wards (legacy).
 * Kept exported for backward compatibility with older saved values —
 * `normalizeWardLocation` maps it to the Unassigned bucket, and
 * `buildWardOptions` no longer offers it as a selectable ward.
 */
export const MUNICIPAL_WARD_VALUE = "गाउँपालिका स्तरीय / मुख्य कार्यालय (Municipal Level)";

/** Bucket label for projects whose stored ward is empty or legacy free-text. */
export const UNASSIGNED_WARD_VALUE = "Unassigned / वडा नतोकिएको";

/** Pure Nepali display label for the Unassigned bucket (UI only — the stored
 *  canonical value above is never rewritten). */
export const UNASSIGNED_WARD_LABEL_NE = "वडा नतोकिएको";

/**
 * Language-aware ward display label (UI only — stored values, counting and
 * filtering are untouched):
 *  - `ne` → strictly `वडा नं. १` … `वडा नं. ७` (Devanagari digits, NO
 *    `(Ward No. 1)` parenthetical) and `वडा नतोकिएको` for Unassigned.
 *  - `en` → the canonical stored label (`वडा नं. १ (Ward No. 1)` /
 *    `Unassigned / वडा नतोकिएको`), unchanged.
 * Accepts any stored ward value (canonical, bare number, legacy free-text)
 * and resolves it through `extractWardNumber`, so legacy strings display
 * cleanly in Nepali mode without mutating the database value.
 */
export const formatWardLabel = (
  value: unknown,
  totalWards: number,
  language: "ne" | "en" = "ne",
): string => {
  const normalized = normalizeWardLocation(value, totalWards);
  if (language !== "ne") return normalized;
  if (normalized === UNASSIGNED_WARD_VALUE) return UNASSIGNED_WARD_LABEL_NE;
  const n = extractWardNumber(normalized, totalWards);
  return n === null ? UNASSIGNED_WARD_LABEL_NE : `वडा नं. ${toDevanagari(n)}`;
};

/**
 * Generate the standardized ward dropdown options from the configured
 * total: वडा नं. १ (Ward No. 1) … वडा नं. {totalWards} (Ward No. {totalWards}).
 * Strictly the official wards 1..totalWards — no Municipal Level, no
 * free-text entries.
 */
export const buildWardOptions = (totalWards: number): string[] => {
  const total = normalizeTotalWards(totalWards);
  const options: string[] = [];
  for (let i = 1; i <= total; i++) options.push(wardOptionValue(i));
  return options;
};

/**
 * Extract the integer ward number from any stored `ward_location` value,
 * whether it uses English digits (`1`–`7`) or Nepali Devanagari digits
 * (`१`–`७`):
 *  - Devanagari digits (`०१२३४५६७८९`) are converted to ASCII first.
 *  - The ward number is then matched by, in order: `वडा नं. <n>`,
 *    `Ward No. <n>` (also bare `Ward <n>`), bare `वडा <n>`, or a standalone
 *    number (`"3"`, `"३"`).
 *  - Returns `null` when no ward number is found, or when the matched
 *    number falls outside `1..totalWards` (`master_settings.totalWards`;
 *    defaults to the 1–35 configuration range when omitted).
 *
 * This is the single shared normalization used for BOTH counting
 * ("Projects by Ward") and filtering (Recent Projects table / ward
 * dropdown), so a project stored as `वडा नं. १ (Ward No. 1)` is counted
 * under Ward 1 and shown when Ward 1 is selected — regardless of which
 * digit script the legacy string used.
 */
export const extractWardNumber = (
  wardLocation: string | null | undefined,
  totalWards?: number,
): number | null => {
  if (wardLocation == null) return null;
  const raw = String(wardLocation).trim();
  if (!raw) return null;
  const total = totalWards === undefined ? MAX_TOTAL_WARDS : normalizeTotalWards(totalWards);
  // 1) Normalize Nepali Devanagari digits to ASCII so both scripts match.
  const ascii = raw.replace(/[०-९]/g, (d) => String("०१२३४५६७८९".indexOf(d)));
  // 2) Labeled ward patterns first, then a standalone number. `(?!\d)`
  //    prevents matching the first digits of a longer number (e.g. a year).
  const patterns = [
    /वडा\s*नं\.?\s*(\d{1,2})(?!\d)/i,
    /ward\s*(?:no\.?)?\s*(\d{1,2})(?!\d)/i,
    /वडा\s*(\d{1,2})(?!\d)/i,
    /^\s*(\d{1,2})\s*$/,
  ];
  for (const re of patterns) {
    const m = ascii.match(re);
    if (m) {
      const n = Number(m[1]);
      return Number.isInteger(n) && n >= 1 && n <= total ? n : null;
    }
  }
  return null;
};

/**
 * Normalize any stored `ward_location` value to a canonical ward bucket:
 *  - an exact official ward (`वडा नं. ३ (Ward No. 3)`, 1..totalWards) → itself
 *  - a bare ward number (`"3"`, `"३"`, `"Ward No. 3"`, `"वडा नं. ३"`) → its
 *    official label, when within 1..totalWards
 *  - anything else (empty, legacy free-text addresses such as
 *    "Demo Rural…", the legacy Municipal Level value, or a
 *    ward number outside the configured range) → `UNASSIGNED_WARD_VALUE`
 *
 * Display/aggregation only — the stored value is never rewritten here, so
 * a legacy project stays "Unassigned" until the user picks a valid ward
 * in Project Details (Tab 1). Delegates to `extractWardNumber` so counting
 * and filtering always agree.
 */
export const normalizeWardLocation = (value: unknown, totalWards: number): string => {
  const total = normalizeTotalWards(totalWards);
  const raw = typeof value === "string" ? value.trim() : value == null ? "" : String(value).trim();
  if (!raw) return UNASSIGNED_WARD_VALUE;
  const n = extractWardNumber(raw, total);
  return n === null ? UNASSIGNED_WARD_VALUE : wardOptionValue(n);
};

/** True when `value` is exactly one of the official wards 1..totalWards. */
export const isOfficialWard = (value: unknown, totalWards: number): boolean => {
  if (typeof value !== "string") return false;
  return buildWardOptions(normalizeTotalWards(totalWards)).includes(value.trim());
};

/* ------------------------------------------------------------------ */
/* Project code display + generation                                   */
/*                                                                     */
/* The internal database `id` (timestamp-random fallback such as       */
/* `1796974876062-1h3rqm`, or a UUID) must NEVER be shown to users as  */
/* a project code. `formatDisplayProjectCode` is the single display    */
/* chokepoint: it returns the clean human-readable `project_code`, or  */
/* "" when the code is empty/missing or is actually an internal id —   */
/* callers then render a subtle "Code Pending" pill instead. The       */
/* stored value and the primary key are never rewritten here.          */
/* ------------------------------------------------------------------ */

/** Internal timestamp-random fallback ids produced by `uid()` (e.g. `1796974876062-1h3rqm`). */
const INTERNAL_TIMESTAMP_ID_RE = /^\d{10,}-[a-z0-9]+$/i;
/** Standard UUID shape (Supabase-generated ids). */
const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/** True when a value looks like an internal timestamp/UUID id rather than a human project code. */
export const isInternalProjectId = (value: unknown): boolean => {
  const s = typeof value === "string" ? value.trim() : "";
  if (!s) return false;
  return INTERNAL_TIMESTAMP_ID_RE.test(s) || UUID_RE.test(s);
};

/**
 * Clean human-readable project code for display, or "" when the project
 * has no usable code yet (empty, missing, or an internal timestamp/UUID
 * id). Accepts a ProjectRecord-like object (`projectCode` /
 * `project_code`) or a raw code string. Display-only — never mutates
 * the stored record or its primary key.
 */
export const formatDisplayProjectCode = (
  project: { projectCode?: unknown; project_code?: unknown } | string | null | undefined,
): string => {
  const raw = typeof project === "string" ? project : project?.projectCode ?? project?.project_code;
  const code = typeof raw === "string" ? raw.trim() : raw == null ? "" : String(raw).trim();
  if (!code || isInternalProjectId(code)) return "";
  return code;
};

/** True when a project already has a clean human-readable code to display. */
export const hasDisplayProjectCode = (
  project: { projectCode?: unknown; project_code?: unknown } | string | null | undefined,
): boolean => formatDisplayProjectCode(project) !== "";

/** Short fiscal-year segment for generated codes: "2083/084" → "083/84", "083/84" → "083/84". */
const fiscalYearShortSegment = (fiscalYear: unknown): string => {
  const fy = typeof fiscalYear === "string" ? fiscalYear.trim() : "";
  const m = fy.match(/(\d{2,4})\s*\/\s*(\d{2,4})/);
  if (!m) return "";
  const start = m[1].length === 4 ? m[1].slice(2) : m[1];
  const end = m[2].length >= 3 ? m[2].slice(-2) : m[2];
  return `${start}/${end}`;
};

/**
 * Next clean sequential municipal project code, e.g. `PRJ-083/84-001`.
 * Scans the existing projects' display codes for the same fiscal year
 * and increments past the highest numeric suffix, so codes stay unique
 * and human-readable. Never returns an internal timestamp/UUID id —
 * the database primary key (`projects.id`) is unaffected.
 */
export const generateSequentialProjectCode = (
  existing: Array<{ projectCode?: unknown; project_code?: unknown }> | null | undefined,
  fiscalYear?: unknown,
): string => {
  const fySegment = fiscalYearShortSegment(fiscalYear);
  const prefix = fySegment ? `PRJ-${fySegment}` : "PRJ";
  const re = new RegExp(`^${prefix.replace(/\//g, "\\/")}-?(\\d+)$`, "i");
  let max = 0;
  (Array.isArray(existing) ? existing : []).forEach((p) => {
    const m = formatDisplayProjectCode(p).match(re);
    if (m) max = Math.max(max, Number(m[1]) || 0);
  });
  return `${prefix}-${String(max + 1).padStart(3, "0")}`;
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
    // Grouped district sections (manpower/materials/equipment_rental/
    // transportation) and their meta keys are objects/strings, not numeric
    // rates — flatten them via flattenDistrictRates instead of coercing
    // to 0 (which previously polluted the flat map with `manpower: 0`).
    if (DISTRICT_NON_RATE_KEYS.has(k)) return;
    // Legacy key migration: pre-Demo saves used `hdpe_110mm`; the
    // canonical key is now `hdpe_110mm_rm` (DWSSM 17-2 (IV)).
    const key = k === "hdpe_110mm" ? "hdpe_110mm_rm" : k;
    out[key] = safeNumber(val);
  });
  // Fill gaps from the grouped district sections (flat keys win).
  const grouped = districtRatesFromRates(v);
  if (grouped) {
    const flat = flattenDistrictRates(grouped, out, {});
    Object.assign(out, flat.rates);
  }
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

/** Coerce per-project Tab 3 rate overrides (rowId → resourceKey → NRs.). */
const normalizeRateOverrides = (v: unknown): Record<string, Record<string, number>> => {
  const out: Record<string, Record<string, number>> = {};
  Object.entries(asObj(v)).forEach(([rowId, inner]) => {
    const map: Record<string, number> = {};
    Object.entries(asObj(inner)).forEach(([k, val]) => {
      map[k === "hdpe_110mm" ? "hdpe_110mm_rm" : k] = safeNumber(val);
    });
    if (Object.keys(map).length) out[rowId] = map;
  });
  return out;
};

/** Coerce engineer-edited AoC/BoQ descriptions (itemKey → text). Empty texts are dropped. */
const normalizeStringMap = (v: unknown): Record<string, string> => {
  const out: Record<string, string> = {};
  Object.entries(asObj(v)).forEach(([k, val]) => {
    const text = asStr(val);
    if (text.trim() !== "") out[k] = text;
  });
  return out;
};

/** Coerce manual-edit markers (itemKey → true). Only truthy flags are kept. */
const normalizeBooleanMap = (v: unknown): Record<string, boolean> => {
  const out: Record<string, boolean> = {};
  Object.entries(asObj(v)).forEach(([k, val]) => {
    if (val === true || val === "true" || val === 1) out[k] = true;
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
  const str = (x: unknown): string | undefined =>
    typeof x === "string" && x.trim() ? x : undefined;
  const num = (x: unknown): number | undefined =>
    typeof x === "number" && Number.isFinite(x) ? x : undefined;
  const remarks =
    o.remarks && typeof o.remarks === "object" && !Array.isArray(o.remarks)
      ? {
          en: str((o.remarks as Record<string, unknown>).en),
          np: str((o.remarks as Record<string, unknown>).np),
        }
      : undefined;
  return {
    id: asStr(o.id),
    sheet: o.sheet === 2 ? 2 : 1,
    desc: asStr(o.desc),
    unit: asStr(o.unit),
    resources: normalizeNumberMap(o.resources),
    nrmId: str(o.nrmId),
    dorCode: str(o.dorCode),
    nameNe: str(o.nameNe),
    ucRate: num(o.ucRate),
    contractorRate: num(o.contractorRate),
    linked_spec_id: str(o.linked_spec_id),
    /* Extended DWRI 2081 / DOR 2075 / DUDBC fields — preserved (never
       stripped) so cloud `master_settings.norms.items` keep their
       source / variant / sub-items / section / remarks identity. */
    authority: str(o.authority),
    normRefCode: str(o.normRefCode),
    category: str(o.category),
    descriptionEn: str(o.descriptionEn),
    descriptionNp: str(o.descriptionNp),
    nameEn: str(o.nameEn),
    nameNp: str(o.nameNp),
    baseQuantity: num(o.baseQuantity),
    outputUnit: str(o.outputUnit),
    toolsAndPlantsPct: num(o.toolsAndPlantsPct),
    source: str(o.source),
    variant: str(o.variant),
    subItems: Array.isArray(o.subItems) ? (o.subItems as unknown[]) : undefined,
    section: str(o.section),
    remarks: remarks && (remarks.en || remarks.np) ? remarks : undefined,
  };
};

const normalizeNorms = (v: unknown): Norm[] => {
  const list = asArr<unknown>(v)
    .map(normalizeNorm)
    .filter((n): n is Norm => n !== null);
  /* De-duplicate by normalized description (trim + collapse whitespace +
     lower-case) so the same norm arriving via both the legacy `norms`
     array and the newer `items`/`sections` shapes appears exactly once —
     never hidden, never duplicated. First copy wins. */
  const seen = new Set<string>();
  const deduped = list.filter((n) => {
    const key = String(n.desc ?? "").trim().replace(/\s+/g, " ").toLowerCase();
    if (!key) return true;
    if (seen.has(key)) return false;
    seen.add(key);
    return true;
  });
  return enrichNormsWithOfficialCodes(deduped);
};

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
          formulaNo: typeof ro.formulaNo === "string" ? ro.formulaNo : undefined,
          formulaL: typeof ro.formulaL === "string" ? ro.formulaL : undefined,
          formulaB: typeof ro.formulaB === "string" ? ro.formulaB : undefined,
          formulaH: typeof ro.formulaH === "string" ? ro.formulaH : undefined,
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
  /* Legacy seed identity strings (older builds) render as the demo
     profile; customized municipality/title/office values pass through. */
  const demoStrings = demoProjectStrings(p.municipality, p.title, p.officeName, p.officeAddress);
  return {
    project: {
      name: asStr(p.name),
      location: asStr(p.location),
      year: asStr(p.year),
      prepared: asStr(p.prepared),
      title: demoStrings.title,
      municipality: demoStrings.municipality,
      officeName: demoStrings.officeName,
      officeAddress: demoStrings.officeAddress,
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
    executionMode: normalizeExecutionMode(o.executionMode),
    workflow: normalizeWorkflow(o.workflow),
    detail: normalizeProjectDetail(o.detail),
    rateOverrides: normalizeRateOverrides(o.rateOverrides),
    customDescriptions: normalizeStringMap(o.customDescriptions),
    manualDescriptions: normalizeBooleanMap(o.manualDescriptions),
    technicalSpecifications: normalizeTechnicalSpecifications(o.technicalSpecifications),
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
  const districtRates = districtRatesFromRates(o.rates) ?? (o.districtRates ? (o.districtRates as DistrictRatesPayload) : undefined);
  const flatRates = normalizeRatesMap(o.rates);
  const baseVatOverrides = normalizeBoolMap(o.vatOverrides);
  const flattened = flattenDistrictRates(districtRates, flatRates, baseVatOverrides);
  /* Norms may arrive as the legacy `norms` array and/or as a newer
     NormsDatabase (`items` + `sections[].items`) — union both so cloud
     DWRI 2081 / DOR 2075 / DUDBC items are never dropped. */
  const dbItems: unknown[] = [
    ...(Array.isArray(o.items) ? (o.items as unknown[]) : []),
    ...(Array.isArray(o.sections)
      ? (o.sections as Array<Record<string, unknown>>).flatMap((s) =>
          Array.isArray(s?.items) ? (s.items as unknown[]) : [],
        )
      : []),
  ];
  return {
    rates: flattened.rates,
    customRates: normalizeRateItems(o.customRates),
    removedRateKeys: asArr<unknown>(o.removedRateKeys).map((x) => asStr(x)),
    vatOverrides: flattened.vatOverrides,
    districtRates,
    vatMode: o.vatMode === "full" ? "full" : "selective",
    norms: normalizeNorms([...asArr<unknown>(o.norms), ...dbItems]),
    custom: normalizeNorms(o.custom),
    /* Proposed norms (master_settings.norms.pending_norms) — kept SEPARATE
       from the live library; only an engineer_admin approval merges one in. */
    pendingNorms: normalizePendingNorms(o.pendingNorms ?? o.pending_norms),
    /* Master Specifications library (master_settings.specifications) —
       defensively normalized; missing/invalid payloads default to []. */
    specifications: normalizeMasterSpecifications(o.specifications),
    fees: {
      tp: fees.tp !== false,
      overhead: fees.overhead !== false,
      vat: fees.vat !== false,
    },
    precision: ([2, 3, 4] as Precision[]).includes(o.precision as Precision)
      ? (o.precision as Precision)
      : 2,
    /* Single source of truth for wards: municipality.totalWards wins when
       the block exists; the legacy top-level totalWards is only a fallback
       for rows saved before the block existed. */
    totalWards: normalizeTotalWards(
      o.municipality && typeof o.municipality === "object"
        ? (o.municipality as Record<string, unknown>).totalWards ?? o.totalWards
        : o.totalWards,
    ),
    letterhead: (() => {
      const lh = normalizeLetterhead(o.letterhead);
      const muni = normalizeMunicipality({
        ...(o.municipality && typeof o.municipality === "object" ? (o.municipality as Record<string, unknown>) : {}),
        totalWards: normalizeTotalWards(
          o.municipality && typeof o.municipality === "object"
            ? (o.municipality as Record<string, unknown>).totalWards ?? o.totalWards
            : o.totalWards,
        ),
      });
      /* Safety net: a stored letterhead with blank identity lines (e.g. a
         row saved before the Palika Profile existed) is refilled from the
         profile so printouts never lose the office header. Lines the user
         deliberately cleared in Settings stay cleared — only lines 1–3 are
         refilled, and only when ALL THREE are blank (a partially edited
         letterhead is left untouched). Logos/enabled are never touched. */
      const linesBlank =
        !lh.line1.trim() && !lh.line2.trim() && !lh.line3.trim();
      if (!linesBlank) return lh;
      return { ...lh, ...letterheadLinesFromMunicipality(muni) };
    })(),
    municipality: normalizeMunicipality({
      ...(o.municipality && typeof o.municipality === "object" ? (o.municipality as Record<string, unknown>) : {}),
      totalWards: normalizeTotalWards(
        o.municipality && typeof o.municipality === "object"
          ? (o.municipality as Record<string, unknown>).totalWards ?? o.totalWards
          : o.totalWards,
      ),
    }),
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
          executionMode: normalizeExecutionMode(po.executionMode),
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
  const createdByRaw = o.createdBy ?? o.created_by;
  return {
    id: asStr(o.id),
    projectCode: asStr(o.projectCode ?? o.project_code),
    projectName: asStr(o.projectName ?? o.project_name) || workspaceState.project.name,
    wardLocation: asStr(o.wardLocation ?? o.ward_location) || workspaceState.project.location,
    fiscalYear: asStr(o.fiscalYear ?? o.fiscal_year) || workspaceState.project.year,
    allocatedBudget,
    status,
    workflowStatus: workflowStatusOf(workspaceState),
    createdBy: typeof createdByRaw === "string" && createdByRaw ? createdByRaw : null,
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
    districtRates: (safe as unknown as GlobalData).districtRates,
    vatMode: safe.vatMode === "full" ? "full" : "selective",
    norms: normalizeNorms(safe.norms),
    custom: normalizeNorms(safe.custom),
    pendingNorms: normalizePendingNorms((safe as unknown as GlobalData).pendingNorms),
    specifications: normalizeMasterSpecifications((safe as unknown as GlobalData).specifications),
    fees: {
      tp: safe.fees?.tp !== false,
      overhead: safe.fees?.overhead !== false,
      vat: safe.fees?.vat !== false,
    },
    precision: ([2, 3, 4] as Precision[]).includes(safe.precision) ? safe.precision : 2,
    totalWards: normalizeTotalWards(safe.totalWards),
    letterhead: (() => {
      const lh = normalizeLetterhead(safe.letterhead);
      const muni = normalizeMunicipality({
        ...(safe.municipality && typeof safe.municipality === "object" ? (safe.municipality as unknown as Record<string, unknown>) : {}),
        totalWards: normalizeTotalWards(
          safe.municipality && typeof safe.municipality === "object" && (safe.municipality as Record<string, unknown>).totalWards !== undefined
            ? (safe.municipality as Record<string, unknown>).totalWards
            : safe.totalWards,
        ),
      });
      const linesBlank =
        !lh.line1.trim() && !lh.line2.trim() && !lh.line3.trim();
      if (!linesBlank) return lh;
      return { ...lh, ...letterheadLinesFromMunicipality(muni) };
    })(),
    municipality: normalizeMunicipality({
      ...(safe.municipality && typeof safe.municipality === "object" ? (safe.municipality as unknown as Record<string, unknown>) : {}),
      totalWards: normalizeTotalWards(
        safe.municipality && typeof safe.municipality === "object" && (safe.municipality as Record<string, unknown>).totalWards !== undefined
          ? (safe.municipality as Record<string, unknown>).totalWards
          : safe.totalWards,
      ),
    }),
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
          executionMode: normalizeExecutionMode(po.executionMode),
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
    rateOverrides: safe.rateOverrides,
    customDescriptions: safe.customDescriptions,
    manualDescriptions: safe.manualDescriptions,
    technicalSpecifications: safe.technicalSpecifications,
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
    pendingNorms: normalizePendingNorms(globalData.pendingNorms),
    specifications: normalizeMasterSpecifications(globalData.specifications),
    fees: globalData.fees,
    precision: globalData.precision,
    totalWards: normalizeTotalWards(globalData.totalWards),
    letterhead: (() => {
      const lh = normalizeLetterhead(globalData.letterhead);
      const muni = normalizeMunicipality({
        ...(globalData.municipality && typeof globalData.municipality === "object" ? (globalData.municipality as unknown as Record<string, unknown>) : {}),
        totalWards: normalizeTotalWards(
          globalData.municipality && typeof globalData.municipality === "object" && (globalData.municipality as Record<string, unknown>).totalWards !== undefined
            ? (globalData.municipality as Record<string, unknown>).totalWards
            : globalData.totalWards,
        ),
      });
      const linesBlank =
        !lh.line1.trim() && !lh.line2.trim() && !lh.line3.trim();
      if (!linesBlank) return lh;
      return { ...lh, ...letterheadLinesFromMunicipality(muni) };
    })(),
    municipality: normalizeMunicipality({
      ...(globalData.municipality && typeof globalData.municipality === "object" ? (globalData.municipality as unknown as Record<string, unknown>) : {}),
      totalWards: normalizeTotalWards(
        globalData.municipality && typeof globalData.municipality === "object" && (globalData.municipality as Record<string, unknown>).totalWards !== undefined
          ? (globalData.municipality as Record<string, unknown>).totalWards
          : globalData.totalWards,
      ),
    }),
    dorEquipmentInputs: normalizeDistrictEquipmentInputs(globalData.dorEquipmentInputs),
    districtRates: globalData.districtRates,
    rateOverrides: workspace.rateOverrides ?? {},
    customDescriptions: workspace.customDescriptions ?? {},
    manualDescriptions: workspace.manualDescriptions ?? {},
    technicalSpecifications: workspace.technicalSpecifications ?? {},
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
    rateOverrides: {},
    customDescriptions: {},
    manualDescriptions: {},
    technicalSpecifications: {},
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
  /** True when a budget is set (allocated > 0) and the estimate/contract exceeds it. */
  overBudget: boolean;
  /** Allocated − contract (negative when over budget; equals −contract when no budget is set). */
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
  // Rates resolve through the name→rate-key mapping (nested district
  // schedule) so mapped resources never silently calculate as 0.
  function unitCost(norm: Norm): number {
    return Object.entries(norm.resources || {}).reduce((sum, [k, v]) => {
      const c = safeNumber(v) * (resolveResourceRate(k, rates, safeGlobal.districtRates as unknown) ?? 0);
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

  const executionMode = normalizeExecutionMode(safeWorkspace.executionMode);
  // VAT mode derives from the project's execution mode - the shared global vatMode must never leak across projects.
  const effectiveVatMode = executionModeConfig(executionMode).vatMode;
  const publicContributionPct = clampPublicContributionPct(safeWorkspace.aoc?.publicContributionPct ?? 10);

  const subTotal = flat.reduce((s, r) => s + safeNumber(r.quantity) * unitCost(r.norm!), 0);
  const labour = Object.entries(totals)
    .filter(([k]) => isLabour(k))
    .reduce((s, [k, v]) => s + safeNumber(v) * (resolveResourceRate(k, rates, safeGlobal.districtRates as unknown) ?? 0), 0);
  const tp = safeGlobal.fees?.tp ? labour * (STATUTORY.TP_PCT / 100) : 0;
  // User Committee: contractor overhead is 0% (mirrors the workspace engine).
  const overhead = (subTotal + tp) * (executionModeConfig(executionMode).overheadPct / 100);
  const localCost = Object.entries(totals)
    .filter(([k]) => !isVatable(k))
    .reduce((s, [k, v]) => s + safeNumber(v) * (resolveResourceRate(k, rates, safeGlobal.districtRates as unknown) ?? 0), 0);
  const vatableCost = subTotal - localCost;
  const vatBase =
    effectiveVatMode === "full"
      ? subTotal + tp + overhead
      : vatableCost + tp + overhead * (subTotal > 0 ? vatableCost / subTotal : 0);
  const vat = safeGlobal.fees?.vat ? vatBase * (STATUTORY.VAT_PCT / 100) : 0;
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

  /* Same auto-fill as Index.tsx deptItems: append the canonical
     `[Norms <ref> · Spec: <dorCode>]` bracket (dorCode/nrmId from
     OFFICIAL_CODE_BY_REF when missing). Idempotent; qty × rate untouched. */
  const deptItems: IpcBoqItem[] = flat.map((r) => ({
      rowId: r.id,
      desc: withNormSpecBracket(r.norm!.desc, {
        desc: r.norm!.desc,
        normRefCode: r.norm!.normRefCode,
        dorCode: r.norm!.dorCode,
        nrmId: r.norm!.nrmId,
      }),
      unit: r.norm!.unit,
      qty: safeNumber(r.quantity),
      rate: unitCost(r.norm!),
      amount: safeNumber(r.quantity) * unitCost(r.norm!),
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
  /* Single estimated-cost precedence (matches the Ribbon): the AoC
     grand total is authoritative; the contract grand is only a
     fallback when no estimate exists. */
  const reference = estimateGrand > 0 ? estimateGrand : contractGrand;
  return {
    estimateGrand,
    contractGrand,
    billedGross: exec.totalBilledGross,
    netPaid: exec.netPaid,
    financialProgressPct: exec.financialProgressPct,
    physicalProgressPct: exec.physicalProgressPct,
    // No budget set (allocated = 0) is "unset", not "over budget" — mirrors
    // the ribbon pill and the dashboard within/over counters.
    overBudget: budget > 0 && budget - reference < 0,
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
