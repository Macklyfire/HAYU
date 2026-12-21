import { scopedKey } from "./browserStorage";
import { useEffect, useMemo, useRef, useState } from "react";
import {
  Copy, FileText, Printer, RefreshCw, Stamp,
} from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Textarea } from "@/components/ui/textarea";
import { cn } from "@/lib/utils";
import type { ContractorData } from "./state";
import {
  APPLICATION_TEMPLATES, SALUTATIONS, amountWordsFor, buildApplicationPrintHtml,
  getTemplate, todayBs, type AppTemplateId, type SalutationId, type Vars,
} from "./nepaliApplications";
import { useUiLang } from "./i18n";
import { resolveDocUrl } from "./docStore";

export interface NepaliApplicationsTabProps {
  contractor: ContractorData;
  storageScope: string;
  /** True when the subscription is expired/suspended (print locked). */
  isLocked: boolean;
  /** Opens the renewal modal when print is locked. */
  onLockedPrint: () => void;
}

const LS_KEY = "thekka-pro-nepali-applications-v1";

interface PersistedState {
  templateId: AppTemplateId;
  salutation: SalutationId;
  officeName: string;
  officeAddress: string;
  fiscalYear: string;
  dateBs: string;
  letterheadOn: boolean;
  showSignStamp: boolean;
  fields: Vars;
}

function loadPersisted(storageScope: string): Partial<PersistedState> {
  try {
    const raw = localStorage.getItem(scopedKey(storageScope, LS_KEY));
    if (!raw) return {};
    return JSON.parse(raw) as Partial<PersistedState>;
  } catch {
    return {};
  }
}

function defaultFieldsFor(id: AppTemplateId): Vars {
  const out: Vars = {};
  getTemplate(id).fields.forEach((f) => {
    out[f.key] = f.defaultValue || "";
  });
  return out;
}

export function NepaliApplicationsTab({ contractor, storageScope, isLocked, onLockedPrint }: NepaliApplicationsTabProps) {
  const lang = useUiLang();
  const np = lang === "np";

  const [persisted] = useState<Partial<PersistedState>>(() => loadPersisted(storageScope));
  const [templateId, setTemplateId] = useState<AppTemplateId>(persisted.templateId || "agreement");
  const [salutation, setSalutation] = useState<SalutationId>(persisted.salutation || "chief");
  const [officeName, setOfficeName] = useState(persisted.officeName ?? contractor.employerName ?? "");
  const [officeAddress, setOfficeAddress] = useState(persisted.officeAddress ?? "");
  const [fiscalYear, setFiscalYear] = useState(persisted.fiscalYear ?? "");
  const [dateBs, setDateBs] = useState(persisted.dateBs ?? todayBs());
  const [letterheadOn, setLetterheadOn] = useState<boolean>(persisted.letterheadOn ?? true);
  const [showSignStamp, setShowSignStamp] = useState<boolean>(persisted.showSignStamp ?? true);
  const [fields, setFields] = useState<Vars>(() => ({
    ...defaultFieldsFor(persisted.templateId || "agreement"),
    ...(persisted.fields || {}),
  }));
  const [bodyText, setBodyText] = useState("");
  const [bodyDirty, setBodyDirty] = useState(false);
  const [copied, setCopied] = useState(false);
  const copyTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const [sigPreviewUrl, setSigPreviewUrl] = useState<string | null>(null);
  const [stampPreviewUrl, setStampPreviewUrl] = useState<string | null>(null);

  // Resolve VaultDoc URLs for display/print
  useEffect(() => {
    let cancelled = false;
    (async () => {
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
    })();
    return () => { cancelled = true; };
  }, [contractor.signatureDoc, contractor.stampDoc]);

  const template = getTemplate(templateId);
  const salutationLabel = SALUTATIONS.find((s) => s.id === salutation)?.label || SALUTATIONS[0].label;

  const vars: Vars = useMemo(() => {
    const v: Vars = {
      ...fields,
      employerName: officeName,
      officeAddress,
      projectName: contractor.projectName,
      contractId: contractor.contractId,
      fiscalYear,
      firmNameNp: contractor.firmNameNp,
      firmNameEn: contractor.firmNameEn,
      firmAddress: contractor.address,
      panVatNo: contractor.panVatNo,
      proprietorName: contractor.proprietorName,
      proprietorDesignation: contractor.proprietorDesignation,
    };
    template.fields.forEach((f) => {
      if (f.amount) v[`${f.key}Words`] = amountWordsFor(fields, f.key);
    });
    return v;
  }, [fields, template, officeName, officeAddress, fiscalYear, contractor]);

  const generatedBody = useMemo(() => template.body(vars), [template, vars]);
  const subject = useMemo(() => template.subject(vars), [template, vars]);

  // Regenerate the editable body whenever the template or any variable
  // changes — unless the contractor has hand-edited the preview text.
  useEffect(() => {
    if (!bodyDirty) setBodyText(generatedBody);
  }, [generatedBody, bodyDirty]);

  // Persist the generator state (template, salutation, fields, toggles).
  useEffect(() => {
    try {
      const state: PersistedState = {
        templateId, salutation, officeName, officeAddress, fiscalYear, dateBs,
        letterheadOn, showSignStamp, fields,
      };
      localStorage.setItem(scopedKey(storageScope, LS_KEY), JSON.stringify(state));
    } catch { /* quota */ }
  }, [templateId, salutation, officeName, officeAddress, fiscalYear, dateBs, letterheadOn, showSignStamp, fields]);

  const selectTemplate = (id: AppTemplateId) => {
    setTemplateId(id);
    setFields((prev) => ({ ...defaultFieldsFor(id), ...prev }));
    setBodyDirty(false);
  };

  const setField = (key: string, value: string) => {
    setFields((prev) => ({ ...prev, [key]: value }));
  };

  const reseedFromTender = () => {
    setOfficeName(contractor.employerName || "");
    setBodyDirty(false);
    toast.success(np ? "सक्रिय ठेक्काबाट विवरण पुनः भरियो।" : "Details re-filled from the active tender.");
  };

  const regenerate = () => {
    setBodyDirty(false);
    setBodyText(generatedBody);
    toast.success(np ? "निवेदनको मुख्य भाग पुनः बनाइयो।" : "Application body regenerated.");
  };

  const handleCopy = async () => {
    const text = [
      `${salutationLabel},`,
      officeName.trim(),
      officeAddress.trim(),
      `मिति: ${dateBs.trim()}`,
      "",
      `विषय:- ${subject}`,
      "",
      "निवेदक:",
      contractor.proprietorName.trim(),
      contractor.proprietorDesignation.trim(),
      (contractor.firmNameNp || contractor.firmNameEn).trim(),
    ].filter((line, i, arr) => line !== "" || (i > 0 && arr[i - 1] !== "")).join("\n");
    try {
      await navigator.clipboard.writeText(text);
      setCopied(true);
      if (copyTimerRef.current) clearTimeout(copyTimerRef.current);
      copyTimerRef.current = setTimeout(() => setCopied(false), 2000);
      toast.success(np ? "निवेदनको पाठ प्रतिलिपि भयो।" : "Application text copied.");
    } catch {
      toast.error(np ? "प्रतिलिपि गर्न असफल भयो।" : "Copy failed.");
    }
  };

  const handlePrint = () => {
    if (isLocked) {
      onLockedPrint();
      return;
    }
    const html = buildApplicationPrintHtml({
      letterheadOn,
      firmNp: contractor.firmNameNp,
      firmEn: contractor.firmNameEn,
      address: contractor.address,
      phone: contractor.phone,
      email: contractor.email,
      panVat: contractor.panVatNo,
      regNo: contractor.registrationNo,
      dateBs,
      salutation: salutationLabel,
      officeName,
      officeAddress,
      subject,
      body: bodyText,
      proprietor: contractor.proprietorName,
      designation: contractor.proprietorDesignation,
      signatureDataUrl: sigPreviewUrl,
      stampDataUrl: stampPreviewUrl,
      showSignStamp,
    });
    const win = window.open("", "_blank", "width=900,height=1100");
    if (!win) {
      toast.error(np ? "पप-अप ब्लक भयो — ब्राउजर सेटिङमा पप-अप अनुमति दिनुहोस्।" : "Popup blocked — allow popups for this site, then try again.");
      return;
    }
    win.document.open();
    win.document.write(html);
    win.document.close();
    win.focus();
    setTimeout(() => {
      try { win.print(); } catch { /* user can print manually */ }
    }, 450);
  };

  const segBtn = (active: boolean) => cn(
    "flex-1 rounded-xl border px-3 py-2 text-xs font-bold transition-colors",
    active ? "bg-[#0B1F3A] text-white border-[#0B1F3A]" : "bg-white text-slate-600 border-slate-200 hover:border-slate-400",
  );

  const firmDisplay = contractor.firmNameNp || contractor.firmNameEn || "—";
  const previewParagraphs = bodyText.split(/\n{2,}/).map((p) => p.trim()).filter(Boolean);

  return (
    <div className="space-y-5">
      {/* ── Header ─────────────────────────────────────────────────── */}
      <Card className="rounded-2xl border-slate-700 bg-[#1e293b] text-slate-100 shadow-sm">
        <CardHeader className="pb-3">
          <CardTitle className="flex items-center gap-2 text-base text-slate-100">
            <FileText className="h-5 w-5 text-sky-400" />
            {np ? "नेपाली निवेदन जेनेरेटर" : "Nepali Application Generator"}
          </CardTitle>
          <CardDescription>
            {np
              ? "सम्झौता, रनिङ/फाइनल बिल, पेस्की, धरौटी/रिटेन्सन फुकुवा, म्याद थप र कार्यसम्पन्न प्रमाणपत्र — १२ वटा आधिकारिक नेपाली निवेदनहरू सक्रिय ठेक्का र फर्म प्रोफाइलबाट आफैं भरिन्छन्। मुख्य भाग छाप्नुअघि सिधै सम्पादन गर्न सकिन्छ।"
              : "12 official Nepali contractor applications — agreement, running/final bill, mobilization advance, bid bond/retention release, time extension, work completion and experience certificate — auto-filled from the active tender and your firm profile. Edit the body directly before printing."}
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          {/* Auto-fill summary */}
          <div className="rounded-xl border border-slate-700 bg-slate-900/60 px-4 py-3">
            <p className="text-[11px] font-bold uppercase tracking-wide text-sky-400">
              {np ? "स्वतः भरिएको विवरण (सक्रिय ठेक्का + contractor_profiles)" : "Auto-filled (active tender + contractor_profiles)"}
            </p>
            <div className="mt-2 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-x-4 gap-y-1 text-[12px] text-slate-200">
              <p><span className="font-bold text-slate-400">{np ? "कार्यालय:" : "Office:"}</span> {officeName.trim() || "—"}</p>
              <p><span className="font-bold text-slate-400">{np ? "प्रोजेक्ट:" : "Project:"}</span> {contractor.projectName.trim() || "—"}</p>
              <p><span className="font-bold text-slate-400">{np ? "ठेक्का नं.:" : "Contract ID:"}</span> {contractor.contractId.trim() || "—"}</p>
              <p><span className="font-bold text-slate-400">{np ? "फर्म:" : "Firm:"}</span> {firmDisplay}</p>
              <p><span className="font-bold text-slate-400">PAN/VAT:</span> {contractor.panVatNo.trim() || "—"}</p>
              <p><span className="font-bold text-slate-400">{np ? "सही गर्ने व्यक्ति:" : "Signatory:"}</span> {contractor.proprietorName.trim() || "—"}</p>
            </div>
            <div className="mt-3 flex flex-wrap items-center gap-2">
              <Button type="button" variant="outline" size="sm" onClick={reseedFromTender} className="rounded-full text-[11px] font-bold">
                <RefreshCw className="h-3.5 w-3.5 mr-1.5" />
                {np ? "सक्रिय ठेक्काबाट पुनः भर्नुहोस्" : "Re-fill from active tender"}
              </Button>
              <span className="text-[11px] font-medium text-slate-400">
                {np
                  ? "फर्मको नाम, ठेगाना, PAN/VAT, सही र छाप Tender & Letterhead / Vault बाट आउँछ।"
                  : "Firm name, address, PAN/VAT, signature and stamp come from Tender & Letterhead / Vault."}
              </span>
            </div>
          </div>

          {/* Salutation + office + date */}
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4">
            <div className="space-y-1">
              <Label>{np ? "सम्बोधन (Salutation)" : "Salutation"}</Label>
              <Select value={salutation} onValueChange={(v) => setSalutation(v as SalutationId)}>
                <SelectTrigger data-testid="nepali-salutation-select" className="w-full bg-slate-900 border-slate-700 text-slate-100">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {SALUTATIONS.map((s) => (
                    <SelectItem key={s.id} value={s.id}>
                      {s.label}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
              <p className="text-[11px] font-medium text-slate-400">
                {SALUTATIONS.find((s) => s.id === salutation)?.hintNp}
              </p>
            </div>
            <div className="space-y-1">
              <Label>{np ? "कार्यालयको नाम (Employer)" : "Office Name (Employer)"}</Label>
              <Input className="bg-slate-900 border-slate-700 text-slate-100 placeholder:text-slate-500" value={officeName} onChange={(e) => setOfficeName(e.target.value)} placeholder={np ? "जस्तै गोलन्जोर गाउँपालिका" : "e.g. Golanjor Rural Municipality"} />
            </div>
            <div className="space-y-1">
              <Label>{np ? "कार्यालयको ठेगाना" : "Office Address"}</Label>
              <Input className="bg-slate-900 border-slate-700 text-slate-100 placeholder:text-slate-500" value={officeAddress} onChange={(e) => setOfficeAddress(e.target.value)} placeholder={np ? "जस्तै वडा नं. ३, सिन्धुली" : "e.g. Ward No. 3, Sindhuli"} />
            </div>
            <div className="space-y-1">
              <Label>{np ? "आर्थिक वर्ष (आ.व.)" : "Fiscal Year (आ.व.)"}</Label>
              <Input className="bg-slate-900 border-slate-700 text-slate-100 placeholder:text-slate-500" value={fiscalYear} onChange={(e) => setFiscalYear(e.target.value)} placeholder="२०८२/८३" />
            </div>
            <div className="space-y-1">
              <Label>{np ? "मिति (नेपाली मिति)" : "Date (BS)"}</Label>
              <Input className="bg-slate-900 border-slate-700 text-slate-100 placeholder:text-slate-500" value={dateBs} onChange={(e) => setDateBs(e.target.value)} placeholder="२०८२/०९/१५" />
              <p className="text-[11px] font-medium text-slate-400">
                {np ? "पूर्वनिर्धारित: आजको नेपाली मिति" : "Default: today's Nepali (BS) date"}
              </p>
            </div>
          </div>

          {/* Template selector */}
          <div className="space-y-2">
            <Label>{np ? "निवेदनको प्रकार छान्नुहोस् (१२ वटा)" : "Select Application Type (12 templates)"}</Label>
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2">
              {APPLICATION_TEMPLATES.map((t, i) => {
                const active = t.id === templateId;
                return (
                  <button
                    key={t.id}
                    type="button"
                    data-testid={`nepali-template-${t.id}`}
                    aria-pressed={active}
                    onClick={() => selectTemplate(t.id)}
                    className={cn(
                      "text-left rounded-xl border-2 px-3 py-2.5 transition bg-slate-900/70",
                      active ? "border-emerald-500 ring-2 ring-emerald-500/30 bg-slate-900" : "border-slate-700 hover:border-slate-500",
                    )}
                  >
                    <span className="flex items-center gap-2">
                      <span className={cn(
                        "flex h-5 w-5 shrink-0 items-center justify-center rounded-md text-[10px] font-extrabold",
                        active ? "bg-indigo-600 text-white" : "bg-slate-800 text-slate-300",
                      )}>
                        {i + 1}
                      </span>
                      <span className="text-[12.5px] font-bold leading-snug text-slate-100">{t.titleNp}</span>
                    </span>
                    <span className="block text-[11px] font-medium text-slate-400 mt-1 pl-7">{t.titleEn}</span>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Review table - 12 applications */}
          <div className="rounded-xl border border-slate-700 bg-slate-900/60 p-4 my-4">
            <p className="text-[11px] font-bold uppercase tracking-wide text-sky-400">
              {np ? "१२ वटा निवेदनको समीक्षा" : "Review of 12 Applications"}
            </p>
            <p className="text-[10px] font-medium text-slate-500 mb-3">
              {np
                ? "सभी १२ निवेदनहरूको समीक्षा status निर्धारित गर्दा PASS, REVIEW REQUIRED, वा NOT VERIFIED उपयोग गर्नुहोस्।"
                : "When reviewing all 12 applications, use PASS, REVIEW REQUIRED, or NOT VERIFIED statuses."}
            </p>
            <div className="space-y-2">
              {APPLICATION_TEMPLATES.map((t, i) => {
                const statusKey = `reviewStatus-${t.id}`;
                const status = fields[statusKey] as "pass" | "review-required" | "not-verified" | undefined;
                return (
                  <div key={t.id} className="flex items-center gap-3 p-3 rounded border border-slate-200">
                    <span className="flex-shrink-0">
                      <span className={cn(
                        "h-3.5 w-3.5 rounded bg-indigo-100 text-sky-400 flex items-center justify-center text-[9px] font-bold",
                        status === "pass" ? "bg-green-100 text-green-600" : status === "review-required" ? "bg-amber-100 text-amber-600" : "bg-gray-100 text-slate-500",
                      )}>
                        {i + 1}
                      </span>
                    </span>
                    <div className="flex-1 min-w-0">
                      <div className="font-medium text-slate-200">{t.titleNp}</div>
                      <div className="text-[10px] text-slate-500">{t.titleEn}</div>
                    </div>
                    <Select value={status || "not-verified"} onValueChange={(v) => setField(statusKey, v as any)}>
                      <SelectTrigger className="w-[155px] shrink-0 bg-slate-900 border-slate-700 text-slate-100 text-[11px]">
                        <SelectValue />
                      </SelectTrigger>
                      <SelectContent>
                        <SelectItem value="pass">{np ? "PASS" : "Pass"}</SelectItem>
                        <SelectItem value="review-required">{np ? "रीवीयु आवश्यक" : "Review Required"}</SelectItem>
                        <SelectItem value="not-verified">{np ? "नहीं सत्यापित" : "Not Verified"}</SelectItem>
                      </SelectContent>
                    </Select>
                  </div>
                );
              })}
            </div>
          </div>

          {/* Review guidance - 12 applications */}
          <div className="rounded-xl border border-slate-700 bg-slate-900/60 p-4 my-4 space-y-3">
            <p className="text-[11px] font-bold uppercase tracking-wide text-slate-500">
              {np ? "समीक्षा मार्गदर्शन" : "Review Guidance"}
            </p>
            {APPLICATION_TEMPLATES.map((t, i) => {
              const title = t.titleNp;
              const guidance = np ? {
                "सम्झौता सम्बन्धमा": "Check agreement request, Letter of Acceptance reference, contract identification and applicable required documents.",
                "रनिङ बिल भुक्तानी": "Check running bill number, completed work and relevant payment-period information.",
                "फाइनल बिल भुक्तानी": "Check completed work details, final measurement and applicable final payment requirements.",
                "पेस्की रकम": "Check applicable contract provisions, advance payment conditions and required guarantee documentation. Do not claim insurance or guarantees exist unless supported by project data.",
                "दररेट पेस": "Check references to requested rates, variation items and relevant documents.",
                "धरौटी (Bid Bond) फुकुवा": "Check bid security particulars, bank details and applicable release conditions.",
                "रिटेन्सन फुकुवा": "Check applicable DLP completion and outstanding defect obligations. Do not automatically approve release.",
                "रिटेन्सन ग्यारेन्टी": "Check guarantee purpose, issuing bank, validity and relevant retention payment conditions. Clearly distinguish guarantee issuance from actual retention payment.",
                "रिटेन्सन रकम भुक्तानी": "Check payment eligibility, applicable guarantee conditions, amount and relevant dates.",
                "निर्माण कार्यको म्याद थप": "Check: Original completion date, Requested extension duration, Reasons for delay, Supporting evidence, Applicable contract provisions.",
                "निर्माण कार्य सम्पन्न": "Distinguish: Work completion, Completion Certificate, Taking-Over Certificate, Defects Liability Period expiry, Final acceptance, where applicable. Do not assume these are identical events.",
                "अनुभव प्रमाणपत्र माग निवेदन": "Verify: Project identity, Contract number, Employer details, Agreement date, Actual completed work, Relevant completion information, Experience Certificate request wording. The review guidance must not be presented as a legally conclusive determination. Use the applicable verified contract, procurement document and user records.",
              }[t.titleNp] : {
                "Contract Agreement Request": "Check agreement request, Letter of Acceptance reference, contract identification and applicable required documents.",
                "Running Bill Payment": "Check running bill number, completed work and relevant payment-period information.",
                "Final Bill Payment": "Check completed work details, final measurement and applicable final payment requirements.",
                "Mobilization Advance": "Check applicable contract provisions, advance payment conditions and required guarantee documentation. Do not claim insurance or guarantees exist unless supported by project data.",
                "Rate Submission for New/Variation Work": "Check references to requested rates, variation items and relevant documents.",
                "Bid Bond Release": "Check bid security particulars, bank details and applicable release conditions.",
                "Retention Release": "Check applicable DLP completion and outstanding defect obligations. Do not automatically approve release.",
                "Retention Guarantee": "Check guarantee purpose, issuing bank, validity and relevant retention payment conditions. Clearly distinguish guarantee issuance from actual retention payment.",
                "Retention Amount Payment": "Check payment eligibility, applicable guarantee conditions, amount and relevant dates.",
                "Time Extension Request": "Check: Original completion date, Requested extension duration, Reasons for delay, Supporting evidence, Applicable contract provisions.",
                "Work Completion / Experience Certificate": "Distinguish: Work completion, Completion Certificate, Taking-Over Certificate, Defects Liability Period expiry, Final acceptance, where applicable. Do not assume these are identical events.",
                "Work Experience Certificate Request": "Verify: Project identity, Contract number, Employer details, Agreement date, Actual completed work, Relevant completion information, Experience Certificate request wording. The review guidance must not be presented as a legally conclusive determination. Use the applicable verified contract, procurement document and user records.",
              }[t.titleNp];
              const statusKey = `reviewStatus-${t.id}`;
              const status = fields[statusKey] as "pass" | "review-required" | "not-verified" | undefined;
              return (
                <div key={t.id} className="border-b border-slate-100 pb-3 last:pb-0">
                  <div className="flex justify-between items-start mb-1">
                    <div className="font-medium text-slate-200">{title}</div>
                    <Select value={status || "not-verified"} onValueChange={(v) => setField(statusKey, v as any)}>
                      <SelectTrigger className="w-[155px] shrink-0 bg-slate-900 border-slate-700 text-slate-100 text-[11px]">
                        <SelectValue />
                      </SelectTrigger>
                      <SelectContent>
                        <SelectItem value="pass">{np ? "PASS" : "Pass"}</SelectItem>
                        <SelectItem value="review-required">{np ? "रीवीयु आवश्यक" : "Review Required"}</SelectItem>
                        <SelectItem value="not-verified">{np ? "नहीं सत्यापित" : "Not Verified"}</SelectItem>
                      </SelectContent>
                    </Select>
                  </div>
                  <p className="text-[10px] text-slate-500">{guidance}</p>
                </div>
              );
            })}
          </div>

          {/* Template-specific fields */}
          {template.fields.length > 0 && (
            <div className="rounded-xl border border-slate-700 bg-slate-900/60 p-4 space-y-3">
              <p className="text-[11px] font-bold uppercase tracking-wide text-slate-500">
                {np ? "यस निवेदनका लागि विवरण" : "Details for this application"} — {template.titleNp}
              </p>
              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
                {template.fields.map((f) => (
                  <div key={f.key} className={cn("space-y-1", f.kind === "textarea" && "md:col-span-2 lg:col-span-3")}>
                    <Label>{f.labelNp} <span className="font-medium text-slate-400">({f.labelEn})</span></Label>
                    {f.kind === "select" ? (
                      <Select value={fields[f.key] || f.defaultValue || ""} onValueChange={(v) => setField(f.key, v)}>
                        <SelectTrigger className="w-full">
                          <SelectValue />
                        </SelectTrigger>
                        <SelectContent>
                          {(f.options || []).map((o) => (
                            <SelectItem key={o} value={o}>
                              {o}
                            </SelectItem>
                          ))}
                        </SelectContent>
                      </Select>
                    ) : f.kind === "textarea" ? (
                      <Textarea
                        value={fields[f.key] || ""}
                        onChange={(e) => setField(f.key, e.target.value)}
                        placeholder={f.placeholder}
                        rows={3}
                      />
                    ) : (
                      <Input
                        data-testid={`nepali-field-${f.key}`}
                        value={fields[f.key] || ""}
                        onChange={(e) => setField(f.key, e.target.value)}
                        placeholder={f.placeholder}
                      />
                    )}
                    {f.amount && (
                      <p data-testid={`nepali-amount-words-${f.key}`} className="text-[11px] font-medium text-sky-400">
                        {np ? "शब्दमा:" : "In words:"} {amountWordsFor(fields, f.key)}
                      </p>
                    )}
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* Print options */}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div className="space-y-2">
              <p className="text-[11px] font-bold uppercase tracking-wide text-slate-400">
                {np ? "फर्म लेटरहेड" : "Firm Letterhead"}
              </p>
              <div className="flex gap-2">
                <button type="button" onClick={() => setLetterheadOn(true)} className={segBtn(letterheadOn)}>
                  {np ? "लेटरहेडसहित" : "With Letterhead"}
                </button>
                <button type="button" onClick={() => setLetterheadOn(false)} className={segBtn(!letterheadOn)}>
                  {np ? "सादा कागज" : "Plain Paper"}
                </button>
              </div>
            </div>
            <div className="space-y-2">
              <p className="text-[11px] font-bold uppercase tracking-wide text-slate-400 flex items-center gap-1.5">
                <Stamp className="h-3.5 w-3.5 text-sky-400" />
                {np ? "सही र छाप" : "Signature & Stamp"}
              </p>
              <div className="flex gap-2">
                <button type="button" onClick={() => setShowSignStamp(true)} className={segBtn(showSignStamp)}>
                  {np ? "सही/छापसहित" : "With Sign & Stamp"}
                </button>
                <button type="button" onClick={() => setShowSignStamp(false)} className={segBtn(!showSignStamp)}>
                  {np ? "सादा (हातले सही)" : "Plain (Sign by Hand)"}
                </button>
              </div>
            </div>
          </div>

          {/* Live editable preview */}
          <Card className="rounded-2xl border-slate-700 bg-[#1e293b] text-slate-100 shadow-sm">
            <CardHeader className="pb-3">
              <div className="flex flex-wrap items-center gap-2">
                <CardTitle className="flex items-center gap-2 text-base text-slate-100">
                  <FileText className="h-5 w-5 text-sky-400" />
                  {np ? "लाइभ पूर्वावलोकन — A4 आधिकारिक ढाँचा" : "Live Preview — Official A4 Layout"}
                </CardTitle>
                {bodyDirty && (
                  <span className="rounded-full bg-amber-100 border border-amber-200 px-2 py-0.5 text-[10px] font-extrabold text-amber-800">
                    {np ? "सम्पादन गरिएको" : "EDITED"}
                  </span>
                )}
              </div>
              <CardDescription>
                {np
                  ? "मुख्य भाग सिधै सम्पादन गर्न सकिन्छ। विवरण परिवर्तन गर्दा पाठ आफैं अपडेट हुन्छ — हातले सम्पादन गरेपछि पुनः बनाउन तलको बटन थिच्नुहोस्।"
                  : "Edit the body text directly. Changing any field regenerates the text automatically — after a manual edit, use the button below to regenerate."}
              </CardDescription>
            </CardHeader>
            <CardContent className="space-y-4">
              {/* A4 sheet preview */}
              <div className="rounded-2xl border border-slate-700 bg-slate-950/70 p-3 sm:p-5 overflow-x-auto">
                <div
                  className="mx-auto w-full max-w-[794px] bg-white shadow-md px-6 py-8 sm:px-10 sm:py-10 text-black"
                  style={{ fontFamily: "'Noto Sans Devanagari', 'Inter', sans-serif" }}
                >
                  {letterheadOn ? (
                    <div className="text-center border-b-2 border-black pb-3 mb-5">
                      {contractor.firmNameNp.trim() && (
                        <div className="text-[20px] font-extrabold leading-snug">{contractor.firmNameNp}</div>
                      )}
                      {contractor.firmNameEn.trim() && (
                        <div className="text-[14px] font-bold text-slate-800 leading-snug">{contractor.firmNameEn}</div>
                      )}
                      {contractor.address.trim() && (
                        <div className="text-[12px] text-slate-200">{contractor.address}</div>
                      )}
                      {(contractor.phone.trim() || contractor.email.trim() || contractor.panVatNo.trim() || contractor.registrationNo.trim()) && (
                        <div className="text-[11px] text-slate-600 mt-1">
                          {[
                            contractor.phone.trim(),
                            contractor.email.trim(),
                            contractor.panVatNo.trim() ? `PAN/VAT: ${contractor.panVatNo.trim()}` : "",
                            contractor.registrationNo.trim() ? `Reg: ${contractor.registrationNo.trim()}` : "",
                          ].filter(Boolean).join(" | ")}
                        </div>
                      )}
                    </div>
                  ) : (
                    <div className="mb-5">&nbsp;</div>
                  )}

                  <div className="flex items-start justify-between gap-6 mb-5">
                    <div className="font-semibold leading-relaxed">
                      <div data-testid="nepali-preview-salutation">{salutationLabel},</div>
                      <div className="font-bold">{officeName.trim() || "________________"}</div>
                      {officeAddress.trim() && <div>{officeAddress.trim()}</div>}
                    </div>
                    <div className="text-right font-semibold whitespace-nowrap">
                      {np ? "मिति:" : "Date:"} {dateBs.trim() || "________________"}
                    </div>
                  </div>

                  <h3 className="text-center font-extrabold text-[15px] leading-relaxed mb-5">
                    {`विषय:- ${subject}`}
                  </h3>

                  <div className="text-justify leading-[1.9] text-[14px]">
                    {previewParagraphs.map((p, i) => (
                      <p key={i} className="mb-3 whitespace-pre-line">{p}</p>
                    ))}
                  </div>

                  {showSignStamp && (
                    <div className="mt-8 flex justify-end items-end gap-4" style={{ pageBreakInside: "avoid" }}>
                      {stampPreviewUrl && (
                        <img src={stampPreviewUrl} alt="Company stamp" className="h-16 max-w-[130px] object-contain" />
                      )}
                      <div className="w-[240px]">
                        <div className="font-bold mb-1">{np ? "निवेदक:" : "Applicant:"}</div>
                        {sigPreviewUrl ? (
                          <img src={sigPreviewUrl} alt="Signature" className="h-12 max-w-[200px] object-contain block" />
                        ) : (
                          <div className="h-12" />
                        )}
                        <div className="border-b border-black mt-1" />
                        <div className="font-bold mt-1.5 leading-snug">{contractor.proprietorName.trim() || "Authorized Signatory"}</div>
                        {contractor.proprietorDesignation.trim() && (
                          <div className="leading-snug">{contractor.proprietorDesignation}</div>
                        )}
                        {(contractor.firmNameNp.trim() || contractor.firmNameEn.trim()) && (
                          <div className="leading-snug">{contractor.firmNameNp.trim() || contractor.firmNameEn}</div>
                        )}
                      </div>
                    </div>
                  )}
                </div>
              </div>

              {/* Editable body */}
              <div className="space-y-1">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <Label htmlFor="nepali-application-body">{np ? "निवेदनको मुख्य भाग (सम्पादन गर्न मिल्ने)" : "Application Body (editable)"}</Label>
                  <Button type="button" variant="outline" size="sm" onClick={regenerate} className="rounded-full text-[11px] font-bold">
                    <RefreshCw className="h-3.5 w-3.5 mr-1.5" />
                    {np ? "पुनः बनाउनुहोस्" : "Regenerate"}
                  </Button>
                </div>
                <Textarea
                  id="nepali-application-body"
                  data-testid="nepali-application-body"
                  value={bodyText}
                  onChange={(e) => {
                    setBodyText(e.target.value);
                    setBodyDirty(true);
                  }}
                  rows={12}
                  className="text-[13px] leading-relaxed bg-slate-900 border-slate-700 text-slate-100"
                  style={{ fontFamily: "'Noto Sans Devanagari', 'Inter', sans-serif" }}
                />
                <p className="text-[11px] font-medium text-slate-400">
                  {np
                    ? "खाली ठाउँहरू (________________) छाप्नुअघि भर्नुहोस् वा हटाउनुहोस्।"
                    : "Fill in or remove the blank lines (________________) before printing."}
                </p>
              </div>

              {/* Actions */}
              <div className="flex flex-col sm:flex-row gap-2.5 pt-1">
                <Button
                  type="button"
                  onClick={handlePrint}
                  className={cn(
                    "flex-1 rounded-full h-11 font-bold text-sm",
                    isLocked ? "bg-red-600 text-white hover:bg-red-700" : "bg-[#0B1F3A] text-white hover:bg-[#12305c]",
                  )}
                >
                  <Printer className="h-4 w-4 mr-2" />
                                    {isLocked
                                      ? (np ? "छाप्न बन्द छ — नवीकरण गर्नुहोस्" : "Print Locked — Renew")
                                      : (np ? "A4 छाप्नुहोस् / PDF सेभ गर्नुहोस्" : "Print A4 / Save PDF")
                                    }
                                  </Button>
                                  <Button
                                    type="button"
                                    variant="outline"
                                    onClick={handleCopy}
                                    className="flex-1 rounded-full h-11 font-bold text-sm border-slate-300"
                                  >
                                    <Copy className="h-4 w-4 mr-2" />
                                    {copied
                                      ? (np ? "प्रतिलिपि भयो ✓" : "Copied ✓")
                                      : (np ? "पाठ प्रतिलिपि गर्नुहोस्" : "Copy Text")
                                    }
                                  </Button>
                                </div>
                              </CardContent>
                            </Card>
                          </CardContent>
      </Card>

      {/* ── Live editable preview ──────────────────────────────────── */}
      <Card className="rounded-2xl border-slate-700 bg-[#1e293b] text-slate-100 shadow-sm">
        <CardHeader className="pb-3">
          <div className="flex flex-wrap items-center gap-2">
            <CardTitle className="flex items-center gap-2 text-base text-slate-100">
              <FileText className="h-5 w-5 text-sky-400" />
              {np ? "लाइभ पूर्वावलोकन — A4 आधिकारिक ढाँचा" : "Live Preview — Official A4 Layout"}
            </CardTitle>
            {bodyDirty && (
              <span className="rounded-full bg-amber-100 border border-amber-200 px-2 py-0.5 text-[10px] font-extrabold text-amber-800">
                {np ? "सम्पादन गरिएको" : "EDITED"}
              </span>
            )}
          </div>
          <CardDescription>
            {np
              ? "मुख्य भाग सिधै सम्पादन गर्न सकिन्छ। विवरण परिवर्तन गर्दा पाठ आफैं अपडेट हुन्छ — हातले सम्पादन गरेपछि पुनः बनाउन तलको बटन थिच्नुहोस्।"
              : "Edit the body text directly. Changing any field regenerates the text automatically — after a manual edit, use the button below to regenerate."}
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          {/* A4 sheet preview */}
          <div className="rounded-2xl border border-slate-700 bg-slate-950/70 p-3 sm:p-5 overflow-x-auto">
            <div
              className="mx-auto w-full max-w-[794px] bg-white shadow-md px-6 py-8 sm:px-10 sm:py-10 text-black"
              style={{ fontFamily: "'Noto Sans Devanagari', 'Inter', sans-serif" }}
            >
              {letterheadOn ? (
                <div className="text-center border-b-2 border-black pb-3 mb-5">
                  {contractor.firmNameNp.trim() && (
                    <div className="text-[20px] font-extrabold leading-snug">{contractor.firmNameNp}</div>
                  )}
                  {contractor.firmNameEn.trim() && (
                    <div className="text-[14px] font-bold text-slate-800 leading-snug">{contractor.firmNameEn}</div>
                  )}
                  {contractor.address.trim() && (
                    <div className="text-[12px] text-slate-200">{contractor.address}</div>
                  )}
                  {(contractor.phone.trim() || contractor.email.trim() || contractor.panVatNo.trim() || contractor.registrationNo.trim()) && (
                    <div className="text-[11px] text-slate-600 mt-1">
                      {[
                        contractor.phone.trim(),
                        contractor.email.trim(),
                        contractor.panVatNo.trim() ? `PAN/VAT: ${contractor.panVatNo.trim()}` : "",
                        contractor.registrationNo.trim() ? `Reg: ${contractor.registrationNo.trim()}` : "",
                      ].filter(Boolean).join(" | ")}
                    </div>
                  )}
                </div>
              ) : (
                <div className="mb-5">&nbsp;</div>
              )}

              <div className="flex items-start justify-between gap-6 mb-5">
                <div className="font-semibold leading-relaxed">
                  <div data-testid="nepali-preview-salutation">{salutationLabel},</div>
                  <div className="font-bold">{officeName.trim() || "________________"}</div>
                  {officeAddress.trim() && <div>{officeAddress.trim()}</div>}
                </div>
                <div className="text-right font-semibold whitespace-nowrap">
                  {np ? "मिति:" : "Date:"} {dateBs.trim() || "________________"}
                </div>
              </div>

              <h3 className="text-center font-extrabold text-[15px] leading-relaxed mb-5">
                {`विषय:- ${subject}`}
              </h3>

              <div className="text-justify leading-[1.9] text-[14px]">
                {previewParagraphs.map((p, i) => (
                  <p key={i} className="mb-3 whitespace-pre-line">{p}</p>
                ))}
              </div>

              {showSignStamp && (
                <div className="mt-8 flex justify-end items-end gap-4" style={{ pageBreakInside: "avoid" }}>
                  {stampPreviewUrl && (
                    <img src={stampPreviewUrl} alt="Company stamp" className="h-16 max-w-[130px] object-contain" />
                  )}
                  <div className="w-[240px]">
                    <div className="font-bold mb-1">{np ? "निवेदक:" : "Applicant:"}</div>
                    {sigPreviewUrl ? (
                      <img src={sigPreviewUrl} alt="Signature" className="h-12 max-w-[200px] object-contain block" />
                    ) : (
                      <div className="h-12" />
                    )}
                    <div className="border-b border-black mt-1" />
                    <div className="font-bold mt-1.5 leading-snug">{contractor.proprietorName.trim() || "Authorized Signatory"}</div>
                    {contractor.proprietorDesignation.trim() && (
                      <div className="leading-snug">{contractor.proprietorDesignation}</div>
                    )}
                    {(contractor.firmNameNp.trim() || contractor.firmNameEn.trim()) && (
                      <div className="leading-snug">{contractor.firmNameNp.trim() || contractor.firmNameEn}</div>
                    )}
                  </div>
                </div>
              )}
            </div>
          </div>

          {/* Editable body */}
          <div className="space-y-1">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <Label htmlFor="nepali-application-body">{np ? "निवेदनको मुख्य भाग (सम्पादन गर्न मिल्ने)" : "Application Body (editable)"}</Label>
              <Button type="button" variant="outline" size="sm" onClick={regenerate} className="rounded-full text-[11px] font-bold">
                <RefreshCw className="h-3.5 w-3.5 mr-1.5" />
                {np ? "पुनः बनाउनुहोस्" : "Regenerate"}
              </Button>
            </div>
            <Textarea
              id="nepali-application-body"
              data-testid="nepali-application-body"
              value={bodyText}
              onChange={(e) => {
                setBodyText(e.target.value);
                setBodyDirty(true);
              }}
              rows={12}
              className="text-[13px] leading-relaxed bg-slate-900 border-slate-700 text-slate-100"
              style={{ fontFamily: "'Noto Sans Devanagari', 'Inter', sans-serif" }}
            />
            <p className="text-[11px] font-medium text-slate-400">
              {np
                ? "खाली ठाउँहरू (________________) छाप्नुअघि भर्नुहोस् वा हटाउनुहोस्।"
                : "Fill in or remove the blank lines (________________) before printing."}
            </p>
          </div>

          {/* Actions */}
                    <div className="flex flex-col sm:flex-row gap-2.5 pt-1">
                      <Button
                        type="button"
                        onClick={handlePrint}
                        className={cn(
                          "flex-1 rounded-full h-11 font-bold text-sm",
                          isLocked ? "bg-red-600 text-white hover:bg-red-700" : "bg-[#0B1F3A] text-white hover:bg-[#12305c]",
                        )}
                      >
                        <Printer className="h-4 w-4 mr-2" />
                        {isLocked
                          ? (np ? "छाप्न बन्द छ — नवीकरण गर्नुहोस्" : "Print Locked — Renew")
                          : (np ? "A4 छाप्नुहोस् / PDF सेभ गर्नुहोस्" : "Print A4 / Save PDF")
                        }
                      </Button>
                      <Button
                        type="button"
                        variant="outline"
                        onClick={handleCopy}
                        className="flex-1 rounded-full h-11 font-bold text-sm border-slate-300"
                      >
                        <Copy className="h-4 w-4 mr-2" />
                        {copied
                          ? (np ? "प्रतिलिपि भयो ✓" : "Copied ✓")
                          : (np ? "पाठ प्रतिलिपि गर्नुहोस्" : "Copy Text")
                        }
                      </Button>
                    </div>
                  </CardContent>
                </Card>
              </div>
            );
}




