import type { ChangeEvent } from "react";
import { useEffect, useState } from "react";
import { Building, Signature, Stamp, Trash2, Image as ImageIcon, Loader2, ChevronDown, ChevronUp, Info, HelpCircle, Upload } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Badge } from "@/components/ui/badge";
import { Separator } from "@/components/ui/separator";
import { cn } from "@/lib/utils";
import { TIER_LABELS, type BidFormData, type ContractorData, type EgpChecklistData, type ProcurementTier } from "./state";
import { useUiLang, HelperText, EQC_HELPERS } from "./i18n";
import { removeWhiteBackground } from "./state";
import { uploadLogo, uploadSignature, uploadStamp, uploadLetterpad, removeVaultDoc, resolveDocUrl, type VaultDoc } from "./docStore";
import { supabase } from "@/integrations/supabase/client";
import { DOC_BUCKET } from "./docStore";

export interface LetterheadTabProps {
  contractor: ContractorData;
  setContractor: (updater: (p: ContractorData) => ContractorData) => void;
  bidForm: BidFormData;
  setBidForm: (updater: (p: BidFormData) => BidFormData) => void;
  procurementTier: ProcurementTier;
  selectTier: (t: ProcurementTier) => void;
  isTierA: boolean; isTierB: boolean; isTierC: boolean;
  egp: EgpChecklistData;
  setEgp: (updater: (p: EgpChecklistData) => EgpChecklistData) => void;
  isJV: boolean;
  uploadingSig: boolean; uploadingStamp: boolean; uploadingLogo: boolean; uploadingLetterpad: boolean;
  userId: string | null;
  isDemo: boolean;
  onLogoUpload: (e: ChangeEvent<HTMLInputElement>) => void;
  onSignatureUpload: (e: ChangeEvent<HTMLInputElement>) => void;
  onStampUpload: (e: ChangeEvent<HTMLInputElement>) => void;
  onLetterpadUpload: (e: ChangeEvent<HTMLInputElement>) => void;
  flushLocalSave: () => void;
  isTypingRef: { current: boolean };
}

const TIER_PILL: { id: ProcurementTier; short: string; full: string; color: string; bg: string; text: string; border: string; desc: string; descNp: string }[] = [
  { id: "tierA-sealed", short: "Tier A — Sealed Quotation", full: TIER_LABELS["tierA-sealed"], color: "emerald", bg: "bg-emerald-950/40", text: "text-emerald-700", border: "border-emerald-200", desc: "Up to NRs. 2M · Bid Validity 45 days · Bid Security 75 days (45+30)", descNp: "NRs. २० लाखसम्म · बोलपत्र म्याद ४५ दिन · धरौटी म्याद ७५ दिन (४५+३०)" },
  { id: "tierB-1s1e", short: "Tier B — NCB 1S1E", full: TIER_LABELS["tierB-1s1e"], color: "indigo", bg: "bg-indigo-950/40", text: "text-indigo-700", border: "border-indigo-200", desc: "Up to NRs. 20M — Single Envelope · Bid Validity 90 days · Bid Security 120 days (90+30)", descNp: "NRs. २ करोडसम्म — एउटै खाम · बोलपत्र म्याद ९० दिन · धरौटी म्याद १२० दिन (९०+३०)" },
  { id: "tierC-1s2e", short: "Tier C — NCB 1S2E", full: TIER_LABELS["tierC-1s2e"], color: "violet", bg: "bg-violet-950/40", text: "text-violet-700", border: "border-violet-200", desc: "Above NRs. 20M — Two Envelope · Bid Validity 90 days · Bid Security 120 days (90+30)", descNp: "NRs. २ करोडभन्दा माथि — दुई खाम · बोलपत्र म्याद ९० दिन · धरौटी म्याद १२० दिन (९०+३०)" },
];

export function LetterheadTab(props: LetterheadTabProps) {
  const { contractor, setContractor, bidForm, setBidForm, procurementTier, selectTier, isTierA, isTierB, isTierC, egp, setEgp, isJV, uploadingSig, uploadingStamp, uploadingLogo, uploadingLetterpad, userId, isDemo, onLogoUpload, onSignatureUpload, onStampUpload, onLetterpadUpload, flushLocalSave, isTypingRef } = props;
  const lang = useUiLang();
  const np = lang === "np";
  const setC = (patch: Partial<ContractorData>) => setContractor((p) => ({ ...p, ...patch }));
  const onInputFocus = () => { isTypingRef.current = true; };
  const onInputBlur = () => { isTypingRef.current = false; flushLocalSave(); };
  const [showAdvancedLetterhead, setShowAdvancedLetterhead] = useState(false);
  const [logoPreviewUrl, setLogoPreviewUrl] = useState<string | null>(null);
  const [sigPreviewUrl, setSigPreviewUrl] = useState<string | null>(null);
  const [stampPreviewUrl, setStampPreviewUrl] = useState<string | null>(null);
  const [letterpadPreviewUrl, setLetterpadPreviewUrl] = useState<string | null>(null);

  // Resolve VaultDoc URLs for display
  useEffect(() => {
    let cancelled = false;
    (async () => {
      if (contractor.logoDoc) {
        const url = await resolveDocUrl(contractor.logoDoc);
        if (!cancelled) setLogoPreviewUrl(url);
      } else {
        setLogoPreviewUrl(null);
      }
      if (contractor.signatureDoc) {
        const url = await resolveDocUrl(contractor.signatureDoc);
        if (!cancelled) setSigPreviewUrl(url);
      } else {
        setSigPreviewUrl(null);
      }
      if (contractor.stampDoc) {
        const url = await resolveDocUrl(contractor.stampDoc);
        if (!cancelled) setStampPreviewUrl(url);
      } else {
        setStampPreviewUrl(null);
      }
      if (contractor.letterpadDoc) {
        const url = await resolveDocUrl(contractor.letterpadDoc);
        if (!cancelled) setLetterpadPreviewUrl(url);
      } else {
        setLetterpadPreviewUrl(null);
      }
    })();
    return () => { cancelled = true; };
  }, [contractor.logoDoc, contractor.signatureDoc, contractor.stampDoc, contractor.letterpadDoc]);

  const field = (label: string, value: string, onChange: (v: string) => void, placeholder = "", type = "text", helperNp?: string, helperEn?: string) => (
    <div className="space-y-1.5">
      <Label className="text-sm font-semibold text-slate-200">{label}</Label>
      <Input className="bg-slate-900 border-slate-700 text-slate-100 placeholder:text-slate-400 rounded-xl h-10" type={type} value={value} onChange={(e) => onChange(e.target.value)} onFocus={onInputFocus} onBlur={onInputBlur} placeholder={placeholder} />
      {(helperNp || helperEn) && <HelperText np={helperNp || ""} en={helperEn || ""} />}
    </div>
  );

  const selectField = (label: string, value: string, onChange: (v: string) => void, options: { value: string; label: string }[], helperNp?: string, helperEn?: string) => (
      <div className="space-y-1.5">
        <Label className="text-sm font-semibold text-slate-200">{label}</Label>
        <Select value={value} onValueChange={onChange}>
          <SelectTrigger className="rounded-xl h-10 bg-slate-900 border-slate-700 text-slate-100"><SelectValue placeholder={np ? "छान्नुहोस्" : "Select"} /></SelectTrigger>
          <SelectContent>{options.map((o) => <SelectItem key={o.value} value={o.value}>{o.label}</SelectItem>)}</SelectContent>
        </Select>
        {(helperNp || helperEn) && <HelperText np={helperNp || ""} en={helperEn || ""} />}
      </div>
    );

  return (
    <div className="space-y-6 p-6">
      {/* ── Company Master Profile ───────────────────────────────── */}
      <Card className="rounded-2xl border-slate-700 bg-[#1e293b] text-slate-100 shadow-sm">
        <CardHeader className="pb-4">
          <CardTitle className="flex items-center gap-2 text-lg"><Building className="w-5 h-5 text-emerald-400" /> {np ? "कम्पनी लेटरहेड र मुख्य विवरण" : "Contractor Letterhead & Master Profile"}</CardTitle>
          <CardDescription className="text-base text-slate-300">{np ? "फर्मको विवरण एकपटक भर्नुहोस् — सबै Section IV फारममा आफैं भरिन्छ। PAN/VAT, दर्ता नम्बर, प्रोप्राइटर/सही गर्ने व्यक्ति, सही र छापको PNG।" : "Enter firm details once — auto-populated on every Section IV form. PAN/VAT, Reg. No., Proprietor/Signatory, Signature PNG and Company Stamp PNG."}</CardDescription>
        </CardHeader>
        <CardContent className="space-y-6 p-6 pt-0">

          {/* Basic Identity Grid */}
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-5">
            {field(
              np ? "फर्म / कम्पनीको नाम (English)" : "Firm / Company Name (English)",
              contractor.firmNameEn, (v) => setC({ firmNameEn: v }), np ? "जस्तै Himalayan Construction Pvt. Ltd." : "e.g. Himalayan Construction Pvt. Ltd.",
              "text",
              np ? "कम्पनीको आधिकारिक अङ्ग्रेजी नाम" : "Official English company name"
            )}
            {field(
              np ? "फर्म / कम्पनीको नाम (नेपाली)" : "Firm / Company Name (Nepali)",
              contractor.firmNameNp, (v) => setC({ firmNameNp: v }), np ? "जस्तै हिमालयन निर्माण प्रा.लि." : "e.g. हिमालयन निर्माण प्रा.लि.",
              "text",
              np ? "कम्पनीको आधिकारिक नेपाली नाम" : "Official Nepali company name"
            )}
            {field(
              np ? "ठेगाना (Address)" : "Address",
              contractor.address, (v) => setC({ address: v }), np ? "वडा नं., नगरपालिका, जिल्ला" : "Ward No., Municipality, District",
              "text",
              np ? "कार्यालयको पूरा ठेगाना" : "Full office address"
            )}
            {field(
              np ? "प्रोप्राइटर / सही गर्ने व्यक्ति" : "Proprietor / Authorized Signatory",
              contractor.proprietorName, (v) => setC({ proprietorName: v }), np ? "पूरा नाम" : "Full name",
              "text",
              np ? "बोलपत्रमा सही गर्ने व्यक्तिको नाम" : "Name of person signing the bid"
            )}
            {field(
              np ? "पद (Designation)" : "Designation",
              contractor.proprietorDesignation, (v) => setC({ proprietorDesignation: v }), np ? "जस्तै प्रोप्राइटर / अधिकृत प्रतिनिधि" : "e.g. Proprietor / Authorized Representative",
              "text",
              np ? "सही गर्ने व्यक्तिको पदवी" : "Signatory's designation"
            )}
            {field(
              np ? "फोन (Phone)" : "Phone",
              contractor.phone, (v) => setC({ phone: v }), "98xxxxxxxx", "tel",
              np ? "सम्पर्क फोन नम्बर" : "Contact phone number"
            )}
            {field(
              np ? "इमेल (Email)" : "Email",
              contractor.email, (v) => setC({ email: v }), "info@example.com", "email",
              np ? "सम्पर्क इमेल ठेगाना" : "Contact email address"
            )}
            {field(
              "PAN / VAT No.",
              contractor.panVatNo, (v) => setC({ panVatNo: v }), np ? "जस्तै 609xxxxxx" : "e.g. 609xxxxxx",
              "text",
              np ? "कर दर्ता नम्बर (PAN/VAT)" : "Tax registration number (PAN/VAT)"
            )}
            {field(
              np ? "दर्ता नम्बर (Registration No.)" : "Registration No.",
              contractor.registrationNo, (v) => setC({ registrationNo: v }), np ? "जस्तै 123456/078/79" : "e.g. 123456/078/79",
              "text",
              np ? "कम्पनी दर्ता नम्बर" : "Company registration number"
            )}
          </div>

          <Separator orientation="horizontal" className="my-4" />

          {/* Smart Tender Setup */}
          <div className="space-y-1.5">
            <Label className="font-semibold text-slate-100 text-sm">{np ? "ठेक्का सेटअप — सबै Section IV फारम आफैं भरिन्छ" : "Smart Tender Setup — auto-populates all Section IV forms"}</Label>
            <HelperText np="रोजगारदाताको नाम, Contract ID र प्रोजेक्टको नाम भर्ने बित्तिकै तलका सबै फारम आफैं भरिन्छन्।" en="As soon as Employer Name, Contract Identification No. and Name of Contract / Project are entered, every form below fills automatically." />
          </div>
          <div className="rounded-xl border border-slate-700 bg-slate-900/60 p-5 space-y-4">
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4">
              {field(
                np ? "रोजगारदाताको नाम (Employer)" : "Employer Name",
                contractor.employerName, (v) => setC({ employerName: v }), np ? "जस्तै Rural Municipality" : "e.g. Rural Municipality",
                "text",
                np ? "ठेक्का दिने निकायको नाम" : "Name of the procuring entity"
              )}
              {field(
                np ? "Contract Identification No." : "Contract Identification No.",
                contractor.contractId, (v) => setC({ contractId: v }), np ? "जस्तै NCB/Works/084/01" : "e.g. NCB/Works/084/01",
                "text",
                np ? "बोलपत्रमा उल्लिखित ठेक्का पहिचान नम्बर" : "Contract ID from the bidding document"
              )}
              {field(
                np ? "ठेक्का / प्रोजेक्टको नाम" : "Name of Contract / Project",
                contractor.projectName, (v) => setC({ projectName: v }), np ? "जस्तै Road Gravelling Work" : "e.g. Road Gravelling Work",
                "text",
                np ? "ठेक्काको आधिकारिक नाम" : "Official contract/project name"
              )}
              {field(
                np ? "अनुमानित लागत (NRs.)" : "Estimated Cost (NRs.)",
                contractor.estimatedCost, (v) => setC({ estimatedCost: v.replace(/[^0-9.]/g, "") }), np ? "जस्तै 15000000" : "e.g. 15000000", "text",
                np ? "ठेक्काको अनुमानित लागत (रुपैयाँमा)" : "Estimated contract cost in NRs."
              )}
            </div>
            <p className="text-xs text-slate-300">{np ? "हालको स्तर: " : "Current tier: "}<strong>{TIER_LABELS[procurementTier]}</strong></p>
          </div>

          {/* Procurement Tier Selector */}
          <div className="space-y-1.5">
            <Label className="font-semibold text-slate-100 text-sm">{np ? "ठेक्काको स्तर छान्नुहोस् — PPMO SBD (Revised September 2026)" : "Procurement Tier Selector — PPMO SBD (Revised September 2026)"}</Label>
            <HelperText np="Tier A = Sealed Quotation ≤ २० लाख · Tier B = NCB 1S1E ≤ २ करोड · Tier C = NCB 1S2E > २ करोड (छुट्टै Technical/Price खाम)" en="Tier A = Sealed Quotation ≤ 2M · Tier B = NCB 1S1E ≤ 20M · Tier C = NCB 1S2E > 20M (separate Technical/Price envelopes)" />
          </div>
          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            {TIER_PILL.map((t) => (
                          <button
                            key={t.id}
                            type="button"
                            onClick={() => selectTier(t.id)}
                            aria-pressed={procurementTier === t.id}
                            className={cn(
                              "text-left rounded-xl border-2 p-5 transition-all",
                              procurementTier === t.id
                                ? "bg-emerald-500 text-slate-950 font-bold border-emerald-400 shadow-sm"
                                : "bg-slate-900 text-slate-200 border border-slate-700 hover:bg-slate-800 hover:text-white"
                            )}
                          >
                            <div className="flex items-start justify-between gap-2">
                              <span className="font-semibold text-sm">{np ? t.short : t.short}</span>
                              {procurementTier === t.id && <Badge className="bg-emerald-400 text-slate-950 font-bold">{np ? "छानियो" : "Selected"}</Badge>}
                            </div>
                            <p className="block text-xs text-slate-300 mt-2 leading-relaxed">{np ? t.descNp : t.desc}</p>
                          </button>
                        ))}
                      </div>
            
                      {/* Tier B 1S1E Experience Required Toggle */}
                      {procurementTier === "tierB-1s1e" && (
                        <div className="space-y-3 mt-4">
                          <Label className="font-semibold text-slate-100 text-sm">{np ? "बोलपत्र अनुभव आवश्यकता" : "Bid Experience Required"}</Label>
                          <div className="flex bg-slate-900 rounded-xl border border-slate-700 overflow-hidden">
                            <Button
                              type="button"
                              variant={!bidForm.experienceRequired ? "default" : "outline"}
                              size="sm"
                              onClick={() => setBidForm((p) => ({ ...p, experienceRequired: false }))}
                              className={cn("flex-1 px-3 text-sm font-medium", !bidForm.experienceRequired && "bg-emerald-500 hover:bg-emerald-400 text-slate-950 border-emerald-400 shadow-sm", bidForm.experienceRequired && "bg-slate-900 text-slate-200 border border-slate-700 hover:bg-slate-800 hover:text-white")}
                            >
                              {np ? "🟢 योग्यता नचाहिने (Without Qualification — सामान्य कार्य)" : "🟢 Without Qualification (Normal Works)"}
                            </Button>
                            <Button
                              type="button"
                              variant={bidForm.experienceRequired ? "default" : "outline"}
                              size="sm"
                              onClick={() => setBidForm((p) => ({ ...p, experienceRequired: true }))}
                              className={cn("flex-1 px-3 text-sm font-medium", bidForm.experienceRequired && "bg-emerald-500 hover:bg-emerald-400 text-slate-950 border-emerald-400 shadow-sm", !bidForm.experienceRequired && "bg-slate-900 text-slate-200 border border-slate-700 hover:bg-slate-800 hover:text-white")}
                            >
                              {np ? "🟡 योग्यता चाहिने (With Qualification — विशेष/जटिल कार्य)" : "🟡 With Qualification (Complex Works)"}
                            </Button>
                          </div>
                        </div>
                      )}
            
                      {/* Selected tier info */}
          {(isTierA || isTierB || isTierC) && (
            <p className={cn("text-xs leading-relaxed rounded-lg px-3 py-2", isTierA && "bg-sky-950/60 border-sky-500/40 text-sky-200", isTierB && "bg-sky-950/60 border-sky-500/40 text-sky-200", isTierC && "bg-sky-950/60 border-sky-500/40 text-sky-200")}>
              {isTierA && (np ? "Tier A — Sealed Quotation (NRs. २० लाखसम्म): बोलपत्र म्याद ४५ दिन, धरौटी म्याद ७५ दिन (४५+३०)।" : "Tier A — Sealed Quotation (up to NRs. 2M): Bid Validity 45 days, Bid Security 75 days (45+30).")}
              {isTierB && (np ? "Tier B — NCB 1S1E (NRs. २ करोडसम्म, एउटै खाम): बोलपत्र म्याद ९० दिन, धरौटी म्याद १२० दिन (९०+३०)।" : "Tier B — NCB 1S1E (up to NRs. 20M, Single Envelope): Bid Validity 90 days, Bid Security 120 days (90+30).")}
              {isTierC && (np ? "Tier C — NCB 1S2E (NRs. २ करोडभन्दा माथि, दुई खाम): छुट्टै Letter of Technical Bid (दररेट नखुलाउने) र Letter of Price Bid। बोलपत्र म्याद ९० दिन, धरौटी म्याद १२० दिन (९०+३०)।" : "Tier C — NCB 1S2E (above NRs. 20M, Two Envelope): separate Letter of Technical Bid (no price disclosed) and Letter of Price Bid. Bid Validity 90 days, Bid Security 120 days (90+30).")}
            </p>
          )}
        </CardContent>
      </Card>

      {/* ── e-GP Tender Setup ────────────────────────────────────── */}
      <Card className="rounded-2xl border-slate-700 bg-[#1e293b] text-slate-100 shadow-sm">
        <CardHeader className="pb-4">
          <CardTitle className="flex items-center gap-2 text-lg"><Building className="w-5 h-5 text-emerald-400" /> {np ? "e-GP ठेक्का सेटअप" : "e-GP Tender Setup"}</CardTitle>
          <CardDescription className="text-base text-slate-300">{np ? "यी विकल्पहरूले e-GP जाँच सूची (ITB 21.1 / 23.1) मा अनिवार्य कागजातहरू आफैं खुला/बन्द गर्छन्।" : "These toggles auto-activate conditional-mandatory documents in the e-GP Submission Checklist (ITB 21.1 / 23.1)."}</CardDescription>
        </CardHeader>
        <CardContent className="space-y-5 p-6 pt-0">
          <div className="grid grid-cols-1 md:grid-cols-3 gap-5">
            <div className="space-y-1.5">
              <Label className="text-sm font-semibold text-slate-200">{np ? "भाग लिने तरिका" : "Bidding Mode"}</Label>
              <div className="flex bg-slate-900 rounded-xl border border-slate-700 overflow-hidden">
                <Button type="button" variant={egp.biddingMode === "single" ? "default" : "outline"} size="sm" onClick={() => setEgp((p) => ({ ...p, biddingMode: "single" }))} className={cn("flex-1 px-3 text-sm font-medium", egp.biddingMode === "single" && "bg-emerald-500 hover:bg-emerald-400 text-slate-950 border-emerald-400 shadow-sm", !egp.biddingMode === "single" && "bg-slate-900 text-slate-200 border border-slate-700 hover:bg-slate-800 hover:text-white")}>{np ? "एक्लै फर्म" : "Single Entity"}</Button>
                <Button type="button" variant={egp.biddingMode === "jv" ? "default" : "outline"} size="sm" onClick={() => setEgp((p) => ({ ...p, biddingMode: "jv" }))} className={cn("flex-1 px-3 text-sm font-medium", egp.biddingMode === "jv" && "bg-emerald-500 hover:bg-emerald-400 text-slate-950 border-emerald-400 shadow-sm", !egp.biddingMode === "jv" && "bg-slate-900 text-slate-200 border border-slate-700 hover:bg-slate-800 hover:text-white")}>{np ? "JV (बढीमा ३ पार्टनर)" : "Joint Venture (JV — Up to 3 Partners)"}</Button>
              </div>
              <HelperText np={isJV ? "JV मोड: JV सम्झौता अनिवार्य हुन्छ + Note (b) पार्टनर अनुसारको जाँच खुल्छ।" : "एक्लै फर्म: JV सम्झौता लागू हुँदैन।"} en={isJV ? "JV mode: JV Agreement becomes Mandatory + Note (b) partner-wise verification rows activate." : "Single Entity: JV Agreement is N/A."} />
            </div>
            <div className="space-y-1.5">
              <Label className="text-sm font-semibold text-slate-200">{np ? "बोलपत्रदाताको प्रकार" : "Bidder Type"}</Label>
              <div className="flex bg-slate-900 rounded-xl border border-slate-700 overflow-hidden">
                <Button type="button" variant={egp.domesticBidder ? "default" : "outline"} size="sm" onClick={() => setEgp((p) => ({ ...p, domesticBidder: true }))} className={cn("flex-1 px-3 text-sm font-medium", egp.domesticBidder && "bg-emerald-500 hover:bg-emerald-400 text-slate-950 border-emerald-400 shadow-sm", !egp.domesticBidder && "bg-slate-900 text-slate-200 border border-slate-700 hover:bg-slate-800 hover:text-white")}>{np ? "स्वदेशी फर्म" : "Domestic Bidder"}</Button>
                <Button type="button" variant={!egp.domesticBidder ? "default" : "outline"} size="sm" onClick={() => setEgp((p) => ({ ...p, domesticBidder: false }))} className={cn("flex-1 px-3 text-sm font-medium", !egp.domesticBidder && "bg-emerald-500 hover:bg-emerald-400 text-slate-950 border-emerald-400 shadow-sm", egp.domesticBidder && "bg-slate-900 text-slate-200 border border-slate-700 hover:bg-slate-800 hover:text-white")}>{np ? "विदेशी फर्म" : "Foreign Bidder"}</Button>
              </div>
              <HelperText np="VAT/PAN र कर चुक्ता स्वदेशी फर्मका लागि मात्र अनिवार्य हो।" en="VAT/PAN & Tax Clearance are Mandatory for domestic bidders only." />
            </div>
            <div className="space-y-1.5">
              <Label className="text-sm font-semibold text-slate-200">{np ? "मूल्य समायोजन (BDS ITB 14.6 / 15.4)" : "Price Adjustment (BDS ITB 14.6 / 15.4)"}</Label>
              <div className="flex bg-slate-900 rounded-xl border border-slate-700 overflow-hidden">
                <Button type="button" variant={!egp.priceAdjustmentApplicable ? "default" : "outline"} size="sm" onClick={() => setEgp((p) => ({ ...p, priceAdjustmentApplicable: false }))} className={cn("flex-1 px-3 text-sm font-medium", !egp.priceAdjustmentApplicable && "bg-emerald-500 hover:bg-emerald-400 text-slate-950 border-emerald-400 shadow-sm", egp.priceAdjustmentApplicable && "bg-slate-900 text-slate-200 border border-slate-700 hover:bg-slate-800 hover:text-white")}>{np ? "लागू हुँदैन" : "Not Applicable"}</Button>
                <Button type="button" variant={egp.priceAdjustmentApplicable ? "default" : "outline"} size="sm" onClick={() => setEgp((p) => ({ ...p, priceAdjustmentApplicable: true }))} className={cn("flex-1 px-3 text-sm font-medium", egp.priceAdjustmentApplicable && "bg-emerald-500 hover:bg-emerald-400 text-slate-950 border-emerald-400 shadow-sm", !egp.priceAdjustmentApplicable && "bg-slate-900 text-slate-200 border border-slate-700 hover:bg-slate-800 hover:text-white")}>{np ? "लागू हुन्छ — अनिवार्य" : "Applicable — Mandatory"}</Button>
              </div>
              <HelperText np="खुला गरेपछि मूल्य समायोजन तालिका Price Bid मा अनिवार्य हुन्छ।" en="When enabled, the Price Adjustment Table becomes Conditional Mandatory in the Price Bid." />
            </div>
          </div>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
            {selectField(
              np ? "व्यवसाय दर्ता इजाजतपत्र — नवीकरण आर्थिक वर्ष" : "Business Registration Licence — Renewal FY",
              egp.businessLicenseRenewalFY, (v) => setEgp((p) => ({ ...p, businessLicenseRenewalFY: v })),
              [{ value: "2080/81", label: "2080/81" }, { value: "2081/82", label: "2081/82" }, { value: "2082/83", label: "2082/83" }, { value: "2083/84", label: "2083/84" }],
              np ? "हालको आर्थिक वर्ष छान्नुहोस्" : "Select current fiscal year"
            )}
            {selectField(
              np ? "कर चुक्ता प्रमाणपत्र — आर्थिक वर्ष" : "Tax Clearance Certificate — Fiscal Year",
              egp.taxClearanceFY, (v) => setEgp((p) => ({ ...p, taxClearanceFY: v })),
              [{ value: "2080/81", label: "2080/81" }, { value: "2081/82", label: "2081/82" }, { value: "2082/83", label: "2082/83" }, { value: "2083/84", label: "2083/84" }],
              np ? "कर चुक्ताको आर्थिक वर्ष" : "Tax clearance fiscal year"
            )}
          </div>
        </CardContent>
      </Card>

      {/* ── Signature, Stamp, Logo & Letterpad ─────────────────────────── */}
      <Card className="rounded-2xl border-slate-700 bg-[#1e293b] text-slate-100 shadow-sm">
        <CardHeader className="pb-4">
          <CardTitle className="flex items-center gap-2 text-lg"><Signature className="w-5 h-5 text-emerald-400" /> {np ? "हस्ताक्षर, छाप, लोगो र रेडिमेड लेटरप्याड" : "Signature, Stamp, Logo & Ready-Made Letterpad"}</CardTitle>
          <CardDescription className="text-base text-slate-300">{np ? "सही, कम्पनी छाप, लोगो र पूर्ण-पृष्ठ रेडिमेड A4 लेटरप्याड अपलोड गर्नुहोस्। सेतो पृष्ठभूमि (सही/छाप/लोगोको लागि) आफैं हट्छ। contractor-docs भल्टमा सुरक्षित सेभ हुन्छ।" : "Upload transparent PNG signature, company stamp, logo, and full-page Ready-Made A4 Letterpad. White paper background (for sig/stamp/logo) is auto-removed. Saved securely in contractor-docs vault."}</CardDescription>
        </CardHeader>
        <CardContent className="space-y-6 p-6 pt-0">
          <div className="grid grid-cols-1 lg:grid-cols-4 gap-6">
            {/* Logo */}
                        <div className="space-y-4">
                          <div className="flex items-center justify-between">
                            <Label className="text-sm font-semibold text-slate-200">{np ? "कम्पनी लोगो (Logo)" : "Company Logo"}</Label>
                            {contractor.logoDoc && <Button variant="outline" size="sm" onClick={() => setC({ logoDoc: null })} className="text-xs"><Trash2 className="w-3 h-3 mr-1" /> {np ? "हटाउनुहोस्" : "Clear"}</Button>}
                          </div>
                          <div className="border border-slate-700 rounded-xl p-4 relative group">
                            {logoPreviewUrl ? (
                              <div className="relative">
                                <img src={logoPreviewUrl} alt="Logo" className="max-w-full max-h-32 object-contain rounded border border-slate-700/50" />
                                <button type="button" onClick={() => setC({ logoDoc: null })} className="absolute top-1 right-1 bg-red-950/400/90 text-white rounded-full p-1 hover:bg-red-600 transition" aria-label={np ? "लोगो हटाउनुहोस्" : "Remove logo"}><span className="text-xs px-1">✕</span></button>
                              </div>
                            ) : (
                              <div className="flex flex-col items-center justify-center h-32 bg-slate-900/60 rounded border border-dashed border-slate-600">
                                <ImageIcon className="w-8 h-8 text-slate-400 mb-2" />
                                <p className="text-xs text-slate-400">{np ? "लोगो अपलोड भएको छैन" : "No logo uploaded"}</p>
                                <label className="cursor-pointer flex items-center gap-2 px-4 py-2 bg-emerald-500 text-slate-950 font-bold rounded hover:bg-emerald-400 transition text-sm font-medium mt-2 border-emerald-400 shadow-sm">
                                  <Upload className="w-3 h-3" /> {np ? "लोगो छान्नुहोस्" : "Choose Logo"}
                                  <Input className="bg-slate-900 border-slate-700 text-slate-100 placeholder:text-slate-500" type="file" accept="image/*" hidden onChange={onLogoUpload} disabled={uploadingLogo} />
                                </label>
                                {uploadingLogo && <p className="text-xs text-indigo-600 mt-2 flex items-center gap-1"><Loader2 className="w-3 h-3 animate-spin" /> {np ? "तयार हुँदैछ…" : "Processing…"}</p>}
                              </div>
                            )}
                          </div>
                          <HelperText np="कम्पनीको आधिकारिक लोगो अपलोड गर्नुहोस् — सेतो पृष्ठभूमि आफैं हटिनेछ। PNG पारदर्शी पृष्ठभूमिसँग उत्तम हुन्छ।" en="Upload company official logo — white background is auto-removed. Transparent PNG works best." />
                        </div>

            {/* Signature */}
                        <div className="space-y-4">
                          <div className="flex items-center justify-between">
                            <Label className="text-sm font-semibold text-slate-200">{np ? "अधिकृत हस्ताक्षर (Signature)" : "Authorized Signature"}</Label>
                            {contractor.signatureDoc && <Button variant="outline" size="sm" onClick={() => setC({ signatureDoc: null })} className="text-xs"><Trash2 className="w-3 h-3 mr-1" /> {np ? "हटाउनुहोस्" : "Clear"}</Button>}
                          </div>
                          <div className="border border-slate-700 rounded-xl p-4 relative group">
                            {sigPreviewUrl ? (
                              <div className="relative">
                                <img src={sigPreviewUrl} alt="Signature" className="max-w-full max-h-32 object-contain rounded border border-slate-700/50" />
                                <button type="button" onClick={() => setC({ signatureDoc: null })} className="absolute top-1 right-1 bg-red-950/400/90 text-white rounded-full p-1 hover:bg-red-600 transition" aria-label={np ? "सही हटाउनुहोस्" : "Remove signature"}><span className="text-xs px-1">✕</span></button>
                              </div>
                            ) : (
                              <div className="flex flex-col items-center justify-center h-32 bg-slate-900/60 rounded border border-dashed border-slate-600">
                                <ImageIcon className="w-8 h-8 text-slate-400 mb-2" />
                                <p className="text-xs text-slate-400">{np ? "सही अपलोड भएको छैन" : "No signature uploaded"}</p>
                                <label className="cursor-pointer flex items-center gap-2 px-4 py-2 bg-emerald-500 text-slate-950 font-bold rounded hover:bg-emerald-400 transition text-sm font-medium mt-2 border-emerald-400 shadow-sm">
                                  <ImageIcon className="w-3 h-3" /> {np ? "तस्बिर छान्नुहोस्" : "Choose Image"}
                                  <Input className="bg-slate-900 border-slate-700 text-slate-100 placeholder:text-slate-500" type="file" accept="image/*" hidden onChange={onSignatureUpload} disabled={uploadingSig} />
                                </label>
                                {uploadingSig && <p className="text-xs text-indigo-600 mt-2 flex items-center gap-1"><Loader2 className="w-3 h-3 animate-spin" /> {np ? "तयार हुँदैछ…" : "Processing…"}</p>}
                              </div>
                            )}
                          </div>
                          <HelperText np="सफेद कागजमा सही गरी फोटो खिच्नुहोस् वा स्क्यान गर्नुहोस् — सेतो पृष्ठभूमि आफैं हटिनेछ। PNG पारदर्शी पृष्ठभूमिसँग उत्तम हुन्छ।" en="Sign on white paper, photo or scan — white background is auto-removed. Transparent PNG works best." />
                        </div>

            {/* Stamp */}
                        <div className="space-y-4">
                          <div className="flex items-center justify-between">
                            <Label className="text-sm font-semibold text-slate-200">{np ? "कम्पनीको छाप (Stamp)" : "Company Stamp"}</Label>
                            {contractor.stampDoc && <Button variant="outline" size="sm" onClick={() => setC({ stampDoc: null })} className="text-xs"><Trash2 className="w-3 h-3 mr-1" /> {np ? "हटाउनुहोस्" : "Clear"}</Button>}
                          </div>
                          <div className="border border-slate-700 rounded-xl p-4 relative group">
                            {stampPreviewUrl ? (
                              <div className="relative">
                                <img src={stampPreviewUrl} alt="Stamp" className="max-w-full max-h-32 object-contain rounded border border-slate-700/50" />
                                <button type="button" onClick={() => setC({ stampDoc: null })} className="absolute top-1 right-1 bg-red-950/400/90 text-white rounded-full p-1 hover:bg-red-600 transition" aria-label={np ? "छाप हटाउनुहोस्" : "Remove stamp"}><span className="text-xs px-1">✕</span></button>
                              </div>
                            ) : (
                              <div className="flex flex-col items-center justify-center h-32 bg-slate-900/60 rounded border border-dashed border-slate-600">
                                <Stamp className="w-8 h-8 text-slate-400 mb-2" />
                                <p className="text-xs text-slate-400">{np ? "छाप अपलोड भएको छैन" : "No stamp uploaded"}</p>
                                <label className="cursor-pointer flex items-center gap-2 px-4 py-2 bg-emerald-500 text-slate-950 font-bold rounded hover:bg-emerald-400 transition text-sm font-medium mt-2 border-emerald-400 shadow-sm">
                                  <ImageIcon className="w-3 h-3" /> {np ? "तस्बिर छान्नुहोस्" : "Choose Image"}
                                  <Input className="bg-slate-900 border-slate-700 text-slate-100 placeholder:text-slate-500" type="file" accept="image/*" hidden onChange={onStampUpload} disabled={uploadingStamp} />
                                </label>
                                {uploadingStamp && <p className="text-xs text-indigo-600 mt-2 flex items-center gap-1"><Loader2 className="w-3 h-3 animate-spin" /> {np ? "तयार हुँदैछ…" : "Processing…"}</p>}
                              </div>
                            )}
                          </div>
                          <HelperText np="कम्पनीको आधिकारिक छापको तस्बिर अपलोड गर्नुहोस् — सेतो पृष्ठभूमि आफैं हटिनेछ।" en="Upload company official stamp image — white background is auto-removed." />
                        </div>

            {/* Ready-Made A4 Letterpad */}
                        <div className="space-y-4">
                          <div className="flex items-center justify-between">
                            <Label className="text-sm font-semibold text-slate-200">{np ? "रेडिमेड A4 लेटरप्याड (Ready-Made A4 Letterpad — PNG/JPG)" : "Ready-Made A4 Letterpad (PNG/JPG)"}</Label>
                            {contractor.letterpadDoc && <Button variant="outline" size="sm" onClick={() => setC({ letterpadDoc: null })} className="text-xs"><Trash2 className="w-3 h-3 mr-1" /> {np ? "हटाउनुहोस्" : "Clear"}</Button>}
                          </div>
                          <div className="border border-slate-700 rounded-xl p-4 relative group">
                            {letterpadPreviewUrl ? (
                              <div className="relative">
                                <img src={letterpadPreviewUrl} alt="Letterpad" className="max-w-full max-h-48 object-contain rounded border border-slate-700/50" />
                                <button type="button" onClick={() => setC({ letterpadDoc: null })} className="absolute top-1 right-1 bg-red-950/400/90 text-white rounded-full p-1 hover:bg-red-600 transition" aria-label={np ? "लेटरप्याड हटाउनुहोस्" : "Remove letterpad"}><span className="text-xs px-1">✕</span></button>
                              </div>
                            ) : (
                              <div className="flex flex-col items-center justify-center h-48 bg-slate-900/60 rounded border border-dashed border-slate-600">
                                <ImageIcon className="w-8 h-8 text-slate-400 mb-2" />
                                <p className="text-xs text-slate-400">{np ? "लेटरप्याड अपलोड भएको छैन" : "No letterpad uploaded"}</p>
                                <label className="cursor-pointer flex items-center gap-2 px-4 py-2 bg-emerald-500 text-slate-950 font-bold rounded hover:bg-emerald-400 transition text-sm font-medium mt-2 border-emerald-400 shadow-sm">
                                  <Upload className="w-3 h-3" /> {np ? "लेटरप्याड छान्नुहोस् (PNG/JPG/WEBP ≤ 5MB)" : "Choose Letterpad (PNG/JPG/WEBP ≤ 5MB)"}
                                  <Input className="bg-slate-900 border-slate-700 text-slate-100 placeholder:text-slate-500" type="file" accept="image/png,image/jpeg,image/webp" hidden onChange={onLetterpadUpload} disabled={uploadingLetterpad} />
                                </label>
                                {uploadingLetterpad && <p className="text-xs text-indigo-600 mt-2 flex items-center gap-1"><Loader2 className="w-3 h-3 animate-spin" /> {np ? "तयार हुँदैछ…" : "Processing…"}</p>}
                              </div>
                            )}
                          </div>
                          <HelperText np="पूर्ण-पृष्ठ A4 लेटरप्याड डिजाइन अपलोड गर्नुहोस् — यसलाई प्रिन्ट/PDF मा कम्पनी विवरणबाट जनरेट भएको लेटरहेडको सट्टामा प्रयोग हुन्छ। PNG/JPG/WEBP, अधिकतम ५ MB।" en="Upload full-page A4 letterpad design — used instead of auto-generated letterhead in print/PDF. PNG/JPG/WEBP, max 5 MB." />
                        </div>
          </div>
        </CardContent>
      </Card>

      {/* ── Advanced Letterhead Settings (Collapsible) ───────────── */}
      <Card className="rounded-2xl border-slate-700 bg-[#1e293b] text-slate-100 shadow-sm">
        <CardHeader className="pb-2">
          <div className="flex items-center justify-between">
            <CardTitle className="flex items-center gap-2 text-lg"><Building className="w-5 h-5 text-emerald-400" /> {np ? "उन्नत लेटरहेड सेटिङ्गहरू" : "Advanced Letterhead Settings"}</CardTitle>
            <Button
              type="button"
              variant="ghost"
              size="sm"
              onClick={() => setShowAdvancedLetterhead(!showAdvancedLetterhead)}
              className="flex items-center gap-1.5 text-sm font-medium text-slate-300 hover:text-slate-100"
            >
              {showAdvancedLetterhead ? <ChevronUp className="h-4 w-4" /> : <ChevronDown className="h-4 w-4" />}
              <span>{showAdvancedLetterhead ? (np ? "छिपाउनुहोस्" : "Hide") : (np ? "देखाउनुहोस्" : "Show")}</span>
            </Button>
          </div>
        </CardHeader>
        {showAdvancedLetterhead && (
          <CardContent className="space-y-4 p-6 pt-0">
            <HelperText np="यसमा भरेका कुराहरू लेटरहेडमा स्वतः जनरेट भएको ठाउँमा देखिन्छ। खाली राख्नुभएकोमा कम्पनी विवरणबाट आफैं जनरेट हुन्छ।" en="Content entered here appears in the letterhead where auto-generated. If left blank, it's generated from company details." />
            <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
              {field(
                np ? "लेटरहेड हेडर (वैकल्पिक)" : "Letterhead Header (optional override)",
                contractor.letterheadHeader || "", (v) => setC({ letterheadHeader: v }), np ? "खाली राख्नुहोस् — आफैं जनरेट हुन्छ" : "Leave blank to auto-generate",
                "text",
                np ? "लेटरहेडको माथिको भागमा देखिने कस्टम टेक्स्ट" : "Custom text shown at top of letterhead"
              )}
              {field(
                np ? "लेटरहेड फुटर (वैकल्पिक)" : "Letterhead Footer (optional override)",
                contractor.letterheadFooter || "", (v) => setC({ letterheadFooter: v }), np ? "खाली राख्नुहोस् — आफैं जनरेट हुन्छ" : "Leave blank to auto-generate",
                "text",
                np ? "लेटरहेडको तलको भागमा देखिने कस्टम टेक्स्ट" : "Custom text shown at bottom of letterhead"
              )}
            </div>
          </CardContent>
        )}
      </Card>
    </div>
  );
}
