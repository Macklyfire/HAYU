/* ------------------------------------------------------------------ */
/* Super Admin Website CMS Editor                                      */
/*                                                                     */
/* Live-edit UI for `master_settings.portfolio_cms`. Rendered ONLY     */
/* for the Super Admin (sudiphayu@gmail.com / role 'super_admin'):     */
/*  - as a floating drawer on the public portfolio (`/`), and          */
/*  - as the "Website CMS" tab inside PMS Settings.                    */
/*                                                                     */
/* Saves go through `savePortfolioCms` → the `merge_master_settings`   */
/* RPC with p_key 'portfolio_cms' (single-column fallback), so PMS     */
/* master data (rates / norms / specifications / pending_norms /       */
/* totalWards / municipality) is never overwritten. Media uploads go   */
/* to the existing `project-media` Storage bucket under `portfolio/`.  */
/* ------------------------------------------------------------------ */

import { useEffect, useRef, useState, type ChangeEvent, type ReactNode } from "react";
import {
  ChevronDown,
  ChevronUp,
  FileText,
  Globe,
  ImagePlus,
  Loader2,
  LogOut,
  Pencil,
  Plus,
  RotateCcw,
  Save,
  Trash2,
  Upload,
  X,
} from "lucide-react";
import { toast } from "sonner";
import { supabase } from "@/lib/supabase";
import {
  DEFAULT_PORTFOLIO_CMS,
  normalizePortfolioCms,
  savePortfolioCms,
  uploadPortfolioPdf,
  type PortfolioCmsData,
  type PortfolioFaq,
  type PortfolioGalleryImage,
  type PortfolioProject,
  type PortfolioService,
  type PortfolioStat,
  type PortfolioTimelineItem,
} from "@/portfolio/portfolioCms";
import {
  compressAndUploadPortfolioImage,
  compressImage,
  formatFileSize,
  PORTFOLIO_IMAGE_MAX_WIDTH,
  PORTFOLIO_IMAGE_QUALITY,
  PORTFOLIO_IMAGE_MAX_BYTES,
  uploadToProjectMedia,
} from "@/lib/imageCompressor";
/* CMS styles live in PortfolioSite.css (`.pf-cms*` rules) — import here so
   the editor is styled both in the `/` drawer and the PMS Settings tab. */
import "@/portfolio/PortfolioSite.css";

type EditorTab = "profile" | "projects" | "gallery" | "services" | "timeline" | "faqs";

const TABS: { id: EditorTab; label: string }[] = [
  { id: "profile", label: "Profile & Hero" },
  { id: "projects", label: "Selected Work" },
  { id: "gallery", label: "Field Gallery" },
  { id: "services", label: "Services" },
  { id: "timeline", label: "Education & Experience" },
  { id: "faqs", label: "FAQs" },
];

const clone = (d: PortfolioCmsData): PortfolioCmsData =>
  JSON.parse(JSON.stringify(d)) as PortfolioCmsData;

const move = <T,>(list: T[], index: number, dir: -1 | 1): T[] => {
  const next = [...list];
  const target = index + dir;
  if (target < 0 || target >= next.length) return next;
  [next[index], next[target]] = [next[target], next[index]];
  return next;
};

const newId = (prefix: string): string =>
  `${prefix}-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`;

function Field({
  label,
  hint,
  children,
}: {
  label: string;
  hint?: string;
  children: ReactNode;
}) {
  return (
    <label className="pf-cms-field">
      <span className="pf-cms-field-label">{label}</span>
      {children}
      {hint && <small className="pf-cms-field-hint">{hint}</small>}
    </label>
  );
}

/* Error-safe CMS preview thumbnail: shows the uploaded photo, or the
   empty placeholder tile when the URL is blank or fails to load — so a
   stale/broken URL never renders a broken-image icon in the editor. */
function CmsThumbPreview({
  src,
  alt = "",
  wide = false,
}: {
  src: string;
  alt?: string;
  wide?: boolean;
}) {
  const [failed, setFailed] = useState(false);
  useEffect(() => setFailed(false), [src]);
  const cls = `pf-cms-thumb${wide ? " pf-cms-thumb-wide" : ""}`;
  if (!src || failed) {
    return (
      <span className={`pf-cms-thumb-empty${wide ? " pf-cms-thumb-wide" : ""}`}>
        <ImagePlus size={20} aria-hidden />
      </span>
    );
  }
  return <img src={src} alt={alt} className={cls} onError={() => setFailed(true)} />;
}

function RowActions({
  onUp,
  onDown,
  onDelete,
  disableUp,
  disableDown,
}: {
  onUp: () => void;
  onDown: () => void;
  onDelete: () => void;
  disableUp?: boolean;
  disableDown?: boolean;
}) {
  return (
    <span className="pf-cms-row-actions">
      <button type="button" className="pf-cms-icon-btn" onClick={onUp} disabled={disableUp} aria-label="Move up" title="Move up">
        <ChevronUp size={15} />
      </button>
      <button type="button" className="pf-cms-icon-btn" onClick={onDown} disabled={disableDown} aria-label="Move down" title="Move down">
        <ChevronDown size={15} />
      </button>
      <button type="button" className="pf-cms-icon-btn pf-cms-icon-danger" onClick={onDelete} aria-label="Delete item" title="Delete">
        <Trash2 size={15} />
      </button>
    </span>
  );
}

export type PortfolioCmsEditorProps = {
  initialData: PortfolioCmsData;
  /** Called after a successful save with the persisted (normalized) data. */
  onSaved?: (data: PortfolioCmsData) => void;
  /** Drawer mode shows a close button in the header. */
  onClose?: () => void;
  /** Called when the Super Admin clicks Sign Out. */
  onSignOut?: () => void;
};

export default function PortfolioCmsEditor({ initialData, onSaved, onClose, onSignOut }: PortfolioCmsEditorProps) {
  const [draft, setDraft] = useState<PortfolioCmsData>(() => clone(normalizePortfolioCms(initialData)));
  const [tab, setTab] = useState<EditorTab>("profile");
  const [saving, setSaving] = useState(false);
  const [uploading, setUploading] = useState<string | null>(null);
  /* Per-upload progress line, e.g. "Compressing… 3 of 12 photos · 148 KB". */
  const [uploadStatus, setUploadStatus] = useState<string | null>(null);

  /* Sync the draft when the host loads CMS data asynchronously (PMS
     Settings fetches lazily on first tab open). Only adopt the new
     initialData while the draft still matches what was last synced —
     once the Super Admin has typed anything, never clobber their edits. */
  const draftRef = useRef(draft);
  useEffect(() => {
    draftRef.current = draft;
  }, [draft]);
  const lastSyncedRef = useRef<string>(JSON.stringify(normalizePortfolioCms(initialData)));
  useEffect(() => {
    const next = normalizePortfolioCms(initialData);
    const serialized = JSON.stringify(next);
    if (serialized === lastSyncedRef.current) return;
    /* Pristine = the draft still equals the previously synced data. */
    const pristine = JSON.stringify(draftRef.current) === lastSyncedRef.current;
    lastSyncedRef.current = serialized;
    if (pristine) setDraft(clone(next));
  }, [initialData]);

  const patchProfile = (patch: Partial<PortfolioCmsData["profile"]>) =>
    setDraft((d) => ({ ...d, profile: { ...d.profile, ...patch } }));

  const patchStat = (index: number, patch: Partial<PortfolioStat>) =>
    setDraft((d) => ({
      ...d,
      profile: {
        ...d.profile,
        stats: d.profile.stats.map((s, i) => (i === index ? { ...s, ...patch } : s)),
      },
    }));

  const patchProject = (id: string, patch: Partial<PortfolioProject>) =>
    setDraft((d) => ({
      ...d,
      projects: d.projects.map((p) => (p.id === id ? { ...p, ...patch } : p)),
    }));

  const patchProjectGalleryImage = (
    projectId: string,
    index: number,
    patch: Partial<PortfolioGalleryImage>,
  ) =>
    setDraft((d) => ({
      ...d,
      projects: d.projects.map((p) =>
        p.id === projectId
          ? {
              ...p,
              galleryImages: p.galleryImages.map((g, i) => (i === index ? { ...g, ...patch } : g)),
            }
          : p,
      ),
    }));

  const patchGalleryImage = (index: number, patch: Partial<PortfolioGalleryImage>) =>
    setDraft((d) => ({
      ...d,
      gallery: d.gallery.map((g, i) => (i === index ? { ...g, ...patch } : g)),
    }));

  const patchService = (index: number, patch: Partial<PortfolioService>) =>
    setDraft((d) => ({
      ...d,
      services: d.services.map((s, i) => (i === index ? { ...s, ...patch } : s)),
    }));

  const patchTimeline = (index: number, patch: Partial<PortfolioTimelineItem>) =>
    setDraft((d) => ({
      ...d,
      timeline: d.timeline.map((t, i) => (i === index ? { ...t, ...patch } : t)),
    }));

  const patchFaq = (index: number, patch: Partial<PortfolioFaq>) =>
    setDraft((d) => ({
      ...d,
      faqs: d.faqs.map((f, i) => (i === index ? { ...f, ...patch } : f)),
    }));

  /* ---------------- uploads ---------------- */

  /* Every photo goes through the same browser pipeline: Canvas resize
     (max 1600px) + JPEG/WebP compression (~150–220 KB at quality 0.85) → direct upload to
     the `project-media` bucket under `portfolio/`. The returned public
     URL is patched into the draft instantly (spinner + preview), then
     persisted on Save via the merge RPC. */
  const uploadOnePhoto = async (
    file: File,
    baseName: string,
    statusLabel: string,
  ): Promise<string> => {
    setUploadStatus(`${statusLabel} — compressing & uploading…`);
    const res = await compressAndUploadPortfolioImage(file, baseName);
    setUploadStatus(
      `${statusLabel} — compressed to ${formatFileSize(res.sizeBytes)}${res.uploaded ? " · uploaded to Supabase Storage" : " · saved locally (offline)"}`,
    );
    return res.src;
  };

  const onPhotoUpload = async (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.currentTarget.value = "";
    if (!file) return;
    setUploading("photo");
    try {
      const src = await uploadOnePhoto(file, "profile-photo", "Profile photo");
      patchProfile({ photoUrl: src });
      toast.success("Profile photo uploaded — press Save to publish.");
    } catch {
      toast.error("Could not read that image file.");
    } finally {
      setUploading(null);
      setUploadStatus(null);
    }
  };

  const onProjectImageUpload = (projectId: string) => async (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.currentTarget.value = "";
    if (!file) return;
    setUploading(`project-${projectId}`);
    try {
      const src = await uploadOnePhoto(file, "project-cover", "Cover photo");
      patchProject(projectId, { imageUrl: src });
      toast.success("Cover photo uploaded — press Save to publish.");
    } catch {
      toast.error("Could not read that image file.");
    } finally {
      setUploading(null);
      setUploadStatus(null);
    }
  };

  /* Upload a replacement for one secondary project thumbnail. */
  const onProjectThumbUpload =
    (projectId: string, index: number) => async (e: ChangeEvent<HTMLInputElement>) => {
      const file = e.target.files?.[0];
      e.currentTarget.value = "";
      if (!file) return;
      const key = `project-thumb-${projectId}-${index}`;
      setUploading(key);
      try {
        const src = await uploadOnePhoto(file, "field-photo", "Field photo");
        patchProjectGalleryImage(projectId, index, { src });
        toast.success("Field photo uploaded — press Save to publish.");
      } catch {
        toast.error("Could not read that image file.");
      } finally {
        setUploading(null);
        setUploadStatus(null);
      }
    };

  /* Upload a replacement for one Field Gallery strip photo. */
  const onGalleryImageUpload = (index: number) => async (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.currentTarget.value = "";
    if (!file) return;
    const key = `gallery-${index}`;
    setUploading(key);
    try {
      const src = await uploadOnePhoto(file, "field-photo", "Gallery photo");
      patchGalleryImage(index, { src });
      toast.success("Gallery photo uploaded — press Save to publish.");
    } catch {
      toast.error("Could not read that image file.");
    } finally {
      setUploading(null);
      setUploadStatus(null);
    }
  };

  /* Auto-caption from a file name — only when the name reads like a
     label ("retaining-wall-rebar.jpg" → "Retaining wall rebar").
     Camera-style names (IMG_…, DSC…, VID…) stay blank: captions are
     optional and a blank caption renders a clean full-bleed photo. */
  const autoCaptionFromFileName = (fileName: string): string => {
    const base = fileName.replace(/\.[^.]+$/, "").replace(/[-_]+/g, " ").trim();
    if (!base || /^(img|dsc|vid|pxl|mvimg|mmexport|whatsapp|signal|telegram)\b/i.test(base)) return "";
    if (/^\d+$/.test(base.replace(/\s/g, ""))) return "";
    return base.charAt(0).toUpperCase() + base.slice(1);
  };

  /* Multi-photo upload for the Field Gallery: select 10+ phone photos at
     once — each is compressed and uploaded in turn and placed into the
     first empty gallery slot (appended only once every slot is filled),
     so a single unreadable file never loses the rest of the batch.
     Captions stay blank unless the file name reads like a label. */
  const onGalleryMultiUpload = async (e: ChangeEvent<HTMLInputElement>) => {
    const files = Array.from(e.target.files ?? []);
    e.currentTarget.value = "";
    if (files.length === 0) return;
    setUploading("gallery-multi");
    let uploadedCount = 0;
    let failedCount = 0;
    for (let i = 0; i < files.length; i += 1) {
      const file = files[i];
      setUploadStatus(`Uploading photo ${i + 1} of ${files.length} — ${file.name}`);
      try {
        const src = await uploadOnePhoto(file, "field-photo", `Photo ${i + 1} of ${files.length}`);
        const caption = autoCaptionFromFileName(file.name);
        setDraft((d) => {
          const gallery = [...d.gallery];
          const emptyIndex = gallery.findIndex((g) => !g.src.trim());
          if (emptyIndex >= 0) {
            gallery[emptyIndex] = { ...gallery[emptyIndex], src, caption, alt: caption };
          } else {
            gallery.push({ src, caption, alt: caption });
          }
          return { ...d, gallery };
        });
        uploadedCount += 1;
      } catch {
        failedCount += 1;
      }
    }
    setUploading(null);
    setUploadStatus(null);
    if (uploadedCount > 0) {
      toast.success(
        `${uploadedCount} photo${uploadedCount === 1 ? "" : "s"} uploaded — captions are optional, press Save to publish.${failedCount > 0 ? ` ${failedCount} file${failedCount === 1 ? "" : "s"} could not be read and ${failedCount === 1 ? "was" : "were"} skipped.` : ""}`,
      );
    } else {
      toast.error("None of the selected files could be read as images.");
    }
  };

  /* Multi-photo upload for a project's secondary thumbnails — same
     incremental, failure-tolerant behaviour as the gallery upload. */
  const onProjectThumbsMultiUpload = (projectId: string) => async (e: ChangeEvent<HTMLInputElement>) => {
    const files = Array.from(e.target.files ?? []);
    e.currentTarget.value = "";
    if (files.length === 0) return;
    const key = `project-thumbs-multi-${projectId}`;
    setUploading(key);
    let uploadedCount = 0;
    let failedCount = 0;
    for (let i = 0; i < files.length; i += 1) {
      const file = files[i];
      try {
        const src = await uploadOnePhoto(file, "field-photo", `Photo ${i + 1} of ${files.length}`);
        const caption = autoCaptionFromFileName(file.name);
        setDraft((d) => ({
          ...d,
          projects: d.projects.map((p) => {
            if (p.id !== projectId) return p;
            const galleryImages = [...p.galleryImages];
            const emptyIndex = galleryImages.findIndex((g) => !g.src.trim());
            if (emptyIndex >= 0) {
              galleryImages[emptyIndex] = { ...galleryImages[emptyIndex], src, caption, alt: caption };
            } else {
              galleryImages.push({ src, caption, alt: caption });
            }
            return { ...p, galleryImages };
          }),
        }));
        uploadedCount += 1;
      } catch {
        failedCount += 1;
      }
    }
    setUploading(null);
    setUploadStatus(null);
    if (uploadedCount > 0) {
      toast.success(
        `${uploadedCount} photo${uploadedCount === 1 ? "" : "s"} uploaded — press Save to publish.${failedCount > 0 ? ` ${failedCount} file${failedCount === 1 ? "" : "s"} could not be read and ${failedCount === 1 ? "was" : "were"} skipped.` : ""}`,
      );
    } else {
      toast.error("None of the selected files could be read as images.");
    }
  };

  const onCvUpload = async (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.currentTarget.value = "";
    if (!file) return;
    if (file.type !== "application/pdf" && !/\.pdf$/i.test(file.name)) {
      toast.error("Please choose a PDF file for the CV.");
      return;
    }
    if (file.size > 10 * 1024 * 1024) {
      toast.error("CV PDF is too large — max 10 MB.");
      return;
    }
    setUploading("cv");
    setUploadStatus(`CV PDF — uploading ${formatFileSize(file.size)}…`);
    try {
      const url = await uploadPortfolioPdf(file);
      patchProfile({ cvUrl: url });
      toast.success("CV PDF uploaded — press Save, then the Download CV button serves it.");
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "CV upload failed.");
    } finally {
      setUploading(null);
      setUploadStatus(null);
    }
  };

  /* ---------- Base64 → Storage migration ---------- */

  /** Detect if a URL is a Base64 data URL. */
  const isBase64Url = (url: string): boolean => typeof url === "string" && url.startsWith("data:image/");

  /** Convert a Base64 data URL to a Blob. */
  const base64ToBlob = async (dataUrl: string): Promise<Blob> => {
    const response = await fetch(dataUrl);
    return response.blob();
  };

  /** Migrate a single Base64 image to Supabase Storage. */
  const migrateBase64Image = async (dataUrl: string, baseName: string): Promise<string> => {
    const blob = await base64ToBlob(dataUrl);
    // Re-compress the blob to apply our portfolio compression settings
    const compressedBlob = await compressImage(
      new File([blob], "image.webp", { type: blob.type || "image/webp" }),
      PORTFOLIO_IMAGE_MAX_WIDTH,
      PORTFOLIO_IMAGE_QUALITY,
      PORTFOLIO_IMAGE_MAX_BYTES
    );
    const publicUrl = await uploadToProjectMedia(compressedBlob, "portfolio", baseName);
    if (!publicUrl) throw new Error("Upload to Storage failed");
    return publicUrl;
  };

  /** Scan all image fields in the draft for Base64 URLs and migrate them. */
  const migrateAllBase64Images = async (): Promise<{ migratedData: PortfolioCmsData; migratedCount: number }> => {
    if (!supabase) throw new Error("Supabase is not configured");
    const { data: sessionData } = await supabase.auth.getSession();
    if (!sessionData?.session?.user) throw new Error("Not authenticated");

    let migratedData = clone(draft);
    let migratedCount = 0;

    // Migrate profile photo
    if (isBase64Url(migratedData.profile.photoUrl)) {
      const newUrl = await migrateBase64Image(migratedData.profile.photoUrl, "profile-photo");
      migratedData = { ...migratedData, profile: { ...migratedData.profile, photoUrl: newUrl } };
      migratedCount++;
    }

    // Migrate project cover images and gallery thumbnails
    migratedData = {
      ...migratedData,
      projects: await Promise.all(
        migratedData.projects.map(async (project) => {
          let updatedProject = { ...project };
          if (isBase64Url(project.imageUrl)) {
            const newUrl = await migrateBase64Image(project.imageUrl, `project-cover-${project.id}`);
            updatedProject = { ...updatedProject, imageUrl: newUrl };
            migratedCount++;
          }
          if (project.galleryImages.length > 0) {
            updatedProject = {
              ...updatedProject,
              galleryImages: await Promise.all(
                project.galleryImages.map(async (thumb, ti) => {
                  if (isBase64Url(thumb.src)) {
                    const newUrl = await migrateBase64Image(thumb.src, `project-thumb-${project.id}-${ti}`);
                    migratedCount++;
                    return { ...thumb, src: newUrl };
                  }
                  return thumb;
                })
              ),
            };
          }
          return updatedProject;
        })
      ),
    };

    // Migrate gallery images
    migratedData = {
      ...migratedData,
      gallery: await Promise.all(
        migratedData.gallery.map(async (photo, i) => {
          if (isBase64Url(photo.src)) {
            const newUrl = await migrateBase64Image(photo.src, `field-photo-${i}`);
            migratedCount++;
            return { ...photo, src: newUrl };
          }
          return photo;
        })
      ),
    };

    return { migratedData, migratedCount };
  };

  const onMigrateBase64 = async () => {
    if (!window.confirm("Migrate all Base64 images (data:image/…) to Supabase Storage? This will upload each image, replace the Base64 strings with Storage URLs, and shrink the CMS payload. Your draft will be updated — press Save to persist.")) return;
    setUploading("migrate-base64");
    setUploadStatus("Scanning for Base64 images…");
    try {
      const { migratedData, migratedCount } = await migrateAllBase64Images();
      setDraft(migratedData);
      if (migratedCount > 0) {
        toast.success(`${migratedCount} image${migratedCount === 1 ? "" : "s"} migrated to Supabase Storage — press Save to publish.`);
      } else {
        toast.info("No Base64 images found — nothing to migrate.");
      }
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Migration failed");
    } finally {
      setUploading(null);
      setUploadStatus(null);
    }
  };

  /* ---------------- save / reset ---------------- */

  const handleSave = async () => {
    setSaving(true);
    try {
      const result = await savePortfolioCms(draft);
      if (result.ok && result.data) {
        setDraft(clone(result.data));
        lastSyncedRef.current = JSON.stringify(result.data);
        onSaved?.(result.data);
        toast.success("Website content saved — the live site is updated.");
      } else {
        toast.error(result.error || "Save failed. Please try again.");
      }
    } finally {
      setSaving(false);
    }
  };

  const handleResetDefaults = () => {
    if (!window.confirm("Reset the editor to the built-in default content? Your unsaved edits will be lost (nothing is saved until you press Save).")) return;
    setDraft(clone(DEFAULT_PORTFOLIO_CMS));
    lastSyncedRef.current = JSON.stringify(DEFAULT_PORTFOLIO_CMS);
    toast.info("Editor reset to defaults — press Save to publish.");
  };

  /* Unsaved-changes indicator: draft differs from the last synced/saved data. */
  const isDirty = JSON.stringify(draft) !== lastSyncedRef.current;

  const p = draft.profile;

  return (
    <div className="pf-cms">
      <div className="pf-cms-head">
        <div className="pf-cms-head-text">
          <span className="pf-cms-eyebrow">
            <Globe size={13} aria-hidden /> Super Admin · Website CMS
          </span>
          <h3 className="pf-cms-title">Edit Portfolio Website</h3>
          <p className="pf-cms-subtitle">
            Changes save to <code>master_settings.portfolio_cms</code> via the merge RPC — PMS rates, norms &amp; specs are never touched.
          </p>
        </div>
        <div className="pf-cms-head-actions">
          {onSignOut && (
            <button
              type="button"
              className="pf-btn pf-btn-ghost pf-btn-sm pf-cms-signout-btn"
              onClick={onSignOut}
              title="Sign out of Super Admin"
              aria-label="Sign out of Super Admin"
            >
              <LogOut size={16} aria-hidden /> Sign Out
            </button>
          )}
          {onClose && (
            <button type="button" className="pf-cms-icon-btn pf-cms-close" onClick={onClose} aria-label="Close editor">
              <X size={18} />
            </button>
          )}
        </div>
      </div>

      <div className="pf-cms-tabs" role="tablist" aria-label="Website CMS sections">
        {TABS.map((t) => (
          <button
            key={t.id}
            type="button"
            role="tab"
            aria-selected={tab === t.id}
            className={`pf-cms-tab${tab === t.id ? " active" : ""}`}
            onClick={() => setTab(t.id)}
          >
            {t.label}
          </button>
        ))}
      </div>

      {uploadStatus && (
        <div className="pf-cms-upload-progress" role="status" aria-live="polite">
          <span>{uploadStatus}</span>
          <span className="pf-cms-upload-progress-bar" aria-hidden>
            <i style={{ width: uploading ? "70%" : "100%" }} />
          </span>
          <small>Photos are auto-compressed to ≤1600px (~150–220 KB at quality 0.85) and uploaded to Supabase Storage.</small>
        </div>
      )}

      <div className="pf-cms-body">
        {tab === "profile" && (
          <div className="pf-cms-section">
            <div className="pf-cms-grid-2">
              <Field label="Full name">
                <input value={p.name} onChange={(e) => patchProfile({ name: e.target.value })} placeholder="Sudip Hayu" />
              </Field>
              <Field label="Designation (hero title)">
                <input value={p.designation} onChange={(e) => patchProfile({ designation: e.target.value })} placeholder="Sub-Engineer & Software Developer" />
              </Field>
            </div>
            <Field label="Tagline (CV / footer line)">
              <input value={p.tagline} onChange={(e) => patchProfile({ tagline: e.target.value })} placeholder="Sub-Engineer & GovTech Developer" />
            </Field>
            <Field label="Hero overline">
              <input value={p.overline} onChange={(e) => patchProfile({ overline: e.target.value })} placeholder="CIVIL ENGINEERING / LOCAL GOVERNMENT / GOVTECH" />
            </Field>
            <Field
              label="Bottom dark ribbon highlights (marquee)"
              hint="One highlight per line — shown in the scrolling dark ribbon under the hero. Defaults cover Civil/PMS work and Thekka Sathi Pro."
            >
              <textarea
                rows={5}
                value={draft.marqueeItems.join("\n")}
                onChange={(e) =>
                  setDraft((d) => ({
                    ...d,
                    marqueeItems: e.target.value.split("\n").map((x) => x.trim()),
                  }))
                }
                placeholder={"COST ESTIMATION\nTHEKKA SATHI PRO"}
              />
            </Field>
            <Field label="Hero bio">
              <textarea rows={4} value={p.bio} onChange={(e) => patchProfile({ bio: e.target.value })} />
            </Field>
            <Field label="About — paragraph 1">
              <textarea rows={5} value={p.aboutText1} onChange={(e) => patchProfile({ aboutText1: e.target.value })} />
            </Field>
            <Field label="About — paragraph 2">
              <textarea rows={5} value={p.aboutText2} onChange={(e) => patchProfile({ aboutText2: e.target.value })} />
            </Field>
            <div className="pf-cms-grid-3">
              <Field label="Contact email">
                <input type="email" value={p.email} onChange={(e) => patchProfile({ email: e.target.value })} placeholder="sudiphayu@gmail.com" />
              </Field>
              <Field label="Location">
                <input value={p.location} onChange={(e) => patchProfile({ location: e.target.value })} placeholder="Nepal" />
              </Field>
              <Field label="Website">
                <input value={p.website} onChange={(e) => patchProfile({ website: e.target.value })} placeholder="sudiphayu.com.np" />
              </Field>
            </div>

            <div className="pf-cms-media-grid">
              <div className="pf-cms-media-card">
                <span className="pf-cms-field-label">Profile photo (About section)</span>
                <CmsThumbPreview src={p.photoUrl} alt="Profile" />
                <div className="pf-cms-media-actions">
                  <label className="pf-cms-upload-btn">
                    {uploading === "photo" ? <Loader2 size={15} className="pf-cms-spin" aria-hidden /> : <Upload size={15} aria-hidden />}
                    {uploading === "photo" ? "Uploading…" : "Upload photo"}
                    <input type="file" accept="image/*" hidden onChange={onPhotoUpload} disabled={uploading === "photo"} />
                  </label>
                  {p.photoUrl && (
                    <button type="button" className="pf-cms-icon-btn pf-cms-icon-danger" onClick={() => patchProfile({ photoUrl: "" })} aria-label="Remove photo" title="Remove photo">
                      <Trash2 size={15} />
                    </button>
                  )}
                  {draft.profile.photoUrl && isBase64Url(draft.profile.photoUrl) && (
                    <button
                      type="button"
                      className="pf-cms-icon-btn pf-cms-icon-warning"
                      onClick={onMigrateBase64}
                      title="Migrate Base64 photo to Storage"
                    >
                      <RotateCcw size={14} aria-hidden /> Migrate
                    </button>
                  )}
                </div>
                <Field label="…or image URL" hint="Upload above for best results — photos are auto-compressed before upload.">
                  <input value={p.photoUrl} onChange={(e) => patchProfile({ photoUrl: e.target.value })} placeholder="https://… (Supabase Storage URL)" />
                </Field>
                {draft.profile.photoUrl && isBase64Url(draft.profile.photoUrl) && (
                                  <p className="pf-cms-small-text">
                                    <small>• Base64 detected — use 'Migrate Base64 Photos to Storage' button to convert.</small>
                                  </p>
                                )}
              </div>

              <div className="pf-cms-media-card">
                <span className="pf-cms-field-label">CV PDF (Download CV button)</span>
                <span className="pf-cms-thumb-empty pf-cms-thumb-pdf">
                  <FileText size={22} aria-hidden />
                  <small>{p.cvUrl ? "CV uploaded" : "Built-in CV page"}</small>
                </span>
                <div className="pf-cms-media-actions">
                  <label className="pf-cms-upload-btn">
                    {uploading === "cv" ? <Loader2 size={15} className="pf-cms-spin" aria-hidden /> : <Upload size={15} aria-hidden />}
                    {uploading === "cv" ? "Uploading…" : "Upload CV PDF"}
                    <input type="file" accept="application/pdf,.pdf" hidden onChange={onCvUpload} disabled={uploading === "cv"} />
                  </label>
                  {p.cvUrl && (
                    <button type="button" className="pf-cms-icon-btn pf-cms-icon-danger" onClick={() => patchProfile({ cvUrl: "" })} aria-label="Remove CV" title="Remove CV (falls back to built-in CV page)">
                      <Trash2 size={15} />
                    </button>
                  )}
                </div>
                <Field label="…or PDF URL" hint="Upload above (stored under portfolio/cv/) or paste a URL. Leave empty to use the built-in printable CV page.">
                  <input value={p.cvUrl} onChange={(e) => patchProfile({ cvUrl: e.target.value })} placeholder="https://…/cv.pdf" />
                </Field>
              </div>
            </div>

            <div className="pf-cms-subhead">
              <h4>Hero metric stats</h4>
              <button
                type="button"
                className="pf-cms-add-btn"
                onClick={() => patchProfile({ stats: [...p.stats, { value: 0, suffix: "", label: "New metric" }] })}
              >
                <Plus size={14} aria-hidden /> Add stat
              </button>
            </div>
            {p.stats.map((stat, i) => (
              <div key={i} className="pf-cms-stat-row">
                <Field label="Value">
                  <input
                    type="number"
                    value={stat.value}
                    onChange={(e) => patchStat(i, { value: Number(e.target.value) || 0 })}
                  />
                </Field>
                <Field label="Suffix">
                  <input value={stat.suffix} onChange={(e) => patchStat(i, { suffix: e.target.value })} placeholder="+" />
                </Field>
                <Field label="Label">
                  <input value={stat.label} onChange={(e) => patchStat(i, { label: e.target.value })} />
                </Field>
                <RowActions
                  onUp={() => patchProfile({ stats: move(p.stats, i, -1) })}
                  onDown={() => patchProfile({ stats: move(p.stats, i, 1) })}
                  onDelete={() => patchProfile({ stats: p.stats.filter((_, j) => j !== i) })}
                  disableUp={i === 0}
                  disableDown={i === p.stats.length - 1}
                />
              </div>
            ))}
          </div>
        )}

        {tab === "projects" && (
          <div className="pf-cms-section">
            <div className="pf-cms-subhead">
              <h4>Selected Work projects</h4>
              <button
                type="button"
                className="pf-cms-add-btn"
                onClick={() =>
                  setDraft((d) => ({
                    ...d,
                    projects: [
                      ...d.projects,
                      {
                        id: newId("project"),
                        title: "New Project",
                        category: "Category",
                        description: "Describe this project…",
                        meta: "",
                        link: "",
                        linkLabel: "",
                        imageUrl: "",
                        badge: "",
                        featured: false,
                        galleryImages: [],
                      },
                    ],
                  }))
                }
              >
                <Plus size={14} aria-hidden /> Add project
              </button>
            </div>
            {draft.projects.map((project, i) => (
              <div key={project.id} className="pf-cms-card">
                <div className="pf-cms-card-head">
                  <strong>{project.featured ? "★ " : ""}{project.title || "Untitled project"}</strong>
                  <RowActions
                    onUp={() => setDraft((d) => ({ ...d, projects: move(d.projects, i, -1) }))}
                    onDown={() => setDraft((d) => ({ ...d, projects: move(d.projects, i, 1) }))}
                    onDelete={() => setDraft((d) => ({ ...d, projects: d.projects.filter((_, j) => j !== i) }))}
                    disableUp={i === 0}
                    disableDown={i === draft.projects.length - 1}
                  />
                </div>
                <div className="pf-cms-grid-2">
                  <Field label="Title">
                    <input value={project.title} onChange={(e) => patchProject(project.id, { title: e.target.value })} />
                  </Field>
                  <Field label="Category / tag">
                    <input value={project.category} onChange={(e) => patchProject(project.id, { category: e.target.value })} placeholder="Flagship System · GovTech" />
                  </Field>
                </div>
                <Field label="Description">
                  <textarea rows={3} value={project.description} onChange={(e) => patchProject(project.id, { description: e.target.value })} />
                </Field>
                <div className="pf-cms-grid-2">
                  <Field label="Meta line (tech / norms)">
                    <input value={project.meta} onChange={(e) => patchProject(project.id, { meta: e.target.value })} placeholder="React · TypeScript · Supabase" />
                  </Field>
                  <Field label="Badge (on image)">
                    <input value={project.badge} onChange={(e) => patchProject(project.id, { badge: e.target.value })} placeholder="7+ Years Field Supervision" />
                  </Field>
                </div>
                <div className="pf-cms-grid-2">
                  <Field label="Link" hint="Use /pms for the internal PMS portal, or a full https:// URL. Leave empty for no link.">
                    <input value={project.link} onChange={(e) => patchProject(project.id, { link: e.target.value })} placeholder="/pms" />
                  </Field>
                  <Field label="Link button label">
                    <input value={project.linkLabel} onChange={(e) => patchProject(project.id, { linkLabel: e.target.value })} placeholder="Launch Live System" />
                  </Field>
                </div>
                <label className="pf-cms-check">
                  <input
                    type="checkbox"
                    checked={project.featured}
                    onChange={(e) => patchProject(project.id, { featured: e.target.checked })}
                  />
                  <span>Featured project (large card with PMS dashboard preview)</span>
                </label>
                <div className="pf-cms-media-card pf-cms-media-inline">
                  <CmsThumbPreview src={project.imageUrl} wide />
                  <div className="pf-cms-media-actions">
                    <label className="pf-cms-upload-btn">
                      {uploading === `project-${project.id}` ? <Loader2 size={15} className="pf-cms-spin" aria-hidden /> : <Upload size={15} aria-hidden />}
                      {uploading === `project-${project.id}` ? "Uploading…" : "Upload cover photo"}
                      <input type="file" accept="image/*" hidden onChange={onProjectImageUpload(project.id)} disabled={uploading === `project-${project.id}`} />
                    </label>
                    {project.imageUrl && (
                      <button type="button" className="pf-cms-icon-btn pf-cms-icon-danger" onClick={() => patchProject(project.id, { imageUrl: "" })} aria-label="Remove cover photo" title="Remove cover photo">
                        <Trash2 size={15} />
                      </button>
                    )}
                    {project.imageUrl && isBase64Url(project.imageUrl) && (
                      <button
                        type="button"
                        className="pf-cms-icon-btn pf-cms-icon-warning"
                        onClick={onMigrateBase64}
                        title="Migrate Base64 image to Storage"
                      >
                        <RotateCcw size={14} aria-hidden /> Migrate
                      </button>
                    )}
                  </div>
                  <Field label="…or image URL" hint="Upload above for best results. Leave empty to show the engineering placeholder (or the PMS preview on the featured card).">
                    <input value={project.imageUrl} onChange={(e) => patchProject(project.id, { imageUrl: e.target.value })} placeholder="https://… (Supabase Storage URL)" />
                  </Field>
                  {project.imageUrl && isBase64Url(project.imageUrl) && (
                                        <p className="pf-cms-small-text">
                                          <small>• Base64 detected — use 'Migrate Base64 Photos to Storage' button to convert.</small>
                                        </p>
                                      )}
                </div>

                {/* Secondary field-photo thumbnails under the primary image */}
                <div className="pf-cms-subhead">
                  <h4>Gallery thumbnails (secondary field photos)</h4>
                  <span style={{ display: "inline-flex", gap: "0.4rem", flexWrap: "wrap" }}>
                    <label className="pf-cms-add-btn" style={{ cursor: uploading === `project-thumbs-multi-${project.id}` ? "wait" : "pointer" }}>
                      {uploading === `project-thumbs-multi-${project.id}` ? <Loader2 size={14} className="pf-cms-spin" aria-hidden /> : <Upload size={14} aria-hidden />}
                      {uploading === `project-thumbs-multi-${project.id}` ? "Uploading…" : "Upload photos"}
                      <input type="file" accept="image/*" multiple hidden onChange={onProjectThumbsMultiUpload(project.id)} disabled={uploading === `project-thumbs-multi-${project.id}`} />
                    </label>
                    <button
                      type="button"
                      className="pf-cms-add-btn"
                      onClick={() =>
                        patchProject(project.id, {
                          galleryImages: [
                            ...project.galleryImages,
                            { src: "", caption: "", alt: "" },
                          ],
                        })
                      }
                    >
                      <Plus size={14} aria-hidden /> Add thumbnail
                    </button>
                  </span>
                </div>
                {project.galleryImages.map((thumb, ti) => (
                  <div key={ti} className="pf-cms-media-card pf-cms-media-inline">
                    <CmsThumbPreview src={thumb.src} />
                    <div className="pf-cms-media-actions">
                      <label className="pf-cms-upload-btn">
                        {uploading === `project-thumb-${project.id}-${ti}` ? <Loader2 size={15} className="pf-cms-spin" aria-hidden /> : <Upload size={15} aria-hidden />}
                        {uploading === `project-thumb-${project.id}-${ti}` ? "Uploading…" : "Upload photo"}
                        <input type="file" accept="image/*" hidden onChange={onProjectThumbUpload(project.id, ti)} disabled={uploading === `project-thumb-${project.id}-${ti}`} />
                      </label>
                      {thumb.src && (
                        <button type="button" className="pf-cms-icon-btn pf-cms-icon-danger" onClick={() => patchProjectGalleryImage(project.id, ti, { src: "" })} aria-label="Remove photo" title="Remove photo">
                          <Trash2 size={15} />
                        </button>
                      )}
                      {thumb.src && isBase64Url(thumb.src) && (
                        <button
                          type="button"
                          className="pf-cms-icon-btn pf-cms-icon-warning"
                          onClick={onMigrateBase64}
                          title="Migrate Base64 image to Storage"
                        >
                          <RotateCcw size={14} aria-hidden /> Migrate
                        </button>
                      )}
                      <RowActions
                        onUp={() =>
                          patchProject(project.id, { galleryImages: move(project.galleryImages, ti, -1) })
                        }
                        onDown={() =>
                          patchProject(project.id, { galleryImages: move(project.galleryImages, ti, 1) })
                        }
                        onDelete={() =>
                          patchProject(project.id, {
                            galleryImages: project.galleryImages.filter((_, j) => j !== ti),
                          })
                        }
                        disableUp={ti === 0}
                        disableDown={ti === project.galleryImages.length - 1}
                      />
                    </div>
                    <Field label="Photo URL" hint="Upload above (auto-compressed to Supabase Storage) or paste a URL. Empty shows the engineering placeholder.">
                      <input value={thumb.src} onChange={(e) => patchProjectGalleryImage(project.id, ti, { src: e.target.value })} placeholder="https://… (Supabase Storage URL)" />
                    </Field>
                    <Field label="Caption (optional)" hint="Leave blank for a clean photo with no caption bar.">
                      <input value={thumb.caption} onChange={(e) => patchProjectGalleryImage(project.id, ti, { caption: e.target.value })} placeholder="Optional — e.g. Slab formwork & reinforcement fixing" />
                    </Field>
                    <Field label="Alt text">
                      <input value={thumb.alt} onChange={(e) => patchProjectGalleryImage(project.id, ti, { alt: e.target.value })} placeholder="Describe the photo for accessibility" />
                    </Field>
                                        {thumb.src && isBase64Url(thumb.src) && (
                                          <p className="pf-cms-small-text">
                                            <small>• Base64 detected — use 'Migrate Base64 Photos to Storage' button to convert.</small>
                                          </p>
                                        )}
                                      </div>
                ))}
                                {project.galleryImages.length === 0 && (
                  <p className="pf-cms-empty">No secondary thumbnails — add one above to show more field photos on this card.</p>
                )}
              </div>
            ))}
            {draft.projects.length === 0 && <p className="pf-cms-empty">No projects yet — add your first one above.</p>}
          </div>
        )}

        {tab === "gallery" && (
          <div className="pf-cms-section">
            <div className="pf-cms-subhead">
              <h4>Field Engineering &amp; Site Supervision Gallery</h4>
              <span style={{ display: "inline-flex", gap: "0.4rem", flexWrap: "wrap" }}>
                <label className="pf-cms-add-btn" style={{ cursor: uploading === "gallery-multi" ? "wait" : "pointer" }}>
                  {uploading === "gallery-multi" ? <Loader2 size={14} className="pf-cms-spin" aria-hidden /> : <Upload size={14} aria-hidden />}
                  {uploading === "gallery-multi" ? "Uploading…" : "Upload photos"}
                  <input type="file" accept="image/*" multiple hidden onChange={onGalleryMultiUpload} disabled={uploading === "gallery-multi"} />
                </label>
                <button
                  type="button"
                  className="pf-cms-add-btn"
                  onClick={() =>
                    setDraft((d) => ({
                      ...d,
                      gallery: [...d.gallery, { src: "", caption: "", alt: "" }],
                    }))
                  }
                >
                  <Plus size={14} aria-hidden /> Add photo
                </button>
              </span>
            </div>
            <p className="pf-cms-field-hint">
              Your real site photos, shown in the responsive gallery strip under Selected Work
              and in the full-size lightbox. Use <strong>Upload photos</strong> to select 10+
              phone photos at once — each is auto-compressed (≤1600px, ~150–220 KB at quality 0.85) and uploaded
              straight to Supabase Storage. Captions are completely optional: a readable label is
              auto-filled from the file name, and you can clear it to leave the photo clean with
              no caption bar. Empty slots show a clean engineering placeholder on the site.
            </p>
            {draft.gallery.map((photo, i) => (
              <div key={i} className="pf-cms-card">
                <div className="pf-cms-card-head">
                  <strong>{photo.caption || `Photo ${i + 1}`}</strong>
                  <RowActions
                    onUp={() => setDraft((d) => ({ ...d, gallery: move(d.gallery, i, -1) }))}
                    onDown={() => setDraft((d) => ({ ...d, gallery: move(d.gallery, i, 1) }))}
                    onDelete={() => setDraft((d) => ({ ...d, gallery: d.gallery.filter((_, j) => j !== i) }))}
                    disableUp={i === 0}
                    disableDown={i === draft.gallery.length - 1}
                  />
                </div>
                <div className="pf-cms-media-card pf-cms-media-inline">
                  <CmsThumbPreview src={photo.src} wide />
                  <div className="pf-cms-media-actions">
                    <label className="pf-cms-upload-btn">
                      {uploading === `gallery-${i}` ? <Loader2 size={15} className="pf-cms-spin" aria-hidden /> : <Upload size={15} aria-hidden />}
                      {uploading === `gallery-${i}` ? "Uploading…" : "Upload photo"}
                      <input type="file" accept="image/*" hidden onChange={onGalleryImageUpload(i)} disabled={uploading === `gallery-${i}`} />
                    </label>
                    {photo.src && (
                      <button type="button" className="pf-cms-icon-btn pf-cms-icon-danger" onClick={() => patchGalleryImage(i, { src: "" })} aria-label="Remove photo" title="Remove photo">
                        <Trash2 size={15} />
                      </button>
                    )}
                    {photo.src && isBase64Url(photo.src) && (
                      <button
                        type="button"
                        className="pf-cms-icon-btn pf-cms-icon-warning"
                        onClick={onMigrateBase64}
                        title="Migrate Base64 image to Storage"
                      >
                        <RotateCcw size={14} aria-hidden /> Migrate
                      </button>
                    )}
                  </div>
                  <Field label="Photo URL" hint="Upload above (auto-compressed to Supabase Storage) or paste a URL. Empty shows the engineering placeholder.">
                    <input value={photo.src} onChange={(e) => patchGalleryImage(i, { src: e.target.value })} placeholder="https://… (Supabase Storage URL)" />
                  </Field>
                  <Field label="Caption (optional)" hint="Leave blank for a clean full-bleed photo — no caption bar on the site.">
                    <input value={photo.caption} onChange={(e) => patchGalleryImage(i, { caption: e.target.value })} placeholder="Optional — e.g. RCC retaining wall reinforcement" />
                  </Field>
                  <Field label="Alt text">
                    <input value={photo.alt} onChange={(e) => patchGalleryImage(i, { alt: e.target.value })} placeholder="Describe the photo for accessibility" />
                  </Field>
                  {photo.src && isBase64Url(photo.src) && (
                                        <p className="pf-cms-small-text">
                                          <small>• Base64 detected — use 'Migrate Base64 Photos to Storage' button to convert.</small>
                                        </p>
                                      )}
                </div>
              </div>
            ))}
            {draft.gallery.length === 0 && <p className="pf-cms-empty">No gallery photos yet — add your first one above.</p>}
          </div>
        )}

        {tab === "services" && (
          <div className="pf-cms-section">
            <div className="pf-cms-subhead">
              <h4>Services (01–04)</h4>
              <button
                type="button"
                className="pf-cms-add-btn"
                onClick={() =>
                  setDraft((d) => ({
                    ...d,
                    services: [
                      ...d.services,
                      { num: `${String(d.services.length + 1).padStart(2, "0")}.`, title: "New Service", text: "Describe this service…", points: ["Point one"] },
                    ],
                  }))
                }
              >
                <Plus size={14} aria-hidden /> Add service
              </button>
            </div>
            {draft.services.map((service, i) => (
              <div key={i} className="pf-cms-card">
                <div className="pf-cms-card-head">
                  <strong>{service.num} {service.title || "Untitled service"}</strong>
                  <RowActions
                    onUp={() => setDraft((d) => ({ ...d, services: move(d.services, i, -1) }))}
                    onDown={() => setDraft((d) => ({ ...d, services: move(d.services, i, 1) }))}
                    onDelete={() => setDraft((d) => ({ ...d, services: d.services.filter((_, j) => j !== i) }))}
                    disableUp={i === 0}
                    disableDown={i === draft.services.length - 1}
                  />
                </div>
                <div className="pf-cms-grid-2 pf-cms-grid-service">
                  <Field label="Number">
                    <input value={service.num} onChange={(e) => patchService(i, { num: e.target.value })} placeholder="01." />
                  </Field>
                  <Field label="Title">
                    <input value={service.title} onChange={(e) => patchService(i, { title: e.target.value })} />
                  </Field>
                </div>
                <Field label="Description">
                  <textarea rows={3} value={service.text} onChange={(e) => patchService(i, { text: e.target.value })} />
                </Field>
                <Field label="Bullet points (one per line)">
                  <textarea
                    rows={3}
                    value={service.points.join("\n")}
                    onChange={(e) => patchService(i, { points: e.target.value.split("\n") })}
                  />
                </Field>
              </div>
            ))}
            {draft.services.length === 0 && <p className="pf-cms-empty">No services yet — add your first one above.</p>}
          </div>
        )}

        {tab === "timeline" && (
          <div className="pf-cms-section">
            <div className="pf-cms-subhead">
              <h4>Education &amp; Experience</h4>
              <button
                type="button"
                className="pf-cms-add-btn"
                onClick={() =>
                  setDraft((d) => ({
                    ...d,
                    timeline: [...d.timeline, { period: "Period", title: "New Milestone", org: "Organization", text: "Details…" }],
                  }))
                }
              >
                <Plus size={14} aria-hidden /> Add milestone
              </button>
            </div>
            {draft.timeline.map((item, i) => (
              <div key={i} className="pf-cms-card">
                <div className="pf-cms-card-head">
                  <strong>{item.title || "Untitled milestone"}</strong>
                  <RowActions
                    onUp={() => setDraft((d) => ({ ...d, timeline: move(d.timeline, i, -1) }))}
                    onDown={() => setDraft((d) => ({ ...d, timeline: move(d.timeline, i, 1) }))}
                    onDelete={() => setDraft((d) => ({ ...d, timeline: d.timeline.filter((_, j) => j !== i) }))}
                    disableUp={i === 0}
                    disableDown={i === draft.timeline.length - 1}
                  />
                </div>
                <div className="pf-cms-grid-2">
                  <Field label="Period label">
                    <input value={item.period} onChange={(e) => patchTimeline(i, { period: e.target.value })} placeholder="Education · Completed" />
                  </Field>
                  <Field label="Title">
                    <input value={item.title} onChange={(e) => patchTimeline(i, { title: e.target.value })} />
                  </Field>
                </div>
                <Field label="Organization">
                  <input value={item.org} onChange={(e) => patchTimeline(i, { org: e.target.value })} />
                </Field>
                <Field label="Description">
                  <textarea rows={3} value={item.text} onChange={(e) => patchTimeline(i, { text: e.target.value })} />
                </Field>
              </div>
            ))}
            {draft.timeline.length === 0 && <p className="pf-cms-empty">No milestones yet — add your first one above.</p>}
          </div>
        )}

        {tab === "faqs" && (
          <div className="pf-cms-section">
            <div className="pf-cms-subhead">
              <h4>Frequently Asked Questions</h4>
              <button
                type="button"
                className="pf-cms-add-btn"
                onClick={() => setDraft((d) => ({ ...d, faqs: [...d.faqs, { q: "New question?", a: "Answer…" }] }))}
              >
                <Plus size={14} aria-hidden /> Add FAQ
              </button>
            </div>
            {draft.faqs.map((faq, i) => (
              <div key={i} className="pf-cms-card">
                <div className="pf-cms-card-head">
                  <strong>{faq.q || "Untitled question"}</strong>
                  <RowActions
                    onUp={() => setDraft((d) => ({ ...d, faqs: move(d.faqs, i, -1) }))}
                    onDown={() => setDraft((d) => ({ ...d, faqs: move(d.faqs, i, 1) }))}
                    onDelete={() => setDraft((d) => ({ ...d, faqs: d.faqs.filter((_, j) => j !== i) }))}
                    disableUp={i === 0}
                    disableDown={i === draft.faqs.length - 1}
                  />
                </div>
                <Field label="Question">
                  <input value={faq.q} onChange={(e) => patchFaq(i, { q: e.target.value })} />
                </Field>
                <Field label="Answer">
                  <textarea rows={4} value={faq.a} onChange={(e) => patchFaq(i, { a: e.target.value })} />
                </Field>
              </div>
            ))}
            {draft.faqs.length === 0 && <p className="pf-cms-empty">No FAQs yet — add your first one above.</p>}
          </div>
        )}
      </div>

      <div className="pf-cms-foot">
        <span className={`pf-cms-dirty${isDirty ? " dirty" : ""}`} role="status" aria-live="polite">
          {isDirty ? "● Unsaved changes" : "✓ All changes saved"}
        </span>
        <div className="pf-cms-foot-actions">
          <button type="button" className="pf-cms-reset-btn" onClick={handleResetDefaults} disabled={saving}>
            <RotateCcw size={15} aria-hidden /> Restore defaults
          </button>
          <button type="button" className="pf-cms-save-btn" onClick={handleSave} disabled={saving || !isDirty}>
            {saving ? <Loader2 size={16} className="pf-cms-spin" aria-hidden /> : <Save size={16} aria-hidden />}
            {saving ? "Saving…" : "Save Website Content"}
          </button>
        </div>
      </div>
    </div>
  );
}

/* ------------------------------------------------------------------ */
/* Drawer wrapper — floating editor used on the public portfolio.      */
/* ------------------------------------------------------------------ */

export function PortfolioCmsDrawer({
  open,
  initialData,
  onClose,
  onSaved,
  onSignOut,
}: {
  open: boolean;
  initialData: PortfolioCmsData;
  onClose: () => void;
  onSaved: (data: PortfolioCmsData) => void;
  onSignOut?: () => void;
}) {
  const drawerRef = useRef<HTMLDivElement>(null);

  /* Escape closes, body scroll locks, and focus is trapped inside the
     drawer while it is open (accessibility for the modal dialog). */
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        onClose();
        return;
      }
      if (e.key !== "Tab") return;
      const root = drawerRef.current;
      if (!root) return;
      const focusable = Array.from(
        root.querySelectorAll<HTMLElement>(
          'button:not([disabled]), input:not([disabled]), textarea:not([disabled]), select:not([disabled]), a[href], [tabindex]:not([tabindex="-1"])',
        ),
      ).filter((el) => el.offsetParent !== null);
      if (focusable.length === 0) return;
      const first = focusable[0];
      const last = focusable[focusable.length - 1];
      if (e.shiftKey && document.activeElement === first) {
        e.preventDefault();
        last.focus();
      } else if (!e.shiftKey && document.activeElement === last) {
        e.preventDefault();
        first.focus();
      }
    };
    document.addEventListener("keydown", onKey);
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    /* Move focus into the drawer on open. */
    const t = window.setTimeout(() => {
      drawerRef.current
        ?.querySelector<HTMLElement>('button:not([disabled]), input:not([disabled]), textarea:not([disabled])')
        ?.focus();
    }, 50);
    return () => {
      document.removeEventListener("keydown", onKey);
      document.body.style.overflow = prevOverflow;
      window.clearTimeout(t);
    };
  }, [open, onClose]);

  if (!open) return null;
  return (
    <div className="pf-cms-backdrop" role="dialog" aria-modal="true" aria-label="Website CMS editor" onClick={onClose}>
      <div className="pf-cms-drawer" ref={drawerRef} onClick={(e) => e.stopPropagation()}>
        <PortfolioCmsEditor initialData={initialData} onSaved={onSaved} onClose={onClose} onSignOut={onSignOut} />
      </div>
    </div>
  );
}

/** Floating trigger shown only to the Super Admin on `/`. */
export function PortfolioCmsFab({ onClick }: { onClick: () => void }) {
  return (
    <button type="button" className="pf-cms-fab" onClick={onClick} title="Open the Website CMS editor">
      <Pencil size={16} aria-hidden /> Edit Website (Super Admin)
    </button>
  );
}