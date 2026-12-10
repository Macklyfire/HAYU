import { isLetterheadActive, normalizeLetterhead, type LetterheadSettings } from "@/lib/letterhead";

type Props = {
  letterhead?: LetterheadSettings | null;
  /** "print" = hidden on screen, shown only under @media print (default).
   *  "preview" = always visible (Settings live mini-preview). */
  variant?: "print" | "preview";
};

/**
 * Official Nepali Government / Municipal letterhead — classic 3-column
 * header rendered at the very top of every A4 printout:
 *   Left  (w-20)  — National Emblem logo (max-h-16, object-contain)
 *   Center (flex-1, text-center) — Lines 1–4 office text
 *   Right (w-20, justify-end) — Municipality logo (max-h-16, object-contain)
 * Renders nothing unless the letterhead is enabled AND has content.
 * Logos are Base64 data URLs, so printing works offline/online reliably.
 */
export default function OfficialLetterhead({ letterhead, variant = "print" }: Props) {
  if (!isLetterheadActive(letterhead)) return null;
  const lh = normalizeLetterhead(letterhead);
  const cls = variant === "preview" ? "official-letterhead official-letterhead-preview" : "official-letterhead";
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
