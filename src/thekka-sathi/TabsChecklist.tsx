import { AlertTriangle, CheckCircle2, XCircle } from "lucide-react";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { cn } from "@/lib/utils";
import { fmt } from "./types";
import { TIER_LABELS, type ProcurementTier } from "./state";
import { useUiLang } from "./i18n";

export interface ChecklistTabProps {
  procurementTier: ProcurementTier;
  isTierA: boolean; isTierB: boolean; isTierC: boolean;
  contractorComplete: boolean;
  hasSignature: boolean; hasStamp: boolean;
  aactPass: boolean; aact: number; aactRequired: number; aactGap: number; bestK: number;
  expPass: boolean; expValue: number; expThreshold: number; expRuleRef: string; productionRate: string;
  financialPass: boolean; financialResources: number; requiredLiquid: number;
  bidCapacityPass: boolean; bidCapacityVal: number; quotedBidNum: number;
  saturationPass: boolean; runningContractsNum: number;
  bgPass: boolean; bgDetail: string;
  isLowBidDisqualified: boolean; belowPct: number;
  bidValidityPass: boolean; bidValidityDays: string; tierValidityLabel: string;
  bidSecurityValidityPass: boolean; bidSecurityValidityDaysNum: number; minBidSecurityValidity: number;
  taxDocsPass: boolean;
  egpScore: number; egpReady: number; egpTotal: number; egpRisk: boolean;
  eqcAllPass: boolean;
  eqcDetail: string;
}

export function ChecklistTab(props: ChecklistTabProps) {
  const {
    procurementTier, isTierA, isTierB, isTierC, contractorComplete, hasSignature, hasStamp,
    aactPass, aact, aactRequired, aactGap, bestK, expPass, expValue, expThreshold, expRuleRef, productionRate,
    financialPass, financialResources, requiredLiquid, bidCapacityPass, bidCapacityVal, quotedBidNum,
    saturationPass, runningContractsNum, bgPass, bgDetail, isLowBidDisqualified, belowPct,
    bidValidityPass, bidValidityDays, tierValidityLabel, bidSecurityValidityPass, bidSecurityValidityDaysNum,
    minBidSecurityValidity, taxDocsPass, egpScore, egpReady, egpTotal, egpRisk, eqcAllPass, eqcDetail,
  } = props;
  const lang = useUiLang();
  const np = lang === "np";
  const items = [
    { id: "letterhead", label: "Contractor Letterhead & Master Profile Complete", detail: "Firm name, address, proprietor/signatory, PAN/VAT, registration, employer, Contract ID & project", pass: contractorComplete },
    { id: "signature", label: "Signature & Stamp Uploaded", detail: "Transparent PNG signature and company stamp in master profile", pass: hasSignature && hasStamp },
    { id: "eqc", label: "Section III EQC Engine — Combined / Each / One Partner (FIN-1 to FIN-5, EXP, ELI-3, LIT-1)", detail: eqcDetail, pass: eqcAllPass },
    { id: "aact", label: `AACT — Best ${bestK} of last 10 years (FIN-2)`, detail: `Calculated: NRs. ${fmt(aact)} vs Required: NRs. ${fmt(aactRequired)} — ${aactGap >= 0 ? `पुग NRs. ${fmt(aactGap)}` : `अपुग NRs. ${fmt(Math.abs(aactGap))}`}`, pass: aactPass },
    { id: "experience", label: `Specific Experience — ${expRuleRef}`, detail: `Value: NRs. ${fmt(expValue)} vs Threshold: NRs. ${fmt(expThreshold)}; Production Rate Check: ${productionRate || "—"}`, pass: expPass },
    { id: "financial", label: "Liquid Assets / Line of Credit (FIN-3)", detail: `Net: NRs. ${fmt(financialResources)} vs Required: NRs. ${fmt(requiredLiquid)}`, pass: financialPass },
    { id: "bidcapacity", label: "Bid Capacity (FIN-4/FIN-5)", detail: `Capacity: NRs. ${fmt(bidCapacityVal)} vs Required: NRs. ${fmt(quotedBidNum)}`, pass: bidCapacityPass },
    { id: "saturation", label: "Running Contracts Saturation — ITB 4.10 & 4.11 (< 5)", detail: `${runningContractsNum} running open-competitive contract(s) (post-2078/12/03, excl. Rule 117 & foreign-funded)`, pass: saturationPass },
    { id: "bg", label: "Bank Guarantee Verification (≥ Bid Validity + 30 days)", detail: bgDetail, pass: bgPass },
    { id: "lowbid", label: "30% Low-Bid Guard — ITB 32.2 / 35.2", detail: `Below estimate: ${belowPct.toFixed(2)}% (bids >30% below estimate liable to disqualification)`, pass: !isLowBidDisqualified },
    { id: "bidvalidity", label: `Bid Validity (${tierValidityLabel} days default)`, detail: `Set: ${bidValidityDays} days`, pass: bidValidityPass },
    { id: "securityvalidity", label: "Bid Security Validity (Bid Validity + 30 days)", detail: `Set: ${bidSecurityValidityDaysNum} days vs Minimum: ${minBidSecurityValidity} days`, pass: bidSecurityValidityPass },
    { id: "taxdocs", label: "Tax & Registration Documents", detail: "PAN/VAT certificate, registration certificate, tax clearance", pass: taxDocsPass },
    { id: "egp-gatekeeper", label: "PPMO e-GP Gatekeeper — ITB 21.1(b) / 23.1(b) (Note a/b)", detail: `Readiness ${egpScore}% (${egpReady}/${egpTotal}) — ${egpRisk ? "NON-RESPONSIVE RISK: missing mandatory document(s)" : "all active mandatory documents ready"}`, pass: !egpRisk },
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
          <p className="mt-1 font-semibold">{np ? <>तपाईंको कबोल रकम स्वीकृत अनुमानित लागतभन्दा {belowPct.toFixed(2)}% तल छ — ३०% भन्दा बढी तल (ITB 32.2 / 35.2)।</> : <>Quoted bid is {belowPct.toFixed(2)}% below the Approved Estimated Cost — more than 30% below estimate (ITB 32.2 / 35.2).</>}</p>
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
