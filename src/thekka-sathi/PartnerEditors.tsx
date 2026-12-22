import { Plus, Trash2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Badge } from "@/components/ui/badge";
import { cn } from "@/lib/utils";
import { parseMoney, fmt } from "./types";
import type { PartnerEqc, EqcSettings } from "./types";
import { calcPartner, fin5EffectiveB } from "./calc";
import { EQC_HELPERS, HelperText, useUiLang } from "./i18n";

// Contrast sweep styles
const inputCls = "w-full rounded-xl border border-slate-700 bg-slate-900 px-3 py-2 text-sm text-slate-100 placeholder:text-slate-400 h-8 focus:border-emerald-400 focus:outline-none focus:ring-2 focus:ring-emerald-900/40";
const labelCls = "block text-xs font-semibold text-slate-300 mb-1";
const selectTriggerCls = "h-8 text-xs w-full rounded-xl border border-slate-700 bg-slate-900 px-3 py-2 text-slate-100 focus:border-emerald-400 focus:outline-none focus:ring-2 focus:ring-emerald-900/40";
const tableHeaderCls = "text-left text-slate-400 border-b border-slate-700 py-1 pr-2";
const tableRowCls = "border-b border-slate-700";
const tableCellCls = "py-1 pr-2";
const badgeActiveCls = "rounded-full border-emerald-500 bg-emerald-500 text-slate-950 font-bold shadow-sm";
const badgeInactiveCls = "rounded-full border border-slate-700 bg-slate-900 text-slate-200 hover:bg-slate-800 hover:text-white";
const passBadgeCls = "rounded-full border-emerald-500 bg-emerald-500 text-slate-950 font-bold shadow-sm";
const failBadgeCls = "rounded-full border-red-500 bg-red-500 text-slate-950 font-bold shadow-sm";

function money(v: string, onChange: (x: string) => void, label: string, ph = "0") {
  return (
    <div className="space-y-1">
      <Label className={labelCls}>{label}</Label>
      <Input type="text" value={v} onChange={(e) => onChange(e.target.value.replace(/[^0-9.]/g, ""))} className={cn(inputCls, "text-right")} placeholder={ph} />
    </div>
  );
}
function txt(v: string, onChange: (x: string) => void, label: string, ph = "") {
  return (
    <div className="space-y-1">
      <Label className={labelCls}>{label}</Label>
      <Input value={v} onChange={(e) => onChange(e.target.value)} className={inputCls} placeholder={ph} />
    </div>
  );
}
function passBadge(pass: boolean, passText = "PASS", failText = "FAIL") {
  return pass ? <Badge className={passBadgeCls}>{passText}</Badge> : <Badge className={failBadgeCls}>{failText}</Badge>;
}

export function PartnerEditor({
  partner, index, settings, onChange,
}: {
  partner: PartnerEqc; index: number; settings: EqcSettings;
  onChange: (p: PartnerEqc) => void;
}) {
  const lang = useUiLang();
  const np = lang === "np";
  const bestK = Math.min(10, Math.max(1, parseInt(settings.bestK, 10) || 3));
  const calc = calcPartner(partner, settings, bestK);
  const set = (patch: Partial<PartnerEqc>) => onChange({ ...partner, ...patch });
  const setFin1 = (i: number, field: string, v: string) =>
    set({ fin1: partner.fin1.map((y, j) => (j === i ? { ...y, [field]: v } : y)) });
  const setFin2 = (i: number, field: string, v: string) =>
    set({ fin2: partner.fin2.map((y, j) => (j === i ? { ...y, [field]: v } : y)) });
  const setFin5 = (i: number, field: string, v: string) =>
    set({ fin5: partner.fin5.map((r, j) => (j === i ? { ...r, [field]: v } : r)) });
  const setExp = (i: number, field: string, v: string) =>
    set({ exp: partner.exp.map((r, j) => (j === i ? { ...r, [field]: v } : r)) });
  const setRun = (i: number, field: string, v: string | boolean) =>
    set({ running: partner.running.map((r, j) => (j === i ? { ...r, [field]: v } : r)) });
  const setLit = (i: number, field: string, v: string) =>
    set({ lit: partner.lit.map((r, j) => (j === i ? { ...r, [field]: v } : r)) });

  return (
    <div className="rounded-2xl border-2 border-slate-700 bg-slate-900/60 p-4 space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <p className="font-bold text-slate-100">{np ? `पार्टनर ${index + 1}` : `Partner ${index + 1}`}: {partner.name || (np ? "(नाम लेख्नुहोस्)" : "(enter name)")}</p>
        <div className="flex flex-wrap gap-1.5">
          {passBadge(calc.netWorthPass, np ? "FIN-1 खुद सम्पत्ति पुग्यो" : "FIN-1 NW PASS", np ? "FIN-1 खुद सम्पत्ति अपुग" : "FIN-1 NW FAIL")}
          {passBadge(calc.runningPass, np ? "ELI-3 पुग्यो" : "ELI-3 PASS", np ? "ELI-3 अयोग्य" : "ELI-3 DISQUALIFIED")}
          {passBadge(calc.litPass, np ? "LIT-1 पुग्यो" : "LIT-1 PASS", np ? "LIT-1 अपुग" : "LIT-1 FAIL")}
          {passBadge(calc.expRatePass, np ? "EXP दर पुग्यो" : "EXP RATE PASS", np ? "EXP दर अपुग" : "EXP RATE FAIL")}
        </div>
      </div>
      <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
        {txt(partner.name, (v) => set({ name: v }), np ? "पार्टनर / फर्मको नाम" : "Partner / Firm Name", "e.g. Himalayan Construction Pvt. Ltd.")}
        {money(partner.share, (v) => set({ share: v }), np ? "JV सेयर % (ELI-2)" : "JV Share % (ELI-2)")}
        {money(partner.aOverride, (v) => set({ aOverride: v }), np ? "A म्यानुअल (खाली = AACT)" : "A Override (blank = AACT)")}
      </div>

      {/* FIN-1 */}
      <div>
        <p className="text-sm font-semibold text-slate-200 mb-1">{np ? "FIN-1 — विगतको आर्थिक विवरण (३–५ वर्ष) · खुद सम्पत्ति = सम्पत्ति − दायित्व" : "FIN-1 — Historical Financial Performance (3–5 years) · Net Worth = Assets − Liabilities"}</p>
        <div className="overflow-x-auto">
          <table className="w-full text-xs border-collapse min-w-[900px]">
            <thead><tr className={tableHeaderCls}>
              <th className="py-1 pr-2">{np ? "आर्थिक वर्ष" : "Fiscal Year"}</th><th className="py-1 pr-2">{np ? "जम्मा सम्पत्ति" : "Total Assets"}</th><th className="py-1 pr-2">{np ? "जम्मा दायित्व" : "Total Liabilities"}</th>
              <th className="py-1 pr-2">{np ? "खुद सम्पत्ति (आफैं)" : "Net Worth (auto)"}</th><th className="py-1 pr-2">{np ? "चालु सम्पत्ति" : "Current Assets"}</th><th className="py-1 pr-2">{np ? "चालु दायित्व" : "Current Liabilities"}</th>
              <th className="py-1 pr-2">{np ? "जम्मा आम्दानी" : "Total Revenues"}</th><th className="py-1 pr-2">{np ? "करअघि नाफा" : "Profit Before Tax"}</th><th className="py-1 pr-2">{np ? "करपछि नाफा" : "Profit After Tax"}</th>
            </tr></thead>
            <tbody>
              {partner.fin1.map((y, i) => {
                const nw = parseMoney(y.totalAssets) - parseMoney(y.totalLiabilities);
                return (
                  <tr key={i} className={tableRowCls}>
                    <td className={tableCellCls}><Input className={cn(inputCls, "h-7 text-xs")} value={y.fy} onChange={(e) => setFin1(i, "fy", e.target.value)} /></td>
                    <td className={tableCellCls}>{money(y.totalAssets, (v) => setFin1(i, "totalAssets", v), "")}</td>
                    <td className={tableCellCls}>{money(y.totalLiabilities, (v) => setFin1(i, "totalLiabilities", v), "")}</td>
                    <td className={cn(tableCellCls, "font-mono font-semibold", nw > 0 ? "text-emerald-400" : "text-red-400")}>{fmt(nw)}</td>
                    <td className={tableCellCls}>{money(y.currentAssets, (v) => setFin1(i, "currentAssets", v), "")}</td>
                    <td className={tableCellCls}>{money(y.currentLiabilities, (v) => setFin1(i, "currentLiabilities", v), "")}</td>
                    <td className={tableCellCls}>{money(y.totalRevenues, (v) => setFin1(i, "totalRevenues", v), "")}</td>
                    <td className={tableCellCls}>{money(y.profitBeforeTax, (v) => setFin1(i, "profitBeforeTax", v), "")}</td>
                    <td className={tableCellCls}>{money(y.profitAfterTax, (v) => setFin1(i, "profitAfterTax", v), "")}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
        <p className="text-xs mt-1">{np ? <>पछिल्लो वर्षको खुद सम्पत्ति: <strong className={calc.netWorthPass ? "text-emerald-400" : "text-red-400"}>रु. {fmt(calc.netWorthLatest)}</strong> — ० भन्दा बढी हुनुपर्छ {passBadge(calc.netWorthPass, "पुग्यो", "अपुग")}</> : <>Latest Year Net Worth: <strong className={calc.netWorthPass ? "text-emerald-400" : "text-red-400"}>NRs. {fmt(calc.netWorthLatest)}</strong> — must be &gt; 0 {passBadge(calc.netWorthPass)}</>}</p>
      </div>

      {/* FIN-2 */}
      <div>
        <p className="text-sm font-semibold text-slate-200 mb-1">{np ? `औसत वार्षिक कारोबार (AACT) — FIN-2 · १० वर्षको कारोबार · उत्कृष्ट ${bestK} वर्ष` : `FIN-2 — 10-Year Turnover (VAT-exclusive × NRB WPI Factor) · Best ${bestK} years`}</p>
        <HelperText np={EQC_HELPERS.aactNp} en={EQC_HELPERS.aactEn} />
        <div className="grid grid-cols-2 md:grid-cols-5 gap-2">
          {partner.fin2.map((y, i) => (
            <div key={i} className="rounded-lg border border-slate-700 bg-slate-800/60 p-2 space-y-1">
              <Input className={cn(inputCls, "h-7 text-xs font-semibold")} value={y.fy} onChange={(e) => setFin2(i, "fy", e.target.value)} />
              {money(y.turnover, (v) => setFin2(i, "turnover", v), np ? "कारोबार (रु.)" : "Turnover (NRs.)")}
              <div className="space-y-1"><Label className="text-xs text-slate-300">{np ? "NRB सूचकांक" : "NRB Factor"}</Label>
                <Input type="number" step="0.01" className={cn(inputCls, "h-7 text-xs text-right")} value={y.factor} onChange={(e) => setFin2(i, "factor", e.target.value)} /></div>
              <p className="text-[11px] text-slate-400">{np ? "समायोजित:" : "Escalated:"} <span className="font-mono font-medium text-slate-200">{fmt(calc.escalated[i] || 0)}</span></p>
            </div>
          ))}
        </div>
        <p className="text-xs mt-1">{np ? <>AACT (उत्कृष्ट {bestK}): <strong>रु. {fmt(calc.aact)}</strong></> : <>AACT (Best {bestK}): <strong>NRs. {fmt(calc.aact)}</strong></>}</p>
      </div>

      {/* FIN-3 */}
      <div>
        <p className="text-sm font-semibold text-slate-200 mb-1">{np ? "नगद प्रवाह / बैंक क्रेडिट (Cash Flow - FIN-3)" : "FIN-3 — Financial Resources (excl. advance payments)"}</p>
        <div className="space-y-1.5 mb-2">
          <HelperText np={EQC_HELPERS.liquidNp} en={EQC_HELPERS.liquidEn} />
          <HelperText np={EQC_HELPERS.unencumberedNp} en={EQC_HELPERS.unencumberedEn} />
        </div>
        <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
          {money(partner.fin3.liquidAssets, (v) => set({ fin3: { ...partner.fin3, liquidAssets: v } }), np ? "नगद मौज्दात (Liquid Assets)" : "Liquid Assets (NRs.)")}
          {money(partner.fin3.unencumberedRealAssets, (v) => set({ fin3: { ...partner.fin3, unencumberedRealAssets: v } }), np ? "धितो नराखिएको सम्पत्ति (Unencumbered Real Assets)" : "Unencumbered Real Assets (NRs.)")}
          {money(partner.fin3.lineOfCredit, (v) => set({ fin3: { ...partner.fin3, lineOfCredit: v } }), np ? "बैंक ऋण सीमा (Line of Credit)" : "Line of Credit (NRs.)")}
        </div>
        <p className="text-xs mt-1">{np ? <>FIN-3 जम्मा: <strong>रु. {fmt(calc.fin3Total)}</strong></> : <>FIN-3 Total: <strong>NRs. {fmt(calc.fin3Total)}</strong></>}</p>
      </div>

      {/* FIN-5 */}
      <div>
        <div className="flex items-center justify-between mb-1">
          <p className="text-sm font-semibold text-slate-200">{np ? "बोलपत्र क्षमता (Bid Capacity) — FIN-5 · बाँकी काम (B)" : "FIN-5 — Outstanding Works (B) · effective f = 12 if f < 12 or period run out"}</p>
          <Button type="button" variant="outline" size="sm" onClick={() => set({ fin5: [...partner.fin5, { contractName: "", contractor: "", employerContact: "", sharePct: "", contractAmountM: "", contractDate: "", durationMonths: "", outstandingM: "", remainingMonths: "" }] })}><Plus className="w-3 h-3 mr-1" /> {np ? "FIN-5 पङ्क्ति थप्नुहोस्" : "Add FIN-5 Row"}</Button>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-xs border-collapse min-w-[1000px]">
            <thead><tr className={tableHeaderCls}>
              <th className="py-1 pr-2">{np ? "ठेक्काको नाम" : "Contract Name"}</th><th className="py-1 pr-2">{np ? "ठेकेदार" : "Contractor"}</th><th className="py-1 pr-2">{np ? "नियोक्ता सम्पर्क" : "Employer Contact"}</th>
              <th className="py-1 pr-2">{np ? "सेयर % (a)" : "Share % (a)"}</th><th className="py-1 pr-2">{np ? "रकम M (b)" : "Amount M (b)"}</th><th className="py-1 pr-2">{np ? "मिति (c)" : "Date (c)"}</th>
              <th className="py-1 pr-2">{np ? "अवधि (d)" : "Duration (d)"}</th><th className="py-1 pr-2">{np ? "बाँकी रकम M (e)" : "Outstanding M (e)"}</th><th className="py-1 pr-2">{np ? "बाँकी महिना (f)" : "Remaining (f)"}</th><th className="py-1 pr-2">{np ? "B मा योगदान" : "B Contribution"}</th><th></th>
            </tr></thead>
            <tbody>
              {partner.fin5.map((r, i) => (
                <tr key={i} className={tableRowCls}>
                  <td className={tableCellCls}><Input className={cn(inputCls, "h-7 text-xs")} value={r.contractName} onChange={(e) => setFin5(i, "contractName", e.target.value)} /></td>
                  <td className={tableCellCls}><Input className={cn(inputCls, "h-7 text-xs")} value={r.contractor} onChange={(e) => setFin5(i, "contractor", e.target.value)} /></td>
                  <td className={tableCellCls}><Input className={cn(inputCls, "h-7 text-xs")} value={r.employerContact} onChange={(e) => setFin5(i, "employerContact", e.target.value)} /></td>
                  <td className={tableCellCls}>{money(r.sharePct, (v) => setFin5(i, "sharePct", v), "")}</td>
                  <td className={tableCellCls}>{money(r.contractAmountM, (v) => setFin5(i, "contractAmountM", v), "")}</td>
                  <td className={tableCellCls}><Input type="date" className={cn(inputCls, "h-7 text-xs")} value={r.contractDate} onChange={(e) => setFin5(i, "contractDate", e.target.value)} /></td>
                  <td className={tableCellCls}>{money(r.durationMonths, (v) => setFin5(i, "durationMonths", v), "")}</td>
                  <td className={tableCellCls}>{money(r.outstandingM, (v) => setFin5(i, "outstandingM", v), "")}</td>
                  <td className={tableCellCls}>{money(r.remainingMonths, (v) => setFin5(i, "remainingMonths", v), "")}</td>
                  <td className={cn(tableCellCls, "font-mono")}>{fmt(fin5EffectiveB(r, settings.invitationDate))}</td>
                  <td className={tableCellCls}><Button type="button" variant="ghost" size="sm" onClick={() => set({ fin5: partner.fin5.filter((_, j) => j !== i) })}><Trash2 className="w-3 h-3" /></Button></td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <p className="text-xs mt-1">{np ? <>B = <strong>रु. {fmt(calc.fin5B)}</strong> · A = रु. {fmt(calc.aValue)} · बोलपत्र क्षमता = <strong>रु. {fmt(calc.bidCapacity)}</strong> ({settings.bidCapacityFormula === "AN15-B" ? "(A×N×1.5)−B" : "(5×A)−B"})</> : <>B = <strong>NRs. {fmt(calc.fin5B)}</strong> · A = NRs. {fmt(calc.aValue)} · Bid Capacity = <strong>NRs. {fmt(calc.bidCapacity)}</strong> ({settings.bidCapacityFormula === "AN15-B" ? "(A×N×1.5)−B" : "(5×A)−B"})</>}</p>
        <HelperText np={EQC_HELPERS.bidCapacityNp} en={EQC_HELPERS.bidCapacityEn} />
      </div>

      {/* EXP */}
      <div>
        <div className="flex items-center justify-between mb-1">
          <p className="text-sm font-semibold text-slate-200">{np ? "समान प्रकृतिको कामको अनुभव (Specific Experience - EXP-1)" : "EXP-1 / EXP-2(a)/(b) — Completed Contracts (last 10 years)"}</p>
          <Button type="button" variant="outline" size="sm" onClick={() => set({ exp: [...partner.exp, { contractName: "", employer: "", completionDate: "", totalAmountExclVat: "", participationPct: "100", escalationFactor: "1.0", keyActivity: "", requiredRate: "", achievedRate: "", status: "Completed" }] })}><Plus className="w-3 h-3 mr-1" /> {np ? "अनुभव पङ्क्ति थप्नुहोस्" : "Add EXP Row"}</Button>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-xs border-collapse min-w-[1000px]">
            <thead><tr className={tableHeaderCls}>
              <th className="py-1 pr-2">{np ? "ठेक्काको नाम" : "Contract Name"}</th><th className="py-1 pr-2">{np ? "नियोक्ता" : "Employer"}</th><th className="py-1 pr-2">{np ? "सम्पन्न मिति" : "Completion"}</th>
              <th className="py-1 pr-2">{np ? "VAT बाहेक जम्मा रकम" : "Total Amount excl. VAT"}</th><th className="py-1 pr-2">{np ? "सहभागिता %" : "Participation %"}</th><th className="py-1 pr-2">{np ? "NRB सूचकांक" : "NRB Factor"}</th>
              <th className="py-1 pr-2">{np ? "मुख्य काम (Key Activity)" : "Key Activity"}</th><th className="py-1 pr-2">{np ? "चाहिने दर" : "Required Rate"}</th><th className="py-1 pr-2">{np ? "पुगेको दर" : "Achieved Rate"}</th><th className="py-1 pr-2">{np ? "८०% जाँच" : "80% Check"}</th><th></th>
            </tr></thead>
            <tbody>
              {partner.exp.map((r, i) => {
                const ok = parseMoney(r.requiredRate) <= 0 || parseMoney(r.achievedRate) >= 0.8 * parseMoney(r.requiredRate);
                return (
                  <tr key={i} className={tableRowCls}>
                    <td className={tableCellCls}><Input className={cn(inputCls, "h-7 text-xs")} value={r.contractName} onChange={(e) => setExp(i, "contractName", e.target.value)} /></td>
                    <td className={tableCellCls}><Input className={cn(inputCls, "h-7 text-xs")} value={r.employer} onChange={(e) => setExp(i, "employer", e.target.value)} /></td>
                    <td className={tableCellCls}><Input type="date" className={cn(inputCls, "h-7 text-xs")} value={r.completionDate} onChange={(e) => setExp(i, "completionDate", e.target.value)} /></td>
                    <td className={tableCellCls}>{money(r.totalAmountExclVat, (v) => setExp(i, "totalAmountExclVat", v), "")}</td>
                    <td className={tableCellCls}>{money(r.participationPct, (v) => setExp(i, "participationPct", v), "")}</td>
                    <td className={tableCellCls}><Input type="number" step="0.01" className={cn(inputCls, "h-7 text-xs text-right")} value={r.escalationFactor} onChange={(e) => setExp(i, "escalationFactor", e.target.value)} /></td>
                    <td className={tableCellCls}><Input className={cn(inputCls, "h-7 text-xs")} value={r.keyActivity} onChange={(e) => setExp(i, "keyActivity", e.target.value)} placeholder={np ? "जस्तै माटो काम cum/वर्ष" : "e.g. Earthwork cum/yr"} /></td>
                    <td className={tableCellCls}>{money(r.requiredRate, (v) => setExp(i, "requiredRate", v), "")}</td>
                    <td className={tableCellCls}>{money(r.achievedRate, (v) => setExp(i, "achievedRate", v), "")}</td>
                    <td className={tableCellCls}>{ok ? <Badge className={passBadgeCls}>{np ? "पुग्यो >=८०%" : "PASS >=80%"}</Badge> : <Badge className={failBadgeCls}>{np ? "अपुग <८०%" : "FAIL <80%"}</Badge>}</td>
                    <td className={tableCellCls}><Button type="button" variant="ghost" size="sm" onClick={() => set({ exp: partner.exp.filter((_, j) => j !== i) })}><Trash2 className="w-3 h-3" /></Button></td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
        <p className="text-xs mt-1">{np ? <>सबैभन्दा राम्रो एकल अनुभव (समायोजित): <strong>रु. {fmt(calc.expBestEscalated)}</strong> · हरेकको राम्रो: रु. {fmt(calc.expEachBestEscalated)}</> : <>Best Single (escalated, participation-adjusted): <strong>NRs. {fmt(calc.expBestEscalated)}</strong> · Each-Best: NRs. {fmt(calc.expEachBestEscalated)}</>}</p>
      </div>

      {/* ELI-3 Running */}
      <div>
        <div className="flex items-center justify-between mb-1">
          <p className="text-sm font-semibold text-slate-200">{np ? "चलिरहेका सरकारी ठेक्का (ELI-3)" : "ELI-3 — Running Contracts (exclude pre-2078-12-03, Rule 117 approved, DP-funded)"}</p>
          <Button type="button" variant="outline" size="sm" onClick={() => set({ running: [...partner.running, { officeName: "", contractId: "", sourceFund: "GoN", loaDate: "", status: "Running", takingOverDate: "", rule117Approved: false }] })}><Plus className="w-3 h-3 mr-1" /> {np ? "चलिरहेको ठेक्का थप्नुहोस्" : "Add Running Contract"}</Button>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-xs border-collapse min-w-[1000px]">
            <thead><tr className={tableHeaderCls}>
              <th className="py-1 pr-2">{np ? "कार्यालयको नाम" : "Office Name"}</th><th className="py-1 pr-2">{np ? "ठेक्का ID" : "Contract ID"}</th><th className="py-1 pr-2">{np ? "कोषको स्रोत" : "Source of Fund"}</th>
              <th className="py-1 pr-2">{np ? "LoA मिति" : "LoA Date"}</th><th className="py-1 pr-2">{np ? "स्थिति" : "Status"}</th><th className="py-1 pr-2">{np ? "बुझाइ मिति" : "Taking-Over Date"}</th>
              <th className="py-1 pr-2">{np ? "Rule 117 स्वीकृत" : "Rule 117 Approved"}</th><th className="py-1 pr-2">{np ? "गणना हुन्छ?" : "Counted?"}</th><th></th>
            </tr></thead>
            <tbody>
              {partner.running.map((r, i) => {
                const excluded = r.sourceFund === "DP" || r.rule117Approved || (r.loaDate !== "" && r.loaDate < "2022-03-17") || r.status === "Substantially completed";
                return (
                  <tr key={i} className={tableRowCls}>
                    <td className={tableCellCls}><Input className={cn(inputCls, "h-7 text-xs")} value={r.officeName} onChange={(e) => setRun(i, "officeName", e.target.value)} /></td>
                    <td className={tableCellCls}><Input className={cn(inputCls, "h-7 text-xs")} value={r.contractId} onChange={(e) => setRun(i, "contractId", e.target.value)} /></td>
                    <td className={tableCellCls}>
                      <Select value={r.sourceFund} onValueChange={(v) => setRun(i, "sourceFund", v)}>
                        <SelectTrigger className={selectTriggerCls}><SelectValue /></SelectTrigger>
                        <SelectContent><SelectItem value="GoN">GoN</SelectItem><SelectItem value="DP">DP (Foreign)</SelectItem><SelectItem value="PE">PE</SelectItem></SelectContent>
                      </Select>
                    </td>
                    <td className={tableCellCls}><Input type="date" className={cn(inputCls, "h-7 text-xs")} value={r.loaDate} onChange={(e) => setRun(i, "loaDate", e.target.value)} /></td>
                    <td className={tableCellCls}>
                      <Select value={r.status} onValueChange={(v) => setRun(i, "status", v)}>
                        <SelectTrigger className={cn(selectTriggerCls, "w-[150px]")}><SelectValue /></SelectTrigger>
                        <SelectContent><SelectItem value="Yet to sign">{np ? "सम्झौता हुन बाँकी" : "Yet to sign"}</SelectItem><SelectItem value="Running">{np ? "चलिरहेको" : "Running"}</SelectItem><SelectItem value="Substantially completed">{np ? "धेरैजसो सम्पन्न" : "Substantially completed"}</SelectItem></SelectContent>
                      </Select>
                    </td>
                    <td className={tableCellCls}><Input type="date" className={cn(inputCls, "h-7 text-xs")} value={r.takingOverDate} onChange={(e) => setRun(i, "takingOverDate", e.target.value)} /></td>
                    <td className={tableCellCls}>
                      <label className="flex items-center gap-1 text-xs cursor-pointer text-slate-300">
                        <input type="checkbox" checked={r.rule117Approved} onChange={(e) => setRun(i, "rule117Approved", e.target.checked)} className="h-3.5 w-3.5 accent-emerald-500" /> {np ? "स्वीकृत" : "Approved"}
                      </label>
                    </td>
                    <td className={tableCellCls}>{excluded ? <Badge variant="outline" className={badgeInactiveCls}>{np ? "गणना हुँदैन" : "EXCLUDED"}</Badge> : <Badge className={badgeActiveCls}>{np ? "गणना हुन्छ" : "ACTIVE"}</Badge>}</td>
                    <td className={tableCellCls}><Button type="button" variant="ghost" size="sm" onClick={() => set({ running: partner.running.filter((_, j) => j !== i) })}><Trash2 className="w-3 h-3" /></Button></td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
        <p className={cn("text-xs mt-1 font-semibold", calc.runningPass ? "text-emerald-400" : "text-red-400")}>
          {np ? <>चलिरहेको सरकारी ठेक्का: {calc.activeRunning} — {calc.runningPass ? "पुग्यो (< ५)" : "अयोग्य (≥ ५)"}</> : <>Active GoN Running: {calc.activeRunning} — {calc.runningPass ? "PASS (< 5)" : "DISQUALIFIED (>= 5)"}</>}
        </p>
        <HelperText np={EQC_HELPERS.runningNp} en={EQC_HELPERS.runningEn} />
      </div>

      {/* LIT-1 */}
      <div>
        <div className="flex items-center justify-between mb-1">
          <p className="text-sm font-semibold text-slate-200">{np ? "LIT-1 — बाँकी मुद्दा (Pending Litigation)" : "LIT-1 — Pending Litigation"}</p>
          <Button type="button" variant="outline" size="sm" onClick={() => set({ lit: [...partner.lit, { caseRef: "", description: "", claimAmount: "", status: "Pending" }] })}><Plus className="w-3 h-3 mr-1" /> {np ? "मुद्दा थप्नुहोस्" : "Add Litigation"}</Button>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-xs border-collapse min-w-[700px]">
            <thead><tr className={tableHeaderCls}>
              <th className="py-1 pr-2">{np ? "मुद्दा नं." : "Case Ref"}</th><th className="py-1 pr-2">{np ? "विवरण" : "Description"}</th><th className="py-1 pr-2">{np ? "दाबी रकम (रु.)" : "Claim Amount (NRs.)"}</th><th className="py-1 pr-2">{np ? "स्थिति" : "Status"}</th><th></th>
            </tr></thead>
            <tbody>
              {partner.lit.map((r, i) => (
                <tr key={i} className={tableRowCls}>
                  <td className={tableCellCls}><Input className={cn(inputCls, "h-7 text-xs")} value={r.caseRef} onChange={(e) => setLit(i, "caseRef", e.target.value)} /></td>
                  <td className={tableCellCls}><Input className={cn(inputCls, "h-7 text-xs")} value={r.description} onChange={(e) => setLit(i, "description", e.target.value)} /></td>
                  <td className={tableCellCls}>{money(r.claimAmount, (v) => setLit(i, "claimAmount", v), "")}</td>
                  <td className={tableCellCls}>
                    <Select value={r.status} onValueChange={(v) => setLit(i, "status", v)}>
                      <SelectTrigger className={cn(selectTriggerCls, "w-[130px]")}><SelectValue /></SelectTrigger>
                      <SelectContent><SelectItem value="Pending">{np ? "बाँकी" : "Pending"}</SelectItem><SelectItem value="Decided">{np ? "फैसला भएको" : "Decided"}</SelectItem><SelectItem value="Settled">{np ? "मिलिसकेको" : "Settled"}</SelectItem></SelectContent>
                    </Select>
                  </td>
                  <td className={tableCellCls}><Button type="button" variant="ghost" size="sm" onClick={() => set({ lit: partner.lit.filter((_, j) => j !== i) })}><Trash2 className="w-3 h-3" /></Button></td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <p className="text-xs mt-1">{np ? <>जम्मा बाँकी दाबी: <strong>रु. {fmt(calc.litTotal)}</strong> · खुद सम्पत्तिको %: <strong className={calc.litPass ? "text-emerald-400" : "text-red-400"}>{calc.litPct.toFixed(2)}%</strong> (सीमा {settings.litThresholdPct || "50"}%) {passBadge(calc.litPass, "पुग्यो", "अपुग")}</> : <>Total Pending: <strong>NRs. {fmt(calc.litTotal)}</strong> · Pending % of Net Worth: <strong className={calc.litPass ? "text-emerald-400" : "text-red-400"}>{calc.litPct.toFixed(2)}%</strong> (threshold {settings.litThresholdPct || "50"}%) {passBadge(calc.litPass)}</>}</p>
      </div>
    </div>
  );
}