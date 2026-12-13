/**
 * Centralized constants for the PMS — single source of truth for all
 * statutory percentages, execution-mode configuration, super-admin email,
 * and spec IDs. Replace every magic number / hardcoded string in
 * estimate.ts, RunningBill.tsx, FullEstimateBundle.tsx, auth.ts,
 * specLookup.ts, cloudSync.ts with imports from here.
 */

export const STATUTORY = {
  /** VAT percentage (13%) */
  VAT_PCT: 13,
  /** Retention percentage for Contract mode (5%) */
  RETENTION_PCT: 5,
  /** TDS percentage for Contract mode (1.5%) */
  TDS_PCT: 1.5,
  /** Contractor overhead percentage (15%) */
  OVERHEAD_PCT: 15,
  /** Tools & Plants percentage on labour (3%) */
  TP_PCT: 3,
  /** Default physical contingency percentage (4%) */
  CONTINGENCY_DEFAULT_PCT: 4,
  /** Public contribution minimum (0%) */
  PUBLIC_CONTRIBUTION_MIN: 0,
  /** Public contribution maximum per statute (30%) */
  PUBLIC_CONTRIBUTION_MAX: 30,
  /** Default public contribution percentage (10%) — UC mode only. */
  PUBLIC_CONTRIBUTION_DEFAULT_PCT: 10,
  /** Defect Liability Period in days (365) */
  DLP_DAYS: 365,
  /** Defect Liability Period in months (12) */
  DLP_MONTHS: 12,
} as const;

/** Execution-mode-aware configuration — ALL mode-specific behaviour lives here. */
export const EXECUTION_MODE_CONFIG = {
  user_committee: {
    label: { en: "User Committee", ne: "उपभोक्ता समिति" },
    fullLabel: { en: "User Committee", ne: "उपभोक्ता समिति" },
    overheadPct: 0,
    vatMode: "selective" as const,
    retentionPct: 0,
    tdsPct: 0,
    language: "ne" as const,
    /** Printed currency prefix (रु. in UC mode). */
    currency: "रु.",
    /** True when this mode is the User Committee mode. */
    isUserCommittee: true as const,
    /** Public contribution (जनसहभागिता) is deducted only in UC mode. */
    showPublicContribution: true,
    showContractorFields: false,
    signatureLabels: {
      prepared: "तयार गर्ने :",
      checked: "जाँच गर्ने :",
      approved: "स्वीकृत गर्ने :",
    },
  },
  contract: {
    label: { en: "Contract / Tender", ne: "ठेक्का" },
    fullLabel: { en: "Contract / Tender", ne: "ठेक्का" },
    overheadPct: STATUTORY.OVERHEAD_PCT,
    vatMode: "full" as const,
    retentionPct: STATUTORY.RETENTION_PCT,
    tdsPct: STATUTORY.TDS_PCT,
    language: "en" as const,
    /** Printed currency prefix (NRs. in Contract mode). */
    currency: "NRs.",
    /** True when this mode is the User Committee mode. */
    isUserCommittee: false as const,
    /** Public contribution (जनसहभागिता) is deducted only in UC mode. */
    showPublicContribution: false,
    showContractorFields: true,
    signatureLabels: {
      prepared: "PREPARED BY :",
      checked: "CHECKED BY :",
      approved: "APPROVED BY :",
    },
  },
} as const;

/** Resolve the config for a mode (defaults to contract when unknown/null). */
export const executionModeConfig = (mode: ExecutionMode | undefined | null): ExecutionModeConfig =>
  EXECUTION_MODE_CONFIG[mode === "user_committee" ? "user_committee" : "contract"];

/** True when the mode is User Committee — single source for the UC check. */
export const isUserCommitteeMode = (mode: ExecutionMode | undefined | null): boolean =>
  executionModeConfig(mode).isUserCommittee;

/** Normalize any persisted/unknown value to a valid ExecutionMode (defaults to contract). */
export const normalizeExecutionMode = (mode: unknown): ExecutionMode =>
  mode === "user_committee" ? "user_committee" : "contract";

export type ExecutionMode = keyof typeof EXECUTION_MODE_CONFIG;
export type ExecutionModeConfig = typeof EXECUTION_MODE_CONFIG[ExecutionMode];

/** Super Admin email — single source of truth (used in schema, auth.ts, cloudSync.ts). */
export const SUPER_ADMIN_EMAIL = "sudiphayu@gmail.com";

/** Spec IDs used in specLookup.ts keyword rules — typed enum prevents typos. */
export const SPEC_ID = {
  DOR_3111: "DOR-3111",
  DOR_2600: "DOR-2600",
  DOR_2014: "DOR-2014",
  DOR_1300: "DOR-1300",
  DUDBC_11: "DUDBC-11",
  DWRI_2000_GATES: "DWRI-2000-GATES",
  DUDBC_9: "DUDBC-9",
  DUDBC_8: "DUDBC-8",
  DUDBC_7: "DUDBC-7",
  DUDBC_10: "DUDBC-10",
  DUDBC_13: "DUDBC-13",
  DUDBC_14: "DUDBC-14",
  DUDBC_3: "DUDBC-3",
  DUDBC_26: "DUDBC-26",
  DOR_2400: "DOR-2400",
  DOR_2900: "DOR-2900",
  DWRI_1700: "DWRI-1700",
  DWRI_2800: "DWRI-2800",
  DUDBC_12: "DUDBC-12",
  DUDBC_6: "DUDBC-6",
  DUDBC_5: "DUDBC-5",
  DUDBC_4: "DUDBC-4",
  DUDBC_2: "DUDBC-2",
  DUDBC_1: "DUDBC-1",
  DOR_700: "DOR-700",
  DOR_900: "DOR-900",
  /* --- Seeded library ids referenced by specLookup.ts keyword rules --- */
  DOR_1800: "DOR-1800",
  DUDBC_BRICK: "DUDBC-BRICK",
  DOR_3113_PLUM: "DOR-3113-PLUM",
  DWRI_1900_LINING: "DWRI-1900-LINING",
  DOR_2000: "DOR-2000",
  DOR_700_PIPE: "DOR-700-PIPE",
  DWRI_2100: "DWRI-2100",
  DOR_1200_GSB: "DOR-1200-GSB",
  DOR_1200_WBM: "DOR-1200-WBM",
  DOR_1000: "DOR-1000",
  DOR_200: "DOR-200",
  DOR_2800_BIO: "DOR-2800-BIO",
  DOR_2900_TRAFFIC: "DOR-2900-TRAFFIC",
  DUDBC_PAINT: "DUDBC-PAINT",
  DUDBC_PLASTER: "DUDBC-PLASTER",
  DUDBC_ROOF_WOOD: "DUDBC-ROOF-WOOD",
} as const;

export type SpecId = typeof SPEC_ID[keyof typeof SPEC_ID];

/** Master settings JSONB keys that merge_master_settings RPC accepts. */
export const MASTER_SETTINGS_KEYS = [
  "rates",
  "norms",
  "vat_overrides",
  "letterhead",
  "municipality",
  "specifications",
  "pending_norms",
  "portfolio_cms",
] as const;

export type MasterSettingsKey = typeof MASTER_SETTINGS_KEYS[number];

/** Default ward configuration. */
export const WARD_DEFAULTS = {
  MIN: 1,
  MAX: 35,
  DEFAULT: 7,
} as const;

/** AOC head titles (kept here for single-source printing). */
export const AOC_HEAD_TITLES = {
  1: { en: "Earthwork & Site Clearance", ne: "माटो खन्ने तथा साइट सफाइ" },
  2: { en: "Stone / Brick Masonry & Soling", ne: "ढुङ्गा / इँटा गाह्रो तथा सोलिङ" },
  3: { en: "Plain & Reinforced Concrete (PCC / RCC / Rebar / Formwork)", ne: "सादा तथा आर.सी.सी. कंक्रिट (PCC / RCC / रिबार / फर्मवर्क)" },
  4: { en: "Finishing, Wood, Metal, Electrical & Sanitary", ne: "फिनिसिङ, काठ, मेटल, विद्युत तथा सरसफाइ" },
  5: { en: "Road Sub-base, Base, Gabion & Culverts", ne: "सडक सब-बेस, बेस, ग्याबियन तथा कल्भर्ट" },
} as const;