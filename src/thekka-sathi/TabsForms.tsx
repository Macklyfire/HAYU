import { FileText, User, ClipboardCheck, Layout, Landmark, Shield, Calculator, Signature, Users, Plus, Trash2, AlertTriangle } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Badge } from "@/components/ui/badge";
import { Separator } from "@/components/ui/separator";
import { cn } from "@/lib/utils";
import { parseMoney, fmt, amountInWords, blankPartner } from "./types";
import type { PartnerEqc, PriceAdjData, PerDetail, EquDetail } from "./types";
import type { ContractorData, BidFormData, BankGuaranteeData, DeclarationData, SiteData, PersonnelRow, EquipmentRow, BoqRow, CommissionRow, EgpChecklistData } from "./state";
import { TIER_LABELS, type ProcurementTier } from "./state";

export interface FormsTabProps {
  contractor: ContractorData;
  setContractor: (u: (p: ContractorData) => ContractorData) => void;
  procurementTier: ProcurementTier;
  isTierA: boolean; isTierB: boolean; isTierC: boolean; isTwoEnvelope: boolean;
  bidForm: BidFormData;
  setBidForm: (u: (p: BidFormData) => BidFormData) => void;
  partners: PartnerEqc[];
  setPartners: (u: (p: PartnerEqc[]) => PartnerEqc[]) => void;
  isJV: boolean;
  declaration: DeclarationData;
  setDeclaration: (u: (p: DeclarationData) => DeclarationData) => void;
  siteData: SiteData;
  setSiteData: (u: (p: SiteData) => SiteData) => void;
  personnel: PersonnelRow[];
  setPersonnel: (u: (p: PersonnelRow[]) => PersonnelRow[]) => void;
  equipment: EquipmentRow[];
  setEquipment: (u: (p: EquipmentRow[]) => EquipmentRow[]) => void;
  perDetails: Record<string, PerDetail>;
  setPerDetails: (u: (p: Record<string, PerDetail>) => Record<string, PerDetail>) => void;
  equDetails: Record<string, EquDetail>;
  setEquDetails: (u: (p: Record<string, EquDetail>) => Record<string, EquDetail>) => void;
  bankGuarantee: BankGuaranteeData;
  setBankGuarantee: (u: (p: BankGuaranteeData) => BankGuaranteeData) => void;
  boqRows: BoqRow[];
  setBoqRows: (u: (p: BoqRow[]) => BoqRow[]) => void;
  boqAdjustPct: string;
  setBoqAdjustPct: (v: string) => void;
  priceAdj: PriceAdjData;
  setPriceAdj: (u: (p: PriceAdjData) => PriceAdjData) => void;
  commissions: CommissionRow[];
  setCommissions: (u: (p: CommissionRow[]) => CommissionRow[]) => void;
  egp: EgpChecklistData;
  setEgp: (u: (p: EgpChecklistData) => EgpChecklistData) => void;
  authorizedRepName: string;
  authorizedRepDesignation: string;
  belowPct: number;
  isLowBidDisqualified: boolean;
  boqTotal: number;
  boqAdjustedTotal: number;
  performanceSecurityCalc: number;
  bidSecurityCalc: number;
  bidSecurityRate: number;
  frontLoadingAdditional: number;
  bidSecurityValidityPass: boolean;
  minBidSecurityValidity: number;
  bidSecurityValidityDaysNum: number;
  bgPass: boolean;
  bgValidityOk: boolean;
  saturationPass: boolean;
  runningContractsNum: number;
  jvShareTotal: number;
  jvShareValid: boolean;
  quotedBidNum: number;
  estimatedCostNum: number;
}

export function FormsTab(props: FormsTabProps) {
  const {
    contractor, setContractor, procurementTier, isTierA, isTierB, isTierC, isTwoEnvelope,
    bidForm, setBidForm, partners, setPartners, isJV, declaration, setDeclaration,
    siteData, setSiteData, personnel, setPersonnel, equipment, setEquipment,
    perDetails, setPerDetails, equDetails, setEquDetails,
    bankGuarantee, setBankGuarantee, boqRows, setBoqRows, boqAdjustPct, setBoqAdjustPct,
    priceAdj, setPriceAdj, commissions, setCommissions, egp, setEgp,
    authorizedRepName, authorizedRepDesignation, belowPct, isLowBidDisqualified,
    boqTotal, boqAdjustedTotal, performanceSecurityCalc, bidSecurityCalc, bidSecurityRate,
    frontLoadingAdditional, bidSecurityValidityPass, minBidSecurityValidity, bidSecurityValidityDaysNum,
    bgPass, bgValidityOk, saturationPass, runningContractsNum, jvShareTotal, jvShareValid,
    quotedBidNum, estimatedCostNum,
  } = props;
  const setC = (patch: Partial<ContractorData>) => setContractor((p) => ({ ...p, ...patch }));
  const setB = (patch: Partial<BidFormData>) => setBidForm((p) => ({ ...p, ...patch }));
  const setEgpReady = (field: keyof EgpChecklistData, v: boolean) => setEgp((p) => ({ ...p, [field]: v }));
  const boqAdjustNum = parseFloat(boqAdjustPct) || 0;
  const paTotal = (parseFloat(priceAdj.nonAdjustable) || 0) + (parseFloat(priceAdj.labor) || 0) + (parseFloat(priceAdj.materials) || 0) + (parseFloat(priceAdj.equipment) || 0);
  const paPass = Math.abs(paTotal - 1) < 0.0001;

  const setPer = (idx: number, field: keyof PerDetail, v: string) =>
    setPerDetails((prev) => ({ ...prev, [String(idx)]: { ...(prev[String(idx)] || { dob: "", citizenshipNo: "", fatherName: "", address: "", education: "", employmentHistory: "", training: "", languages: "" }), [field]: v } }));
  const setEqu = (idx: number, field: keyof EquDetail, v: string) =>
    setEquDetails((prev) => ({ ...prev, [String(idx)]: { ...(prev[String(idx)] || { ownership: "Owned", makeModel: "", year: "", location: "", condition: "" }), [field]: v } }));

  return (
    <div className="space-y-6">
      <div className={cn("rounded-xl border px-4 py-3 text-sm leading-relaxed", isTierA ? "border-emerald-200 bg-emerald-50 text-emerald-950" : isTierB ? "border-indigo-200 bg-indigo-50 text-indigo-950" : "border-violet-200 bg-violet-50 text-violet-950")}>
        <span className="font-semibold">{TIER_LABELS[procurementTier]}: </span>
        {isTierA ? "Sealed Quotation (up to NRs. 2 Million) — Bid Validity 45 days, Bid Security Validity 75 days (45+30). Section IV forms below auto-populate from Employer, Contract ID and Project Name."
          : isTierB ? "NCB 1S1E (up to NRs. 20 Million, Single Envelope) — Bid Validity 90 days, Bid Security Validity 120 days (90+30). Single Letter of Bid with full Section IV forms."
          : "NCB 1S2E (above NRs. 20 Million, Two Envelope) — Bid Validity 90 days, Bid Security Validity 120 days (90+30). Separate Letter of Technical Bid (no price disclosed) and Letter of Price Bid below."}
      </div>

      {isLowBidDisqualified && (
        <div className="rounded-xl border-2 border-red-600 bg-red-50 px-4 py-3 text-sm leading-relaxed text-red-950">
          <span className="flex items-center gap-2 font-bold text-red-700"><AlertTriangle className="w-5 h-5 shrink-0" /> 30% BELOW ESTIMATE — LEGAL DISQUALIFICATION ALERT (ITB 32.2 / 35.2)</span>
          <p className="mt-1 font-semibold">Your quoted bid is {belowPct.toFixed(2)}% below the Approved Estimated Cost — more than 30% below estimate. Per ITB 32.2 / 35.2 (PPMO SBD Sep 2026), such bids are liable to disqualification. Raise your price or document justification before submission.</p>
        </div>
      )}

      {!isTwoEnvelope ? (
        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2"><FileText className="w-5 h-5" /> 1. Letter of Bid — Section IV (PPMO Sep 2026)</CardTitle>
            <CardDescription>Auto-populated from Master Profile + Tender Setup. Bid price in figures &amp; words with exact PPMO September 2026 declarations.</CardDescription>
          </CardHeader>
          <CardContent className="space-y-4">
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div className="space-y-1"><Label>Quoted Bid Amount (NRs.)</Label><Input type="text" value={bidForm.quotedBidAmount} onChange={(e) => setB({ quotedBidAmount: e.target.value.replace(/[^0-9.]/g, "") })} className="text-right font-mono" placeholder="e.g. 15000000" /></div>
              <div className="space-y-1"><Label>Bid Validity (days) — {isTierA ? "default 45" : "default 90"}</Label><Input type="number" value={bidForm.bidValidityDays} onChange={(e) => setB({ bidValidityDays: e.target.value })} placeholder={isTierA ? "45" : "90"} /></div>
            </div>
            <div className="bg-muted rounded-lg p-4 border border-border/50">
              <div className="flex justify-between text-sm mb-1"><span className="text-muted-foreground">Quoted Amount (Figures):</span><span className="font-mono font-medium">NRs. {fmt(quotedBidNum)}</span></div>
              <div className="flex justify-between text-sm"><span className="text-muted-foreground">Quoted Amount (Words):</span><span className="font-mono font-medium text-primary">{amountInWords(bidForm.quotedBidAmount)}</span></div>
              <div className="flex justify-between text-sm mt-2 border-t border-border/50 pt-2"><span className="text-muted-foreground">Below % vs Approved Estimate (ITB 32.2 / 35.2):</span><span className={cn("font-mono font-bold", isLowBidDisqualified ? "text-red-700" : "text-slate-900")}>{belowPct.toFixed(2)}% below</span></div>
              {isLowBidDisqualified && <p className="mt-2 text-sm font-bold text-red-700 bg-red-50 border border-red-300 rounded-lg px-3 py-2">⚠ 30% BELOW ESTIMATE ALERT (ITB 32.2 / 35.2): This bid is more than 30% below the Approved Estimated Cost and is liable to disqualification.</p>}
            </div>
            <div className="bg-primary/5 border border-primary/10 rounded-lg p-4">
              <h4 className="text-sm font-semibold text-primary mb-2">Letter of Bid (Auto-Populated Preview)</h4>
              <div className="text-sm text-muted-foreground space-y-2">
                <p>To: <strong>{contractor.employerName || "________________________"}</strong><br />Contract Identification No.: <strong>{contractor.contractId || "________________________"}</strong><br />Name of Contract / Project: <strong>{contractor.projectName || "________________________"}</strong></p>
                <p>Dear Sir/Madam,</p>
                <p>Having examined the Bidding Documents including Addenda, we, the undersigned, offer to execute and complete the works for the above contract in conformity with the Bidding Documents for the sum of <strong>NRs. {fmt(quotedBidNum)}</strong> ({amountInWords(bidForm.quotedBidAmount)}), or such other sums as may be determined in accordance with the Contract.</p>
                <p>We undertake, if our Bid is accepted, to commence execution of the works not later than the date specified in the Letter of Acceptance and to complete the whole works within the Intended Completion Period stated in the Bidding Documents.</p>
                <p>We agree to abide by this Bid for a period of <strong>{bidForm.bidValidityDays} days</strong> from the date fixed for Bid submission and it shall remain binding upon us and may be accepted at any time before the expiration of that period.</p>
                <p>Until a formal Contract is prepared and executed, this Bid, together with your written acceptance thereof, shall constitute a binding Contract between us.</p>
                <p>We understand that you are not bound to accept the lowest evaluated Bid or any Bid you may receive.</p>
                <p>We confirm that we are not blacklisted, have no conflict of interest, and declare fewer than 5 running open-competitive construction contracts as per ITB 4.10 &amp; 4.11 (see Self-Declaration form below).</p>
                <p>Firm: {contractor.firmNameEn || "________________________"}{contractor.firmNameNp ? ` (${contractor.firmNameNp})` : ""} | Proprietor/Signatory: {contractor.proprietorName || "________________________"}{contractor.proprietorDesignation ? `, ${contractor.proprietorDesignation}` : ""}{contractor.panVatNo ? ` | PAN/VAT: ${contractor.panVatNo}` : ""}{contractor.registrationNo ? ` | Reg. No.: ${contractor.registrationNo}` : ""}</p>
              </div>
            </div>
          </CardContent>
        </Card>
      ) : (
        <>
          <Card>
            <CardHeader>
              <CardTitle className="flex items-center gap-2"><FileText className="w-5 h-5" /> 1A. Letter of Technical Bid — NCB 1S2E (No Price Disclosed)</CardTitle>
              <CardDescription>Two-Envelope: Technical envelope must NOT disclose any price. Auto-populated from Master Profile + Tender Setup.</CardDescription>
            </CardHeader>
            <CardContent className="space-y-4">
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <div className="space-y-1"><Label>Bid Validity (days) — default 90</Label><Input type="number" value={bidForm.bidValidityDays} onChange={(e) => setB({ bidValidityDays: e.target.value })} placeholder="90" /></div>
                <div className="rounded-lg border border-amber-300 bg-amber-50 px-3 py-2 text-xs text-amber-900">⚠ Do NOT enter any price in the Technical Bid. Price is declared only in the Letter of Price Bid (Form 1B).</div>
              </div>
              <div className="bg-primary/5 border border-primary/10 rounded-lg p-4">
                <h4 className="text-sm font-semibold text-primary mb-2">Letter of Technical Bid (Auto-Populated Preview — No Price)</h4>
                <div className="text-sm text-muted-foreground space-y-2">
                  <p>To: <strong>{contractor.employerName || "________________________"}</strong><br />Contract Identification No.: <strong>{contractor.contractId || "________________________"}</strong><br />Name of Contract / Project: <strong>{contractor.projectName || "________________________"}</strong></p>
                  <p>Dear Sir/Madam,</p>
                  <p>Having examined the Bidding Documents, we, the undersigned, submit our <strong>Technical Bid</strong> for the above works. This Technical Bid contains no price information whatsoever, in accordance with the Two-Envelope (1S2E) procedure.</p>
                  <p>We undertake to execute and complete the works in conformity with the Bidding Documents if our Bid is accepted, within the Intended Completion Period.</p>
                  <p>We agree to abide by this Bid for <strong>{bidForm.bidValidityDays} days</strong> from the date fixed for Bid submission.</p>
                  <p>We confirm we are not blacklisted, have no conflict of interest, and declare fewer than 5 running open-competitive construction contracts as per ITB 4.10 &amp; 4.11.</p>
                  <p>Firm: {contractor.firmNameEn || "________________________"}{contractor.firmNameNp ? ` (${contractor.firmNameNp})` : ""} | Proprietor/Signatory: {contractor.proprietorName || "________________________"}{contractor.proprietorDesignation ? `, ${contractor.proprietorDesignation}` : ""}{contractor.panVatNo ? ` | PAN/VAT: ${contractor.panVatNo}` : ""}{contractor.registrationNo ? ` | Reg. No.: ${contractor.registrationNo}` : ""}</p>
                </div>
              </div>
            </CardContent>
          </Card>
          <Card>
            <CardHeader>
              <CardTitle className="flex items-center gap-2"><FileText className="w-5 h-5" /> 1B. Letter of Price Bid — NCB 1S2E (Separate Price Envelope)</CardTitle>
              <CardDescription>Price envelope only. Auto-calculated bid price in figures &amp; words with PPMO September 2026 declarations. Supports single / multiple lots &amp; commissions table.</CardDescription>
            </CardHeader>
            <CardContent className="space-y-4">
              <div className="space-y-1"><Label>Quoted Bid Amount (NRs.) — Price Envelope Only</Label><Input type="text" value={bidForm.quotedBidAmount} onChange={(e) => setB({ quotedBidAmount: e.target.value.replace(/[^0-9.]/g, "") })} className="text-right font-mono" placeholder="e.g. 25000000" /></div>
              <div className="bg-muted rounded-lg p-4 border border-border/50">
                <div className="flex justify-between text-sm mb-1"><span className="text-muted-foreground">Quoted Amount (Figures):</span><span className="font-mono font-medium">NRs. {fmt(quotedBidNum)}</span></div>
                <div className="flex justify-between text-sm"><span className="text-muted-foreground">Quoted Amount (Words):</span><span className="font-mono font-medium text-primary">{amountInWords(bidForm.quotedBidAmount)}</span></div>
                <div className="flex justify-between text-sm mt-2 border-t border-border/50 pt-2"><span className="text-muted-foreground">Below % vs Approved Estimate (ITB 32.2 / 35.2):</span><span className={cn("font-mono font-bold", isLowBidDisqualified ? "text-red-700" : "text-slate-900")}>{belowPct.toFixed(2)}% below</span></div>
                {isLowBidDisqualified && <p className="mt-2 text-sm font-bold text-red-700 bg-red-50 border border-red-300 rounded-lg px-3 py-2">⚠ 30% BELOW ESTIMATE ALERT (ITB 32.2 / 35.2): More than 30% below estimate — liable to disqualification.</p>}
              </div>
              <div>
                <div className="flex items-center justify-between mb-2">
                  <Label className="font-semibold">Commissions Table (Letter of Price Bid)</Label>
                  <Button type="button" variant="outline" size="sm" onClick={() => setCommissions((p) => [...p, { lot: "", commissionPct: "", commissionAmount: "" }])}><Plus className="w-3 h-3 mr-1" /> Add Commission Row</Button>
                </div>
                {commissions.map((c, idx) => (
                  <div key={idx} className="grid grid-cols-1 md:grid-cols-4 gap-3 rounded-lg border border-slate-200 p-3 mb-2">
                    <div className="space-y-1"><Label>Lot</Label><Input value={c.lot} onChange={(e) => setCommissions((prev) => prev.map((x, i) => i === idx ? { ...x, lot: e.target.value } : x))} placeholder="Lot 1 / Single" /></div>
                    <div className="space-y-1"><Label>Commission %</Label><Input type="number" step="0.01" value={c.commissionPct} onChange={(e) => setCommissions((prev) => prev.map((x, i) => i === idx ? { ...x, commissionPct: e.target.value } : x))} className="text-right" placeholder="0" /></div>
                    <div className="space-y-1"><Label>Commission Amount (NRs.)</Label><Input type="text" value={c.commissionAmount} onChange={(e) => setCommissions((prev) => prev.map((x, i) => i === idx ? { ...x, commissionAmount: e.target.value.replace(/[^0-9.]/g, "") } : x))} className="text-right" placeholder="0" /></div>
                    <div className="flex items-end"><Button type="button" variant="outline" size="sm" onClick={() => setCommissions((prev) => prev.filter((_, i) => i !== idx))}><Trash2 className="w-3 h-3 mr-1" /> Remove</Button></div>
                  </div>
                ))}
                {commissions.length === 0 && <p className="text-xs text-slate-500">No commissions declared. Add rows only if commissions are payable in connection with this Bid.</p>}
              </div>
              <div className="bg-primary/5 border border-primary/10 rounded-lg p-4">
                <h4 className="text-sm font-semibold text-primary mb-2">Letter of Price Bid (Auto-Populated Preview)</h4>
                <div className="text-sm text-muted-foreground space-y-2">
                  <p>To: <strong>{contractor.employerName || "________________________"}</strong><br />Contract Identification No.: <strong>{contractor.contractId || "________________________"}</strong><br />Name of Contract / Project: <strong>{contractor.projectName || "________________________"}</strong></p>
                  <p>Dear Sir/Madam,</p>
                  <p>We, the undersigned, offer to execute the above works for the sum of <strong>NRs. {fmt(quotedBidNum)}</strong> ({amountInWords(bidForm.quotedBidAmount)}), in accordance with the Priced Bill of Quantities submitted in this Price Bid.</p>
                  <p>We agree to abide by this Bid for <strong>{bidForm.bidValidityDays} days</strong> from the date fixed for Bid submission. Until a formal Contract is executed, this Bid together with your written acceptance shall constitute a binding Contract.</p>
                  <p>Firm: {contractor.firmNameEn || "________________________"}{contractor.firmNameNp ? ` (${contractor.firmNameNp})` : ""} | Proprietor/Signatory: {contractor.proprietorName || "________________________"}{contractor.proprietorDesignation ? `, ${contractor.proprietorDesignation}` : ""}{contractor.panVatNo ? ` | PAN/VAT: ${contractor.panVatNo}` : ""}</p>
                </div>
              </div>
            </CardContent>
          </Card>
        </>
      )}

      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2"><Calculator className="w-5 h-5" /> Table of Price Adjustment Data (GCC 53.1 &amp; GCC 53.6)</CardTitle>
          <CardDescription>Non-Adjustable 0.15 + Labor + Materials + Equipment must = 1.00. Auto-validated live.</CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4">
            <div className="space-y-1"><Label>Non-Adjustable (a) — default 0.15</Label><Input type="number" step="0.01" value={priceAdj.nonAdjustable} onChange={(e) => setPriceAdj((p) => ({ ...p, nonAdjustable: e.target.value }))} className="text-right" /></div>
            <div className="space-y-1"><Label>Labor (b)</Label><Input type="number" step="0.01" value={priceAdj.labor} onChange={(e) => setPriceAdj((p) => ({ ...p, labor: e.target.value }))} className="text-right" placeholder="0.00" /></div>
            <div className="space-y-1"><Label>Materials (c)</Label><Input type="number" step="0.01" value={priceAdj.materials} onChange={(e) => setPriceAdj((p) => ({ ...p, materials: e.target.value }))} className="text-right" placeholder="0.00" /></div>
            <div className="space-y-1"><Label>Equipment (d)</Label><Input type="number" step="0.01" value={priceAdj.equipment} onChange={(e) => setPriceAdj((p) => ({ ...p, equipment: e.target.value }))} className="text-right" placeholder="0.00" /></div>
          </div>
          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            <div className="space-y-1"><Label>Labor Description / Cost Element</Label><Input value={priceAdj.laborDesc} onChange={(e) => setPriceAdj((p) => ({ ...p, laborDesc: e.target.value }))} placeholder="e.g. Skilled & unskilled labor" /></div>
            <div className="space-y-1"><Label>Materials Description</Label><Input value={priceAdj.materialsDesc} onChange={(e) => setPriceAdj((p) => ({ ...p, materialsDesc: e.target.value }))} placeholder="e.g. Cement, steel, aggregates" /></div>
            <div className="space-y-1"><Label>Equipment Description</Label><Input value={priceAdj.equipmentDesc} onChange={(e) => setPriceAdj((p) => ({ ...p, equipmentDesc: e.target.value }))} placeholder="e.g. Plant & equipment hire" /></div>
          </div>
          <div className={cn("rounded-lg border px-3 py-2 text-sm font-semibold", paPass ? "border-emerald-300 bg-emerald-50 text-emerald-900" : "border-red-300 bg-red-50 text-red-900")}>
            TOTAL (a+b+c+d) = {paTotal.toFixed(4)} — {paPass ? "PASS (= 1.00)" : "FAIL — must sum to 1.00 (Non-Adjustable 0.15 + Labor + Materials + Equipment)"}
          </div>
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2"><User className="w-5 h-5" /> 2. Bidder Information Form (ELI-1) &amp; JV Information Form (ELI-2)</CardTitle>
          <CardDescription>ELI-1 auto-populated from Master Profile. ELI-2: up to 3 JV partners per BDS ITB 4.1(a), with partner share %. Partner EQC data (FIN/EXP/ELI-3/LIT) is entered in the EQC tab.</CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div className="space-y-1"><Label>Bidder Name (ELI-1)</Label><Input value={contractor.firmNameEn} onChange={(e) => setC({ firmNameEn: e.target.value })} /></div>
            <div className="space-y-1"><Label>Address</Label><Input value={contractor.address} onChange={(e) => setC({ address: e.target.value })} /></div>
            <div className="space-y-1"><Label>PAN / VAT No.</Label><Input value={contractor.panVatNo} onChange={(e) => setC({ panVatNo: e.target.value })} /></div>
            <div className="space-y-1"><Label>Registration No.</Label><Input value={contractor.registrationNo} onChange={(e) => setC({ registrationNo: e.target.value })} /></div>
            <div className="space-y-1"><Label>Proprietor / Authorized Representative</Label><Input value={contractor.proprietorName} onChange={(e) => setC({ proprietorName: e.target.value })} /></div>
            <div className="space-y-1"><Label>Designation</Label><Input value={contractor.proprietorDesignation} onChange={(e) => setC({ proprietorDesignation: e.target.value })} /></div>
          </div>
          <Separator orientation="horizontal" />
          <div className="flex items-center justify-between">
            <Label className="font-semibold">Joint Venture (JV) Partners — ELI-2 (max 3 per BDS ITB 4.1(a))</Label>
            <Button type="button" variant="outline" size="sm" disabled={partners.length >= 3} onClick={() => setPartners((p) => [...p, blankPartner(`p${p.length + 1}`)])}><Plus className="w-3 h-3 mr-1" /> Add Partner</Button>
          </div>
          {partners.map((partner, idx) => (
            <div key={partner.id} className="grid grid-cols-1 md:grid-cols-4 gap-3 rounded-lg border border-slate-200 p-3">
              <div className="space-y-1"><Label>Partner {idx + 1} Name</Label><Input value={partner.name} onChange={(e) => setPartners((prev) => prev.map((x, i) => i === idx ? { ...x, name: e.target.value } : x))} placeholder="JV partner firm name" /></div>
              <div className="space-y-1"><Label>Share %</Label><Input type="number" value={partner.share} onChange={(e) => setPartners((prev) => prev.map((x, i) => i === idx ? { ...x, share: e.target.value } : x))} placeholder="e.g. 40" className="text-right" /></div>
              <div className="space-y-1"><Label>Designation</Label><Input value={idx === 0 ? "Lead Partner" : "Partner"} disabled className="bg-slate-50" /></div>
              <div className="flex items-end"><Button type="button" variant="outline" size="sm" disabled={partners.length <= 1} onClick={() => setPartners((prev) => prev.filter((_, i) => i !== idx))}><Trash2 className="w-3 h-3 mr-1" /> Remove</Button></div>
            </div>
          ))}
          <p className="text-xs text-muted-foreground">Total JV share: {jvShareTotal.toFixed(1)}% {isJV ? (jvShareValid ? "— PASS (sums to 100%)" : "— FAIL (must sum to 100%)") : "(single-entity bids: leave partner names blank)"}. Attach JV agreement if bidding as a Joint Venture.</p>
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2"><ClipboardCheck className="w-5 h-5" /> 3. Mandatory Self-Declaration &amp; Running Contracts Saturation (ITB 4.10 &amp; 4.11)</CardTitle>
          <CardDescription>No blacklisting, no conflict of interest, and fewer than 5 running open-competitive construction contracts (post-2078/12/03, excluding Rule 117 completed &amp; foreign-funded works). Detailed per-partner ELI-3 register is in the EQC tab.</CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="bg-muted/50 rounded-lg p-4 border border-border/50">
            <p className="text-sm text-muted-foreground italic">"म, {contractor.proprietorName || "________________________"}, {contractor.firmNameEn || "________________________"} को प्रतिनिधि, यो घोषणा गर्दछु कि मेरो फर्म कालोसूचीमा परेको छैन, यो बोलपत्रमा कुनै स्वार्थ टकराव छैन, र मेरो फर्मसँग ५ भन्दा कम चालु खुला प्रतिस्पर्धात्मक निर्माण सम्झौताहरू छन् (मिति २०७८/१२/०३ पछि, नियम ११७ अन्तर्गत सम्पन्न र विदेशी वित्तपोषित कार्यहरू बाहेक)।"</p>
            <p className="text-sm text-muted-foreground mt-2">"I, {contractor.proprietorName || "________________________"}, representing {contractor.firmNameEn || "________________________"}, hereby declare that my firm is not blacklisted, has no conflict of interest in this bid, and has fewer than 5 running open-competitive construction contracts (post-2078/12/03, excluding Rule 117 completed &amp; foreign-funded works) as per ITB 4.10 &amp; 4.11."</p>
          </div>
          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            <div className="space-y-1"><Label>Running Open-Competitive Contracts (count)</Label><Input type="number" value={declaration.runningContracts} onChange={(e) => setDeclaration((p) => ({ ...p, runningContracts: e.target.value }))} placeholder="0" /></div>
            <div className="space-y-1"><Label>Declaration Date</Label><Input type="date" value={declaration.declarationDate} onChange={(e) => setDeclaration((p) => ({ ...p, declarationDate: e.target.value }))} /></div>
            <div className="space-y-1"><Label>Place</Label><Input value={declaration.declarationPlace} onChange={(e) => setDeclaration((p) => ({ ...p, declarationPlace: e.target.value }))} placeholder="e.g. Kathmandu" /></div>
          </div>
          <div className={cn("rounded-lg border px-3 py-2 text-sm font-semibold", saturationPass ? "border-emerald-300 bg-emerald-50 text-emerald-900" : "border-red-300 bg-red-50 text-red-900")}>
            Saturation check (ITB 4.10 &amp; 4.11): {runningContractsNum} running contract(s) — {saturationPass ? "PASS (&lt; 5)" : "SHORTFALL (&gt;= 5 — bid liable to rejection)"}
          </div>
        </CardContent>
      </Card>

      {!isTierA && (
        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2"><Layout className="w-5 h-5" /> 4. Site Organization, Method Statement, Mobilization Schedule, Key Personnel (PER-1/PER-2) &amp; Equipment (EQU)</CardTitle>
            <CardDescription>For NCB works (Tier B 1S1E &amp; Tier C 1S2E). Auto-headed with Employer, Contract ID and Project Name.</CardDescription>
          </CardHeader>
          <CardContent className="space-y-4">
            <p className="text-xs text-muted-foreground">Employer: <strong>{contractor.employerName || "________________________"}</strong> · Contract ID: <strong>{contractor.contractId || "________________________"}</strong> · Project: <strong>{contractor.projectName || "________________________"}</strong></p>
            <div className="space-y-1"><Label>Method Statement</Label><Textarea value={siteData.methodStatement} onChange={(e) => setSiteData((p) => ({ ...p, methodStatement: e.target.value }))} placeholder="Describe construction methodology, sequencing, quality control and safety measures..." rows={4} /></div>
            <div className="space-y-1"><Label>Mobilization Schedule</Label><Textarea value={siteData.mobilizationSchedule} onChange={(e) => setSiteData((p) => ({ ...p, mobilizationSchedule: e.target.value }))} placeholder="Mobilization timeline: site office, equipment arrival, manpower deployment by week/month..." rows={4} /></div>
            <div>
              <Label className="font-semibold">Key Personnel — PER-1 &amp; PER-2 Resumes</Label>
              <div className="overflow-x-auto mt-2">
                <table className="w-full text-sm border-collapse min-w-[900px]">
                  <thead><tr className="text-left text-muted-foreground border-b border-border"><th className="pb-2">Role</th><th className="pb-2">Name</th><th className="pb-2">Qualification</th><th className="pb-2">Experience (Years)</th><th className="pb-2">DOB</th><th className="pb-2">Citizenship No.</th><th className="pb-2">Father Name</th><th className="pb-2">Address</th><th className="pb-2">Education</th><th className="pb-2">Employment History</th><th className="pb-2">Training</th><th className="pb-2">Languages</th></tr></thead>
                  <tbody>
                    {personnel.map((row, idx) => {
                      const d = perDetails[String(idx)] || { dob: "", citizenshipNo: "", fatherName: "", address: "", education: "", employmentHistory: "", training: "", languages: "" };
                      return (
                        <tr key={idx} className="border-b border-border/50">
                          <td className="py-2 pr-2"><Input className="h-8 text-sm" value={row.role} onChange={(e) => setPersonnel((prev) => prev.map((x, i) => i === idx ? { ...x, role: e.target.value } : x))} /></td>
                          <td className="py-2 pr-2"><Input className="h-8 text-sm" value={row.name} onChange={(e) => setPersonnel((prev) => prev.map((x, i) => i === idx ? { ...x, name: e.target.value } : x))} placeholder="Name" /></td>
                          <td className="py-2 pr-2"><Input className="h-8 text-sm" value={row.qualification} onChange={(e) => setPersonnel((prev) => prev.map((x, i) => i === idx ? { ...x, qualification: e.target.value } : x))} placeholder="e.g. Diploma Civil" /></td>
                          <td className="py-2 pr-2"><Input className="h-8 text-sm text-right" type="number" value={row.experience} onChange={(e) => setPersonnel((prev) => prev.map((x, i) => i === idx ? { ...x, experience: e.target.value } : x))} placeholder="0" /></td>
                          <td className="py-2 pr-2"><Input type="date" className="h-8 text-sm" value={d.dob} onChange={(e) => setPer(idx, "dob", e.target.value)} /></td>
                          <td className="py-2 pr-2"><Input className="h-8 text-sm" value={d.citizenshipNo} onChange={(e) => setPer(idx, "citizenshipNo", e.target.value)} /></td>
                          <td className="py-2 pr-2"><Input className="h-8 text-sm" value={d.fatherName} onChange={(e) => setPer(idx, "fatherName", e.target.value)} /></td>
                          <td className="py-2 pr-2"><Input className="h-8 text-sm" value={d.address} onChange={(e) => setPer(idx, "address", e.target.value)} /></td>
                          <td className="py-2 pr-2"><Input className="h-8 text-sm" value={d.education} onChange={(e) => setPer(idx, "education", e.target.value)} /></td>
                          <td className="py-2 pr-2"><Input className="h-8 text-sm" value={d.employmentHistory} onChange={(e) => setPer(idx, "employmentHistory", e.target.value)} /></td>
                          <td className="py-2 pr-2"><Input className="h-8 text-sm" value={d.training} onChange={(e) => setPer(idx, "training", e.target.value)} /></td>
                          <td className="py-2"><Input className="h-8 text-sm" value={d.languages} onChange={(e) => setPer(idx, "languages", e.target.value)} /></td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
              <Button type="button" variant="outline" size="sm" className="mt-2" onClick={() => setPersonnel((p) => [...p, { role: "", name: "", qualification: "", experience: "" }])}><Plus className="w-3 h-3 mr-1" /> Add Personnel</Button>
            </div>
            <div>
              <Label className="font-semibold">Equipment — Form EQU (Owned &amp; Leased)</Label>
              <div className="overflow-x-auto mt-2">
                <table className="w-full text-sm border-collapse min-w-[900px]">
                  <thead><tr className="text-left text-muted-foreground border-b border-border"><th className="pb-2">Item</th><th className="pb-2">Description / Model</th><th className="pb-2">Capacity</th><th className="pb-2">Quantity</th><th className="pb-2">Ownership</th><th className="pb-2">Make / Model</th><th className="pb-2">Year</th><th className="pb-2">Location</th><th className="pb-2">Condition</th></tr></thead>
                  <tbody>
                    {equipment.map((row, idx) => {
                      const d = equDetails[String(idx)] || { ownership: "Owned", makeModel: "", year: "", location: "", condition: "" };
                      return (
                        <tr key={idx} className="border-b border-border/50">
                          <td className="py-2 pr-2"><Input className="h-8 text-sm" value={row.item} onChange={(e) => setEquipment((prev) => prev.map((x, i) => i === idx ? { ...x, item: e.target.value } : x))} /></td>
                          <td className="py-2 pr-2"><Input className="h-8 text-sm" value={row.description} onChange={(e) => setEquipment((prev) => prev.map((x, i) => i === idx ? { ...x, description: e.target.value } : x))} placeholder="Model / make" /></td>
                          <td className="py-2 pr-2"><Input className="h-8 text-sm" value={row.capacity} onChange={(e) => setEquipment((prev) => prev.map((x, i) => i === idx ? { ...x, capacity: e.target.value } : x))} placeholder="e.g. 10 cum" /></td>
                          <td className="py-2 pr-2"><Input className="h-8 text-sm text-right" type="number" value={row.quantity} onChange={(e) => setEquipment((prev) => prev.map((x, i) => i === idx ? { ...x, quantity: e.target.value } : x))} placeholder="0" /></td>
                          <td className="py-2 pr-2"><Input className="h-8 text-sm" value={d.ownership} onChange={(e) => setEqu(idx, "ownership", e.target.value)} placeholder="Owned / Leased" /></td>
                          <td className="py-2 pr-2"><Input className="h-8 text-sm" value={d.makeModel} onChange={(e) => setEqu(idx, "makeModel", e.target.value)} /></td>
                          <td className="py-2 pr-2"><Input className="h-8 text-sm" value={d.year} onChange={(e) => setEqu(idx, "year", e.target.value)} /></td>
                          <td className="py-2 pr-2"><Input className="h-8 text-sm" value={d.location} onChange={(e) => setEqu(idx, "location", e.target.value)} /></td>
                          <td className="py-2"><Input className="h-8 text-sm" value={d.condition} onChange={(e) => setEqu(idx, "condition", e.target.value)} /></td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
              <Button type="button" variant="outline" size="sm" className="mt-2" onClick={() => setEquipment((p) => [...p, { item: "", description: "", capacity: "", quantity: "" }])}><Plus className="w-3 h-3 mr-1" /> Add Equipment</Button>
            </div>
          </CardContent>
        </Card>
      )}

      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2"><Landmark className="w-5 h-5" /> 5. Bank Guarantee Verification (No BG Letter Template)</CardTitle>
          <CardDescription>Commercial banks issue the Bank Guarantee on their own letterhead — Thekka Sathi does NOT generate a BG letter. Enter verification details only; validity must be &gt;= Bid Validity + 30 days.</CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4">
            <div className="space-y-1"><Label>Bank Name</Label><Input value={bankGuarantee.bankName} onChange={(e) => setBankGuarantee((p) => ({ ...p, bankName: e.target.value }))} placeholder="e.g. Nepal Bank Ltd." /></div>
            <div className="space-y-1"><Label>Guarantee No.</Label><Input value={bankGuarantee.guaranteeNo} onChange={(e) => setBankGuarantee((p) => ({ ...p, guaranteeNo: e.target.value }))} placeholder="BG number" /></div>
            <div className="space-y-1"><Label>Amount (NRs.)</Label><Input type="text" value={bankGuarantee.amount} onChange={(e) => setBankGuarantee((p) => ({ ...p, amount: e.target.value.replace(/[^0-9.]/g, "") }))} className="text-right" placeholder="0" /></div>
            <div className="space-y-1"><Label>Validity Date</Label><Input type="date" value={bankGuarantee.validityDate} onChange={(e) => setBankGuarantee((p) => ({ ...p, validityDate: e.target.value }))} /></div>
          </div>
          <div className="bg-muted rounded-lg p-4 border border-border/50 text-sm space-y-1">
            <div className="flex justify-between"><span className="text-muted-foreground">Required validity:</span><span className="font-mono font-semibold">&gt;= Bid Validity ({bidForm.bidValidityDays}d) + 30 days = {minBidSecurityValidity} days from submission</span></div>
            <div className="flex justify-between"><span className="text-muted-foreground">BG verification status:</span>{bgPass ? <Badge variant="success">PASS</Badge> : <Badge variant="destructive">SHORTFALL</Badge>}</div>
            {!bgValidityOk && bankGuarantee.validityDate && <p className="text-xs font-semibold text-red-700 bg-red-50 border border-red-200 rounded-lg px-3 py-2 mt-2">BG validity date is less than Bid Validity + 30 days — obtain a fresh guarantee with longer validity.</p>}
          </div>
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2"><Shield className="w-5 h-5" /> 6. Bid Security &amp; Performance Security</CardTitle>
          <CardDescription>Performance Security: 5% up to 15% below estimate + 50% of excess below 15%. Plus 8% front-loading/unbalanced additional security info per ITB 26.1 / 35.5.</CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            <div className="space-y-1"><Label>Bid Security Amount (NRs.)</Label><Input type="text" value={bidForm.bidSecurityAmount} onChange={(e) => setB({ bidSecurityAmount: e.target.value.replace(/[^0-9.]/g, "") })} className="text-right font-mono" placeholder="e.g. 375000" /></div>
            <div className="space-y-1"><Label>Bid Security Validity (days) — {isTierA ? "default 75" : "default 120"}</Label><Input type="number" value={bidForm.bidSecurityValidityDays} onChange={(e) => setB({ bidSecurityValidityDays: e.target.value })} placeholder={isTierA ? "75" : "120"} /></div>
            <div className="space-y-1"><Label>Performance Security Amount (NRs.)</Label><Input type="text" value={bidForm.performanceSecurityAmount} onChange={(e) => setB({ performanceSecurityAmount: e.target.value.replace(/[^0-9.]/g, "") })} className="text-right font-mono" placeholder="e.g. 750000" /></div>
          </div>
          <div className="bg-muted rounded-lg p-4 border border-border/50 text-sm space-y-1">
            <div className="flex justify-between"><span className="text-muted-foreground">Bid Security (calculated):</span><span className="font-mono font-medium">NRs. {fmt(bidSecurityCalc)}</span></div>
            <div className="flex justify-between"><span className="text-muted-foreground">Performance Security (calculated):</span><span className="font-mono font-medium">NRs. {fmt(performanceSecurityCalc)}</span></div>
            <div className="flex justify-between"><span className="text-muted-foreground">Performance Security Formula:</span><span className="font-mono text-primary text-right">{belowPct > 15 ? "(0.05 × Bid) + 0.50 × ((0.85 × Estimate) − Bid)" : "0.05 × BidAmount (&lt;=15% below estimate)"}</span></div>
            <div className="flex justify-between"><span className="text-muted-foreground">Front-loading / unbalanced additional security info (ITB 26.1 / 35.5) — 8% reference:</span><span className="font-mono font-medium">NRs. {fmt(frontLoadingAdditional)} (8% of bid = NRs. {fmt(quotedBidNum * 0.08)})</span></div>
            <div className="flex justify-between border-t border-border/50 pt-2 mt-2"><span className="text-muted-foreground">Bid Security Validity Check:</span><span className={cn("font-mono font-semibold", bidSecurityValidityPass ? "text-emerald-700" : "text-red-700")}>{bidSecurityValidityDaysNum}d vs min {minBidSecurityValidity}d ({bidForm.bidValidityDays}d + 30d) — {bidSecurityValidityPass ? "PASS" : "FAIL"}</span></div>
            {!bidSecurityValidityPass && parseInt(bidForm.bidValidityDays, 10) > 0 && <p className="text-xs font-semibold text-red-700 bg-red-50 border border-red-200 rounded-lg px-3 py-2 mt-2">Bid Security validity must be at least 30 days longer than Bid Validity (e.g. {isTierA ? "45 days Bid Validity → minimum 75 days" : "90 days Bid Validity → minimum 120 days"}).</p>}
          </div>
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2"><Calculator className="w-5 h-5" /> 7. Priced Bill of Quantities (BoQ)</CardTitle>
          <CardDescription>Below/Above % simulator with automatic 30% Below Estimate Legal Disqualification Alert (ITB 32.2 / 35.2) and Performance Security Calculator.</CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="space-y-1"><Label>Below / Above % Adjuster (e.g. -5 for 5% below, +5 for 5% above)</Label><Input type="number" step="0.1" value={boqAdjustPct} onChange={(e) => setBoqAdjustPct(e.target.value)} placeholder="e.g. -5" className="text-right" /></div>
          <div className="overflow-x-auto">
            <table className="w-full text-sm border-collapse">
              <thead><tr className="text-left text-muted-foreground border-b border-border"><th className="pb-2">Item No.</th><th className="pb-2">Description</th><th className="pb-2">Unit</th><th className="pb-2 text-right">Quantity</th><th className="pb-2 text-right">Rate (NRs.)</th><th className="pb-2 text-right">Amount (NRs.)</th><th className="pb-2"></th></tr></thead>
              <tbody>
                {boqRows.map((row, idx) => (
                  <tr key={idx} className="border-b border-border/50">
                    <td className="py-2 pr-2"><Input className="h-8 text-sm" value={row.no} onChange={(e) => setBoqRows((prev) => prev.map((x, i) => i === idx ? { ...x, no: e.target.value } : x))} /></td>
                    <td className="py-2 pr-2"><Input className="h-8 text-sm" value={row.desc} onChange={(e) => setBoqRows((prev) => prev.map((x, i) => i === idx ? { ...x, desc: e.target.value } : x))} /></td>
                    <td className="py-2 pr-2"><Input className="h-8 text-sm" value={row.unit} onChange={(e) => setBoqRows((prev) => prev.map((x, i) => i === idx ? { ...x, unit: e.target.value } : x))} /></td>
                    <td className="py-2 pr-2"><Input className="h-8 text-sm text-right" type="number" value={row.qty} onChange={(e) => setBoqRows((prev) => prev.map((x, i) => i === idx ? { ...x, qty: e.target.value } : x))} placeholder="0" /></td>
                    <td className="py-2 pr-2"><Input className="h-8 text-sm text-right" type="number" value={row.rate} onChange={(e) => setBoqRows((prev) => prev.map((x, i) => i === idx ? { ...x, rate: e.target.value } : x))} placeholder="0" /></td>
                    <td className="py-2 text-right font-mono">{fmt(parseMoney(row.qty) * parseMoney(row.rate))}</td>
                    <td className="py-2 pl-2"><Button type="button" variant="ghost" size="sm" disabled={boqRows.length <= 1} onClick={() => setBoqRows((prev) => prev.filter((_, i) => i !== idx))}><Trash2 className="w-3 h-3" /></Button></td>
                  </tr>
                ))}
                <tr className="border-t border-border font-semibold"><td colSpan={5} className="py-2 text-right">Total BoQ Amount</td><td className="py-2 text-right font-mono">{fmt(boqTotal)}</td><td></td></tr>
                <tr className="font-semibold"><td colSpan={5} className="py-2 text-right">Adjusted Total ({boqAdjustNum > 0 ? "+" : ""}{boqAdjustNum}%)</td><td className="py-2 text-right font-mono text-primary">{fmt(boqAdjustedTotal)}</td><td></td></tr>
              </tbody>
            </table>
          </div>
          <Button type="button" variant="outline" size="sm" onClick={() => setBoqRows((p) => [...p, { no: String(p.length + 1), desc: "", unit: "", qty: "", rate: "" }])}><Plus className="w-3 h-3 mr-1" /> Add BoQ Item</Button>
          <div className="bg-muted rounded-lg p-4 border border-border/50 text-sm space-y-1">
            <div className="flex justify-between"><span className="text-muted-foreground">Below % vs Estimate (ITB 32.2 / 35.2):</span><span className={cn("font-mono font-bold", isLowBidDisqualified ? "text-red-700" : "text-slate-900")}>{belowPct.toFixed(2)}% below</span></div>
            <div className="flex justify-between"><span className="text-muted-foreground">Performance Security Calculator:</span><span className="font-mono font-semibold">NRs. {fmt(performanceSecurityCalc)}</span></div>
            <div className="flex justify-between"><span className="text-muted-foreground">Front-loading additional security info (ITB 26.1 / 35.5):</span><span className="font-mono">NRs. {fmt(frontLoadingAdditional)} · 8% of bid = NRs. {fmt(quotedBidNum * 0.08)}</span></div>
            {isLowBidDisqualified && <p className="mt-2 text-sm font-bold text-red-700 bg-red-50 border border-red-300 rounded-lg px-3 py-2">⚠ 30% BELOW ESTIMATE LEGAL DISQUALIFICATION ALERT (ITB 32.2 / 35.2): Bid is more than 30% below the Approved Estimated Cost.</p>}
          </div>
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2"><Signature className="w-5 h-5" /> 8. Power of Attorney (PoA) — Auto-Generated (Section IV)</CardTitle>
          <CardDescription>Auto-populated from Master Profile + Tender Setup. Names the Authorized Representative with full authority to sign, submit, modify and execute the specific Contract ID &amp; Project Name. Print, sign, stamp and upload as Technical Bid Item A7 (PDF).</CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4">
            <div className="space-y-1"><Label>Authorized Representative Name (override)</Label><Input value={egp.authorizedRepName} onChange={(e) => setEgp((p) => ({ ...p, authorizedRepName: e.target.value }))} placeholder={contractor.proprietorName || "Defaults to Proprietor / Signatory"} /></div>
            <div className="space-y-1"><Label>Designation (override)</Label><Input value={egp.authorizedRepDesignation} onChange={(e) => setEgp((p) => ({ ...p, authorizedRepDesignation: e.target.value }))} placeholder={contractor.proprietorDesignation || "Defaults to profile designation"} /></div>
            <div className="space-y-1"><Label>Place of Execution</Label><Input value={egp.poaPlace} onChange={(e) => setEgp((p) => ({ ...p, poaPlace: e.target.value }))} placeholder="e.g. Kathmandu" /></div>
            <div className="space-y-1"><Label>Date of PoA</Label><Input type="date" value={egp.poaDate} onChange={(e) => setEgp((p) => ({ ...p, poaDate: e.target.value }))} /></div>
          </div>
          <div className="bg-primary/5 border border-primary/10 rounded-lg p-4">
            <h4 className="text-sm font-semibold text-primary mb-2">Power of Attorney (Auto-Populated Preview)</h4>
            <div className="text-sm text-muted-foreground space-y-2">
              <p><strong>POWER OF ATTORNEY</strong></p>
              <p>We, <strong>{contractor.firmNameEn || "________________________"}</strong>{contractor.firmNameNp ? ` (${contractor.firmNameNp})` : ""}, having its registered office at <strong>{contractor.address || "________________________"}</strong>, Registration No. <strong>{contractor.registrationNo || "________________________"}</strong> and PAN/VAT No. <strong>{contractor.panVatNo || "________________________"}</strong>, do hereby appoint and authorize <strong>{authorizedRepName || "________________________"}</strong>{authorizedRepDesignation ? `, ${authorizedRepDesignation}` : ""}, as our true and lawful attorney-in-fact.</p>
              <p>The Authorized Representative is hereby granted full authority to sign, submit, modify, withdraw and execute, on our behalf, the Bid and all related documents for <strong>Contract Identification No. {contractor.contractId || "________________________"}</strong> — <strong>{contractor.projectName || "________________________"}</strong> — including the Letter of Technical Bid, Letter of Price Bid, Bill of Quantities, Bid Security and all Section IV forms, and to do all acts necessary in connection therewith.</p>
              <p>This Power of Attorney shall remain valid for the bid validity period of <strong>{bidForm.bidValidityDays} days</strong> from the date of bid submission and, if our Bid is accepted, until execution of the Contract.</p>
              <p>Executed at <strong>{egp.poaPlace || "________________________"}</strong> on <strong>{egp.poaDate || "________________________"}</strong>.</p>
              <p>For: {contractor.firmNameEn || "________________________"} · Signatory: {contractor.proprietorName || "________________________"}{contractor.proprietorDesignation ? `, ${contractor.proprietorDesignation}` : ""}</p>
            </div>
          </div>
          <label className="flex items-center gap-2 text-sm font-medium cursor-pointer">
            <input type="checkbox" checked={egp.poaReady} onChange={(e) => setEgpReady("poaReady", e.target.checked)} className="h-4 w-4 accent-emerald-600" />
            PoA printed, signed &amp; stamped — ready to upload (Technical Bid A7)
          </label>
        </CardContent>
      </Card>

      {isJV && (
        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2"><Users className="w-5 h-5" /> 9. Joint Venture (JV) Agreement — Auto-Generated Template (ITB 4.1)</CardTitle>
            <CardDescription>Auto-generated when Bidding Mode = Joint Venture (JV). Partner names &amp; shares from ELI-2 (Form 2) must sum to 100%; Lead Partner designated; joint &amp; several liability per ITB 4.1. Print, sign by all partners, stamp and upload as Technical Bid Item A8 (PDF).</CardDescription>
          </CardHeader>
          <CardContent className="space-y-4">
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div className="space-y-1"><Label>JV Agreement Date</Label><Input type="date" value={egp.jvAgreementDate} onChange={(e) => setEgp((p) => ({ ...p, jvAgreementDate: e.target.value }))} /></div>
              <div className="space-y-1"><Label>Place of Execution</Label><Input value={egp.jvAgreementPlace} onChange={(e) => setEgp((p) => ({ ...p, jvAgreementPlace: e.target.value }))} placeholder="e.g. Kathmandu" /></div>
            </div>
            <div className={cn("rounded-lg border px-3 py-2 text-sm font-semibold", jvShareValid ? "border-emerald-300 bg-emerald-50 text-emerald-900" : "border-red-300 bg-red-50 text-red-900")}>
              JV share total: {jvShareTotal.toFixed(1)}% — {jvShareValid ? "PASS (sums to 100%)" : "FAIL — partner shares must sum to 100% before submission"}
            </div>
            <div className="bg-primary/5 border border-primary/10 rounded-lg p-4">
              <h4 className="text-sm font-semibold text-primary mb-2">Joint Venture Agreement (Auto-Populated Preview)</h4>
              <div className="text-sm text-muted-foreground space-y-2">
                <p><strong>JOINT VENTURE AGREEMENT</strong> — made at <strong>{egp.jvAgreementPlace || "________________________"}</strong> on <strong>{egp.jvAgreementDate || "________________________"}</strong>, for <strong>Contract Identification No. {contractor.contractId || "________________________"}</strong> — <strong>{contractor.projectName || "________________________"}</strong>.</p>
                <p><strong>Parties &amp; Shares:</strong></p>
                <ul className="list-disc pl-5 space-y-1">
                  {partners.map((p, i) => (
                    <li key={p.id}><strong>{i === 0 ? "Lead Partner" : `Partner ${i + 1}`}:</strong> {p.name.trim() || "________________________"} — {p.share || "________________________"}% share{i === 0 ? " — designated Lead Partner" : ""}</li>
                  ))}
                </ul>
                <p><strong>Lead Partner:</strong> {partners[0]?.name.trim() || "________________________"} is designated as the Lead Partner and is authorized to act on behalf of the Joint Venture, including signing and submitting the Bid and receiving instructions and payments on behalf of all partners.</p>
                <p><strong>Joint &amp; Several Liability (ITB 4.1):</strong> All partners shall be jointly and severally liable for the execution of the Contract in accordance with the Contract terms. The JV shall submit a copy of this Agreement with the Bid, and the Agreement shall be legally binding on all partners.</p>
                <p><strong>Shares:</strong> The participation shares above sum to {jvShareTotal.toFixed(1)}%{jvShareValid ? " (100%)" : " — MUST sum to 100% before submission"}. No partner shall assign its share without the prior written consent of the Employer.</p>
                <p><strong>Authorized Representative:</strong> {authorizedRepName || "________________________"}{authorizedRepDesignation ? `, ${authorizedRepDesignation}` : ""}, is authorized to sign, submit, modify and execute the Bid and Contract documents on behalf of the Joint Venture.</p>
              </div>
            </div>
            <label className="flex items-center gap-2 text-sm font-medium cursor-pointer">
              <input type="checkbox" checked={egp.jvAgreementReady} onChange={(e) => setEgpReady("jvAgreementReady", e.target.checked)} className="h-4 w-4 accent-emerald-600" />
              JV Agreement signed by all partners &amp; stamped — ready to upload (Technical Bid A8)
            </label>
          </CardContent>
        </Card>
      )}
      <p className="text-xs text-slate-500">Estimate: NRs. {fmt(estimatedCostNum)} · Bid Security rate: {bidSecurityRate}%</p>
    </div>
  );
}
