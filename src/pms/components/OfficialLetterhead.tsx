import { isLetterheadActive, normalizeLetterhead, type LetterheadSettings } from "@/pms/lib/letterhead";
import { useMasterSettings } from "@/pms/context/MasterSettingsContext";
import {
  letterheadPartsFromMunicipality,
  normalizeMunicipality,
  type MunicipalityProfile,
} from "@/pms/lib/municipality";

type Props = {
  letterhead?: LetterheadSettings | null;
  /** Palika profile (master_settings.municipality) — drives the dynamic
   *  3-column letterhead when no custom banner image is uploaded. */
  municipality?: MunicipalityProfile | null;
  /** "print" = hidden on screen, shown only under @media print (default).
   *  "preview" = always visible (Settings live mini-preview). */
  variant?: "print" | "preview";
};

/**
 * Official Government of Nepal / Local Government letterhead for A4 prints.
 *
 * Priority:
 *  1. Custom banner image (`master_settings.letterhead.bannerImage`) —
 *     rendered cleanly at full width at the top of the page.
 *  2. Structured 3-column dynamic letterhead populated from
 *     `master_settings.municipality` (crisp grid `75px 1fr 75px`,
 *     `align-items: center`, `border-bottom: 2px solid #b91c1c`):
 *       Left   — Nepal Government Emblem (coat_of_arms, max-height 62px)
 *       Center — 5 centered crimson lines: Nepali municipality name,
 *                English municipality name, Nepali executive office,
 *                English executive office, bilingual address
 *       Right  — municipality logo (max-height 60px) + province caption
 *  3. Legacy editable lines (line1–line4) when no municipality profile is
 *     supplied (backwards compatibility for older callers).
 *
 * The center is ALWAYS bilingual — the official letterhead is the single
 * exception to the strict execution-mode language rule (Tender = pure
 * English / UC = pure Nepali everywhere else).
 *
 * Renders nothing when the letterhead is disabled. Logos/banners are
 * Base64 data URLs or public URLs, so printing works offline/online.
 */
/** Municipality profile from MasterSettingsContext — used when this
 *  component's usage sits on a giant single-line JSX block where the
 *  `municipality` prop cannot be passed. Returns null outside a provider
 *  (e.g. the personal website) so legacy lines still render. */
const useMunicipalityFromContext = (): MunicipalityProfile | null => {
  let settings: ReturnType<typeof useMasterSettings> | null = null;
  try {
    // eslint-disable-next-line react-hooks/rules-of-hooks
    settings = useMasterSettings();
  } catch {
    settings = null;
  }
  return settings?.municipality ?? null;
};

/**
 * Line 5 (address) — ONE bilingual line, e.g.
 * `बागमती प्रदेश, नेपाल (Bagmati Province, Nepal)`.
 * `locationNp`/`locationEn` are built from the same profile fields, so
 * parts that already appear in the Nepali half (e.g. a Latin-script
 * address stored in `address`) are de-duplicated instead of printing
 * twice. When the Nepali half already contains the English half (or
 * there is no Nepali half), a single clean line prints.
 */
const bilingualAddressLine = (locationNp: string, locationEn: string): string => {
  const np = (locationNp || "").trim();
  const en = (locationEn || "").trim();
  if (!np) return en;
  if (!en || en === np) return np;
  if (np.toLowerCase().includes(en.toLowerCase())) return np;
  /* Drop English parts already present verbatim in the Nepali half
     (e.g. a Latin-script address repeated in both halves). */
  const enParts = en
    .split(",")
    .map((s) => s.trim())
    .filter((s) => s && !np.toLowerCase().includes(s.toLowerCase()));
  if (!enParts.length) return np;
  return `${np} (${enParts.join(", ")})`;
};

export default function OfficialLetterhead({ letterhead, municipality, variant = "print" }: Props) {
  const contextMunicipality = useMunicipalityFromContext();
  if (!isLetterheadActive(letterhead)) return null;
  const lh = normalizeLetterhead(letterhead);
  const muni = municipality ? normalizeMunicipality(municipality) : contextMunicipality ? normalizeMunicipality(contextMunicipality) : null;
  const cls = variant === "preview" ? "official-letterhead official-letterhead-preview" : "official-letterhead";

  /* 1) Custom full-width banner image (scanned/designed letterhead). */
  if (lh.bannerImage.trim()) {
    return (
      <div className={`${cls} official-letterhead-banner-wrap`} aria-hidden={variant === "print" ? true : undefined}>
        <img className="official-letterhead-banner" src={lh.bannerImage} alt="" />
      </div>
    );
  }

  /* 2) Dynamic 3-column letterhead from the municipality profile. */
  if (muni) {
    const p = letterheadPartsFromMunicipality(muni, lh);
    const addressLine = bilingualAddressLine(p.locationNp, p.locationEn);
    /* Right-column caption: `बागमती प्रदेश, नेपाल / BAGMATI PROVINCE, NEPAL`
       (single 9px line) — the demo default province. Falls back to the
       province parts when the profile carries no province text. */
    const provinceCaption = [p.provinceNp.trim(), p.provinceEn.trim()].filter(Boolean).join(" / ");
    return (
      <div className={`${cls} official-letterhead-dynamic`} aria-hidden={variant === "print" ? true : undefined}>
        <div className="official-letterhead-left">
          {p.coatOfArms ? <img className="official-letterhead-logo official-letterhead-emblem" src={p.coatOfArms} alt="" /> : null}
        </div>
        <div className="official-letterhead-center">
          {p.nameNp.trim() && <div className="official-letterhead-line1">{p.nameNp}</div>}
          {p.nameEn.trim() && <div className="official-letterhead-line1-en">{p.nameEn}</div>}
          {p.officeNp.trim() && <div className="official-letterhead-line2">{p.officeNp}</div>}
          {p.officeEn.trim() && <div className="official-letterhead-line2-en">{p.officeEn}</div>}
          {addressLine && <div className="official-letterhead-line3">{addressLine}</div>}
          {p.contactLine.trim() && <div className="official-letterhead-line4">{p.contactLine}</div>}
          {lh.line4.trim() && lh.line4.trim() !== p.contactLine && (
            <div className="official-letterhead-line4">{lh.line4}</div>
          )}
        </div>
        <div className="official-letterhead-right">
          {p.logo ? <img className="official-letterhead-logo official-letterhead-muni-logo" src={p.logo} alt="" /> : null}
          {provinceCaption && <div className="official-letterhead-province-caption">{provinceCaption}</div>}
        </div>
      </div>
    );
  }

  /* 3) Legacy editable lines (no municipality profile supplied). */
  return (
    <div className={cls} aria-hidden={variant === "print" ? true : undefined}>
      <div className="official-letterhead-left">
        {lh.leftLogo ? <img className="official-letterhead-logo official-letterhead-emblem" src={lh.leftLogo} alt="" /> : null}
      </div>
      <div className="official-letterhead-center">
        {lh.line1.trim() && <div className="official-letterhead-line1">{lh.line1}</div>}
        {lh.line2.trim() && <div className="official-letterhead-line2">{lh.line2}</div>}
        {lh.line3.trim() && <div className="official-letterhead-line3">{lh.line3}</div>}
        {lh.line4.trim() && <div className="official-letterhead-line4">{lh.line4}</div>}
      </div>
      <div className="official-letterhead-right">
        {lh.rightLogo ? <img className="official-letterhead-logo official-letterhead-muni-logo" src={lh.rightLogo} alt="" /> : null}
      </div>
    </div>
  );
}
