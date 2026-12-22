import JSZip from "jszip";
import { supabase } from "@/integrations/supabase/client";
import { VaultDocUpload } from "./VaultDocUpload";

/**
 * Master Document Vault storage layer.
 *
 * Authenticated users: files go to the private Supabase Storage bucket
 * `contractor-docs` under `<userId>/<docKey>/<timestamp>-<filename>` and only
 * the metadata (path, name, size, type, uploadedAt) is persisted on the
 * profile row. Preview/download resolve a short-lived signed URL.
 *
 * Demo mode (and any storage failure): the file is kept as a data URL in
 * localStorage so the whole flow stays usable offline / in the sandbox.
 */

export type VaultDocKey =
  | "licenseRenewalDoc"
  | "taxDoc"
  | "auditDoc"
  | "companyRegDoc"
  | "vatPanDoc"
  | "signatoryDoc"
  | "logo"
  | "signature"
  | "stamp"
  | "letterpad";

export interface VaultDoc {
  /** Supabase Storage object path (empty in demo mode). */
  path: string;
  fileName: string;
  mimeType: string;
  sizeBytes: number;
  uploadedAt: string;
  /** Demo-mode fallback: full data URL kept in localStorage. */
  dataUrl?: string;
  /** "storage" = Supabase bucket, "local" = localStorage demo fallback. */
  source: "storage" | "local";
}

export const DOC_BUCKET = "contractor-docs";
const MAX_BYTES = 5 * 1024 * 1024; // 5 MB
const ACCEPTED = ["application/pdf", "image/jpeg", "image/png", "image/jpg"];

/**
 * Compress an image file client-side via Canvas before upload.
 * maxWidth: 1400px, JPEG quality: 0.82
 * Returns a Blob ready for direct Storage upload.
 */
export async function compressImageForUpload(file: File): Promise<Blob> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => {
      const canvas = document.createElement("canvas");
      const ctx = canvas.getContext("2d");
      if (!ctx) {
        reject(new Error("Canvas context unavailable"));
        return;
      }
      const maxWidth = 1400;
      let { width, height } = img;
      if (width > maxWidth) {
        const scale = maxWidth / width;
        width = Math.round(width * scale);
        height = Math.round(height * scale);
      }
      canvas.width = width;
      canvas.height = height;
      ctx.drawImage(img, 0, 0, width, height);
      canvas.toBlob(
        (blob) => {
          if (!blob) {
            reject(new Error("Failed to create compressed blob"));
            return;
          }
          resolve(blob);
        },
        "image/jpeg",
        0.82,
      );
    };
    img.onerror = () => reject(new Error("Failed to load image for compression"));
    img.src = URL.createObjectURL(file);
  });
}

/**
 * Get file extension from mime type or file name.
 */
function getFileExt(file: File, fallback = "bin"): string {
  const fromType = file.type.split("/")[1];
  if (fromType && ["jpeg", "jpg", "png", "pdf"].includes(fromType)) return fromType;
  const fromName = file.name.split(".").pop()?.toLowerCase();
  if (fromName && ["jpeg", "jpg", "png", "pdf"].includes(fromName)) return fromName;
  return fallback;
}

export function validateDocFile(file: File): string | null {
  if (!ACCEPTED.includes(file.type) && !/\.(pdf|jpe?g|png)$/i.test(file.name)) {
    return "Only PDF, JPG or PNG files are accepted for vault documents.";
  }
  if (file.size > MAX_BYTES) {
    return `File is ${(file.size / 1024 / 1024).toFixed(1)} MB — maximum allowed is 5 MB. Compress the scan and retry.`;
  }
  return null;
}

function readAsDataUrl(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onloadend = () => resolve(reader.result as string);
    reader.onerror = () => reject(new Error("Could not read file"));
    reader.readAsDataURL(file);
  });
}

function sanitize(name: string): string {
  return name.replace(/[^a-zA-Z0-9._-]+/g, "_").slice(0, 80) || "document.pdf";
}

/**
 * Upload a vault document to the private `contractor-docs` bucket.
 * Path format: `${userId}/${docCategory}_${fiscalYear}_${Date.now()}.${ext}`
 * - Images (image/*): compressed client-side (maxWidth: 1400px, JPEG quality 0.82) before upload
 * - PDFs: uploaded as-is
 * Tries Supabase Storage first (authenticated, non-demo); falls back to a
 * localStorage data URL on any failure so demo mode and offline use keep working.
 */
export async function uploadVaultDoc(
  file: File,
  opts: { userId: string | null; isDemo: boolean; docKey: VaultDocKey; docCategory: string; fiscalYear?: string },
): Promise<VaultDoc> {
  const err = validateDocFile(file);
  if (err) throw new Error(err);
  const uploadedAt = new Date().toISOString();
  // Fiscal years like "2082/83" contain "/" — sanitize so the object stays
  // flat under <userId>/ (foldername[1] must equal the user id for RLS).
  const fy = (opts.fiscalYear || "n/a").replace(/[^a-zA-Z0-9._-]+/g, "_").slice(0, 20) || "n/a";
  const safeCategory = opts.docCategory.replace(/[^a-zA-Z0-9._-]+/g, "_").slice(0, 40) || "document";
  const isImage = file.type.startsWith("image/");
  const ext = getFileExt(file, isImage ? "jpg" : "pdf");

  if (!opts.isDemo && opts.userId) {
    try {
      // Compress images before upload
      const fileToUpload = isImage ? await compressImageForUpload(file) : file;
      const contentType = isImage ? "image/jpeg" : file.type || "application/pdf";
      const path = `${opts.userId}/${safeCategory}_${fy}_${Date.now()}.${ext}`;
      const { error } = await supabase.storage
        .from(DOC_BUCKET)
        .upload(path, fileToUpload, { contentType, upsert: true });
      if (error) throw error;
      return {
        path,
        fileName: file.name,
        mimeType: contentType,
        sizeBytes: fileToUpload.size,
        uploadedAt,
        source: "storage",
      };
    } catch {
      // fall through to local fallback
    }
  }

  // Demo/fallback: store as data URL locally
  const dataUrl = await readAsDataUrl(file);
  return {
    path: "",
    fileName: file.name,
    mimeType: file.type || "application/pdf",
    sizeBytes: file.size,
    uploadedAt,
    dataUrl,
    source: "local",
  };
}

/**
 * Upload logo image to contractor-docs bucket.
 * Compresses to maxWidth: 1400px, JPEG quality 0.82.
 */
export async function uploadLogo(
  file: File,
  opts: { userId: string | null; isDemo: boolean },
): Promise<VaultDoc> {
  return uploadVaultDoc(file, {
    ...opts,
    docKey: "logo",
    docCategory: "logo",
  });
}

/**
 * Upload signature image to contractor-docs bucket.
 * Compresses to maxWidth: 1400px, JPEG quality 0.82.
 * White background removal is handled by the caller (removeWhiteBackground).
 */
export async function uploadSignature(
  file: File,
  opts: { userId: string | null; isDemo: boolean },
): Promise<VaultDoc> {
  return uploadVaultDoc(file, {
    ...opts,
    docKey: "signature",
    docCategory: "signature",
  });
}

/**
 * Upload stamp image to contractor-docs bucket.
 * Compresses to maxWidth: 1400px, JPEG quality 0.82.
 * White background removal is handled by the caller (removeWhiteBackground).
 */
export async function uploadStamp(
  file: File,
  opts: { userId: string | null; isDemo: boolean },
): Promise<VaultDoc> {
  return uploadVaultDoc(file, {
    ...opts,
    docKey: "stamp",
    docCategory: "stamp",
  });
}

/**
 * Upload ready-made A4 letterpad image to contractor-docs bucket.
 * Accepts PNG/JPG/WEBP images up to 5MB.
 * Compresses to maxWidth: 1400px, JPEG quality 0.82.
 * No white background removal — preserves full-page design.
 */
export async function uploadLetterpad(
  file: File,
  opts: { userId: string | null; isDemo: boolean },
): Promise<VaultDoc> {
  return uploadVaultDoc(file, {
    ...opts,
    docKey: "letterpad",
    docCategory: "letterpad",
  });
}

/** Best-effort removal of the previous storage object (ignore failures). */
export async function removeVaultDoc(doc: VaultDoc | null | undefined): Promise<void> {
  if (!doc || doc.source !== "storage" || !doc.path) return;
  try {
    await supabase.storage.from(DOC_BUCKET).remove([doc.path]);
  } catch {
    /* ignore — orphaned object is harmless */
  }
}

/** Resolve a preview/download URL for a vault document. */
export async function resolveDocUrl(doc: VaultDoc): Promise<string> {
  if (doc.source === "local" && doc.dataUrl) return doc.dataUrl;
  if (doc.path) {
    const { data, error } = await supabase.storage
      .from(DOC_BUCKET)
      .createSignedUrl(doc.path, 3600);
    if (!error && data?.signedUrl) return data.signedUrl;
  }
  if (doc.dataUrl) return doc.dataUrl;
  throw new Error("Document file could not be opened. Re-upload the PDF to refresh the link.");
}

export async function openDoc(doc: VaultDoc): Promise<void> {
  const url = await resolveDocUrl(doc);
  window.open(url, "_blank", "noopener,noreferrer");
}

export async function fetchDocBlob(doc: VaultDoc): Promise<Blob> {
  const url = await resolveDocUrl(doc);
  const res = await fetch(url);
  if (!res.ok) throw new Error(`Could not download ${doc.fileName}`);
  return res.blob();
}

export function formatDocSize(bytes: number): string {
  if (!bytes) return "—";
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

export interface PackEntry {
  label: string;
  doc: VaultDoc;
}

/**
 * Download every uploaded vault PDF as one ZIP ("Tender Document Pack").
 * Falls back to sequential individual downloads if JSZip fails.
 */
export async function downloadDocumentPack(
  entries: PackEntry[],
  packName: string,
): Promise<{ zipped: boolean; count: number }> {
  const present = entries.filter((e) => e.doc);
  if (present.length === 0) throw new Error("No vault documents uploaded yet.");

  try {
    const zip = new JSZip();
    for (const e of present) {
      const blob = await fetchDocBlob(e.doc);
      zip.file(e.doc.fileName || `${e.label}.pdf`, blob);
    }
    const blob = await zip.generateAsync({ type: "blob" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `${packName}.zip`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 4000);
    return { zipped: true, count: present.length };
  } catch {
    // Sequential fallback — browsers may block multiple downloads, but this
    // is strictly better than failing outright.
    for (const e of present) {
      const blob = await fetchDocBlob(e.doc);
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = e.doc.fileName || `${e.label}.pdf`;
      document.body.appendChild(a);
      a.click();
      a.remove();
      setTimeout(() => URL.revokeObjectURL(url), 4000);
    }
    return { zipped: false, count: present.length };
  }
}

export { VaultDocUpload };
