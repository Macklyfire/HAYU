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
    performanceSecurityCalc?: number;
    performanceSecurityAmount: number;
  bidSecurityValidityPass: boolean;
  minBidSecurityValidity: number;
  bidSecurityValidityDaysNum: number;
  bidValidityDaysNum: number;
  bidSecurityRate: string;
  setBidSecurityRate: (v: string) => void;
  /** PPMO SBD Revised Dec 2026 — for NCB Works ≤ 20M (Without Qualification
   *  Requirement) hide FIN-1/2/3/5/EXP warning rows and settings cards. */
  withoutQualification?: boolean;
}

function statusBadge(pass: boolean) {
  return pass ? <Badge variant="success">PASS</Badge> : <Badge variant="destructive">SHORTFALL</Badge>;
}

export function EvaluationTab(props: EvaluationTabProps) {
  const {
    procurementTier, isTierA, isTierB, isTierC, partners, setPartners, settings, setSettings,
    estimateV, quotedBid, belowPct, isLowBidDisqualified, isJV,
    bidSecurityCalc, performanceSecurityCalc, bidSecurityValidityPass, minBidSecurityValidity,
    bidSecurityValidityDaysNum, bidValidityDaysNum, bidSecurityRate, setBidSecurityRate,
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
        <div key={label} className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-slate-200 bg-white px-3 py-2">
          <div className="min-w-[240px] break-words leading-relaxed">
            <p className="text-sm font-semibold text-slate-900 break-words leading-relaxed">{label}</p>
            <p className="text-xs text-slate-500">Required: NRs. {fmt(required)} · Bidder: NRs. {fmt(calculated)}</p>
            {helper && <HelperText np={helper.np} en={helper.en} />}
          </div>
          <div className="text-right">
            <p className={cn("text-sm font-bold", gap >= 0 ? "text-emerald-700" : "text-red-700")}>
              {gap >= 0 ? `पुग (Surplus): NRs. ${fmt(gap)}` : `अपुग (Shortfall): NRs. ${fmt(Math.abs(gap))}`}
            </p>
          </div>
          {statusBadge(pass)}
        </div>
      );
    };

  return (
    <div className="space-y-6">
      <div className={cn("rounded-xl border px-4 py-3 text-sm leading-relaxed", isTierA ? "border-emerald-800 bg-emerald-900/30 text-emerald-100" : isTierB ? "border-indigo-800 bg-indigo-900/30 text-indigo-100" : "border-violet-800 bg-violet-900/30 text-violet-100")}>
        <span className="font-semibold">{TIER_LABELS[procurementTier]}: </span>
        {np ? <>धारा III मूल्याङ्कन तथा योग्यता मापदण्ड (EQC) — एकल फर्म र JV (३ पार्टनरसम्म) का लागि पार्टनर-अनुसार इन्जिन। नियम: Combined १००% · हरेक पार्टनर &gt;= {eachPct}% (मिलाउन मिल्ने) · एक पार्टनर &gt;= {onePct}% (मिलाउन मिल्ने)। साधारण काम: एक पार्टनर {combined.expOnePct * 100}% (रु. १००M सम्म ४०% / १००M भन्दा माथि ६०%)। जटिल काममा हरेक पार्टनर १०% थपिन्छ।</> : <>Section III Evaluation &amp; Qualification Criteria (EQC) — per-partner engine for Single Entity &amp; JV (up to 3 partners). Rules: Combined 100% · Each Partner &gt;= {eachPct}% (configurable) · One Partner &gt;= {onePct}% (configurable). Normal Works: One Partner {combined.expOnePct * 100}% (40% up to NRs. 100M / 60% above 100M). Complex Works adds Each Partner 10%.</>}
      </div>

      {isLowBidDisqualified && (
        <div className="rounded-xl border-2 border-red-500 bg-red-950/50 px-4 py-3 text-sm leading-relaxed text-red-300">
          <span className="flex items-center gap-2 font-bold text-red-700"><AlertTriangle className="w-5 h-5 shrink-0" /> {np ? "अनुमानित लागतभन्दा ३०% तल — कानुनी अयोग्यता चेतावनी (ITB 32.2 / 35.2)" : "30% BELOW ESTIMATE — LEGAL DISQUALIFICATION ALERT (ITB 32.2 / 35.2)"}</span>
          <p className="mt-1 font-semibold">{np ? <>तपाईंको कबोल रकम स्वीकृत अनुमानित लागतभन्दा {belowPct.toFixed(2)}% तल छ — ३०% भन्दा बढी तल (ITB 32.2 / 35.2)।</> : <>Quoted bid is {belowPct.toFixed(2)}% below the Approved Estimated Cost — more than 30% below estimate (ITB 32.2 / 35.2).</>}</p>
        </div>
      )}

      <Card className="border-slate-800 bg-[#1e293b]">
        <CardHeader>
          <CardTitle className="flex items-center gap-2"><Scale className="w-5 h-5" /> {np ? "नियोक्ताको माग र तपाईंको स्थिति — EQC अपुग जाँच (पुग / अपुग)" : "Employer Requirement vs Bidder Status — EQC Gap Analyzer (पुग / अपुग)"}</CardTitle>
          <CardDescription>{np ? <>चाहिने रकम · तपाईंको हिसाब · पुग्यो (पुग) वा अपुग · Combined (१००%), हरेक पार्टनर ({eachPct}%) र एक पार्टनर ({onePct}%) का लागि पुग्यो / अपुग।</> : <>Required · Bidder Calculated · Surplus (पुग) or Shortfall (अपुग) · PASS / SHORTFALL for Combined (100%), Each Partner ({eachPct}%) and One Partner ({onePct}%).</>}</CardDescription>
        </CardHeader>
        <CardContent className="space-y-2">
          {gapRow(np ? "औसत वार्षिक कारोबार (AACT) — Combined (100%)" : "2.3.2 AACT — Combined (100%)", combined.requiredAact, combined.combinedAact, combined.combinedAact >= combined.requiredAact, { np: EQC_HELPERS.aactNp, en: EQC_HELPERS.aactEn })}
          {gapRow(np ? `औसत वार्षिक कारोबार (AACT) — हरेक पार्टनर (${eachPct}%)` : `2.3.2 AACT — Each Partner (${eachPct}%)`, combined.requiredAact * eachPct / 100, minAact, minAact >= combined.requiredAact * eachPct / 100)}
          {gapRow(np ? `औसत वार्षिक कारोबार (AACT) — एक पार्टनर (${onePct}%)` : `2.3.2 AACT — One Partner (${onePct}%)`, combined.requiredAact * onePct / 100, combined.maxAact, combined.maxAact >= combined.requiredAact * onePct / 100)}
          {gapRow(np ? "नगद प्रवाह / बैंक क्रेडिट (Cash Flow - FIN-3) — Combined (100%)" : "2.3.3 Cash Flow — Combined (100%)", combined.requiredCashFlow, combined.combinedFin3, combined.combinedFin3 >= combined.requiredCashFlow, { np: EQC_HELPERS.liquidNp, en: EQC_HELPERS.liquidEn })}
          {gapRow(np ? `नगद प्रवाह (Cash Flow - FIN-3) — हरेक पार्टनर (${eachPct}%)` : `2.3.3 Cash Flow — Each Partner (${eachPct}%)`, combined.requiredCashFlow * eachPct / 100, minFin3, minFin3 >= combined.requiredCashFlow * eachPct / 100)}
          {gapRow(np ? `नगद प्रवाह (Cash Flow - FIN-3) — एक पार्टनर (${onePct}%)` : `2.3.3 Cash Flow — One Partner (${onePct}%)`, combined.requiredCashFlow * onePct / 100, combined.maxFin3, combined.maxFin3 >= combined.requiredCashFlow * onePct / 100)}
          {gapRow(np ? "बोलपत्र क्षमता (Bid Capacity) — Combined (100%)" : "2.3.4 Bid Capacity — Combined (100%)", combined.requiredBidCapacity, combined.combinedBidCapacity, combined.combinedBidCapacity >= combined.requiredBidCapacity, { np: EQC_HELPERS.bidCapacityNp, en: EQC_HELPERS.bidCapacityEn })}
          {gapRow(np ? `बोलपत्र क्षमता (Bid Capacity) — हरेक पार्टनर (${eachPct}%)` : `2.3.4 Bid Capacity — Each Partner (${eachPct}%)`, combined.requiredBidCapacity * eachPct / 100, minBidCap, minBidCap >= combined.requiredBidCapacity * eachPct / 100)}
          {gapRow(np ? `बोलपत्र क्षमता (Bid Capacity) — एक पार्टनर (${onePct}%)` : `2.3.4 Bid Capacity — One Partner (${onePct}%)`, combined.requiredBidCapacity * onePct / 100, combined.maxBidCapacity, combined.maxBidCapacity >= combined.requiredBidCapacity * onePct / 100)}
          {gapRow(np ? `समान प्रकृतिको कामको अनुभव (Specific Experience - EXP-1) — One Partner (${combined.expOnePct * 100}%)` : `2.4.2(a) Specific Experience — One Partner (${combined.expOnePct * 100}%)`, combined.expOneRequired, combined.maxExpEscalated, combined.maxExpEscalated >= combined.expOneRequired && combined.perPartner.every((c) => c.expRatePass))}
          {settings.complexWork && gapRow(np ? "समान प्रकृतिको कामको अनुभव (Specific Experience - EXP-1) — हरेक पार्टनर १०% (जटिल काम)" : "2.4.2(a) Specific Experience — Each Partner 10% (Complex Work)", combined.expEachRequired, combined.minExpEachEscalated, combined.minExpEachEscalated >= combined.expEachRequired)}
          {combined.perPartner.map((c, i) => (
                      <div key={c.partner.id} className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-slate-700 bg-slate-900/30 px-3 py-2 break-words leading-relaxed text-slate-100">
                        <div className="min-w-[240px]">
                          <p className="text-sm font-semibold text-slate-900 break-words leading-relaxed">{np ? `पार्टनर ${i + 1}` : `Partner ${i + 1}`}: {c.partner.name || (np ? "(नाम छैन)" : "(unnamed)")} — ELI-3 / FIN-1 / LIT-1</p>
                          <p className="text-xs text-slate-500 break-words leading-relaxed">{np ? <>चलिरहेको सरकारी ठेक्का: {c.activeRunning} · खुद सम्पत्ति: रु. {fmt(c.netWorthLatest)} · बाँकी मुद्दा: खुद सम्पत्तिको {c.litPct.toFixed(2)}%</> : <>Active GoN Running: {c.activeRunning} · Net Worth: NRs. {fmt(c.netWorthLatest)} · Pending Litigation: {c.litPct.toFixed(2)}% of Net Worth</>}</p>
                        </div>
              <div className="flex gap-1.5 flex-wrap">
                {c.runningPass ? <Badge variant="success">{np ? "ELI-3 पुग्यो (<५)" : "ELI-3 PASS (<5)"}</Badge> : <Badge variant="destructive">{np ? "ELI-3 अयोग्य (>=५)" : "ELI-3 DISQUALIFIED (>=5)"}</Badge>}
                {c.netWorthPass ? <Badge variant="success">{np ? "FIN-1 पुग्यो (>०)" : "FIN-1 PASS (>0)"}</Badge> : <Badge variant="destructive">{np ? "FIN-1 अपुग" : "FIN-1 FAIL"}</Badge>}
                {c.litPass ? <Badge variant="success">{np ? "LIT-1 पुग्यो" : "LIT-1 PASS"}</Badge> : <Badge variant="destructive">{np ? "LIT-1 अपुग" : "LIT-1 FAIL"}</Badge>}
              </div>
              <div className="w-full">
                <HelperText np={EQC_HELPERS.runningNp} en={EQC_HELPERS.runningEn} />
              </div>
            </div>
          ))}
          {settings.multiLot && (
            <div className="rounded-lg border-2 border-violet-600 bg-violet-900/30 px-3 py-2 space-y-1">
              <p className="text-sm font-bold text-violet-900">{np ? "धेरै ठेक्का एकसाथ जोड्ने हिसाब (Section III 1.2) — N1×V1 + N2×V2 नियम" : "Multiple Contracts Aggregator (Section III 1.2) — N1×V1 + N2×V2 rule"}</p>
              {gapRow(np ? "जम्मा चाहिने औसत वार्षिक कारोबार (AACT) (1.5 × Σ(Ni×Vi) / T)" : "Aggregated AACT Required (1.5 × Σ(Ni×Vi) / T)", combined.multiLotAactRequired, combined.combinedAact, combined.combinedAact >= combined.multiLotAactRequired)}
              {gapRow(np ? "जम्मा चाहिने समान प्रकृतिको कामको अनुभव (EXP-1)" : "Aggregated EXP 2.4.2(a) Required", combined.multiLotExpRequired, combined.maxExpEscalated, combined.maxExpEscalated >= combined.multiLotExpRequired)}
              {gapRow(np ? "जम्मा चाहिने नगद प्रवाह (Cash Flow - FIN-3)" : "Aggregated Cash Flow Required", combined.multiLotCashRequired, combined.combinedFin3, combined.combinedFin3 >= combined.multiLotCashRequired)}
              {gapRow(np ? "जम्मा चाहिने बोलपत्र क्षमता (Bid Capacity)" : "Aggregated Bid Capacity Required", combined.multiLotBidCapRequired, combined.combinedBidCapacity, combined.combinedBidCapacity >= combined.multiLotBidCapRequired)}
            </div>
          )}
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2"><Calculator className="w-5 h-5" /> {np ? "धारा III नियोक्ता सेटिङ (मिलाउन मिल्ने सीमा)" : "Section III Employer Settings (configurable thresholds)"}</CardTitle>
          <CardDescription>{np ? <>हरेक पार्टनर डिफल्ट २५% · एक पार्टनर डिफल्ट ४०% · उत्कृष्ट K डिफल्ट पछिल्लो १० वर्षमध्ये ३ · चाहिने AACT डिफल्ट = १.५ × V / T (T&lt;१ भए १ मानिन्छ) · नगद प्रवाह डिफल्ट = ५ महिना (&lt;२५०M) / ३ महिना (&gt;२५०M) · बोलपत्र क्षमता डिफल्ट अनुमानको १००% (८०%–१००% दायरा)।</> : <>Each Partner default 25% · One Partner default 40% · Best K default 3 of last 10 · Required AACT default = 1.5 × V / T (T&lt;1 treated as 1) · Cash Flow default = 5 months (&lt;250M) / 3 months (&gt;250M) · Bid Capacity required default 100% of Estimate (80%–100% range).</>}</CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4">
            <div className="space-y-1"><Label>{np ? "हरेक पार्टनर % (डिफल्ट २५)" : "Each Partner % (default 25)"}</Label><Input type="number" step="0.1" value={settings.eachPartnerPct} onChange={(e) => setS({ eachPartnerPct: e.target.value })} className="text-right" /></div>
            <div className="space-y-1"><Label>{np ? "एक पार्टनर % (डिफल्ट ४०)" : "One Partner % (default 40)"}</Label><Input type="number" step="0.1" value={settings.onePartnerPct} onChange={(e) => setS({ onePartnerPct: e.target.value })} className="text-right" /></div>
            <div className="space-y-1"><Label>{np ? "उत्कृष्ट K वर्ष (१–१०, डिफल्ट ३)" : "Best K Years (1–10, default 3)"}</Label><Input type="number" min="1" max="10" value={settings.bestK} onChange={(e) => setS({ bestK: e.target.value })} className="text-right" /></div>
            <div className="space-y-1"><Label>{np ? "ठेक्का अवधि T (वर्ष, <१ → १)" : "Contract Duration T (years, <1 → 1)"}</Label><Input type="number" step="0.1" value={settings.durationT} onChange={(e) => setS({ durationT: e.target.value })} className="text-right" /></div>
            <div className="space-y-1"><Label>{np ? "चाहिने औसत वार्षिक कारोबार (AACT)" : "Required AACT (blank = 1.5×V/T)"}</Label><Input type="text" value={settings.requiredAact} onChange={(e) => setS({ requiredAact: e.target.value.replace(/[^0-9.]/g, "") })} className="text-right" placeholder={fmt(combined.requiredAact)} /><HelperText np={EQC_HELPERS.aactNp} en={EQC_HELPERS.aactEn} /></div>
            <div className="space-y-1"><Label>{np ? "चाहिने नगद प्रवाह (Cash Flow - FIN-3)" : "Required Cash Flow (blank = auto)"}</Label><Input type="text" value={settings.requiredCashFlow} onChange={(e) => setS({ requiredCashFlow: e.target.value.replace(/[^0-9.]/g, "") })} className="text-right" placeholder={fmt(combined.requiredCashFlow)} /><HelperText np={EQC_HELPERS.liquidNp} en={EQC_HELPERS.liquidEn} /></div>
            <div className="space-y-1"><Label>{np ? "LIT-1 सीमा खुद सम्पत्तिको % (५०–१००)" : "LIT-1 Threshold % of Net Worth (50–100)"}</Label><Input type="number" step="1" min="50" max="100" value={settings.litThresholdPct} onChange={(e) => setS({ litThresholdPct: e.target.value })} className="text-right" /></div>
            <div className="space-y-1"><Label>{np ? "चाहिने बोलपत्र क्षमता (Bid Capacity) % (80–100)" : "Bid Capacity Required % of Estimate (80–100)"}</Label><Input type="number" step="1" min="80" max="100" value={settings.bidCapacityRequiredPct} onChange={(e) => setS({ bidCapacityRequiredPct: e.target.value })} className="text-right" /><HelperText np={EQC_HELPERS.bidCapacityNp} en={EQC_HELPERS.bidCapacityEn} /></div>
            <div className="space-y-1"><Label>{np ? "बोलपत्र आह्वान मिति (FIN-5 Note 2)" : "Invitation Date (FIN-5 Note 2)"}</Label><Input type="date" value={settings.invitationDate} onChange={(e) => setS({ invitationDate: e.target.value })} /></div>
            <div className="space-y-1"><Label>{np ? "बोलपत्र क्षमता सूत्र" : "Bid Capacity Formula"}</Label>
              <Select value={settings.bidCapacityFormula} onValueChange={(v) => setS({ bidCapacityFormula: v })}>
                <SelectTrigger className="w-full"><SelectValue /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="5A-B">{np ? "(५ × A) − B — PPMO डिफल्ट" : "(5 × A) − B — PPMO default"}</SelectItem>
                  <SelectItem value="AN15-B">{np ? "(A × N × १.५) − B — वैकल्पिक" : "(A × N × 1.5) − B — optional toggle"}</SelectItem>
                </SelectContent>
              </Select>
            </div>
            <label className="flex items-center gap-2 text-sm font-medium cursor-pointer pt-6">
              <input type="checkbox" checked={settings.complexWork} onChange={(e) => setS({ complexWork: e.target.checked })} className="h-4 w-4 accent-violet-600" />
              {np ? "जटिल काम (हरेक पार्टनर १०% अनुभव)" : "Complex Work (Each Partner 10% EXP)"}
            </label>
            <label className="flex items-center gap-2 text-sm font-medium cursor-pointer pt-6">
              <input type="checkbox" checked={settings.multiLot} onChange={(e) => setS({ multiLot: e.target.checked })} className="h-4 w-4 accent-violet-600" />
              {np ? "धेरै लट (Section III 1.2 जोड्ने हिसाब)" : "Multiple Lots (Section III 1.2 Aggregator)"}
            </label>
          </div>
          <div className="bg-muted rounded-lg p-4 border border-border/50 text-sm space-y-1">
            <div className="flex justify-between"><span>{np ? "आफैं चाहिने AACT = १.५ × V / T:" : "Auto Required AACT = 1.5 × V / T:"}</span><span className="font-mono font-semibold">NRs. {fmt(estimateV > 0 ? (1.5 * estimateV) / Math.max(1, parseMoney(settings.durationT) || 1) : 0)}</span></div>
            <div className="flex justify-between"><span>{np ? <>आफैं चाहिने नगद प्रवाह ({estimateV < 250000000 ? "५ महिना" : "३ महिना"}):</> : <>Auto Required Cash Flow ({estimateV < 250000000 ? "5 months" : "3 months"}):</>}</span><span className="font-mono font-semibold">NRs. {fmt(estimateV > 0 ? (estimateV < 250000000 ? (5 / 12) * estimateV : (3 / 12) * estimateV) : 0)}</span></div>
            <div className="flex justify-between"><span>{np ? "समान प्रकृतिको कामको अनुभव — एक पार्टनर नियम:" : "Specific Experience One Partner Rule:"}</span><span className="font-mono font-semibold">{combined.expOnePct * 100}% × Estimate = NRs. {fmt(combined.expOneRequired)} {estimateV > 100000000 ? (np ? "(>१००M → ६०%)" : "(>100M → 60%)") : (np ? "(≤१००M → ४०%)" : "(≤100M → 40%)")}</span></div>
            <div className="flex justify-between"><span>{np ? <>चाहिने बोलपत्र क्षमता (अनुमानको {settings.bidCapacityRequiredPct}%):</> : <>Bid Capacity Required ({settings.bidCapacityRequiredPct}% of Estimate):</>}</span><span className="font-mono font-semibold">NRs. {fmt(combined.requiredBidCapacity)}</span></div>
          </div>
          {settings.multiLot && (
            <div className="space-y-2">
              <div className="flex items-center justify-between">
                <Label className="font-semibold">{np ? "लटहरू — धेरै ठेक्का एकसाथ जोड्ने हिसाब (Section III 1.2)" : "Lots — Multiple Contracts Aggregator (Section III 1.2)"}</Label>
                <Button type="button" variant="outline" size="sm" onClick={() => setS({ lots: [...settings.lots, { id: `lot${settings.lots.length + 1}`, name: `Lot ${settings.lots.length + 1}`, estimateV: "", durationT: "1", quoted: "" }] })}><Plus className="w-3 h-3 mr-1" /> {np ? "लट थप्नुहोस्" : "Add Lot"}</Button>
              </div>
              {settings.lots.map((lot, idx) => (
                <div key={lot.id} className="grid grid-cols-1 md:grid-cols-5 gap-3 rounded-lg border border-slate-200 p-3">
                  <div className="space-y-1"><Label>{np ? "लटको नाम" : "Lot Name"}</Label><Input value={lot.name} onChange={(e) => setS({ lots: settings.lots.map((x, i) => i === idx ? { ...x, name: e.target.value } : x) })} /></div>
                  <div className="space-y-1"><Label>{np ? "अनुमानित लागत Vi (रु.)" : "Estimate Vi (NRs.)"}</Label><Input type="text" value={lot.estimateV} onChange={(e) => setS({ lots: settings.lots.map((x, i) => i === idx ? { ...x, estimateV: e.target.value.replace(/[^0-9.]/g, "") } : x) })} className="text-right" placeholder="0" /></div>
                  <div className="space-y-1"><Label>{np ? "अवधि Ni (वर्ष)" : "Duration Ni (years)"}</Label><Input type="number" step="0.1" value={lot.durationT} onChange={(e) => setS({ lots: settings.lots.map((x, i) => i === idx ? { ...x, durationT: e.target.value } : x) })} className="text-right" /></div>
                  <div className="space-y-1"><Label>{np ? "कबोल रकम (रु.)" : "Quoted (NRs.)"}</Label><Input type="text" value={lot.quoted} onChange={(e) => setS({ lots: settings.lots.map((x, i) => i === idx ? { ...x, quoted: e.target.value.replace(/[^0-9.]/g, "") } : x) })} className="text-right" placeholder="0" /></div>
                  <div className="flex items-end"><Button type="button" variant="outline" size="sm" disabled={settings.lots.length <= 1} onClick={() => setS({ lots: settings.lots.filter((_, i) => i !== idx) })}><Trash2 className="w-3 h-3 mr-1" /> {np ? "हटाउनुहोस्" : "Remove"}</Button></div>
                </div>
              ))}
              <p className="text-xs text-slate-500">{np ? "सबै लटहरूमा 2.3.2, 2.3.3, 2.3.4, 2.4.2(b) जोड्छ र 2.4.2(a) का लागि N1×V1 + N2×V2 जाँच गर्छ।" : "Aggregates 2.3.2, 2.3.3, 2.3.4, 2.4.2(b) across lots and verifies N1×V1 + N2×V2 for 2.4.2(a)."}</p>
            </div>
          )}
        </CardContent>
      </Card>

      <div className="flex flex-wrap items-center justify-between gap-3">
        <p className="text-sm font-semibold text-slate-900">{np ? <>पार्टनर-अनुसार EQC विवरण — FIN-1 · FIN-2 · FIN-3 · FIN-5 · EXP · ELI-3 · LIT-1 {isJV ? "(JV — ३ पार्टनरसम्म)" : "(एकल फर्म)"}</> : <>Per-Partner EQC Registers — FIN-1 · FIN-2 · FIN-3 · FIN-5 · EXP · ELI-3 · LIT-1 {isJV ? "(JV — up to 3 partners)" : "(Single Entity)"}</>}</p>
        <Button type="button" variant="outline" size="sm" disabled={partners.length >= 3} onClick={() => setPartners((p) => [...p, blankPartner(`p${p.length + 1}`)])}><Plus className="w-3 h-3 mr-1" /> {np ? "पार्टनर थप्नुहोस् (अधिकतम ३)" : "Add Partner (max 3)"}</Button>
      </div>
      {partners.map((partner, idx) => (
        <PartnerEditor
          key={partner.id}
          partner={partner}
          index={idx}
          settings={settings}
          onChange={(updated) => setPartners((prev) => prev.map((x, i) => (i === idx ? updated : x)))}
        />
      ))}

      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2"><Shield className="w-5 h-5" /> {np ? "बोलपत्र जमानत र कार्यसम्पादन जमानत (Bid / Performance Security)" : "Bid Security & Performance Security"}</CardTitle>
          <CardDescription>{np ? "बोलपत्र जमानत २.५%–३% · कार्यसम्पादन जमानत: १५% तलसम्म ५% + १५% भन्दा तलको बढी रकमको ५०% · ITB 26.1 / 35.5 अनुसार ८% अगाडि-लोड/असन्तुलित दरमा थप जमानत जानकारी।" : "Bid Security 2.5%–3% · Performance Security: 5% up to 15% below + 50% of excess below 15% · 8% front-loading/unbalanced additional security info per ITB 26.1 / 35.5."}</CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            <div className="space-y-1"><Label>{np ? "अनुमानित लागत (रु.)" : "Estimated Cost (NRs.)"}</Label><Input type="text" value={estimateV ? String(estimateV) : ""} disabled className="text-right bg-slate-900/30" placeholder={np ? "मास्टर प्रोफाइलबाट" : "From Master Profile"} /></div>
                        <div className="space-y-1"><Label>{np ? "कबोल रकम (रु.)" : "Bid Amount (NRs.)"}</Label><Input type="text" value={quotedBid ? String(quotedBid) : ""} disabled className="text-right bg-slate-900/30" placeholder={np ? "बोलपत्रबाट" : "From Letter of Bid"} /></div>
            <div className="space-y-1"><Label>{np ? "बोलपत्र जमानत दर (%)" : "Bid Security Rate (%)"}</Label>
              <Select value={bidSecurityRate} onValueChange={setBidSecurityRate}>
                <SelectTrigger className="w-full"><SelectValue placeholder="2.5% or 3%" /></SelectTrigger>
                <SelectContent><SelectItem value="2.5">2.5%</SelectItem><SelectItem value="3.0">3.0%</SelectItem></SelectContent>
              </Select>
            </div>
          </div>
          <div className="bg-muted rounded-lg p-4 border border-border/50">
            <div className="flex justify-between text-sm mb-1"><span>{np ? "बोलपत्र जमानत (२.५%–३%):" : "Bid Security (2.5%–3%):"}</span><span className="font-mono font-semibold">{fmt(bidSecurityCalc)} NRs.</span></div>
            <div className="flex justify-between text-sm mb-1"><span>{np ? "सूत्र:" : "Formula:"}</span><span className="font-mono text-primary">{np ? "कबोल रकम × दर ÷ १००" : "Bid Amount × Rate ÷ 100"}</span></div>
            <div className="flex justify-between text-sm mb-1 border-t border-border/50 pt-2"><span>{np ? "कार्यसम्पादन जमानत:" : "Performance Security:"}</span><span className="font-mono font-semibold">{fmt(performanceSecurityCalc)} NRs.</span></div>
            <div className="flex justify-between text-sm mb-1"><span>{np ? "सूत्र:" : "Formula:"}</span><span className="font-mono text-primary text-right">{belowPct > 15 ? "(0.05 × Bid) + 0.50 × ((0.85 × Estimate) − Bid)  [>15% below]" : "0.05 × BidAmount  [≤15% below estimate]"}</span></div>
            <div className="flex justify-between text-sm mb-1"><span>{np ? "अनुमानभन्दा तल % (ITB 32.2 / 35.2):" : "Below % vs Estimate (ITB 32.2 / 35.2):"}</span><span className={cn("font-mono font-bold", isLowBidDisqualified ? "text-red-700" : "text-slate-900")}>{belowPct.toFixed(2)}% {np ? "तल" : "below"}{isLowBidDisqualified ? (np ? " — अयोग्य (>३०%)" : " — DISQUALIFIED (>30%)") : ""}</span></div>
            <div className="flex justify-between text-sm"><span>{np ? "बोलपत्र जमानतको म्याद:" : "Bid Security Validity:"}</span><span className={cn("font-mono font-semibold", bidSecurityValidityPass ? "text-emerald-700" : "text-red-700")}>{bidSecurityValidityDaysNum}d vs min {minBidSecurityValidity}d ({bidValidityDaysNum}d + 30d) — {bidSecurityValidityPass ? (np ? "पुग्यो" : "PASS") : (np ? "अपुग" : "FAIL")}</span></div>
            {isLowBidDisqualified && <p className="mt-2 text-sm font-bold text-red-700 bg-red-50 border border-red-300 rounded-lg px-3 py-2">{np ? "⚠ अनुमानभन्दा ३०% तल चेतावनी (ITB 32.2 / 35.2): अनुमानभन्दा ३०% भन्दा बढी तल — अयोग्य हुन सक्छ।" : "⚠ 30% BELOW ESTIMATE ALERT (ITB 32.2 / 35.2): More than 30% below estimate — liable to disqualification."}</p>}
            {!bidSecurityValidityPass && bidValidityDaysNum > 0 && <p className="mt-2 text-xs font-semibold text-red-700 bg-red-50 border border-red-200 rounded-lg px-3 py-2">{np ? "बोलपत्र जमानतको म्याद बोलपत्रको म्यादभन्दा कम्तीमा ३० दिन बढी हुनुपर्छ।" : "Bid Security validity must be at least 30 days longer than Bid Validity."}</p>}
          </div>
        </CardContent>
      </Card>
    </div>
  );
}
