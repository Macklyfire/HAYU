import { FileText, User, ClipboardCheck, Layout, Landmark, Shield, Calculator, Signature, Users, Plus, Trash2, AlertTriangle, Info } from "lucide-react";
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
import { useUiLang } from "./i18n";
import { useState } from "react";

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
  belowPct: number; employerSsfNo: string;
  isLowBidDisqualified: boolean;
  boqTotal: number;
  boqAdjustedTotal: number;
  performanceSecurityCalc?: number;
  performanceSecurityAmount: number;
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
  flushLocalSave: () => void;
  isTypingRef: { current: boolean };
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
    saturationPass, runningContractsNum, jvShareTotal, jvShareValid,
    quotedBidNum, estimatedCostNum,
    flushLocalSave, isTypingRef,
      } = props;
      const [activeSection, setActiveSection] = useState<"section4" | "section6">("section4");
      const onInputFocus = () => { isTypingRef.current = true; };
      const onInputBlur = () => { isTypingRef.current = false; flushLocalSave(); };
      const lang = useUiLang();
      const np = lang === "np";
  const setC = (patch: Partial<ContractorData>) => setContractor((p) => ({ ...p, ...patch }));
    const setB = (patch: Partial<BidFormData>) => setBidForm((p) => ({ ...p, ...patch }));
    const setEgpReady = (field: keyof EgpChecklistData, v: boolean) => setEgp((p) => ({ ...p, [field]: v }));
    
    const setPer = (idx: number, field: keyof PerDetail, v: string) =>
      setPerDetails((prev) => ({ ...prev, [String(idx)]: { ...(prev[String(idx)] || { dob: "", citizenshipNo: "", citizenshipDistrict: "", fatherName: "", address: "", education: "", employmentHistory: "", training: "", languages: "" }), [field]: v } }));
  const setEqu = (idx: number, field: keyof EquDetail, v: string) =>
    setEquDetails((prev) => ({ ...prev, [String(idx)]: { ...(prev[String(idx)] || { ownership: "Owned", makeModel: "", year: "", location: "", condition: "" }), [field]: v } }));

  const updateCommission = (idx: number, field: keyof CommissionRow, value: string) =>
    setCommissions((prev) => prev.map((x, i) => i === idx ? { ...x, [field]: value } : x));

  const updateCommissionAmount = (idx: number, value: string) =>
    setCommissions((prev) => prev.map((x, i) => i === idx ? { ...x, commissionAmount: value.replace(/[^0-9.]/g, "") } : x));

  return (
      <div className="space-y-6" onFocus={onInputFocus} onBlur={onInputBlur}>
        {/* Sub-tab switcher */}
        <div className="flex gap-4 mb-6">
          <Button
            variant={activeSection === "section4" ? "default" : "outline"}
            onClick={() => setActiveSection("section4")}
            className="flex-1"
          >
            {np ? "Section IV: बोलपत्र फारमहरू (Letter of Bid / ELI / PER / EQU)" : "Section IV: Bidding Forms (Letter of Bid / ELI / PER / EQU)"}
          </Button>
          <Button
            variant={activeSection === "section6" ? "default" : "outline"}
            onClick={() => setActiveSection("section6")}
            className="flex-1"
          >
            {np ? "Section VI: दररेट तालिका (BOQ)" : "Section VI: Bill of Quantities (BOQ)"}
          </Button>
        </div>
  
        <CardContent>
        {/* Simplified table structure to resolve parsing errors */}
        <table className="w-full text-sm border-collapse min-w-[640px]">
          <thead>
            <tr className="text-left text-muted-foreground border-b border-border">
              <th className="pb-2 break-words leading-relaxed">{np ? "आइटम नं." : "Item No."}</th>
              <th className="pb-2 break-words leading-relaxed">{np ? "विवरण" : "Description"}</th>
              <th className="pb-2 break-words leading-relaxed">{np ? "एकाइ" : "Unit"}</th>
              <th className="pb-2 text-right break-words leading-relaxed">{np ? "परिमाण" : "Quantity"}</th>
              <th className="pb-2 text-right break-words leading-relaxed">{np ? "दररेट (NRs.)" : "Rate (NRs.)"}</th>
              <th className="pb-2 text-right break-words leading-relaxed">{np ? "रकम (NRs.)" : "Amount (NRs.)"}</th>
              <th className="pb-2 break-words leading-relaxed"></th>
            </tr>
          </thead>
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
          </tbody>
        </table>
      </CardContent>
    </div>
  );
}