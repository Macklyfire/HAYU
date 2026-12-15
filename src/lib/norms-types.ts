/**
 * Canonical norms types + lookup builder for the DWRI 2081 / DOR 2075 /
 * DUDBC norms system.
 *
 * This module is the single source of truth for the `NormItem` shape used
 * by NormsManager and RateAnalysisNormSelector. It is structurally
 * compatible with the existing workbook `Norm` type in
 * `src/pms/pages/Index.tsx` / `src/lib/projects.ts` (id, sheet, desc, unit,
 * resources, nrmId, dorCode, nameNe, ucRate, contractorRate) — the extra
 * fields below are all optional, so existing saved norms, cloud rows and
 * backups keep working unchanged.
 *
 * NOTE: types are exported inline next to their declarations. There is
 * deliberately NO trailing `export type { ... }` re-export block — a
 * duplicate block re-exporting the same names causes TypeScript
 * "Multiple exports with the same name" / re-export conflicts.
 */

export type NormAuthority = "DOR" | "DUDBC" | "DWRI" | "CUSTOM";

/** Issuing source of a norm (DWRI 2081 / DOR 2075 / DUDBC / custom). */
export type NormSource = "DWRI 2081" | "DOR 2075" | "DUDBC" | "CUSTOM";

/** Work variant — manual norms are preferred for user_committee, mechanical for contract. */
export type NormVariant = "manual" | "mechanical" | "mixed";

/** Labour class used by the rate-analysis resource panels. */
export type LabourClass = "skilled" | "semiskilled" | "unskilled" | "operator" | "helper";

/** One labour input line of a norm (coefficient per output unit). */
export interface LabourInput {
  resourceCode: string;
  labourClass: LabourClass;
  nameEn: string;
  nameNp: string;
  unit: string;
  coefficient: number;
}

/** One material input line of a norm (coefficient per output unit). */
export interface MaterialInput {
  resourceCode: string;
  nameEn: string;
  nameNp: string;
  unit: string;
  coefficient: number;
  /** True when 13% VAT applies to this material in user_committee (selective VAT) mode. */
  isVatable: boolean;
}

/** One machinery/equipment input line of a norm (coefficient per output unit). */
export interface MachineryInput {
  resourceCode: string;
  nameEn: string;
  nameNp: string;
  unit: string;
  coefficient: number;
  /** DoR Plant & Machinery serial number (1–48) when this line comes from the DoR calculator. */
  dorEquipmentSn?: number;
}

/** Bilingual remarks attached to a norm. */
export interface NormRemarks {
  en?: string;
  np?: string;
}

/** A selectable sub-item / variant of a norm (e.g. manual vs mechanical execution). */
export interface NormSubItem {
  id: string;
  nameEn: string;
  nameNp: string;
  variant?: NormVariant;
  unit?: string;
  /** Resource coefficients for this sub-item (resourceCode → qty per unit). */
  resources?: Record<string, number>;
  labour?: LabourInput[];
  materials?: MaterialInput[];
  machinery?: MachineryInput[];
  remarks?: NormRemarks;
}

/** A section of the norms library (DWRI 2081 / DOR 2075 / DUDBC chapter). */
export interface NormSection {
  id: string;
  source: NormSource;
  code: string;
  titleEn: string;
  titleNp: string;
  items: NormItem[];
}

/** The full norms library as stored in `master_settings.norms` (safe fallback when empty). */
export interface NormsDatabase {
  sections: NormSection[];
  items: NormItem[];
  updatedAt?: string;
}

/** A norm picked in Tab 3 (Rate Analysis), with its chosen sub-item/variant. */
export interface SelectedNormForRateAnalysis {
  normId: string;
  subItemId?: string;
  variant?: NormVariant;
  /** Effective resource coefficients (sub-item resources when chosen, else the norm's). */
  resources: Record<string, number>;
}

/** One computed resource line of a selected norm (coefficient × master rate). */
export interface ComputedResource {
  resourceCode: string;
  nameEn: string;
  nameNp: string;
  category: "material" | "labour" | "equipment";
  unit: string;
  coefficient: number;
  rate: number;
  amount: number;
  isVatable: boolean;
}

/** Search parameters for the norms library. */
export interface NormSearchParams {
  query?: string;
  source?: NormSource | "ALL";
  section?: string;
  variant?: NormVariant;
  sheet?: 1 | 2;
}

/** One DUDBC approved-rate line (Rate Summary Schedule). */
export interface DUDBCRateItem {
  code: string;
  nameEn: string;
  nameNp?: string;
  unit: string;
  ucRate?: number;
  contractorRate?: number;
  nrmId?: string;
}

/** A DUDBC section of approved rates. */
export interface DUDBCSection {
  id: string;
  code: string;
  titleEn: string;
  titleNp: string;
  items: DUDBCRateItem[];
}

export type NormCategory =
  | "Earthwork"
  | "Concrete"
  | "Masonry"
  | "Reinforcement"
  | "Pavement & Road"
  | "Gabion & River Training"
  | "Canal & Irrigation"
  | "Plaster & Finishing"
  | "Pipe & Plumbing"
  | "Other";

export interface NormResourceItem {
  resourceCode: string;
  nameEn: string;
  nameNp: string;
  category: "manpower" | "material" | "equipment";
  unit: string;
  coefficient: number;
  isVatable: boolean;
  dorEquipmentSn?: number;
}

/**
 * One rate-analysis norm (DWRI 2081 / DOR 2075 / DUDBC / custom).
 * `desc` keeps the stored workbook format "Norms <ref> — <work name>" so
 * existing BOQ rows, measurements and cloud sync are untouched.
 */
export interface NormItem {
  id: string;
  sheet: 1 | 2;
  desc: string;
  unit: string;
  resources: Record<string, number>;
  /** Official NRM ID, e.g. "NRM514". */
  nrmId?: string;
  /** DOR / DUDBC / DWRI reference code, e.g. "DOR 26.3 (C)", "DWSSM 17-2". */
  dorCode?: string;
  /** Nepali work-name alias (search + pure-Nepali display). */
  nameNe?: string;
  /** Approved User Committee unit rate (NRs.), when registered. */
  ucRate?: number;
  /** Approved Contractor unit rate (NRs.), when registered. */
  contractorRate?: number;
  /** Issuing authority inferred from the reference code. */
  authority?: NormAuthority;
  /** Bare reference code without the "Norms " prefix, e.g. "20.2(C)". */
  normRefCode?: string;
  category?: NormCategory | string;
  descriptionEn?: string;
  descriptionNp?: string;
  nameEn?: string;
  nameNp?: string;
  baseQuantity?: number;
  outputUnit?: string;
  toolsAndPlantsPct?: number;
  /** Issuing source label, e.g. "DWRI 2081", "DOR 2075", "DUDBC". */
  source?: NormSource;
  /** Work variant — manual norms are preferred for user_committee, mechanical for contract. */
  variant?: NormVariant;
  /** Master Specification linked to this norm (master_settings.specifications.spec_id) — carried from a pending-norm proposal on approval. Optional for legacy norms. */
  linked_spec_id?: string;
  /** Optional sub-items / variants of this norm (chosen in the Rate Analysis selector). */
  subItems?: NormSubItem[];
  /** Section code this norm belongs to (e.g. "20", "26.3", "DWSSM 17"). */
  section?: string;
  /** Free-text remarks (English / Nepali). */
  remarks?: NormRemarks;
}

/** Unified (Claude-code) norm shape — accepted by generateNormsLookup too. */
export interface UnifiedNormItem {
  id: string;
  authority: NormAuthority;
  normRefCode: string;
  category: NormCategory;
  descriptionEn: string;
  descriptionNp: string;
  baseQuantity: number;
  outputUnit: string;
  toolsAndPlantsPct?: number;
  resources: NormResourceItem[];
}

export interface NormsLookup {
  /** Section / sheet / authority buckets: "sheet:1", "sheet:2", "DOR", "20", … */
  bySection: Map<string, NormItem[]>;
  /** Normalized reference code → norm (dorCode, nrmId, normRefCode, parsed ref). */
  byRefSS: Map<string, NormItem>;
  /** Lower-cased search token → norms mentioning it (name, codes, keywords). */
  byKeyword: Map<string, NormItem[]>;
}

/** Normalize a reference code for map keys: lower-case, alphanumerics only. */
export const normalizeNormRefKey = (value: string): string =>
  String(value ?? "")
    .toLowerCase()
    .replace(/[^a-z0-9]/g, "");

/** Split a stored description "Norms 20.2(C) — RCC M20" into ref + work name. */
export const splitNormRef = (desc: string): { ref: string; name: string } => {
  const s = String(desc ?? "");
  const idx = s.indexOf(" — ");
  if (idx > 0) {
    const head = s.slice(0, idx).trim();
    const ref = head.replace(/^norms\s+/i, "").trim();
    return { ref, name: s.slice(idx + 3).trim() };
  }
  return { ref: "", name: s.trim() };
};

/** Infer the issuing source label from a norm's codes / description. */
export const normSourceOf = (item: NormItem): NormSource => {
  if (item.source) return item.source;
  const authority = normAuthorityOf(item);
  if (authority === "DWRI") return "DWRI 2081";
  if (authority === "DUDBC") return "DUDBC";
  if (authority === "CUSTOM") return "CUSTOM";
  return "DOR 2075";
};

/** Infer the work variant (manual / mechanical) from a norm's description. */
export const normVariantOf = (item: NormItem): NormVariant => {
  if (item.variant) return item.variant;
  const hay = `${item.desc ?? ""} ${item.nameEn ?? ""}`.toLowerCase();
  if (/machine|mechanical|excavator|grader|roller|mixer|breaker|dozer|loader|tipper|tractor|crane|paver|compactor/.test(hay)) return "mechanical";
  if (/manual|hand|हातले/.test(hay)) return "manual";
  return "mixed";
};

/** Section code of a norm (explicit `section`, else the leading number of its ref). */
export const normSectionOf = (item: NormItem): string => {
  if (item.section) return item.section;
  const { ref } = splitNormRef(item.desc);
  return ref.match(/(\d+)/)?.[1] ?? "";
};

/** All norms of a database (sections flattened + top-level items, de-duplicated by id). */
export const getAllNormItems = (db: NormsDatabase | null | undefined): NormItem[] => {
  if (!db || typeof db !== "object") return [];
  const out: NormItem[] = [];
  const seen = new Set<string>();
  const push = (item: NormItem | null | undefined) => {
    if (!item || typeof item !== "object" || !item.id || seen.has(item.id)) return;
    seen.add(item.id);
    out.push(item);
  };
  (Array.isArray(db.items) ? db.items : []).forEach(push);
  (Array.isArray(db.sections) ? db.sections : []).forEach((section) => {
    (Array.isArray(section?.items) ? section.items : []).forEach(push);
  });
  return out;
};

/** Active (non-empty) norms of a database — safe fallback to [] when empty/missing. */
export const getActiveNormItems = (db: NormsDatabase | null | undefined): NormItem[] =>
  getAllNormItems(db).filter((item) => !!item.desc && Object.keys(item.resources ?? {}).length > 0);

/** Norms belonging to one section code (e.g. "20", "26.3") of a database. */
export const getNormItemsBySection = (
  db: NormsDatabase | null | undefined,
  section: string,
): NormItem[] => {
  const target = String(section ?? "").trim().toLowerCase();
  if (!target) return [];
  return getAllNormItems(db).filter(
    (item) =>
      normSectionOf(item).toLowerCase() === target ||
      String(item.section ?? "").toLowerCase() === target,
  );
};

/** Search a norms database by free text + optional source/section/variant/sheet filters. */
export const searchNormItems = (
  db: NormsDatabase | null | undefined,
  params: NormSearchParams = {},
): NormItem[] => {
  const all = getAllNormItems(db);
  const bySource = params.source && params.source !== "ALL"
    ? all.filter((item) => normSourceOf(item) === params.source)
    : all;
  const bySection = params.section
    ? bySource.filter((item) => normSectionOf(item) === params.section)
    : bySource;
  const byVariant = params.variant
    ? bySection.filter((item) => normVariantOf(item) === params.variant)
    : bySection;
  const bySheet = params.sheet ? byVariant.filter((item) => item.sheet === params.sheet) : byVariant;
  const q = String(params.query ?? "").trim();
  if (!q) return bySheet;
  const hits = searchNormsLookup(generateNormsLookup(bySheet), q);
  if (hits.length) return hits;
  const lower = q.toLowerCase();
  return bySheet.filter((item) =>
    `${item.desc} ${item.nrmId ?? ""} ${item.dorCode ?? ""} ${item.nameNe ?? ""} ${item.nameNp ?? ""} ${item.descriptionEn ?? ""} ${item.descriptionNp ?? ""}`
      .toLowerCase()
      .includes(lower),
  );
};

/** Infer the issuing authority from a norm's codes / description. */
export const normAuthorityOf = (item: NormItem): NormAuthority => {
  if (item.authority) return item.authority;
  const hay = `${item.dorCode ?? ""} ${item.desc ?? ""}`.toUpperCase();
  if (/DWRI|DWSSM|DWSS/.test(hay)) return "DWRI";
  if (/DUDBC/.test(hay)) return "DUDBC";
  if (/DOR/.test(hay)) return "DOR";
  if (/^CUSTOM-/i.test(String(item.id ?? "")) || !splitNormRef(item.desc).ref) return "CUSTOM";
  return "DOR";
};

/** Section keys a norm belongs to (sheet, authority, numeric section, category). */
const sectionKeysOf = (item: NormItem): string[] => {
  const keys = new Set<string>();
  keys.add(`sheet:${item.sheet === 2 ? 2 : 1}`);
  keys.add(normAuthorityOf(item));
  const { ref } = splitNormRef(item.desc);
  const section = ref.match(/(\d+)/)?.[1];
  if (section) keys.add(section);
  if (item.category) keys.add(String(item.category));
  return [...keys];
};

/** Reference-code keys a norm can be looked up by. */
const refKeysOf = (item: NormItem): string[] => {
  const { ref } = splitNormRef(item.desc);
  const candidates = [item.normRefCode, item.dorCode, item.nrmId, ref, ref ? `Norms ${ref}` : ""];
  const keys = new Set<string>();
  candidates.forEach((c) => {
    const k = normalizeNormRefKey(c ?? "");
    if (k) keys.add(k);
  });
  return [...keys];
};

/** Search tokens for a norm (codes + English/Nepali names + description). */
const keywordTokensOf = (item: NormItem): string[] => {
  const { name } = splitNormRef(item.desc);
  const haystack = [
    item.desc,
    name,
    item.nameNe,
    item.nameNp,
    item.nameEn,
    item.descriptionEn,
    item.descriptionNp,
    item.dorCode,
    item.nrmId,
    item.normRefCode,
    item.category,
    item.unit,
  ]
    .filter(Boolean)
    .join(" ");
  const tokens = haystack
    .toLowerCase()
    .split(/[^\p{L}\p{N}]+/gu)
    .map((t) => t.trim())
    .filter((t) => t.length >= 2);
  return [...new Set(tokens)];
};

/**
 * Build the bySection / byRefSS / byKeyword lookup maps for a norms list.
 * Pure and defensive: null/partial items are skipped, duplicate reference
 * codes keep the first norm (existing BOQ rows reference norms by id, so
 * nothing is ever overwritten).
 */
export function generateNormsLookup(
  input: NormItem[] | NormsDatabase | null | undefined,
): NormsLookup {
  const bySection = new Map<string, NormItem[]>();
  const byRefSS = new Map<string, NormItem>();
  const byKeyword = new Map<string, NormItem[]>();
  const list: NormItem[] = Array.isArray(input)
    ? input
    : input && typeof input === "object"
      ? getAllNormItems(input as NormsDatabase)
      : [];

  const pushTo = (map: Map<string, NormItem[]>, key: string, item: NormItem) => {
    const bucket = map.get(key);
    if (bucket) {
      if (!bucket.includes(item)) bucket.push(item);
    } else {
      map.set(key, [item]);
    }
  };

  list.forEach((raw) => {
    if (!raw || typeof raw !== "object") return;
    const item: NormItem = {
      ...raw,
      sheet: raw.sheet === 2 ? 2 : 1,
      resources: raw.resources && typeof raw.resources === "object" ? raw.resources : {},
    };
    sectionKeysOf(item).forEach((key) => pushTo(bySection, key, item));
    refKeysOf(item).forEach((key) => {
      if (!byRefSS.has(key)) byRefSS.set(key, item);
    });
    keywordTokensOf(item).forEach((token) => pushTo(byKeyword, token, item));
  });

  return { bySection, byRefSS, byKeyword };
}

/**
 * Build the lookup maps for a whole `NormsDatabase` (sections + items).
 * Accepts the database shape stored in `master_settings.norms`; a plain
 * `NormItem[]` is also accepted for convenience. Never throws on
 * null/partial input — an empty database yields empty maps.
 */
export function generateNormsLookupFromDatabase(
  db: NormsDatabase | NormItem[] | null | undefined,
): NormsLookup {
  const items = Array.isArray(db) ? db : getAllNormItems(db);
  return generateNormsLookup(items);
}

/** Wrap a flat norms list into a `NormsDatabase` (grouped by source + section). */
export const toNormsDatabase = (items: NormItem[]): NormsDatabase => {
  const list = Array.isArray(items) ? items.filter((n) => !!n && typeof n === "object") : [];
  const sections = new Map<string, NormSection>();
  list.forEach((item) => {
    const source = normSourceOf(item);
    const code = normSectionOf(item) || "General";
    const key = `${source}:${code}`;
    const existing = sections.get(key);
    if (existing) existing.items.push(item);
    else
      sections.set(key, {
        id: key,
        source,
        code,
        titleEn: `${source} — Section ${code}`,
        titleNp: `${source} — खण्ड ${code}`,
        items: [item],
      });
  });
  return { sections: [...sections.values()], items: list };
};

/**
 * Search a lookup by free text: exact reference-code hit first
 * (byRefSS), then keyword-token matches (byKeyword). Returns [] for an
 * empty query. Results are de-duplicated by norm id, order preserved.
 */
export function searchNormsLookup(lookup: NormsLookup, query: string): NormItem[] {
  const q = String(query ?? "").trim().toLowerCase();
  if (!q) return [];
  const out: NormItem[] = [];
  const seen = new Set<string>();
  const add = (item: NormItem | undefined) => {
    if (!item || seen.has(item.id)) return;
    seen.add(item.id);
    out.push(item);
  };
  add(lookup.byRefSS.get(normalizeNormRefKey(q)));
  q.split(/[^\p{L}\p{N}]+/gu)
    .map((t) => t.trim())
    .filter((t) => t.length >= 2)
    .forEach((token) => (lookup.byKeyword.get(token) ?? []).forEach(add));
  // Fallback: substring match over reference codes (e.g. "20.2" → "20.2(C)").
  if (!out.length) {
    lookup.byRefSS.forEach((item, key) => {
      if (key.includes(normalizeNormRefKey(q))) add(item);
    });
  }
  return out;
}

/* ------------------------------------------------------------------ */
/* Non-destructive norms merger (URGENT RECOVERY)                      */
/*                                                                     */
/* The original built-in Rate Analysis library (Index.tsx `N` +       */
/* ADDITIONAL_DUDBC_DOR_NORMS) and the cloud library stored in        */
/* `master_settings.norms` (legacy `norms` array AND/OR the newer     */
/* `NormsDatabase.items` / `sections[].items` — DWRI 2081, DOR 2075,  */
/* DUDBC) must ALWAYS appear together in Tab 3 (Rate Analysis) and    */
/* Global Settings → Master Rates & Norms. Nothing is ever deleted:   */
/* the merge is a union keyed by description (the stable identity     */
/* BOQ rows already reference via `desc`), falling back to `id`.      */
/* ------------------------------------------------------------------ */

/** Normalize a description for merge identity: trim, collapse whitespace, lower-case. */
export const normalizeNormDescKey = (desc: string): string =>
  String(desc ?? "").trim().replace(/\s+/g, " ").toLowerCase();

/** Stable identity key for merging norms: description first, then id. */
export const normMergeKey = (item: NormItem | null | undefined): string => {
  if (!item || typeof item !== "object") return "";
  const desc = normalizeNormDescKey(item.desc ?? "");
  if (desc) return `desc:${desc}`;
  const id = String(item.id ?? "").trim();
  return id ? `id:${id}` : "";
};

/** Coerce any norms-shaped value into a flat NormItem[] (never throws). */
export const coerceNormItems = (
  input: NormItem[] | NormsDatabase | Record<string, unknown> | null | undefined,
): NormItem[] => {
  if (!input || typeof input !== "object") return [];
  if (Array.isArray(input)) {
    return (input as unknown[]).filter(
      (n): n is NormItem => !!n && typeof n === "object",
    );
  }
  const db = input as NormsDatabase & Record<string, unknown>;
  const out: NormItem[] = [];
  const seen = new Set<string>();
  const push = (item: unknown) => {
    if (!item || typeof item !== "object") return;
    const norm = item as NormItem;
    const key = normMergeKey(norm);
    if (!key || seen.has(key)) return;
    seen.add(key);
    out.push(norm);
  };
  (Array.isArray(db.items) ? db.items : []).forEach(push);
  (Array.isArray(db.sections) ? db.sections : []).forEach((section) => {
    const items = (section as NormSection | null)?.items;
    (Array.isArray(items) ? items : []).forEach(push);
  });
  // Legacy payloads may nest the array under `norms` / `custom`.
  (Array.isArray(db.norms) ? (db.norms as unknown[]) : []).forEach(push);
  (Array.isArray(db.custom) ? (db.custom as unknown[]) : []).forEach(push);
  return out;
};

/**
 * Merge two norms libraries non-destructively (union — never deletes).
 *
 * - `primary` wins for shared norms (admin-edited cloud coefficients and
 *   official codes are preserved); missing scalar fields (nrmId, dorCode,
 *   nameNe, ucRate, contractorRate, source, variant, section, subItems,
 *   remarks, …) are filled from the secondary copy.
 * - Resource coefficients are unioned per key with `primary` winning, so
 *   an admin edit never loses a coefficient the other copy still has.
 * - Every norm from BOTH lists appears exactly once in the result.
 */
export const mergeNormItems = (
  primary: NormItem[] | NormsDatabase | null | undefined,
  secondary: NormItem[] | NormsDatabase | null | undefined,
): NormItem[] => {
  const primaryList = coerceNormItems(primary);
  const secondaryList = coerceNormItems(secondary);
  const byKey = new Map<string, NormItem>();
  const order: string[] = [];
  const put = (item: NormItem) => {
    const key = normMergeKey(item);
    if (!key) return;
    if (!byKey.has(key)) order.push(key);
    byKey.set(key, item);
  };
  // Secondary first (fills gaps), then primary on top (wins conflicts).
  secondaryList.forEach((item) => put({ ...item, resources: { ...(item.resources ?? {}) } }));
  primaryList.forEach((item) => {
    const key = normMergeKey(item);
    const existing = key ? byKey.get(key) : undefined;
    if (!existing) {
      put({ ...item, resources: { ...(item.resources ?? {}) } });
      return;
    }
    const merged: NormItem = { ...existing, ...item };
    merged.resources = { ...(existing.resources ?? {}), ...(item.resources ?? {}) };
    (Object.keys(item) as Array<keyof NormItem>).forEach((field) => {
      if (merged[field] === undefined && existing[field] !== undefined) {
        (merged as unknown as Record<string, unknown>)[field] = existing[field];
      }
    });
    if (!merged.id) merged.id = existing.id;
    if (!merged.desc) merged.desc = existing.desc;
    if (!merged.unit) merged.unit = existing.unit;
    if (merged.sheet !== 2 && existing.sheet === 2) merged.sheet = 2;
    put(merged);
  });
  const merged = order.map((key) => byKey.get(key)!).filter(Boolean);
  /* ID-collision guard: BOQ rows reference norms by `id`, so two different
     norms must never share one. If a cloud/imported norm reuses a built-in
     id under a different description, re-id the later copy (keeping its
     description) so BOTH stay visible and selectable. */
  const seenIds = new Set<string>();
  return merged.map((item) => {
    const id = String(item.id ?? "").trim();
    if (!id || !seenIds.has(id)) {
      if (id) seenIds.add(id);
      return item;
    }
    let n = 2;
    let fresh = `${id}-m${n}`;
    while (seenIds.has(fresh)) {
      n += 1;
      fresh = `${id}-m${n}`;
    }
    seenIds.add(fresh);
    return { ...item, id: fresh };
  });
};

/**
 * Extract every norm item from a raw `master_settings.norms` payload —
 * accepts the legacy `{ norms, custom }` shape, the newer
 * `NormsDatabase` `{ items, sections }` shape, or a bare array.
 * Returns [] for empty/missing payloads (callers fall back to built-ins).
 */
export const extractMasterNormItems = (
  payload: unknown,
): { norms: NormItem[]; custom: NormItem[] } => {
  if (!payload || typeof payload !== "object") return { norms: [], custom: [] };
  if (Array.isArray(payload)) {
    return { norms: coerceNormItems(payload as NormItem[]), custom: [] };
  }
  const p = payload as Record<string, unknown>;
  const norms = coerceNormItems(p as unknown as NormsDatabase);
  const custom = coerceNormItems(
    (Array.isArray(p.custom) ? p.custom : []) as NormItem[],
  );
  return { norms, custom };
};

/**
 * Union every norms source into one library (never deletes):
 * `sources` are merged in order — later sources win conflicts, earlier
 * sources fill gaps. Used to combine the built-in originals with every
 * cloud shape (`norms` array, `items`, `sections[].items`, `custom`)
 * so nothing is ever hidden by a shape change.
 */
export const mergeAllNormSources = (
  ...sources: Array<NormItem[] | NormsDatabase | Record<string, unknown> | null | undefined>
): NormItem[] => {
  let acc: NormItem[] = [];
  sources.forEach((src) => {
    acc = mergeNormItems(coerceNormItems(src), acc);
  });
  return acc;
};

/* ------------------------------------------------------------------ */
/* Custom Norm Proposal & Admin Verification (pending_norms)           */
/*                                                                     */
/* Proposed norms live in `master_settings.norms.pending_norms` — a    */
/* SEPARATE JSONB key — so live `norms` / `rates` are never polluted   */
/* before approval. Only an `engineer_admin` approval merges a         */
/* pending norm into the live library (and removes it from pending).   */
/* ------------------------------------------------------------------ */

/** Category of a proposed custom norm (DWRI / DOR / DUDBC / Custom). */
export type PendingNormCategory = "DWRI" | "DOR" | "DUDBC" | "Custom";

/** Lifecycle of a proposed norm. Approved norms leave `pending_norms`. */
export type PendingNormStatus = "pending" | "rejected";

/** One resource line of a proposed norm (coefficient per output unit). */
export interface PendingNormResource {
  resourceCode: string;
  nameEn: string;
  nameNp: string;
  unit: string;
  coefficient: number;
  isVatable?: boolean;
}

/** A custom norm proposed by a sub_engineer, awaiting admin verification. */
export interface PendingNorm {
  id: string;
  norm_code: string;
  category: PendingNormCategory;
  description: string;
  unit: string;
  base_quantity: number;
  manpower: PendingNormResource[];
  materials: PendingNormResource[];
  equipment: PendingNormResource[];
  proposed_by: { id: string; full_name: string };
  proposed_at: string;
  status: PendingNormStatus;
  /** Admin remark shown to the proposer after a rejection. */
  rejection_remark?: string;
  /** Who rejected it (id + full_name) — set together with the remark. */
  rejected_by?: { id: string; full_name: string };
  rejected_at?: string;
  /** Optional Master Specification link (spec_id) chosen by the proposer —
      carried to the live norm on approval. Undefined when not selected. */
  linked_spec_id?: string;
}

const asPendingResource = (v: unknown): PendingNormResource | null => {
  if (!v || typeof v !== "object") return null;
  const o = v as Record<string, unknown>;
  const resourceCode = String(o.resourceCode ?? o.key ?? "").trim();
  if (!resourceCode) return null;
  const coefficient = Number(o.coefficient ?? o.qty ?? o.quantity ?? 0);
  return {
    resourceCode,
    nameEn: String(o.nameEn ?? o.name_en ?? resourceCode),
    nameNp: String(o.nameNp ?? o.name_ne ?? o.nameEn ?? resourceCode),
    unit: String(o.unit ?? ""),
    coefficient: Number.isFinite(coefficient) ? coefficient : 0,
    isVatable: typeof o.isVatable === "boolean" ? o.isVatable : undefined,
  };
};

const asPendingResources = (v: unknown): PendingNormResource[] =>
  (Array.isArray(v) ? v : [])
    .map(asPendingResource)
    .filter((r): r is PendingNormResource => r !== null);

/** Coerce any stored value into a safe PendingNorm[] (never throws). */
export const normalizePendingNorms = (v: unknown): PendingNorm[] => {
  if (!Array.isArray(v)) return [];
  const out: PendingNorm[] = [];
  v.forEach((raw) => {
    if (!raw || typeof raw !== "object") return;
    const o = raw as Record<string, unknown>;
    const id = String(o.id ?? "").trim();
    if (!id) return;
    const by = (o.proposed_by && typeof o.proposed_by === "object" ? o.proposed_by : {}) as Record<string, unknown>;
    const rejectedByRaw =
      o.rejected_by && typeof o.rejected_by === "object" ? (o.rejected_by as Record<string, unknown>) : null;
    const categoryRaw = String(o.category ?? "Custom");
    const category: PendingNormCategory =
      categoryRaw === "DWRI" || categoryRaw === "DOR" || categoryRaw === "DUDBC" ? categoryRaw : "Custom";
    out.push({
      id,
      norm_code: String(o.norm_code ?? o.normCode ?? ""),
      category,
      description: String(o.description ?? o.desc ?? ""),
      unit: String(o.unit ?? ""),
      base_quantity: Number.isFinite(Number(o.base_quantity ?? o.baseQuantity)) ? Number(o.base_quantity ?? o.baseQuantity) : 1,
      manpower: asPendingResources(o.manpower),
      materials: asPendingResources(o.materials),
      equipment: asPendingResources(o.equipment),
      proposed_by: {
        id: String(by.id ?? ""),
        full_name: String(by.full_name ?? by.fullName ?? by.name ?? ""),
      },
      proposed_at: String(o.proposed_at ?? o.proposedAt ?? ""),
      status: o.status === "rejected" ? "rejected" : "pending",
      rejection_remark:
        typeof o.rejection_remark === "string" && o.rejection_remark.trim() ? o.rejection_remark : undefined,
      rejected_by: rejectedByRaw
        ? { id: String(rejectedByRaw.id ?? ""), full_name: String(rejectedByRaw.full_name ?? rejectedByRaw.fullName ?? "") }
        : undefined,
      rejected_at: typeof o.rejected_at === "string" && o.rejected_at ? o.rejected_at : undefined,
      linked_spec_id:
        typeof o.linked_spec_id === "string" && o.linked_spec_id.trim()
          ? o.linked_spec_id.trim()
          : undefined,
    });
  });
  return out;
};

/** Pending norms awaiting admin verification (status === 'pending'). */
export const pendingVerificationNorms = (list: PendingNorm[] | null | undefined): PendingNorm[] =>
  (Array.isArray(list) ? list : []).filter((n) => n.status === "pending");

/** Count of pending norms awaiting verification (sidebar badge). */
export const countPendingVerification = (list: PendingNorm[] | null | undefined): number =>
  pendingVerificationNorms(list).length;

/** Flatten a pending norm's three resource groups into a resources map. */
export const pendingNormResources = (norm: PendingNorm): Record<string, number> => {
  const out: Record<string, number> = {};
  [...norm.manpower, ...norm.materials, ...norm.equipment].forEach((r) => {
    if (r.resourceCode) out[r.resourceCode] = Number(r.coefficient) || 0;
  });
  return out;
};

/**
 * Convert a pending norm into a live `NormItem` (used on approval and for
 * the proposer's local use). The stored `desc` keeps the workbook format
 * "Norms <code> — <description>" so BOQ rows, search and cloud sync are
 * untouched. `sheet` is derived from the category (Road → 2, else 1).
 */
export const pendingNormToNormItem = (norm: PendingNorm): NormItem => {
  const code = String(norm.norm_code ?? "").trim();
  const description = String(norm.description ?? "").trim();
  const resources = pendingNormResources(norm);
  const baseQuantity = Number(norm.base_quantity) > 0 ? Number(norm.base_quantity) : 1;
  if (baseQuantity !== 1) {
    Object.keys(resources).forEach((k) => {
      resources[k] = resources[k] / baseQuantity;
    });
  }
  return {
    id: norm.id,
    sheet: norm.category === "DOR" ? 2 : 1,
    desc: code ? `Norms ${code} — ${description}` : description,
    unit: norm.unit,
    resources,
    normRefCode: code || undefined,
    category: norm.category,
    descriptionEn: description,
    nameEn: description,
    baseQuantity,
    outputUnit: norm.unit,
    source: norm.category === "DWRI" ? "DWRI 2081" : norm.category === "DOR" ? "DOR 2075" : norm.category === "DUDBC" ? "DUDBC" : "CUSTOM",
    authority: norm.category === "Custom" ? "CUSTOM" : norm.category,
    section: code || undefined,
    /* Carry the proposer's Master Specification link to the live norm so
       future items resolve it via Priority-1 lookup. Undefined when unset. */
    linked_spec_id:
      typeof norm.linked_spec_id === "string" && norm.linked_spec_id.trim()
        ? norm.linked_spec_id.trim()
        : undefined,
  };
};

/**
 * Non-destructive merge of a pending norm into a live norms library:
 * union by description (then id) — existing norms are never overwritten
 * or dropped; a same-description norm keeps the approved coefficients.
 */
export const mergePendingNormIntoLibrary = (
  library: NormItem[] | null | undefined,
  pending: PendingNorm,
): NormItem[] => {
  const live = pendingNormToNormItem(pending);
  return mergeNormItems([live], Array.isArray(library) ? library : []);
};
