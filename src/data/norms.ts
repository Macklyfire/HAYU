/**
 * Golanjor Rural Municipality — Norms Reference Codes
 * आर्थिक वर्ष २०८३/८४ (F/Y 2083/84) Official Rate Analysis
 *
 * Maps each standard norm (identified by its stored description prefix,
 * e.g. "Norms 20.2(C)") to its official NRM ID and DOR / DUDBC reference
 * code, so engineers can search the norms picker by:
 *   - NRM number        (e.g. NRM514, NRM276, NRM529, NRM583, NRM232,
 *                        NRM204, NRM080, NRM016, NRM038)
 *   - DOR / DUDBC code  (e.g. DOR 26.3 (C), DOR 20.2 C, DUDBC D1 7-2)
 *   - Nepali / English work name
 *
 * The full coefficient library (132 norms) still lives in
 * `src/pages/Index.tsx` (`N`); this module is the canonical code registry
 * applied on top of it via `enrichNormsWithOfficialCodes`.
 */

export type OfficialNormCode = {
  /** Stored norm description prefix, e.g. "Norms 20.2(C)". */
  normRef: string;
  /** Official NRM ID, e.g. "NRM514". */
  nrmId: string;
  /** DOR / DUDBC / DWSSM reference code, e.g. "DOR 26.3 (C)", "DWSSM 17-2". */
  dorCode: string;
  /** Nepali work name (search alias). */
  nameNe?: string;
  /** Approved User Committee rate (NRs.) — F/Y 2083/84 Rate Summary Schedule. */
  ucRate?: number;
  /** Approved Contractor rate (NRs.) — F/Y 2083/84 Rate Summary Schedule. */
  contractorRate?: number;
};

/**
 * Official NRM ↔ DOR/DUDBC mapping for the standard norms.
 * Keys are the exact description prefixes used in Index.tsx (`N`).
 */
export const OFFICIAL_NORM_CODES: OfficialNormCode[] = [
  { normRef: "Norms 26.3(C)", nrmId: "NRM514", dorCode: "DOR 26.3 (C)", nameNe: "जगको ढुङ्गा गाह्रो (१:६)" },
  { normRef: "Norms 20.2(C)", nrmId: "NRM276", dorCode: "DOR 20.2 C", nameNe: "आर.सी.सी. एम२० (१:१.५:३)" },
  { normRef: "Norms 20.9", nrmId: "NRM529", dorCode: "DOR 20.9", nameNe: "फलामे डण्डी (HYSD रिबार)" },
  { normRef: "Norms 24.2(3x1x1)", nrmId: "NRM583", dorCode: "DOR 24.2", nameNe: "ग्याबियन पर्खाल (३×१×१)" },
  { normRef: "Norms 9.4 I-A(i)", nrmId: "NRM232", dorCode: "DUDBC D1 7-2", nameNe: "जग खन्ने माटो (०–३ मि. हातले)" },
  { normRef: "Norms 20.1", nrmId: "NRM204", dorCode: "DOR 20.1", nameNe: "सादा कंक्रिट एम१० (१:३:६)" },
  { normRef: "Norms 26.1", nrmId: "NRM080", dorCode: "DOR 26.1", nameNe: "सुक्खा ढुङ्गा गाह्रो" },
  { normRef: "Norms 24.21(B-2)", nrmId: "NRM080", dorCode: "DOR 24.21 (B-2)", nameNe: "सुक्खा ढुङ्गा सोलिङ" },
  { normRef: "Norms 26.2", nrmId: "NRM081", dorCode: "DOR 26.2", nameNe: "माटो मोर्टार ढुङ्गा गाह्रो" },
  { normRef: "Norms 10.8", nrmId: "NRM082", dorCode: "DOR 10.8", nameNe: "हातले प्याक गरिएको ढुङ्गा सोलिङ" },
  { normRef: "Norms 9.1(I-A)", nrmId: "NRM016", dorCode: "DOR 9.1 (I-A)", nameNe: "सडक खन्ने माटो (हातले)" },
  { normRef: "Norms 12.1(A)", nrmId: "NRM038", dorCode: "DOR 12.1 (A)", nameNe: "ग्रानुलर सब-बेस (मेसिन)" },
  /* --- F/Y 2083/84 Approved Rate Summary — Water Supply (DWSSM/DWRI) --- */
  { normRef: "Norms DWSSM 17-2", nrmId: "NRM320", dorCode: "DWSSM 17-2", nameNe: "एच.डी.पी.ई. पाइप बिछ्याउने २०/२५ मि.मि.", ucRate: 4.04, contractorRate: 4.65 },
  { normRef: "Norms DWSSM 17-2 (I)", nrmId: "NRM321", dorCode: "DWSSM 17-2 (I)", nameNe: "एच.डी.पी.ई. पाइप बिछ्याउने ३२ मि.मि.", ucRate: 4.97, contractorRate: 5.71 },
  { normRef: "Norms DWSSM 17-2 (II)", nrmId: "NRM322", dorCode: "DWSSM 17-2 (II)", nameNe: "एच.डी.पी.ई. पाइप बिछ्याउने ४०/५० मि.मि.", ucRate: 6.07, contractorRate: 6.98 },
  { normRef: "Norms DWSSM 17-2 (III)", nrmId: "NRM323", dorCode: "DWSSM 17-2 (III)", nameNe: "एच.डी.पी.ई. पाइप बिछ्याउने ६३/७५/९० मि.मि.", ucRate: 80.88, contractorRate: 93.01 },
  { normRef: "Norms DWSSM 17-2 (IV)", nrmId: "NRM324", dorCode: "DWSSM 17-2 (IV)", nameNe: "एच.डी.पी.ई. पाइप बिछ्याउने ११०/१२५ मि.मि.", ucRate: 121.32, contractorRate: 139.52 },
  { normRef: "Norms DWSSM 17-4", nrmId: "NRM370", dorCode: "DWSSM 17-4", nameNe: "जी.आई. पाइप बिछ्याउने १५/२० मि.मि.", ucRate: 86.65, contractorRate: 99.65 },
  { normRef: "Norms DWSSM 17-4 (I)", nrmId: "NRM371", dorCode: "DWSSM 17-4 (I)", nameNe: "जी.आई. पाइप बिछ्याउने २५/३२ मि.मि.", ucRate: 131.2, contractorRate: 150.88 },
  { normRef: "Norms DWSSM 17-4 (II)", nrmId: "NRM372", dorCode: "DWSSM 17-4 (II)", nameNe: "जी.आई. पाइप बिछ्याउने ४०/५० मि.मि.", ucRate: 178.45, contractorRate: 205.22 },
  { normRef: "Norms DWSSM 17-4 (III)", nrmId: "NRM373", dorCode: "DWSSM 17-4 (III)", nameNe: "जी.आई. पाइप बिछ्याउने ६५/८० मि.मि.", ucRate: 232.1, contractorRate: 266.92 },
  { normRef: "Norms DWSSM 17-4 (IV)", nrmId: "NRM374", dorCode: "DWSSM 17-4 (IV)", nameNe: "जी.आई. पाइप बिछ्याउने १०० मि.मि.", ucRate: 278.9, contractorRate: 320.74 },
  { normRef: "Norms DWSSM 17-4 (V)", nrmId: "NRM375", dorCode: "DWSSM 17-4 (V)", nameNe: "जी.आई. पाइप बिछ्याउने १२५ मि.मि.", ucRate: 325.43, contractorRate: 374.24 },
  { normRef: "Norms DWSS 2.03", nrmId: "NRM333", dorCode: "DWSS 2.03", nameNe: "ढुङ्गा मिसिएको माटोमा खाडल खन्ने", ucRate: 1513.23, contractorRate: 1740.22 },
  /* --- F/Y 2083/84 Approved Rate Summary — Fencing, False Ceiling & CSEB --- */
  { normRef: "Norms DUDBC M9 24-6", nrmId: "NRM489", dorCode: "DUDBC M9 24-6", nameNe: "काँडेतार बार (१२ गेज)", ucRate: 82.92, contractorRate: 92.78 },
  { normRef: "Norms DUDBC N11", nrmId: "NRM524", dorCode: "DUDBC N11", nameNe: "जिप्सम बोर्ड झुण्ड्याइएको सिलिङ १२.५ मि.मि.", ucRate: 993.27, contractorRate: 1010.85 },
  { normRef: "Norms BUILT UP NEPAL", nrmId: "NRM098", dorCode: "BUILT UP NEPAL", nameNe: "सी.एस.ई.बी. इन्टरलकिङ माटो ब्लक गाह्रो १:६", ucRate: 13729.94, contractorRate: 14263.04 },
  { normRef: "Norms BUILT UP NEPAL (II)", nrmId: "NRM470", dorCode: "BUILT UP NEPAL", nameNe: "सी.एस.ई.बी. इन्टरलकिङ माटो ब्लक गाह्रो १:६ (वैकल्पिक)", ucRate: 13729.94, contractorRate: 14263.04 },
];

/** Lookup by stored description prefix ("Norms 20.2(C)"). */
export const OFFICIAL_CODE_BY_REF: Record<string, OfficialNormCode> = Object.fromEntries(
  OFFICIAL_NORM_CODES.map((c) => [c.normRef, c]),
);

/** Lookup by NRM ID ("NRM514"). */
export const OFFICIAL_CODE_BY_NRM: Record<string, OfficialNormCode> = Object.fromEntries(
  OFFICIAL_NORM_CODES.map((c) => [c.nrmId.toUpperCase(), c]),
);

/** Split a stored norm description into its reference prefix and work name. */
export const splitNormDescription = (desc: string): { ref: string; name: string } => {
  const s = String(desc ?? "");
  const idx = s.indexOf(" — ");
  if (idx > 0) return { ref: s.slice(0, idx).trim(), name: s.slice(idx + 3).trim() };
  return { ref: "", name: s.trim() };
};

/**
 * Canonical trailing bracket reference appended to AoC (Tab 4) / BoQ (Tab 5)
 * descriptions: `[Norms <ref> · Spec: <dorCode>]`.
 *
 * Resolution order (per the strict fix):
 *   ref     = explicit `normRefCode` || `splitNormRef(desc).ref`
 *             (bare code, e.g. "20.9" — the "Norms " prefix is added here)
 *   dorCode = explicit `dorCode` || `OFFICIAL_CODE_BY_REF["Norms " + ref].dorCode`
 *             (also tried against the full "Norms …" ref from
 *             `splitNormDescription`, and against `nrmId` via
 *             `OFFICIAL_CODE_BY_NRM`)
 *
 * Idempotent: a description that already ends with a `[Norms … · Spec: …]`
 * bracket has it stripped first, so re-rendering / re-consolidation /
 * reload never stacks duplicate brackets. Returns the description
 * unchanged when no norm reference can be resolved (custom items).
 */
export type NormSpecRefSource = {
  desc?: string;
  normRefCode?: string;
  dorCode?: string;
  nrmId?: string;
};

/** Trailing `[Norms … · Spec: …]` bracket (canonical or legacy smart-spec form). */
export const NORM_SPEC_BRACKET_RE = /\s*\[(?:Norms|नर्म्स)(?:\s*[:·][^\]]*)?\]\s*$/i;

/** Strip a trailing Norm/Spec bracket reference, if present. */
export const stripNormSpecBracket = (desc: string): string =>
  String(desc ?? "").replace(NORM_SPEC_BRACKET_RE, "").trim();

/** Resolve the bare norm ref + spec (DOR/DUDBC) code for an item. */
export const resolveNormSpecRef = (
  it: NormSpecRefSource | null | undefined,
): { ref: string; dorCode: string; nrmId: string } => {
  const src = it && typeof it === "object" ? it : {};
  const desc = String(src.desc ?? "");
  const { ref: fullRef } = splitNormDescription(desc);
  const bareFromDesc = fullRef.replace(/^norms\s+/i, "").trim();
  const ref = String(src.normRefCode ?? "").trim() || bareFromDesc;
  const official =
    (fullRef ? OFFICIAL_CODE_BY_REF[fullRef] : undefined) ||
    (ref ? OFFICIAL_CODE_BY_REF[`Norms ${ref}`] : undefined) ||
    (src.nrmId ? OFFICIAL_CODE_BY_NRM[String(src.nrmId).toUpperCase()] : undefined);
  return {
    ref,
    dorCode: String(src.dorCode ?? "").trim() || official?.dorCode || "",
    nrmId: String(src.nrmId ?? "").trim() || official?.nrmId || "",
  };
};

/** Canonical bracket suffix, e.g. `[Norms 20.9 · Spec: DOR 20.9]` ("" when unresolvable). */
export const normSpecBracket = (it: NormSpecRefSource | null | undefined): string => {
  const { ref, dorCode } = resolveNormSpecRef(it);
  if (!ref) return "";
  return dorCode ? `[Norms ${ref} · Spec: ${dorCode}]` : `[Norms ${ref}]`;
};

/**
 * Language-aware exact bracket citation:
 *   contract        → `[Norms: <code>, Spec: <clause>]`
 *   user committee  → `[नर्म्स: <code>, स्पेसिफिकेसन: <clause>]`
 * Falls back to the canonical `[Norms <ref> · Spec: <code>]` form when no
 * clause code can be resolved. Returns "" for custom items.
 */
export const normSpecCitation = (
  it: NormSpecRefSource | null | undefined,
  lang: "en" | "ne",
): string => {
  const { ref, dorCode } = resolveNormSpecRef(it);
  if (!ref) return "";
  if (lang === "ne") {
    return dorCode ? `[नर्म्स: ${ref}, स्पेसिफिकेसन: ${dorCode}]` : `[नर्म्स: ${ref}]`;
  }
  return dorCode ? `[Norms: ${ref}, Spec: ${dorCode}]` : `[Norms: ${ref}]`;
};

/**
 * Append the canonical `[Norms … · Spec: …]` bracket to a description.
 * Idempotent — an existing trailing bracket is replaced, never duplicated.
 * Quantities/rates are untouched; only the description text gains the suffix.
 */
export const withNormSpecBracket = (
  desc: string,
  it?: NormSpecRefSource | null,
): string => {
  const base = stripNormSpecBracket(String(desc ?? ""));
  if (!base) return base;
  const bracket = normSpecBracket({ ...(it ?? {}), desc: base });
  return bracket ? `${base} ${bracket}` : base;
};

/** Minimal norm shape needed for code enrichment (structural — no import cycle). */
export type CodedNorm = {
  desc: string;
  nrmId?: string;
  dorCode?: string;
  nameNe?: string;
  ucRate?: number;
  contractorRate?: number;
  [key: string]: unknown;
};

/**
 * Attach official NRM ID / DOR-DUDBC code / Nepali name to every norm that
 * has a registered mapping. Existing (admin-edited) codes are preserved —
 * only missing fields are filled in.
 */
export const enrichNormsWithOfficialCodes = <T extends CodedNorm>(norms: T[]): T[] =>
  (Array.isArray(norms) ? norms : []).map((n) => {
    const { ref } = splitNormDescription(n.desc);
    const code = OFFICIAL_CODE_BY_REF[ref];
    if (!code) return n;
    return {
      ...n,
      nrmId: n.nrmId || code.nrmId,
      dorCode: n.dorCode || code.dorCode,
      nameNe: n.nameNe || code.nameNe,
      ucRate: typeof n.ucRate === "number" && Number.isFinite(n.ucRate) ? n.ucRate : code.ucRate,
      contractorRate:
        typeof n.contractorRate === "number" && Number.isFinite(n.contractorRate)
          ? n.contractorRate
          : code.contractorRate,
    };
  });

/** Search haystack for a coded norm (NRM + DOR/DUDBC + names). */
export const normSearchText = (n: CodedNorm): string =>
  `${n.nrmId ?? ""} ${n.dorCode ?? ""} ${n.nameNe ?? ""} ${n.desc ?? ""}`.toLowerCase();

/**
 * Additional DUDBC Building (H & J series — finishing, flooring & painting)
 * and DOR 2075 Bio-Engineering / Road Maintenance (Sec 2800 & 2900) norms.
 *
 * Coefficients are per unit (Sqm / Rm), converted from the official norm
 * batch quantities (10 Sqm / 100 Sqm / 600 Sqm / 10 Rm) following the same
 * conventions as the existing library in Index.tsx (5% wastage on supply
 * items, labour per unit as per DUDBC/DOR practice). Index.tsx appends
 * these to its `N` array so they appear in the norms picker, search and
 * rate analysis — and merge into existing saved projects by description.
 */
export type AdditionalNorm = {
  sheet: 1 | 2;
  /** Reference code, e.g. "DUDBC H1" or "DOR 28.7C". */
  ref: string;
  name: string;
  unit: string;
  resources: Record<string, number>;
};

export const ADDITIONAL_DUDBC_DOR_NORMS: AdditionalNorm[] = [
  // ---- DUDBC Building Finishing, Flooring & Painting (H & J Series) — Sheet 1 ----
  { sheet: 1, ref: "DUDBC H1", name: "38mm Thick PCC (1:2:4) IPS Flooring with Neat Cement Finish", unit: "Sqm", resources: { cement_tonne: 0.013, sand_cum: 0.018, broken_agg_10mm: 0.036, skilled_md: 0.125, unskilled_md: 0.20 } },
  { sheet: 1, ref: "DUDBC H1 (50mm)", name: "50mm Thick PCC (1:2:4) IPS Flooring with Neat Cement Finish", unit: "Sqm", resources: { cement_tonne: 0.017, sand_cum: 0.024, broken_agg_10mm: 0.048, skilled_md: 0.14, unskilled_md: 0.22 } },
  { sheet: 1, ref: "DUDBC H6", name: "Porcelain Glazed Tile Flooring in 1:4 Cement Mortar", unit: "Sqm", resources: { porcelain_tile_sqm: 1.10, cement_tonne: 0.0056, sand_cum: 0.0152, white_cement_kg: 0.3228, skilled_md: 1.30, unskilled_md: 0.45 } },
  { sheet: 1, ref: "DUDBC H22", name: "50mm Heavy Duty Interlocking Concrete Block Paving on 50mm Crusher Dust", unit: "Sqm", resources: { interlock_50mm_sqm: 1.10, stone_dust: 0.055, fine_sand_cum: 0.071, skilled_md: 0.10, unskilled_md: 1.00 } },
  { sheet: 1, ref: "DUDBC H23", name: "60mm Heavy Duty Interlocking Concrete Block Paving on 50mm Crusher Dust", unit: "Sqm", resources: { interlock_60mm_sqm: 1.10, stone_dust: 0.055, fine_sand_cum: 0.071, skilled_md: 0.10, unskilled_md: 1.00 } },
  { sheet: 1, ref: "DUDBC H26", name: "16mm Granite Flooring with Grinding & Polishing", unit: "Sqm", resources: { granite_16mm_sqm: 1.10, cement_tonne: 0.0133, sand_cum: 0.0183, skilled_md: 0.20, unskilled_md: 2.15 } },
  { sheet: 1, ref: "DUDBC H34", name: "15mm Marble Flooring with Grinding & Polishing", unit: "Sqm", resources: { marble_15mm_sqm: 1.10, cement_tonne: 0.0133, sand_cum: 0.0183, skilled_md: 0.20, unskilled_md: 2.15 } },
  { sheet: 1, ref: "DUDBC J3", name: "Washable Distemper (1 Primer + 2 Coats) on Plastered Wall Surface", unit: "Sqm", resources: { primer_ltr: 0.08, distemper_kg: 0.115, skilled_md: 0.058, unskilled_md: 0.058 } },
  { sheet: 1, ref: "DUDBC J26", name: "Washable Distemper (1 Primer + 2 Coats) on Plastered Ceiling Surface", unit: "Sqm", resources: { primer_ltr: 0.08, distemper_kg: 0.115, skilled_md: 0.065, unskilled_md: 0.065 } },
  { sheet: 1, ref: "DUDBC J5", name: "Plastic Emulsion Paint (1 Primer + 2 Coats) on Plastered Surface", unit: "Sqm", resources: { primer_ltr: 0.081, emulsion_ltr: 0.16, skilled_md: 0.12, unskilled_md: 0.08 } },
  // ---- DOR 2075 Bio-Engineering & Road Maintenance (Sec 2800 & 2900) — Sheet 2 ----
  { sheet: 2, ref: "DOR 28.7C", name: "Broadcasting Grass Seeds on Slopes with Mulch & Jute Netting", unit: "Sqm", resources: { grass_seed_kg: 0.02, jute_netting_sqm: 1.05, water_kl: 0.002, skilled_md: 0.01, unskilled_md: 0.05 } },
  { sheet: 2, ref: "DOR 28.8E", name: "Planting Rooted Grass Slips on Slopes < 45°", unit: "Sqm", resources: { grass_slips_no: 25, skilled_md: 0.02, unskilled_md: 0.08 } },
  { sheet: 2, ref: "DOR 28.10E", name: "Laying Live Fascines Using Hardwood Cuttings", unit: "Rm", resources: { fascine_rm: 1.0, skilled_md: 0.05, unskilled_md: 0.15 } },
  { sheet: 2, ref: "DOR 28.14C", name: "Turfing with Live Grass Sods", unit: "Sqm", resources: { grass_sods_sqm: 1.05, skilled_md: 0.03, unskilled_md: 0.10 } },
  { sheet: 2, ref: "DOR 29.11A", name: "Filling Pot-Holes & Patch Repairs with 20mm Open-Graded Premix", unit: "Sqm", resources: { premix_20mm_cum: 0.03, skilled_md: 0.02, unskilled_md: 0.06 } },
  { sheet: 2, ref: "DOR 29.18", name: "Hill Side Drain Clearance Manually", unit: "Rm", resources: { skilled_md: 0.10, unskilled_md: 0.10 } },
];
