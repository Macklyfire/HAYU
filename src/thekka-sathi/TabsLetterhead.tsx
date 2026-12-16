import type { ChangeEvent } from "react";
import { Building, Signature, Stamp, Trash2, Image as ImageIcon, Loader2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Badge } from "@/components/ui/badge";
import { Separator } from "@/components/ui/separator";
import { cn } from "@/lib/utils";
import { TIER_LABELS, type ContractorData, type EgpChecklistData, type ProcurementTier } from "./state";
import { useUiLang } from "./i18n";

export interface LetterheadTabProps {
  contractor: ContractorData;
  setContractor: (updater: (p: ContractorData) => ContractorData) => void;
  procurementTier: ProcurementTier;
  selectTier: (t: ProcurementTier) => void;
  isTierA: boolean; isTierB: boolean; isTierC: boolean;
  egp: EgpChecklistData;
  setEgp: (updater: (p: EgpChecklistData) => EgpChecklistData) => void;
  isJV: boolean;
  uploadingSig: boolean; uploadingStamp: boolean;
  onSignatureUpload: (e: ChangeEvent<HTMLInputElement>) => void;
  onStampUpload: (e: ChangeEvent<HTMLInputElement>) => void;
  flushLocalSave: () => void;
  isTypingRef: { current: boolean };
}

export function LetterheadTab(props: LetterheadTabProps) {
  const { contractor, setContractor, procurementTier, selectTier, isTierA, isTierB, isTierC, egp, setEgp, isJV, uploadingSig, uploadingStamp, onSignatureUpload, onStampUpload, flushLocalSave, isTypingRef } = props;
  const lang = useUiLang();
  const np = lang === "np";
  const setC = (patch: Partial<ContractorData>) => setContractor((p) => ({ ...p, ...patch }));
  const onInputFocus = () => { isTypingRef.current = true; };
  const onInputBlur = () => { isTypingRef.current = false; flushLocalSave(); };
  return (
    <div className="space-y-6">
      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2"><Building className="w-5 h-5" /> {np ? "कम्पनी लेटरहेड र मुख्य विवरण" : "Contractor Letterhead & Master Profile"}</CardTitle>
          <CardDescription>{np ? "फर्मको विवरण एकपटक भर्नुहोस् — सबै Section IV फारममा आफैं भरिन्छ। PAN/VAT, दर्ता नम्बर, प्रोप्राइटर/सही गर्ने व्यक्ति, सही र छापको PNG।" : "Enter firm details once — saved in localStorage and auto-populated on every Section IV form. PAN/VAT, Reg. No., Proprietor/Signatory, Signature PNG and Company Stamp PNG."}</CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4">
            <div className="space-y-1"><Label>{np ? "फर्म / कम्पनीको नाम (English)" : "Firm / Company Name (English)"}</Label><Input value={contractor.firmNameEn} onChange={(e) => setC({ firmNameEn: e.target.value })} onFocus={onInputFocus} onBlur={onInputBlur} placeholder={np ? "जस्तै Himalayan Construction Pvt. Ltd." : "e.g. Himalayan Construction Pvt. Ltd."} /></div>
            <div className="space-y-1"><Label>फर्म / कम्पनीको नाम (नेपाली)</Label><Input value={contractor.firmNameNp} onChange={(e) => setC({ firmNameNp: e.target.value })} onFocus={onInputFocus} onBlur={onInputBlur} placeholder={np ? "जस्तै हिमालयन निर्माण प्रा.लि." : "e.g. हिमालयन निर्माण प्रा.लि."} /></div>
            <div className="space-y-1"><Label>{np ? "ठेगाना (Address)" : "Address / ठेगाना"}</Label><Input value={contractor.address} onChange={(e) => setC({ address: e.target.value })} onFocus={onInputFocus} onBlur={onInputBlur} placeholder={np ? "वडा नं., नगरपालिका, जिल्ला" : "Ward No., Municipality, District"} /></div>
            <div className="space-y-1"><Label>{np ? "प्रोप्राइटर / सही गर्ने व्यक्ति" : "Proprietor / Authorized Signatory"}</Label><Input value={contractor.proprietorName} onChange={(e) => setC({ proprietorName: e.target.value })} onFocus={onInputFocus} onBlur={onInputBlur} placeholder={np ? "पूरा नाम" : "Full name"} /></div>
            <div className="space-y-1"><Label>{np ? "पद (Designation)" : "Designation / पद"}</Label><Input value={contractor.proprietorDesignation} onChange={(e) => setC({ proprietorDesignation: e.target.value })} onFocus={onInputFocus} onBlur={onInputBlur} placeholder={np ? "जस्तै प्रोप्राइटर / अधिकृत प्रतिनिधि" : "e.g. Proprietor / Authorized Representative"} /></div>
            <div className="space-y-1"><Label>{np ? "फोन (Phone)" : "Phone / फोन"}</Label><Input type="tel" value={contractor.phone} onChange={(e) => setC({ phone: e.target.value })} onFocus={onInputFocus} onBlur={onInputBlur} placeholder="98xxxxxxxx" /></div>
            <div className="space-y-1"><Label>{np ? "इमेल (Email)" : "Email / इमेल"}</Label><Input type="email" value={contractor.email} onChange={(e) => setC({ email: e.target.value })} onFocus={onInputFocus} onBlur={onInputBlur} placeholder="info@example.com" /></div>
            <div className="space-y-1"><Label>PAN / VAT No.</Label><Input value={contractor.panVatNo} onChange={(e) => setC({ panVatNo: e.target.value })} onFocus={onInputFocus} onBlur={onInputBlur} placeholder={np ? "जस्तै 609xxxxxx" : "e.g. 609xxxxxx"} /></div>
            <div className="space-y-1"><Label>{np ? "दर्ता नम्बर (Registration No.)" : "Registration No. / दर्ता नम्बर"}</Label><Input value={contractor.registrationNo} onChange={(e) => setC({ registrationNo: e.target.value })} onFocus={onInputFocus} onBlur={onInputBlur} placeholder={np ? "जस्तै 123456/078/79" : "e.g. 123456/078/79"} /></div>
          </div>
          <Separator orientation="horizontal" className="my-4" />
          <div className="space-y-1">
            <Label className="font-medium">{np ? "ठेक्का सेटअप — सबै Section IV फारम आफैं भरिन्छ" : "Smart Tender Setup — auto-populates all Section IV forms"}</Label>
            <p className="text-xs text-muted-foreground">{np ? "रोजगारदाताको नाम, Contract ID र प्रोजेक्टको नाम भर्ने बित्तिकै तलका सबै फारम आफैं भरिन्छन्।" : "As soon as Employer Name, Contract Identification No. and Name of Contract / Project are entered, every form below fills automatically."}</p>
          </div>
          <div className="rounded-xl border border-slate-200 bg-slate-50 p-4 space-y-3">
            <div>
              <Label className="font-semibold text-slate-900">{np ? "ठेक्काको स्तर छान्नुहोस् — PPMO SBD (Revised September 2026)" : "Procurement Tier Selector — PPMO SBD (Revised September 2026)"}</Label>
              <p className="text-xs text-slate-500 mt-1">{np ? "Tier A Sealed Quotation NRs. २० लाखसम्म (45/75 दिन) · Tier B NCB 1S1E NRs. २ करोडसम्म (90/120 दिन) · Tier C NCB 1S2E NRs. २ करोडभन्दा माथि (90/120 दिन, छुट्टै Technical र Price पत्र)।" : "Tier A Sealed Quotation <= NRs. 2M (45/75 days) · Tier B NCB 1S1E <= NRs. 20M (90/120 days) · Tier C NCB 1S2E > NRs. 20M (90/120 days, separate Technical & Price letters)."}</p>
            </div>
            <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
              <button type="button" onClick={() => selectTier("tierA-sealed")} aria-pressed={isTierA} className={cn("text-left rounded-xl border-2 p-4 transition bg-white", isTierA ? "border-emerald-600 ring-2 ring-emerald-100" : "border-slate-200 hover:border-slate-300")}>
                <span className="flex items-center justify-between gap-2"><span className="font-semibold text-sm text-slate-900">{np ? "Tier A — Sealed Quotation (सिलबन्दी दरभाउ)" : "Tier A — Sealed Quotation"}</span>{isTierA && <Badge className="bg-emerald-600 text-white">{np ? "छानियो" : "Selected"}</Badge>}</span>
                <span className="block text-xs text-slate-600 mt-1">{np ? "NRs. २० लाखसम्म · बोलपत्र म्याद 45 दिन · धरौटी म्याद 75 दिन (45+30)" : "Up to NRs. 2 Million · Bid Validity 45 days · Bid Security 75 days (45+30)"}</span>
                <span className="block text-xs text-slate-500 mt-2 leading-relaxed">{np ? "सरल दरभाउ फारमहरू। छुट्टै Technical/Price खाम छैन।" : "Simplified quotation forms. No separate technical/price envelopes."}</span>
              </button>
              <button type="button" onClick={() => selectTier("tierB-1s1e")} aria-pressed={isTierB} className={cn("text-left rounded-xl border-2 p-4 transition bg-white", isTierB ? "border-indigo-600 ring-2 ring-indigo-100" : "border-slate-200 hover:border-slate-300")}>
                <span className="flex items-center justify-between gap-2"><span className="font-semibold text-sm text-slate-900">Tier B — NCB 1S1E</span>{isTierB && <Badge className="bg-indigo-600 text-white">{np ? "छानियो" : "Selected"}</Badge>}</span>
                <span className="block text-xs text-slate-600 mt-1">{np ? "NRs. २ करोडसम्म — एउटै खाम · बोलपत्र म्याद 90 दिन · धरौटी म्याद 120 दिन (90+30)" : "Up to NRs. 20 Million — Single Envelope · Bid Validity 90 days · Bid Security 120 days (90+30)"}</span>
                <span className="block text-xs text-slate-500 mt-2 leading-relaxed">{np ? "एउटै खामको Letter of Bid, पूर्ण Section IV फारमहरू र योग्यता जाँचसहित।" : "Single-envelope Letter of Bid with full Section IV forms + EQC gap analysis."}</span>
              </button>
              <button type="button" onClick={() => selectTier("tierC-1s2e")} aria-pressed={isTierC} className={cn("text-left rounded-xl border-2 p-4 transition bg-white", isTierC ? "border-violet-600 ring-2 ring-violet-100" : "border-slate-200 hover:border-slate-300")}>
                <span className="flex items-center justify-between gap-2"><span className="font-semibold text-sm text-slate-900">Tier C — NCB 1S2E</span>{isTierC && <Badge className="bg-violet-600 text-white">{np ? "छानियो" : "Selected"}</Badge>}</span>
                <span className="block text-xs text-slate-600 mt-1">{np ? "NRs. २ करोडभन्दा माथि — दुई खाम · बोलपत्र म्याद 90 दिन · धरौटी म्याद 120 दिन (90+30)" : "Above NRs. 20 Million — Two Envelope · Bid Validity 90 days · Bid Security 120 days (90+30)"}</span>
                <span className="block text-xs text-slate-500 mt-2 leading-relaxed">{np ? "छुट्टै Letter of Technical Bid (दररेट नखुलाउने) र Letter of Price Bid।" : "Separate Letter of Technical Bid (no price disclosed) and Letter of Price Bid."}</span>
              </button>
            </div>
            {isTierA && <p className="text-xs leading-relaxed text-emerald-900 bg-emerald-50 border border-emerald-200 rounded-lg px-3 py-2">{np ? "Tier A — Sealed Quotation (NRs. २० लाखसम्म): बोलपत्र म्याद 45 दिन, धरौटी म्याद 75 दिन (45+30)।" : "Tier A — Sealed Quotation (up to NRs. 2 Million): Bid Validity 45 days, Bid Security Validity 75 days (45+30)."}</p>}
            {isTierB && <p className="text-xs leading-relaxed text-indigo-900 bg-indigo-50 border border-indigo-200 rounded-lg px-3 py-2">{np ? "Tier B — NCB 1S1E (NRs. २ करोडसम्म, एउटै खाम): बोलपत्र म्याद 90 दिन, धरौटी म्याद 120 दिन (90+30)।" : "Tier B — NCB 1S1E (up to NRs. 20 Million, Single Envelope): Bid Validity 90 days, Bid Security Validity 120 days (90+30)."}</p>}
            {isTierC && <p className="text-xs leading-relaxed text-violet-900 bg-violet-50 border border-violet-200 rounded-lg px-3 py-2">{np ? "Tier C — NCB 1S2E (NRs. २ करोडभन्दा माथि, दुई खाम): छुट्टै Letter of Technical Bid (दररेट नखुलाउने) र Letter of Price Bid। बोलपत्र म्याद 90 दिन, धरौटी म्याद 120 दिन (90+30)।" : "Tier C — NCB 1S2E (above NRs. 20 Million, Two Envelope): separate Letter of Technical Bid (no price disclosed) and Letter of Price Bid. Bid Validity 90 days, Bid Security Validity 120 days (90+30)."}</p>}
          </div>
          <div className="rounded-xl border border-slate-200 bg-white p-4 space-y-3">
            <div>
              <Label className="font-semibold text-slate-900">{np ? "e-GP ठेक्का सेटअप — भाग लिने तरिका, स्वदेशी/विदेशी र मूल्य समायोजन (e-GP जाँच सूचीमा असर गर्छ)" : "e-GP Tender Setup — Bidding Mode, Domestic Bidder & Price Adjustment (drives the e-GP Checklist)"}</Label>
              <p className="text-xs text-slate-500 mt-1">{np ? <>यी विकल्पहरूले <strong>e-GP जाँच सूची (ITB 21.1 / 23.1)</strong> ट्याबमा अनिवार्य कागजातहरू आफैं खुला/बन्द गर्छन्: JV सम्झौता (Note b), VAT/PAN र कर चुक्ता (स्वदेशीका लागि मात्र), र मूल्य समायोजन तालिका (BDS ITB 14.6 / 15.4)।</> : <>These toggles auto-activate conditional-mandatory documents in the <strong>e-GP Submission Checklist (ITB 21.1 / 23.1)</strong> tab: JV Agreement (Note b), VAT/PAN &amp; Tax Clearance (domestic only), and Price Adjustment Table (BDS ITB 14.6 / 15.4).</>}</p>
            </div>
            <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
              <div className="space-y-1">
                <Label>{np ? "भाग लिने तरिका" : "Bidding Mode"}</Label>
                <div className="flex bg-slate-100 rounded-lg border border-slate-200 overflow-hidden">
                  <Button type="button" variant={egp.biddingMode === "single" ? "default" : "outline"} size="sm" onClick={() => setEgp((p) => ({ ...p, biddingMode: "single" }))} className={cn("flex-1 px-2 text-xs font-medium", egp.biddingMode === "single" && "bg-slate-900 hover:bg-slate-800 text-white")}>{np ? "एक्लै फर्म" : "Single Entity"}</Button>
                  <Button type="button" variant={egp.biddingMode === "jv" ? "default" : "outline"} size="sm" onClick={() => setEgp((p) => ({ ...p, biddingMode: "jv" }))} className={cn("flex-1 px-2 text-xs font-medium", egp.biddingMode === "jv" && "bg-violet-600 hover:bg-violet-700 text-white")}>{np ? "JV (बढीमा ३ पार्टनर)" : "Joint Venture (JV — Up to 3 Partners)"}</Button>
                </div>
                <p className="text-[11px] text-slate-500">{isJV ? (np ? "JV मोड: JV सम्झौता अनिवार्य हुन्छ + Note (b) पार्टनर अनुसारको जाँच खुल्छ।" : "JV mode: JV Agreement becomes Mandatory + Note (b) partner-wise verification rows activate.") : (np ? "एक्लै फर्म: JV सम्झौता लागू हुँदैन।" : "Single Entity: JV Agreement is N/A.")}</p>
              </div>
              <div className="space-y-1">
                <Label>{np ? "बोलपत्रदाताको प्रकार" : "Bidder Type"}</Label>
                <div className="flex bg-slate-100 rounded-lg border border-slate-200 overflow-hidden">
                  <Button type="button" variant={egp.domesticBidder ? "default" : "outline"} size="sm" onClick={() => setEgp((p) => ({ ...p, domesticBidder: true }))} className={cn("flex-1 px-2 text-xs font-medium", egp.domesticBidder && "bg-emerald-600 hover:bg-emerald-700 text-white")}>{np ? "स्वदेशी फर्म" : "Domestic Bidder"}</Button>
                  <Button type="button" variant={!egp.domesticBidder ? "default" : "outline"} size="sm" onClick={() => setEgp((p) => ({ ...p, domesticBidder: false }))} className={cn("flex-1 px-2 text-xs font-medium", !egp.domesticBidder && "bg-slate-900 hover:bg-slate-800 text-white")}>{np ? "विदेशी फर्म" : "Foreign Bidder"}</Button>
                </div>
                <p className="text-[11px] text-slate-500">{np ? "VAT/PAN र कर चुक्ता स्वदेशी फर्मका लागि मात्र अनिवार्य हो।" : "VAT/PAN & Tax Clearance are Mandatory for domestic bidders only."}</p>
              </div>
              <div className="space-y-1">
                <Label>{np ? "मूल्य समायोजन (BDS ITB 14.6 / 15.4)" : "Price Adjustment (BDS ITB 14.6 / 15.4)"}</Label>
                <div className="flex bg-slate-100 rounded-lg border border-slate-200 overflow-hidden">
                  <Button type="button" variant={!egp.priceAdjustmentApplicable ? "default" : "outline"} size="sm" onClick={() => setEgp((p) => ({ ...p, priceAdjustmentApplicable: false }))} className={cn("flex-1 px-2 text-xs font-medium", !egp.priceAdjustmentApplicable && "bg-slate-900 hover:bg-slate-800 text-white")}>{np ? "लागू हुँदैन" : "Not Applicable"}</Button>
                  <Button type="button" variant={egp.priceAdjustmentApplicable ? "default" : "outline"} size="sm" onClick={() => setEgp((p) => ({ ...p, priceAdjustmentApplicable: true }))} className={cn("flex-1 px-2 text-xs font-medium", egp.priceAdjustmentApplicable && "bg-amber-600 hover:bg-amber-700 text-white")}>{np ? "लागू हुन्छ — अनिवार्य" : "Applicable — Mandatory"}</Button>
                </div>
                <p className="text-[11px] text-slate-500">{np ? "खुला गरेपछि मूल्य समायोजन तालिका Price Bid मा अनिवार्य हुन्छ।" : "When enabled, the Price Adjustment Table becomes Conditional Mandatory in the Price Bid."}</p>
              </div>
            </div>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
              <div className="space-y-1"><Label>{np ? "व्यवसाय दर्ता इजाजतपत्र — नवीकरण आर्थिक वर्ष" : "Business Registration Licence — Renewal Fiscal Year"}</Label><Select value={egp.businessLicenseRenewalFY} onValueChange={(v) => setEgp((p) => ({ ...p, businessLicenseRenewalFY: v }))} onFocus={onInputFocus} onBlur={onInputBlur}><SelectTrigger className="w-full"><SelectValue /></SelectTrigger><SelectContent><SelectItem value="2080/81">2080/81</SelectItem><SelectItem value="2081/82">2081/82</SelectItem><SelectItem value="2082/83">2082/83</SelectItem><SelectItem value="2083/84">2083/84</SelectItem></SelectContent></Select></div>
              <div className="space-y-1"><Label>{np ? "कर चुक्ता प्रमाणपत्र — आर्थिक वर्ष" : "Tax Clearance Certificate — Fiscal Year"}</Label><Select value={egp.taxClearanceFY} onValueChange={(v) => setEgp((p) => ({ ...p, taxClearanceFY: v }))} onFocus={onInputFocus} onBlur={onInputBlur}><SelectTrigger className="w-full"><SelectValue /></SelectTrigger><SelectContent><SelectItem value="2080/81">2080/81</SelectItem><SelectItem value="2081/82">2081/82</SelectItem><SelectItem value="2082/83">2082/83</SelectItem><SelectItem value="2083/84">2083/84</SelectItem></SelectContent></Select></div>
            </div>
          </div>
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4">
            <div className="space-y-1"><Label>{np ? "रोजगारदाताको नाम (Employer)" : "Employer Name / कार्यालयको नाम"}</Label><Input value={contractor.employerName} onChange={(e) => setC({ employerName: e.target.value })} onFocus={onInputFocus} onBlur={onInputBlur} placeholder={np ? "जस्तै Rural Municipality" : "e.g. Rural Municipality"} /></div>
            <div className="space-y-1"><Label>{np ? "Contract Identification No." : "Contract Identification No."}</Label><Input value={contractor.contractId} onChange={(e) => setC({ contractId: e.target.value })} onFocus={onInputFocus} onBlur={onInputBlur} placeholder={np ? "जस्तै NCB/Works/084/01" : "e.g. NCB/Works/084/01"} /></div>
            <div className="space-y-1"><Label>{np ? "ठेक्का / प्रोजेक्टको नाम" : "Name of Contract / Project"}</Label><Input value={contractor.projectName} onChange={(e) => setC({ projectName: e.target.value })} onFocus={onInputFocus} onBlur={onInputBlur} placeholder={np ? "जस्तै Road Gravelling Work" : "e.g. Road Gravelling Work"} /></div>
            <div className="space-y-1"><Label>{np ? "अनुमानित लागत (NRs.)" : "Estimated Cost (NRs.) / अनुमानित लागत"}</Label><Input type="text" value={contractor.estimatedCost} onChange={(e) => setC({ estimatedCost: e.target.value.replace(/[^0-9.]/g, "") })} onFocus={onInputFocus} onBlur={onInputBlur} placeholder={np ? "जस्तै 15000000" : "e.g. 15000000"} className="text-right" /></div>
          </div>
          <p className="text-xs text-slate-500">{np ? "हालको स्तर: " : "Current tier: "}<strong>{TIER_LABELS[procurementTier]}</strong></p>
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2"><Signature className="w-5 h-5" /> {np ? "हस्ताक्षर र छाप (Signature & Stamp)" : "हस्ताक्षर र छाप — Signature & Stamp"}</CardTitle>
          <CardDescription>{np ? "सही र कम्पनी छापको PNG एकपटक अपलोड गर्नुहोस्। सेतो पृष्ठभूमि आफैं हट्छ। मुख्य विवरणमा सेभ हुन्छ।" : "Upload transparent PNG signature and company stamp once. White paper background is auto-removed. Saved in localStorage master profile."}</CardDescription>
        </CardHeader>
        <CardContent className="space-y-6">
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            <div className="space-y-4">
              <div className="flex items-center justify-between"><Label>{np ? "अधिकृत हस्ताक्षर (Signature)" : "Authorized Signature / अधिकृत हस्ताक्षर"}</Label>{contractor.signatureDataUrl && <Button variant="outline" size="sm" onClick={() => setC({ signatureDataUrl: null })} className="text-xs"><Trash2 className="w-3 h-3 mr-1" /> {np ? "हटाउनुहोस्" : "Clear"}</Button>}</div>
              <div className="border border-border rounded-lg p-4 relative group">
                {contractor.signatureDataUrl ? (
                  <div className="relative"><img src={contractor.signatureDataUrl} alt="Signature" className="max-w-full max-h-32 object-contain rounded border border-border/50" /><button type="button" onClick={() => setC({ signatureDataUrl: null })} className="absolute top-1 right-1 bg-red-500/90 text-white rounded-full p-1 hover:bg-red-600 transition" aria-label="Remove signature"><span className="text-xs px-1">✕</span></button></div>
                ) : (
                  <div className="flex flex-col items-center justify-center h-32 bg-muted/50 rounded border border-dashed border-muted"><ImageIcon className="w-8 h-8 text-muted-foreground mb-2" /><p className="text-xs text-muted-foreground">{np ? "सही अपलोड भएको छैन" : "No signature uploaded"}</p><label className="cursor-pointer flex items-center gap-2 px-4 py-2 bg-primary text-primary-foreground rounded hover:bg-primary/90 transition text-sm font-medium"><ImageIcon className="w-3 h-3" /> {np ? "तस्बिर छान्नुहोस्" : "Choose Image"}<input type="file" accept="image/*" hidden onChange={onSignatureUpload} disabled={uploadingSig} /></label>{uploadingSig && <p className="text-xs text-primary mt-2 flex items-center gap-1"><Loader2 className="w-3 h-3 animate-spin" /> {np ? "तयार हुँदैछ…" : "Processing…"}</p>}</div>
                )}
              </div>
            </div>
            <div className="space-y-4">
              <div className="flex items-center justify-between"><Label>{np ? "कम्पनीको छाप (Stamp)" : "Company Stamp / कम्पनीको छाप"}</Label>{contractor.stampDataUrl && <Button variant="outline" size="sm" onClick={() => setC({ stampDataUrl: null })} className="text-xs"><Trash2 className="w-3 h-3 mr-1" /> {np ? "हटाउनुहोस्" : "Clear"}</Button>}</div>
              <div className="border border-border rounded-lg p-4 relative group">
                {contractor.stampDataUrl ? (
                  <div className="relative"><img src={contractor.stampDataUrl} alt="Stamp" className="max-w-full max-h-32 object-contain rounded border border-border/50" /><button type="button" onClick={() => setC({ stampDataUrl: null })} className="absolute top-1 right-1 bg-red-500/90 text-white rounded-full p-1 hover:bg-red-600 transition" aria-label="Remove stamp"><span className="text-xs px-1">✕</span></button></div>
                ) : (
                  <div className="flex flex-col items-center justify-center h-32 bg-muted/50 rounded border border-dashed border-muted"><Stamp className="w-8 h-8 text-muted-foreground mb-2" /><p className="text-xs text-muted-foreground">{np ? "छाप अपलोड भएको छैन" : "No stamp uploaded"}</p><label className="cursor-pointer flex items-center gap-2 px-4 py-2 bg-primary text-primary-foreground rounded hover:bg-primary/90 transition text-sm font-medium"><ImageIcon className="w-3 h-3" /> {np ? "तस्बिर छान्नुहोस्" : "Choose Image"}<input type="file" accept="image/*" hidden onChange={onStampUpload} disabled={uploadingStamp} /></label>{uploadingStamp && <p className="text-xs text-primary mt-2 flex items-center gap-1"><Loader2 className="w-3 h-3 animate-spin" /> {np ? "तयार हुँदैछ…" : "Processing…"}</p>}</div>
                )}
              </div>
            </div>
          </div>
        </CardContent>
      </Card>
    </div>
  );
}
