import { useRef, useState, type ChangeEvent } from "react";
import { FileText, Image as ImageIcon, Upload, Eye, Download, Replace, Trash2, Loader2, AlertTriangle, CheckCircle2 } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { cn } from "@/lib/utils";
import {
  uploadVaultDoc, removeVaultDoc, resolveDocUrl, formatDocSize, validateDocFile,
  type VaultDoc, type VaultDocKey,
} from "./docStore";
import { useUiLang } from "./i18n";

interface Props {
  label: string;
  hint?: string;
  doc: VaultDoc | null;
  userId: string | null;
  isDemo: boolean;
  docKey: VaultDocKey;
  /** Storage category name used in the object path (e.g. "company_registration"). */
  docCategory: string;
  /** Relevant fiscal year for the object path (optional, e.g. "2082/83"). */
  fiscalYear?: string;
  onChange: (doc: VaultDoc | null) => void;
  /** When true, a missing file renders the red non-responsive warning. */
  mandatory?: boolean;
  missingWarning?: string;
}

export function VaultDocUpload({ label, hint, doc, userId, isDemo, docKey, docCategory, fiscalYear, onChange, mandatory = true, missingWarning }: Props) {
  const lang = useUiLang();
  const np = lang === "np";
  const inputRef = useRef<HTMLInputElement>(null);
  const [busy, setBusy] = useState(false);
  const [previewOpen, setPreviewOpen] = useState(false);
  const [previewUrl, setPreviewUrl] = useState<string>("");
  const [previewLoading, setPreviewLoading] = useState(false);

  const handleFile = async (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file) return;
    const err = validateDocFile(file);
    if (err) { toast.error(err); return; }
    setBusy(true);
    try {
      const next = await uploadVaultDoc(file, { userId, isDemo, docKey, docCategory, fiscalYear });
      if (doc) await removeVaultDoc(doc);
      onChange(next);
      toast.success(
        next.source === "storage"
          ? (np ? `${label} सुरक्षित भल्टमा अपलोड भयो ☁️` : `${label} uploaded to secure vault ☁️`)
          : (np ? `${label} स्थानीय रूपमा सेभ भयो (Demo Sandbox) 💾` : `${label} saved locally (Demo Sandbox) 💾`),
      );
    } catch (ex) {
      toast.error(ex instanceof Error ? ex.message : (np ? "अपलोड असफल — सानो PDF/JPG/PNG प्रयास गर्नुहोस्।" : "Upload failed — try a smaller PDF/JPG/PNG."));
    } finally {
      setBusy(false);
    }
  };

  const handleRemove = async () => {
    setBusy(true);
    try {
      await removeVaultDoc(doc);
      onChange(null);
      toast.success(np ? "कागजात भल्टबाट हटाइयो।" : "Document removed from vault.");
    } finally {
      setBusy(false);
    }
  };

  const openPreview = async () => {
    if (!doc) return;
    setPreviewLoading(true);
    try {
      const url = await resolveDocUrl(doc);
      setPreviewUrl(url);
      setPreviewOpen(true);
    } catch (ex) {
      toast.error(ex instanceof Error ? ex.message : (np ? "कागजात खोल्न सकिएन।" : "Could not open document."));
    } finally {
      setPreviewLoading(false);
    }
  };

  const isImage = doc?.mimeType?.startsWith("image/");

  return (
    <div className="space-y-1.5">
      <span className="text-xs font-semibold text-slate-600 flex items-center gap-1.5">
        {label}
        {mandatory && <Badge className="bg-red-600 text-white border-0 rounded-full text-[9px] px-1.5 py-0">{np ? "अनिवार्य PDF" : "MANDATORY PDF"}</Badge>}
      </span>
      {hint && <p className="text-[11px] text-slate-400 leading-snug">{hint}</p>}
      <input
        ref={inputRef}
        type="file"
        accept="application/pdf,image/jpeg,image/png,image/jpg,.pdf,.jpg,.jpeg,.png"
        className="hidden"
        onChange={handleFile}
        aria-label={label}
      />
      {doc ? (
        <div className="flex flex-wrap items-center gap-2 rounded-xl border border-emerald-300 bg-emerald-50 px-3 py-2">
          {isImage ? <ImageIcon className="h-4 w-4 text-emerald-700 shrink-0" /> : <FileText className="h-4 w-4 text-emerald-700 shrink-0" />}
          <div className="flex-1 min-w-[140px]">
            <p className="text-xs font-bold text-emerald-900 truncate max-w-[260px]" title={doc.fileName}>{doc.fileName}</p>
            <p className="text-[10px] text-emerald-700 font-medium">
              {formatDocSize(doc.sizeBytes)} · {doc.source === "storage" ? "☁️ Supabase Storage" : (np ? "💾 Demo (स्थानीय)" : "💾 Demo (local)")} · {new Date(doc.uploadedAt).toLocaleDateString("en-GB")}
            </p>
          </div>
          <Badge className="bg-emerald-600 text-white border-0 rounded-full text-[10px]">{np ? "✅ अपलोड भयो र तयार छ" : "✅ Uploaded & Ready"}</Badge>
          <Button size="sm" variant="outline" className="rounded-full h-7 text-[11px] font-bold bg-white" onClick={openPreview} disabled={previewLoading || busy}>
            {previewLoading ? <Loader2 className="h-3 w-3 animate-spin mr-1" /> : <Eye className="h-3 w-3 mr-1" />} {np ? "PDF हेर्नुहोस्" : "View PDF"}
          </Button>
          <Button size="sm" variant="outline" className="rounded-full h-7 text-[11px] font-bold bg-white" onClick={() => inputRef.current?.click()} disabled={busy}>
            <Replace className="h-3 w-3 mr-1" /> {np ? "फाइल बदल्नुहोस्" : "Replace File"}
          </Button>
          <Button size="sm" variant="ghost" className="rounded-full h-7 text-red-500 hover:bg-red-50 px-2" onClick={handleRemove} disabled={busy} title={np ? "कागजात हटाउनुहोस्" : "Remove document"}>
            <Trash2 className="h-3.5 w-3.5" />
          </Button>
        </div>
      ) : (
        <div className={cn("rounded-xl border-2 border-dashed px-3 py-3", mandatory ? "border-red-300 bg-red-50/60" : "border-slate-300 bg-white")}>
          <div className="flex flex-wrap items-center gap-2">
            <Button
              size="sm"
              className={cn("rounded-full h-8 text-xs font-bold", mandatory ? "bg-red-600 hover:bg-red-700 text-white" : "bg-[#0B1F3A] hover:bg-[#12305c] text-white")}
              onClick={() => inputRef.current?.click()}
              disabled={busy}
            >
              {busy ? <Loader2 className="h-3.5 w-3.5 animate-spin mr-1.5" /> : <Upload className="h-3.5 w-3.5 mr-1.5" />}
              {np ? "PDF / तस्बिर अपलोड गर्नुहोस्" : "Upload PDF / Image"}
            </Button>
            <span className="text-[11px] text-slate-500 font-medium">{np ? "PDF, JPG वा PNG · बढीमा 10 MB" : "PDF, JPG or PNG · max 10 MB"}</span>
          </div>
          {mandatory && missingWarning && (
            <p className="mt-2 text-xs font-bold text-red-700 flex items-center gap-1.5">
              <AlertTriangle className="h-3.5 w-3.5 shrink-0" /> {missingWarning}
            </p>
          )}
        </div>
      )}

      <Dialog open={previewOpen} onOpenChange={setPreviewOpen}>
        <DialogContent className="rounded-3xl max-w-3xl max-h-[90vh] flex flex-col">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2 text-base">
              <FileText className="h-5 w-5 text-[#0B1F3A]" />
              <span className="truncate">{doc?.fileName}</span>
            </DialogTitle>
            <DialogDescription className="flex items-center gap-1.5">
              <CheckCircle2 className="h-3.5 w-3.5 text-emerald-600" />
              {label} · {doc ? formatDocSize(doc.sizeBytes) : ""} · {doc?.source === "storage" ? "Supabase Storage (contractor-docs)" : (np ? "Demo स्थानीय प्रतिलिपि" : "Demo local copy")}
            </DialogDescription>
          </DialogHeader>
          <div className="flex-1 min-h-[320px] rounded-2xl border border-slate-200 overflow-hidden bg-slate-50">
            {previewUrl && (isImage ? (
              <img src={previewUrl} alt={doc?.fileName} className="w-full h-full object-contain max-h-[60vh]" />
            ) : (
              <iframe src={previewUrl} title={doc?.fileName} className="w-full h-[60vh]" />
            ))}
          </div>
          <div className="flex justify-end gap-2">
            <Button variant="outline" className="rounded-full" onClick={() => setPreviewOpen(false)}>{np ? "बन्द गर्नुहोस्" : "Close"}</Button>
            {previewUrl && (
              <a href={previewUrl} download={doc?.fileName} target="_blank" rel="noopener noreferrer">
                <Button className="rounded-full bg-[#0B1F3A] hover:bg-[#12305c] text-white font-bold">
                  <Download className="h-4 w-4 mr-1.5" /> {np ? "PDF डाउनलोड गर्नुहोस्" : "Download PDF"}
                </Button>
              </a>
            )}
          </div>
        </DialogContent>
      </Dialog>
    </div>
  );
}
