/* ------------------------------------------------------------------ */
/* Municipality Profile (पालिका प्रोफाइल)                                */
/*                                                                     */
/* One palika = one Supabase project + one Vercel deployment. All      */
/* palika identity (name, type, district, address, PAN, fiscal year,   */
/* total wards, developer credit, app titles) lives in ONE settings    */
/* block — `master_settings.norms.municipality` (JSONB merge only, no  */
/* new DB columns) — so a new palika install needs configuration only, */
/* never a code change.                                                */
/*                                                                     */
/* `totalWards` has a SINGLE source of truth: `municipality.totalWards`*/
/* (mirrored into the legacy `norms.totalWards` key on every save so   */
/* older builds keep working).                                         */
/*                                                                     */
/* Defaults below are the neutral demo profile (Demo Rural            */
/* Municipality) shown when no municipality block has been saved yet;  */
/* a customized profile in Settings always wins over these defaults.   */
/* ------------------------------------------------------------------ */

import { FISCAL_YEAR_LABEL } from "@/lib/data/rates";

export type MunicipalityType =
  | "rural_municipality"
  | "municipality"
  | "sub_metropolitan"
  | "metropolitan";

export type MunicipalityProfile = {
  nameNp: string;
  nameEn: string;
  type: MunicipalityType;
  district: string;
  province: string;
  address: string;
  phone: string;
  email: string;
  website: string;
  /**
   * Nepal Government Emblem (coat_of_arms) image — data URL or public URL
   * ("" = none). Rendered at the LEFT of the dynamic A4 letterhead.
   */
  coatOfArms: string;
  /**
   * Municipality logo image — data URL or public URL ("" = none).
   * Rendered at the RIGHT of the dynamic A4 letterhead (above the province).
   */
  logo: string;
  /** PAN / करदाता नम्बर. */
  panNo: string;
  /** Fiscal year label, e.g. "083/84". */
  fiscalYear: string;
  /** Total wards — SINGLE source of truth (mirrored to norms.totalWards). */
  totalWards: number;
  /** Footer credit — editable per palika (client name or blank). */
  developerCredit: string;
  appTitleNp: string;
  appTitleEn: string;
};

export const MUNICIPALITY_TYPES: Array<{ value: MunicipalityType; labelNp: string; labelEn: string }> = [
  { value: "rural_municipality", labelNp: "गाउँपालिका", labelEn: "Rural Municipality" },
  { value: "municipality", labelNp: "नगरपालिका", labelEn: "Municipality" },
  { value: "sub_metropolitan", labelNp: "उपमहानगरपालिका", labelEn: "Sub-Metropolitan City" },
  { value: "metropolitan", labelNp: "महानगरपालिका", labelEn: "Metropolitan City" },
];

/** Demo defaults — also the fallback for rows without a block yet. */
export const DEFAULT_MUNICIPALITY: MunicipalityProfile = {
  nameNp: "नमूना गाउँपालिका",
  nameEn: "Demo Rural Municipality",
  type: "rural_municipality",
  district: "",
  province: "Bagmati Province",
  address: "",
  phone: "",
  email: "",
  website: "",
  coatOfArms: "",
  logo: "",
  panNo: "",
  /* Short form derived from the canonical long label (2083/084 → 083/84). */
  fiscalYear: FISCAL_YEAR_LABEL.slice(2),
  totalWards: 7,
  developerCredit: "Proudly Developed by Sudip Hayu",
  appTitleNp: "योजना व्यवस्थापन प्रणाली",
  appTitleEn: "Project Management System",
};

const str = (v: unknown): string => (typeof v === "string" ? v : v == null ? "" : String(v));

/**
 * Legacy demo-seed identity values. Rows saved by older builds carry the
 * previous hardcoded municipality in `master_settings.municipality` /
 * `master_settings.letterhead` and in per-project `project.municipality` /
 * `project.title`. Those exact seed values are treated as "not customized"
 * and fall back to the neutral demo profile below, so every surface
 * (Sidebar, Top Header, Login, A4 Letterhead, Cover, Excel) renders the
 * demo identity until an admin saves a real profile in Settings. Any
 * other (genuinely customized) value is preserved verbatim.
 */
const LEGACY_MUNICIPALITY_NAME_EN = "Golanjor Rural Municipality";
const LEGACY_MUNICIPALITY_NAME_NP = "गोलन्जोर गाउँपालिका";
const LEGACY_DISTRICT = "Sindhuli";
const LEGACY_ADDRESS = "Gwaltar, Sindhuli";
const LEGACY_LETTERHEAD_LINE1 = "गोलन्जोर गाउँपालिका / Golanjor Rural Municipality";
const LEGACY_LETTERHEAD_LINE2 = "गाउँ कार्यपालिकाको कार्यालय / Office of the Rural Municipal Executive";
const LEGACY_LETTERHEAD_LINE3 = "ग्वालटार, सिन्धुली, बागमती प्रदेश, नेपाल";
const LEGACY_WORKBOOK_TITLE = "Golanjor Rural Municipality Cost Estimate & Rate Analysis System";
const LEGACY_WORKBOOK_TITLE_SHORT = "Golanjor Cost Estimate & Rate Analysis System";

/** True when a stored value is exactly the legacy seed (not a customization). */
const isLegacySeed = (v: unknown, legacy: string): boolean => str(v).trim() === legacy;

/** Demo-profile value for a legacy-seeded field; customized values pass through. */
const demoIfLegacy = (v: unknown, legacy: string, demo: string): string =>
  isLegacySeed(v, legacy) ? demo : str(v).trim();

const MUNICIPALITY_TYPE_VALUES: MunicipalityType[] = [
  "rural_municipality",
  "municipality",
  "sub_metropolitan",
  "metropolitan",
];

/**
 * Coerce any persisted/cloud payload into a safe MunicipalityProfile.
 * Missing/blank fields fall back to the demo defaults so installs with
 * no block yet render the neutral demo profile. `totalWards` is clamped
 * 1–35 here (same rule as normalizeTotalWards in projects.ts).
 */
export const normalizeMunicipality = (v: unknown): MunicipalityProfile => {
  const o = v && typeof v === "object" ? (v as Record<string, unknown>) : {};
  const d = DEFAULT_MUNICIPALITY;
  const pick = (key: keyof MunicipalityProfile): string => {
    const raw = str(o[key]).trim();
    return raw || String(d[key] ?? "");
  };
  const twRaw = typeof o.totalWards === "number" ? o.totalWards : Number(o.totalWards);
  const totalWards = Number.isFinite(twRaw)
    ? Math.min(35, Math.max(1, Math.round(twRaw)))
    : d.totalWards;
  const typeRaw = str(o.type) as MunicipalityType;
  return {
    /* Legacy seed values (saved by older builds) fall back to the demo
       profile; genuinely customized names/district/address are kept. */
    nameNp: demoIfLegacy(o.nameNp, LEGACY_MUNICIPALITY_NAME_NP, d.nameNp) || d.nameNp,
    nameEn: demoIfLegacy(o.nameEn, LEGACY_MUNICIPALITY_NAME_EN, d.nameEn) || d.nameEn,
    type: MUNICIPALITY_TYPE_VALUES.includes(typeRaw) ? typeRaw : d.type,
    district: demoIfLegacy(o.district, LEGACY_DISTRICT, d.district),
    province: pick("province"),
    address: demoIfLegacy(o.address, LEGACY_ADDRESS, d.address),
    phone: str(o.phone),
    email: str(o.email),
    website: str(o.website),
    /* Emblem/logo are intentionally NOT default-filled (blank = none). */
    coatOfArms: str(o.coatOfArms),
    logo: str(o.logo),
    panNo: str(o.panNo),
    fiscalYear: pick("fiscalYear"),
    totalWards,
    /* Developer credit is intentionally NOT default-filled when the key is
       present-but-blank (a palika may clear it); only a missing key falls
       back to the default. Legacy stored value "Proudly Developed by Sudip"
       is migrated to the full name so existing installs update automatically. */
    developerCredit:
      o.developerCredit === undefined
        ? d.developerCredit
        : str(o.developerCredit).trim() === "Proudly Developed by Sudip"
          ? d.developerCredit
          : str(o.developerCredit),
    appTitleNp: pick("appTitleNp"),
    appTitleEn: pick("appTitleEn"),
  };
};

/** True when a stored payload actually carries a municipality block. */
export const hasMunicipalityBlock = (v: unknown): boolean =>
  !!v && typeof v === "object" && !Array.isArray(v) && Object.keys(v as Record<string, unknown>).length > 0;

/** Palika name in the active UI language (falls back to the other).
 *  The profile is normalized first so a raw stored legacy profile can
 *  never resurrect the old identity on any surface. */
export const municipalityNameFor = (m: MunicipalityProfile | null | undefined, language: "ne" | "en"): string => {
  const p = normalizeMunicipality(m ?? undefined);
  return (language === "ne" ? p.nameNp || p.nameEn : p.nameEn || p.nameNp) || DEFAULT_MUNICIPALITY.nameEn;
};

/** App/system title in the active UI language. */
export const appTitleFor = (m: MunicipalityProfile | null | undefined, language: "ne" | "en"): string => {
  const p = normalizeMunicipality(m ?? undefined);
  return (language === "ne" ? p.appTitleNp || p.appTitleEn : p.appTitleEn || p.appTitleNp) || DEFAULT_MUNICIPALITY.appTitleEn;
};

/** Browser tab title: "{पालिका नाम} | {appTitleNp}". */
export const documentTitleFor = (m: MunicipalityProfile | null | undefined): string => {
  const p = normalizeMunicipality(m ?? undefined);
  const name = p.nameNp || p.nameEn || DEFAULT_MUNICIPALITY.nameNp;
  const title = p.appTitleNp || p.appTitleEn || DEFAULT_MUNICIPALITY.appTitleNp;
  return `${name} | ${title}`;
};

/** District rates heading, e.g. "जिल्ला दररेट — आ.व. ०८३/८४". */
export const districtRatesLabel = (m: MunicipalityProfile | null | undefined): string => {
  const p = normalizeMunicipality(m ?? undefined);
  const fy = (p.fiscalYear || "").trim();
  return fy ? `जिल्ला दररेट — आ.व. ${fy}` : "जिल्ला दररेट";
};

/** Nepali rendering of the seven provinces (for the bilingual letterhead
 *  address line). Unknown values pass through unchanged. */
const provinceNpFor = (province: string): string => {
  const p = (province || "").trim();
  const map: Record<string, string> = {
    "Koshi Province": "कोशी प्रदेश",
    "Madhesh Province": "मधेश प्रदेश",
    "Bagmati Province": "बागमती प्रदेश",
    "Gandaki Province": "गण्डकी प्रदेश",
    "Lumbini Province": "लुम्बिनी प्रदेश",
    "Karnali Province": "कर्णाली प्रदेश",
    "Sudurpashchim Province": "सुदूरपश्चिम प्रदेश",
  };
  return map[p] || p;
};

/** Drop blank parts and case-insensitive duplicates (keeps first occurrence). */
const dedupeParts = (parts: string[]): string[] => {
  const seen = new Set<string>();
  const out: string[] = [];
  parts.forEach((s) => {
    const t = (s || "").trim();
    const k = t.toLowerCase();
    if (!t || seen.has(k)) return;
    seen.add(k);
    out.push(t);
  });
  return out;
};

/**
 * Executive-office title for a palika profile, by type and language.
 * Used by the login portal header and the letterhead builders so the
 * subtitle always follows the configured profile type.
 */
export const officeTitleFor = (
  m: MunicipalityProfile | null | undefined,
  language: "ne" | "en",
): string => {
  const p = normalizeMunicipality(m ?? undefined);
  if (language === "ne") {
    return p.type === "rural_municipality"
      ? "गाउँकार्यपालिकाको कार्यालय"
      : p.type === "municipality"
        ? "नगर कार्यपालिकाको कार्यालय"
        : p.type === "sub_metropolitan"
          ? "उपमहानगर कार्यपालिकाको कार्यालय"
          : "महानगर कार्यपालिकाको कार्यालय";
  }
  return p.type === "rural_municipality"
    ? "Office of the Rural Municipal Executive"
    : p.type === "municipality"
      ? "Office of the Municipal Executive"
      : p.type === "sub_metropolitan"
        ? "Office of the Sub-Metropolitan Executive"
        : "Office of the Metropolitan Executive";
};

/**
 * Build the official print letterhead text lines from a palika profile.
 * Used to keep the existing letterhead config in sync when the profile
 * changes (logos/enabled flag are preserved from the current letterhead).
 */
export const letterheadLinesFromMunicipality = (
  m: MunicipalityProfile | null | undefined,
): { line1: string; line2: string; line3: string; line4: string } => {
  const p = normalizeMunicipality(m ?? undefined);
  const officeNp =
    p.type === "rural_municipality"
      ? "गाउँकार्यपालिकाको कार्यालय"
      : p.type === "municipality"
        ? "नगर कार्यपालिकाको कार्यालय"
        : p.type === "sub_metropolitan"
          ? "उपमहानगर कार्यपालिकाको कार्यालय"
          : "महानगर कार्यपालिकाको कार्यालय";
  const officeEn =
    p.type === "rural_municipality"
      ? "Office of the Rural Municipal Executive"
      : p.type === "municipality"
        ? "Office of the Municipal Executive"
        : p.type === "sub_metropolitan"
          ? "Office of the Sub-Metropolitan Executive"
          : "Office of the Metropolitan Executive";
  const line1 = [p.nameNp, p.nameEn].filter(Boolean).join(" / ") || DEFAULT_MUNICIPALITY.nameNp;
  const line2 = `${officeNp} / ${officeEn}`;
  const line3Parts = dedupeParts([p.address, p.district, provinceNpFor(p.province), "नेपाल"]);
  const line3 = line3Parts.join(", ") || "नेपाल";
  const line4Parts = [
    p.phone ? `फोन: ${p.phone}` : "",
    p.email || "",
    p.website || "",
    p.panNo ? `PAN: ${p.panNo}` : "",
  ].filter(Boolean);
  return { line1, line2, line3, line4: line4Parts.join(" · ") };
};

/**
 * Structured parts for the dynamic 3-column official A4 letterhead
 * (used when no custom banner image is uploaded):
 *  - Left:  Nepal Government Emblem (coat_of_arms)
 *  - Center (crimson): bilingual municipality name, executive office title,
 *    location — each as separate Nepali / English lines
 *  - Right: municipality logo + province subtitle
 * The center is ALWAYS bilingual (official letterhead exception to the
 * strict execution-mode language rule).
 */
export type LetterheadParts = {
  /** Left emblem image (coat_of_arms) — "" when none. */
  coatOfArms: string;
  /** Right municipality logo image — "" when none. */
  logo: string;
  /** Center line 1 — municipality name (Nepali). */
  nameNp: string;
  /** Center line 1 — municipality name (English). */
  nameEn: string;
  /** Center line 2 — executive office title (Nepali). */
  officeNp: string;
  /** Center line 2 — executive office title (English). */
  officeEn: string;
  /** Center line 3 — location (Nepali parts). */
  locationNp: string;
  /** Center line 3 — location (English parts). */
  locationEn: string;
  /** Right column province subtitle (Nepali). */
  provinceNp: string;
  /** Right column province subtitle (English). */
  provinceEn: string;
  /** Optional contact line (phone · email · website · PAN). */
  contactLine: string;
};

export const letterheadPartsFromMunicipality = (
  m: MunicipalityProfile | null | undefined,
  letterhead?: { leftLogo?: string; rightLogo?: string } | null,
): LetterheadParts => {
  const p = normalizeMunicipality(m ?? undefined);
  const officeNp =
    p.type === "rural_municipality"
      ? "गाउँकार्यपालिकाको कार्यालय"
      : p.type === "municipality"
        ? "नगर कार्यपालिकाको कार्यालय"
        : p.type === "sub_metropolitan"
          ? "उपमहानगर कार्यपालिकाको कार्यालय"
          : "महानगर कार्यपालिकाको कार्यालय";
  const officeEn =
    p.type === "rural_municipality"
      ? "Office of the Rural Municipal Executive"
      : p.type === "municipality"
        ? "Office of the Municipal Executive"
        : p.type === "sub_metropolitan"
          ? "Office of the Sub-Metropolitan Executive"
          : "Office of the Metropolitan Executive";
  const provinceNp = (p.province || "").trim() ? `${provinceNpFor(p.province)}, नेपाल` : "नेपाल";
  const provinceEn = (p.province || "").trim()
    ? `${p.province.trim().toUpperCase()}, NEPAL`
    : "NEPAL";
  const locationNp = dedupeParts([p.address, p.district, provinceNpFor(p.province), "नेपाल"]).join(", ");
  const locationEn = dedupeParts([p.address, p.district ? `${p.district} District` : "", p.province, "Nepal"]).join(", ");
  const contactLine = [
    p.phone ? `फोन: ${p.phone}` : "",
    p.email || "",
    p.website || "",
    p.panNo ? `PAN: ${p.panNo}` : "",
  ]
    .filter(Boolean)
    .join(" · ");
  return {
    coatOfArms: (p.coatOfArms || "").trim() || (letterhead?.leftLogo || "").trim(),
    logo: (p.logo || "").trim() || (letterhead?.rightLogo || "").trim(),
    nameNp: (p.nameNp || "").trim() || DEFAULT_MUNICIPALITY.nameNp,
    nameEn: (p.nameEn || "").trim() || DEFAULT_MUNICIPALITY.nameEn,
    officeNp,
    officeEn,
    locationNp: locationNp || "नेपाल",
    locationEn: locationEn || "Nepal",
    provinceNp,
    provinceEn,
    contactLine,
  };
};

/**
 * Long-form fiscal year for project records, e.g. profile "083/84" →
 * "2083/084". Falls back to the demo default when the profile has none.
 */
export const fiscalYearLongFor = (m: MunicipalityProfile | null | undefined): string => {
  const p = normalizeMunicipality(m ?? undefined);
  const fy = (p.fiscalYear || "").trim() || DEFAULT_MUNICIPALITY.fiscalYear;
  return /^\d{3}\/\d{2}$/.test(fy) ? `20${fy}` : fy;
};

/** Upper-case initials of the municipality name (e.g. "Demo Rural
 *  Municipality" → "DRM"); falls back to "RM" for the demo profile. */
const municipalityInitials = (m: MunicipalityProfile | null | undefined): string => {
  const p = normalizeMunicipality(m ?? undefined);
  const words = (p.nameEn || "").trim().split(/\s+/).filter(Boolean);
  const initials = words.map((w) => w[0]?.toUpperCase() ?? "").join("");
  return initials || "RM";
};

/**
 * Agreement-number input placeholder, e.g. "e.g. DRM/2083/084/12".
 * Built from the profile's name initials + fiscal year so a new palika
 * never sees another palika's example. Screen-only hint — never printed.
 */
export const agreementPlaceholderFor = (m: MunicipalityProfile | null | undefined): string =>
  `e.g. ${municipalityInitials(m)}/${fiscalYearLongFor(m)}/12`;

/**
 * Contract-ID input placeholder, e.g. "DRM/WORKS/NCB/…".
 * The middle code is the district's first three letters (upper-case)
 * when a district is set. Screen-only hint — never printed.
 */
export const contractPlaceholderFor = (m: MunicipalityProfile | null | undefined): string => {
  const p = normalizeMunicipality(m ?? undefined);
  const districtCode = (p.district || "").replace(/[^a-zA-Z]/g, "").slice(0, 3).toUpperCase();
  const prefix = municipalityInitials(m);
  return districtCode ? `${prefix}/${districtCode}/WORKS/NCB/…` : `${prefix}/WORKS/NCB/…`;
};

/**
 * Normalize a per-project `project.municipality` / `project.title` /
 * `project.officeName` / `project.officeAddress` string: the exact legacy
 * seed values become the demo equivalents, everything else (including
 * blank) passes through unchanged. Used by the workspace normalizer so
 * stored projects never resurrect the old identity.
 */
export const demoProjectStrings = (
  municipality: unknown,
  title: unknown,
  officeName?: unknown,
  officeAddress?: unknown,
): { municipality: string; title: string; officeName: string; officeAddress: string } => {
  const m = str(municipality).trim();
  const t = str(title).trim();
  const on = str(officeName).trim();
  const oa = str(officeAddress).trim();
  return {
    municipality: m === LEGACY_MUNICIPALITY_NAME_EN ? DEFAULT_MUNICIPALITY.nameEn : m,
    title:
      t === LEGACY_WORKBOOK_TITLE || t === LEGACY_WORKBOOK_TITLE_SHORT
        ? `${DEFAULT_MUNICIPALITY.nameEn} Cost Estimate & Rate Analysis System`
        : t,
    officeName:
      on === LEGACY_MUNICIPALITY_NAME_EN || on === LEGACY_MUNICIPALITY_NAME_NP
        ? DEFAULT_MUNICIPALITY.nameEn
        : on,
    officeAddress: oa === LEGACY_ADDRESS ? DEFAULT_MUNICIPALITY.address : oa,
  };
};

/**
 * Normalize stored letterhead identity lines: the exact legacy seed lines
 * become the demo lines (matching `DEFAULT_LETTERHEAD`); customized lines,
 * logos, banner and the enabled flag are preserved verbatim. Used by
 * `normalizeLetterhead` so a stored Golanjor letterhead renders as Demo.
 */
export const demoLetterheadLines = (lh: {
  line1: string;
  line2: string;
  line3: string;
}): { line1: string; line2: string; line3: string } => ({
  line1:
    lh.line1.trim() === LEGACY_LETTERHEAD_LINE1 || lh.line1.trim() === LEGACY_MUNICIPALITY_NAME_NP
      ? "नमूना गाउँपालिका / Demo Rural Municipality"
      : lh.line1,
  line2:
    lh.line2.trim() === LEGACY_LETTERHEAD_LINE2 || lh.line2.trim() === "गाउँ कार्यपालिकाको कार्यालय"
      ? "गाउँकार्यपालिकाको कार्यालय / Office of the Rural Municipal Executive"
      : lh.line2,
  line3:
    lh.line3.trim() === LEGACY_LETTERHEAD_LINE3 || lh.line3.trim() === LEGACY_ADDRESS
      ? "बागमती प्रदेश, नेपाल"
      : lh.line3,
});

/** Short filesystem-safe slug of the palika name (for export filenames). */
export const municipalitySlug = (m: MunicipalityProfile | null | undefined): string => {
  const p = normalizeMunicipality(m ?? undefined);
  const raw = (p.nameEn || p.nameNp || "").trim().toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "");
  return raw || "municipality";
};
