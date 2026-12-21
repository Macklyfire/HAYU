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
/* Store only the private object path in user_profiles.signature_url. */

import { supabase, isSupabaseConfigured } from "@/lib/supabase";

const SIGNATURE_BUCKET = "staff-signatures";

/** Max signature canvas width (px). */
export const SIGNATURE_MAX_WIDTH = 600;
/** Max signature canvas height (px). */
export const SIGNATURE_MAX_HEIGHT = 200;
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

export const signatureStoragePath = (userId: string): string => `signatures/${userId}.png`;

export const isPrivateSignaturePath = (path: string | null | undefined): path is string =>
  typeof path === "string" && /^signatures\/[\da-f]{8}(?:-[\da-f]{4}){3}-[\da-f]{12}\.png$/i.test(path);

export async function signStaffSignature(path: string): Promise<string | null> {
  if (!supabase || !isPrivateSignaturePath(path)) return null;
  const { data, error } = await supabase.storage.from(SIGNATURE_BUCKET).createSignedUrl(path, 120);
  return error ? null : data.signedUrl;
}

export const uploadUserSignature = async (userId: string, file: File): Promise<{ url: string; sizeBytes: number }> => {
  if (!supabase || !isSupabaseConfigured) throw new Error("Supabase is not configured.");
  const blob = await processSignatureImage(file);
  const path = signatureStoragePath(userId);
  const { error } = await supabase.storage.from(SIGNATURE_BUCKET).upload(path, blob, {
    contentType: "image/png", cacheControl: "0", upsert: true,
  });
  if (error) throw new Error("Signature upload failed.");
  return { url: path, sizeBytes: blob.size };
};

export async function convertLegacyBase64Signature(userId: string, base64Url: string): Promise<string | null> {
  const match = base64Url.match(/^data:image\/(png|jpeg);base64,(.+)$/i);
  if (!match) return null;
  try {
    const bytes = Uint8Array.from(atob(match[2]), (char) => char.charCodeAt(0));
    const { url } = await uploadUserSignature(userId, new File([bytes], "signature.png", { type: `image/${match[1]}` }));
    return url;
  } catch {
    return null;
  }
}

export async function removeUserSignature(userId: string): Promise<void> {
  if (!supabase) throw new Error("Supabase is not configured.");
  const { error } = await supabase.storage.from(SIGNATURE_BUCKET).remove([signatureStoragePath(userId)]);
  if (error) throw new Error("Signature removal failed.");
}
