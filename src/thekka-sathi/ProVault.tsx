import { useState, type ChangeEvent } from "react";
import {
  Building2, CalendarClock, Landmark, Briefcase, Scale, Users,
  ChevronLeft, ChevronRight, CheckCircle2, AlertTriangle, XCircle, Save, Loader2,
  Plus, Trash2, CloudUpload, FolderLock, FileCheck2, HelpCircle, Info,
} from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { cn } from "@/lib/utils";
import type { ContractorProfile, LicenseRenewalStatus, TaxEvidenceType, AuditStatus } from "./proTypes";
import { computeCompliance } from "./proTypes";
import { blankPartner, type PartnerEqc } from "./types";
import { PartnerFinEditor, PartnerExpEditor, PartnerRunningEditor, PartnerLitEditor } from "./ProPartnerEditors";
import { removeWhiteBackground, DEFAULT_PERSONNEL, DEFAULT_EQUIPMENT, type PersonnelRow, type EquipmentRow } from "./state";
import { VaultDocUpload, uploadSignature, uploadStamp, removeVaultDoc, type VaultDoc } from "./docStore";
import { BulkVaultUpload } from "./BulkVaultUpload";
import { useUiLang, HelperText, EQC_HELPERS } from "./i18n";
import { ExpiryAlertStrip, ReminderActions } from "./ExpiryAlertStrip";

interface Props {
  profile: ContractorProfile;
  onProfileChange: (p: ContractorProfile) => void;
  flushProfileSave: (profileToSave?: ContractorProfile) => boolean;
  isTypingRef: { current: boolean };
  partners: PartnerEqc[];
  onPartnersChange: (partners: PartnerEqc[]) => void;
  onSave: () => Promise<void>;
  saving: boolean;
  syncState?: "idle" | "syncing" | "queued" | "synced" | "error";
  userId?: string | null;
  isDemo?: boolean;
  latestProfileRef: React.MutableRefObject<ContractorProfile | null>;
}

const STEPS = [
  { id: 1, label: { np: "कम्पनी विवरण", en: "Company Info" }, labelFull: { np: "पहिचान र लेटरहेड", en: "Identity & Letterhead" }, icon: Building2 },
  { id: 2, label: { np: "कर र नवीकरण", en: "Tax & Renewal" }, labelFull: { np: "वार्षिक कागजात भल्ट", en: "Annual Compliance Locker" }, icon: CalendarClock },
  { id: 3, label: { np: "आर्थिक विवरण", en: "Financials" }, labelFull: { np: "आर्थिक विवरण (FIN)", en: "Financial Vault (FIN)" }, icon: Landmark },
  { id: 4, label: { np: "अनुभव", en: "Experience" }, labelFull: { np: "अनुभव विवरण (EXP)", en: "Experience Vault (EXP)" }, icon: Briefcase },
  { id: 5, label: { np: "चलिरहेका ठेक्का", en: "Running Works" }, labelFull: { np: "चलिरहेका ठेक्का र मुद्दा", en: "Running & Litigation" }, icon: Scale },
  { id: 6, label: { np: "कर्मचारी र मेसिन", en: "Team & Equipment" }, labelFull: { np: "कर्मचारी र मेसिन", en: "Personnel & Equipment" }, icon: Users },
];

export function ProVault({ profile, onProfileChange, flushProfileSave, isTypingRef, partners, onPartnersChange, onSave, saving, syncState = "idle", userId = null, isDemo = false, latestProfileRef }: Props) {
  const lang = useUiLang();
  const np = lang === "np";
  const [step, setStep] = useState(1);
  const [uploading, setUploading] = useState<"sig" | "stamp" | null>(null);
  const onInputFocus = () => { isTypingRef.current = true; };
  const onInputBlur = () => { isTypingRef.current = false; flushProfileSave(); };

  const set = (patch: Partial<ContractorProfile>) => onProfileChange({ ...profile, ...patch });
  const compliance = computeCompliance(profile);

  const handleImage = async (e: ChangeEvent<HTMLInputElement>, kind: "sig" | "stamp") => {
    const file = e.target.files?.[0];
    if (!file) return;
    setUploading(kind);
    try {
      // First remove white background
      const processed = await removeWhiteBackground(file);
      // Convert dataUrl back to File for upload
      const res = await fetch(processed.dataUrl);
      const blob = await res.blob();
      const fileToUpload = new File([blob], `${kind}-${Date.now()}.png`, { type: "image/png" });
      // Upload to contractor-docs bucket
      const doc = kind === "sig"
        ? await uploadSignature(fileToUpload, { userId, isDemo })
        : await uploadStamp(fileToUpload, { userId, isDemo });
      // Remove old document if exists
      if (kind === "sig" && profile.signatureDoc) await removeVaultDoc(profile.signatureDoc);
      if (kind === "stamp" && profile.stampDoc) await removeVaultDoc(profile.stampDoc);
      // Update profile with new VaultDoc
      if (kind === "sig") set({ signatureDoc: doc, signatureDataUrl: null });
      else set({ stampDoc: doc, stampDataUrl: null });
      toast.success(kind === "sig"
        ? (np ? "सही भल्टमा अपलोड भयो ☁️" : "Signature uploaded to vault ☁️")
        : (np ? "छाप भल्टमा अपलोड भयो ☁️" : "Stamp uploaded to vault ☁️"));
    } catch {
      toast.error(np ? "तस्बिर प्रशोधन वा अपलोड गर्न सकिएन। पारदर्शी/सेतो पृष्ठभूमिको PNG प्रयास गर्नुहोस्।" : "Could not process or upload image. Try a PNG with transparent/white background.");
    } finally {
      setUploading(null);
      e.target.value = "";
    }
  };

  const updatePartner = (idx: number, next: PartnerEqc) => {
    const copy = [...partners];
    copy[idx] = next;
    onPartnersChange(copy);
  };

  const addPartner = () => {
    if (partners.length >= 3) {
      toast.error(np ? "अधिकतम ३ पार्टनर (PPMO JV सीमा)।" : "Maximum 3 partners (PPMO JV limit).");
      return;
    }
    onPartnersChange([...partners, blankPartner(`p${partners.length + 1}`)]);
    toast.success(np ? "JV पार्टनर थपियो — चरण ३–५ मा उहाँको FIN/EXP/Running/Litigation भर्नुहोस्।" : "JV partner added — fill their FIN/EXP/Running/Litigation in Steps 3–5.");
  };

  const removePartner = (idx: number) => {
    if (partners.length <= 1) {
      toast.error(np ? "तपाईंको कम्पनी (पार्टनर १) हटाउन मिल्दैन।" : "Your company (Partner 1) cannot be removed.");
      return;
    }
    onPartnersChange(partners.filter((_, i) => i !== idx));
    toast.success(np ? "पार्टनर भल्टबाट हटाइयो।" : "Partner removed from vault.");
  };

  const shareTotal = partners.reduce((s, p) => s + (parseFloat((p.share || "").replace(/,/g, "")) || 0), 0);

  const personnelRows: PersonnelRow[] = profile.personnel?.length ? profile.personnel : DEFAULT_PERSONNEL;
  const equipmentRows: EquipmentRow[] = profile.equipment?.length ? profile.equipment : DEFAULT_EQUIPMENT;

  const updatePersonnel = (idx: number, patch: Partial<PersonnelRow>) => {
    const next = personnelRows.map((r, i) => (i === idx ? { ...r, ...patch } : r));
    set({ personnel: next });
  };
  const addPersonnel = () => set({ personnel: [...personnelRows, { role: "", name: "", qualification: "", experience: "" }] });
  const removePersonnel = (idx: number) => set({ personnel: personnelRows.filter((_, i) => i !== idx) });

  const updateEquipment = (idx: number, patch: Partial<EquipmentRow>) => {
    const next = equipmentRows.map((r, i) => (i === idx ? { ...r, ...patch } : r));
    set({ equipment: next });
  };
  const addEquipment = () => set({ equipment: [...equipmentRows, { item: "", description: "", capacity: "", quantity: "" }] });
  const removeEquipment = (idx: number) => set({ equipment: equipmentRows.filter((_, i) => i !== idx) });

  // Dark-mode form control classes
  const inputCls = "w-full rounded-xl border border-slate-700 bg-slate-900 px-3 py-2.5 text-sm text-slate-100 placeholder:text-slate-400 h-10 focus:border-emerald-400 focus:outline-none focus:ring-2 focus:ring-emerald-900/40";
  const labelCls = "block text-sm font-semibold text-slate-300 mb-1";
  const selectCls = "w-full rounded-xl border border-slate-700 bg-slate-900 px-3 py-2.5 text-sm text-slate-100 h-10 focus:border-emerald-400 focus:outline-none focus:ring-2 focus:ring-emerald-900/40";
  const badgeActiveCls = "rounded-full border-emerald-500 bg-emerald-500 text-slate-950 font-bold shadow-sm";
  const badgeInactiveCls = "rounded-full border border-slate-700 bg-slate-900 text-slate-200 hover:bg-slate-800 hover:text-white";
  const stepActiveCls = "bg-emerald-500 text-slate-950 font-bold border-emerald-400 shadow-sm";
  const stepInactiveCls = "bg-slate-900 text-slate-200 border border-slate-700 hover:bg-slate-800 hover:text-white";
  const toggleActiveCls = "bg-emerald-500 text-slate-950 font-bold border-emerald-400 shadow-sm";
  const toggleInactiveCls = "bg-slate-900 text-slate-200 border border-slate-700 hover:bg-slate-800 hover:text-white";
  const infoBannerCls = "rounded-xl border border-sky-500/40 bg-sky-950/60 text-sky-200";
  const alertBannerCls = "rounded-xl border-2 border-red-600 bg-red-950/60 text-red-200";
  const warnBannerCls = "rounded-xl border-2 border-amber-500 bg-amber-950/60 text-amber-200";
  const okBannerCls = "rounded-xl border border-emerald-500/40 bg-emerald-950/60 text-emerald-200";

  return (
      <div className="space-y-5" onFocus={onInputFocus} onBlur={onInputBlur}>
        {/* Stepper - clean with short labels */}
        <div className="flex flex-wrap gap-2">
          {STEPS.map((s) => {
            const Icon = s.icon;
            const active = step === s.id;
            return (
              <button
                key={s.id}
                onClick={() => setStep(s.id)}
                className={cn(
                  "flex items-center gap-2 rounded-full px-4 py-2.5 text-sm font-bold border transition-all",
                  active ? stepActiveCls : stepInactiveCls
                )}
              >
                <Icon className="h-4 w-4" />
                <span className="hidden sm:inline">{s.id}. {np ? s.label.np : s.label.en}</span>
                <span className="sm:hidden">{s.id}</span>
              </button>
            );
          })}
          <div className="ml-auto flex items-center gap-2">
            {syncState === "syncing" && <span className="text-xs font-semibold text-slate-400 flex items-center gap-1"><Loader2 className="h-3.5 w-3.5 animate-spin" /> {np ? "सेभ हुँदैछ…" : "Auto-syncing…"}</span>}
            {syncState === "queued" && <span className="text-xs font-semibold text-sky-400 flex items-center gap-1"><CloudUpload className="h-3.5 w-3.5" /> {np ? "क्लाउड सिङ्क कतारमा" : "Cloud sync queued"}</span>}
            {syncState === "synced" && <span className="text-xs font-semibold text-emerald-400 flex items-center gap-1"><CloudUpload className="h-3.5 w-3.5" /> {np ? "क्लाउडमा सिङ्क भयो" : "Synced to cloud"}</span>}
            {syncState === "error" && <span className="text-xs font-semibold text-red-400">{np ? "सेभ भएन — यहीँ सुरक्षित छ" : "Sync failed — saved locally"}</span>}
            <Button
              className="rounded-full bg-emerald-500 hover:bg-emerald-600 text-slate-950 font-semibold"
              onClick={async () => { await onSave(); }}
              disabled={saving}
            >
              {saving ? <Loader2 className="h-4 w-4 animate-spin mr-2" /> : <Save className="h-4 w-4 mr-2" />}
              {np ? "भल्ट सेभ गर्नुहोस्" : "Save Vault"}
            </Button>
          </div>
        </div>

        {/* ── STEP 1: Company Info ─────────────────────────────────── */}
      {step === 1 && (
        <Card className="rounded-2xl border border-slate-700 bg-slate-900/60 shadow-xl">
          <CardHeader className="border-b border-slate-700">
            <CardTitle className="flex items-center gap-2 text-lg"><Building2 className="h-5 w-5 text-emerald-400" /> {np ? "चरण १ — कम्पनी विवरण" : "Step 1 — Company Info"}</CardTitle>
            <HelperText np="एकपटक भर्नुहोस् — सबै ठेक्काका पत्र, फारम र Excel मा आफैं भरिन्छ।" en="Entered once. Auto-fills every tender letter, form and Excel sheet." />
          </CardHeader>
          <CardContent className="grid sm:grid-cols-2 gap-5 p-6 pt-0">
            <div className="space-y-1.5">
              <Label className={labelCls}>{np ? "कानुनी नाम (अङ्ग्रेजी)" : "Legal Name (English)"}</Label>
              <Input type="text" value={profile.firmNameEn} onChange={(e) => set({ firmNameEn: e.target.value })} onFocus={onInputFocus} onBlur={onInputBlur} placeholder="Himal Construction Pvt. Ltd." className={inputCls} />
              <HelperText np="कम्पनीको आधिकारिक अङ्ग्रेजी नाम" en="Official English company name" />
            </div>
            <div className="space-y-1.5">
              <Label className={labelCls}>{np ? "कानुनी नाम (नेपाली)" : "Legal Name (Nepali)"}</Label>
              <Input type="text" value={profile.firmNameNp} onChange={(e) => set({ firmNameNp: e.target.value })} onFocus={onInputFocus} onBlur={onInputBlur} placeholder="हिमाल कन्स्ट्रक्सन प्रा.लि." className={inputCls} />
              <HelperText np="कम्पनीको आधिकारिक नेपाली नाम" en="Official Nepali company name" />
            </div>
            <div className="space-y-1.5">
              <Label className={labelCls}>{np ? "दर्ता नं." : "Registration No."}</Label>
              <Input type="text" value={profile.registrationNo} onChange={(e) => set({ registrationNo: e.target.value })} onFocus={onInputFocus} onBlur={onInputBlur} placeholder="123456/075/076" className={inputCls} />
              <HelperText np="कम्पनी दर्ता नम्बर" en="Company registration number" />
            </div>
            <div className="space-y-1.5">
              <Label className={labelCls}>{np ? "दर्ता मिति (BS)" : "Registration Date (BS)"}</Label>
              <Input type="text" value={profile.registrationDate} onChange={(e) => set({ registrationDate: e.target.value })} onFocus={onInputFocus} onBlur={onInputBlur} placeholder="2075-04-12" className={inputCls} />
              <HelperText np="कम्पनी दर्ता भएको मिति (बिक्रम संवत्)" en="Company registration date (Bikram Sambat)" />
            </div>
            <div className="space-y-1.5">
              <Label className={labelCls}>{np ? "निर्माण इजाजतपत्र वर्ग" : "Construction License Class"}</Label>
              <div className="flex gap-2">
                {["A", "B", "C", "D"].map((c) => (
                  <button
                    key={c}
                    onClick={() => set({ licenseClass: c })}
                    className={cn(
                      "flex-1 rounded-xl border py-2.5 text-sm font-bold transition-all",
                      profile.licenseClass === c ? toggleActiveCls : toggleInactiveCls
                    )}
                  >
                    {c}
                  </button>
                ))}
              </div>
              <HelperText np="PPMO अनुसारको निर्माण इजाजतपत्र वर्ग (A, B, C, D)" en="Construction license class per PPMO (A, B, C, D)" />
            </div>
            <div className="space-y-1.5">
              <Label className={labelCls}>PAN / VAT No.</Label>
              <Input type="text" value={profile.panVatNo} onChange={(e) => set({ panVatNo: e.target.value })} onFocus={onInputFocus} onBlur={onInputBlur} placeholder="600123456" className={inputCls} />
              <HelperText np="कर दर्ता नम्बर (PAN/VAT)" en="Tax registration number (PAN/VAT)" />
            </div>
            <div className="space-y-1.5">
              <Label className={labelCls}>{np ? "कार्यालय ठेगाना" : "Office Address"}</Label>
              <Input type="text" value={profile.address} onChange={(e) => set({ address: e.target.value })} onFocus={onInputFocus} onBlur={onInputBlur} placeholder="Baneshwor, Kathmandu" className={inputCls} />
              <HelperText np="कार्यालयको पूरा ठेगाना" en="Full office address" />
            </div>
            <div className="space-y-1.5">
              <Label className={labelCls}>{np ? "फोन" : "Phone"}</Label>
              <Input type="tel" value={profile.phone} onChange={(e) => set({ phone: e.target.value })} onFocus={onInputFocus} onBlur={onInputBlur} placeholder="01-4471234" className={inputCls} />
              <HelperText np="कार्यालय फोन नम्बर" en="Office phone number" />
            </div>
            <div className="space-y-1.5">
              <Label className={labelCls}>{np ? "सम्पर्क इमेल" : "Contact Email"}</Label>
              <Input type="email" value={profile.emailContact} onChange={(e) => set({ emailContact: e.target.value })} onFocus={onInputFocus} onBlur={onInputBlur} placeholder="info@company.com.np" className={inputCls} />
              <HelperText np="सम्पर्कका लागि इमेल" en="Contact email" />
            </div>
            <div className="space-y-1.5">
              <Label className={labelCls}>{np ? "बोलपत्र e-GP ID" : "Bolpatra e-GP ID"}</Label>
              <Input type="text" value={profile.bolpatraId} onChange={(e) => set({ bolpatraId: e.target.value })} onFocus={onInputFocus} onBlur={onInputBlur} placeholder="e.g. 12345" className={inputCls} />
              <HelperText np="बोलपत्र e-GP पोर्टलमा दर्ता भएको ID" en="Registered ID on Bolpatra e-GP portal" />
            </div>
            <div className="space-y-1.5">
              <Label className={labelCls}>{np ? "अधिकृत हस्ताक्षरकर्ताको नाम" : "Authorized Signatory Name"}</Label>
              <Input type="text" value={profile.proprietorName} onChange={(e) => set({ proprietorName: e.target.value })} onFocus={onInputFocus} onBlur={onInputBlur} placeholder="Ram Bahadur Thapa" className={inputCls} />
              <HelperText np="बोलपत्रमा सही गर्ने व्यक्तिको नाम" en="Name of person authorized to sign bids" />
            </div>
            <div className="space-y-1.5">
              <Label className={labelCls}>{np ? "हस्ताक्षरकर्ताको पद" : "Signatory Designation"}</Label>
              <Input type="text" value={profile.proprietorDesignation} onChange={(e) => set({ proprietorDesignation: e.target.value })} onFocus={onInputFocus} onBlur={onInputBlur} placeholder="Managing Director" className={inputCls} />
              <HelperText np="सही गर्ने व्यक्तिको पदवी" en="Designation of authorized signatory" />
            </div>

            {/* Master Documents Section */}
            <div className="sm:col-span-2 rounded-2xl border-2 border-emerald-500/30 bg-sky-950/30 p-5 space-y-5">
              <div>
                <h3 className="font-extrabold text-sm text-emerald-400 flex items-center gap-2">
                  <FolderLock className="h-4 w-4" /> {np ? "स्थायी मास्टर कागजातहरू — एकपटक अपलोड गर्नुहोस्" : "Permanent Master Documents — Upload Once"}
                </h3>
                <HelperText np="यी PDFहरू हरेक ठेक्काका e-GP जाँच सूचीमा आफैं जान्छन्। एकपटक अपलोड गर्दा सबै ठेक्कामा तयार हुन्छ।" en="These PDFs auto-sync into the e-GP Submission Checklist (ITB 21.1 / 23.1) for every tender. Upload once — rows mark ✅ Uploaded & Ready automatically." />
              </div>
              <VaultDocUpload
                label="Company / Firm Registration Certificate (कम्पनी/फर्म दर्ता प्रमाणपत्र)"
                hint="Scanned registration certificate — e-GP Part A, Item 3."
                doc={profile.companyRegDoc}
                userId={userId}
                isDemo={isDemo}
                docKey="companyRegDoc"
                docCategory="company_registration"
                onChange={(doc) => set({ companyRegDoc: doc })}
                missingWarning="Company Registration PDF Missing — e-GP Item A3 blocked"
              />
              <VaultDocUpload
                label="VAT & PAN Registration Certificate (मूल्य अभिवृद्धि कर तथा प्यान दर्ता प्रमाणपत्र)"
                hint="VAT/PAN registration certificate — e-GP Part A, Item 4 (domestic bidders)."
                doc={profile.vatPanDoc}
                userId={userId}
                isDemo={isDemo}
                docKey="vatPanDoc"
                docCategory="vat_pan"
                onChange={(doc) => set({ vatPanDoc: doc })}
                missingWarning="VAT & PAN Certificate PDF Missing — e-GP Item A4 blocked"
              />
              <VaultDocUpload
                label="Authorized Signatory Citizenship / ID & Board Resolution"
                hint="Citizenship/ID copy of the authorized signatory plus the Board Resolution authorizing bid signing — e-GP Part A, Item 7 (Power of Attorney)."
                doc={profile.signatoryDoc}
                userId={userId}
                isDemo={isDemo}
                docKey="signatoryDoc"
                docCategory="signatory_id"
                onChange={(doc) => set({ signatoryDoc: doc })}
                missingWarning="Signatory Citizenship/ID & Board Resolution PDF Missing — e-GP Item A7 blocked"
              />
              {/* Bulk Vault Upload — all 6 compliance slots */}
              <div className="pt-4 border-t border-slate-700/50">
                <BulkVaultUpload
                  profile={profile}
                  onProfileChange={onProfileChange}
                  userId={userId}
                  isDemo={isDemo}
                  onFlush={flushProfileSave}
                  latestProfileRef={latestProfileRef}
                />
              </div>
            </div>

            {/* Signature & Stamp */}
            <div className="space-y-1.5 sm:col-span-2">
              <Label className={labelCls} flex items-center gap-2>{np ? "पारदर्शी हस्ताक्षर PNG" : "Transparent Signature PNG"}</Label>
              <div className="flex items-center gap-3">
                <Input type="file" accept="image/*" className={inputCls} onChange={(e) => handleImage(e, "sig")} disabled={uploading === "sig"} />
                {profile.signatureDoc && (
                  <span className="flex items-center gap-1.5">
                    <img
                      src={profile.signatureDoc.source === "local" && profile.signatureDoc.dataUrl
                        ? profile.signatureDoc.dataUrl
                        : profile.signatureDataUrl || "/placeholder-signature.png"}
                      alt="Signature"
                      className="h-12 w-auto rounded bg-slate-800 border border-slate-700 p-1"
                    />
                    <Button
                      size="sm"
                      variant="ghost"
                      className="rounded-full text-red-400 hover:bg-red-950/30 h-9 px-2"
                      onClick={async () => {
                        if (profile.signatureDoc) await removeVaultDoc(profile.signatureDoc);
                        set({ signatureDoc: null, signatureDataUrl: null });
                      }}
                      title={np ? "सही हटाउनुहोस्" : "Remove signature"}
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </Button>
                  </span>
                )}
                {profile.signatureDataUrl && !profile.signatureDoc && (
                  <span className="flex items-center gap-1.5">
                    <img src={profile.signatureDataUrl} alt="Signature" className="h-12 w-auto rounded bg-slate-800 border border-slate-700 p-1" />
                    <Button size="sm" variant="ghost" className="rounded-full text-red-400 hover:bg-red-950/30 h-9 px-2" onClick={() => set({ signatureDataUrl: null })} title={np ? "सही हटाउनुहोस्" : "Remove signature"}><Trash2 className="h-3.5 w-3.5" /></Button>
                  </span>
                )}
              </div>
              {uploading === "sig" && <p className="text-xs text-slate-500 flex items-center gap-1"><Loader2 className="h-3 w-3 animate-spin" /> {np ? "प्रशोधन हुँदैछ…" : "Processing…"}</p>}
              <HelperText np="सफेद कागजमा सही गरी फोटो खिच्नुहोस् वा स्क्यान गर्नुहोस् — सेतो पृष्ठभूमि आफैं हटिनेछ। PNG पारदर्शी पृष्ठभूमिसँग उत्तम हुन्छ।" en="Sign on white paper, photo or scan — white background is auto-removed. Transparent PNG works best." />
            </div>
            <div className="space-y-1.5 sm:col-span-2">
              <Label className={labelCls} flex items-center gap-2>{np ? "कम्पनी छाप PNG" : "Company Stamp PNG"}</Label>
              <div className="flex items-center gap-3">
                <Input type="file" accept="image/*" className={inputCls} onChange={(e) => handleImage(e, "stamp")} disabled={uploading === "stamp"} />
                {profile.stampDoc && (
                  <span className="flex items-center gap-1.5">
                    <img
                      src={profile.stampDoc.source === "local" && profile.stampDoc.dataUrl
                        ? profile.stampDoc.dataUrl
                        : profile.stampDataUrl || "/placeholder-stamp.png"}
                      alt="Stamp"
                      className="h-12 w-auto rounded bg-slate-800 border border-slate-700 p-1"
                    />
                    <Button
                      size="sm"
                      variant="ghost"
                      className="rounded-full text-red-400 hover:bg-red-950/30 h-9 px-2"
                      onClick={async () => {
                        if (profile.stampDoc) await removeVaultDoc(profile.stampDoc);
                        set({ stampDoc: null, stampDataUrl: null });
                      }}
                      title={np ? "छाप हटाउनुहोस्" : "Remove stamp"}
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </Button>
                  </span>
                )}
                {profile.stampDataUrl && !profile.stampDoc && (
                  <span className="flex items-center gap-1.5">
                    <img src={profile.stampDataUrl} alt="Stamp" className="h-12 w-auto rounded bg-slate-800 border border-slate-700 p-1" />
                    <Button size="sm" variant="ghost" className="rounded-full text-red-400 hover:bg-red-950/30 h-9 px-2" onClick={() => set({ stampDataUrl: null })} title={np ? "छाप हटाउनुहोस्" : "Remove stamp"}><Trash2 className="h-3.5 w-3.5" /></Button>
                  </span>
                )}
              </div>
              {uploading === "stamp" && <p className="text-xs text-slate-500 flex items-center gap-1"><Loader2 className="h-3 w-3 animate-spin" /> {np ? "प्रशोधन हुँदैछ…" : "Processing…"}</p>}
              <HelperText np="कम्पनीको आधिकारिक छापको तस्बिर अपलोड गर्नुहोस् — सेतो पृष्ठभूमि आफैं हटिनेछ।" en="Upload company official stamp image — white background is auto-removed." />
            </div>
          </CardContent>
        </Card>
      )}

      {/* ── STEP 2: Tax & Renewal ────────────────────────────────── */}
      {step === 2 && (
        <Card className="rounded-2xl border border-slate-700 bg-slate-900/60 shadow-xl">
          <CardHeader className="border-b border-slate-700">
            <CardTitle className="flex items-center gap-2 text-lg"><CalendarClock className="h-5 w-5 text-emerald-400" /> {np ? "चरण २ — कर र नवीकरण" : "Step 2 — Tax & Renewal"}</CardTitle>
            <HelperText np="मिति मात्र पुग्दैन — वास्तविक PDF/JPG/PNG अपलोड अनिवार्य छ। फाइलहरू तुरुन्त हेर्न र डाउनलोड गर्न मिल्छ र e-GP जाँच सूचीमा आफैं जान्छ।" en="Actual PDF/JPG/PNG uploads are mandatory — dates alone are non-responsive. Files preview & download instantly and auto-sync to the e-GP Submission Checklist." />
          </CardHeader>
          <CardContent className="space-y-6 p-6 pt-0">
            <ExpiryAlertStrip profile={profile} onReminded={(channel) => set({ lastRemindedAt: new Date().toISOString(), lastReminderChannel: channel })} />
            <ReminderActions profile={profile} onReminded={(channel) => set({ lastRemindedAt: new Date().toISOString(), lastReminderChannel: channel })} />

            {/* Stage 1 — License Renewal */}
            <div className="rounded-2xl border-2 border-slate-700 p-5 bg-slate-800/60 space-y-5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h3 className="font-bold text-sm text-emerald-400">Stage 1 — License Renewal <span className="font-normal text-slate-400">({np ? "इजाजतपत्र नवीकरण · Shrawan–Ashoj" : "License Renewal · Shrawan–Ashoj"})</span></h3>
                <ComplianceBadge item={compliance[0]} />
              </div>
              <div className="grid sm:grid-cols-3 gap-4">
                <div className="space-y-1.5">
                  <Label className={labelCls}>{np ? "नवीकरण आर्थिक वर्ष" : "Renewal Fiscal Year"}</Label>
                  <Input type="text" value={profile.licenseRenewalFy} onChange={(e) => set({ licenseRenewalFy: e.target.value })} onFocus={onInputFocus} onBlur={onInputBlur} placeholder="2082/83" className={inputCls} />
                  <HelperText np="नवीकरण भएको आर्थिक वर्ष" en="Fiscal year of renewal" />
                </div>
                <div className="space-y-1.5">
                  <Label className={labelCls}>{np ? "इजाजतपत्र म्याद सकिने मिति (AD)" : "License Expiry Date (AD)"}</Label>
                  <Input type="date" value={profile.licenseExpiryDate} onChange={(e) => set({ licenseExpiryDate: e.target.value })} onFocus={onInputFocus} onBlur={onInputBlur} className={inputCls} />
                  <HelperText np="इजाजतपत्रको म्याद सकिने मिति (अङ्ग्रेजी)" en="License expiry date (AD)" />
                </div>
                <div className="space-y-1.5">
                  <Label className={labelCls}>{np ? "नवीकरण स्थिति" : "Renewal Status"}</Label>
                  <div className="flex gap-2">
                    {(["Renewed", "Pending", "Expired"] as LicenseRenewalStatus[]).map((s) => (
                      <button
                        key={s}
                        onClick={() => {
                          if (s === "Renewed" && !profile.licenseRenewalDoc) {
                            toast.error(np ? "⚠️ पहिले नवीकरण गरिएको इजाजतपत्र र नवीकरण रसिदको PDF अपलोड गर्नुहोस् — वास्तविक PDF बिना 'नवीकरण भयो' चिन्ह लगाउनु Non-Responsive जोखिम हो।" : "⚠️ Upload the Renewed License & Renewal Receipt PDF first — marking Renewed without the actual PDF is a non-responsive risk.");
                            return;
                          }
                          set({ licenseRenewalStatus: s });
                        }}
                        className={cn(
                          "flex-1 rounded-xl border py-2.5 text-xs font-bold transition-all",
                          profile.licenseRenewalStatus === s
                            ? s === "Renewed" ? toggleActiveCls : s === "Expired" ? "bg-red-500 text-slate-950 border-red-400" : "bg-amber-500 text-slate-950 border-amber-400"
                            : toggleInactiveCls
                        )}
                      >
                        {s}
                      </button>
                    ))}
                  </div>
                  <HelperText np="नवीकरण भएपछि मात्र 'Renewed' छान्नुहोस् — वास्तविक PDF अपलोड भएकैबेला।" en="Select 'Renewed' only after renewal — when actual PDF is uploaded." />
                </div>
              </div>
              <VaultDocUpload
                label="Renewed License & Renewal Receipt PDF (इजाजतपत्र नवीकरण)"
                hint="Scanned renewed business license + renewal receipt — required for e-GP Item A5. Preview with View PDF, replace anytime."
                doc={profile.licenseRenewalDoc}
                userId={userId}
                isDemo={isDemo}
                docKey="licenseRenewalDoc"
                docCategory="license_renewal"
                fiscalYear={profile.licenseRenewalFy || undefined}
                onChange={(doc) => set({ licenseRenewalDoc: doc })}
                missingWarning="License Renewal PDF Missing — Non-Responsive Risk"
              />
            </div>

            {/* Stage 2 — Tax Clearance / Time Extension */}
            <div className="rounded-2xl border-2 border-slate-700 p-5 bg-slate-800/60 space-y-5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h3 className="font-bold text-sm text-emerald-400">Stage 2 — Tax Clearance / Time Extension <span className="font-normal text-slate-400">({np ? "कर चुक्ता वा म्याद थप · Ashoj/Kartik" : "Tax Clearance / Extension · Ashoj/Kartik"})</span></h3>
                <ComplianceBadge item={compliance[1]} />
              </div>
              <TaxCountdownAlert profile={profile} />
              <div className="grid sm:grid-cols-3 gap-4">
                <div className="space-y-1.5">
                  <Label className={labelCls}>{np ? "कर चुक्ता आर्थिक वर्ष" : "Tax Clearance FY"}</Label>
                  <Input type="text" value={profile.taxClearanceFy} onChange={(e) => set({ taxClearanceFy: e.target.value })} onFocus={onInputFocus} onBlur={onInputBlur} placeholder="2081/82" className={inputCls} />
                  <HelperText np="कर चुक्ताको आर्थिक वर्ष" en="Tax clearance fiscal year" />
                </div>
                <div className="space-y-1.5">
                  <Label className={labelCls}>{np ? "प्रमाणको प्रकार" : "Evidence Type"}</Label>
                  <select value={profile.taxEvidenceType} onChange={(e) => set({ taxEvidenceType: e.target.value as TaxEvidenceType })} onFocus={onInputFocus} onBlur={onInputBlur} className={selectCls}>
                    <option value="Tax Clearance Certificate">Tax Clearance Certificate (कर चुक्ता प्रमाणपत्र)</option>
                    <option value="Tax Return Submission Evidence">Tax Return Submission Evidence (आय विवरण पेस गरेको प्रमाण)</option>
                    <option value="IRD Time Extension (म्याद थप)">IRD Time Extension Letter (म्याद थप पत्र — पौष मसान्तसम्म)</option>
                  </select>
                  <HelperText np="कर चुक्ता प्रमाणपत्र, आय विवरण पेस गरेको प्रमाण, वा IRD म्याद थप पत्रमा बाट एक छान्नुहोस्।" en="Choose one: Tax Clearance Certificate, Tax Return Submission Evidence, or IRD Time Extension Letter." />
                </div>
                <div className="space-y-1.5">
                  <Label className={labelCls}>{np ? "म्याद सकिने मिति (AD)" : "Expiry Date (AD)"}</Label>
                  <Input type="date" value={profile.taxExpiryDate} onChange={(e) => set({ taxExpiryDate: e.target.value })} onFocus={onInputFocus} onBlur={onInputBlur} className={inputCls} />
                  <HelperText np="कर प्रमाणको म्याद सकिने मिति (अङ्ग्रेजी)" en="Tax evidence expiry date (AD)" />
                </div>
              </div>
              <VaultDocUpload
                label={profile.taxEvidenceType === "IRD Time Extension (म्याद थप)" ? "IRD Time Extension Letter PDF (म्याद थप पत्र)" : "Tax Clearance / Return Evidence PDF (कर चुक्ता प्रमाणपत्र)"}
                hint="Actual certificate/letter scan — required for e-GP Item A6. IRD म्याद थप is valid up to Poush end; the countdown above tracks it automatically."
                doc={profile.taxDoc}
                userId={userId}
                isDemo={isDemo}
                docKey="taxDoc"
                docCategory="tax_clearance"
                fiscalYear={profile.taxClearanceFy || undefined}
                onChange={(doc) => set({ taxDoc: doc })}
                missingWarning={profile.taxEvidenceType === "IRD Time Extension (म्याद थप)" ? "IRD Time Extension Letter PDF Missing — Non-Responsive Risk" : "Tax Clearance / Return Evidence PDF Missing — Non-Responsive Risk"}
              />
            </div>

            {/* Stage 3 — Post-Audit Financials */}
            <div className="rounded-2xl border-2 border-slate-700 p-5 bg-slate-800/60 space-y-5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h3 className="font-bold text-sm text-emerald-400">Stage 3 — Post-Audit Financials <span className="font-normal text-slate-400">({np ? "अडिट सकिएपछि" : "Post-Audit"})</span></h3>
                <ComplianceBadge item={compliance[2]} />
              </div>
              <div className="grid sm:grid-cols-2 gap-4">
                <div className="space-y-1.5">
                  <Label className={labelCls}>{np ? "पछिल्लो अडिट भएको आर्थिक वर्ष" : "Latest Audited FY"}</Label>
                  <Input type="text" value={profile.auditFy} onChange={(e) => set({ auditFy: e.target.value })} onFocus={onInputFocus} onBlur={onInputBlur} placeholder="2081/82" className={inputCls} />
                  <HelperText np="अडिट भएको आर्थिक वर्ष" en="Fiscal year of latest audit" />
                </div>
                <div className="space-y-1.5">
                  <Label className={labelCls}>{np ? "अडिट स्थिति" : "Audit Status"}</Label>
                  <div className="flex gap-2">
                    {(["Audited & Updated", "Pending Audit"] as AuditStatus[]).map((s) => (
                      <button key={s} onClick={() => set({ auditStatus: s })} className={cn("flex-1 rounded-xl border py-2.5 text-xs font-bold transition-all", profile.auditStatus === s ? s === "Audited & Updated" ? toggleActiveCls : "bg-amber-500 text-slate-950 border-amber-400" : toggleInactiveCls)}>{s}</button>
                    ))}
                  </div>
                  <HelperText np="अडिट पूरा भएपछि मात्र 'Audited & Updated' छान्नुहोस्।" en="Select 'Audited & Updated' only after audit is complete." />
                </div>
              </div>
              <div className="grid sm:grid-cols-2 lg:grid-cols-4 gap-4">
                <div className="space-y-1.5">
                  <Label className={labelCls}>{np ? "जम्मा सम्पत्ति (रु.)" : "Total Assets (NRs.)"}</Label>
                  <Input type="text" value={profile.auditAssets} onChange={(e) => set({ auditAssets: e.target.value })} onFocus={onInputFocus} onBlur={onInputBlur} placeholder="e.g. 85000000" className={inputCls} />
                  <HelperText np="बैलेंस शीट अनुसार जम्मा सम्पत्ति" en="Total assets per balance sheet" />
                </div>
                <div className="space-y-1.5">
                  <Label className={labelCls}>{np ? "जम्मा दायित्व (रु.)" : "Total Liabilities (NRs.)"}</Label>
                  <Input type="text" value={profile.auditLiabilities} onChange={(e) => set({ auditLiabilities: e.target.value })} onFocus={onInputFocus} onBlur={onInputBlur} placeholder="e.g. 32000000" className={inputCls} />
                  <HelperText np="बैलेंस शीट अनुसार जम्मा दायित्व" en="Total liabilities per balance sheet" />
                </div>
                <div className="space-y-1.5">
                  <Label className={labelCls}>{np ? "खुद सम्पत्ति (रु.)" : "Net Worth (NRs.)"}</Label>
                  <Input type="text" value={profile.auditNetWorth} onChange={(e) => set({ auditNetWorth: e.target.value })} onFocus={onInputFocus} onBlur={onInputBlur} placeholder="e.g. 53000000" className={inputCls} />
                  <HelperText np="सम्पत्ति - दायित्व = खुद सम्पत्ति (FIN-1)" en="Assets - Liabilities = Net Worth (FIN-1)" />
                </div>
                <div className="space-y-1.5">
                  <Label className={labelCls}>{np ? "VAT बाहेक निर्माण कारोबार (रु.)" : "Construction Turnover excl. VAT (NRs.)"}</Label>
                  <Input type="text" value={profile.auditTurnoverExclVat} onChange={(e) => set({ auditTurnoverExclVat: e.target.value })} onFocus={onInputFocus} onBlur={onInputBlur} placeholder="e.g. 120000000" className={inputCls} />
                  <HelperText np="VAT बाहेकको निर्माण कारोबार (FIN-2 को लागि)" en="Construction turnover excl. VAT (for FIN-2)" />
                </div>
              </div>
              <VaultDocUpload
                label="Audited Balance Sheet & Income Statement PDF (FIN-1 / FIN-2)"
                hint="Auditor-signed financial statements for the latest audited FY — feeds FIN-1/FIN-2 in every tender."
                doc={profile.auditDoc}
                userId={userId}
                isDemo={isDemo}
                docKey="auditDoc"
                docCategory="audited_balance_sheet"
                fiscalYear={profile.auditFy || undefined}
                onChange={(doc) => set({ auditDoc: doc })}
                missingWarning="Audited Financial Statements PDF Missing — FIN-1/FIN-2 Non-Responsive Risk"
              />
            </div>
          </CardContent>
        </Card>
      )}

      {/* ── STEP 3: Financials ───────────────────────────────────── */}
      {step === 3 && (
        <div className="space-y-4">
          <PartnerManagerBar count={partners.length} shareTotal={shareTotal} onAdd={addPartner} onRemove={removePartner} />
          {partners.map((p, i) => (
            <Card key={p.id || i} className="rounded-2xl border border-slate-700 bg-slate-900/60 shadow-xl">
              <CardHeader className="pb-2 border-b border-slate-700">
                <CardTitle className="text-base flex items-center gap-2">
                  <Landmark className="h-4 w-4 text-emerald-400" />
                  {i === 0 ? (np ? "तपाईंको कम्पनी" : "Your Company") : `${np ? "JV पार्टनर" : "JV Partner"} ${i + 1}`} — {np ? "१० वर्षको आर्थिक विवरण (FIN-1 / FIN-2 / FIN-3)" : "10-Year Financial Vault (FIN-1 / FIN-2 / FIN-3)"}
                </CardTitle>
              </CardHeader>
              <CardContent className="p-6 pt-0">
                <PartnerFinEditor partner={p} onChange={(next) => updatePartner(i, next)} />
              </CardContent>
            </Card>
          ))}
          {partners.length === 0 && <p className="text-sm text-slate-400">{np ? "अहिलेसम्म पार्टनर छैन — मूल्याङ्कन ट्याबबाट पार्टनर थप्नुहोस्।" : "No partners yet — add a partner from the Evaluation tab."}</p>}
        </div>
      )}

      {/* ── STEP 4: Experience ───────────────────────────────────── */}
      {step === 4 && (
        <div className="space-y-4">
          <PartnerManagerBar count={partners.length} shareTotal={shareTotal} onAdd={addPartner} onRemove={removePartner} />
          {partners.map((p, i) => (
            <Card key={p.id || i} className="rounded-2xl border border-slate-700 bg-slate-900/60 shadow-xl">
              <CardHeader className="pb-2 border-b border-slate-700">
                <CardTitle className="text-base flex items-center gap-2">
                  <Briefcase className="h-4 w-4 text-emerald-400" />
                  {i === 0 ? (np ? "तपाईंको कम्पनी" : "Your Company") : `${np ? "JV पार्टनर" : "JV Partner"} ${i + 1}`} — {np ? "अनुभव विवरण (EXP-1 / EXP-2)" : "Experience Vault (EXP-1 / EXP-2)"}
                </CardTitle>
              </CardHeader>
              <CardContent className="p-6 pt-0">
                <PartnerExpEditor partner={p} onChange={(next) => updatePartner(i, next)} />
              </CardContent>
            </Card>
          ))}
        </div>
      )}

      {/* ── STEP 5: Running Works ────────────────────────────────── */}
      {step === 5 && (
        <div className="space-y-4">
          <PartnerManagerBar count={partners.length} shareTotal={shareTotal} onAdd={addPartner} onRemove={removePartner} />
          {partners.map((p, i) => (
            <div key={p.id || i} className="space-y-4">
              <Card className="rounded-2xl border border-slate-700 bg-slate-900/60 shadow-xl">
                <CardHeader className="pb-2 border-b border-slate-700">
                  <CardTitle className="text-base flex items-center gap-2">
                    <Scale className="h-4 w-4 text-emerald-400" />
                    {i === 0 ? (np ? "तपाईंको कम्पनी" : "Your Company") : `${np ? "JV पार्टनर" : "JV Partner"} ${i + 1}`} — {np ? "चलिरहेका सरकारी ठेक्का (ELI-3)" : "Running Contracts (ELI-3)"}
                  </CardTitle>
                </CardHeader>
                <CardContent className="p-6 pt-0">
                  <PartnerRunningEditor partner={p} onChange={(next) => updatePartner(i, next)} />
                </CardContent>
              </Card>
              <Card className="rounded-2xl border border-slate-700 bg-slate-900/60 shadow-xl">
                <CardHeader className="pb-2 border-b border-slate-700">
                  <CardTitle className="text-base">{np ? "बाँकी मुद्दा (LIT-1)" : "Pending Litigation (LIT-1)"}</CardTitle>
                </CardHeader>
                <CardContent className="p-6 pt-0">
                  <PartnerLitEditor partner={p} onChange={(next) => updatePartner(i, next)} />
                </CardContent>
              </Card>
            </div>
          ))}
        </div>
      )}

      {/* ── STEP 6: Team & Equipment ─────────────────────────────── */}
      {step === 6 && (
        <div className="space-y-4">
          <Card className="rounded-2xl border border-slate-700 bg-slate-900/60 shadow-xl">
            <CardHeader className="pb-2 border-b border-slate-700">
              <CardTitle className="flex items-center gap-2 text-base"><Users className="h-5 w-5 text-emerald-400" /> {np ? "चरण ६ — मुख्य कर्मचारी (PER-1 / PER-2)" : "Step 6 — Key Personnel (PER-1 / PER-2)"}</CardTitle>
              <HelperText np="तपाईंको स्थायी कर्मचारी सूची। हरेक नयाँ ठेक्कामा PER-1/PER-2 यहीँबाट आफैं भरिन्छ — फरक मान्छे चाहिएमा मात्र ठेक्का अनुसार बदल्नुहोस्।" en="Your standing staff roster. Every new tender auto-fills PER-1/PER-2 from here — edit per-tender only when the bid needs different people." />
            </CardHeader>
            <CardContent className="space-y-3 p-6 pt-0">
              {personnelRows.map((r, i) => (
                <div key={i} className="grid sm:grid-cols-5 gap-3 rounded-2xl border border-slate-700 p-4 bg-slate-800/60">
                  <div className="space-y-1.5">
                    <Label className={labelCls}>{np ? "भूमिका" : "Role"}</Label>
                    <Input value={r.role} onChange={(e) => updatePersonnel(i, { role: e.target.value })} placeholder={np ? "साइट इन्जिनियर" : "Site Engineer"} className={inputCls} />
                    <HelperText np="उदाहरण: परियोजना प्रबन्धक, साइट इन्जिनियर, सर्वेयर" en="E.g. Project Manager, Site Engineer, Surveyor" />
                  </div>
                  <div className="space-y-1.5">
                    <Label className={labelCls}>{np ? "नाम" : "Name"}</Label>
                    <Input value={r.name} onChange={(e) => updatePersonnel(i, { name: e.target.value })} placeholder={np ? "पूरा नाम" : "Full name"} className={inputCls} />
                  </div>
                  <div className="space-y-1.5">
                    <Label className={labelCls}>{np ? "योग्यता" : "Qualification"}</Label>
                    <Input value={r.qualification} onChange={(e) => updatePersonnel(i, { qualification: e.target.value })} placeholder={np ? "BE Civil, NEC दर्ता" : "BE Civil, NEC Reg."} className={inputCls} />
                    <HelperText np="शैक्षिक योग्यता र NEC दर्ता नम्बर" en="Educational qualification & NEC registration number" />
                  </div>
                  <div className="space-y-1.5">
                    <Label className={labelCls}>{np ? "अनुभव" : "Experience"}</Label>
                    <Input value={r.experience} onChange={(e) => updatePersonnel(i, { experience: e.target.value })} placeholder={np ? "८ वर्ष" : "8 years"} className={inputCls} />
                    <HelperText np="सम्बन्धित क्षेत्रमा कार्य अनुभव (वर्षमा)" en="Relevant work experience in years" />
                  </div>
                  <div className="flex items-end">
                    <Button size="sm" variant="ghost" className="rounded-full text-red-400 hover:bg-red-950/30 h-10" onClick={() => removePersonnel(i)} disabled={personnelRows.length <= 1}><Trash2 className="h-4 w-4" /></Button>
                  </div>
                </div>
              ))}
              <Button size="sm" variant="outline" className="rounded-full" onClick={addPersonnel}><Plus className="h-4 w-4 mr-1" /> {np ? "कर्मचारी थप्नुहोस्" : "Add Personnel"}</Button>
            </CardContent>
          </Card>

          <Card className="rounded-2xl border border-slate-700 bg-slate-900/60 shadow-xl">
            <CardHeader className="pb-2 border-b border-slate-700">
              <CardTitle className="flex items-center gap-2 text-base"><Briefcase className="h-5 w-5 text-emerald-400" /> {np ? "मेसिनरी सूची (EQU)" : "Equipment Fleet (EQU)"}</CardTitle>
              <HelperText np="आफ्नो/भाडाको मेसिनको स्थायी सूची। हरेक नयाँ ठेक्कामा EQU यहीँबाट आफैं भरिन्छ।" en="Owned/leased machinery standing list. Auto-fills EQU in every new tender." />
            </CardHeader>
            <CardContent className="space-y-3 p-6 pt-0">
              {equipmentRows.map((r, i) => (
                <div key={i} className="grid sm:grid-cols-5 gap-3 rounded-2xl border border-slate-700 p-4 bg-slate-800/60">
                  <div className="space-y-1.5">
                    <Label className={labelCls}>{np ? "मेसिन" : "Item"}</Label>
                    <Input value={r.item} onChange={(e) => updateEquipment(i, { item: e.target.value })} placeholder={np ? "एक्साभेटर" : "Excavator"} className={inputCls} />
                  </div>
                  <div className="space-y-1.5">
                    <Label className={labelCls}>{np ? "विवरण" : "Description"}</Label>
                    <Input value={r.description} onChange={(e) => updateEquipment(i, { description: e.target.value })} placeholder={np ? "मोडेल / वर्ष" : "Model / year"} className={inputCls} />
                  </div>
                  <div className="space-y-1.5">
                    <Label className={labelCls}>{np ? "क्षमता" : "Capacity"}</Label>
                    <Input value={r.capacity} onChange={(e) => updateEquipment(i, { capacity: e.target.value })} placeholder={np ? "१.२ cum" : "1.2 cum"} className={inputCls} />
                    <HelperText np="मेसिनको क्षमता (उदाहरण: १.२ cum, १२० HP)" en="Equipment capacity (e.g. 1.2 cum, 120 HP)" />
                  </div>
                  <div className="space-y-1.5">
                    <Label className={labelCls}>{np ? "सङ्ख्या" : "Quantity"}</Label>
                    <Input value={r.quantity} onChange={(e) => updateEquipment(i, { quantity: e.target.value })} placeholder="2" className={inputCls} />
                    <HelperText np="उपलब्ध मेसिनको सङ्ख्या" en="Number of units available" />
                  </div>
                  <div className="flex items-end">
                    <Button size="sm" variant="ghost" className="rounded-full text-red-400 hover:bg-red-950/30 h-10" onClick={() => removeEquipment(i)} disabled={equipmentRows.length <= 1}><Trash2 className="h-4 w-4" /></Button>
                  </div>
                </div>
              ))}
              <Button size="sm" variant="outline" className="rounded-full" onClick={addEquipment}><Plus className="h-4 w-4 mr-1" /> {np ? "मेसिन थप्नुहोस्" : "Add Equipment"}</Button>
              <div className={cn("rounded-2xl p-3.5 text-sm", infoBannerCls)}>
                              {np ? <>सुझाव: ठेक्का अनुसारको परिवर्तन <strong>Forms</strong> ट्याबमा (PER-1/PER-2/EQU) हुन्छ — भल्ट भनेको हरेक नयाँ ठेक्का सुरु गर्ने स्थायी मुख्य सूची हो।</> : <>Tip: Per-tender tweaks still live in the <strong>Forms</strong> tab (PER-1/PER-2/EQU) — the vault is your standing master list that seeds every new tender.</>}</div>
                          </CardContent>
                        </Card>
                      </div>
                    )}

      {/* Nav */}
      <div className="flex items-center justify-between">
        <Button variant="outline" className="rounded-full" onClick={() => setStep(Math.max(1, step - 1))} disabled={step === 1}><ChevronLeft className="h-4 w-4 mr-1" /> {np ? "अघिल्लो" : "Previous"}</Button>
        <span className="text-xs font-semibold text-slate-400">{np ? `चरण ${step} / ६` : `Step ${step} of 6`}</span>
        <Button className="rounded-full bg-emerald-500 hover:bg-emerald-600 text-slate-950" onClick={() => setStep(Math.min(6, step + 1))} disabled={step === 6}>{np ? "अर्को" : "Next"} <ChevronRight className="h-4 w-4 ml-1" /></Button>
      </div>
    </div>
  );
}

function PartnerManagerBar({ count, shareTotal, onAdd, onRemove }: { count: number; shareTotal: number; onAdd: () => void; onRemove: (idx: number) => void }) {
  const lang = useUiLang();
  const np = lang === "np";
  const shareOk = count <= 1 || Math.abs(shareTotal - 100) < 0.01;
  const atMax = count >= 3;
  return (
    <Card className="rounded-2xl border border-slate-700 bg-slate-900/60 shadow-xl">
      <CardContent className="py-4">
        <div className="flex flex-wrap items-center gap-3">
          <div className="flex-1 min-w-[200px]">
            <p className="font-bold text-sm text-emerald-400">{np ? `JV पार्टनर — ${count} / ३` : `JV Partners — ${count} of 3`}</p>
            <p className="text-xs text-slate-400 mt-0.5">
              {count === 1
                ? (np ? "एक्लै फर्म। JV मा भाग लिन यहाँ पार्टनर थप्नुहोस् (PPMO अनुसार बढीमा ३)।" : "Single entity. Add a partner here to bid as a JV (max 3, PPMO).")
                : np ? `जम्मा सेयर: ${shareTotal}% ${shareOk ? "✓ = १००%" : "⚠ १००% हुनुपर्छ"}` : `Combined share: ${shareTotal}% ${shareOk ? "✓ = 100%" : "⚠ must total 100%"}`}
            </p>
          </div>
          {count > 1 && (
            <div className="flex items-center gap-1.5">
              {Array.from({ length: count }).map((_, i) => (
                <span key={i} className="flex items-center gap-1">
                  <Badge variant="outline" className={cn("rounded-full text-[10px]", i === 0 ? badgeActiveCls : badgeInactiveCls)}>{i === 0 ? "P1 · You" : `P${i + 1}`}</Badge>
                  {i > 0 && (
                    <button className="rounded-full text-red-400 hover:bg-red-950/30 p-1" title={`Remove Partner ${i + 1}`} onClick={() => onRemove(i)}><Trash2 className="h-3.5 w-3.5" /></button>
                  )}
                </span>
              ))}
            </div>
          )}
          <div className="flex items-center gap-2">
            <Button
              size="sm"
              variant="outline"
              className="rounded-full"
              onClick={onAdd}
              disabled={atMax}
              title={atMax ? (np ? "अधिकतम ३ JV पार्टनर अनुमत (PPMO नियम)" : "Maximum 3 JV Partners allowed per PPMO rules") : undefined}
            >
              <Plus className="h-4 w-4 mr-1" /> {np ? "JV पार्टनर थप्नुहोस्" : "Add JV Partner"}
            </Button>
            {atMax && (
              <span className="text-xs font-semibold text-red-400 whitespace-nowrap">
                {np ? "अधिकतम ३ JV पार्टनर अनुमत (PPMO नियम)" : "Maximum 3 JV Partners allowed per PPMO rules"}
              </span>
            )}
          </div>
        </div>
        {count > 1 && !shareOk && <p className="text-xs font-semibold text-red-400 mt-2">{np ? `⚠ JV सेयर जम्मा ठ्याक्कै १००% हुनुपर्छ — अहिले ${shareTotal}% छ। योग्यता जाँच ट्याबमा सेयर मिलाउनुहोस्।` : `⚠ JV shares must total exactly 100% — currently ${shareTotal}%. Fix shares in the Evaluation tab.`}</p>}
      </CardContent>
    </Card>
  );
}

function ComplianceBadge({ item }: { item: ReturnType<typeof computeCompliance>[number] | undefined }) {
  const lang = useUiLang();
  const np = lang === "np";
  if (!item) return null;
  if (item.status === "ok") return <Badge className={cn("rounded-full", okBannerCls)}><CheckCircle2 className="h-3 w-3 mr-1" />{item.detail}</Badge>;
  if (item.status === "warn") return <Badge className={cn("rounded-full", warnBannerCls)}><AlertTriangle className="h-3 w-3 mr-1" />{item.detail}</Badge>;
  if (item.status === "expired") return <Badge className={cn("rounded-full", alertBannerCls)}><XCircle className="h-3 w-3 mr-1" />{np ? "म्याद सकियो" : "EXPIRED"}</Badge>;
  return <Badge className={cn("rounded-full", "border-slate-700 bg-slate-800 text-slate-400")}>{np ? "भरेको छैन" : "Not set"}</Badge>;
}

/** Live countdown for the IRD Time Extension (म्याद थप) — red when expired, amber <=30 days. */
function TaxCountdownAlert({ profile }: { profile: ContractorProfile }) {
  const lang = useUiLang();
  const np = lang === "np";
  const isExtension = profile.taxEvidenceType === "IRD Time Extension (म्याद थप)";
  if (!isExtension || !profile.taxExpiryDate) return null;
  const days = Math.round((new Date(profile.taxExpiryDate + "T00:00:00").getTime() - new Date(new Date().toDateString()).getTime()) / 86400000);
  if (isNaN(days)) return null;
  if (days < 0) {
    return <div className="rounded-xl border-2 border-red-600 bg-red-950/60 text-red-200 px-3.5 py-2.5 text-xs font-bold flex items-center gap-2 shadow"><AlertTriangle className="h-4 w-4 shrink-0" /><span>{np ? `⏰ म्याद थप (IRD Time Extension) सकियो — ${Math.abs(days)} दिन भयो (${profile.taxExpiryDate}) — अन्तिम कर चुक्ता प्रमाणपत्रको PDF तुरुन्त अपलोड गर्नुहोस्।` : `⏰ IRD TIME EXTENSION (म्याद थप) EXPIRED ${Math.abs(days)} day(s) ago (${profile.taxExpiryDate}) — upload the final Tax Clearance Certificate PDF immediately.`}</span></div>;
  }
  if (days <= 30) {
    return <div className="rounded-xl border-2 border-amber-500 bg-amber-950/60 text-amber-200 px-3.5 py-2.5 text-xs font-bold flex items-center gap-2"><AlertTriangle className="h-4 w-4 shrink-0 text-amber-400" /><span>{np ? `⏰ म्याद थप सकिन ${days} दिन बाँकी (${profile.taxExpiryDate}) — अन्तिम कर चुक्ता प्रमाणपत्रको PDF अहिलेदेखि तयार राख्नुहोस्।` : `⏰ म्याद थप expires in ${days} day(s) (${profile.taxExpiryDate}) — prepare the final Tax Clearance Certificate PDF now.`}</span></div>;
  }
  return <div className="rounded-xl border border-emerald-500/40 bg-emerald-950/60 text-emerald-200 px-3.5 py-2.5 text-xs font-bold flex items-center gap-2"><CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-400" /><span>{np ? `⏰ म्याद थप मान्य छ — ${profile.taxExpiryDate} (पौष मसान्त) सम्म ${days} दिन बाँकी।` : `⏰ म्याद थप valid — ${days} day(s) remaining until ${profile.taxExpiryDate} (Poush end).`}</span></div>;
}