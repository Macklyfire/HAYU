/* ------------------------------------------------------------------ */
/* Client-side image compression + Supabase Storage upload             */
/*                                                                     */
/* Large camera photos (4–8 MB from mobile phones) are resized on an   */
/* offscreen <canvas> and re-encoded as WebP (JPEG fallback) so every  */
/* upload lands at roughly 80–180 KB instead of several megabytes.     */
/* Compressed blobs are uploaded to the Supabase Storage bucket        */
/* `project-media` and only the resulting public URL is stored in      */
/* project / letterhead state — never huge Base64 strings in JSONB.    */
/* When offline (or Storage is unavailable) the caller falls back to   */
/* a compressed Base64 data URL so nothing is ever lost.               */
/* ------------------------------------------------------------------ */

import { supabase, isSupabaseConfigured } from "@/lib/supabase";

/** Supabase Storage bucket that holds all compressed project media. */
export const PROJECT_MEDIA_BUCKET = "project-media";

/** Default longest-side cap for project progress photos (px). */
export const PHOTO_MAX_DIMENSION = 1000;
/** Default longest-side cap for letterhead logos (px). */
export const LOGO_MAX_DIMENSION = 400;
/** Default WebP/JPEG quality (0–1) for general project photos. */
export const DEFAULT_IMAGE_QUALITY = 0.72;
/** Portfolio CMS quality — higher fidelity for showcase photos (0–1). */
export const PORTFOLIO_IMAGE_QUALITY = 0.85;
/** Hard size ceiling for compressed uploads (~100 KB). */
export const MAX_IMAGE_BYTES = 100 * 1024;
/** Portfolio CMS target: longest side capped at 1600px, ~150–220 KB JPEG/WebP at quality 0.85. */
export const PORTFOLIO_IMAGE_MAX_WIDTH = 1600;
export const PORTFOLIO_IMAGE_MAX_BYTES = 220 * 1024;

/** Human-readable file size, e.g. "112 KB", "1.4 MB". */
export const formatFileSize = (bytes: number): string => {
  if (!Number.isFinite(bytes) || bytes <= 0) return "0 KB";
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${Math.round(bytes / 1024)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
};

/** Approximate byte size of a Base64 data URL (or plain URL → 0). */
export const dataUrlByteSize = (dataUrl: string): number => {
  if (typeof dataUrl !== "string" || !dataUrl || !dataUrl.startsWith("data:")) return 0;
  const comma = dataUrl.indexOf(",");
  if (comma < 0) return 0;
  const b64 = dataUrl.slice(comma + 1);
  const padding = b64.endsWith("==") ? 2 : b64.endsWith("=") ? 1 : 0;
  return Math.max(0, Math.floor((b64.length * 3) / 4) - padding);
};

/** True when the browser can encode WebP (Chrome/Edge/Firefox/Safari 14+). */
const supportsWebp = (): boolean => {
  try {
    const c = document.createElement("canvas");
    return c.toDataURL("image/webp").startsWith("data:image/webp");
  } catch {
    return false;
  }
};

const loadImage = (file: File): Promise<HTMLImageElement> =>
  new Promise((resolve, reject) => {
    const url = URL.createObjectURL(file);
    const img = new Image();
    img.onload = () => {
      URL.revokeObjectURL(url);
      resolve(img);
    };
    img.onerror = () => {
      URL.revokeObjectURL(url);
      reject(new Error("Could not read the image file."));
    };
    img.src = url;
  });

const canvasToBlob = (canvas: HTMLCanvasElement, type: string, quality: number): Promise<Blob> =>
  new Promise((resolve, reject) => {
    canvas.toBlob(
      (blob) => (blob ? resolve(blob) : reject(new Error("Image encoding failed."))),
      type,
      quality
    );
  });

/**
 * Compress an image file on an offscreen canvas:
 * - longest side capped at `maxWidth` px (aspect ratio preserved,
 *   never upscaled, never distorted),
 * - encoded as `image/webp` at `quality` (falls back to JPEG),
 * - SVG files pass through untouched (vector — already tiny & crisp).
 * Typical result: a 4–8 MB phone photo becomes ~80–180 KB.
 */
export const compressImage = async (
  file: File,
  maxWidth = PHOTO_MAX_DIMENSION,
  quality = DEFAULT_IMAGE_QUALITY,
  maxBytes = MAX_IMAGE_BYTES
): Promise<Blob> => {
  const isSvg = /svg/i.test(file.type) || /\.svg$/i.test(file.name);
  if (isSvg) return file.slice(0, file.size, "image/svg+xml");

  const img = await loadImage(file);
  const naturalW = img.naturalWidth || 1;
  const naturalH = img.naturalHeight || 1;
  const scale = Math.min(1, maxWidth / Math.max(naturalW, naturalH));
  const w = Math.max(1, Math.round(naturalW * scale));
  const h = Math.max(1, Math.round(naturalH * scale));

  const canvas = document.createElement("canvas");
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext("2d");
  if (!ctx) throw new Error("Canvas is unavailable.");
  ctx.drawImage(img, 0, 0, w, h);

  const preferred = supportsWebp() ? "image/webp" : "image/jpeg";
  const encode = async (type: string, q: number): Promise<Blob> => {
    try {
      return await canvasToBlob(canvas, type, q);
    } catch {
      return canvasToBlob(canvas, "image/jpeg", q);
    }
  };
  let blob = await encode(preferred, quality);
  /* Size ceiling: step quality down, then shrink the canvas, until the
     blob fits. A dimension cap alone does not guarantee the byte size
     for noisy photos. */
  let q = quality;
  let guard = 0;
  while (blob.size > maxBytes && q > 0.3 && guard < 6) {
    q = Math.max(0.3, q - 0.12);
    blob = await encode(preferred, q);
    guard += 1;
  }
  guard = 0;
  while (blob.size > maxBytes && canvas.width > 200 && guard < 6) {
    canvas.width = Math.max(1, Math.round(canvas.width * 0.8));
    canvas.height = Math.max(1, Math.round(canvas.height * 0.8));
    const ctx2 = canvas.getContext("2d");
    if (!ctx2) break;
    ctx2.drawImage(img, 0, 0, canvas.width, canvas.height);
    blob = await encode(preferred, q);
    guard += 1;
  }
  return blob;
};

/** Read a Blob as a Base64 data URL (offline fallback storage format). */
export const blobToDataUrl = (blob: Blob): Promise<string> =>
  new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result || ""));
    reader.onerror = () => reject(new Error("Could not read the compressed image."));
    reader.readAsDataURL(blob);
  });

/** Sanitize a file name for use as a Storage object key segment. */
const safeName = (name: string): string =>
  name
    .toLowerCase()
    .replace(/\.[^.]+$/, "")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 40) || "image";

/** File extension for a compressed blob's MIME type. */
const extForType = (type: string): string =>
  type.includes("webp") ? "webp" : type.includes("png") ? "png" : type.includes("svg") ? "svg" : "jpg";

/**
 * Upload a compressed blob to the `project-media` Storage bucket and
 * return its public URL. Returns null when Supabase is not configured,
 * the user is signed out, or the upload fails — callers then fall back
 * to a compressed Base64 data URL.
 */
export const uploadToProjectMedia = async (
  blob: Blob,
  folder: string,
  baseName: string
): Promise<string | null> => {
  if (!supabase || !isSupabaseConfigured) return null;
  try {
    const { data: sessionData } = await supabase.auth.getSession();
    if (!sessionData?.session?.user) return null;
    const stamp = `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
    const filePath = `${folder}/${safeName(baseName)}-${stamp}.${extForType(blob.type)}`;
    const { error } = await supabase.storage
      .from(PROJECT_MEDIA_BUCKET)
      .upload(filePath, blob, {
        contentType: blob.type || "image/webp",
        cacheControl: "3600",
        upsert: true,
      });
    if (error) return null;
    const { data } = supabase.storage.from(PROJECT_MEDIA_BUCKET).getPublicUrl(filePath);
    return data?.publicUrl || null;
  } catch {
    return null;
  }
};

export type CompressedUploadResult = {
  /** Storage public URL when online, otherwise a compressed Base64 data URL. */
  src: string;
  /** True when the image was uploaded to Supabase Storage. */
  uploaded: boolean;
  /** Compressed size in bytes (for the size badge). */
  sizeBytes: number;
};

/**
 * One-call pipeline used by every photo/logo upload:
 * compress → try Storage upload → fall back to compressed Base64.
 * `folder`/`baseName` build the Storage path, e.g.
 * ("projects/<projectId>/photos", "pre-project").
 */
export const compressAndUploadImage = async (
  file: File,
  opts: { maxWidth?: number; quality?: number; maxBytes?: number; folder: string; baseName: string }
): Promise<CompressedUploadResult> => {
  const blob = await compressImage(file, opts.maxWidth, opts.quality, opts.maxBytes);
  const publicUrl = await uploadToProjectMedia(blob, opts.folder, opts.baseName);
  if (publicUrl) return { src: publicUrl, uploaded: true, sizeBytes: blob.size };
  const dataUrl = await blobToDataUrl(blob);
  return { src: dataUrl, uploaded: false, sizeBytes: blob.size };
};

/**
 * Portfolio CMS pipeline: compress a high-res phone/camera photo on a
 * Canvas (longest side ≤ 1600px, JPEG/WebP ~150–220 KB at quality 0.85) and upload it
 * straight to the `project-media` bucket under `portfolio/`. The
 * returned `src` is the Storage public URL (or a compressed data URL
 * when offline) — ready to save into `master_settings.portfolio_cms`.
 */
export const compressAndUploadPortfolioImage = async (
  file: File,
  baseName: string
): Promise<CompressedUploadResult> => {
  const blob = await compressImage(
    file,
    PORTFOLIO_IMAGE_MAX_WIDTH,
    PORTFOLIO_IMAGE_QUALITY,
    PORTFOLIO_IMAGE_MAX_BYTES
  );
  const publicUrl = await uploadToProjectMedia(blob, "portfolio", baseName);
  if (publicUrl) return { src: publicUrl, uploaded: true, sizeBytes: blob.size };
  const dataUrl = await blobToDataUrl(blob);
  return { src: dataUrl, uploaded: false, sizeBytes: blob.size };
};
