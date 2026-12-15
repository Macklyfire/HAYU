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
  performanceSecurityCalc: number;
  bidSecurityValidityPass: boolean;
  minBidSecurityValidity: number;
  bidSecurityValidityDaysNum: number;
  bidValidityDaysNum: number;
  bidSecurityRate: string;
  setBidSecurityRate: (v: string) => void;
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
        <div className="min-w-[240px]">
          <p className="text-sm font-semibold text-slate-900">{label}</p>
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
      <div className={cn("rounded-xl border px-4 py-3 text-sm leading-relaxed", isTierA ? "border-emerald-200 bg-emerald-50 text-emerald-950" : isTierB ? "border-indigo-200 bg-indigo-50 text-indigo-950" : "border-violet-200 bg-violet-50 text-violet-950")}>
        <span className="font-semibold">{TIER_LABELS[procurementTier]}: </span>
        Section III Evaluation &amp; Qualification Criteria (EQC) — per-partner engine for Single Entity &amp; JV (up to 3 partners). Rules: Combined 100% · Each Partner &gt;= {eachPct}% (configurable) · One Partner &gt;= {onePct}% (configurable). Normal Works: One Partner {combined.expOnePct * 100}% (40% up to NRs. 100M / 60% above 100M). Complex Works adds Each Partner 10%.
      </div>

      {isLowBidDisqualified && (
        <div className="rounded-xl border-2 border-red-600 bg-red-50 px-4 py-3 text-sm leading-relaxed text-red-950">
          <span className="flex items-center gap-2 font-bold text-red-700"><AlertTriangle className="w-5 h-5 shrink-0" /> 30% BELOW ESTIMATE — LEGAL DISQUALIFICATION ALERT (ITB 32.2 / 35.2)</span>
          <p className="mt-1 font-semibold">Quoted bid is {belowPct.toFixed(2)}% below the Approved Estimated Cost — more than 30% below estimate (ITB 32.2 / 35.2).</p>
        </div>
      )}

      <Card className="border-slate-300">
        <CardHeader>
          <CardTitle className="flex items-center gap-2"><Scale className="w-5 h-5" /> Employer Requirement vs Bidder Status — EQC Gap Analyzer (पुग / अपुग)</CardTitle>
          <CardDescription>Required · Bidder Calculated · Surplus (पुग) or Shortfall (अपुग) · PASS / SHORTFALL for Combined (100%), Each Partner ({eachPct}%) and One Partner ({onePct}%).</CardDescription>
        </CardHeader>
        <CardContent className="space-y-2">
          {gapRow(np ? "औसत वार्षिक कारोबार (AACT) — Combined (100%)" : "2.3.2 AACT — Combined (100%)", combined.requiredAact, combined.combinedAact, combined.combinedAact >= combined.requiredAact, { np: EQC_HELPERS.aactNp, en: EQC_HELPERS.aactEn })}
          {gapRow(`2.3.2 AACT — Each Partner (${eachPct}%)`, combined.requiredAact * eachPct / 100, minAact, minAact >= combined.requiredAact * eachPct / 100)}
          {gapRow(`2.3.2 AACT — One Partner (${onePct}%)`, combined.requiredAact * onePct / 100, combined.maxAact, combined.maxAact >= combined.requiredAact * onePct / 100)}
          {gapRow(np ? "नगद प्रवाह / बैंक क्रेडिट (Cash Flow - FIN-3) — Combined (100%)" : "2.3.3 Cash Flow — Combined (100%)", combined.requiredCashFlow, combined.combinedFin3, combined.combinedFin3 >= combined.requiredCashFlow, { np: EQC_HELPERS.liquidNp, en: EQC_HELPERS.liquidEn })}
          {gapRow(`2.3.3 Cash Flow — Each Partner (${eachPct}%)`, combined.requiredCashFlow * eachPct / 100, minFin3, minFin3 >= combined.requiredCashFlow * eachPct / 100)}
          {gapRow(`2.3.3 Cash Flow — One Partner (${onePct}%)`, combined.requiredCashFlow * onePct / 100, combined.maxFin3, combined.maxFin3 >= combined.requiredCashFlow * onePct / 100)}
          {gapRow(np ? "बोलपत्र क्षमता (Bid Capacity) — Combined (100%)" : "2.3.4 Bid Capacity — Combined (100%)", combined.requiredBidCapacity, combined.combinedBidCapacity, combined.combinedBidCapacity >= combined.requiredBidCapacity, { np: EQC_HELPERS.bidCapacityNp, en: EQC_HELPERS.bidCapacityEn })}
          {gapRow(`2.3.4 Bid Capacity — Each Partner (${eachPct}%)`, combined.requiredBidCapacity * eachPct / 100, minBidCap, minBidCap >= combined.requiredBidCapacity * eachPct / 100)}
          {gapRow(`2.3.4 Bid Capacity — One Partner (${onePct}%)`, combined.requiredBidCapacity * onePct / 100, combined.maxBidCapacity, combined.maxBidCapacity >= combined.requiredBidCapacity * onePct / 100)}
          {gapRow(np ? `समान प्रकृतिको कामको अनुभव (Specific Experience - EXP-1) — One Partner (${combined.expOnePct * 100}%)` : `2.4.2(a) Specific Experience — One Partner (${combined.expOnePct * 100}%)`, combined.expOneRequired, combined.maxExpEscalated, combined.maxExpEscalated >= combined.expOneRequired && combined.perPartner.every((c) => c.expRatePass))}
          {settings.complexWork && gapRow("2.4.2(a) Specific Experience — Each Partner 10% (Complex Work)", combined.expEachRequired, combined.minExpEachEscalated, combined.minExpEachEscalated >= combined.expEachRequired)}
          {combined.perPartner.map((c, i) => (
            <div key={c.partner.id} className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-slate-200 bg-slate-50 px-3 py-2">
              <div className="min-w-[240px]">
                <p className="text-sm font-semibold text-slate-900">Partner {i + 1}: {c.partner.name || "(unnamed)"} — ELI-3 / FIN-1 / LIT-1</p>
                <p className="text-xs text-slate-500">Active GoN Running: {c.activeRunning} · Net Worth: NRs. {fmt(c.netWorthLatest)} · Pending Litigation: {c.litPct.toFixed(2)}% of Net Worth</p>
              </div>
              <div className="flex gap-1.5 flex-wrap">
                {c.runningPass ? <Badge variant="success">ELI-3 PASS (&lt;5)</Badge> : <Badge variant="destructive">ELI-3 DISQUALIFIED (&gt;=5)</Badge>}
                {c.netWorthPass ? <Badge variant="success">FIN-1 PASS (&gt;0)</Badge> : <Badge variant="destructive">FIN-1 FAIL</Badge>}
                {c.litPass ? <Badge variant="success">LIT-1 PASS</Badge> : <Badge variant="destructive">LIT-1 FAIL</Badge>}
              </div>
              <div className="w-full">
                <HelperText np={EQC_HELPERS.runningNp} en={EQC_HELPERS.runningEn} />
              </div>
            </div>
          ))}
          {settings.multiLot && (
            <div className="rounded-lg border-2 border-violet-300 bg-violet-50 px-3 py-2 space-y-1">
              <p className="text-sm font-bold text-violet-900">Multiple Contracts Aggregator (Section III 1.2) — N1×V1 + N2×V2 rule</p>
              {gapRow("Aggregated AACT Required (1.5 × Σ(Ni×Vi) / T)", combined.multiLotAactRequired, combined.combinedAact, combined.combinedAact >= combined.multiLotAactRequired)}
              {gapRow("Aggregated EXP 2.4.2(a) Required", combined.multiLotExpRequired, combined.maxExpEscalated, combined.maxExpEscalated >= combined.multiLotExpRequired)}
              {gapRow("Aggregated Cash Flow Required", combined.multiLotCashRequired, combined.combinedFin3, combined.combinedFin3 >= combined.multiLotCashRequired)}
              {gapRow("Aggregated Bid Capacity Required", combined.multiLotBidCapRequired, combined.combinedBidCapacity, combined.combinedBidCapacity >= combined.multiLotBidCapRequired)}
            </div>
          )}
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2"><Calculator className="w-5 h-5" /> Section III Employer Settings (configurable thresholds)</CardTitle>
          <CardDescription>Each Partner default 25% · One Partner default 40% · Best K default 3 of last 10 · Required AACT default = 1.5 × V / T (T&lt;1 treated as 1) · Cash Flow default = 5 months (&lt;250M) / 3 months (&gt;250M) · Bid Capacity required default 100% of Estimate (80%–100% range).</CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4">
            <div className="space-y-1"><Label>Each Partner % (default 25)</Label><Input type="number" step="0.1" value={settings.eachPartnerPct} onChange={(e) => setS({ eachPartnerPct: e.target.value })} className="text-right" /></div>
            <div className="space-y-1"><Label>One Partner % (default 40)</Label><Input type="number" step="0.1" value={settings.onePartnerPct} onChange={(e) => setS({ onePartnerPct: e.target.value })} className="text-right" /></div>
            <div className="space-y-1"><Label>Best K Years (1–10, default 3)</Label><Input type="number" min="1" max="10" value={settings.bestK} onChange={(e) => setS({ bestK: e.target.value })} className="text-right" /></div>
            <div className="space-y-1"><Label>Contract Duration T (years, &lt;1 → 1)</Label><Input type="number" step="0.1" value={settings.durationT} onChange={(e) => setS({ durationT: e.target.value })} className="text-right" /></div>
            <div className="space-y-1"><Label>{np ? "चाहिने औसत वार्षिक कारोबार (AACT)" : "Required AACT (blank = 1.5×V/T)"}</Label><Input type="text" value={settings.requiredAact} onChange={(e) => setS({ requiredAact: e.target.value.replace(/[^0-9.]/g, "") })} className="text-right" placeholder={fmt(combined.requiredAact)} /><HelperText np={EQC_HELPERS.aactNp} en={EQC_HELPERS.aactEn} /></div>
            <div className="space-y-1"><Label>{np ? "चाहिने नगद प्रवाह (Cash Flow - FIN-3)" : "Required Cash Flow (blank = auto)"}</Label><Input type="text" value={settings.requiredCashFlow} onChange={(e) => setS({ requiredCashFlow: e.target.value.replace(/[^0-9.]/g, "") })} className="text-right" placeholder={fmt(combined.requiredCashFlow)} /><HelperText np={EQC_HELPERS.liquidNp} en={EQC_HELPERS.liquidEn} /></div>
            <div className="space-y-1"><Label>LIT-1 Threshold % of Net Worth (50–100)</Label><Input type="number" step="1" min="50" max="100" value={settings.litThresholdPct} onChange={(e) => setS({ litThresholdPct: e.target.value })} className="text-right" /></div>
            <div className="space-y-1"><Label>{np ? "चाहिने बोलपत्र क्षमता (Bid Capacity) % (80–100)" : "Bid Capacity Required % of Estimate (80–100)"}</Label><Input type="number" step="1" min="80" max="100" value={settings.bidCapacityRequiredPct} onChange={(e) => setS({ bidCapacityRequiredPct: e.target.value })} className="text-right" /><HelperText np={EQC_HELPERS.bidCapacityNp} en={EQC_HELPERS.bidCapacityEn} /></div>
            <div className="space-y-1"><Label>Invitation Date (FIN-5 Note 2)</Label><Input type="date" value={settings.invitationDate} onChange={(e) => setS({ invitationDate: e.target.value })} /></div>
            <div className="space-y-1"><Label>Bid Capacity Formula</Label>
              <Select value={settings.bidCapacityFormula} onValueChange={(v) => setS({ bidCapacityFormula: v })}>
                <SelectTrigger className="w-full"><SelectValue /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="5A-B">(5 × A) − B — PPMO default</SelectItem>
                  <SelectItem value="AN15-B">(A × N × 1.5) − B — optional toggle</SelectItem>
                </SelectContent>
              </Select>
            </div>
            <label className="flex items-center gap-2 text-sm font-medium cursor-pointer pt-6">
              <input type="checkbox" checked={settings.complexWork} onChange={(e) => setS({ complexWork: e.target.checked })} className="h-4 w-4 accent-violet-600" />
              Complex Work (Each Partner 10% EXP)
            </label>
            <label className="flex items-center gap-2 text-sm font-medium cursor-pointer pt-6">
              <input type="checkbox" checked={settings.multiLot} onChange={(e) => setS({ multiLot: e.target.checked })} className="h-4 w-4 accent-violet-600" />
              Multiple Lots (Section III 1.2 Aggregator)
            </label>
          </div>
          <div className="bg-muted rounded-lg p-4 border border-border/50 text-sm space-y-1">
            <div className="flex justify-between"><span>Auto Required AACT = 1.5 × V / T:</span><span className="font-mono font-semibold">NRs. {fmt(estimateV > 0 ? (1.5 * estimateV) / Math.max(1, parseMoney(settings.durationT) || 1) : 0)}</span></div>
            <div className="flex justify-between"><span>Auto Required Cash Flow ({estimateV < 250000000 ? "5 months" : "3 months"}):</span><span className="font-mono font-semibold">NRs. {fmt(estimateV > 0 ? (estimateV < 250000000 ? (5 / 12) * estimateV : (3 / 12) * estimateV) : 0)}</span></div>
            <div className="flex justify-between"><span>Specific Experience One Partner Rule:</span><span className="font-mono font-semibold">{combined.expOnePct * 100}% × Estimate = NRs. {fmt(combined.expOneRequired)} {estimateV > 100000000 ? "(>100M → 60%)" : "(≤100M → 40%)"}</span></div>
            <div className="flex justify-between"><span>Bid Capacity Required ({settings.bidCapacityRequiredPct}% of Estimate):</span><span className="font-mono font-semibold">NRs. {fmt(combined.requiredBidCapacity)}</span></div>
          </div>
          {settings.multiLot && (
            <div className="space-y-2">
              <div className="flex items-center justify-between">
                <Label className="font-semibold">Lots — Multiple Contracts Aggregator (Section III 1.2)</Label>
                <Button type="button" variant="outline" size="sm" onClick={() => setS({ lots: [...settings.lots, { id: `lot${settings.lots.length + 1}`, name: `Lot ${settings.lots.length + 1}`, estimateV: "", durationT: "1", quoted: "" }] })}><Plus className="w-3 h-3 mr-1" /> Add Lot</Button>
              </div>
              {settings.lots.map((lot, idx) => (
                <div key={lot.id} className="grid grid-cols-1 md:grid-cols-5 gap-3 rounded-lg border border-slate-200 p-3">
                  <div className="space-y-1"><Label>Lot Name</Label><Input value={lot.name} onChange={(e) => setS({ lots: settings.lots.map((x, i) => i === idx ? { ...x, name: e.target.value } : x) })} /></div>
                  <div className="space-y-1"><Label>Estimate Vi (NRs.)</Label><Input type="text" value={lot.estimateV} onChange={(e) => setS({ lots: settings.lots.map((x, i) => i === idx ? { ...x, estimateV: e.target.value.replace(/[^0-9.]/g, "") } : x) })} className="text-right" placeholder="0" /></div>
                  <div className="space-y-1"><Label>Duration Ni (years)</Label><Input type="number" step="0.1" value={lot.durationT} onChange={(e) => setS({ lots: settings.lots.map((x, i) => i === idx ? { ...x, durationT: e.target.value } : x) })} className="text-right" /></div>
                  <div className="space-y-1"><Label>Quoted (NRs.)</Label><Input type="text" value={lot.quoted} onChange={(e) => setS({ lots: settings.lots.map((x, i) => i === idx ? { ...x, quoted: e.target.value.replace(/[^0-9.]/g, "") } : x) })} className="text-right" placeholder="0" /></div>
                  <div className="flex items-end"><Button type="button" variant="outline" size="sm" disabled={settings.lots.length <= 1} onClick={() => setS({ lots: settings.lots.filter((_, i) => i !== idx) })}><Trash2 className="w-3 h-3 mr-1" /> Remove</Button></div>
                </div>
              ))}
              <p className="text-xs text-slate-500">Aggregates 2.3.2, 2.3.3, 2.3.4, 2.4.2(b) across lots and verifies N1×V1 + N2×V2 for 2.4.2(a).</p>
            </div>
          )}
        </CardContent>
      </Card>

      <div className="flex flex-wrap items-center justify-between gap-3">
        <p className="text-sm font-semibold text-slate-900">Per-Partner EQC Registers — FIN-1 · FIN-2 · FIN-3 · FIN-5 · EXP · ELI-3 · LIT-1 {isJV ? "(JV — up to 3 partners)" : "(Single Entity)"}</p>
        <Button type="button" variant="outline" size="sm" disabled={partners.length >= 3} onClick={() => setPartners((p) => [...p, blankPartner(`p${p.length + 1}`)])}><Plus className="w-3 h-3 mr-1" /> Add Partner (max 3)</Button>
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
          <CardTitle className="flex items-center gap-2"><Shield className="w-5 h-5" /> Bid Security &amp; Performance Security</CardTitle>
          <CardDescription>Bid Security 2.5%–3% · Performance Security: 5% up to 15% below + 50% of excess below 15% · 8% front-loading/unbalanced additional security info per ITB 26.1 / 35.5.</CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            <div className="space-y-1"><Label>Estimated Cost (NRs.)</Label><Input type="text" value={estimateV ? String(estimateV) : ""} disabled className="text-right bg-slate-50" placeholder="From Master Profile" /></div>
            <div className="space-y-1"><Label>Bid Amount (NRs.)</Label><Input type="text" value={quotedBid ? String(quotedBid) : ""} disabled className="text-right bg-slate-50" placeholder="From Letter of Bid" /></div>
            <div className="space-y-1"><Label>Bid Security Rate (%)</Label>
              <Select value={bidSecurityRate} onValueChange={setBidSecurityRate}>
                <SelectTrigger className="w-full"><SelectValue placeholder="2.5% or 3%" /></SelectTrigger>
                <SelectContent><SelectItem value="2.5">2.5%</SelectItem><SelectItem value="3.0">3.0%</SelectItem></SelectContent>
              </Select>
            </div>
          </div>
          <div className="bg-muted rounded-lg p-4 border border-border/50">
            <div className="flex justify-between text-sm mb-1"><span>Bid Security (2.5%–3%):</span><span className="font-mono font-semibold">{fmt(bidSecurityCalc)} NRs.</span></div>
            <div className="flex justify-between text-sm mb-1"><span>Formula:</span><span className="font-mono text-primary">Bid Amount × Rate ÷ 100</span></div>
            <div className="flex justify-between text-sm mb-1 border-t border-border/50 pt-2"><span>Performance Security:</span><span className="font-mono font-semibold">{fmt(performanceSecurityCalc)} NRs.</span></div>
            <div className="flex justify-between text-sm mb-1"><span>Formula:</span><span className="font-mono text-primary text-right">{belowPct > 15 ? "(0.05 × Bid) + 0.50 × ((0.85 × Estimate) − Bid)  [>15% below]" : "0.05 × BidAmount  [≤15% below estimate]"}</span></div>
            <div className="flex justify-between text-sm mb-1"><span>Below % vs Estimate (ITB 32.2 / 35.2):</span><span className={cn("font-mono font-bold", isLowBidDisqualified ? "text-red-700" : "text-slate-900")}>{belowPct.toFixed(2)}% below{isLowBidDisqualified ? " — DISQUALIFIED (>30%)" : ""}</span></div>
            <div className="flex justify-between text-sm"><span>Bid Security Validity:</span><span className={cn("font-mono font-semibold", bidSecurityValidityPass ? "text-emerald-700" : "text-red-700")}>{bidSecurityValidityDaysNum}d vs min {minBidSecurityValidity}d ({bidValidityDaysNum}d + 30d) — {bidSecurityValidityPass ? "PASS" : "FAIL"}</span></div>
            {isLowBidDisqualified && <p className="mt-2 text-sm font-bold text-red-700 bg-red-50 border border-red-300 rounded-lg px-3 py-2">⚠ 30% BELOW ESTIMATE ALERT (ITB 32.2 / 35.2): More than 30% below estimate — liable to disqualification.</p>}
            {!bidSecurityValidityPass && bidValidityDaysNum > 0 && <p className="mt-2 text-xs font-semibold text-red-700 bg-red-50 border border-red-200 rounded-lg px-3 py-2">Bid Security validity must be at least 30 days longer than Bid Validity.</p>}
          </div>
        </CardContent>
      </Card>
    </div>
  );
}
