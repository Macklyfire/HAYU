/* ------------------------------------------------------------------ */
/* Digital Signature processor + Storage upload                        */
/*                                                                     */
/* Ultra-lightweight pipeline (~5–12 KB per signature):                */
/*  1. Resize the uploaded image to max 600px × 200px on a Canvas.     */
/*  2. Auto-remove the white/near-white paper background               */
/*     (R > 210 && G > 210 && B > 210 → alpha = 0), feather near-white */
/*     edges into transparency and deepen ink contrast so the result   */
/*     prints like real pen ink with zero white-box artifacts.         */
/*  3. Trim fully-transparent borders and export an optimized PNG.     */
/*                                                                     */
/* The PNG is uploaded to the existing `project-media` bucket at       */
/* `signatures/<user_id>/signature-<timestamp>.png` with upsert:true   */
/* — replacing a signature overwrites the old file and wastes zero     */
/* extra storage. Only the public URL is stored                        */
/* (user_profiles.signature_url).                                      */
/* ------------------------------------------------------------------ */

import { supabase, isSupabaseConfigured } from "@/lib/supabase";
import { PROJECT_MEDIA_BUCKET } from "@/lib/imageCompressor";

/** Max signature canvas width (px). */
export const SIGNATURE_MAX_WIDTH = 600;
/** Max signature canvas height (px). */
export const SIGNATURE_MAX_HEIGHT = 200;
/** Storage folder inside the `project-media` bucket. */
export const SIGNATURE_FOLDER = "signatures";
/** Accepted file types for the signature picker. */
export const SIGNATURE_ACCEPT = "image/*";

/** Check if a URL is a legacy Base64 data URL (data:image/...). */
export const isLegacyBase64Signature = (url: string | null | undefined): boolean =>
  typeof url === "string" && url.trim().startsWith("data:image/");

/**
 * True when Auto E-Sign is active for the current print job. The mode is
 * stamped on <body data-sign-mode> by Index.tsx ("auto" | "manual");
 * anything other than an explicit "manual" counts as auto so signature
 * blocks rendered outside the workspace still behave sensibly.
 */
export const isAutoSignMode = (): boolean =>
  typeof document === "undefined" || document.body?.dataset?.signMode !== "manual";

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

const canvasToBlob = (canvas: HTMLCanvasElement): Promise<Blob> =>
  new Promise((resolve, reject) => {
    canvas.toBlob(
      (blob) => (blob ? resolve(blob) : reject(new Error("Signature encoding failed."))),
      "image/png",
      1,
    );
  });

/**
 * Process a signature photo/scan into an ultra-light transparent PNG:
 * resize to max 600×200, remove the white paper background, enhance ink
 * contrast, trim transparent borders, export PNG (~5–12 KB).
 */
export const processSignatureImage = async (file: File): Promise<Blob> => {
  const img = await loadImage(file);
  const naturalW = img.naturalWidth || 1;
  const naturalH = img.naturalHeight || 1;
  const scale = Math.min(1, SIGNATURE_MAX_WIDTH / naturalW, SIGNATURE_MAX_HEIGHT / naturalH);
  const w = Math.max(1, Math.round(naturalW * scale));
  const h = Math.max(1, Math.round(naturalH * scale));

  const canvas = document.createElement("canvas");
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext("2d");
  if (!ctx) throw new Error("Canvas is unavailable.");
  /* High-quality smoothing keeps thin pen strokes bold when a large
     photo is downscaled straight to 300px (avoids faint/grey ink). */
  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = "high";
  ctx.drawImage(img, 0, 0, w, h);

  const imageData = ctx.getImageData(0, 0, w, h);
  const d = imageData.data;
  for (let i = 0; i < d.length; i += 4) {
    const r = d[i];
    const g = d[i + 1];
    const b = d[i + 2];
    let a = d[i + 3];
    if (a === 0) continue;
    /* White / near-white paper background → fully transparent. */
    if (r > 210 && g > 210 && b > 210) {
      d[i + 3] = 0;
      continue;
    }
    const lum = 0.299 * r + 0.587 * g + 0.114 * b;
    /* Ink contrast enhancement: deepen pen strokes so they print crisp. */
    if (lum < 200) {
      d[i] = Math.round(r * 0.74);
      d[i + 1] = Math.round(g * 0.74);
      d[i + 2] = Math.round(b * 0.74);
    }
    /* Feather near-white edges (170 < lum ≤ 210) into transparency so no
       white halo/box survives around the strokes. */
    if (lum > 170) {
      a = Math.round(a * Math.max(0, (210 - lum) / 40));
      d[i + 3] = a;
    }
  }
  ctx.putImageData(imageData, 0, 0);

  /* Trim fully-transparent borders — smaller PNG, tighter print crop. */
  let minX = w;
  let minY = h;
  let maxX = -1;
  let maxY = -1;
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      if (d[(y * w + x) * 4 + 3] > 8) {
        if (x < minX) minX = x;
        if (x > maxX) maxX = x;
        if (y < minY) minY = y;
        if (y > maxY) maxY = y;
      }
    }
  }
  let out = canvas;
  if (maxX >= 0 && (minX > 0 || minY > 0 || maxX < w - 1 || maxY < h - 1)) {
    const cw = maxX - minX + 1;
    const ch = maxY - minY + 1;
    const crop = document.createElement("canvas");
    crop.width = cw;
    crop.height = ch;
    const cropCtx = crop.getContext("2d");
    if (cropCtx) {
      cropCtx.drawImage(canvas, minX, minY, cw, ch, 0, 0, cw, ch);
      out = crop;
    }
  }

  let blob = await canvasToBlob(out);
  /* Size guard: shrink until comfortably small (target ~5–12 KB). */
  let guard = 0;
  while (blob.size > 16 * 1024 && out.width > 80 && guard < 5) {
    const nw = Math.max(1, Math.round(out.width * 0.8));
    const nh = Math.max(1, Math.round(out.height * 0.8));
    const small = document.createElement("canvas");
    small.width = nw;
    small.height = nh;
    const smallCtx = small.getContext("2d");
    if (!smallCtx) break;
    smallCtx.imageSmoothingEnabled = true;
    smallCtx.imageSmoothingQuality = "high";
    smallCtx.drawImage(out, 0, 0, nw, nh);
    out = small;
    blob = await canvasToBlob(out);
    guard += 1;
  }
  return blob;
};

/** Fixed Storage path for a user's signature with timestamp (upsert overwrites in place). */
export const signatureStoragePath = (userId: string): string =>
  `${SIGNATURE_FOLDER}/${userId}/signature-${Date.now()}.png`;

export type SignatureUploadResult = {
  /** Public URL (cache-busted with ?v=<ts> so replacements show instantly). */
  url: string;
  /** Processed PNG size in bytes (for the size badge). */
  sizeBytes: number;
};

/**
 * Convert a legacy Base64 `data:image/...` signature URL to a Storage URL.
 * Uploads the decoded PNG to `project-media/signatures/<userId>/signature-<ts>.png`
 * and returns the new public Storage URL (or null if conversion fails).
 */
export const convertLegacyBase64Signature = async (
  userId: string,
  base64Url: string,
): Promise<string | null> => {
  if (!supabase || !isSupabaseConfigured) return null;
  try {
    // Expect data:image/png;base64,<data> or data:image/jpeg;base64,<data>
    const match = base64Url.match(/^data:image\/(png|jpeg);base64,(.+)$/i);
    if (!match) return null;
    const mime = `image/${match[1].toLowerCase()}`;
    const b64 = match[2];
    const binary = atob(b64);
    const bytes = new Uint8Array(binary.length);
    for (let i = 0; i < binary.length; i++) bytes[i] = binary.charCodeAt(i);
    const blob = new Blob([bytes], { type: mime });
    // Process through the same pipeline (resize, remove background, etc.)
    const processedBlob = await processSignatureImage(
      new File([blob], "legacy-signature.png", { type: mime }),
    );
    const path = signatureStoragePath(userId);
    const { error } = await supabase.storage
      .from(PROJECT_MEDIA_BUCKET)
      .upload(path, processedBlob, {
        contentType: "image/png",
        cacheControl: "3600",
        upsert: true,
      });
    if (error) throw new Error(error.message || "Legacy signature conversion failed.");
    const { data } = supabase.storage.from(PROJECT_MEDIA_BUCKET).getPublicUrl(path);
    const base = data?.publicUrl || "";
    if (!base) return null;
    return `${base}?v=${Date.now()}`;
  } catch {
    return null;
  }
};

/**
 * Process + upload a user's signature to `project-media/signatures/<id>.png`
 * (upsert:true — replacing overwrites the old file, zero wasted storage).
 * Throws when Supabase is not configured or the upload fails.
 */
export const uploadUserSignature = async (
  userId: string,
  file: File,
): Promise<SignatureUploadResult> => {
  if (!supabase || !isSupabaseConfigured) {
    throw new Error("Supabase is not configured.");
  }
  const blob = await processSignatureImage(file);
  const path = signatureStoragePath(userId);
  const { error } = await supabase.storage
    .from(PROJECT_MEDIA_BUCKET)
    .upload(path, blob, {
      contentType: "image/png",
      cacheControl: "3600",
      upsert: true,
    });
  if (error) throw new Error(error.message || "Signature upload failed.");
  const { data } = supabase.storage.from(PROJECT_MEDIA_BUCKET).getPublicUrl(path);
  const base = data?.publicUrl || "";
  if (!base) throw new Error("Could not get the signature URL.");
  return { url: `${base}?v=${Date.now()}`, sizeBytes: blob.size };
};

/**
 * Best-effort removal of the signature object from Storage. The caller
 * still clears `user_profiles.signature_url` even if this fails — the
 * fixed path is overwritten on the next upload anyway.
 */
export const removeUserSignature = async (userId: string): Promise<void> => {
  if (!supabase || !isSupabaseConfigured) return;
  try {
    await supabase.storage.from(PROJECT_MEDIA_BUCKET).remove([signatureStoragePath(userId)]);
  } catch {
    /* best effort — DB column is the source of truth */
  }
};
