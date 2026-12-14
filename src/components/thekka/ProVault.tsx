import { useState, type ChangeEvent } from "react";
import {
  Building2, CalendarClock, Landmark, Briefcase, Scale, Users,
  ChevronLeft, ChevronRight, CheckCircle2, AlertTriangle, XCircle, Save, Loader2,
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
import type { PartnerEqc } from "./types";
import { PartnerFinEditor, PartnerExpEditor, PartnerRunningEditor, PartnerLitEditor } from "./ProPartnerEditors";
import { removeWhiteBackground } from "./state";

interface Props {
  profile: ContractorProfile;
  onProfileChange: (p: ContractorProfile) => void;
  partners: PartnerEqc[];
  onPartnersChange: (partners: PartnerEqc[]) => void;
  onSave: () => Promise<void>;
  saving: boolean;
}

const STEPS = [
  { id: 1, label: "Identity & Letterhead", icon: Building2 },
  { id: 2, label: "Annual Compliance Locker", icon: CalendarClock },
  { id: 3, label: "Financial Vault (FIN)", icon: Landmark },
  { id: 4, label: "Experience Vault (EXP)", icon: Briefcase },
  { id: 5, label: "Running & Litigation", icon: Scale },
  { id: 6, label: "Personnel & Equipment", icon: Users },
];

export function ProVault({ profile, onProfileChange, partners, onPartnersChange, onSave, saving }: Props) {
  const [step, setStep] = useState(1);
  const [uploading, setUploading] = useState<"sig" | "stamp" | null>(null);

  const set = (patch: Partial<ContractorProfile>) => onProfileChange({ ...profile, ...patch });
  const compliance = computeCompliance(profile);

  const handleImage = async (e: ChangeEvent<HTMLInputElement>, kind: "sig" | "stamp") => {
    const file = e.target.files?.[0];
    if (!file) return;
    setUploading(kind);
    try {
      const result = await removeWhiteBackground(file);
      if (kind === "sig") set({ signatureDataUrl: result.dataUrl });
      else set({ stampDataUrl: result.dataUrl });
      toast.success(kind === "sig" ? "Signature saved to vault." : "Stamp saved to vault.");
    } catch {
      toast.error("Could not process image. Try a PNG with transparent/white background.");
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

  const field = (label: string, value: string, onChange: (v: string) => void, placeholder = "", type = "text") => (
    <div className="space-y-1.5">
      <Label className="text-xs font-semibold text-slate-600">{label}</Label>
      <Input type={type} value={value} onChange={(e) => onChange(e.target.value)} placeholder={placeholder} className="rounded-xl" />
    </div>
  );

  return (
    <div className="space-y-5">
      {/* Stepper */}
      <div className="flex flex-wrap gap-2">
        {STEPS.map((s) => {
          const Icon = s.icon;
          const active = step === s.id;
          return (
            <button
              key={s.id}
              onClick={() => setStep(s.id)}
              className={cn(
                "flex items-center gap-2 rounded-full px-3.5 py-2 text-xs font-semibold border transition-all",
                active ? "bg-[#0B1F3A] text-white border-[#0B1F3A] shadow-md" : "bg-white text-slate-600 border-slate-200 hover:border-slate-400"
              )}
            >
              <Icon className="h-3.5 w-3.5" />
              <span className="hidden sm:inline">{s.id}. {s.label}</span>
              <span className="sm:hidden">{s.id}</span>
            </button>
          );
        })}
        <Button
          className="ml-auto rounded-full bg-emerald-600 hover:bg-emerald-700 text-white font-semibold"
          onClick={async () => { await onSave(); }}
          disabled={saving}
        >
          {saving ? <Loader2 className="h-4 w-4 animate-spin mr-2" /> : <Save className="h-4 w-4 mr-2" />}
          Save Vault
        </Button>
      </div>

      {step === 1 && (
        <Card className="rounded-3xl border-slate-200 shadow-sm">
          <CardHeader>
            <CardTitle className="flex items-center gap-2"><Building2 className="h-5 w-5 text-[#0B1F3A]" /> Step 1 — Company Identity &amp; Letterhead</CardTitle>
            <p className="text-sm text-slate-500">Entered once. Auto-fills every tender letter, form and Excel sheet.</p>
          </CardHeader>
          <CardContent className="grid sm:grid-cols-2 gap-4">
            {field("Legal Name (English)", profile.firmNameEn, (v) => set({ firmNameEn: v }), "Himal Construction Pvt. Ltd.")}
            {field("Legal Name (Nepali)", profile.firmNameNp, (v) => set({ firmNameNp: v }), "हिमाल कन्स्ट्रक्सन प्रा.लि.")}
            {field("Registration No.", profile.registrationNo, (v) => set({ registrationNo: v }), "123456/075/076")}
            {field("Registration Date (BS)", profile.registrationDate, (v) => set({ registrationDate: v }), "2075-04-12")}
            <div className="space-y-1.5">
              <Label className="text-xs font-semibold text-slate-600">Construction License Class</Label>
              <div className="flex gap-2">
                {["A", "B", "C", "D"].map((c) => (
                  <button
                    key={c}
                    onClick={() => set({ licenseClass: c })}
                    className={cn(
                      "flex-1 rounded-xl border py-2 text-sm font-bold transition-all",
                      profile.licenseClass === c ? "bg-[#0B1F3A] text-white border-[#0B1F3A]" : "bg-white text-slate-600 border-slate-200 hover:border-slate-400"
                    )}
                  >
                    {c}
                  </button>
                ))}
              </div>
            </div>
            {field("PAN / VAT No.", profile.panVatNo, (v) => set({ panVatNo: v }), "600123456")}
            {field("Office Address", profile.address, (v) => set({ address: v }), "Baneshwor, Kathmandu")}
            {field("Phone", profile.phone, (v) => set({ phone: v }), "01-4471234")}
            {field("Contact Email", profile.emailContact, (v) => set({ emailContact: v }), "info@company.com.np")}
            {field("Bolpatra e-GP ID", profile.bolpatraId, (v) => set({ bolpatraId: v }), "e.g. 12345")}
            {field("Authorized Signatory Name", profile.proprietorName, (v) => set({ proprietorName: v }), "Ram Bahadur Thapa")}
            {field("Signatory Designation", profile.proprietorDesignation, (v) => set({ proprietorDesignation: v }), "Managing Director")}
            {field("Letterhead Header (optional override)", profile.letterheadHeader, (v) => set({ letterheadHeader: v }), "Leave blank to auto-generate")}
            {field("Letterhead Footer (optional override)", profile.letterheadFooter, (v) => set({ letterheadFooter: v }), "Leave blank to auto-generate")}

            <div className="space-y-1.5">
              <Label className="text-xs font-semibold text-slate-600">Transparent Signature PNG</Label>
              <div className="flex items-center gap-3">
                <Input type="file" accept="image/*" className="rounded-xl" onChange={(e) => handleImage(e, "sig")} disabled={uploading === "sig"} />
                {profile.signatureDataUrl && <img src={profile.signatureDataUrl} alt="Signature" className="h-10 w-auto rounded bg-white border border-slate-200 p-1" />}
              </div>
              {uploading === "sig" && <p className="text-xs text-slate-400 flex items-center gap-1"><Loader2 className="h-3 w-3 animate-spin" /> Processing…</p>}
            </div>
            <div className="space-y-1.5">
              <Label className="text-xs font-semibold text-slate-600">Company Stamp PNG</Label>
              <div className="flex items-center gap-3">
                <Input type="file" accept="image/*" className="rounded-xl" onChange={(e) => handleImage(e, "stamp")} disabled={uploading === "stamp"} />
                {profile.stampDataUrl && <img src={profile.stampDataUrl} alt="Stamp" className="h-10 w-auto rounded bg-white border border-slate-200 p-1" />}
              </div>
              {uploading === "stamp" && <p className="text-xs text-slate-400 flex items-center gap-1"><Loader2 className="h-3 w-3 animate-spin" /> Processing…</p>}
            </div>
          </CardContent>
        </Card>
      )}

      {step === 2 && (
        <Card className="rounded-3xl border-slate-200 shadow-sm">
          <CardHeader>
            <CardTitle className="flex items-center gap-2"><CalendarClock className="h-5 w-5 text-[#0B1F3A]" /> Step 2 — Annual Compliance Locker</CardTitle>
            <p className="text-sm text-slate-500">Only 3 updates per year. The dashboard banner tracks days remaining automatically.</p>
          </CardHeader>
          <CardContent className="space-y-6">
            {/* Milestone 1 */}
            <div className="rounded-2xl border border-slate-200 p-4 bg-slate-50/60">
              <div className="flex items-center justify-between mb-3">
                <h3 className="font-bold text-sm text-[#0B1F3A]">Milestone 1 — Business License Renewal <span className="font-normal text-slate-400">(Shrawan / Ashoj)</span></h3>
                <ComplianceBadge item={compliance[0]} />
              </div>
              <div className="grid sm:grid-cols-2 gap-4">
                {field("Renewal Fiscal Year", profile.licenseRenewalFy, (v) => set({ licenseRenewalFy: v }), "2082/83")}
                <div className="space-y-1.5">
                  <Label className="text-xs font-semibold text-slate-600">Renewal Status</Label>
                  <div className="flex gap-2">
                    {(["Renewed", "Pending", "Expired"] as LicenseRenewalStatus[]).map((s) => (
                      <button
                        key={s}
                        onClick={() => set({ licenseRenewalStatus: s })}
                        className={cn(
                          "flex-1 rounded-xl border py-2 text-xs font-bold transition-all",
                          profile.licenseRenewalStatus === s
                            ? s === "Renewed" ? "bg-emerald-600 text-white border-emerald-600" : s === "Expired" ? "bg-red-600 text-white border-red-600" : "bg-amber-500 text-white border-amber-500"
                            : "bg-white text-slate-600 border-slate-200 hover:border-slate-400"
                        )}
                      >
                        {s}
                      </button>
                    ))}
                  </div>
                </div>
              </div>
            </div>

            {/* Milestone 2 */}
            <div className="rounded-2xl border border-slate-200 p-4 bg-slate-50/60">
              <div className="flex items-center justify-between mb-3">
                <h3 className="font-bold text-sm text-[#0B1F3A]">Milestone 2 — Tax Clearance / Extension <span className="font-normal text-slate-400">(Ashoj / Poush)</span></h3>
                <ComplianceBadge item={compliance[1]} />
              </div>
              <div className="grid sm:grid-cols-3 gap-4">
                {field("Tax Clearance FY", profile.taxClearanceFy, (v) => set({ taxClearanceFy: v }), "2081/82")}
                <div className="space-y-1.5">
                  <Label className="text-xs font-semibold text-slate-600">Evidence Type</Label>
                  <select
                    value={profile.taxEvidenceType}
                    onChange={(e) => set({ taxEvidenceType: e.target.value as TaxEvidenceType })}
                    className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm"
                  >
                    <option>Tax Clearance Certificate</option>
                    <option>Tax Return Submission Evidence</option>
                    <option>IRD Time Extension (म्याद थप)</option>
                  </select>
                </div>
                {field("Expiry Date (AD)", profile.taxExpiryDate, (v) => set({ taxExpiryDate: v }), "2026-01-14", "date")}
              </div>
              <p className="text-xs text-slate-400 mt-2">IRD म्याद थप is valid up to Poush end — set the expiry date and the banner counts down automatically.</p>
            </div>

            {/* Milestone 3 */}
            <div className="rounded-2xl border border-slate-200 p-4 bg-slate-50/60">
              <div className="flex items-center justify-between mb-3">
                <h3 className="font-bold text-sm text-[#0B1F3A]">Milestone 3 — Annual Audit <span className="font-normal text-slate-400">(Post-Audit Update)</span></h3>
                <ComplianceBadge item={compliance[2]} />
              </div>
              <div className="grid sm:grid-cols-2 gap-4">
                {field("Latest Audited FY", profile.auditFy, (v) => set({ auditFy: v }), "2081/82")}
                <div className="space-y-1.5">
                  <Label className="text-xs font-semibold text-slate-600">Audit Status</Label>
                  <div className="flex gap-2">
                    {(["Audited & Updated", "Pending Audit"] as AuditStatus[]).map((s) => (
                      <button
                        key={s}
                        onClick={() => set({ auditStatus: s })}
                        className={cn(
                          "flex-1 rounded-xl border py-2 text-xs font-bold transition-all",
                          profile.auditStatus === s
                            ? s === "Audited & Updated" ? "bg-emerald-600 text-white border-emerald-600" : "bg-amber-500 text-white border-amber-500"
                            : "bg-white text-slate-600 border-slate-200 hover:border-slate-400"
                        )}
                      >
                        {s}
                      </button>
                    ))}
                  </div>
                </div>
              </div>
            </div>
          </CardContent>
        </Card>
      )}

      {step === 3 && (
        <div className="space-y-4">
          {partners.map((p, i) => (
            <Card key={p.id || i} className="rounded-3xl border-slate-200 shadow-sm">
              <CardHeader className="pb-2">
                <CardTitle className="text-base flex items-center gap-2">
                  <Landmark className="h-4 w-4 text-[#0B1F3A]" />
                  {i === 0 ? "Your Company" : `JV Partner ${i + 1}`} — 10-Year Financial Vault (FIN-1 / FIN-2 / FIN-3)
                </CardTitle>
              </CardHeader>
              <CardContent>
                <PartnerFinEditor partner={p} onChange={(next) => updatePartner(i, next)} />
              </CardContent>
            </Card>
          ))}
          {partners.length === 0 && <p className="text-sm text-slate-500">No partners yet — add a partner from the Evaluation tab.</p>}
        </div>
      )}

      {step === 4 && (
        <div className="space-y-4">
          {partners.map((p, i) => (
            <Card key={p.id || i} className="rounded-3xl border-slate-200 shadow-sm">
              <CardHeader className="pb-2">
                <CardTitle className="text-base flex items-center gap-2">
                  <Briefcase className="h-4 w-4 text-[#0B1F3A]" />
                  {i === 0 ? "Your Company" : `JV Partner ${i + 1}`} — Experience Vault (EXP-1 / EXP-2)
                </CardTitle>
              </CardHeader>
              <CardContent>
                <PartnerExpEditor partner={p} onChange={(next) => updatePartner(i, next)} />
              </CardContent>
            </Card>
          ))}
        </div>
      )}

      {step === 5 && (
        <div className="space-y-4">
          {partners.map((p, i) => (
            <div key={p.id || i} className="space-y-4">
              <Card className="rounded-3xl border-slate-200 shadow-sm">
                <CardHeader className="pb-2">
                  <CardTitle className="text-base flex items-center gap-2">
                    <Scale className="h-4 w-4 text-[#0B1F3A]" />
                    {i === 0 ? "Your Company" : `JV Partner ${i + 1}`} — Running Contracts (ELI-3)
                  </CardTitle>
                </CardHeader>
                <CardContent>
                  <PartnerRunningEditor partner={p} onChange={(next) => updatePartner(i, next)} />
                </CardContent>
              </Card>
              <Card className="rounded-3xl border-slate-200 shadow-sm">
                <CardHeader className="pb-2">
                  <CardTitle className="text-base">Pending Litigation (LIT-1)</CardTitle>
                </CardHeader>
                <CardContent>
                  <PartnerLitEditor partner={p} onChange={(next) => updatePartner(i, next)} />
                </CardContent>
              </Card>
            </div>
          ))}
        </div>
      )}

      {step === 6 && (
        <Card className="rounded-3xl border-slate-200 shadow-sm">
          <CardHeader>
            <CardTitle className="flex items-center gap-2"><Users className="h-5 w-5 text-[#0B1F3A]" /> Step 6 — Key Personnel (PER-1/2) &amp; Equipment Fleet (EQU)</CardTitle>
            <p className="text-sm text-slate-500">
              Personnel resumes and machinery are managed per-tender in the Forms tab (PER-1, PER-2, EQU) — they auto-fill from your tender workspace. Your company engineers and fleet details entered there are saved with each tender.
            </p>
          </CardHeader>
          <CardContent>
            <div className="rounded-2xl bg-amber-50 border border-amber-200 p-4 text-sm text-amber-900">
              Tip: Open any tender → <strong>Forms</strong> tab → PER-1/PER-2/EQU sections to maintain staff resumes and owned/leased machinery. These flow directly into the printable Section IV forms and the e-GP checklist.
            </div>
          </CardContent>
        </Card>
      )}

      {/* Nav */}
      <div className="flex items-center justify-between">
        <Button variant="outline" className="rounded-full" onClick={() => setStep(Math.max(1, step - 1))} disabled={step === 1}>
          <ChevronLeft className="h-4 w-4 mr-1" /> Previous
        </Button>
        <span className="text-xs font-semibold text-slate-400">Step {step} of 6</span>
        <Button className="rounded-full bg-[#0B1F3A] hover:bg-[#12305c] text-white" onClick={() => setStep(Math.min(6, step + 1))} disabled={step === 6}>
          Next <ChevronRight className="h-4 w-4 ml-1" />
        </Button>
      </div>
    </div>
  );
}

function ComplianceBadge({ item }: { item: ReturnType<typeof computeCompliance>[number] | undefined }) {
  if (!item) return null;
  if (item.status === "ok") return <Badge className="bg-emerald-100 text-emerald-800 border-emerald-200 rounded-full"><CheckCircle2 className="h-3 w-3 mr-1" />{item.detail}</Badge>;
  if (item.status === "warn") return <Badge className="bg-amber-100 text-amber-800 border-amber-200 rounded-full"><AlertTriangle className="h-3 w-3 mr-1" />{item.detail}</Badge>;
  if (item.status === "expired") return <Badge className="bg-red-100 text-red-800 border-red-200 rounded-full"><XCircle className="h-3 w-3 mr-1" />EXPIRED</Badge>;
  return <Badge className="bg-slate-100 text-slate-600 border-slate-200 rounded-full">Not set</Badge>;
}
