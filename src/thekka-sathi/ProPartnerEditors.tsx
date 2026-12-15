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
import { DEFAULT_EQC_SETTINGS } from "./types";
import { EQC_HELPERS, HelperText, useUiLang } from "./i18n";

function money(v: string, onChange: (x: string) => void, label: string, ph = "0") {
  return (
    <div className="space-y-1">
      <Label className="text-xs">{label}</Label>
      <Input type="text" value={v} onChange={(e) => onChange(e.target.value.replace(/[^0-9.]/g, ""))} className="text-right h-8 text-sm" placeholder={ph} />
    </div>
  );
}
function txt(v: string, onChange: (x: string) => void, label: string, ph = "") {
  return (
    <div className="space-y-1">
      <Label className="text-xs">{label}</Label>
      <Input value={v} onChange={(e) => onChange(e.target.value)} className="h-8 text-sm" placeholder={ph} />
    </div>
  );
}
function passBadge(pass: boolean, passText = "PASS", failText = "FAIL") {
  return pass ? <Badge variant="success">{passText}</Badge> : <Badge variant="destructive">{failText}</Badge>;
}

interface EditorProps {
  partner: PartnerEqc;
  onChange: (p: PartnerEqc) => void;
  settings?: EqcSettings;
}

export function PartnerFinEditor({ partner, onChange, settings = DEFAULT_EQC_SETTINGS }: EditorProps) {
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

  return (
    <div className="space-y-5">
      <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
        {txt(partner.name, (v) => set({ name: v }), "Partner / Firm Name", "e.g. Himalayan Construction Pvt. Ltd.")}
        {money(partner.share, (v) => set({ share: v }), "JV Share % (ELI-2)")}
        {money(partner.aOverride, (v) => set({ aOverride: v }), "A Override (blank = AACT)")}
      </div>

      {/* FIN-1 */}
      <div>
        <p className="text-sm font-semibold text-slate-900 mb-1">FIN-1 — Historical Financial Performance (3–5 years) · Net Worth = Assets − Liabilities</p>
        <div className="overflow-x-auto">
          <table className="w-full text-xs border-collapse min-w-[900px]">
            <thead><tr className="text-left text-slate-500 border-b">
              <th className="py-1 pr-2">Fiscal Year</th><th className="py-1 pr-2">Total Assets</th><th className="py-1 pr-2">Total Liabilities</th>
              <th className="py-1 pr-2">Net Worth (auto)</th><th className="py-1 pr-2">Current Assets</th><th className="py-1 pr-2">Current Liabilities</th>
              <th className="py-1 pr-2">Total Revenues</th><th className="py-1 pr-2">Profit Before Tax</th><th className="py-1 pr-2">Profit After Tax</th>
            </tr></thead>
            <tbody>
              {partner.fin1.map((y, i) => {
                const nw = parseMoney(y.totalAssets) - parseMoney(y.totalLiabilities);
                return (
                  <tr key={i} className="border-b border-slate-100">
                    <td className="py-1 pr-2"><Input className="h-7 text-xs" value={y.fy} onChange={(e) => setFin1(i, "fy", e.target.value)} /></td>
                    <td className="py-1 pr-2">{money(y.totalAssets, (v) => setFin1(i, "totalAssets", v), "")}</td>
                    <td className="py-1 pr-2">{money(y.totalLiabilities, (v) => setFin1(i, "totalLiabilities", v), "")}</td>
                    <td className={cn("py-1 pr-2 font-mono font-semibold", nw > 0 ? "text-emerald-700" : "text-red-700")}>{fmt(nw)}</td>
                    <td className="py-1 pr-2">{money(y.currentAssets, (v) => setFin1(i, "currentAssets", v), "")}</td>
                    <td className="py-1 pr-2">{money(y.currentLiabilities, (v) => setFin1(i, "currentLiabilities", v), "")}</td>
                    <td className="py-1 pr-2">{money(y.totalRevenues, (v) => setFin1(i, "totalRevenues", v), "")}</td>
                    <td className="py-1 pr-2">{money(y.profitBeforeTax, (v) => setFin1(i, "profitBeforeTax", v), "")}</td>
                    <td className="py-1">{money(y.profitAfterTax, (v) => setFin1(i, "profitAfterTax", v), "")}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
        <p className="text-xs mt-1">Latest Year Net Worth: <strong className={calc.netWorthPass ? "text-emerald-700" : "text-red-700"}>NRs. {fmt(calc.netWorthLatest)}</strong> — must be &gt; 0 {passBadge(calc.netWorthPass)}</p>
      </div>

      {/* FIN-2 */}
      <div>
        <p className="text-sm font-semibold text-slate-900 mb-1">{np ? `औसत वार्षिक कारोबार (AACT) — FIN-2 · १० वर्षको कारोबार · उत्कृष्ट ${bestK} वर्ष` : `FIN-2 — 10-Year Turnover (VAT-exclusive × NRB WPI Factor) · Best ${bestK} years`}</p>
        <HelperText np={EQC_HELPERS.aactNp} en={EQC_HELPERS.aactEn} />
        <div className="grid grid-cols-2 md:grid-cols-5 gap-2">
          {partner.fin2.map((y, i) => (
            <div key={i} className="rounded-lg border border-slate-200 p-2 space-y-1">
              <Input className="h-7 text-xs font-semibold" value={y.fy} onChange={(e) => setFin2(i, "fy", e.target.value)} />
              {money(y.turnover, (v) => setFin2(i, "turnover", v), "Turnover (NRs.)")}
              <div className="space-y-1"><Label className="text-xs">NRB Factor</Label>
                <Input type="number" step="0.01" className="h-7 text-xs text-right" value={y.factor} onChange={(e) => setFin2(i, "factor", e.target.value)} /></div>
              <p className="text-[11px] text-slate-500">Escalated: <span className="font-mono font-medium text-slate-900">{fmt(calc.escalated[i] || 0)}</span></p>
            </div>
          ))}
        </div>
        <p className="text-xs mt-1">AACT (Best {bestK}): <strong>NRs. {fmt(calc.aact)}</strong></p>
      </div>

      {/* FIN-3 */}
      <div>
        <p className="text-sm font-semibold text-slate-900 mb-1">{np ? "नगद प्रवाह / बैंक क्रेडिट (Cash Flow - FIN-3)" : "FIN-3 — Financial Resources (excl. advance payments)"}</p>
        <div className="space-y-1.5 mb-2">
          <HelperText np={EQC_HELPERS.liquidNp} en={EQC_HELPERS.liquidEn} />
          <HelperText np={EQC_HELPERS.unencumberedNp} en={EQC_HELPERS.unencumberedEn} />
        </div>
        <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
          {money(partner.fin3.liquidAssets, (v) => set({ fin3: { ...partner.fin3, liquidAssets: v } }), np ? "नगद मौज्दात (Liquid Assets)" : "Liquid Assets (NRs.)")}
          {money(partner.fin3.unencumberedRealAssets, (v) => set({ fin3: { ...partner.fin3, unencumberedRealAssets: v } }), np ? "धितो नराखिएको सम्पत्ति (Unencumbered Real Assets)" : "Unencumbered Real Assets (NRs.)")}
          {money(partner.fin3.lineOfCredit, (v) => set({ fin3: { ...partner.fin3, lineOfCredit: v } }), np ? "बैंक ऋण सीमा (Line of Credit)" : "Line of Credit (NRs.)")}
        </div>
        <p className="text-xs mt-1">FIN-3 Total: <strong>NRs. {fmt(calc.fin3Total)}</strong></p>
      </div>

      {/* FIN-5 */}
      <div>
        <div className="flex items-center justify-between mb-1">
          <p className="text-sm font-semibold text-slate-900">{np ? "बोलपत्र क्षमता (Bid Capacity) — FIN-5 · बाँकी काम (B)" : "FIN-5 — Outstanding Works (B) · effective f = 12 if f < 12 or period run out"}</p>
          <Button type="button" variant="outline" size="sm" onClick={() => set({ fin5: [...partner.fin5, { contractName: "", contractor: "", employerContact: "", sharePct: "", contractAmountM: "", contractDate: "", durationMonths: "", outstandingM: "", remainingMonths: "" }] })}><Plus className="w-3 h-3 mr-1" /> Add FIN-5 Row</Button>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-xs border-collapse min-w-[1000px]">
            <thead><tr className="text-left text-slate-500 border-b">
              <th className="py-1 pr-2">Contract Name</th><th className="py-1 pr-2">Contractor</th><th className="py-1 pr-2">Employer Contact</th>
              <th className="py-1 pr-2">Share % (a)</th><th className="py-1 pr-2">Amount M (b)</th><th className="py-1 pr-2">Date (c)</th>
              <th className="py-1 pr-2">Duration (d)</th><th className="py-1 pr-2">Outstanding M (e)</th><th className="py-1 pr-2">Remaining (f)</th><th className="py-1 pr-2">B Contribution</th><th></th>
            </tr></thead>
            <tbody>
              {partner.fin5.map((r, i) => (
                <tr key={i} className="border-b border-slate-100">
                  <td className="py-1 pr-2"><Input className="h-7 text-xs" value={r.contractName} onChange={(e) => setFin5(i, "contractName", e.target.value)} /></td>
                  <td className="py-1 pr-2"><Input className="h-7 text-xs" value={r.contractor} onChange={(e) => setFin5(i, "contractor", e.target.value)} /></td>
                  <td className="py-1 pr-2"><Input className="h-7 text-xs" value={r.employerContact} onChange={(e) => setFin5(i, "employerContact", e.target.value)} /></td>
                  <td className="py-1 pr-2">{money(r.sharePct, (v) => setFin5(i, "sharePct", v), "")}</td>
                  <td className="py-1 pr-2">{money(r.contractAmountM, (v) => setFin5(i, "contractAmountM", v), "")}</td>
                  <td className="py-1 pr-2"><Input type="date" className="h-7 text-xs" value={r.contractDate} onChange={(e) => setFin5(i, "contractDate", e.target.value)} /></td>
                  <td className="py-1 pr-2">{money(r.durationMonths, (v) => setFin5(i, "durationMonths", v), "")}</td>
                  <td className="py-1 pr-2">{money(r.outstandingM, (v) => setFin5(i, "outstandingM", v), "")}</td>
                  <td className="py-1 pr-2">{money(r.remainingMonths, (v) => setFin5(i, "remainingMonths", v), "")}</td>
                  <td className="py-1 pr-2 font-mono">{fmt(fin5EffectiveB(r, settings.invitationDate))}</td>
                  <td className="py-1"><Button type="button" variant="ghost" size="sm" onClick={() => set({ fin5: partner.fin5.filter((_, j) => j !== i) })}><Trash2 className="w-3 h-3" /></Button></td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <p className="text-xs mt-1">B = <strong>NRs. {fmt(calc.fin5B)}</strong> · A = NRs. {fmt(calc.aValue)} · Bid Capacity = <strong>NRs. {fmt(calc.bidCapacity)}</strong> ({settings.bidCapacityFormula === "AN15-B" ? "(A×N×1.5)−B" : "(5×A)−B"})</p>
        <HelperText np={EQC_HELPERS.bidCapacityNp} en={EQC_HELPERS.bidCapacityEn} />
      </div>
    </div>
  );
}

export function PartnerExpEditor({ partner, onChange, settings = DEFAULT_EQC_SETTINGS }: EditorProps) {
  const lang = useUiLang();
  const np = lang === "np";
  const bestK = Math.min(10, Math.max(1, parseInt(settings.bestK, 10) || 3));
  const calc = calcPartner(partner, settings, bestK);
  const set = (patch: Partial<PartnerEqc>) => onChange({ ...partner, ...patch });
  const setExp = (i: number, field: string, v: string) =>
    set({ exp: partner.exp.map((r, j) => (j === i ? { ...r, [field]: v } : r)) });

  return (
    <div>
      <div className="flex items-center justify-between mb-1">
        <p className="text-sm font-semibold text-slate-900">{np ? "समान प्रकृतिको कामको अनुभव (Specific Experience - EXP-1)" : "EXP-1 / EXP-2(a)/(b) — Completed Contracts (last 10 years)"}</p>
        <Button type="button" variant="outline" size="sm" onClick={() => set({ exp: [...partner.exp, { contractName: "", employer: "", completionDate: "", totalAmountExclVat: "", participationPct: "100", escalationFactor: "1.0", keyActivity: "", requiredRate: "", achievedRate: "", status: "Completed" }] })}><Plus className="w-3 h-3 mr-1" /> Add EXP Row</Button>
      </div>
      <div className="overflow-x-auto">
        <table className="w-full text-xs border-collapse min-w-[1000px]">
          <thead><tr className="text-left text-slate-500 border-b">
            <th className="py-1 pr-2">Contract Name</th><th className="py-1 pr-2">Employer</th><th className="py-1 pr-2">Completion</th>
            <th className="py-1 pr-2">Total Amount excl. VAT</th><th className="py-1 pr-2">Participation %</th><th className="py-1 pr-2">NRB Factor</th>
            <th className="py-1 pr-2">Key Activity</th><th className="py-1 pr-2">Required Rate</th><th className="py-1 pr-2">Achieved Rate</th><th className="py-1 pr-2">80% Check</th><th></th>
          </tr></thead>
          <tbody>
            {partner.exp.map((r, i) => {
              const ok = parseMoney(r.requiredRate) <= 0 || parseMoney(r.achievedRate) >= 0.8 * parseMoney(r.requiredRate);
              return (
                <tr key={i} className="border-b border-slate-100">
                  <td className="py-1 pr-2"><Input className="h-7 text-xs" value={r.contractName} onChange={(e) => setExp(i, "contractName", e.target.value)} /></td>
                  <td className="py-1 pr-2"><Input className="h-7 text-xs" value={r.employer} onChange={(e) => setExp(i, "employer", e.target.value)} /></td>
                  <td className="py-1 pr-2"><Input type="date" className="h-7 text-xs" value={r.completionDate} onChange={(e) => setExp(i, "completionDate", e.target.value)} /></td>
                  <td className="py-1 pr-2">{money(r.totalAmountExclVat, (v) => setExp(i, "totalAmountExclVat", v), "")}</td>
                  <td className="py-1 pr-2">{money(r.participationPct, (v) => setExp(i, "participationPct", v), "")}</td>
                  <td className="py-1 pr-2"><Input type="number" step="0.01" className="h-7 text-xs text-right" value={r.escalationFactor} onChange={(e) => setExp(i, "escalationFactor", e.target.value)} /></td>
                  <td className="py-1 pr-2"><Input className="h-7 text-xs" value={r.keyActivity} onChange={(e) => setExp(i, "keyActivity", e.target.value)} placeholder="e.g. Earthwork cum/yr" /></td>
                  <td className="py-1 pr-2">{money(r.requiredRate, (v) => setExp(i, "requiredRate", v), "")}</td>
                  <td className="py-1 pr-2">{money(r.achievedRate, (v) => setExp(i, "achievedRate", v), "")}</td>
                  <td className="py-1 pr-2">{ok ? <Badge variant="success">PASS &gt;=80%</Badge> : <Badge variant="destructive">FAIL &lt;80%</Badge>}</td>
                  <td className="py-1"><Button type="button" variant="ghost" size="sm" onClick={() => set({ exp: partner.exp.filter((_, j) => j !== i) })}><Trash2 className="w-3 h-3" /></Button></td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
      <p className="text-xs mt-1">Best Single (escalated, participation-adjusted): <strong>NRs. {fmt(calc.expBestEscalated)}</strong> · Each-Best: NRs. {fmt(calc.expEachBestEscalated)}</p>
    </div>
  );
}

export function PartnerRunningEditor({ partner, onChange, settings = DEFAULT_EQC_SETTINGS }: EditorProps) {
  const lang = useUiLang();
  const np = lang === "np";
  const bestK = Math.min(10, Math.max(1, parseInt(settings.bestK, 10) || 3));
  const calc = calcPartner(partner, settings, bestK);
  const set = (patch: Partial<PartnerEqc>) => onChange({ ...partner, ...patch });
  const setRun = (i: number, field: string, v: string | boolean) =>
    set({ running: partner.running.map((r, j) => (j === i ? { ...r, [field]: v } : r)) });

  return (
    <div>
      <div className="flex items-center justify-between mb-1">
        <p className="text-sm font-semibold text-slate-900">{np ? "चलिरहेका सरकारी ठेक्का (ELI-3)" : "ELI-3 — Running Contracts (exclude pre-2078-12-03, Rule 117 approved, DP-funded)"}</p>
        <Button type="button" variant="outline" size="sm" onClick={() => set({ running: [...partner.running, { officeName: "", contractId: "", sourceFund: "GoN", loaDate: "", status: "Running", takingOverDate: "", rule117Approved: false }] })}><Plus className="w-3 h-3 mr-1" /> Add Running Contract</Button>
      </div>
      <div className="overflow-x-auto">
        <table className="w-full text-xs border-collapse min-w-[1000px]">
          <thead><tr className="text-left text-slate-500 border-b">
            <th className="py-1 pr-2">Office Name</th><th className="py-1 pr-2">Contract ID</th><th className="py-1 pr-2">Source of Fund</th>
            <th className="py-1 pr-2">LoA Date</th><th className="py-1 pr-2">Status</th><th className="py-1 pr-2">Taking-Over Date</th>
            <th className="py-1 pr-2">Rule 117 Approved</th><th className="py-1 pr-2">Counted?</th><th></th>
          </tr></thead>
          <tbody>
            {partner.running.map((r, i) => {
              const excluded = r.sourceFund === "DP" || r.rule117Approved || (r.loaDate !== "" && r.loaDate < "2022-03-17") || r.status === "Substantially completed";
              return (
                <tr key={i} className="border-b border-slate-100">
                  <td className="py-1 pr-2"><Input className="h-7 text-xs" value={r.officeName} onChange={(e) => setRun(i, "officeName", e.target.value)} /></td>
                  <td className="py-1 pr-2"><Input className="h-7 text-xs" value={r.contractId} onChange={(e) => setRun(i, "contractId", e.target.value)} /></td>
                  <td className="py-1 pr-2">
                    <Select value={r.sourceFund} onValueChange={(v) => setRun(i, "sourceFund", v)}>
                      <SelectTrigger className="h-7 text-xs w-[110px]"><SelectValue /></SelectTrigger>
                      <SelectContent><SelectItem value="GoN">GoN</SelectItem><SelectItem value="DP">DP (Foreign)</SelectItem><SelectItem value="PE">PE</SelectItem></SelectContent>
                    </Select>
                  </td>
                  <td className="py-1 pr-2"><Input type="date" className="h-7 text-xs" value={r.loaDate} onChange={(e) => setRun(i, "loaDate", e.target.value)} /></td>
                  <td className="py-1 pr-2">
                    <Select value={r.status} onValueChange={(v) => setRun(i, "status", v)}>
                      <SelectTrigger className="h-7 text-xs w-[150px]"><SelectValue /></SelectTrigger>
                      <SelectContent><SelectItem value="Yet to sign">Yet to sign</SelectItem><SelectItem value="Running">Running</SelectItem><SelectItem value="Substantially completed">Substantially completed</SelectItem></SelectContent>
                    </Select>
                  </td>
                  <td className="py-1 pr-2"><Input type="date" className="h-7 text-xs" value={r.takingOverDate} onChange={(e) => setRun(i, "takingOverDate", e.target.value)} /></td>
                  <td className="py-1 pr-2">
                    <label className="flex items-center gap-1 text-xs cursor-pointer">
                      <input type="checkbox" checked={r.rule117Approved} onChange={(e) => setRun(i, "rule117Approved", e.target.checked)} className="h-3.5 w-3.5 accent-emerald-600" /> Approved
                    </label>
                  </td>
                  <td className="py-1 pr-2">{excluded ? <Badge variant="secondary">EXCLUDED</Badge> : <Badge className="bg-amber-500 text-white">ACTIVE</Badge>}</td>
                  <td className="py-1"><Button type="button" variant="ghost" size="sm" onClick={() => set({ running: partner.running.filter((_, j) => j !== i) })}><Trash2 className="w-3 h-3" /></Button></td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
      <p className={cn("text-xs mt-1 font-semibold", calc.runningPass ? "text-emerald-700" : "text-red-700")}>
        Active GoN Running: {calc.activeRunning} — {calc.runningPass ? "PASS (< 5)" : "DISQUALIFIED (≥ 5)"}
      </p>
      <HelperText np={EQC_HELPERS.runningNp} en={EQC_HELPERS.runningEn} />
    </div>
  );
}

export function PartnerLitEditor({ partner, onChange, settings = DEFAULT_EQC_SETTINGS }: EditorProps) {
  const bestK = Math.min(10, Math.max(1, parseInt(settings.bestK, 10) || 3));
  const calc = calcPartner(partner, settings, bestK);
  const set = (patch: Partial<PartnerEqc>) => onChange({ ...partner, ...patch });
  const setLit = (i: number, field: string, v: string) =>
    set({ lit: partner.lit.map((r, j) => (j === i ? { ...r, [field]: v } : r)) });

  return (
    <div>
      <div className="flex items-center justify-between mb-1">
        <p className="text-sm font-semibold text-slate-900">LIT-1 — Pending Litigation</p>
        <Button type="button" variant="outline" size="sm" onClick={() => set({ lit: [...partner.lit, { caseRef: "", description: "", claimAmount: "", status: "Pending" }] })}><Plus className="w-3 h-3 mr-1" /> Add Litigation</Button>
      </div>
      <div className="overflow-x-auto">
        <table className="w-full text-xs border-collapse min-w-[700px]">
          <thead><tr className="text-left text-slate-500 border-b">
            <th className="py-1 pr-2">Case Ref</th><th className="py-1 pr-2">Description</th><th className="py-1 pr-2">Claim Amount (NRs.)</th><th className="py-1 pr-2">Status</th><th></th>
          </tr></thead>
          <tbody>
            {partner.lit.map((r, i) => (
              <tr key={i} className="border-b border-slate-100">
                <td className="py-1 pr-2"><Input className="h-7 text-xs" value={r.caseRef} onChange={(e) => setLit(i, "caseRef", e.target.value)} /></td>
                <td className="py-1 pr-2"><Input className="h-7 text-xs" value={r.description} onChange={(e) => setLit(i, "description", e.target.value)} /></td>
                <td className="py-1 pr-2">{money(r.claimAmount, (v) => setLit(i, "claimAmount", v), "")}</td>
                <td className="py-1 pr-2">
                  <Select value={r.status} onValueChange={(v) => setLit(i, "status", v)}>
                    <SelectTrigger className="h-7 text-xs w-[130px]"><SelectValue /></SelectTrigger>
                    <SelectContent><SelectItem value="Pending">Pending</SelectItem><SelectItem value="Decided">Decided</SelectItem><SelectItem value="Settled">Settled</SelectItem></SelectContent>
                  </Select>
                </td>
                <td className="py-1"><Button type="button" variant="ghost" size="sm" onClick={() => set({ lit: partner.lit.filter((_, j) => j !== i) })}><Trash2 className="w-3 h-3" /></Button></td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <p className="text-xs mt-1">Total Pending: <strong>NRs. {fmt(calc.litTotal)}</strong> · Pending % of Net Worth: <strong className={calc.litPass ? "text-emerald-700" : "text-red-700"}>{calc.litPct.toFixed(2)}%</strong> (threshold {settings.litThresholdPct || "50"}%) {passBadge(calc.litPass)}</p>
    </div>
  );
}
