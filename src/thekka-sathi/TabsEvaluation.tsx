import { Scale, Calculator, Shield, AlertTriangle, Plus, Trash2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Badge } from "@/components/ui/badge";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { cn } from "@/lib/utils";
import { parseMoney, fmt, blankPartner } from "./types";
import type { PartnerEqc, EqcSettings } from "./types";
import { calcCombined } from "./calc";
import { PartnerEditor } from "./PartnerEditors";
import { TIER_LABELS, type ProcurementTier } from "./state";
import { EQC_HELPERS, HelperText, useUiLang } from "./i18n";

export interface EvaluationTabProps {
  procurementTier: ProcurementTier;
  isTierA: boolean; isTierB: boolean; isTierC: boolean;
  partners: PartnerEqc[];
  setPartners: (u: (p: PartnerEqc[]) => PartnerEqc[]) => void;
  settings: EqcSettings;
  setSettings: (u: (p: EqcSettings) => EqcSettings) => void;
  estimateV: number;
  quotedBid: number;
  belowPct: number;
  isLowBidDisqualified: boolean;
  isJV: boolean;
  bidSecurityCalc: number;
  performanceSecurityAmount: number;
  bidSecurityValidityPass: boolean;
  minBidSecurityValidity: number;
  bidSecurityValidityDaysNum: number;
  bidValidityDaysNum: number;
  bidSecurityRate: string;
  setBidSecurityRate: (v: string) => void;
  /** PPMO SBD Revised Dec 2026 — for NCB Works ≤ 20M (Without Qualification
   *  Requirement) hide FIN-1/2/3/5/EXP warning rows and settings cards. */
  withoutQualification: boolean;
}

function statusBadge(pass: boolean) {
  return pass ? <Badge variant="success">PASS</Badge> : <Badge variant="destructive">SHORTFALL</Badge>;
}

export function EvaluationTab(props: EvaluationTabProps) {
  const {
      procurementTier, isTierA, isTierB, isTierC, partners, setPartners, settings, setSettings,
      estimateV, quotedBid, belowPct, isLowBidDisqualified, isJV,
      bidSecurityCalc, performanceSecurityAmount, bidSecurityValidityPass, minBidSecurityValidity,
      bidSecurityValidityDaysNum, bidValidityDaysNum, bidSecurityRate, setBidSecurityRate,
      withoutQualification,
    } = props;
  const lang = useUiLang();
  const np = lang === "np";
  const combined = calcCombined(partners, settings, estimateV, quotedBid);
  const eachPct = parseMoney(settings.eachPartnerPct) || 25;
  const onePct = parseMoney(settings.onePartnerPct) || 40;
  const setS = (patch: Partial<EqcSettings>) => setSettings((p) => ({ ...p, ...patch }));
  const minAact = combined.perPartner.length ? Math.min(...combined.perPartner.map((c) => c.aact)) : 0;
  const minFin3 = combined.perPartner.length ? Math.min(...combined.perPartner.map((c) => c.fin3Total)) : 0;
  const minBidCap = combined.perPartner.length ? Math.min(...combined.perPartner.map((c) => c.bidCapacity)) : 0;

  const gapRow = (label: string, required: number, calculated: number, pass: boolean, helper?: { np: string; en: string }) => {
      const gap = calculated - required;
      return (
        <div key={label} className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-slate-700 bg-[#0f172a] px-3 py-2">
          <div className="min-w-[240px] break-words leading-relaxed">
            <p className="text-sm font-semibold text-slate-100 break-words leading-relaxed">{label}</p>
            <p className="text-xs text-slate-500">Required: NRs. {fmt(required)} · Bidder: NRs. {fmt(calculated)}</p>
            {helper && <HelperText np={helper.np} en={helper.en} />}
          </div>
          <div className="text-right">
            <p className={cn("text-sm font-bold", gap &gt;= 0 ? "text-emerald-700" : "text-red-700")}>
              {gap &gt;= 0 ? `पुग (Surplus): NRs. ${fmt(gap)}` : `अपुग (Shortfall): NRs. ${fmt(Math.abs(gap))}`}
            </p>
          </div>
          {statusBadge(pass)}
        </div>
      );
  };

  return (
    <div className="space-y-6">
      <div className={cn("rounded-xl border px-4 py-3 text-sm leading-relaxed", procurementTier === "tierB-1s1e" ? "bg-[#1e293b] border-slate-700 text-slate-100" : isTierA ? "border-emerald-800 bg-emerald-900/30 text-emerald-100" : isTierB ? "border-indigo-800 bg-indigo-900/30 text-indigo-100" : "border-violet-800 bg-violet-900/30 text-violet-100")}>
        <span className="font-semibold">{TIER_LABELS[procurementTier]}: </span>
        {np ? (
                    withoutQualification ? (
                        <div className="text-sm leading-relaxed">
                            धारा III मूल्याङ्कन तथा योग्यता मापदण्ड (EQC): यस बोलपत्रमा आर्थिक कारोबार (AACT), नगद प्रवाह (Cash Flow), बोलपत्र क्षमता (Bid Capacity) र कार्य अनुभव (EXP) को योग्यता मापदण्ड लागू हुँदैन। केवल तलका वैधानिक कागजात मात्र आवश्यक पर्छान।
                        </div>
                    ) : (!isTierB ? (
                        !isJV ? (
                            <div className="text-sm leading-relaxed">
                                धारा III मूल्याङ्कन तथा योग्यता मापदण्ड (EQC — एकल फर्म): बोलपत्रदाताले आवश्यक औसत वार्षिक कारोबार (AACT), नगद प्रवाह (Cash Flow) र समान प्रकृतिको कार्य अनुभव (EXP) १००% पूरा गर्नुपर्छ।
                            </div>
                        ) : (
                            <div className="text-sm leading-relaxed">
                                धारा III मूल्याङ्कन तथा योग्यता मापदण्ड (EQC — संयुक्त उपक्रम / JV, अधिकतम ३ पार्टनर): सबै पार्टनर मिलेर (Combined) १००%, हरेक पार्टनरले कम्तीमा २५% र एक मुख्य पार्टनरले कम्तीमा ४०% मापदण्ड पूरा गर्नुपर्छ।
                            </div>
                        )
                    ) : (!isTierC ? (
                        <div className="text-sm leading-relaxed">
                            धारा III मूल्याङ्कन तथा योग्यता मापदण्ड (EQC — ठेका नाफा २०० करोड माथि उन्नत):Combined १००% · हरेक पार्टनर &gt;= {eachPct}% · एक पार्टनर &gt;= {onePct}% (मिलाउन मिल्ने)। साधारण काम: एक पार्टनर {combined.expOnePct * 100}% (रु. १००M सम्म ४०% / १००M भन्दा माथि ६०%)। जटिल काममा हरेक पार्टनर १०% थपिन्छ। अनिवार्य: १०० मिलियन उपर ६०% माध्य वार्षिक कारोबार।
                        </div>
                    ) : (
                        <div className="text-sm leading-relaxed">
                            धारा III मूल्याङ्कन तथा योग्यता मापदण्ड (EQC): Combined १००% · प्रत्येक पार्टनर &gt;= {eachPct}% · एक पार्टनर &gt;= {onePct}% (सुविधा अनुसार)। साधारण काम: एक पार्टनर {combined.expOnePct * 100}% (रु. १००M सम्म ४०% / १००M भन्दा माथि ६०%)। जटिल काममा हरेक पार्टनर १०% थपिन्छ।
                        </div>
                    ) : (
            <div className="text-sm leading-relaxed">
              Section III Evaluation & Qualification Criteria (EQC) — per-partner engine for Single Entity & JV (up to 3 partners). Rules: Combined 100% · Each Partner &gt;= {eachPct}% (configurable) · One Partner &gt;= {onePct}% (configurable). Normal Works: One Partner {combined.expOnePct * 100}% (40% up to NRs. 100M / 60% above 100M). Complex Works adds Each Partner 10%.
            </div>
          )}
      </div>

      {isLowBidDisqualified && (
        <div className="rounded-xl border-2 border-red-500 bg-red-950/50 px-4 py-3 text-sm leading-relaxed text-red-300">
          <span className="flex items-center gap-2 font-bold text-red-700"><AlertTriangle className="w-5 h-5 shrink-0" /> {np ? "अनुमानित लागतभन्दा ३०% तल — कानुनी अयोग्यता चेतावनी (ITB 32.2 / 35.2)" : "30% BELOW ESTIMATE — LEGAL DISQUALIFICATION ALERT (ITB 32.2 / 35.2)"}</span>
          <p className="mt-1 font-semibold">{np ? "तपाईंको कबोल रकम स्वीकृत अनुमानित लागतभन्दा {belowPct.toFixed(2)}% तल छ — ३०% भन्दा बढी तल (ITB 32.2 / 35.2)।" : "Quoted bid is {belowPct.toFixed(2)}% below the Approved Estimated Cost — more than 30% below estimate (ITB 32.2 / 35.2)."}</p>
        </div>
      )}

      {withoutQualification ? (
        // NCB 1S1E Without Qualification: hide EQC gap-analyzer cards, show notice card
        <Card className="border-emerald-700 bg-emerald-950/40 text-emerald-100">
          <CardHeader>
                      <CardTitle className="flex items-center gap-2"><Scale className="w-5 h-5" /> {np ? "NCB 1S1E — योग्यता नचाहिने बोलपत्र (Without Qualification)" : "NCB 1S1E — Without Qualification (No Qualification Required)"}</CardTitle>
                      <CardDescription className="text-sm">{np ? "आधिकारिक PPMO SBD (रु. २ करोडसम्मको सामान्य निर्माण कार्य) अनुसार यस ठेक्कामा AACT, Cash Flow, Bid Capacity र कार्य अनुभव (EXP) आवश्यक पर्दैन।" : "Official PPMO SBD (up to NRs. 20M): AACT, Cash Flow, Bid Capacity and EXP are required per the standard construction work."}</CardDescription>
                    </CardHeader>
          <CardContent className="space-y-2 p-4 text-emerald-100">
            <p className="font-medium">{np ? "NCB 1S1E (Without Qualification) को लागि आवश्यक कागजात:" : "Required documents for NCB 1S1E (Without Qualification):"}</p>
            <ul className="list-disc list-inside space-y-1 max-w-xs">
              <li>{np ? "ELI-3: चलिरहेको सरकारी ठेक्का ५ माथि काम" : "ELI-3: Active GoN running contracts" } </li>
              <li>{np ? "Registration: कम्पनी दर्ता नम्बर" : "Registration: Company registration number" } </li>
              <li>{np ? "PAN/VAT: कर दर्ता नम्बर" : "PAN/VAT: Tax registration number" } </li>
              <li>{np ? "Tax Clearance: कर छुट्टी प्रमाणपत्र" : "Tax Clearance: Tax clearance certificate" } </li>
              <li>{np ? "SSF: सेवा सदस्यता नम्बर" : "SSF: Service Status Number" } </li>
              <li>{np ? "Bid Security: बोलपत्र जमानत" : "Bid Security: Bid security" } </li>
            </ul>
          </CardContent>
        </Card>
      ) : (
        <Card className="border-slate-700 bg-[#1e293b] text-slate-100">
          <CardHeader>
            <CardTitle className="flex items-center gap-2"><Scale className="w-5 h-5" /> {np ? "नियोक्ताको माग र तपाईंको स्थिति — EQC अपुग जाँच (पुग / अपुग)" : "Employer Requirement vs Bidder Status — EQC Gap Analyzer (पुग / अपुग)"}</CardTitle>
            <CardDescription className="text-sm">{np ? "चाहिने रकम · तपाईंको हिसाब · पुग्यो (पुग) वा अपुग · Combined (१००%), हरेक पार्टनर ({eachPct}%) र एक पार्टनर ({onePct}%) का लागि पुग्यो / अपुग।" : "Required · Bidder Calculated · Surplus (पुग) or Shortfall (अपुग) · PASS / SHORTFALL for Combined (100%), Each Partner ({eachPct}%) and One Partner ({onePct}%)."}</CardDescription>
          </CardHeader>
          <CardContent className="space-y-2">
            {gapRow(np ? "औसत वार्षिक कारोबार (AACT) — Combined (100%)" : "2.3.2 AACT — Combined (100%)", combined.requiredAact, combined.combinedAact, combined.combinedAact &gt;= combined.requiredAact, { np: EQC_HELPERS.aactNp, en: EQC_HELPERS.aactEn })}
            {isJV && gapRow(np ? `औसत वार्षिक कारोबार (AACT) — हरेक पार्टनर (${eachPct}%)` : `2.3.2 AACT — Each Partner (${eachPct}%)`, combined.requiredAact * eachPct / 100, minAact, minAact &gt;= combined.requiredAact * eachPct / 100)}
            {isJV && gapRow(np ? `औसत वार्षिक कारोबार (AACT) — एक पार्टनर (${onePct}%)` : `2.3.2 AACT — One Partner (${onePct}%)`, combined.requiredAact * onePct / 100, combined.maxAact, combined.maxAact &gt;= combined.requiredAact * onePct / 100)}
            {gapRow(np ? "नगद प्रवाह / बैंक क्रेडिट (Cash Flow - FIN-3) — Combined (100%)" : "2.3.3 Cash Flow — Combined (100%)", combined.requiredCashFlow, combined.combinedFin3, combined.combinedFin3 &gt;= combined.requiredCashFlow, { np: EQC_HELPERS.liquidNp, en: EQC_HELPERS.liquidEn })}
            {isJV && gapRow(np ? `नगद प्रवाह (Cash Flow - FIN-3) — हरेक पार्टनर (${eachPct}%)` : `2.3.3 Cash Flow — Each Partner (${eachPct}%)`, combined.requiredCashFlow * eachPct / 100, minFin3, minFin3 &gt;= combined.requiredCashFlow * eachPct / 100)}
            {isJV && gapRow(np ? `नगद प्रवाह (Cash Flow - FIN-3) — एक पार्टनर (${onePct}%)` : `2.3.3 Cash Flow — One Partner (${onePct}%)`, combined.requiredCashFlow * onePct / 100, combined.maxFin3, combined.maxFin3 &gt;= combined.requiredCashFlow * onePct / 100)}
            {gapRow(np ? "बोलपत्र क्षमता (Bid Capacity) — Combined (100%)" : "2.3.4 Bid Capacity — Combined (100%)", combined.requiredBidCapacity, combined.combinedBidCapacity, combined.combinedBidCapacity &gt;= combined.requiredBidCapacity, { np: EQC_HELPERS.bidCapacityNp, en: EQC_HELPERS.bidCapacityEn })}
            {isJV && gapRow(np ? `बोलपत्र क्षमता (Bid Capacity) — हरेक पार्टनर (${eachPct}%)` : `2.3.4 Bid Capacity — Each Partner (${eachPct}%)`, combined.requiredBidCapacity * eachPct / 100, minBidCap, minBidCap &gt;= combined.requiredBidCapacity * eachPct / 100)}
            {isJV && gapRow(np ? `बोलपत्र क्षमता (Bid Capacity) — एक पार्टनर (${onePct}%)` : `2.3.4 Bid Capacity — One Partner (${onePct}%)`, combined.requiredBidCapacity * onePct / 100, combined.maxBidCapacity, combined.maxBidCapacity &gt;= combined.requiredBidCapacity * onePct / 100)}
            {gapRow(np ? (isJV ? "समान प्रकृतिको कामको अनुभव (Specific Experience - EXP-1) — एक पार्टनर (" + combined.expOnePct * 100 + "%)" : "समान प्रकृतिको कामको अनुभव (Specific Experience - EXP-1) — Single (100%)") : (isJV ? "2.4.2(a) Specific Experience — One Partner (" + combined.expOnePct * 100 + "%)" : "2.4.2(a) Specific Experience — Single (100%)"), combined.expOneRequired, combined.maxExpEscalated, combined.maxExpEscalated &gt;= combined.expOneRequired && combined.perPartner.every((c) => c.expRatePass))}
            {settings.complexWork && isJV && gapRow(np ? "जटिल कामको थप अनुभव (Complex Work) — हरेक पार्टनर (१०%)" : "2.4.2(a) Complex Work Additional Experience — Each Partner (10%)", combined.expEachRequired, combined.minExpEachEscalated, combined.minExpEachEscalated &gt;= combined.expEachRequired)}
          </CardContent>
        </Card>
      )}
    </div>
  );
}
