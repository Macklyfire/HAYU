import { isLetterheadActive, normalizeLetterhead, type LetterheadSettings } from "@/lib/letterhead";
import {
  letterheadPartsFromMunicipality,
  type MunicipalityProfile,
} from "@/lib/municipality";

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
 *     `master_settings.municipality`:
 *       Left   — Nepal Government Emblem (coat_of_arms)
 *       Center — bilingual municipality name + executive office title +
 *                location (official crimson #b91c1c / text-red-700)
 *       Right  — municipality logo + province subtitle
 *     with a crisp red bottom rule (border-b-2 border-red-700).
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
/** Read the municipality profile stamped on <body> by Index.tsx (same
 *  bridge pattern as executionMode / techspecSignatures) — used when this
 *  component's usage sits on a giant single-line JSX block where the
 *  `municipality` prop cannot be passed. */
const municipalityFromBody = (): MunicipalityProfile | null => {
  if (typeof document === "undefined") return null;
  const raw = document.body?.dataset?.municipalityProfile;
  if (!raw) return null;
  try {
    const parsed = JSON.parse(raw) as MunicipalityProfile;
    return parsed && typeof parsed === "object" ? parsed : null;
  } catch {
    return null;
  }
};

export default function OfficialLetterhead({ letterhead, municipality, variant = "print" }: Props) {
  if (!isLetterheadActive(letterhead)) return null;
  const lh = normalizeLetterhead(letterhead);
  const muni = municipality ?? municipalityFromBody();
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
    return (
      <div className={`${cls} official-letterhead-dynamic`} aria-hidden={variant === "print" ? true : undefined}>
        <div className="official-letterhead-left">
          {p.coatOfArms ? <img className="official-letterhead-logo" src={p.coatOfArms} alt="" /> : null}
        </div>
        <div className="official-letterhead-center">
          {p.nameNp.trim() && <div className="official-letterhead-line1">{p.nameNp}</div>}
          {p.nameEn.trim() && <div className="official-letterhead-line1-en">{p.nameEn}</div>}
          {p.officeNp.trim() && <div className="official-letterhead-line2">{p.officeNp}</div>}
          {p.officeEn.trim() && <div className="official-letterhead-line2-en">{p.officeEn}</div>}
          {p.locationNp.trim() && <div className="official-letterhead-line3">{p.locationNp}</div>}
          {p.locationEn.trim() && <div className="official-letterhead-line3-en">{p.locationEn}</div>}
          {p.contactLine.trim() && <div className="official-letterhead-line4">{p.contactLine}</div>}
          {lh.line4.trim() && lh.line4.trim() !== p.contactLine && (
            <div className="official-letterhead-line4">{lh.line4}</div>
          )}
        </div>
        <div className="official-letterhead-right">
          {p.logo ? <img className="official-letterhead-logo" src={p.logo} alt="" /> : null}
          {p.provinceNp.trim() && <div className="official-letterhead-province">{p.provinceNp}</div>}
          {p.provinceEn.trim() && <div className="official-letterhead-province-en">{p.provinceEn}</div>}
        </div>
      </div>
    );
  }

  /* 3) Legacy editable lines (no municipality profile supplied). */
  return (
    <div className={cls} aria-hidden={variant === "print" ? true : undefined}>
      <div className="official-letterhead-left">
        {lh.leftLogo ? <img className="official-letterhead-logo" src={lh.leftLogo} alt="" /> : null}
      </div>
      <div className="official-letterhead-center">
        {lh.line1.trim() && <div className="official-letterhead-line1">{lh.line1}</div>}
        {lh.line2.trim() && <div className="official-letterhead-line2">{lh.line2}</div>}
        {lh.line3.trim() && <div className="official-letterhead-line3">{lh.line3}</div>}
        {lh.line4.trim() && <div className="official-letterhead-line4">{lh.line4}</div>}
      </div>
      <div className="official-letterhead-right">
        {lh.rightLogo ? <img className="official-letterhead-logo" src={lh.rightLogo} alt="" /> : null}
      </div>
    </div>
  );
}
