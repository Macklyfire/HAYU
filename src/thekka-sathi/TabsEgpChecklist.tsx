import { useState } from "react";
import { ShieldAlert, EyeOff, FileCheck2, FileText, Users, Calculator, Lock, Printer, Download, Loader2, CheckCircle2, XCircle, Eye, EyeOff as EyeOffIcon, Package, AlertTriangle } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Badge } from "@/components/ui/badge";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { cn } from "@/lib/utils";
import type { EgpChecklistData } from "./state";
import { JV_DOC_DEFS, jvPartnerLabel, type EgpItem } from "./egp";
import type { VaultDoc } from "./docStore";
import { openDoc, resolveDocUrl, downloadDocumentPack, type PackEntry } from "./docStore";
import { useUiLang } from "./i18n";

export interface EgpTabProps {
  egp: EgpChecklistData;
  setEgp: (u: (p: EgpChecklistData) => EgpChecklistData) => void;
  isJV: boolean;
  techItems: EgpItem[];
  priceItems: EgpItem[];
  score: number;
  readyForScore: number;
  totalForScore: number;
  nonResponsiveRisk: boolean;
  missingItems: EgpItem[];
  jvMissingLabels: string[];
  jvMissingLabelsNp?: string[];
  jvDocTotal: number;
  jvDocReady: number;
  jvPartnerIndices: number[];
  partnerNames: string[];
  partnerShares: string[];
  jvShareTotal: number;
  jvShareValid: boolean;
  onPrint: () => void;
  onExport: () => void;
  isPrinting: boolean;
  isExporting: boolean;
  /** Master Vault documents auto-synced into this checklist. */
  vaultDocs?: {
    companyRegDoc: VaultDoc | null;
    vatPanDoc: VaultDoc | null;
    licenseRenewalDoc: VaultDoc | null;
    taxDoc: VaultDoc | null;
    signatoryDoc: VaultDoc | null;
    auditDoc: VaultDoc | null;
  };
  /** Exact red warnings for missing/expired mandatory vault PDFs. */
  vaultBlockers?: string[];
  /** Time-extension countdown (days left; negative = expired). */
  taxDaysLeft?: number | null;
  isTaxExtension?: boolean;
  packName?: string;
}

// Dark-mode badge styles
const badgePassCls = "rounded-full bg-emerald-500 text-slate-950 font-bold shadow-sm border-emerald-400";
const badgeFailCls = "rounded-full bg-red-500 text-white font-bold shadow-sm border-red-400";
const badgeWarnCls = "rounded-full bg-amber-500 text-white font-bold shadow-sm border-amber-400";

export function EgpChecklistTab(props: EgpTabProps) {
  const {
    egp, setEgp, isJV, techItems, priceItems, score, readyForScore, totalForScore,
    nonResponsiveRisk, missingItems, jvMissingLabels, jvMissingLabelsNp = [], jvDocTotal, jvDocReady,
    jvPartnerIndices, partnerNames, partnerShares, jvShareTotal, jvShareValid,
    onPrint, onExport, isPrinting, isExporting,
    vaultDocs, vaultBlockers = [], taxDaysLeft = null, isTaxExtension = false, packName = "Tender-Document-Pack",
  } = props;
  const lang = useUiLang();
  const np = lang === "np";
  const setEgpReady = (field: keyof EgpChecklistData, v: boolean) => setEgp((p) => ({ ...p, [field]: v }));
  const activeCount = [...techItems, ...priceItems].filter((i) => i.active).length;

  // Inline signed-URL previews inside the checklist rows. Keyed by item id;
  // the URL is resolved on demand (1-hour signed URL for storage docs,
  // data URL for demo docs) and cached for the session.
  const [previewUrls, setPreviewUrls] = useState<Record<string, string>>({});
  const [previewOpen, setPreviewOpen] = useState<Record<string, boolean>>({});
  const [previewBusy, setPreviewBusy] = useState<Record<string, boolean>>({});

  const togglePreview = async (itemId: string, doc: VaultDoc) => {
    if (previewOpen[itemId]) {
      setPreviewOpen((p) => ({ ...p, [itemId]: false }));
      return;
    }
    if (!previewUrls[itemId]) {
      setPreviewBusy((p) => ({ ...p, [itemId]: true }));
      try {
        const url = await resolveDocUrl(doc);
        setPreviewUrls((p) => ({ ...p, [itemId]: url }));
      } catch (ex) {
        toast.error(ex instanceof Error ? ex.message : (np ? "पूर्वावलोकन लोड गर्न सकिएन।" : "Could not load preview."));
        setPreviewBusy((p) => ({ ...p, [itemId]: false }));
        return;
      }
      setPreviewBusy((p) => ({ ...p, [itemId]: false }));
    }
    setPreviewOpen((p) => ({ ...p, [itemId]: true }));
  };

  const docForItem = (id: string): VaultDoc | null => {
    if (!vaultDocs) return null;
    switch (id) {
      case "firmReg": return vaultDocs.companyRegDoc;
      case "vatPan": return vaultDocs.vatPanDoc;
      case "businessLicense": return vaultDocs.licenseRenewalDoc;
      case "taxClearance": return vaultDocs.taxDoc;
      case "poa": return vaultDocs.signatoryDoc;
      default: return null;
    }
  };

  const handleViewDoc = async (doc: VaultDoc) => {
    try { await openDoc(doc); }
    catch (ex) { toast.error(ex instanceof Error ? ex.message : (np ? "कागजात खोल्न सकिएन।" : "Could not open document.")); }
  };

  const handleDownloadPack = async () => {
    if (!vaultDocs) return;
    const entries: PackEntry[] = [
      { label: "Company Registration Certificate", doc: vaultDocs.companyRegDoc as VaultDoc },
      { label: "VAT & PAN Registration Certificate", doc: vaultDocs.vatPanDoc as VaultDoc },
      { label: "Renewed License & Renewal Receipt", doc: vaultDocs.licenseRenewalDoc as VaultDoc },
      { label: "Tax Clearance / Extension", doc: vaultDocs.taxDoc as VaultDoc },
      { label: "Signatory Citizenship / ID & Board Resolution", doc: vaultDocs.signatoryDoc as VaultDoc },
      { label: "Audited Financial Statements (FIN-1 & FIN-2)", doc: vaultDocs.auditDoc as VaultDoc },
    ].filter((e) => e.doc);
    if (entries.length === 0) {
      toast.error(np ? "अहिलेसम्म भल्टमा कुनै PDF अपलोड भएको छैन — पहिले Master Vault (चरण १–२) मा कागजात अपलोड गर्नुहोस्।" : "No vault PDFs uploaded yet — upload documents in the Master Vault (Steps 1–2) first.");
      return;
    }
    try {
      const r = await downloadDocumentPack(entries, packName);
      toast.success(r.zipped
        ? (np ? `Tender Document Pack डाउनलोड भयो — ${r.count} PDF ZIP मा। e-GP मा तयार गरिएको Bidding Forms सँगै संलग्न गर्नुहोस्।` : `Tender Document Pack downloaded — ${r.count} PDF(s) zipped. Attach alongside your generated Bidding Forms in e-GP.`)
        : (np ? `${r.count} PDF छुट्टाछुट्टै डाउनलोड भयो (ZIP उपलब्ध छैन)।` : `Downloaded ${r.count} PDF(s) individually (ZIP unavailable).`));
    } catch (ex) {
      toast.error(ex instanceof Error ? ex.message : (np ? "Pack डाउनलोड असफल — फाइलहरू छुट्टाछुट्टै डाउनलोड गर्नुहोस्।" : "Pack download failed — try downloading files individually."));
    }
  };

  const reqBadge = (it: EgpItem) => {
      if (!it.active) return <Badge variant="secondary">{np ? "लागू हुँदैन" : "N/A"}</Badge>;
      if (it.requirement.startsWith("Mandatory") && !it.requirement.includes("Conditional")) return <Badge className={badgeFailCls}>{np ? "अनिवार्य" : "Mandatory"}</Badge>;
      return <Badge className={badgeWarnCls}>{np ? "सशर्त अनिवार्य" : "Conditional Mandatory"}</Badge>;
    };
  const renderItemRow = (it: EgpItem, part: "A" | "B") => {
    const fieldMap: Record<string, keyof EgpChecklistData> = {
      techLetter: "techLetterReady", bidSecurity: "bidSecurityReady", firmReg: "firmRegReady", vatPan: "vatPanReady",
      businessLicense: "businessLicenseReady", taxClearance: "taxClearanceReady", poa: "poaReady", jvAgreement: "jvAgreementReady",
      qualificationDocs: "qualificationDocsReady", techAdditional: "techAdditionalReady", priceLetter: "priceLetterReady",
      boq: "boqReady", priceAdjustment: "priceAdjustmentReady", priceAdditional: "priceAdditionalReady",
    };
    const field = fieldMap[it.id];
    const checked = it.active ? it.ready : false;
    const vaultDoc = docForItem(it.id);
    const isVaultRow = ["firmReg", "vatPan", "businessLicense", "taxClearance", "poa"].includes(it.id);
    return (
      <div key={it.id} className={cn("flex flex-wrap items-start justify-between gap-3 rounded-xl border px-4 py-3", !it.active ? "border-slate-700/70 bg-slate-900/50 opacity-75" : it.ready ? "border-emerald-700/70 bg-emerald-900/50" : "border-red-700/70 bg-red-900/50")}>
        <div className="flex items-start gap-3 min-w-[260px] flex-1">
          <Input className="bg-slate-900 border-slate-700 text-slate-100 placeholder:text-slate-300 mt-1 h-5 w-5 accent-emerald-600 shrink-0" type="checkbox" checked={checked} disabled={!it.active || isVaultRow} onChange={(e) => field && setEgpReady(field, e.target.checked)} aria-label={`${part}${it.no} ${it.title} ready`} />
          <div>
            <p className="text-sm font-semibold text-slate-100">{part}{it.no}. {np && it.titleNp ? it.titleNp : it.title}</p>
            <p className="text-xs text-slate-300 mt-0.5">{it.note}</p>
            <div className="flex flex-wrap gap-1.5 mt-1.5">
              {reqBadge(it)}
              <Badge variant="outline">{it.format}</Badge>
              {it.active ? (it.ready ? <Badge variant="success">{np ? "तयार छ" : "READY"}</Badge> : <Badge variant="destructive">{np ? "छैन" : "MISSING"}</Badge>) : <Badge variant="secondary">{np ? "लागू हुँदैन" : "NOT APPLICABLE"}</Badge>}
              {isVaultRow && it.active && (vaultDoc
                ? <Badge className="bg-emerald-600 text-white border-0">{np ? "✅ अपलोड भयो र तयार छ" : "✅ Uploaded & Ready"}</Badge>
                : <Badge className="bg-red-600 text-white border-0">{np ? "⚠️ भल्ट PDF छैन" : "⚠️ Vault PDF Missing"}</Badge>)}
            </div>
            {isVaultRow && it.active && !vaultDoc && (
              <p className="text-[11px] font-bold text-red-400 mt-1.5 flex items-center gap-1">
                <AlertTriangle className="h-3 w-3 shrink-0" />
                {np ? "Master Vault (Steps 1–2) मा असली PDF अपलोड गर्नुहोस् — फाइल रेकर्डमा भएपछि मात्र यो पङ्क्ति ✅ हुन्छ।" : "Upload the actual PDF in Master Vault (Steps 1–2) — this row auto-marks ✅ only when the file is on record."}
              </p>
            )}
          </div>
        </div>
        <div className="flex flex-col items-end gap-1.5 shrink-0">
          {it.active && <span className="text-xs font-semibold text-slate-300">{it.ready ? (np ? "✓ अपलोड भयो" : "✓ Uploaded") : (np ? "✗ अपलोड भएको छैन" : "✗ Not uploaded")}</span>}
          {isVaultRow && vaultDoc && (
            <>
              <Button size="sm" variant="outline" className="rounded-full h-7 text-[11px] font-bold bg-slate-900/70 text-slate-100" onClick={() => handleViewDoc(vaultDoc)}>
                <Eye className="h-3 w-3 mr-1" /> {np ? "PDF हेर्नुहोस् / डाउनलोड गर्नुहोस्" : "View / Download PDF"}
              </Button>
              <Button size="sm" variant="ghost" data-testid={`egp-preview-${it.id}`} className="rounded-full h-7 text-[11px] font-bold text-violet-400 hover:bg-violet-900/30" onClick={() => togglePreview(it.id, vaultDoc)} disabled={!!previewBusy[it.id]}>
                {previewBusy[it.id] ? <Loader2 className="h-3 w-3 mr-1 animate-spin" /> : previewOpen[it.id] ? <EyeOffIcon className="h-3 w-3 mr-1" /> : <Eye className="h-3 w-3 mr-1" />}
                {previewOpen[it.id] ? (np ? "प्रिभ्यू लुकाउनुहोस्" : "Hide Preview") : (np ? "PDF प्रिभ्यू" : "Preview PDF")}
              </Button>
            </>
          )}
        </div>
        {isVaultRow && vaultDoc && previewOpen[it.id] && previewUrls[it.id] && (
          <div data-testid={`egp-preview-panel-${it.id}`} className="w-full mt-3 rounded-xl border border-violet-500/40 bg-slate-900/70 text-slate-100 overflow-hidden">
            <div className="flex items-center justify-between px-3 py-1.5 bg-violet-500/20 border-b border-violet-500/40">
              <span className="text-[11px] font-bold text-violet-300 truncate">{vaultDoc.fileName}</span>
              <span className="text-[10px] font-medium text-violet-400 shrink-0 ml-2">
                {vaultDoc.source === "storage" ? (np ? "Signed URL · १ घण्टा" : "Signed URL · 1h") : (np ? "Demo स्थानीय प्रतिलिपि" : "Demo local copy")}
              </span>
            </div>
            {vaultDoc.mimeType?.startsWith("image/") ? (
              <img src={previewUrls[it.id]} alt={vaultDoc.fileName} className="w-full max-h-[420px] object-contain bg-slate-900/60" />
            ) : (
              <iframe src={previewUrls[it.id]} title={vaultDoc.fileName} className="w-full h-[420px] bg-slate-900/70 text-slate-100" />
            )}
          </div>
        )}
      </div>
    );
  };

  return (
    <div className="space-y-6">
      <div className="rounded-xl border border-violet-500/40 bg-violet-950/60 px-4 py-3 text-sm leading-relaxed text-violet-200">
        {np ? <><span className="font-semibold">PPMO e-GP अनिवार्य कागजात जाँच सूची र Non-Responsive जोखिम जाँच</span> — <strong>ITB 21.1(b) (Works 1S2E) / ITB 23.1(b) (Goods 1S2E)</strong> मा आधारित। दुई खाम पेस: Technical Bid (भाग A, १० वटा) र Price Bid (भाग B, ४ वटा)। कुनै <strong>अनिवार्य</strong> (वा सक्रिय सशर्त अनिवार्य) कागजात छुटेमा Note (a) non-responsive जोखिम हुन्छ।</> : <><span className="font-semibold">PPMO e-GP Mandatory Document Checklist &amp; Non-Responsive Risk Gatekeeper</span> — based on <strong>ITB 21.1(b) (Works 1S2E) / ITB 23.1(b) (Goods 1S2E)</strong>. Two-envelope submission: Technical Bid (Part A, 10 items) and Price Bid (Part B, 4 items). Any missing <strong>Mandatory</strong> (or active Conditional Mandatory) document triggers the Note (a) non-responsive risk.</>}</div>

      <div className={cn("rounded-xl border-2 px-4 py-3 text-sm leading-relaxed", nonResponsiveRisk ? "border-red-600 bg-red-900/50 text-red-200" : "border-emerald-600 bg-emerald-900/50 text-emerald-200")}>
        <span className="flex items-center gap-2 font-bold text-base">
          {nonResponsiveRisk ? <><ShieldAlert className="w-5 h-5 shrink-0 text-red-400" /> {np ? "⚠️ NON-RESPONSIVE जोखिम (Note a)" : "⚠️ NON-RESPONSIVE RISK (Note a)"}</> : <><CheckCircle2 className="w-5 h-5 shrink-0 text-emerald-400" /> {np ? "e-GP तयार — NON-RESPONSIVE जोखिम छैन" : "e-GP READY — NO NON-RESPONSIVE RISK"}</>}</span>
        {nonResponsiveRisk ? (
          <p className="mt-1 font-semibold">{np ? <>⚠️ NON-RESPONSIVE जोखिम (Note a): अनिवार्य कागजात छुटेमा Technical मूल्याङ्कनमा बोलपत्र स्वतः रद्ध हुन्छ। {missingItems.length > 0 && <>छुटेको: {missingItems.map((i) => i.titleNp || i.title).join("; ")}।</>} {jvMissingLabels.length > 0 && <>JV पार्टनर कागजात छुटेको: {(jvMissingLabelsNp.length ? jvMissingLabelsNp : jvMissingLabels).join("; ")}।</>} {isJV && !jvShareValid && <>JV सेयर जम्मा {jvShareTotal.toFixed(1)}% छ (१००% हुनुपर्छ)।</>}</> : <>⚠️ NON-RESPONSIVE RISK (Note a): Missing mandatory document(s) will cause automatic bid rejection during Technical Evaluation. {missingItems.length > 0 && <>Missing: {missingItems.map((i) => i.title).join("; ")}.</>} {jvMissingLabels.length > 0 && <>JV partner documents missing: {jvMissingLabels.join("; ")}.</>} {isJV && !jvShareValid && <>JV shares sum to {jvShareTotal.toFixed(1)}% (must be 100%).</>}</>}</p>
        ) : (
          <p className="mt-1 font-semibold">{np ? "सबै सक्रिय अनिवार्य कागजातहरू तयार छन्। e-GP मा पेस गर्न सक्नुहुन्छ — Technical खामका लागि तलको गोपनीयता चेतावनी सम्झनुहोस्।" : "All active mandatory documents are verified ready. You may proceed to e-GP submission — keep the Confidentiality Guard below in mind for the Technical envelope."}</p>
        )}
      </div>

      {vaultBlockers.length > 0 && (
        <div className="rounded-xl border-2 border-red-600 bg-red-600 text-white px-4 py-3 text-sm leading-relaxed shadow-lg">
          <span className="flex items-center gap-2 font-extrabold text-base">
            <ShieldAlert className="w-5 h-5 shrink-0" /> {np ? "🚫 १००% बोलपत्र तयार रोकियो — e-GP पेस गर्नुअघि भल्ट PDF चाहिन्छ" : "🚫 100% BID READY BLOCKED — Vault PDFs Required Before e-GP Submission"}
          </span>
          <ul className="mt-2 space-y-1 font-semibold list-disc pl-5">
            {vaultBlockers.map((b, i) => <li key={i}>{b}</li>)}
          </ul>
          <p className="mt-2 text-xs font-medium opacity-90">{np ? "Master Vault Steps 1–2 मा असली PDF/JPG/PNG फाइलहरू अपलोड गर्नुहोस्। प्रत्येक जाँच पङ्क्ति PDF रेकर्डमा र मान्य भएपछि मात्र ✅ अपलोड भयो र तयार छ हुन्छ।" : "Upload the actual PDF/JPG/PNG files in Master Vault Steps 1–2. Each checklist row auto-marks ✅ Uploaded & Ready only when its PDF is on record and valid."}</p>
        </div>
      )}

      {isTaxExtension && taxDaysLeft !== null && (
        <div className={cn("rounded-xl border-2 px-4 py-3 text-sm leading-relaxed", taxDaysLeft < 0 ? "border-red-600 bg-red-600 text-white shadow-lg" : taxDaysLeft <= 30 ? "border-amber-500 bg-amber-900/50 text-amber-200" : "border-emerald-600 bg-emerald-900/50 text-emerald-200")}>
          <span className="flex items-center gap-2 font-extrabold text-base">
            <AlertTriangle className="w-5 h-5 shrink-0" />
            {taxDaysLeft < 0
              ? (np ? `⏰ IRD म्याद थप ${Math.abs(taxDaysLeft)} दिनअघि सकियो — जरुरी` : `⏰ IRD TIME EXTENSION (म्याद थप) EXPIRED ${Math.abs(taxDaysLeft)} DAY(S) AGO — URGENT`)
              : (np ? `⏰ म्याद थप बाँकी — ${taxDaysLeft} दिन बाँकी` : `⏰ म्याद थप Countdown — ${taxDaysLeft} day(s) remaining`)}
          </span>
          <p className="mt-1 font-semibold">
            {taxDaysLeft < 0
              ? (np ? "तपाईंको IRD म्याद थप पत्र सकियो। Vault Step 2 (Stage 2) मा अन्तिम कर चुक्ता प्रमाणपत्र PDF तुरुन्त अपलोड गर्नुहोस् — म्याद सकिएको म्याद थपले भाग लिँदा बोलपत्र रद्ध हुन सक्छ।" : "Your IRD Time Extension Letter has expired. Upload the final Tax Clearance Certificate PDF in Vault Step 2 (Stage 2) immediately — bidding with an expired म्याद थप risks non-responsive rejection.")
              : taxDaysLeft <= 30
                ? (np ? "तपाईंको म्याद थप चाँडै सकिन्छ (पुस मसान्त)। सकिनुअघि Vault Step 2 मा अन्तिम कर चुक्ता प्रमाणपत्र PDF तयार गरी अपलोड गर्नुहोस्।" : "Your म्याद थप expires soon (Poush end). Prepare and upload the final Tax Clearance Certificate PDF in Vault Step 2 before it lapses.")
                : (np ? "तपाईंको म्याद थप मान्य छ। म्याद सकिनुअघि Vault Step 2 मा अन्तिम कर चुक्ता प्रमाणपत्र PDF अपलोड गर्न सम्झनुहोस्।" : "Your म्याद थप is valid. Remember to upload the final Tax Clearance Certificate PDF in Vault Step 2 before the extension expires.")}
          </p>
        </div>
      )}

      <div className="rounded-xl border-2 border-amber-500 bg-amber-900/50 px-4 py-3 text-sm leading-relaxed text-amber-200">
        <span className="flex items-center gap-2 font-bold text-amber-300"><EyeOff className="w-5 h-5 shrink-0" /> {np ? "गोपनीयता चेतावनी (ITB 11.5 / 12.5)" : "Confidentiality Guard (ITB 11.5 / 12.5)"}</span>
        <p className="mt-1 font-semibold">{np ? "Technical Bid खाम वा त्यसका PDF भित्र दररेट/BoQ विवरण झुक्किएर पनि अपलोड नगर्नुहोस्। Technical Bid मा पैसाको कुनै जानकारी हुनु हुँदैन — दररेट Price Bid खाममा मात्र (Letter of Price Bid + BoQ)। Technical खाममा दररेट अपलोड गरे बोलपत्र रद्ध हुन सक्छ।" : "Do NOT upload any price / BoQ details inside the Technical Bid envelope or its PDFs. The Technical Bid must contain no price information whatsoever — price belongs only in the Price Bid envelope (Letter of Price Bid + BoQ). Uploading price details in the Technical envelope can cause rejection."}</p>
      </div>

      <Card className="rounded-2xl border-slate-700 bg-slate-900 text-slate-100 shadow-sm">
        <CardHeader>
          <CardTitle className="flex items-center gap-2"><FileCheck2 className="w-5 h-5 text-emerald-400" /> {np ? "e-GP तयारी स्कोर र भाग लिने तरिका" : "e-GP Readiness Score & Bidding Mode"}</CardTitle>
          <CardDescription className="text-slate-300">{np ? "सबै सक्रिय अनिवार्य कागजातहरूको लाइभ स्कोर (JV मोडमा Note (b) पार्टनर अनुसारका पङ्क्तिहरू समेत)।" : "Live score across all active mandatory documents (including JV partner-wise Note (b) rows when JV mode is active)."}</CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="flex flex-wrap items-center gap-4">
            <div className="text-center">
              <p className={cn("text-4xl font-extrabold", score === 100 ? "text-emerald-400" : score >= 50 ? "text-amber-400" : "text-red-400")}>{score}%</p>
              <p className="text-xs text-slate-300 font-medium">{np ? "e-GP तयारी स्कोर" : "e-GP Readiness Score"}</p>
              <p className="text-xs text-slate-300">{np ? `${readyForScore} / ${totalForScore} जाँच तयार` : `${readyForScore} / ${totalForScore} checks ready`}</p>
            </div>
            <div className="flex-1 min-w-[220px]">
              <div className="h-4 rounded-full bg-slate-200 overflow-hidden">
                <div className={cn("h-full transition-all", score === 100 ? "bg-emerald-600" : score >= 50 ? "bg-amber-500" : "bg-red-600")} style={{ width: `${score}%` }} />
              </div>
              <p className="text-xs text-slate-300 mt-1.5">{np ? `${activeCount} सक्रिय खाम कागजात · ${jvDocTotal} JV पार्टनर कागजात जाँच · ${missingItems.length + jvMissingLabels.length} छुटेको` : `${activeCount} active envelope document(s) · ${jvDocTotal} JV partner document check(s) · ${missingItems.length + jvMissingLabels.length} missing`}</p>
            </div>
            <Badge variant={nonResponsiveRisk ? "destructive" : "success"} className="px-3 py-1.5 text-sm">{nonResponsiveRisk ? (np ? "NON-RESPONSIVE जोखिम" : "NON-RESPONSIVE RISK") : (np ? "e-GP का लागि तयार" : "READY FOR e-GP")}</Badge>
          </div>
          <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
            <div className="space-y-1">
              <Label className="text-sm font-semibold text-slate-200">{np ? "भाग लिने तरिका" : "Bidding Mode"}</Label>
              <div className="flex bg-slate-900 rounded-lg border border-slate-700 overflow-hidden">
                <Button type="button" variant={egp.biddingMode === "single" ? "default" : "outline"} size="sm" onClick={() => setEgp((p) => ({ ...p, biddingMode: "single" }))} className={cn("flex-1 px-2 text-xs font-medium", egp.biddingMode === "single" && "bg-emerald-500 hover:bg-emerald-400 text-slate-950 border-emerald-400 shadow-sm", !egp.biddingMode === "single" && "bg-slate-900 text-slate-200 border border-slate-700 hover:bg-slate-800 hover:text-white")}>{np ? "एक्लै फर्म" : "Single Entity"}</Button>
                <Button type="button" variant={egp.biddingMode === "jv" ? "default" : "outline"} size="sm" onClick={() => setEgp((p) => ({ ...p, biddingMode: "jv" }))} className={cn("flex-1 px-2 text-xs font-medium", egp.biddingMode === "jv" && "bg-emerald-500 hover:bg-emerald-400 text-slate-950 border-emerald-400 shadow-sm", !egp.biddingMode === "jv" && "bg-slate-900 text-slate-200 border border-slate-700 hover:bg-slate-800 hover:text-white")}>{np ? "JV (बढीमा ३ पार्टनर)" : "Joint Venture (JV — Up to 3 Partners)"}</Button>
              </div>
            </div>
            <div className="space-y-1">
              <Label className="text-sm font-semibold text-slate-200">{np ? "बोलपत्रदाताको प्रकार (स्वदेशीका लागि मात्र कागजात)" : "Bidder Type (domestic-only documents)"}</Label>
              <div className="flex bg-slate-900 rounded-lg border border-slate-700 overflow-hidden">
                <Button type="button" variant={egp.domesticBidder ? "default" : "outline"} size="sm" onClick={() => setEgp((p) => ({ ...p, domesticBidder: true }))} className={cn("flex-1 px-2 text-xs font-medium", egp.domesticBidder && "bg-emerald-500 hover:bg-emerald-400 text-slate-950 border-emerald-400 shadow-sm", !egp.domesticBidder && "bg-slate-900 text-slate-200 border border-slate-700 hover:bg-slate-800 hover:text-white")}>{np ? "स्वदेशी फर्म" : "Domestic Bidder"}</Button>
                <Button type="button" variant={!egp.domesticBidder ? "default" : "outline"} size="sm" onClick={() => setEgp((p) => ({ ...p, domesticBidder: false }))} className={cn("flex-1 px-2 text-xs font-medium", !egp.domesticBidder && "bg-emerald-500 hover:bg-emerald-400 text-slate-950 border-emerald-400 shadow-sm", egp.domesticBidder && "bg-slate-900 text-slate-200 border border-slate-700 hover:bg-slate-800 hover:text-white")}>{np ? "विदेशी फर्म" : "Foreign Bidder"}</Button>
              </div>
            </div>
            <div className="space-y-1">
              <Label className="text-sm font-semibold text-slate-200">{np ? "मूल्य समायोजन (BDS ITB 14.6 / 15.4)" : "Price Adjustment (BDS ITB 14.6 / 15.4)"}</Label>
              <div className="flex bg-slate-900 rounded-lg border border-slate-700 overflow-hidden">
                <Button type="button" variant={!egp.priceAdjustmentApplicable ? "default" : "outline"} size="sm" onClick={() => setEgp((p) => ({ ...p, priceAdjustmentApplicable: false }))} className={cn("flex-1 px-2 text-xs font-medium", !egp.priceAdjustmentApplicable && "bg-emerald-500 hover:bg-emerald-400 text-slate-950 border-emerald-400 shadow-sm", egp.priceAdjustmentApplicable && "bg-slate-900 text-slate-200 border border-slate-700 hover:bg-slate-800 hover:text-white")}>{np ? "लागू हुँदैन" : "Not Applicable"}</Button>
                <Button type="button" variant={egp.priceAdjustmentApplicable ? "default" : "outline"} size="sm" onClick={() => setEgp((p) => ({ ...p, priceAdjustmentApplicable: true }))} className={cn("flex-1 px-2 text-xs font-medium", egp.priceAdjustmentApplicable && "bg-emerald-500 hover:bg-emerald-400 text-slate-950 border-emerald-400 shadow-sm", !egp.priceAdjustmentApplicable && "bg-slate-900 text-slate-200 border border-slate-700 hover:bg-slate-800 hover:text-white")}>{np ? "लागू हुन्छ — अनिवार्य" : "Applicable — Mandatory"}</Button>
              </div>
            </div>
          </div>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
            <div className="space-y-1"><Label className="text-sm font-semibold text-slate-200">{np ? "व्यवसाय दर्ता इजाजतपत्र — नवीकरण आर्थिक वर्ष" : "Business Registration Licence — Renewal Fiscal Year"}</Label>
              <Select value={egp.businessLicenseRenewalFY} onValueChange={(v) => setEgp((p) => ({ ...p, businessLicenseRenewalFY: v }))}>
                <SelectTrigger className="w-full bg-slate-900 border-slate-700 text-slate-100"><SelectValue /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="2080/81">2080/81</SelectItem>
                  <SelectItem value="2081/82">2081/82</SelectItem>
                  <SelectItem value="2082/83">2082/83</SelectItem>
                  <SelectItem value="2083/84">2083/84</SelectItem>
                </SelectContent>
              </Select>
            </div>
            <div className="space-y-1"><Label className="text-sm font-semibold text-slate-200">{np ? "कर चुक्ता प्रमाणपत्र — आर्थिक वर्ष" : "Tax Clearance Certificate — Fiscal Year"}</Label>
              <Select value={egp.taxClearanceFY} onValueChange={(v) => setEgp((p) => ({ ...p, taxClearanceFY: v }))}>
                <SelectTrigger className="w-full bg-slate-900 border-slate-700 text-slate-100"><SelectValue /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="2080/81">2080/81</SelectItem>
                  <SelectItem value="2081/82">2081/82</SelectItem>
                  <SelectItem value="2082/83">2082/83</SelectItem>
                  <SelectItem value="2083/84">2083/84</SelectItem>
                </SelectContent>
              </Select>
            </div>
          </div>
        </CardContent>
      </Card>

      <Card className="rounded-2xl border-slate-700 bg-slate-900 text-slate-100 shadow-sm">
        <CardHeader>
          <CardTitle className="flex items-center gap-2"><FileText className="w-5 h-5 text-emerald-400" /> {np ? "भाग A — Technical Bid कागजातहरू (१० वटा)" : "Part A — Technical Bid Documents (10 Items)"}</CardTitle>
          <CardDescription className="text-slate-300">{np ? "ITB 21.1(b) Works 1S2E / ITB 23.1(b) Goods 1S2E — Technical खाम। दररेट/पैसा खुलाउने कुरा निषेध छ (ITB 11.5 / 12.5)।" : "ITB 21.1(b) Works 1S2E / ITB 23.1(b) Goods 1S2E — Technical envelope. No price information permitted (ITB 11.5 / 12.5)."}</CardDescription>
        </CardHeader>
        <CardContent className="space-y-2">
          {techItems.map((it) => renderItemRow(it, "A"))}
        </CardContent>
      </Card>

      {isJV && (
        <Card className="rounded-2xl border-slate-700 bg-slate-900 text-slate-100 shadow-sm">
          <CardHeader>
            <CardTitle className="flex items-center gap-2"><Users className="w-5 h-5 text-emerald-400" /> {np ? "Note (b) — JV पार्टनर अनुसार कागजात जाँच (प्रत्येक पार्टनर)" : "Note (b) — JV Partner-wise Document Verification (per partner)"}</CardTitle>
            <CardDescription className="text-slate-300">{np ? "प्रत्येक JV पार्टनरले छुट्टै दिनुपर्छ: कम्पनी दर्ता, VAT/PAN, व्यवसाय इजाजतपत्र, कर चुक्ता, Bolpatra ID र इमेल सहमति। पार्टनरको नाम र सेयर Section IV → ELI-2 (Form 2) मा मिलाउनुहोस्।" : "Each JV partner must separately furnish: Company Registration, VAT/PAN, Business Licence, Tax Clearance, Bolpatra ID and Email Consent confirmation. Partner names & shares are edited in Section IV → ELI-2 (Form 2)."}</CardDescription>
          </CardHeader>
          <CardContent className="space-y-4">
            <div className={cn("rounded-lg border px-3 py-2 text-sm font-semibold", jvShareValid ? "border-emerald-700/70 bg-emerald-900/50 text-emerald-200" : "border-red-700/70 bg-red-900/50 text-red-200")}>
              {np ? `JV सेयर जम्मा: ${jvShareTotal.toFixed(1)}% — ${jvShareValid ? "पुग्यो (१००% हुन्छ)" : "अपुग — पार्टनर सेयर १००% हुनुपर्छ (Section IV → ELI-2 मा मिलाउनुहोस्)"}` : `JV share total: ${jvShareTotal.toFixed(1)}% — ${jvShareValid ? "PASS (sums to 100%)" : "FAIL — partner shares must sum to 100% (edit shares in Section IV → ELI-2)"}`}
            </div>
            {jvPartnerIndices.map((pi) => (
              <div key={pi} className="rounded-xl border border-slate-700 bg-slate-900 text-slate-100 p-4 space-y-2">
                <p className="text-sm font-bold text-slate-100">{jvPartnerLabel(pi)}: <span className="font-semibold text-violet-300">{(partnerNames[pi] || "").trim() || (np ? `${jvPartnerLabel(pi)} (Section IV → ELI-2 मा नाम भर्नुहोस्)` : `${jvPartnerLabel(pi)} (enter name in Section IV → ELI-2)`)}</span> <span className="text-xs font-medium text-slate-300">{np ? `· सेयर: ${partnerShares[pi] || "—"}%${pi === 0 ? " · Lead Partner" : ""}` : `· Share: ${partnerShares[pi] || "—"}%${pi === 0 ? " · Lead Partner" : ""}`}</span></p>
                <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-2">
                  {JV_DOC_DEFS.map((d) => {
                    const k = `p${pi}-${d.key}`;
                    const checked = !!egp.jvPartnerDocs[k];
                    return (
                      <label key={d.key} className={cn("flex items-center gap-2 rounded-lg border px-3 py-2 text-sm cursor-pointer", checked ? "border-emerald-700/70 bg-emerald-900/50" : "border-red-700/70 bg-red-900/50 text-red-100")}>
                        <Input className="bg-slate-900 border-slate-700 text-slate-100 placeholder:text-slate-300 h-4 w-4 accent-emerald-600 shrink-0" type="checkbox" checked={checked} onChange={(e) => setEgp((p) => ({ ...p, jvPartnerDocs: { ...p.jvPartnerDocs, [k]: e.target.checked } }))} />
                        <span className="flex-1">{np ? d.labelNp : d.label}</span>
                        {checked ? <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" /> : <XCircle className="w-4 h-4 text-red-400 shrink-0" />}
                      </label>
                    );
                  })}
                </div>
              </div>
            ))}
            <p className="text-xs text-slate-300">{np ? `JV पार्टनर कागजात तयार: ${jvDocReady} / ${jvDocTotal}। सबै पङ्क्ति टिक गर्नुपर्छ — कुनै पार्टनर कागजात छुटेमा माथिको Note (a) non-responsive जोखिम हुन्छ।` : `JV partner documents ready: ${jvDocReady} / ${jvDocTotal}. All rows must be checked — any missing partner document triggers the Note (a) non-responsive risk above.`}</p>
          </CardContent>
        </Card>
      )}

      <Card className="rounded-2xl border-slate-700 bg-slate-900 text-slate-100 shadow-sm">
        <CardHeader>
          <CardTitle className="flex items-center gap-2"><Calculator className="w-5 h-5 text-emerald-400" /> {np ? "भाग B — Price Bid कागजातहरू (४ वटा)" : "Part B — Price Bid Documents (4 Items)"}</CardTitle>
          <CardDescription className="text-slate-300">{np ? "ITB 21.1(b) Works 1S2E / ITB 23.1(b) Goods 1S2E — Price खामका लागि मात्र।" : "ITB 21.1(b) Works 1S2E / ITB 23.1(b) Goods 1S2E — Price envelope only."}</CardDescription>
        </CardHeader>
        <CardContent className="space-y-2">
          {priceItems.map((it) => renderItemRow(it, "B"))}
        </CardContent>
      </Card>

      <Card className="rounded-2xl border-slate-700 bg-slate-900 text-slate-100 shadow-sm">
        <CardHeader>
          <CardTitle className="flex items-center gap-2"><Lock className="w-5 h-5 text-emerald-400" /> {np ? "BDS मा तोकिएका थप कागजातहरू (सशर्त)" : "Additional Documents Specified in BDS (Conditional)"}</CardTitle>
          <CardDescription className="text-slate-300">{np ? "Bid Data Sheet ले थप कागजात तोकेको भए मात्र खुला गर्नुहोस्। खुला गरेपछि यो अनिवार्य हुन्छ र तयारी स्कोर र Note (a) जोखिममा गनिन्छ।" : "Toggle ON only if the Bid Data Sheet specifies extra documents. When ON, the item becomes Conditional Mandatory and counts toward the readiness score & Note (a) risk."}</CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div className="space-y-2 rounded-lg border border-slate-700 p-3">
              <label className="flex items-center gap-2 text-sm font-semibold cursor-pointer">
                <Input className="bg-slate-900 border-slate-700 text-slate-100 placeholder:text-slate-300 h-4 w-4 accent-violet-600" type="checkbox" checked={egp.techAdditionalApplicable} onChange={(e) => setEgp((p) => ({ ...p, techAdditionalApplicable: e.target.checked }))} />
                {np ? "Technical Bid — ITB 11.2 (i) / 12.2 (h) लागू हुन्छ" : "Technical Bid — ITB 11.2 (i) / 12.2 (h) applies"}
              </label>
              <Input className="bg-slate-900 border-slate-700 text-slate-100 placeholder:text-slate-300" value={egp.techAdditionalNote} onChange={(e) => setEgp((p) => ({ ...p, techAdditionalNote: e.target.value }))} placeholder={np ? "जस्तै Manufacturer Authorization, Site Visit Certificate, Self-Declaration" : "e.g. Manufacturer Authorization, Site Visit Certificate, Self-Declaration"} disabled={!egp.techAdditionalApplicable} />
              <p className="text-xs text-slate-300">{np ? "उदाहरण: Manufacturer Authorization · Site Visit Certificate · Self-Declaration।" : "Examples: Manufacturer Authorization · Site Visit Certificate · Self-Declaration."}</p>
            </div>
            <div className="space-y-2 rounded-lg border border-slate-700 p-3">
              <label className="flex items-center gap-2 text-sm font-semibold cursor-pointer">
                <Input className="bg-slate-900 border-slate-700 text-slate-100 placeholder:text-slate-300 h-4 w-4 accent-violet-600" type="checkbox" checked={egp.priceAdditionalApplicable} onChange={(e) => setEgp((p) => ({ ...p, priceAdditionalApplicable: e.target.checked }))} />
                {np ? "Price Bid — ITB 11.3 (e) / 12.3 (c) लागू हुन्छ" : "Price Bid — ITB 11.3 (e) / 12.3 (c) applies"}
              </label>
              <Input className="bg-slate-900 border-slate-700 text-slate-100 placeholder:text-slate-300" value={egp.priceAdditionalNote} onChange={(e) => setEgp((p) => ({ ...p, priceAdditionalNote: e.target.value }))} placeholder={np ? "BDS ले मागेको थप Price Bid कागजात लेख्नुहोस्" : "Describe extra price-bid document(s) specified in BDS"} disabled={!egp.priceAdditionalApplicable} />
              <p className="text-xs text-slate-300">{np ? "BDS ले Price Bid मा मागेको थप कागजात लेख्नुहोस्।" : "Describe any extra document(s) the BDS requires in the Price Bid."}</p>
            </div>
          </div>
        </CardContent>
      </Card>

      <Card className="rounded-2xl border-slate-700 bg-slate-900 text-slate-100 shadow-sm">
        <CardHeader>
          <CardTitle className="flex items-center gap-2"><Printer className="w-5 h-5 text-emerald-400" /> {np ? "e-GP पेस गर्नुअघिको अडिट जाँच सूची निकाल्नुहोस्" : "Export e-GP Pre-Submission Audit Checklist"}</CardTitle>
          <CardDescription className="text-slate-300">{np ? <>पूर्ण अडिट सारांश छाप्नुहोस् (यो ट्याब Print / Save PDF मा समावेश छ), वा सूत्र-जोडिएको Excel निकाल्नुहोस् — यसमा अब <strong>EQC_Gap_Summary</strong> सिट छ जसमा हरेक Part A / Part B आइटम, JV पार्टनर पङ्क्तिहरू, तयारी स्कोर र Note (a) जोखिम स्थिति हुन्छ।</> : <>Print the complete audit summary (this tab is included in Print / Save PDF), or export the formula-linked Excel workbook — it now includes an <strong>EQC_Gap_Summary</strong> sheet with every Part A / Part B item, JV partner rows, readiness score and Note (a) risk status.</>}</CardDescription>
        </CardHeader>
        <CardContent className="flex flex-wrap gap-2">
          <Button onClick={onPrint} disabled={isPrinting} className="flex items-center gap-2 bg-slate-900 text-white hover:bg-slate-800 text-sm font-medium px-4 py-2">{isPrinting ? <Loader2 className="w-4 h-4 animate-spin" /> : <Printer className="w-4 h-4" />} {np ? "अडिट जाँच सूची छाप्नुहोस्" : "Print Audit Checklist"}</Button>
          <Button onClick={onExport} disabled={isExporting} className="flex items-center gap-2 bg-emerald-600 text-white hover:bg-emerald-700 text-sm font-medium px-4 py-2">{isExporting ? <Loader2 className="w-4 h-4 animate-spin" /> : <Download className="w-4 h-4" />} {np ? "Excel निकाल्नुहोस् (EQC_Gap_Summary सहित)" : "Export Excel (incl. EQC_Gap_Summary)"}</Button>
          <Button onClick={handleDownloadPack} className="flex items-center gap-2 bg-violet-600 text-white hover:bg-violet-700 text-sm font-bold px-4 py-2">
            <Package className="w-4 h-4" /> {np ? "ठेक्का कागजात प्याक डाउनलोड गर्नुहोस् (ZIP)" : "Download Tender Document Pack (ZIP)"}
          </Button>
          <p className="w-full text-xs text-slate-300 font-medium">{np ? "प्याकमा अपलोड गरिएका सबै भल्ट PDF छन् — कम्पनी दर्ता, VAT/PAN, नवीकरण इजाजतपत्र, कर चुक्ता/म्याद थप, सही गर्ने व्यक्तिको ID र बोर्ड निर्णय, र अडिट गरिएको वित्तीय विवरण — e-GP मा तपाईंका Bidding Forms सँगै संलग्न गर्न।" : "The pack bundles every uploaded vault PDF — Company Registration, VAT/PAN, Renewed License, Tax Clearance/Extension, Signatory ID & Board Resolution, and Audited Financial Statements — to attach alongside your generated Bidding Forms in e-GP."}</p>
        </CardContent>
      </Card>
    </div>
  );
}