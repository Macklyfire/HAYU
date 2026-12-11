/**
 * Canonical norms types + lookup builder for the DWRI 2081 / DOR 2075 /
 * DUDBC norms system.
 *
 * This module is the single source of truth for the `NormItem` shape used
 * by NormsManager and RateAnalysisNormSelector. It is structurally
 * compatible with the existing workbook `Norm` type in
 * `src/pages/Index.tsx` / `src/lib/projects.ts` (id, sheet, desc, unit,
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
export function generateNormsLookup(items: NormItem[]): NormsLookup {
  const bySection = new Map<string, NormItem[]>();
  const byRefSS = new Map<string, NormItem>();
  const byKeyword = new Map<string, NormItem[]>();
  const list = Array.isArray(items) ? items : [];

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
