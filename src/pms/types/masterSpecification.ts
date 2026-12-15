/**
 * Master Specification (technical reference library) — data model.
 *
 * Specifications live in the existing shared `master_settings` row as a
 * top-level JSONB column (`master_settings.specifications`, seeded with the
 * nine official clauses: DOR-900, DOR-3111, DOR-2600, DOR-2000, DOR-2014,
 * DOR-1800, DOR-2400, DWRI-2100, DUDBC-11). This module only defines the
 * shape + defensive normalization — persistence goes through the existing
 * `merge_master_settings` RPC (see `saveMasterSpecifications` in
 * `@/pms/lib/cloudSync`), never a full-row write.
 */

export interface MasterSpecification {
  spec_id: string;
  authority: 'DOR' | 'DWRI' | 'DUDBC' | 'CUSTOM';
  clause_ref: string;
  category: string;
  boq_description_en: string;
  boq_description_np: string;
  measurement_rule: string;
  quality_standards: string;
  mapped_norm_codes?: string[];
  /** Additive/optional fields from future library versions are preserved verbatim. */
  [key: string]: unknown;
}

const AUTHORITIES = ['DOR', 'DWRI', 'DUDBC', 'CUSTOM'] as const;

const asStr = (v: unknown): string =>
  typeof v === 'string' ? v : v == null ? '' : String(v);

/**
 * Defensively normalize any stored value into a MasterSpecification[].
 * Non-arrays become []; entries without a string `spec_id`/`category` are
 * dropped; `mapped_norm_codes` is coerced to a trimmed string array.
 * Existing optional/additive properties are preserved untouched.
 */
export function normalizeMasterSpecifications(
  value: unknown
): MasterSpecification[] {
  if (!Array.isArray(value)) return [];

  return value.filter(
    (item): item is MasterSpecification =>
      item !== null &&
      typeof item === 'object' &&
      typeof (item as MasterSpecification).spec_id === 'string' &&
      typeof (item as MasterSpecification).category === 'string'
  ).map((item) => {
    const raw = item as unknown as Record<string, unknown>;
    const authorityRaw = asStr(raw.authority).trim().toUpperCase();
    /* The seeded library mixes two field conventions: the original nine
       specs use `boq_description_en/np`, the later additions use
       `description_en/np`. Alias both ways so every consumer reads the
       canonical `boq_*` fields; originals are preserved via the spread. */
    const descEn = asStr(raw.boq_description_en) || asStr(raw.description_en);
    const descNp = asStr(raw.boq_description_np) || asStr(raw.description_np);
    return {
      ...item,
      authority: (AUTHORITIES.includes(authorityRaw as (typeof AUTHORITIES)[number])
        ? authorityRaw
        : asStr(raw.authority).trim() || 'CUSTOM') as MasterSpecification['authority'],
      clause_ref: asStr(raw.clause_ref),
      boq_description_en: descEn,
      boq_description_np: descNp,
      description_en: asStr(raw.description_en) || descEn,
      description_np: asStr(raw.description_np) || descNp,
      measurement_rule: asStr(raw.measurement_rule),
      quality_standards: asStr(raw.quality_standards),
      mapped_norm_codes: Array.isArray(raw.mapped_norm_codes)
        ? (raw.mapped_norm_codes as unknown[])
            .filter(
              (code: unknown): code is string =>
                typeof code === 'string'
            )
            .map((code) => code.trim())
            .filter((code) => code !== '')
        : []
    };
  });
}

/**
 * Next auto-generated CUSTOM spec id: CUSTOM-001, CUSTOM-002, …
 * Finds the highest existing CUSTOM numeric suffix and increments it.
 * When CUSTOM ids exist but none parse reliably, falls back to a
 * timestamp suffix so ids stay unique.
 */
export function nextCustomSpecId(specs: MasterSpecification[]): string {
  const list = Array.isArray(specs) ? specs : [];
  let max = 0;
  let sawCustom = false;
  let sawParseable = false;
  list.forEach((s) => {
    const id = String(s?.spec_id ?? '').trim();
    const m = id.match(/^CUSTOM-(.+)$/i);
    if (!m) return;
    sawCustom = true;
    const n = Number(m[1]);
    if (Number.isFinite(n) && /^\d+$/.test(m[1].trim())) {
      sawParseable = true;
      max = Math.max(max, n);
    }
  });
  if (sawCustom && !sawParseable) return `CUSTOM-${Date.now()}`;
  let candidate = `CUSTOM-${String(max + 1).padStart(3, '0')}`;
  const existing = new Set(list.map((s) => String(s.spec_id ?? '').trim().toUpperCase()));
  let n = max + 1;
  while (existing.has(candidate.toUpperCase())) {
    n += 1;
    candidate = `CUSTOM-${String(n).padStart(3, '0')}`;
  }
  return candidate;
}
