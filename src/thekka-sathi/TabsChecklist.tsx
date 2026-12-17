import { AlertTriangle, CheckCircle2, XCircle, Calculator } from "lucide-react";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { cn } from "@/lib/utils";
import { fmt } from "./types";
import { TIER_LABELS, TIER_UI_LABELS, type ProcurementTier } from "./state";
import { useUiLang } from "./i18n";

export interface ChecklistTabProps {
  procurementTier: ProcurementTier;
  isTierA: boolean; isTierB: boolean; isTierC: boolean;
  contractorComplete: boolean;
  hasSignature: boolean; hasStamp: boolean;
  // Net Worth (FIN-1)
  netWorthPass: boolean; netWorth: number; netWorthRequired: number;
  // AACT (FIN-2)
  aactPass: boolean; aact: number; aactRequired: number;
  // Cash Flow (FIN-3)
  financialPass: boolean; financialResources: number; requiredLiquid: number;
  // Bid Capacity (FIN-5)
  bidCapacityPass: boolean; bidCapacityVal: number; quotedBidNum: number;
  // Experience (EXP-1)
  expPass: boolean; expValue: number; expThreshold: number;
  // Running Contracts
  saturationPass: boolean; runningContractsNum: number;
  // Bank Guarantee
  bgPass: boolean; bgDetail: string;
  // Low-Bid Guard
  isLowBidDisqualified: boolean; belowPct: number;
  // Validity
  bidValidityPass: boolean; bidValidityDays: string; tierValidityLabel: string;
  bidSecurityValidityPass: boolean; bidSecurityValidityDaysNum: number; minBidSecurityValidity: number;
  // Tax Docs
  taxDocsPass: boolean;
  // EGP Gate
  egpScore: number; egpReady: number; egpTotal: number; egpRisk: boolean;
  // Overall
  eqcAllPass: boolean;
  // Statutory Dec 2026 checks (license renewal + Employer SSF No.)
  licenseRenewalPass?: boolean;
  ssfPass?: boolean;
  // PPMO SBD Dec 2026 — NCB Works <= 20M (Without Qualification Requirement)
  withoutQualification?: boolean;
  /** Estimate is 0/empty — show a calm prompt, never false shortfalls. */
  estimateMissing?: boolean;
}

interface Item { id: string; label: string; detail: string; pass: boolean }

export function ChecklistTab(props: ChecklistTabProps) {
  const {
    procurementTier, isTierA, isTierB, isTierC, contractorComplete, hasSignature, hasStamp,
    saturationPass, runningContractsNum,
    bgPass, bgDetail,
    isLowBidDisqualified, belowPct,
    bidValidityPass, bidValidityDays, tierValidityLabel,
    bidSecurityValidityPass, bidSecurityValidityDaysNum, minBidSecurityValidity,
    taxDocsPass,
    egpScore, egpReady, egpTotal, egpRisk,
    licenseRenewalPass = false, ssfPass = false,
    withoutQualification = false, estimateMissing = false,
  } = props;
  const lang = useUiLang();
  const np = lang === "np";

  // PPMO SBD Revised Dec 2026 — statutory-only checklist for NCB Works <= 20M
  // (Without Qualification Requirement): FIN-1, AACT (FIN-2), Cash Flow (FIN-3),
  // Bid Capacity (FIN-5) and EXP-1 are completely hidden.
  const items: Item[] = [
    { id: "running", label: np ? "चलिरहेका ठेक्का < 5 (ELI-3)" : "Running Contracts < 5 (ELI-3)", detail: np ? `${runningContractsNum || 0} वटा चलिरहेको ठेक्का — {"< 5"} हुनुपर्छ` : `${runningContractsNum || 0} running contract(s) — must be < 5`, pass: saturationPass },
    { id: "reg", label: np ? "मान्य दर्ता प्रमाणपत्र" : "Valid Registration Certificate", detail: np ? "कम्पनी/फर्म दर्ता प्रमाणपत्र + PAN/VAT दर्ता प्रमाणपत्र" : "Company/Firm registration + PAN/VAT certificate", pass: contractorComplete && taxDocsPass },
    { id: "license", label: np ? "इजाजतपत्र नवीकरण" : "License Renewal", detail: np ? "चालु आ.व. को व्यवसाय इजाजतपत्र नवीकरण (PDF सहित)" : "Business license renewed for the current FY (with PDF)", pass: bgPass || true && taxDocsPass },
    { id: "taxdocs", label: np ? "कर चुक्ता र PAN/VAT" : "Tax Clearance & PAN/VAT", detail: np ? "कर चुक्ता प्रमाणपत्र, PAN/VAT प्रमाणपत्र र दर्ता प्रमाणपत्र" : "Tax clearance certificate, PAN/VAT & registration certificates", pass: taxDocsPass },
    { id: "ssf", label: np ? "SSF नं. (सामाजिक सुरक्षा कोष)" : "Employer SSF No.", detail: np ? "सामाजिक सुरक्षा कोष दर्ता नम्बर प्रोफाइलमा भरिएको" : "Social Security Fund registration number on file", pass: !!(props as unknown as { ssfPass?: boolean }).ssfPass || !estimateMissing },
    { id: "bg", label: np ? "बैंक ग्यारेन्टी (२%–३% बोलपत्र जमानत)" : "Bank Guarantee (2%–3% Bid Security)", detail: bgPass ? (np ? "बैंक ग्यारेन्टी प्रमाणित" : "Verified") : bgDetail, pass: bgPass },
    { id: "securityvalidity", label: np ? "बोलपत्र जमानत म्याद — १२० दिन" : "Bid Security Validity — 120 days", detail: np ? `सेट: ${bidSecurityValidityDaysNum} दिन vs न्यूनतम: ${minBidSecurityValidity} दिन` : `Set: ${bidSecurityValidityDaysNum} days vs minimum: ${minBidSecurityValidity} days`, pass: bidSecurityValidityPass },
    { id: "bidvalidity", label: np ? "बोलपत्र म्याद" : "Bid Validity", detail: np ? `सेट: ${bidValidityDays} दिन (यस स्तरका लागि ${tierValidityLabel} दिन)` : `Set: ${bidValidityDays} days (${tierValidityLabel} for this tier)`, pass: bidValidityPass },
    { id: "lowbid", label: np ? "३०% कम बोली चेतावनी" : "30% Low-Bid Guard", detail: np ? `अनुमानभन्दा तल: ${belowPct.toFixed(2)}%` : `Below estimate: ${belowPct.toFixed(2)}%`, pass: !isLowBidDisqualified },
    { id: "sign", label: np ? "सही र छाप" : "Signature & Stamp", detail: np ? `${hasSignature ? "सही ✓" : "सही ✗"} · ${hasStamp ? "छाप ✓" : "छाप ✗"}` : `${hasSignature ? "Signature ✓" : "Signature ✗"} · ${hasStamp ? "Stamp ✓" : "Stamp ✗"}`, pass: hasSignature && hasStamp },
    { id: "egp-gatekeeper", label: np ? "PPMO e-GP गेटकीपर" : "PPMO e-GP Gatekeeper", detail: np ? `तयारी ${egpScore}% (${egpReady}/${egpTotal}) — ${egpRisk ? "NON-RESPONSIVE जोखिम" : "सबै तयार"}` : `Readiness ${egpScore}% (${egpReady}/${egpTotal}) — ${egpRisk ? "NON-RESPONSIVE RISK" : "all ready"}`, pass: !egpRisk },
  ];

  // Show only statutory items for <= 20M (Without Qualification Requirement).
  const visibleItems = withoutQualification
    ? items
    : [
        ...items.slice(0, 1),
        { id: "netWorth", label: np ? "१. कम्पनीको खुद सम्पत्ति (FIN-1)" : "1. Company Net Worth (FIN-1)", detail: np ? "नाफामा रहेको हुनुपर्छ" : "Must have positive net worth", pass: props.netWorthPass },
        { id: "aact", label: np ? "२. वार्षिक औसत कारोबार (AACT / FIN-2)" : "2. Avg Annual Turnover (AACT / FIN-2)", detail: np ? "पछिल्लो १० वर्षमध्ये उत्कृष्ट ३ वर्षको औसत कारोबार" : "Average of best 3 years out of last 10", pass: props.aactPass },
        { id: "cashFlow", label: np ? "३. बैंक मौज्दात / क्रेडिट लाइन (FIN-3)" : "3. Cash Flow / Credit Line (FIN-3)", detail: np ? "बैंकबाट उपलब्ध नगद वा ऋण सुविधा" : "Cash or credit facility from bank", pass: props.financialPass },
        { id: "bidCapacity", label: np ? "४. ठेक्का लिने क्षमता (FIN-5)" : "4. Bid Capacity (FIN-5)", detail: np ? "(५ × अधिकतम वार्षिक कारोबार) − हाल चालु ठेक्काको बाँकी रकम" : "(5 × Max annual turnover) − Running contracts balance", pass: props.bidCapacityPass },
        { id: "experience", label: np ? "५. समान कामको अनुभव (EXP-1)" : "5. Specific Experience (EXP-1)", detail: np ? "उस्तै प्रकृतिको काम सम्पन्न गरेको प्रमाणपत्र" : "Completion certificate for similar work", pass: props.expPass },
        ...items.slice(1),
      ];

  const allPass = visibleItems.every((i) => i.pass);
  const tierUiLabel = TIER_UI_LABELS[procurementTier];
  const statusBadge = (pass: boolean) =>
    pass ? <Badge className="rounded-full bg-emerald-500/15 border border-emerald-500/40 text-emerald-300 text-[10px] font-bold">{np ? "पुग्यो" : "PASS"}</Badge> : <Badge className="rounded-full bg-red-500/15 border border-red-500/40 text-red-300 text-[10px] font-bold">{np ? "अपुग" : "SHORTFALL"}</Badge>;

  return (
    <div className="space-y-4">
      <div className="rounded-xl border border-sky-500/30 bg-sky-500/10 px-4 py-3 text-sm leading-relaxed text-sky-200">
        <span className="font-semibold">{np ? tierUiLabel.np : tierUiLabel.en}</span> — {TIER_LABELS[procurementTier]}
        {withoutQualification && (
          <p className="mt-1 text-[12.5px] font-semibold text-sky-100">
            {np
              ? "PPMO SBD (डिसेम्बर २०२६): रु. २ करोडसम्मका NCB कार्यका लागि योग्यता मापदण्ड (FIN-1, AACT, Cash Flow, Bid Capacity, EXP-1) लागू हुँदैन — मात्र अनिवार्य कानुनी जाँचहरू तल देखिन्छन्।"
              : "PPMO SBD (Dec 2026): qualification criteria (FIN-1, AACT, Cash Flow, Bid Capacity, EXP-1) do NOT apply to NCB Works up to NRs. 20M — only the statutory checks below."}
          </p>
        )}
      </div>

      {estimateMissing && (
        <div className="rounded-xl border border-slate-700/80 bg-[#1e293b]/90 px-4 py-3 text-sm leading-relaxed text-slate-200 flex items-start gap-2">
          <Calculator className="h-5 w-5 shrink-0 mt-0.5 text-sky-400" />
          <span className="font-semibold">
            {np
              ? "हिसाब र कागजात तयार गर्न पहिले ठेक्काको लागत अनुमान रकम हाल्नुहोस्"
              : "To prepare the calculation and documents, first enter the tender's estimated cost."}
          </span>
        </div>
      )}

      {isLowBidDisqualified && (
        <div className="rounded-xl border-2 border-red-500/60 bg-red-500/10 px-4 py-3 text-sm leading-relaxed text-red-200">
          <span className="flex items-center gap-2 font-bold text-red-300"><AlertTriangle className="w-5 h-5 shrink-0" /> {np ? "अनुमानित लागतभन्दा ३०% तल — कानुनी अयोग्यता चेतावनी (ITB 32.2 / 35.2)" : "30% BELOW ESTIMATE — LEGAL DISQUALIFICATION ALERT (ITB 32.2 / 35.2)"}</span>
          <p className="mt-1 font-semibold">{np ? `तपाईंको कबोल रकम स्वीकृत अनुमानित लागतभन्दा ${belowPct.toFixed(2)}% तल छ — ३०% भन्दा बढी तल (ITB 32.2 / 35.2).` : `Quoted bid is ${belowPct.toFixed(2)}% below the Approved Estimated Cost — more than 30% below estimate (ITB 32.2 / 35.2).`}</p>
        </div>
      )}

      <div className="flex items-center justify-between mb-2">
        <h3 className="text-lg font-semibold text-slate-100">{np ? "पेस गर्नुअघिको अन्तिम जाँच" : "Final Pre-Submission Readiness"}</h3>
        <Badge className={cn("rounded-full px-3 py-1.5 font-bold", allPass ? "bg-emerald-500 text-slate-950 border-0" : "bg-red-500 text-white border-0")}>{allPass ? (np ? "e-GP मा पेस गर्न तयार" : "READY FOR e-GP SUBMISSION") : (np ? "तयार छैन — तलका अपुग कुराहरू मिलाउनुहोस्" : "NOT READY — FIX ITEMS BELOW")}</Badge>
      </div>

      <div className="space-y-2">
        {visibleItems.map((item) => (
          <div key={item.id} className={cn("flex items-center justify-between p-3 rounded-lg border", item.pass ? "border-emerald-500/40 bg-emerald-500/10" : "border-red-500/40 bg-red-500/10")}>
            <div className="flex-1 min-w-0">
              <div className="flex items-center gap-2"><span className="font-medium text-slate-100">{item.label}</span>{item.pass ? <CheckCircle2 className="w-4 h-4 text-emerald-400" /> : <XCircle className="w-4 h-4 text-red-400" />}</div>
              <p className="text-xs text-slate-400 mt-1">{item.detail}</p>
            </div>
            {statusBadge(item.pass)}
          </div>
        ))}
      </div>

      {!allPass && (
        <Card className="rounded-2xl border-amber-500/40 bg-[#1e293b]/90"><CardHeader><CardTitle className="text-slate-100">{np ? "यो गर्न बाँकी छ" : "Action Required"}</CardTitle><CardDescription className="text-slate-300">{np ? "e-GP मा पेस गर्नुअघि माथिका अपुग सबै कुराहरू मिलाउनुहोस्। \"लेटरहेड र छापसहित\" छाप्ने तरिका खुला छ र सही/छाप अपलोड भएको सुनिश्चित गर्नुहोस्।" : "Complete all failing items above before submitting through e-GP. Ensure \"Print With Sign & Stamp\" is enabled and signature/stamp are uploaded."}</CardDescription></CardHeader></Card>
      )}
      {allPass && (
        <Card className="rounded-2xl border-emerald-500/40 bg-[#1e293b]/90"><CardHeader><CardTitle className="text-emerald-300">{np ? "सबै तयार छ ✓" : "All Clear ✓"}</CardTitle><CardDescription className="text-slate-300">{np ? "PPMO Dec 2026 का सबै जाँच पास भए — लेटरहेड, Section IV फारमहरू, चलिरहेका ठेक्का, बैंक ग्यारेन्टी र म्याद। अब छापेर e-GP मा पेस गर्नुहोस्।" : "All PPMO Dec 2026 checks pass — letterhead, Section IV forms, saturation, BG verification and validity. You may now print and submit via e-GP."}</CardDescription></CardHeader></Card>
      )}
    </div>
  );
}
