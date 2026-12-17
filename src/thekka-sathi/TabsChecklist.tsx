import { AlertTriangle, CheckCircle2, XCircle } from "lucide-react";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { cn } from "@/lib/utils";
import { fmt, fmt0 } from "./types";
import { TIER_LABELS, type ProcurementTier } from "./state";
import { useUiLang } from "./i18n";

// PPMO Sep 2026: Nepali criterion labels with 1-line explanations
const criterionLabels = {
  netWorth: { title: "१. कम्पनीको खुद सम्पत्ति", desc: "नाफामा रहेको हुनुपर्छ", engTitle: "1. Company Net Worth", engDesc: "Must have positive net worth" },
  aact: { title: "२. वार्षिक औसत कारोबार", desc: "पछिल्लो १० वर्षमध्ये उत्कृष्ट ३ वर्षको औसत कारोबार", engTitle: "2. Avg Annual Turnover (AACT)", engDesc: "Average of best 3 years out of last 10" },
  cashFlow: { title: "३. बैंक मौज्दात / क्रेडिट लाइन", desc: "बैंकबाट उपलब्ध नगद वा ऋण सुविधा", engTitle: "3. Cash Flow / Credit Line", engDesc: "Cash or credit facility from bank" },
  bidCapacity: { title: "४. ठेक्का लिने क्षमता", desc: "(५ × अधिकतम वार्षिक कारोबार) − हाल चालु ठेक्काको बाँकी रकम", engTitle: "4. Bid Capacity", engDesc: "(5 × Max annual turnover) − Running contracts balance" },
  experience: { title: "५. समान कामको अनुभव", desc: "उस्तै प्रकृतिको काम सम्पन्न गरेको प्रमाणपत्र", engTitle: "5. Specific Experience", engDesc: "Completion certificate for similar work" },
  runningContracts: { title: "६. चालु ठेक्का संख्या", desc: "५ वटाभन्दा कम सरकारी ठेक्का चालु हुनुपर्छ", engTitle: "6. Running Contracts", engDesc: "Must have fewer than 5 active GoN contracts" },
};

const npLabels = {
  netWorth: "नाफामा रहेको हुनुपर्छ",
  aact: "पछिल्लो १० वर्षमध्ये उत्कृष्ट ३ वर्षको औसत कारोबार",
  cashFlow: "बैंकबाट उपलब्ध नगद वा ऋण सुविधा",
  bidCapacity: "(५ × अधिकतम वार्षिक कारोबार) − हाल चालु ठेक्काको बाँकी रकम",
  experience: "उस्तै प्रकृतिको काम सम्पन्न गरेको प्रमाणपत्र",
  runningContracts: "५ वटाभन्दा कम सरकारी ठेक्का चालु हुनुपर्छ",
};

// Format: Required | Yours | ✅ Pass or ❌ Fail with gap
function comparisonBox(np: boolean, required: number, yours: number): string {
  const requiredNm = required > 0 ? `रु. ${fmt0(required)}` : "—";
  const yoursNm = yours > 0 ? `रु. ${fmt0(yours)}` : "—";
  const pass = yours >= required;
  const npText = pass ? "✅ पुग्यो" : `❌ रु. ${fmt0(Math.abs(yours - required))} अपुग`;
  const enText = pass ? "✅ Pass" : `❌ Shortfall of NRs. ${fmt0(Math.abs(yours - required))}`;
  return np ? `${npText}` : `${enText}`;
}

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
}

// Build comparison items with 3-part boxes
function buildItem(criterion: keyof typeof criterionLabels, labelKey: string, detailKey: string, required: number, yours: number, pass: boolean) {
  const labelNP = npLabels[criterion] || criterionLabels[criterion].engTitle;
  const engLabel = criterionLabels[criterion].engTitle;
  const detail = comparisonBox(np, required, yours);
  return {
    id: criterion,
    label: np ? labelNP : engLabel,
    detail: detail,
    pass,
  };
}

export function ChecklistTab(props: ChecklistTabProps) {
  const {
    procurementTier, isTierA, isTierB, isTierC, contractorComplete, hasSignature, hasStamp,
    // Net Worth (FIN-1)
    netWorthPass, netWorth, netWorthRequired,
    // AACT (FIN-2)
    aactPass, aact, aactRequired,
    // Cash Flow (FIN-3)
    financialPass, financialResources, requiredLiquid,
    // Bid Capacity (FIN-5)
    bidCapacityPass, bidCapacityVal, quotedBidNum,
    // Experience (EXP-1)
    expPass, expValue, expThreshold,
    // Running Contracts
    saturationPass, runningContractsNum,
    // Bank Guarantee
    bgPass, bgDetail,
    // Low-Bid Guard
    isLowBidDisqualified, belowPct,
    // Validity
    bidValidityPass, bidValidityDays, tierValidityLabel,
    bidSecurityValidityPass, bidSecurityValidityDaysNum, minBidSecurityValidity,
    // Tax Docs
    taxDocsPass,
    // EGP Gate
    egpScore, egpReady, egpTotal, egpRisk,
    // Overall
    eqcAllPass,
  } = props;
  const lang = useUiLang();
  const np = lang === "np";
  // Build comparison items with 3-part boxes
  const items = [
    buildItem("netWorth", "netWorth", "netWorthRequired", netWorth || 0, netWorthRequired || 0, netWorthPass),
    buildItem("aact", "AACT", "aactRequired", aact || 0, aactRequired || 0, aactPass),
    buildItem("cashFlow", "Cash Flow", "requiredLiquid", financialResources || 0, requiredLiquid || 0, financialPass),
    buildItem("bidCapacity", "Bid Capacity", "quotedBidNum", bidCapacityVal || 0, quotedBidNum || 0, bidCapacityPass),
    buildItem("experience", "Experience", "expThreshold", expValue || 0, expThreshold || 0, expPass),
    // Required = 5 max, Yours = actual count
    buildItem("runningContracts", "Running Contracts", "runningContractsNum", runningContractsNum || 0, 5, saturationPass),
    // Bank Guarantee displayed separately as detail text, not in comparison box format
    { id: "bg", label: np ? "बैंक ग्यारेन्टी सत्यापन" : "Bank Guarantee Verification", detail: bgPass ? "Verified" : bgDetail, pass: bgPass },
    { id: "lowbid", label: np ? "३०% कम बोली चेतावनी" : "30% Low-Bid Guard", detail: `Below estimate: ${belowPct.toFixed(2)}%`, pass: !isLowBidDisqualified },
    { id: "bidvalidity", label: np ? "बोलपत्र म्याद" : "Bid Validity", detail: `Set: ${bidValidityDays} days`, pass: bidValidityPass },
    { id: "securityvalidity", label: np ? "बोलपत्र जमानत म्याद" : "Bid Security Validity", detail: `Set: ${bidSecurityValidityDaysNum} days vs Minimum: ${minBidSecurityValidity} days`, pass: bidSecurityValidityPass },
    { id: "taxdocs", label: np ? "कर वा पंजीकरण दस्तावेज" : "Tax & Registration Documents", detail: "PAN/VAT certificate, registration certificate, tax clearance", pass: taxDocsPass },
    { id: "egp-gatekeeper", label: np ? "PPMO e-GP गेटकीपर" : "PPMO e-GP Gatekeeper", detail: `Readiness ${egpScore}% (${egpReady}/${egpTotal}) — ${egpRisk ? "NON-RESPONSIVE RISK" : "all ready"}`, pass: !egpRisk },
  ];
  const allPass = items.every((i) => i.pass);
  const statusBadge = (pass: boolean) =>
    pass ? <Badge variant="success">{np ? "पुग्यो" : "PASS"}</Badge> : <Badge variant="destructive">{np ? "अपुग" : "SHORTFALL"}</Badge>;
  return (
    <div className="space-y-4">
      <div className={cn("rounded-xl border px-4 py-3 text-sm leading-relaxed", isTierA ? "border-emerald-200 bg-emerald-50 text-emerald-950" : isTierB ? "border-indigo-200 bg-indigo-50 text-indigo-950" : "border-violet-200 bg-violet-50 text-violet-950")}>
        <span className="font-semibold">{TIER_LABELS[procurementTier]}:</span> {np ? "PPMO Standard Bidding Documents (Revised September 2026) — धारा III EQC इन्जिन, धारा IV फारमहरू, बैंक ग्यारेन्टी जाँच र सूत्र-जोडिएको Excel Print र Export मा समावेश छन्।" : "PPMO Standard Bidding Documents (Revised September 2026) — Section III EQC engine, Section IV forms, Bank Guarantee verification and formula-linked Excel are included in Print and Export."}
      </div>
      {isLowBidDisqualified && (
        <div className="rounded-xl border-2 border-red-600 bg-red-50 px-4 py-3 text-sm leading-relaxed text-red-950">
          <span className="flex items-center gap-2 font-bold text-red-700"><AlertTriangle className="w-5 h-5 shrink-0" /> {np ? "अनुमानित लागतभन्दा ३०% तल — कानुनी अयोग्यता चेतावनी (ITB 32.2 / 35.2)" : "30% BELOW ESTIMATE — LEGAL DISQUALIFICATION ALERT (ITB 32.2 / 35.2)"}</span>
          <p className="mt-1 font-semibold">{np ? `तपाईंको कबोल रकम स्वीकृत अनुमानित लागतभन्दा ${belowPct.toFixed(2)}% तल छ — ३०% भन्दा बढी तल (ITB 32.2 / 35.2).` : `Quoted bid is ${belowPct.toFixed(2)}% below the Approved Estimated Cost — more than 30% below estimate (ITB 32.2 / 35.2).`}</p>
        </div>
      )}
      <div className="flex items-center justify-between mb-2">
        <h3 className="text-lg font-semibold">{np ? "पेस गर्नुअघिको अन्तिम जाँच" : "Final Pre-Submission Readiness"}</h3>
        <Badge variant={allPass ? "success" : "destructive"} className="px-3 py-1.5">{allPass ? (np ? "e-GP मा पेस गर्न तयार" : "READY FOR e-GP SUBMISSION") : (np ? "तयार छैन — तलका अपुग कुराहरू मिलाउनुहोस्" : "NOT READY — FIX ITEMS BELOW")}</Badge>
      </div>
      <div className="space-y-2">
        {items.map((item) => (
          <div key={item.id} className={cn("flex items-center justify-between p-3 rounded-lg border", item.pass ? "border-emerald-300 bg-emerald-50" : "border-red-300 bg-red-50")}>
            <div className="flex-1">
              <div className="flex items-center gap-2"><span className="font-medium">{item.label}</span>{item.pass ? <CheckCircle2 className="w-4 h-4 text-emerald-600" /> : <XCircle className="w-4 h-4 text-red-600" />}</div>
              <p className="text-xs text-muted-foreground mt-1">{item.detail}</p>
            </div>
            {statusBadge(item.pass)}
          </div>
        ))}
      </div>
      {!allPass && (
        <Card className="border-amber-300 bg-amber-50"><CardHeader><CardTitle>{np ? "यो गर्न बाँकी छ" : "Action Required"}</CardTitle><CardDescription>{np ? "e-GP मा पेस गर्नुअघि माथिका अपुग सबै कुराहरू मिलाउनुहोस्। \"लेटरहेड र छापसहित\" छाप्ने तरिका खुला छ र सही/छाप अपलोड भएको सुनिश्चित गर्नुहोस्।" : "Complete all failing items above before submitting through e-GP. Ensure \"Print With Sign & Stamp\" is enabled and signature/stamp are uploaded."}</CardDescription></CardHeader></Card>
      )}
      {allPass && (
        <Card className="border-emerald-300 bg-emerald-50"><CardHeader><CardTitle>{np ? "सबै तयार छ ✓" : "All Clear ✓"}</CardTitle><CardDescription>{np ? "PPMO Sep 2026 का सबै जाँच पास भए — लेटरहेड, Section IV फारमहरू, योग्यता जाँच, चलिरहेका ठेक्का, बैंक ग्यारेन्टी र म्याद। अब छापेर e-GP मा पेस गर्नुहोस्।" : "All PPMO Sep 2026 checks pass — letterhead, Section IV forms, EQC gap analysis, saturation, BG verification and validity. You may now print and submit via e-GP."}</CardDescription></CardHeader></Card>
      )}
    </div>
  );
}