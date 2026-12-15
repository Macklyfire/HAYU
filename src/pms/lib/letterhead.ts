import { demoLetterheadLines } from "@/pms/lib/municipality";

/* ------------------------------------------------------------------ */
/* Official Print Letterhead (आधिकारिक लेटरप्याड)                       */
/*                                                                     */
/* Global settings shared across every project: master switch, two    */
/* logos (National Emblem left / Municipality logo right, stored as   */
/* Base64 data URLs) and four editable center office-text lines.      */
/* Persisted in localStorage (inside the portfolio globalData) and    */
/* synced to Supabase `master_settings` (norms.letterhead) so every   */
/* staff device prints the identical official header.                 */
/* ------------------------------------------------------------------ */

export type LetterheadSettings = {
  /** Master switch — when false the letterhead never prints. */
  enabled: boolean;
  /**
   * Optional full-width scanned/designed letterhead banner image
   * (master_settings.letterhead.bannerImage). When set, it renders cleanly
   * at full width at the top of every A4 page INSTEAD of the structured
   * 3-column dynamic letterhead. "" = none (dynamic letterhead is used).
   */
  bannerImage: string;
  /** Left logo (National Emblem / coat_of_arms) as a Base64 data URL ("" = none). */
  leftLogo: string;
  /** Right logo (Municipality logo) as a Base64 data URL ("" = none). */
  rightLogo: string;
  /** Line 1 — Office / Municipality Name. */
  line1: string;
  /** Line 2 — Executive / Department Subtitle. */
  line2: string;
  /** Line 3 — Address & Province. */
  line3: string;
  /** Line 4 — Optional contact / email / slogan (smaller text). */
  line4: string;
};

/**
 * Brand-new workbooks start with the neutral demo letterhead text.
 * (Fallback default only — the Palika Profile in Settings is the live
 * source; see `letterheadLinesFromMunicipality` in `@/pms/lib/municipality`
 * usage in Index.tsx, which keeps these lines in sync with the profile.)
 */
export const DEFAULT_LETTERHEAD: LetterheadSettings = {
  enabled: true,
  bannerImage: "",
  leftLogo: "",
  rightLogo: "",
  line1: "नमूना गाउँपालिका / Demo Rural Municipality",
  line2: "गाउँकार्यपालिकाको कार्यालय / Office of the Rural Municipal Executive",
  line3: "बागमती प्रदेश, नेपाल",
  line4: "",
};

const str = (v: unknown): string => (typeof v === "string" ? v : "");

/** Coerce any persisted/cloud payload into a safe LetterheadSettings.
 *  Legacy seed identity lines (saved by older builds) are mapped to the
 *  demo lines; customized lines, logos, banner and enabled are preserved. */
export const normalizeLetterhead = (v: unknown): LetterheadSettings => {
  const o = v && typeof v === "object" ? (v as Record<string, unknown>) : {};
  const lines = demoLetterheadLines({
    line1: str(o.line1),
    line2: str(o.line2),
    line3: str(o.line3),
  });
  return {
    enabled: o.enabled === false ? false : true,
    bannerImage: str(o.bannerImage),
    leftLogo: str(o.leftLogo),
    rightLogo: str(o.rightLogo),
    line1: lines.line1,
    line2: lines.line2,
    line3: lines.line3,
    line4: str(o.line4),
  };
};

/** True when at least one logo or text line is set. */
export const hasLetterheadContent = (l: LetterheadSettings | null | undefined): boolean => {
  if (!l || typeof l !== "object") return false;
  const s = (v: unknown): string => (typeof v === "string" ? v : "");
  return (
    !!s(l.bannerImage) ||
    !!s(l.leftLogo) ||
    !!s(l.rightLogo) ||
    !!s(l.line1).trim() ||
    !!s(l.line2).trim() ||
    !!s(l.line3).trim() ||
    !!s(l.line4).trim()
  );
};

/** True when the letterhead should actually render on a printout. */
export const isLetterheadActive = (l: LetterheadSettings | null | undefined): boolean =>
  !!l && l.enabled !== false && hasLetterheadContent(l);

/** Accepted logo file types (PNG / JPG / SVG). */
export const LETTERHEAD_LOGO_ACCEPT = "image/png,image/jpeg,image/svg+xml,.png,.jpg,.jpeg,.svg";
export const LETTERHEAD_LOGO_MAX_BYTES = 5 * 1024 * 1024;

/** Full-width letterhead banner uploads may be larger (scanned letterheads). */
export const LETTERHEAD_BANNER_MAX_BYTES = 10 * 1024 * 1024;
/** Longest-side cap (px) when compressing an uploaded banner image. */
export const LETTERHEAD_BANNER_MAX_DIMENSION = 1600;

export const isAcceptedLogoFile = (file: File): boolean =>
  /^image\/(png|jpe?g|svg\+xml)$/i.test(file.type) || /\.(png|jpe?g|svg)$/i.test(file.name);

/**
 * Convert an uploaded logo file into a compact Base64 data URL so it
 * persists cleanly in localStorage + Supabase `master_settings`.
 * - SVG: stored as-is (vector — prints crisply at any size, and an
 *   <img> SVG can never run scripts).
 * - PNG/JPG: drawn to a canvas capped at 512px on the longest side
 *   (aspect ratio preserved — never distorted) and encoded as PNG;
 *   falls back to JPEG when the PNG would be too large to store.
 */
export const resizeImageToDataUrl = async (file: File, maxSize = 512): Promise<string> => {
  const isSvg = /svg/i.test(file.type) || /\.svg$/i.test(file.name);
  if (isSvg) {
    return await new Promise<string>((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = () => resolve(String(reader.result || ""));
      reader.onerror = () => reject(new Error("Could not read the logo file."));
      reader.readAsDataURL(file);
    });
  }
  const url = URL.createObjectURL(file);
  try {
    const img = await new Promise<HTMLImageElement>((resolve, reject) => {
      const el = new Image();
      el.onload = () => resolve(el);
      el.onerror = () => reject(new Error("Could not read the logo image."));
      el.src = url;
    });
    const naturalW = img.naturalWidth || 1;
    const naturalH = img.naturalHeight || 1;
    const scale = Math.min(1, maxSize / Math.max(naturalW, naturalH));
    const w = Math.max(1, Math.round(naturalW * scale));
    const h = Math.max(1, Math.round(naturalH * scale));
    const canvas = document.createElement("canvas");
    canvas.width = w;
    canvas.height = h;
    const ctx = canvas.getContext("2d");
    if (!ctx) throw new Error("Canvas is unavailable.");
    ctx.drawImage(img, 0, 0, w, h);
    let dataUrl = canvas.toDataURL("image/png");
    if (dataUrl.length > 600_000) dataUrl = canvas.toDataURL("image/jpeg", 0.85);
    return dataUrl;
  } finally {
    URL.revokeObjectURL(url);
  }
};
