import { useState, useCallback, useEffect, useRef, type ChangeEvent } from "react";
import {
  ArrowLeft, Download, FileText, Printer, Stamp, Signature, Building, User,
  Calculator, CheckCircle2, XCircle, Loader2, Trash2, Image as ImageIcon,
  Layout, ClipboardCheck, AlertTriangle, Shield, Plus, Briefcase,
  Landmark, Scale, ShieldAlert, Users, Lock, EyeOff, FileCheck2,
} from "lucide-react";
import { toast } from "sonner";
import * as XLSX from "xlsx";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Tabs, TabsList, TabsTrigger, TabsContent } from "@/components/ui/tabs";
import { Badge } from "@/components/ui/badge";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Separator } from "@/components/ui/separator";
import { Textarea } from "@/components/ui/textarea";
import { Toaster } from "@/components/ui/sonner";
import { cn } from "@/lib/utils";

/* PPMO Standard Bidding Documents (Revised September 2026) — Thekka Sathi
   Tier A Sealed Quotation <= NRs. 2M | Tier B NCB 1S1E <= NRs. 20M | Tier C NCB 1S2E > NRs. 20M
   NOTE: No Bank Guarantee letter template is generated (banks issue BG on their own
   letterhead). Only BG verification fields (Bank, Guarantee No., Amount, Validity) are kept. */

type LetterheadMode = "letterhead" | "blank";
type PrintMode = "with-sign-stamp" | "without-sign-stamp";
type ProcurementTier = "tierA-sealed" | "tierB-1s1e" | "tierC-1s2e";
type TabId = "letterhead" | "forms" | "evaluation" | "egp-checklist" | "checklist";
type BiddingMode = "single" | "jv";

interface ContractorData {
  firmNameEn: string; firmNameNp: string; address: string;
  proprietorName: string; proprietorDesignation: string;
  phone: string; email: string; panVatNo: string; registrationNo: string;
  employerName: string; contractId: string; projectName: string; estimatedCost: string;
  signatureDataUrl: string | null; stampDataUrl: string | null;
}
interface BidFormData {
  quotedBidAmount: string; bidValidityDays: string;
  bidSecurityAmount: string; bidSecurityValidityDays: string; performanceSecurityAmount: string;
}
interface BankGuaranteeData { bankName: string; guaranteeNo: string; amount: string; validityDate: string; }
interface JvPartner { name: string; share: string; country: string; }
interface TurnoverData {
  year1: string; year2: string; year3: string; year4: string; year5: string;
  year6: string; year7: string; year8: string; year9: string; year10: string;
  escalationFactor1: string; escalationFactor2: string; escalationFactor3: string; escalationFactor4: string; escalationFactor5: string;
  escalationFactor6: string; escalationFactor7: string; escalationFactor8: string; escalationFactor9: string; escalationFactor10: string;
  requiredMinimum: string; bestK: string;
}
interface ExperienceData { contractValue: string; requiredThreshold: string; contractType: "single" | "two"; annualProductionRate: string; }
interface FinancialData { liquidAssets: string; lineOfCredit: string; currentCommitments: string; requiredLiquid: string; }
interface BidCapacityData { a: string; n: string; b: string; quotedBidPrice: string; }
interface SecurityData { estimate: string; bidAmount: string; bidSecurityRate: string; }
interface DeclarationData { runningContracts: string; declarationDate: string; declarationPlace: string; }
interface SiteData { methodStatement: string; mobilizationSchedule: string; }
interface PersonnelRow { role: string; name: string; qualification: string; experience: string; }
interface EquipmentRow { item: string; description: string; capacity: string; quantity: string; }
interface BoqRow { no: string; desc: string; unit: string; qty: string; rate: string; }
interface EgpChecklistData {
  biddingMode: BiddingMode;
  domesticBidder: boolean;
  priceAdjustmentApplicable: boolean;
  techAdditionalApplicable: boolean;
  priceAdditionalApplicable: boolean;
  techAdditionalNote: string;
  priceAdditionalNote: string;
  businessLicenseRenewalFY: string;
  taxClearanceFY: string;
  techLetterReady: boolean;
  bidSecurityReady: boolean;
  firmRegReady: boolean;
  vatPanReady: boolean;
  businessLicenseReady: boolean;
  taxClearanceReady: boolean;
  poaReady: boolean;
  jvAgreementReady: boolean;
  qualificationDocsReady: boolean;
  techAdditionalReady: boolean;
  priceLetterReady: boolean;
  boqReady: boolean;
  priceAdjustmentReady: boolean;
  priceAdditionalReady: boolean;
  jvPartnerDocs: Record<string, boolean>;
  authorizedRepName: string;
  authorizedRepDesignation: string;
  poaPlace: string;
  poaDate: string;
  jvAgreementDate: string;
  jvAgreementPlace: string;
}

const STORAGE_KEY = "thekka_sathi_data_v2_ppmo_sep2026";

const TIER_LABELS: Record<ProcurementTier, string> = {
  "tierA-sealed": "Tier A — Sealed Quotation (Up to NRs. 2 Million)",
  "tierB-1s1e": "Tier B — NCB 1S1E (Up to NRs. 20 Million — Single Envelope)",
  "tierC-1s2e": "Tier C — NCB 1S2E (Above NRs. 20 Million — Two Envelope)",
};
const TIER_DEFAULTS: Record<ProcurementTier, { bidValidity: string; securityValidity: string }> = {
  "tierA-sealed": { bidValidity: "45", securityValidity: "75" },
  "tierB-1s1e": { bidValidity: "90", securityValidity: "120" },
  "tierC-1s2e": { bidValidity: "90", securityValidity: "120" },
};

const DEFAULT_CONTRACTOR: ContractorData = {
  firmNameEn: "", firmNameNp: "", address: "", proprietorName: "", proprietorDesignation: "",
  phone: "", email: "", panVatNo: "", registrationNo: "", employerName: "", contractId: "",
  projectName: "", estimatedCost: "", signatureDataUrl: null, stampDataUrl: null,
};
const DEFAULT_TURNOVER: TurnoverData = {
  year1: "", year2: "", year3: "", year4: "", year5: "", year6: "", year7: "", year8: "", year9: "", year10: "",
  escalationFactor1: "1.0", escalationFactor2: "1.0", escalationFactor3: "1.0", escalationFactor4: "1.0", escalationFactor5: "1.0",
  escalationFactor6: "1.0", escalationFactor7: "1.0", escalationFactor8: "1.0", escalationFactor9: "1.0", escalationFactor10: "1.0",
  requiredMinimum: "", bestK: "3",
};
const DEFAULT_EXPERIENCE: ExperienceData = { contractValue: "", requiredThreshold: "", contractType: "single", annualProductionRate: "" };
const DEFAULT_FINANCIAL: FinancialData = { liquidAssets: "", lineOfCredit: "", currentCommitments: "", requiredLiquid: "" };
const DEFAULT_BID_CAPACITY: BidCapacityData = { a: "", n: "", b: "", quotedBidPrice: "" };
const DEFAULT_SECURITY: SecurityData = { estimate: "", bidAmount: "", bidSecurityRate: "2.5" };
const DEFAULT_BG: BankGuaranteeData = { bankName: "", guaranteeNo: "", amount: "", validityDate: "" };
const DEFAULT_DECLARATION: DeclarationData = { runningContracts: "0", declarationDate: "", declarationPlace: "" };
const DEFAULT_SITE: SiteData = { methodStatement: "", mobilizationSchedule: "" };
const DEFAULT_PERSONNEL: PersonnelRow[] = [
  { role: "Site Supervisor / Site Engineer", name: "", qualification: "", experience: "" },
  { role: "Foreman", name: "", qualification: "", experience: "" },
  { role: "Accountant / Admin", name: "", qualification: "", experience: "" },
];
const DEFAULT_EQUIPMENT: EquipmentRow[] = [
  { item: "Excavator", description: "", capacity: "", quantity: "" },
  { item: "Roller / Compactor", description: "", capacity: "", quantity: "" },
  { item: "Concrete Mixer", description: "", capacity: "", quantity: "" },
];
const DEFAULT_BOQ: BoqRow[] = [
  { no: "1", desc: "Earthwork excavation", unit: "cum", qty: "", rate: "" },
  { no: "2", desc: "RCC work (M20)", unit: "cum", qty: "", rate: "" },
  { no: "3", desc: "Stone masonry", unit: "cum", qty: "", rate: "" },
  { no: "4", desc: "Formwork", unit: "sqm", qty: "", rate: "" },
  { no: "5", desc: "Reinforcement", unit: "kg", qty: "", rate: "" },
];
const DEFAULT_EGP: EgpChecklistData = {
  biddingMode: "single",
  domesticBidder: true,
  priceAdjustmentApplicable: false,
  techAdditionalApplicable: false,
  priceAdditionalApplicable: false,
  techAdditionalNote: "",
  priceAdditionalNote: "",
  businessLicenseRenewalFY: "2082/83",
  taxClearanceFY: "2081/82",
  techLetterReady: false,
  bidSecurityReady: false,
  firmRegReady: false,
  vatPanReady: false,
  businessLicenseReady: false,
  taxClearanceReady: false,
  poaReady: false,
  jvAgreementReady: false,
  qualificationDocsReady: false,
  techAdditionalReady: false,
  priceLetterReady: false,
  boqReady: false,
  priceAdjustmentReady: false,
  priceAdditionalReady: false,
  jvPartnerDocs: {},
  authorizedRepName: "",
  authorizedRepDesignation: "",
  poaPlace: "",
  poaDate: "",
  jvAgreementDate: "",
  jvAgreementPlace: "",
};

function parseMoney(s: string): number { return parseFloat((s || "").replace(/,/g, "")) || 0; }
function formatNepaliNumber(num: string): string {
  if (!num) return "";
  const n = parseFloat(num.replace(/,/g, ""));
  if (isNaN(n)) return num;
  return n.toLocaleString("en-NP");
}
function fmt(n: number): string { return n.toLocaleString("en-NP", { maximumFractionDigits: 2 }); }
function amountInWords(amount: string): string {
  const n = parseFloat((amount || "").replace(/,/g, ""));
  if (isNaN(n)) return "रुपैयाँ शून्य";
  const whole = Math.floor(n);
  const paisa = Math.round((n - whole) * 100);
  const nepaliDigits = ["०", "१", "२", "३", "४", "५", "६", "७", "८", "९"];
  const toNepali = (num: number): string => num.toString().split("").map((d) => nepaliDigits[parseInt(d)]).join("");
  const units = ["", "हजार", "लाख", "करोड"];
  let result = ""; let remaining = whole; let unitIndex = 0;
  while (remaining > 0) {
    if (unitIndex === 0) {
      const group = remaining % 1000;
      if (group > 0) result = toNepali(group) + (units[unitIndex] || "") + (result ? " " : "") + result;
      remaining = Math.floor(remaining / 1000);
    } else {
      const group = remaining % 100;
      if (group > 0) result = toNepali(group) + " " + units[unitIndex] + (result ? " " : "") + result;
      remaining = Math.floor(remaining / 100);
    }
    unitIndex++; if (unitIndex > 3) break;
  }
  if (!result) result = "शून्य";
  result += " रुपैयाँ";
  if (paisa > 0) result += " र " + toNepali(paisa) + " पैसा";
  return result;
}
function removeWhiteBackground(file: File): Promise<{ dataUrl: string; sizeKB: number }> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => {
      const canvas = document.createElement("canvas");
      const ctx = canvas.getContext("2d");
      if (!ctx) { reject(new Error("Canvas context unavailable")); return; }
      const maxDim = 800; let { width, height } = img;
      if (width > maxDim || height > maxDim) {
        const scale = maxDim / Math.max(width, height);
        width = Math.round(width * scale); height = Math.round(height * scale);
      }
      canvas.width = width; canvas.height = height;
      ctx.drawImage(img, 0, 0, width, height);
      const imageData = ctx.getImageData(0, 0, width, height);
      const data = imageData.data; const threshold = 40;
      for (let i = 0; i < data.length; i += 4) {
        const r = data[i]; const g = data[i + 1]; const b = data[i + 2];
        if (r > 245 - threshold && g > 245 - threshold && b > 245 - threshold) data[i + 3] = 0;
      }
      ctx.putImageData(imageData, 0, 0);
      canvas.toBlob((blob) => {
        if (!blob) { reject(new Error("Failed to create blob")); return; }
        const reader = new FileReader();
        reader.onloadend = () => resolve({ dataUrl: reader.result as string, sizeKB: Math.round((blob.size / 1024) * 10) / 10 });
        reader.readAsDataURL(blob);
      }, "image/png", 0.92);
    };
    img.onerror = () => reject(new Error("Failed to load image"));
    img.src = URL.createObjectURL(file);
  });
}
export default function ThekkaSathi() {
  const [activeTab, setActiveTab] = useState<TabId>("letterhead");
  const [letterheadMode, setLetterheadMode] = useState<LetterheadMode>("letterhead");
  const [printMode, setPrintMode] = useState<PrintMode>("with-sign-stamp");
  const [procurementTier, setProcurementTier] = useState<ProcurementTier>("tierB-1s1e");
  const [isPrinting, setIsPrinting] = useState(false);
  const [isExporting, setIsExporting] = useState(false);
  const [uploadingSig, setUploadingSig] = useState(false);
  const [uploadingStamp, setUploadingStamp] = useState(false);
  const [contractor, setContractor] = useState<ContractorData>(DEFAULT_CONTRACTOR);
  const [turnover, setTurnover] = useState<TurnoverData>(DEFAULT_TURNOVER);
  const [experience, setExperience] = useState<ExperienceData>(DEFAULT_EXPERIENCE);
  const [financial, setFinancial] = useState<FinancialData>(DEFAULT_FINANCIAL);
  const [bidCapacity, setBidCapacity] = useState<BidCapacityData>(DEFAULT_BID_CAPACITY);
  const [security, setSecurity] = useState<SecurityData>(DEFAULT_SECURITY);
  const [bankGuarantee, setBankGuarantee] = useState<BankGuaranteeData>(DEFAULT_BG);
  const [declaration, setDeclaration] = useState<DeclarationData>(DEFAULT_DECLARATION);
  const [siteData, setSiteData] = useState<SiteData>(DEFAULT_SITE);
  const [jvPartners, setJvPartners] = useState<JvPartner[]>([{ name: "", share: "", country: "" }]);
  const [personnel, setPersonnel] = useState<PersonnelRow[]>(DEFAULT_PERSONNEL);
  const [equipment, setEquipment] = useState<EquipmentRow[]>(DEFAULT_EQUIPMENT);
  const [boqRows, setBoqRows] = useState<BoqRow[]>(DEFAULT_BOQ);
  const [boqAdjustPct, setBoqAdjustPct] = useState<string>("");
  const [bidForm, setBidForm] = useState<BidFormData>({
    quotedBidAmount: "", bidValidityDays: "90", bidSecurityAmount: "",
    bidSecurityValidityDays: "120", performanceSecurityAmount: "",
  });
  const [egp, setEgp] = useState<EgpChecklistData>(DEFAULT_EGP);
  const printRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    try {
      let raw = localStorage.getItem(STORAGE_KEY);
      if (!raw) {
        const legacy = localStorage.getItem("thekka_sathi_data");
        if (legacy) {
          try {
            const lp = JSON.parse(legacy);
            if (lp.contractor) {
              localStorage.setItem(STORAGE_KEY, legacy);
              raw = legacy;
            }
          } catch { /* ignore */ }
        }
      }
      if (raw) {
        const p = JSON.parse(raw);
        setContractor((prev) => ({ ...prev, ...p.contractor }));
        setTurnover((prev) => ({ ...prev, ...p.turnover }));
        setExperience((prev) => ({ ...prev, ...p.experience }));
        setFinancial((prev) => ({ ...prev, ...p.financial }));
        setBidCapacity((prev) => ({ ...prev, ...p.bidCapacity }));
        setSecurity((prev) => ({ ...prev, ...p.security }));
        setBankGuarantee((prev) => ({ ...prev, ...p.bankGuarantee }));
        setDeclaration((prev) => ({ ...prev, ...p.declaration }));
        setSiteData((prev) => ({ ...prev, ...p.siteData }));
        if (Array.isArray(p.jvPartners) && p.jvPartners.length) setJvPartners(p.jvPartners);
        if (Array.isArray(p.personnel) && p.personnel.length) setPersonnel(p.personnel);
        if (Array.isArray(p.equipment) && p.equipment.length) setEquipment(p.equipment);
        if (Array.isArray(p.boqRows) && p.boqRows.length) setBoqRows(p.boqRows);
        setBoqAdjustPct(p.boqAdjustPct || "");
        setBidForm((prev) => ({ ...prev, ...p.bidForm }));
        if (p.egp) setEgp((prev) => ({ ...prev, ...p.egp, jvPartnerDocs: p.egp.jvPartnerDocs || {} }));
        setLetterheadMode(p.letterheadMode || "letterhead");
        setPrintMode(p.printMode || "with-sign-stamp");
        if (p.procurementTier === "tierA-sealed" || p.procurementTier === "tierC-1s2e" || p.procurementTier === "tierB-1s1e") {
          setProcurementTier(p.procurementTier);
        }
      }
    } catch { /* ignore */ }
  }, []);

  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify({
        contractor, turnover, experience, financial, bidCapacity, security, bankGuarantee,
        declaration, siteData, jvPartners, personnel, equipment, boqRows, boqAdjustPct,
        bidForm, letterheadMode, printMode, procurementTier, egp,
      }));
    } catch { /* quota */ }
  }, [contractor, turnover, experience, financial, bidCapacity, security, bankGuarantee, declaration, siteData, jvPartners, personnel, equipment, boqRows, boqAdjustPct, bidForm, letterheadMode, printMode, procurementTier, egp]);

  const selectTier = (tier: ProcurementTier) => {
    setProcurementTier(tier);
    const d = TIER_DEFAULTS[tier];
    setBidForm((prev) => ({ ...prev, bidValidityDays: d.bidValidity, bidSecurityValidityDays: d.securityValidity }));
  };

  const estimatedCostNum = parseMoney(contractor.estimatedCost);
  const quotedBidNum = parseMoney(bidForm.quotedBidAmount);
  const isTierA = procurementTier === "tierA-sealed";
  const isTierB = procurementTier === "tierB-1s1e";
  const isTierC = procurementTier === "tierC-1s2e";
  const isTwoEnvelope = isTierC;
  const specificExpPct = estimatedCostNum > 20000000 ? 0.6 : 0.4;
  const specificExpRuleRef = specificExpPct === 0.6 ? "PPMO SBD Sep 2026 — >NRs. 20M (60%)" : "PPMO SBD Sep 2026 — NRs. 20M–100M (40%)";

  const belowPct = estimatedCostNum > 0 && quotedBidNum > 0 ? ((estimatedCostNum - quotedBidNum) / estimatedCostNum) * 100 : 0;
  const isLowBidDisqualified = belowPct > 30;

  const bestK = Math.min(10, Math.max(1, parseInt(turnover.bestK, 10) || 3));
  const turnoverYears = [1, 2, 3, 4, 5, 6, 7, 8, 9, 10].map((i) => ({
    value: parseMoney(turnover[`year${i}` as keyof TurnoverData] as string),
    factor: parseFloat(turnover[`escalationFactor${i}` as keyof TurnoverData] as string) || 1,
  }));
  const escalatedTurnovers = turnoverYears.map((y) => y.value * y.factor).filter((v) => v > 0).sort((x, y) => y - x);
  const bestKTurnovers = escalatedTurnovers.slice(0, bestK);
  const bestKSum = bestKTurnovers.reduce((s, v) => s + v, 0);
  const aact = bestKTurnovers.length > 0 ? bestKSum / bestK : 0;
  const aactRequired = parseMoney(turnover.requiredMinimum);
  const aactGap = aact - aactRequired;
  const aactPass = aactRequired > 0 ? aact >= aactRequired : false;

  const expValue = parseMoney(experience.contractValue);
  const expRequired = parseMoney(experience.requiredThreshold);
  const expEffectiveThreshold = expRequired * specificExpPct;
  const expGap = expValue - expEffectiveThreshold;
  const annualProductionRate = parseFloat(experience.annualProductionRate) || 0;
  const productionRatePass = annualProductionRate >= 80;
  const expPass = expRequired > 0 ? expValue >= expEffectiveThreshold && productionRatePass : false;

  const liquid = parseMoney(financial.liquidAssets);
  const loc = parseMoney(financial.lineOfCredit);
  const commitments = parseMoney(financial.currentCommitments);
  const requiredLiquid = parseMoney(financial.requiredLiquid);
  const financialResources = liquid + loc - commitments;
  const financialGap = financialResources - requiredLiquid;
  const financialPass = requiredLiquid > 0 ? financialResources >= requiredLiquid : financialResources >= 0;

  const a = parseMoney(bidCapacity.a);
  const n = parseMoney(bidCapacity.n);
  const b = parseMoney(bidCapacity.b);
  const bidCapacityVal = a * n * 1.5 - b;
  const bidCapacityGap = bidCapacityVal - quotedBidNum;
  const bidCapacityPass = quotedBidNum > 0 ? bidCapacityVal >= quotedBidNum : false;

  const bidSecurityRate = parseFloat(security.bidSecurityRate) || 2.5;
  const bidSecurityCalc = (quotedBidNum * bidSecurityRate) / 100;
  const performanceSecurityCalc = estimatedCostNum > 0 && quotedBidNum > 0
    ? belowPct > 15 ? 0.05 * quotedBidNum + 0.5 * (0.85 * estimatedCostNum - quotedBidNum) : 0.05 * quotedBidNum
    : 0;
  const frontLoadingAdditional = belowPct > 15 && estimatedCostNum > 0 && quotedBidNum > 0
    ? 0.5 * (0.85 * estimatedCostNum - quotedBidNum) : 0;

  const bidValidityDaysNum = parseInt(bidForm.bidValidityDays, 10) || 0;
  const bidSecurityValidityDaysNum = parseInt(bidForm.bidSecurityValidityDays, 10) || 0;
  const minBidSecurityValidity = bidValidityDaysNum + 30;
  const bidSecurityValidityPass = bidValidityDaysNum > 0 && bidSecurityValidityDaysNum >= minBidSecurityValidity;

  const bgAmount = parseMoney(bankGuarantee.amount);
  const bgValidityOk = (() => {
    if (!bankGuarantee.validityDate || bidValidityDaysNum <= 0) return false;
    const expiry = new Date(bankGuarantee.validityDate + "T00:00:00").getTime();
    const required = new Date(Date.now() + (bidValidityDaysNum + 30) * 86400000).getTime();
    return expiry >= required;
  })();
  const bgPass = bankGuarantee.bankName.trim() !== "" && bankGuarantee.guaranteeNo.trim() !== "" && bgAmount > 0 && bgValidityOk;

  const runningContractsNum = parseInt(declaration.runningContracts, 10) || 0;
  const saturationPass = runningContractsNum < 5;

  const boqTotal = boqRows.reduce((s, r) => s + parseMoney(r.qty) * parseMoney(r.rate), 0);
  const boqAdjustNum = parseFloat(boqAdjustPct) || 0;
  const boqAdjustedTotal = boqTotal * (1 + boqAdjustNum / 100);

  /* ── PPMO e-GP Mandatory Document Checklist & Non-Responsive Risk Gatekeeper ──
     ITB 21.1(b) Works 1S2E / ITB 23.1(b) Goods 1S2E — Note (a) & Note (b) enforcement */
  const isJV = egp.biddingMode === "jv";
  const jvShareTotal = jvPartners.reduce((s, x) => s + (parseFloat(x.share) || 0), 0);
  const jvShareValid = !isJV || Math.abs(jvShareTotal - 100) < 0.01;
  const authorizedRepName = egp.authorizedRepName.trim() || contractor.proprietorName;
  const authorizedRepDesignation = egp.authorizedRepDesignation.trim() || contractor.proprietorDesignation;
  const JV_DOC_DEFS = [
    { key: "companyReg", label: "Company Registration Certificate" },
    { key: "vatPan", label: "VAT / PAN Registration Certificate" },
    { key: "businessLicense", label: "Business Registration Licence (renewed)" },
    { key: "taxClearance", label: "Tax Clearance Certificate" },
    { key: "bolpatraId", label: "Bolpatra (e-GP) ID / Registration" },
    { key: "emailConsent", label: "Email Consent Confirmation (ITB 4.1)" },
  ] as const;
  const jvPartnerIndices = isJV ? [0, 1, 2].filter((i) => i < jvPartners.length) : [];
  const jvPartnerLabel = (i: number) => (i === 0 ? "Lead Partner" : `Partner ${i + 1}`);
  const jvPartnerName = (i: number) => (jvPartners[i]?.name || "").trim() || `${jvPartnerLabel(i)} (enter name in Section IV → ELI-2)`;
  let jvDocTotal = 0;
  let jvDocReady = 0;
  const jvMissingLabels: string[] = [];
  jvPartnerIndices.forEach((pi) => {
    JV_DOC_DEFS.forEach((d) => {
      jvDocTotal++;
      const k = `p${pi}-${d.key}`;
      if (egp.jvPartnerDocs[k]) jvDocReady++;
      else jvMissingLabels.push(`${jvPartnerLabel(pi)} — ${d.label}`);
    });
  });
  interface EgpItem { id: string; no: number; title: string; requirement: string; format: string; active: boolean; ready: boolean; note: string; }
  const egpTechItems: EgpItem[] = [
    { id: "techLetter", no: 1, title: "Letter of Technical Bid", requirement: "Mandatory", format: "PDF", active: true, ready: egp.techLetterReady, note: "Auto-linked to generated Letter of Technical Bid in Section IV (Form 1A) — no price disclosed." },
    { id: "bidSecurity", no: 2, title: "Bid Security / Bank Guarantee", requirement: "Mandatory", format: "PDF", active: true, ready: egp.bidSecurityReady && bgPass, note: `Verify BG amount ≥ NRs. ${fmt(parseMoney(bidForm.bidSecurityAmount))} & validity ≥ Bid Validity + 30 days (${minBidSecurityValidity}d). BG status: ${bgPass ? "PASS" : "NOT VERIFIED — complete Bank Guarantee Verification (Form 5)."}` },
    { id: "firmReg", no: 3, title: "Firm or Company Registration Certificate", requirement: "Mandatory", format: "PDF", active: true, ready: egp.firmRegReady, note: contractor.registrationNo ? `Reg. No. on profile: ${contractor.registrationNo}` : "Enter Registration No. in Master Profile, then upload scanned certificate." },
    { id: "vatPan", no: 4, title: "VAT and PAN Registration Certificate", requirement: egp.domesticBidder ? "Mandatory (for domestic bidders only)" : "Mandatory (for domestic bidders only) — N/A: foreign bidder", format: "PDF", active: egp.domesticBidder, ready: egp.vatPanReady, note: egp.domesticBidder ? (contractor.panVatNo ? `PAN/VAT on profile: ${contractor.panVatNo}` : "Enter PAN/VAT No. in Master Profile.") : "Not applicable — foreign bidder. Toggle Domestic Bidder in Tender Setup if this changes." },
    { id: "businessLicense", no: 5, title: "Business Registration Licence (Certificate)", requirement: "Mandatory", format: "PDF", active: true, ready: egp.businessLicenseReady, note: `Renewal fiscal year check: ${egp.businessLicenseRenewalFY} — licence must be renewed for the current fiscal year.` },
    { id: "taxClearance", no: 6, title: "Tax Clearance Certificate / Tax return submission evidence / evidence of time extension", requirement: egp.domesticBidder ? "Mandatory (for domestic bidders only)" : "Mandatory (for domestic bidders only) — N/A: foreign bidder", format: "PDF", active: egp.domesticBidder, ready: egp.taxClearanceReady, note: egp.domesticBidder ? `Fiscal Year: ${egp.taxClearanceFY} (e.g. 2081/82 or 2082/83). Upload tax clearance / return evidence / time-extension proof for ${egp.taxClearanceFY}.` : "Not applicable — foreign bidder." },
    { id: "poa", no: 7, title: "Power of Attorney of Bid Signatory", requirement: "Mandatory", format: "PDF", active: true, ready: egp.poaReady, note: "Auto-generated printable form in Section IV (Form 8) — print, sign, stamp & upload." },
    { id: "jvAgreement", no: 8, title: "Joint Venture (JV) Agreement", requirement: isJV ? "Conditional Mandatory — Mandatory in case of JV Bids Only (ACTIVE)" : "Conditional Mandatory (Mandatory in case of JV Bids Only)", format: "PDF", active: isJV, ready: egp.jvAgreementReady, note: isJV ? "JV mode active — auto-generated JV Agreement template in Section IV (Form 9), up to 3 partners." : "Auto-toggles to Mandatory when Bidding Mode = Joint Venture (JV)." },
    { id: "qualificationDocs", no: 9, title: "Qualification Documents (Profile data: financial details, contract details, etc. & Technical Proposal)", requirement: "Mandatory", format: "e-GP Profile + PDF", active: true, ready: egp.qualificationDocsReady, note: `Auto-linked to 10-Year Turnover (AACT ${aactPass ? "PASS" : "check"}), Specific Experience (${expPass ? "PASS" : "check"}) & Technical Proposal / Site Organization tabs.` },
    { id: "techAdditional", no: 10, title: "Additional documents specified in ITB 11.2 (i) / 12.2 (h)", requirement: egp.techAdditionalApplicable ? "Conditional Mandatory (If any) — ACTIVE per BDS" : "Conditional Mandatory (If any)", format: "PDF", active: egp.techAdditionalApplicable, ready: egp.techAdditionalReady, note: egp.techAdditionalApplicable ? (egp.techAdditionalNote || "BDS specifies extra document(s) — e.g. Manufacturer Authorization, Site Visit Certificate, Self-Declaration.") : "Toggle ON only if the BDS specifies extra documents (e.g. Manufacturer Authorization, Site Visit Certificate, Self-Declaration)." },
  ];
  const egpPriceItems: EgpItem[] = [
    { id: "priceLetter", no: 1, title: "Letter of Price Bid", requirement: "Mandatory", format: "PDF", active: true, ready: egp.priceLetterReady, note: "Auto-linked to generated Letter of Price Bid in Section IV (Form 1B)." },
    { id: "boq", no: 2, title: "Completed Bill of Quantities (BoQ) / Price Schedule", requirement: "Mandatory", format: "Online Forms / Excel", active: true, ready: egp.boqReady && boqTotal > 0, note: `Auto-linked to Quoted BoQ (Form 7) — BoQ total: NRs. ${fmt(boqTotal)}${boqTotal > 0 ? "" : " (enter qty × rate for at least one item)"}.` },
    { id: "priceAdjustment", no: 3, title: "Price Adjustment Table", requirement: egp.priceAdjustmentApplicable ? "Conditional Mandatory (If applicable per BDS ITB 14.6 / 15.4) — ACTIVE" : "Conditional Mandatory (If applicable per BDS ITB 14.6 / 15.4)", format: "Online Forms", active: egp.priceAdjustmentApplicable, ready: egp.priceAdjustmentReady, note: egp.priceAdjustmentApplicable ? "Price Adjustment enabled in Tender Setup — complete the Price Adjustment Table in e-GP Online Forms." : "Auto-toggles to Mandatory when Price Adjustment is enabled in Tender Setup below." },
    { id: "priceAdditional", no: 4, title: "Additional Documents specified in ITB 11.3 (e) / 12.3 (c)", requirement: egp.priceAdditionalApplicable ? "Conditional Mandatory (If any) — ACTIVE per BDS" : "Conditional Mandatory (If any)", format: "PDF", active: egp.priceAdditionalApplicable, ready: egp.priceAdditionalReady, note: egp.priceAdditionalApplicable ? (egp.priceAdditionalNote || "BDS specifies extra price-bid document(s).") : "Toggle ON only if the BDS specifies extra price-bid documents." },
  ];
  const egpActiveItems = [...egpTechItems, ...egpPriceItems].filter((i) => i.active);
  const egpReadyCount = egpActiveItems.filter((i) => i.ready).length;
  const egpMissingItems = egpActiveItems.filter((i) => !i.ready);
  const egpTotalForScore = egpActiveItems.length + jvDocTotal;
  const egpReadyForScore = egpReadyCount + jvDocReady;
  const egpScore = egpTotalForScore > 0 ? Math.round((egpReadyForScore / egpTotalForScore) * 100) : 0;
  const egpNonResponsiveRisk = egpMissingItems.length > 0 || jvMissingLabels.length > 0 || (isJV && !jvShareValid);
  const setEgpReady = (field: keyof EgpChecklistData, v: boolean) => setEgp((p) => ({ ...p, [field]: v }));

  const handleSignatureUpload = async (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0]; if (!file) return;
    setUploadingSig(true);
    try {
      const result = await removeWhiteBackground(file);
      setContractor((prev) => ({ ...prev, signatureDataUrl: result.dataUrl }));
      toast.success(`Signature uploaded (${result.sizeKB} KB)`);
    } catch { toast.error("Failed to process signature image"); }
    finally { setUploadingSig(false); e.currentTarget.value = ""; }
  };
  const handleStampUpload = async (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0]; if (!file) return;
    setUploadingStamp(true);
    try {
      const result = await removeWhiteBackground(file);
      setContractor((prev) => ({ ...prev, stampDataUrl: result.dataUrl }));
      toast.success(`Company stamp uploaded (${result.sizeKB} KB)`);
    } catch { toast.error("Failed to process stamp image"); }
    finally { setUploadingStamp(false); e.currentTarget.value = ""; }
  };
  const handlePrint = useCallback(() => {
    setIsPrinting(true);
    setTimeout(() => { window.print(); setIsPrinting(false); }, 100);
  }, []);
  const handleBack = () => { window.location.href = "/"; };

  const handleExportExcel = useCallback(() => {
    setIsExporting(true);
    setTimeout(() => {
      try {
        const num = (v: string) => parseMoney(v) || 0;
        const wb = XLSX.utils.book_new();

        /* Sheet 1: Summary_Gap_Analysis — live formulas */
        const ws1 = XLSX.utils.aoa_to_sheet([
          ["Thekka Sathi — PPMO SBD (Revised September 2026) — Summary & Gap Analysis (अपुग / बचत गणना)", "", "", "", ""],
          ["Firm (EN)", contractor.firmNameEn, "", "", ""],
          ["Firm (NP)", contractor.firmNameNp, "", "", ""],
          ["Address", contractor.address, "", "", ""],
          ["Proprietor / Signatory", contractor.proprietorName, "", "", ""],
          ["Designation", contractor.proprietorDesignation, "", "", ""],
          ["PAN / VAT No.", contractor.panVatNo, "", "", ""],
          ["Registration No.", contractor.registrationNo, "", "", ""],
          ["Employer", contractor.employerName, "", "", ""],
          ["Contract Identification No.", contractor.contractId, "", "", ""],
          ["Name of Contract / Project", contractor.projectName, "", "", ""],
          ["Procurement Tier (PPMO Sep 2026)", TIER_LABELS[procurementTier], "", "", ""],
          ["Estimated Cost (NRs.)", num(contractor.estimatedCost), "", "", ""],
          ["Quoted Bid Amount (NRs.)", num(bidForm.quotedBidAmount), "", "", ""],
          ["Bid Validity (days)", bidValidityDaysNum, "", "", ""],
          ["Bid Security Validity (days)", bidSecurityValidityDaysNum, "", "", ""],
          ["Min. Bid Security Validity = Bid Validity + 30", "", { t: "n", f: "B15+30" }, "", '=IF(B16>=C17,"PASS","FAIL")'],
          ["Below % vs Estimate (ITB 32.2 / 35.2)", "", { t: "n", f: "IF(B13=0,0,(B13-B14)/B13*100)" }, 30, '=IF(C18>30,"DISQUALIFIED — >30% below (ITB 32.2/35.2)","OK")'],
          ["Performance Security (NRs.)", "", { t: "n", f: "IF(C18<=15,0.05*B14,0.05*B14+0.5*((0.85*B13)-B14))" }, "", ""],
          ["Front-loading additional security info (ITB 26.1 / 35.5) (NRs.)", "", { t: "n", f: "IF(C18<=15,0,0.5*((0.85*B13)-B14))" }, "", ""],
          ["Bid Security Calc (NRs.)", "", { t: "n", f: "B14*" + bidSecurityRate + "/100" }, "", ""],
          ["", "", "", "", ""],
          ["Criterion", "Required (NRs.)", "Bidder Calculated (NRs.)", "Surplus पुग/बचत / Shortfall अपुग (NRs.)", "Status"],
          ["AACT — Best K of last 10 years (FIN-2)", num(turnover.requiredMinimum), { t: "n", f: "'Turnover_10_Years'!C14" }, { t: "n", f: "C24-B24" }, '=IF(C24>=B24,"PASS","SHORTFALL")'],
          ["Specific Experience (40% / 60% rule)", { t: "n", f: "'Bid_Capacity_Finances'!B21*" + specificExpPct }, num(experience.contractValue), { t: "n", f: "C25-B25" }, '=IF(AND(C25>=B25,B26>=80),"PASS","SHORTFALL")'],
          ["Annual Production Rate (%) — must be >= 80", 80, num(experience.annualProductionRate), { t: "n", f: "C26-B26" }, '=IF(C26>=B26,"PASS","SHORTFALL")'],
          ["Liquid Assets / Line of Credit (net)", num(financial.requiredLiquid), { t: "n", f: "'Bid_Capacity_Finances'!C8" }, { t: "n", f: "C27-B27" }, '=IF(C27>=B27,"PASS","SHORTFALL")'],
          ["Bid Capacity = (A x N x 1.5) - B", num(bidForm.quotedBidAmount), { t: "n", f: "'Bid_Capacity_Finances'!C15" }, { t: "n", f: "C28-B28" }, '=IF(C28>=B28,"PASS","SHORTFALL")'],
          ["Bank Guarantee Amount (verification only)", num(bidForm.bidSecurityAmount), num(bankGuarantee.amount), { t: "n", f: "C29-B29" }, '=IF(C29>=B29,"PASS","SHORTFALL")'],
          ["Running open-competitive contracts (< 5, ITB 4.10/4.11)", 5, runningContractsNum, { t: "n", f: "B30-C30" }, '=IF(C30<5,"PASS","SHORTFALL")'],
          ["", "", "", "", ""],
          ["Bank Guarantee Verification (bank issues BG on its own letterhead — no BG template generated)", "", "", "", ""],
          ["Bank Name", bankGuarantee.bankName, "", "", ""],
          ["Guarantee No.", bankGuarantee.guaranteeNo, "", "", ""],
          ["BG Amount (NRs.)", num(bankGuarantee.amount), "", "", ""],
          ["BG Validity Date", bankGuarantee.validityDate, "", "", ""],
          ["Required: BG validity >= Bid Validity + 30 days", bidValidityDaysNum + 30, "days", "", ""],
        ]);
        XLSX.utils.book_append_sheet(wb, ws1, "Summary_Gap_Analysis");

        /* Sheet 2: Turnover_10_Years (FIN-2) — live formulas */
        const tRows: (string | number | { t: string; f: string })[][] = [
          ["FIN-2 — 10-Year Annual Construction Turnover (VAT-exclusive, NRB-escalated)", "", "", "", ""],
          ["Fiscal Year", "Raw Turnover (NRs.)", "Escalated Turnover = Raw x Factor", "NRB Escalation Factor", ""],
        ];
        for (let i = 1; i <= 10; i++) {
          const r = i + 2;
          tRows.push([
            "Year " + i,
            num(turnover[`year${i}` as keyof TurnoverData] as string),
            { t: "n", f: "B" + r + "*D" + r },
            parseFloat(turnover[`escalationFactor${i}` as keyof TurnoverData] as string) || 1,
            "",
          ]);
        }
        tRows.push(["Best K (configurable 1-10)", bestK, "", "", ""]);
        const largeParts: string[] = [];
        for (let k = 1; k <= bestK; k++) largeParts.push("LARGE(C3:C12," + k + ")");
        tRows.push(["AACT = AVERAGE of top K escalated years", "", { t: "n", f: "AVERAGE(" + largeParts.join(",") + ")" }, "", ""]);
        tRows.push(["Required AACT (NRs.)", num(turnover.requiredMinimum), "", "", ""]);
        tRows.push(["Surplus / Shortfall (NRs.)", "", { t: "n", f: "C14-B15" }, "", '=IF(C14>=B15,"PASS","SHORTFALL")']);
        const ws2 = XLSX.utils.aoa_to_sheet(tRows);
        XLSX.utils.book_append_sheet(wb, ws2, "Turnover_10_Years");

        /* Sheet 3: Bid_Capacity_Finances — live formulas */
        const ws3 = XLSX.utils.aoa_to_sheet([
          ["Bid Capacity & Financial Resources (PPMO SBD Sep 2026)", "", "", "", ""],
          ["Financial Resources", "", "", "", ""],
          ["Liquid Assets (NRs.)", num(financial.liquidAssets), "", "", ""],
          ["Line of Credit (NRs.)", num(financial.lineOfCredit), "", "", ""],
          ["Current Commitments B (NRs.)", num(financial.currentCommitments), "", "", ""],
          ["Required Liquid Assets / Line of Credit (NRs.)", num(financial.requiredLiquid), "", "", ""],
          ["", "", "", "", ""],
          ["Net Liquid Assets = Liquid + Credit - Commitments", "", { t: "n", f: "B3+B4-B5" }, "", '=IF(C8>=B6,"PASS","SHORTFALL")'],
          ["Surplus / Shortfall (NRs.)", "", { t: "n", f: "C8-B6" }, "", ""],
          ["", "", "", "", ""],
          ["Bid Capacity = (A x N x 1.5) - B", "", "", "", ""],
          ["A: Max Annual Turnover (NRs.)", num(bidCapacity.a), "", "", ""],
          ["N: Contract Duration (years)", num(bidCapacity.n), "", "", ""],
          ["B: Current Commitments (NRs.)", num(bidCapacity.b), "", "", ""],
          ["Bid Capacity", "", { t: "n", f: "(B12*B13*1.5)-B14" }, "", '=IF(C15>=B16,"PASS","SHORTFALL")'],
          ["Quoted Bid Price (NRs.)", num(bidForm.quotedBidAmount), "", "", ""],
          ["Surplus / Shortfall (NRs.)", "", { t: "n", f: "C15-B16" }, "", ""],
          ["", "", "", "", ""],
          ["Specific Experience", "", "", "", ""],
          ["Similar Contract Value (NRs.)", num(experience.contractValue), "", "", ""],
          ["Estimated Cost excl. VAT (NRs.)", num(experience.requiredThreshold), "", "", ""],
          ["Required % (40% for 20M-100M / 60% for >100M)", specificExpPct, "", "", ""],
          ["Effective Threshold = Estimate x %", "", { t: "n", f: "B21*B22" }, "", ""],
          ["Annual Production Rate (%)", num(experience.annualProductionRate), "", "", ""],
          ["Experience Status", "", "", "", '=IF(AND(B20>=C23,B24>=80),"PASS","SHORTFALL")'],
          ["Surplus / Shortfall (NRs.)", "", { t: "n", f: "B20-C23" }, "", ""],
        ]);
        XLSX.utils.book_append_sheet(wb, ws3, "Bid_Capacity_Finances");

        /* Sheet 4: Quoted_BoQ — live formulas */
        const qRows: (string | number | { t: string; f: string })[][] = [
          ["Priced Bill of Quantities (BoQ) — PPMO SBD Sep 2026", "", "", "", "", ""],
          ["Item No.", "Description", "Unit", "Quantity", "Rate (NRs.)", "Amount (NRs.)"],
        ];
        boqRows.forEach((row, idx) => {
          const r = idx + 3;
          qRows.push([row.no, row.desc, row.unit, num(row.qty), num(row.rate), { t: "n", f: "D" + r + "*E" + r }]);
        });
        const firstDataRow = 3;
        const lastDataRow = boqRows.length + 2;
        const totalRow = lastDataRow + 1;
        const adjRow = totalRow + 1;
        const adjTotalRow = totalRow + 2;
        qRows.push(["", "Total BoQ Amount", "", "", "", { t: "n", f: "SUM(F" + firstDataRow + ":F" + lastDataRow + ")" }]);
        qRows.push(["", "Below/Above % adjustment", "", "", boqAdjustNum, ""]);
        qRows.push(["", "Adjusted Total", "", "", "", { t: "n", f: "F" + totalRow + "*(1+E" + adjRow + "/100)" }]);
        qRows.push(["", "Estimated Cost (NRs.)", "", "", "", num(contractor.estimatedCost)]);
        qRows.push(["", "Below % vs Estimate (ITB 32.2 / 35.2)", "", "", "", { t: "n", f: "IF(F" + (adjTotalRow + 1) + "=0,0,(F" + (adjTotalRow + 1) + "-F" + adjTotalRow + ")/F" + (adjTotalRow + 1) + "*100)" }]);
        qRows.push(["", "30% Disqualification Alert", "", "", "", '=IF(F' + (adjTotalRow + 2) + '>30,"DISQUALIFIED — >30% below estimate (ITB 32.2/35.2)","OK")']);
        qRows.push(["", "Performance Security (NRs.)", "", "", "", { t: "n", f: "IF(F" + (adjTotalRow + 2) + "<=15,0.05*F" + adjTotalRow + ",0.05*F" + adjTotalRow + "+0.5*((0.85*F" + (adjTotalRow + 1) + ")-F" + adjTotalRow + "))" }]);
        const ws4 = XLSX.utils.aoa_to_sheet(qRows);
        XLSX.utils.book_append_sheet(wb, ws4, "Quoted_BoQ");

        /* Sheet 5: eGP_Checklist — PPMO e-GP Pre-Submission Audit (ITB 21.1(b) / 23.1(b)) */
        const eRows: (string | number)[][] = [
          ["PPMO e-GP Pre-Submission Audit Checklist — ITB 21.1(b) Works 1S2E / ITB 23.1(b) Goods 1S2E", "", "", "", "", ""],
          ["Firm", contractor.firmNameEn, "", "", "", ""],
          ["Contract Identification No.", contractor.contractId, "", "", "", ""],
          ["Name of Contract / Project", contractor.projectName, "", "", "", ""],
          ["Bidding Mode", isJV ? "Joint Venture (JV — Up to 3 Partners)" : "Single Entity", "", "", "", ""],
          ["e-GP Readiness Score", egpScore + "% (" + egpReadyForScore + "/" + egpTotalForScore + ")", "", "", "", ""],
          ["Non-Responsive Risk (Note a)", egpNonResponsiveRisk ? "⚠️ NON-RESPONSIVE RISK (Note a): Missing mandatory document(s) will cause automatic bid rejection during Technical Evaluation." : "CLEAR — all active mandatory documents ready", "", "", "", ""],
          ["Confidentiality Guard (ITB 11.5 / 12.5)", "Do NOT upload any price/BoQ details inside the Technical Bid envelope/PDFs.", "", "", "", ""],
          ["", "", "", "", "", ""],
          ["Part A — Technical Bid Documents (ITB 21.1 / 23.1)", "Requirement", "Format", "Status", "Note", ""],
        ];
        egpTechItems.forEach((it) => {
          eRows.push(["A" + it.no + ". " + it.title, it.requirement, it.format, !it.active ? "N/A" : it.ready ? "READY" : "MISSING", it.note, ""]);
        });
        eRows.push(["Part B — Price Bid Documents (ITB 21.1 / 23.1)", "Requirement", "Format", "Status", "Note", ""]);
        egpPriceItems.forEach((it) => {
          eRows.push(["B" + it.no + ". " + it.title, it.requirement, it.format, !it.active ? "N/A" : it.ready ? "READY" : "MISSING", it.note, ""]);
        });
        if (isJV) {
          eRows.push(["Note (b) — JV Partner-wise Document Verification", "", "", "", "", ""]);
          jvPartnerIndices.forEach((pi) => {
            JV_DOC_DEFS.forEach((d) => {
              const k = `p${pi}-${d.key}`;
              eRows.push([`${jvPartnerLabel(pi)} (${jvPartnerName(pi)}) — ${d.label}`, "Mandatory (Note b)", "PDF", egp.jvPartnerDocs[k] ? "READY" : "MISSING", "", ""]);
            });
          });
          eRows.push(["JV Share Total", jvShareTotal + "%", jvShareValid ? "PASS (=100%)" : "FAIL (must sum to 100%)", "", "", ""]);
        }
        eRows.push(["Business Licence Renewal FY", egp.businessLicenseRenewalFY, "", "", "", ""]);
        eRows.push(["Tax Clearance FY", egp.taxClearanceFY, "", "", "", ""]);
        eRows.push(["Authorized Representative (PoA)", authorizedRepName, authorizedRepDesignation, "", "", ""]);
        const ws5 = XLSX.utils.aoa_to_sheet(eRows);
        XLSX.utils.book_append_sheet(wb, ws5, "eGP_Checklist");

        wb.Workbook = wb.Workbook || {};
        wb.Workbook.FullCalcOnLoad = true;
        const fileName = isTierA
          ? "Thekka_Sathi_TierA_Sealed_Quotation_PPMS_Sep2026.xlsx"
          : isTierB
            ? "Thekka_Sathi_TierB_NCB_1S1E_PPMS_Sep2026.xlsx"
            : "Thekka_Sathi_TierC_NCB_1S2E_PPMS_Sep2026.xlsx";
        XLSX.writeFile(wb, fileName);
        toast.success("Linked Excel exported — Summary_Gap_Analysis, Turnover_10_Years, Bid_Capacity_Finances, Quoted_BoQ, eGP_Checklist (live formulas, fullCalcOnLoad)");
      } catch {
        toast.error("Failed to export Excel workbook");
      } finally { setIsExporting(false); }
    }, 100);
  }, [contractor, bidForm, turnover, experience, financial, bidCapacity, bankGuarantee, boqRows, boqAdjustPct, procurementTier, isTierA, isTierB, bidValidityDaysNum, bidSecurityValidityDaysNum, bidSecurityRate, specificExpPct, bestK, runningContractsNum, egp, egpTechItems, egpPriceItems, egpScore, egpReadyForScore, egpTotalForScore, egpNonResponsiveRisk, isJV, jvPartnerIndices, jvShareTotal, jvShareValid, authorizedRepName, authorizedRepDesignation]);

  const statusBadge = (pass: boolean | null) => {
    if (pass === null) return <Badge variant="secondary">—</Badge>;
    return pass ? <Badge variant="success">PASS</Badge> : <Badge variant="destructive">SHORTFALL</Badge>;
  };
  const moneyInput = (value: string, onChange: (v: string) => void, label?: string) => (
    <div className="space-y-1">
      {label && <Label className="text-xs font-medium text-muted-foreground">{label}</Label>}
      <Input type="text" value={value} onChange={(e) => onChange(e.target.value.replace(/[^0-9.]/g, ""))} className="text-right" placeholder="0.00" />
    </div>
  );
  const gapRow = (label: string, required: number, calculated: number, pass: boolean) => {
    const gap = calculated - required;
    return (
      <div key={label} className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-slate-200 bg-white px-3 py-2">
        <div className="min-w-[220px]">
          <p className="text-sm font-semibold text-slate-900">{label}</p>
          <p className="text-xs text-slate-500">Required: NRs. {fmt(required)} · Bidder: NRs. {fmt(calculated)}</p>
        </div>
        <div className="text-right">
          <p className={cn("text-sm font-bold", gap >= 0 ? "text-emerald-700" : "text-red-700")}>
            {gap >= 0 ? `पुग / बचत (Surplus): NRs. ${fmt(gap)}` : `अपुग रकम (Shortfall): NRs. ${fmt(Math.abs(gap))}`}
          </p>
        </div>
        {statusBadge(pass)}
      </div>
    );
  };
  const renderTabLetterhead = () => (
    <div className="space-y-6">
      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2"><Building className="w-5 h-5" /> Contractor Letterhead &amp; Master Profile</CardTitle>
          <CardDescription>Enter firm details once — saved in localStorage and auto-populated on every Section IV form. PAN/VAT, Reg. No., Proprietor/Signatory, Signature PNG and Company Stamp PNG.</CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4">
            <div className="space-y-1"><Label>Firm / Company Name (English)</Label><Input value={contractor.firmNameEn} onChange={(e) => setContractor((p) => ({ ...p, firmNameEn: e.target.value }))} placeholder="e.g. Himalayan Construction Pvt. Ltd." /></div>
            <div className="space-y-1"><Label>फर्म / कम्पनीको नाम (नेपाली)</Label><Input value={contractor.firmNameNp} onChange={(e) => setContractor((p) => ({ ...p, firmNameNp: e.target.value }))} placeholder="e.g. हिमालयन निर्माण प्रा.लि." /></div>
            <div className="space-y-1"><Label>Address / ठेगाना</Label><Input value={contractor.address} onChange={(e) => setContractor((p) => ({ ...p, address: e.target.value }))} placeholder="Ward No., Municipality, District" /></div>
            <div className="space-y-1"><Label>Proprietor / Authorized Signatory</Label><Input value={contractor.proprietorName} onChange={(e) => setContractor((p) => ({ ...p, proprietorName: e.target.value }))} placeholder="Full name" /></div>
            <div className="space-y-1"><Label>Designation / पद</Label><Input value={contractor.proprietorDesignation} onChange={(e) => setContractor((p) => ({ ...p, proprietorDesignation: e.target.value }))} placeholder="e.g. Proprietor / Authorized Representative" /></div>
            <div className="space-y-1"><Label>Phone / फोन</Label><Input type="tel" value={contractor.phone} onChange={(e) => setContractor((p) => ({ ...p, phone: e.target.value }))} placeholder="98xxxxxxxx" /></div>
            <div className="space-y-1"><Label>Email / इमेल</Label><Input type="email" value={contractor.email} onChange={(e) => setContractor((p) => ({ ...p, email: e.target.value }))} placeholder="info@example.com" /></div>
            <div className="space-y-1"><Label>PAN / VAT No.</Label><Input value={contractor.panVatNo} onChange={(e) => setContractor((p) => ({ ...p, panVatNo: e.target.value }))} placeholder="e.g. 609xxxxxx" /></div>
            <div className="space-y-1"><Label>Registration No. / दर्ता नम्बर</Label><Input value={contractor.registrationNo} onChange={(e) => setContractor((p) => ({ ...p, registrationNo: e.target.value }))} placeholder="e.g. 123456/078/79" /></div>
          </div>
          <Separator orientation="horizontal" className="my-4" />
          <div className="space-y-1">
            <Label className="font-medium">Smart Tender Setup — auto-populates all Section IV forms</Label>
            <p className="text-xs text-muted-foreground">As soon as Employer Name, Contract Identification No. and Name of Contract / Project are entered, every form below fills automatically.</p>
          </div>
          <div className="rounded-xl border border-slate-200 bg-slate-50 p-4 space-y-3">
            <div>
              <Label className="font-semibold text-slate-900">Procurement Tier Selector — PPMO SBD (Revised September 2026)</Label>
              <p className="text-xs text-slate-500 mt-1">Tier A Sealed Quotation ≤ NRs. 2M (45/75 days) · Tier B NCB 1S1E ≤ NRs. 20M (90/120 days) · Tier C NCB 1S2E &gt; NRs. 20M (90/120 days, separate Technical &amp; Price letters).</p>
            </div>
            <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
              <button type="button" onClick={() => selectTier("tierA-sealed")} aria-pressed={isTierA} className={cn("text-left rounded-xl border-2 p-4 transition bg-white", isTierA ? "border-emerald-600 ring-2 ring-emerald-100" : "border-slate-200 hover:border-slate-300")}>
                <span className="flex items-center justify-between gap-2"><span className="font-semibold text-sm text-slate-900">Tier A — Sealed Quotation</span>{isTierA && <Badge className="bg-emerald-600 text-white">Selected</Badge>}</span>
                <span className="block text-xs text-slate-600 mt-1">Up to NRs. 2 Million · Bid Validity 45 days · Bid Security 75 days (45+30)</span>
                <span className="block text-xs text-slate-500 mt-2 leading-relaxed">Simplified quotation forms. No separate technical/price envelopes.</span>
              </button>
              <button type="button" onClick={() => selectTier("tierB-1s1e")} aria-pressed={isTierB} className={cn("text-left rounded-xl border-2 p-4 transition bg-white", isTierB ? "border-indigo-600 ring-2 ring-indigo-100" : "border-slate-200 hover:border-slate-300")}>
                <span className="flex items-center justify-between gap-2"><span className="font-semibold text-sm text-slate-900">Tier B — NCB 1S1E</span>{isTierB && <Badge className="bg-indigo-600 text-white">Selected</Badge>}</span>
                <span className="block text-xs text-slate-600 mt-1">Up to NRs. 20 Million — Single Envelope · Bid Validity 90 days · Bid Security 120 days (90+30)</span>
                <span className="block text-xs text-slate-500 mt-2 leading-relaxed">Single-envelope Letter of Bid with full Section IV forms + EQC gap analysis.</span>
              </button>
              <button type="button" onClick={() => selectTier("tierC-1s2e")} aria-pressed={isTierC} className={cn("text-left rounded-xl border-2 p-4 transition bg-white", isTierC ? "border-violet-600 ring-2 ring-violet-100" : "border-slate-200 hover:border-slate-300")}>
                <span className="flex items-center justify-between gap-2"><span className="font-semibold text-sm text-slate-900">Tier C — NCB 1S2E</span>{isTierC && <Badge className="bg-violet-600 text-white">Selected</Badge>}</span>
                <span className="block text-xs text-slate-600 mt-1">Above NRs. 20 Million — Two Envelope · Bid Validity 90 days · Bid Security 120 days (90+30)</span>
                <span className="block text-xs text-slate-500 mt-2 leading-relaxed">Separate Letter of Technical Bid (no price disclosed) and Letter of Price Bid.</span>
              </button>
            </div>
            {isTierA && <p className="text-xs leading-relaxed text-emerald-900 bg-emerald-50 border border-emerald-200 rounded-lg px-3 py-2">Tier A — Sealed Quotation (up to NRs. 2 Million): Bid Validity 45 days, Bid Security Validity 75 days (45+30).</p>}
            {isTierB && <p className="text-xs leading-relaxed text-indigo-900 bg-indigo-50 border border-indigo-200 rounded-lg px-3 py-2">Tier B — NCB 1S1E (up to NRs. 20 Million, Single Envelope): Bid Validity 90 days, Bid Security Validity 120 days (90+30).</p>}
            {isTierC && <p className="text-xs leading-relaxed text-violet-900 bg-violet-50 border border-violet-200 rounded-lg px-3 py-2">Tier C — NCB 1S2E (above NRs. 20 Million, Two Envelope): separate Letter of Technical Bid (no price disclosed) and Letter of Price Bid. Bid Validity 90 days, Bid Security Validity 120 days (90+30).</p>}
          </div>
          <div className="rounded-xl border border-slate-200 bg-white p-4 space-y-3">
            <div>
              <Label className="font-semibold text-slate-900">e-GP Tender Setup — Bidding Mode, Domestic Bidder &amp; Price Adjustment (drives the e-GP Checklist)</Label>
              <p className="text-xs text-slate-500 mt-1">These toggles auto-activate conditional-mandatory documents in the <strong>e-GP Submission Checklist (ITB 21.1 / 23.1)</strong> tab: JV Agreement (Note b), VAT/PAN &amp; Tax Clearance (domestic only), and Price Adjustment Table (BDS ITB 14.6 / 15.4).</p>
            </div>
            <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
              <div className="space-y-1">
                <Label>Bidding Mode</Label>
                <div className="flex bg-slate-100 rounded-lg border border-slate-200 overflow-hidden">
                  <Button type="button" variant={egp.biddingMode === "single" ? "default" : "outline"} size="sm" onClick={() => setEgp((p) => ({ ...p, biddingMode: "single" }))} className={cn("flex-1 px-2 text-xs font-medium", egp.biddingMode === "single" && "bg-slate-900 hover:bg-slate-800 text-white")}>Single Entity</Button>
                  <Button type="button" variant={egp.biddingMode === "jv" ? "default" : "outline"} size="sm" onClick={() => setEgp((p) => ({ ...p, biddingMode: "jv" }))} className={cn("flex-1 px-2 text-xs font-medium", egp.biddingMode === "jv" && "bg-violet-600 hover:bg-violet-700 text-white")}>Joint Venture (JV — Up to 3 Partners)</Button>
                </div>
                <p className="text-[11px] text-slate-500">{isJV ? "JV mode: JV Agreement becomes Mandatory + Note (b) partner-wise verification rows activate." : "Single Entity: JV Agreement is N/A."}</p>
              </div>
              <div className="space-y-1">
                <Label>Bidder Type</Label>
                <div className="flex bg-slate-100 rounded-lg border border-slate-200 overflow-hidden">
                  <Button type="button" variant={egp.domesticBidder ? "default" : "outline"} size="sm" onClick={() => setEgp((p) => ({ ...p, domesticBidder: true }))} className={cn("flex-1 px-2 text-xs font-medium", egp.domesticBidder && "bg-emerald-600 hover:bg-emerald-700 text-white")}>Domestic Bidder</Button>
                  <Button type="button" variant={!egp.domesticBidder ? "default" : "outline"} size="sm" onClick={() => setEgp((p) => ({ ...p, domesticBidder: false }))} className={cn("flex-1 px-2 text-xs font-medium", !egp.domesticBidder && "bg-slate-900 hover:bg-slate-800 text-white")}>Foreign Bidder</Button>
                </div>
                <p className="text-[11px] text-slate-500">VAT/PAN &amp; Tax Clearance are Mandatory for domestic bidders only.</p>
              </div>
              <div className="space-y-1">
                <Label>Price Adjustment (BDS ITB 14.6 / 15.4)</Label>
                <div className="flex bg-slate-100 rounded-lg border border-slate-200 overflow-hidden">
                  <Button type="button" variant={!egp.priceAdjustmentApplicable ? "default" : "outline"} size="sm" onClick={() => setEgp((p) => ({ ...p, priceAdjustmentApplicable: false }))} className={cn("flex-1 px-2 text-xs font-medium", !egp.priceAdjustmentApplicable && "bg-slate-900 hover:bg-slate-800 text-white")}>Not Applicable</Button>
                  <Button type="button" variant={egp.priceAdjustmentApplicable ? "default" : "outline"} size="sm" onClick={() => setEgp((p) => ({ ...p, priceAdjustmentApplicable: true }))} className={cn("flex-1 px-2 text-xs font-medium", egp.priceAdjustmentApplicable && "bg-amber-600 hover:bg-amber-700 text-white")}>Applicable — Mandatory</Button>
                </div>
                <p className="text-[11px] text-slate-500">When enabled, the Price Adjustment Table becomes Conditional Mandatory in the Price Bid.</p>
              </div>
            </div>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
              <div className="space-y-1"><Label>Business Registration Licence — Renewal Fiscal Year</Label>
                <Select value={egp.businessLicenseRenewalFY} onValueChange={(v) => setEgp((p) => ({ ...p, businessLicenseRenewalFY: v }))}>
                  <SelectTrigger className="w-full"><SelectValue /></SelectTrigger>
                  <SelectContent>
                    <SelectItem value="2080/81">2080/81</SelectItem>
                    <SelectItem value="2081/82">2081/82</SelectItem>
                    <SelectItem value="2082/83">2082/83</SelectItem>
                    <SelectItem value="2083/84">2083/84</SelectItem>
                  </SelectContent>
                </Select>
              </div>
              <div className="space-y-1"><Label>Tax Clearance Certificate — Fiscal Year</Label>
                <Select value={egp.taxClearanceFY} onValueChange={(v) => setEgp((p) => ({ ...p, taxClearanceFY: v }))}>
                  <SelectTrigger className="w-full"><SelectValue /></SelectTrigger>
                  <SelectContent>
                    <SelectItem value="2080/81">2080/81</SelectItem>
                    <SelectItem value="2081/82">2081/82</SelectItem>
                    <SelectItem value="2082/83">2082/83</SelectItem>
                    <SelectItem value="2083/84">2083/84</SelectItem>
                  </SelectContent>
                </Select>
              </div>
            </div>
          </div>
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4">
            <div className="space-y-1"><Label>Employer Name / कार्यालयको नाम</Label><Input value={contractor.employerName} onChange={(e) => setContractor((p) => ({ ...p, employerName: e.target.value }))} placeholder="e.g. Rural Municipality" /></div>
            <div className="space-y-1"><Label>Contract Identification No.</Label><Input value={contractor.contractId} onChange={(e) => setContractor((p) => ({ ...p, contractId: e.target.value }))} placeholder="e.g. NCB/Works/084/01" /></div>
            <div className="space-y-1"><Label>Name of Contract / Project</Label><Input value={contractor.projectName} onChange={(e) => setContractor((p) => ({ ...p, projectName: e.target.value }))} placeholder="e.g. Road Gravelling Work" /></div>
            <div className="space-y-1"><Label>Estimated Cost (NRs.) / अनुमानित लागत</Label><Input type="text" value={contractor.estimatedCost} onChange={(e) => setContractor((p) => ({ ...p, estimatedCost: e.target.value.replace(/[^0-9.]/g, "") }))} placeholder="e.g. 15000000" className="text-right" /></div>
          </div>
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2"><Signature className="w-5 h-5" /> हस्ताक्षर र छाप — Signature &amp; Stamp</CardTitle>
          <CardDescription>Upload transparent PNG signature and company stamp once. White paper background is auto-removed. Saved in localStorage master profile.</CardDescription>
        </CardHeader>
        <CardContent className="space-y-6">
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            <div className="space-y-4">
              <div className="flex items-center justify-between"><Label>Authorized Signature / अधिकृत हस्ताक्षर</Label>{contractor.signatureDataUrl && <Button variant="outline" size="sm" onClick={() => setContractor((p) => ({ ...p, signatureDataUrl: null }))} className="text-xs"><Trash2 className="w-3 h-3 mr-1" /> Clear</Button>}</div>
              <div className="border border-border rounded-lg p-4 relative group">
                {contractor.signatureDataUrl ? (
                  <div className="relative"><img src={contractor.signatureDataUrl} alt="Signature" className="max-w-full max-h-32 object-contain rounded border border-border/50" /><button type="button" onClick={() => setContractor((p) => ({ ...p, signatureDataUrl: null }))} className="absolute top-1 right-1 bg-red-500/90 text-white rounded-full p-1 hover:bg-red-600 transition" aria-label="Remove signature"><XCircle className="w-3 h-3" /></button></div>
                ) : (
                  <div className="flex flex-col items-center justify-center h-32 bg-muted/50 rounded border border-dashed border-muted"><ImageIcon className="w-8 h-8 text-muted-foreground mb-2" /><p className="text-xs text-muted-foreground">No signature uploaded</p><label className="cursor-pointer flex items-center gap-2 px-4 py-2 bg-primary text-primary-foreground rounded hover:bg-primary/90 transition text-sm font-medium"><ImageIcon className="w-3 h-3" /> Choose Image<input type="file" accept="image/*" hidden onChange={handleSignatureUpload} disabled={uploadingSig} /></label>{uploadingSig && <p className="text-xs text-primary mt-2">Processing…</p>}</div>
                )}
              </div>
            </div>
            <div className="space-y-4">
              <div className="flex items-center justify-between"><Label>Company Stamp / कम्पनीको छाप</Label>{contractor.stampDataUrl && <Button variant="outline" size="sm" onClick={() => setContractor((p) => ({ ...p, stampDataUrl: null }))} className="text-xs"><Trash2 className="w-3 h-3 mr-1" /> Clear</Button>}</div>
              <div className="border border-border rounded-lg p-4 relative group">
                {contractor.stampDataUrl ? (
                  <div className="relative"><img src={contractor.stampDataUrl} alt="Stamp" className="max-w-full max-h-32 object-contain rounded border border-border/50" /><button type="button" onClick={() => setContractor((p) => ({ ...p, stampDataUrl: null }))} className="absolute top-1 right-1 bg-red-500/90 text-white rounded-full p-1 hover:bg-red-600 transition" aria-label="Remove stamp"><XCircle className="w-3 h-3" /></button></div>
                ) : (
                  <div className="flex flex-col items-center justify-center h-32 bg-muted/50 rounded border border-dashed border-muted"><Stamp className="w-8 h-8 text-muted-foreground mb-2" /><p className="text-xs text-muted-foreground">No stamp uploaded</p><label className="cursor-pointer flex items-center gap-2 px-4 py-2 bg-primary text-primary-foreground rounded hover:bg-primary/90 transition text-sm font-medium"><ImageIcon className="w-3 h-3" /> Choose Image<input type="file" accept="image/*" hidden onChange={handleStampUpload} disabled={uploadingStamp} /></label>{uploadingStamp && <p className="text-xs text-primary mt-2">Processing…</p>}</div>
                )}
              </div>
            </div>
          </div>
        </CardContent>
      </Card>
    </div>
  );
  const renderTabForms = () => (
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
              <div className="space-y-1"><Label>Quoted Bid Amount (NRs.)</Label><Input type="text" value={bidForm.quotedBidAmount} onChange={(e) => setBidForm((p) => ({ ...p, quotedBidAmount: e.target.value.replace(/[^0-9.]/g, "") }))} className="text-right font-mono" placeholder="e.g. 15000000" /></div>
              <div className="space-y-1"><Label>Bid Validity (days) — {isTierA ? "default 45" : "default 90"}</Label><Input type="number" value={bidForm.bidValidityDays} onChange={(e) => setBidForm((p) => ({ ...p, bidValidityDays: e.target.value }))} placeholder={isTierA ? "45" : "90"} /></div>
            </div>
            <div className="bg-muted rounded-lg p-4 border border-border/50">
              <div className="flex justify-between text-sm mb-1"><span className="text-muted-foreground">Quoted Amount (Figures):</span><span className="font-mono font-medium">NRs. {formatNepaliNumber(bidForm.quotedBidAmount)}</span></div>
              <div className="flex justify-between text-sm"><span className="text-muted-foreground">Quoted Amount (Words):</span><span className="font-mono font-medium text-primary">{amountInWords(bidForm.quotedBidAmount)}</span></div>
              <div className="flex justify-between text-sm mt-2 border-t border-border/50 pt-2"><span className="text-muted-foreground">Below % vs Approved Estimate (ITB 32.2 / 35.2):</span><span className={cn("font-mono font-bold", isLowBidDisqualified ? "text-red-700" : "text-slate-900")}>{belowPct.toFixed(2)}% below</span></div>
              {isLowBidDisqualified && <p className="mt-2 text-sm font-bold text-red-700 bg-red-50 border border-red-300 rounded-lg px-3 py-2">⚠ 30% BELOW ESTIMATE ALERT (ITB 32.2 / 35.2): This bid is more than 30% below the Approved Estimated Cost and is liable to disqualification.</p>}
            </div>
            <div className="bg-primary/5 border border-primary/10 rounded-lg p-4">
              <h4 className="text-sm font-semibold text-primary mb-2">Letter of Bid (Auto-Populated Preview)</h4>
              <div className="text-sm text-muted-foreground space-y-2">
                <p>To: <strong>{contractor.employerName || "[Employer Name]"}</strong><br />Contract Identification No.: <strong>{contractor.contractId || "[Contract ID]"}</strong><br />Name of Contract / Project: <strong>{contractor.projectName || "[Project Name]"}</strong></p>
                <p>Dear Sir/Madam,</p>
                <p>Having examined the Bidding Documents including Addenda, we, the undersigned, offer to execute and complete the works for the above contract in conformity with the Bidding Documents for the sum of <strong>NRs. {formatNepaliNumber(bidForm.quotedBidAmount)}</strong> ({amountInWords(bidForm.quotedBidAmount)}), or such other sums as may be determined in accordance with the Contract.</p>
                <p>We undertake, if our Bid is accepted, to commence execution of the works not later than the date specified in the Letter of Acceptance and to complete the whole works within the Intended Completion Period stated in the Bidding Documents.</p>
                <p>We agree to abide by this Bid for a period of <strong>{bidForm.bidValidityDays} days</strong> from the date fixed for Bid submission and it shall remain binding upon us and may be accepted at any time before the expiration of that period.</p>
                <p>Until a formal Contract is prepared and executed, this Bid, together with your written acceptance thereof, shall constitute a binding Contract between us.</p>
                <p>We understand that you are not bound to accept the lowest evaluated Bid or any Bid you may receive.</p>
                <p>We confirm that we are not blacklisted, have no conflict of interest, and declare fewer than 5 running open-competitive construction contracts as per ITB 4.10 &amp; 4.11 (see Self-Declaration form below).</p>
                <p>Firm: {contractor.firmNameEn} ({contractor.firmNameNp}) | Proprietor/Signatory: {contractor.proprietorName}, {contractor.proprietorDesignation} | PAN/VAT: {contractor.panVatNo} | Reg. No.: {contractor.registrationNo}</p>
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
                <div className="space-y-1"><Label>Bid Validity (days) — default 90</Label><Input type="number" value={bidForm.bidValidityDays} onChange={(e) => setBidForm((p) => ({ ...p, bidValidityDays: e.target.value }))} placeholder="90" /></div>
                <div className="rounded-lg border border-amber-300 bg-amber-50 px-3 py-2 text-xs text-amber-900">⚠ Do NOT enter any price in the Technical Bid. Price is declared only in the Letter of Price Bid (Form 1B).</div>
              </div>
              <div className="bg-primary/5 border border-primary/10 rounded-lg p-4">
                <h4 className="text-sm font-semibold text-primary mb-2">Letter of Technical Bid (Auto-Populated Preview — No Price)</h4>
                <div className="text-sm text-muted-foreground space-y-2">
                  <p>To: <strong>{contractor.employerName || "[Employer Name]"}</strong><br />Contract Identification No.: <strong>{contractor.contractId || "[Contract ID]"}</strong><br />Name of Contract / Project: <strong>{contractor.projectName || "[Project Name]"}</strong></p>
                  <p>Dear Sir/Madam,</p>
                  <p>Having examined the Bidding Documents, we, the undersigned, submit our <strong>Technical Bid</strong> for the above works. This Technical Bid contains no price information whatsoever, in accordance with the Two-Envelope (1S2E) procedure.</p>
                  <p>We undertake to execute and complete the works in conformity with the Bidding Documents if our Bid is accepted, within the Intended Completion Period.</p>
                  <p>We agree to abide by this Bid for <strong>{bidForm.bidValidityDays} days</strong> from the date fixed for Bid submission.</p>
                  <p>We confirm we are not blacklisted, have no conflict of interest, and declare fewer than 5 running open-competitive construction contracts as per ITB 4.10 &amp; 4.11.</p>
                  <p>Firm: {contractor.firmNameEn} ({contractor.firmNameNp}) | Proprietor/Signatory: {contractor.proprietorName}, {contractor.proprietorDesignation} | PAN/VAT: {contractor.panVatNo} | Reg. No.: {contractor.registrationNo}</p>
                </div>
              </div>
            </CardContent>
          </Card>
          <Card>
            <CardHeader>
              <CardTitle className="flex items-center gap-2"><FileText className="w-5 h-5" /> 1B. Letter of Price Bid — NCB 1S2E (Separate Price Envelope)</CardTitle>
              <CardDescription>Price envelope only. Auto-calculated bid price in figures &amp; words with PPMO September 2026 declarations.</CardDescription>
            </CardHeader>
            <CardContent className="space-y-4">
              <div className="space-y-1"><Label>Quoted Bid Amount (NRs.) — Price Envelope Only</Label><Input type="text" value={bidForm.quotedBidAmount} onChange={(e) => setBidForm((p) => ({ ...p, quotedBidAmount: e.target.value.replace(/[^0-9.]/g, "") }))} className="text-right font-mono" placeholder="e.g. 25000000" /></div>
              <div className="bg-muted rounded-lg p-4 border border-border/50">
                <div className="flex justify-between text-sm mb-1"><span className="text-muted-foreground">Quoted Amount (Figures):</span><span className="font-mono font-medium">NRs. {formatNepaliNumber(bidForm.quotedBidAmount)}</span></div>
                <div className="flex justify-between text-sm"><span className="text-muted-foreground">Quoted Amount (Words):</span><span className="font-mono font-medium text-primary">{amountInWords(bidForm.quotedBidAmount)}</span></div>
                <div className="flex justify-between text-sm mt-2 border-t border-border/50 pt-2"><span className="text-muted-foreground">Below % vs Approved Estimate (ITB 32.2 / 35.2):</span><span className={cn("font-mono font-bold", isLowBidDisqualified ? "text-red-700" : "text-slate-900")}>{belowPct.toFixed(2)}% below</span></div>
                {isLowBidDisqualified && <p className="mt-2 text-sm font-bold text-red-700 bg-red-50 border border-red-300 rounded-lg px-3 py-2">⚠ 30% BELOW ESTIMATE ALERT (ITB 32.2 / 35.2): More than 30% below estimate — liable to disqualification.</p>}
              </div>
              <div className="bg-primary/5 border border-primary/10 rounded-lg p-4">
                <h4 className="text-sm font-semibold text-primary mb-2">Letter of Price Bid (Auto-Populated Preview)</h4>
                <div className="text-sm text-muted-foreground space-y-2">
                  <p>To: <strong>{contractor.employerName || "[Employer Name]"}</strong><br />Contract Identification No.: <strong>{contractor.contractId || "[Contract ID]"}</strong><br />Name of Contract / Project: <strong>{contractor.projectName || "[Project Name]"}</strong></p>
                  <p>Dear Sir/Madam,</p>
                  <p>We, the undersigned, offer to execute the above works for the sum of <strong>NRs. {formatNepaliNumber(bidForm.quotedBidAmount)}</strong> ({amountInWords(bidForm.quotedBidAmount)}), in accordance with the Priced Bill of Quantities submitted in this Price Bid.</p>
                  <p>We agree to abide by this Bid for <strong>{bidForm.bidValidityDays} days</strong> from the date fixed for Bid submission. Until a formal Contract is executed, this Bid together with your written acceptance shall constitute a binding Contract.</p>
                  <p>Firm: {contractor.firmNameEn} ({contractor.firmNameNp}) | Proprietor/Signatory: {contractor.proprietorName}, {contractor.proprietorDesignation} | PAN/VAT: {contractor.panVatNo}</p>
                </div>
              </div>
            </CardContent>
          </Card>
        </>
      )}

      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2"><User className="w-5 h-5" /> 2. Bidder Information Form (ELI-1) &amp; JV Information Form (ELI-2)</CardTitle>
          <CardDescription>ELI-1 auto-populated from Master Profile. ELI-2: up to 3 JV partners per BDS ITB 4.1(a), with partner share %.</CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div className="space-y-1"><Label>Bidder Name (ELI-1)</Label><Input value={contractor.firmNameEn} onChange={(e) => setContractor((p) => ({ ...p, firmNameEn: e.target.value }))} /></div>
            <div className="space-y-1"><Label>Address</Label><Input value={contractor.address} onChange={(e) => setContractor((p) => ({ ...p, address: e.target.value }))} /></div>
            <div className="space-y-1"><Label>PAN / VAT No.</Label><Input value={contractor.panVatNo} onChange={(e) => setContractor((p) => ({ ...p, panVatNo: e.target.value }))} /></div>
            <div className="space-y-1"><Label>Registration No.</Label><Input value={contractor.registrationNo} onChange={(e) => setContractor((p) => ({ ...p, registrationNo: e.target.value }))} /></div>
            <div className="space-y-1"><Label>Proprietor / Authorized Representative</Label><Input value={contractor.proprietorName} onChange={(e) => setContractor((p) => ({ ...p, proprietorName: e.target.value }))} /></div>
            <div className="space-y-1"><Label>Designation</Label><Input value={contractor.proprietorDesignation} onChange={(e) => setContractor((p) => ({ ...p, proprietorDesignation: e.target.value }))} /></div>
          </div>
          <Separator orientation="horizontal" />
          <div className="flex items-center justify-between">
            <Label className="font-semibold">Joint Venture (JV) Partners — ELI-2 (max 3 per BDS ITB 4.1(a))</Label>
            <Button type="button" variant="outline" size="sm" disabled={jvPartners.length >= 3} onClick={() => setJvPartners((p) => [...p, { name: "", share: "", country: "" }])}><Plus className="w-3 h-3 mr-1" /> Add Partner</Button>
          </div>
          {jvPartners.map((partner, idx) => (
            <div key={idx} className="grid grid-cols-1 md:grid-cols-4 gap-3 rounded-lg border border-slate-200 p-3">
              <div className="space-y-1"><Label>Partner {idx + 1} Name</Label><Input value={partner.name} onChange={(e) => setJvPartners((prev) => prev.map((x, i) => i === idx ? { ...x, name: e.target.value } : x))} placeholder="JV partner firm name" /></div>
              <div className="space-y-1"><Label>Share %</Label><Input type="number" value={partner.share} onChange={(e) => setJvPartners((prev) => prev.map((x, i) => i === idx ? { ...x, share: e.target.value } : x))} placeholder="e.g. 40" className="text-right" /></div>
              <div className="space-y-1"><Label>Country</Label><Input value={partner.country} onChange={(e) => setJvPartners((prev) => prev.map((x, i) => i === idx ? { ...x, country: e.target.value } : x))} placeholder="Nepal" /></div>
              <div className="flex items-end"><Button type="button" variant="outline" size="sm" disabled={jvPartners.length <= 1} onClick={() => setJvPartners((prev) => prev.filter((_, i) => i !== idx))}><Trash2 className="w-3 h-3 mr-1" /> Remove</Button></div>
            </div>
          ))}
          <p className="text-xs text-muted-foreground">Total JV share: {jvPartners.reduce((s, x) => s + (parseFloat(x.share) || 0), 0).toFixed(1)}% (single-entity bids: leave partner names blank). Attach JV agreement if bidding as a Joint Venture.</p>
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2"><ClipboardCheck className="w-5 h-5" /> 3. Mandatory Self-Declaration &amp; Running Contracts Saturation (ITB 4.10 &amp; 4.11)</CardTitle>
          <CardDescription>No blacklisting, no conflict of interest, and fewer than 5 running open-competitive construction contracts (post-2078/12/03, excluding Rule 117 completed &amp; foreign-funded works).</CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="bg-muted/50 rounded-lg p-4 border border-border/50">
            <p className="text-sm text-muted-foreground italic">"म, {contractor.proprietorName || "[Name]"}, {contractor.firmNameEn || "[Firm]"} को प्रतिनिधि, यो घोषणा गर्दछु कि मेरो फर्म कालोसूचीमा परेको छैन, यो बोलपत्रमा कुनै स्वार्थ टकराव छैन, र मेरो फर्मसँग ५ भन्दा कम चालु खुला प्रतिस्पर्धात्मक निर्माण सम्झौताहरू छन् (मिति २०७८/१२/०३ पछि, नियम ११७ अन्तर्गत सम्पन्न र विदेशी वित्तपोषित कार्यहरू बाहेक)।"</p>
            <p className="text-sm text-muted-foreground mt-2">"I, {contractor.proprietorName || "[Name]"}, representing {contractor.firmNameEn || "[Firm]"}, hereby declare that my firm is not blacklisted, has no conflict of interest in this bid, and has fewer than 5 running open-competitive construction contracts (post-2078/12/03, excluding Rule 117 completed &amp; foreign-funded works) as per ITB 4.10 &amp; 4.11."</p>
          </div>
          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            <div className="space-y-1"><Label>Running Open-Competitive Contracts (count)</Label><Input type="number" value={declaration.runningContracts} onChange={(e) => setDeclaration((p) => ({ ...p, runningContracts: e.target.value }))} placeholder="0" /></div>
            <div className="space-y-1"><Label>Declaration Date</Label><Input type="date" value={declaration.declarationDate} onChange={(e) => setDeclaration((p) => ({ ...p, declarationDate: e.target.value }))} /></div>
            <div className="space-y-1"><Label>Place</Label><Input value={declaration.declarationPlace} onChange={(e) => setDeclaration((p) => ({ ...p, declarationPlace: e.target.value }))} placeholder="e.g. Kathmandu" /></div>
          </div>
          <div className={cn("rounded-lg border px-3 py-2 text-sm font-semibold", saturationPass ? "border-emerald-300 bg-emerald-50 text-emerald-900" : "border-red-300 bg-red-50 text-red-900")}>
            Saturation check (ITB 4.10 &amp; 4.11): {runningContractsNum} running contract(s) — {saturationPass ? "PASS (< 5)" : "SHORTFALL (≥ 5 — bid liable to rejection)"}
          </div>
        </CardContent>
      </Card>

      {!isTierA && (
        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2"><Layout className="w-5 h-5" /> 4. Site Organization, Method Statement, Mobilization Schedule, Key Personnel &amp; Equipment</CardTitle>
            <CardDescription>For NCB works (Tier B 1S1E &amp; Tier C 1S2E). Auto-headed with Employer, Contract ID and Project Name.</CardDescription>
          </CardHeader>
          <CardContent className="space-y-4">
            <p className="text-xs text-muted-foreground">Employer: <strong>{contractor.employerName || "—"}</strong> · Contract ID: <strong>{contractor.contractId || "—"}</strong> · Project: <strong>{contractor.projectName || "—"}</strong></p>
            <div className="space-y-1"><Label>Method Statement</Label><Textarea value={siteData.methodStatement} onChange={(e) => setSiteData((p) => ({ ...p, methodStatement: e.target.value }))} placeholder="Describe construction methodology, sequencing, quality control and safety measures..." rows={4} /></div>
            <div className="space-y-1"><Label>Mobilization Schedule</Label><Textarea value={siteData.mobilizationSchedule} onChange={(e) => setSiteData((p) => ({ ...p, mobilizationSchedule: e.target.value }))} placeholder="Mobilization timeline: site office, equipment arrival, manpower deployment by week/month..." rows={4} /></div>
            <div>
              <Label className="font-semibold">Key Personnel</Label>
              <div className="overflow-x-auto mt-2">
                <table className="w-full text-sm border-collapse">
                  <thead><tr className="text-left text-muted-foreground border-b border-border"><th className="pb-2">Role</th><th className="pb-2">Name</th><th className="pb-2">Qualification</th><th className="pb-2">Experience (Years)</th></tr></thead>
                  <tbody>
                    {personnel.map((row, idx) => (
                      <tr key={idx} className="border-b border-border/50">
                        <td className="py-2 pr-2"><Input className="h-8 text-sm" value={row.role} onChange={(e) => setPersonnel((prev) => prev.map((x, i) => i === idx ? { ...x, role: e.target.value } : x))} /></td>
                        <td className="py-2 pr-2"><Input className="h-8 text-sm" value={row.name} onChange={(e) => setPersonnel((prev) => prev.map((x, i) => i === idx ? { ...x, name: e.target.value } : x))} placeholder="Name" /></td>
                        <td className="py-2 pr-2"><Input className="h-8 text-sm" value={row.qualification} onChange={(e) => setPersonnel((prev) => prev.map((x, i) => i === idx ? { ...x, qualification: e.target.value } : x))} placeholder="e.g. Diploma Civil" /></td>
                        <td className="py-2"><Input className="h-8 text-sm text-right" type="number" value={row.experience} onChange={(e) => setPersonnel((prev) => prev.map((x, i) => i === idx ? { ...x, experience: e.target.value } : x))} placeholder="0" /></td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
              <Button type="button" variant="outline" size="sm" className="mt-2" onClick={() => setPersonnel((p) => [...p, { role: "", name: "", qualification: "", experience: "" }])}><Plus className="w-3 h-3 mr-1" /> Add Personnel</Button>
            </div>
            <div>
              <Label className="font-semibold">Equipment</Label>
              <div className="overflow-x-auto mt-2">
                <table className="w-full text-sm border-collapse">
                  <thead><tr className="text-left text-muted-foreground border-b border-border"><th className="pb-2">Item</th><th className="pb-2">Description / Model</th><th className="pb-2">Capacity</th><th className="pb-2">Quantity</th></tr></thead>
                  <tbody>
                    {equipment.map((row, idx) => (
                      <tr key={idx} className="border-b border-border/50">
                        <td className="py-2 pr-2"><Input className="h-8 text-sm" value={row.item} onChange={(e) => setEquipment((prev) => prev.map((x, i) => i === idx ? { ...x, item: e.target.value } : x))} /></td>
                        <td className="py-2 pr-2"><Input className="h-8 text-sm" value={row.description} onChange={(e) => setEquipment((prev) => prev.map((x, i) => i === idx ? { ...x, description: e.target.value } : x))} placeholder="Model / make" /></td>
                        <td className="py-2 pr-2"><Input className="h-8 text-sm" value={row.capacity} onChange={(e) => setEquipment((prev) => prev.map((x, i) => i === idx ? { ...x, capacity: e.target.value } : x))} placeholder="e.g. 10 cum" /></td>
                        <td className="py-2"><Input className="h-8 text-sm text-right" type="number" value={row.quantity} onChange={(e) => setEquipment((prev) => prev.map((x, i) => i === idx ? { ...x, quantity: e.target.value } : x))} placeholder="0" /></td>
                      </tr>
                    ))}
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
          <CardDescription>Commercial banks issue the Bank Guarantee on their own letterhead — Thekka Sathi does NOT generate a BG letter. Enter verification details only; validity must be ≥ Bid Validity + 30 days.</CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4">
            <div className="space-y-1"><Label>Bank Name</Label><Input value={bankGuarantee.bankName} onChange={(e) => setBankGuarantee((p) => ({ ...p, bankName: e.target.value }))} placeholder="e.g. Nepal Bank Ltd." /></div>
            <div className="space-y-1"><Label>Guarantee No.</Label><Input value={bankGuarantee.guaranteeNo} onChange={(e) => setBankGuarantee((p) => ({ ...p, guaranteeNo: e.target.value }))} placeholder="BG number" /></div>
            <div className="space-y-1"><Label>Amount (NRs.)</Label><Input type="text" value={bankGuarantee.amount} onChange={(e) => setBankGuarantee((p) => ({ ...p, amount: e.target.value.replace(/[^0-9.]/g, "") }))} className="text-right" placeholder="0" /></div>
            <div className="space-y-1"><Label>Validity Date</Label><Input type="date" value={bankGuarantee.validityDate} onChange={(e) => setBankGuarantee((p) => ({ ...p, validityDate: e.target.value }))} /></div>
          </div>
          <div className="bg-muted rounded-lg p-4 border border-border/50 text-sm space-y-1">
            <div className="flex justify-between"><span className="text-muted-foreground">Required validity:</span><span className="font-mono font-semibold">≥ Bid Validity ({bidValidityDaysNum}d) + 30 days = {minBidSecurityValidity} days from submission</span></div>
            <div className="flex justify-between"><span className="text-muted-foreground">BG verification status:</span>{statusBadge(bgPass)}</div>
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
            <div className="space-y-1"><Label>Bid Security Amount (NRs.)</Label><Input type="text" value={bidForm.bidSecurityAmount} onChange={(e) => setBidForm((p) => ({ ...p, bidSecurityAmount: e.target.value.replace(/[^0-9.]/g, "") }))} className="text-right font-mono" placeholder="e.g. 375000" /></div>
            <div className="space-y-1"><Label>Bid Security Validity (days) — {isTierA ? "default 75" : "default 120"}</Label><Input type="number" value={bidForm.bidSecurityValidityDays} onChange={(e) => setBidForm((p) => ({ ...p, bidSecurityValidityDays: e.target.value }))} placeholder={isTierA ? "75" : "120"} /></div>
            <div className="space-y-1"><Label>Performance Security Amount (NRs.)</Label><Input type="text" value={bidForm.performanceSecurityAmount} onChange={(e) => setBidForm((p) => ({ ...p, performanceSecurityAmount: e.target.value.replace(/[^0-9.]/g, "") }))} className="text-right font-mono" placeholder="e.g. 750000" /></div>
          </div>
          <div className="bg-muted rounded-lg p-4 border border-border/50 text-sm space-y-1">
            <div className="flex justify-between"><span className="text-muted-foreground">Bid Security (calculated):</span><span className="font-mono font-medium">NRs. {fmt(bidSecurityCalc)}</span></div>
            <div className="flex justify-between"><span className="text-muted-foreground">Performance Security (calculated):</span><span className="font-mono font-medium">NRs. {fmt(performanceSecurityCalc)}</span></div>
            <div className="flex justify-between"><span className="text-muted-foreground">Performance Security Formula:</span><span className="font-mono text-primary text-right">{belowPct > 15 ? "(0.05 × Bid) + 0.50 × ((0.85 × Estimate) − Bid)" : "0.05 × BidAmount (≤15% below estimate)"}</span></div>
            <div className="flex justify-between"><span className="text-muted-foreground">Front-loading / unbalanced additional security info (ITB 26.1 / 35.5) — 8% reference:</span><span className="font-mono font-medium">NRs. {fmt(frontLoadingAdditional)} (8% of bid = NRs. {fmt(quotedBidNum * 0.08)})</span></div>
            <div className="flex justify-between border-t border-border/50 pt-2 mt-2"><span className="text-muted-foreground">Bid Security Validity Check:</span><span className={cn("font-mono font-semibold", bidSecurityValidityPass ? "text-emerald-700" : "text-red-700")}>{bidSecurityValidityDaysNum}d vs min {minBidSecurityValidity}d ({bidValidityDaysNum}d + 30d) — {bidSecurityValidityPass ? "PASS" : "FAIL"}</span></div>
            {!bidSecurityValidityPass && bidValidityDaysNum > 0 && <p className="text-xs font-semibold text-red-700 bg-red-50 border border-red-200 rounded-lg px-3 py-2 mt-2">Bid Security validity must be at least 30 days longer than Bid Validity (e.g. {isTierA ? "45 days Bid Validity → minimum 75 days" : "90 days Bid Validity → minimum 120 days"}).</p>}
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
                <tr className="border-t border-border font-semibold"><td colSpan="5" className="py-2 text-right">Total BoQ Amount</td><td className="py-2 text-right font-mono">{fmt(boqTotal)}</td><td></td></tr>
                <tr className="font-semibold"><td colSpan="5" className="py-2 text-right">Adjusted Total ({boqAdjustNum > 0 ? "+" : ""}{boqAdjustNum}%)</td><td className="py-2 text-right font-mono text-primary">{fmt(boqAdjustedTotal)}</td><td></td></tr>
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
            <p>We, <strong>{contractor.firmNameEn || "[Firm / Company Name]"}</strong> ({contractor.firmNameNp || "[फर्मको नाम]"}), having its registered office at <strong>{contractor.address || "[Address]"}</strong>, Registration No. <strong>{contractor.registrationNo || "[Reg. No.]"}</strong> and PAN/VAT No. <strong>{contractor.panVatNo || "[PAN/VAT]"}</strong>, do hereby appoint and authorize <strong>{authorizedRepName || "[Authorized Representative]"}</strong>, {authorizedRepDesignation || "[Designation]"}, as our true and lawful attorney-in-fact.</p>
            <p>The Authorized Representative is hereby granted full authority to sign, submit, modify, withdraw and execute, on our behalf, the Bid and all related documents for <strong>Contract Identification No. {contractor.contractId || "[Contract ID]"}</strong> — <strong>{contractor.projectName || "[Name of Contract / Project]"}</strong> — including the Letter of Technical Bid, Letter of Price Bid, Bill of Quantities, Bid Security and all Section IV forms, and to do all acts necessary in connection therewith.</p>
            <p>This Power of Attorney shall remain valid for the bid validity period of <strong>{bidForm.bidValidityDays} days</strong> from the date of bid submission and, if our Bid is accepted, until execution of the Contract.</p>
            <p>Executed at <strong>{egp.poaPlace || "[Place]"}</strong> on <strong>{egp.poaDate || "[Date]"}</strong>.</p>
            <p>For: {contractor.firmNameEn || "[Firm Name]"} · Signatory: {contractor.proprietorName || "[Name]"}, {contractor.proprietorDesignation || "[Designation]"}</p>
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
              <p><strong>JOINT VENTURE AGREEMENT</strong> — made at <strong>{egp.jvAgreementPlace || "[Place]"}</strong> on <strong>{egp.jvAgreementDate || "[Date]"}</strong>, for <strong>Contract Identification No. {contractor.contractId || "[Contract ID]"}</strong> — <strong>{contractor.projectName || "[Name of Contract / Project]"}</strong>.</p>
              <p><strong>Parties &amp; Shares:</strong></p>
              <ul className="list-disc pl-5 space-y-1">
                {jvPartners.map((p, i) => (
                  <li key={i}><strong>{jvPartnerLabel(i)}:</strong> {p.name.trim() || "[Partner name — enter in ELI-2]"} — {p.share || "—"}% share{p.country ? ` (${p.country})` : ""}{i === 0 ? " — designated Lead Partner" : ""}</li>
                ))}
              </ul>
              <p><strong>Lead Partner:</strong> {jvPartners[0]?.name.trim() || "[Lead Partner]"} is designated as the Lead Partner and is authorized to act on behalf of the Joint Venture, including signing and submitting the Bid and receiving instructions and payments on behalf of all partners.</p>
              <p><strong>Joint &amp; Several Liability (ITB 4.1):</strong> All partners shall be jointly and severally liable for the execution of the Contract in accordance with the Contract terms. The JV shall submit a copy of this Agreement with the Bid, and the Agreement shall be legally binding on all partners.</p>
              <p><strong>Shares:</strong> The participation shares above sum to {jvShareTotal.toFixed(1)}%{jvShareValid ? " (100%)" : " — MUST sum to 100% before submission"}. No partner shall assign its share without the prior written consent of the Employer.</p>
              <p><strong>Authorized Representative:</strong> {authorizedRepName || "[Authorized Representative]"}, {authorizedRepDesignation || "[Designation]"}, is authorized to sign, submit, modify and execute the Bid and Contract documents on behalf of the Joint Venture.</p>
            </div>
          </div>
          <label className="flex items-center gap-2 text-sm font-medium cursor-pointer">
            <input type="checkbox" checked={egp.jvAgreementReady} onChange={(e) => setEgpReady("jvAgreementReady", e.target.checked)} className="h-4 w-4 accent-emerald-600" />
            JV Agreement signed by all partners &amp; stamped — ready to upload (Technical Bid A8)
          </label>
        </CardContent>
      </Card>
    )}
  </div>
);
  const renderTabEvaluation = () => (
    <div className="space-y-6">
      <div className={cn("rounded-xl border px-4 py-3 text-sm leading-relaxed", isTierA ? "border-emerald-200 bg-emerald-50 text-emerald-950" : isTierB ? "border-indigo-200 bg-indigo-50 text-indigo-950" : "border-violet-200 bg-violet-50 text-violet-950")}>
        <span className="font-semibold">{TIER_LABELS[procurementTier]}: </span>
        Evaluation &amp; Qualification Criteria (EQC) — 10-Year Turnover (FIN-2) with configurable Best K years, Specific Experience ({specificExpRuleRef}), Liquid Assets / Line of Credit, and Bid Capacity = (A × N × 1.5) − B. Gap Analyzer shows Required vs Bidder amount with Surplus (पुग / बचत) or Shortfall (अपुग रकम) and PASS / SHORTFALL badge for every criterion.
      </div>

      {isLowBidDisqualified && (
        <div className="rounded-xl border-2 border-red-600 bg-red-50 px-4 py-3 text-sm leading-relaxed text-red-950">
          <span className="flex items-center gap-2 font-bold text-red-700"><AlertTriangle className="w-5 h-5 shrink-0" /> 30% BELOW ESTIMATE — LEGAL DISQUALIFICATION ALERT (ITB 32.2 / 35.2)</span>
          <p className="mt-1 font-semibold">Quoted bid is {belowPct.toFixed(2)}% below the Approved Estimated Cost — more than 30% below estimate (ITB 32.2 / 35.2).</p>
        </div>
      )}

      <Card className="border-slate-300">
        <CardHeader>
          <CardTitle className="flex items-center gap-2"><Scale className="w-5 h-5" /> Employer Requirement vs Bidder Status — Gap Analyzer (अपुग / बचत गणना)</CardTitle>
          <CardDescription>Required Amount · Bidder&apos;s Calculated Amount · Surplus (पुग / बचत) or Shortfall (अपुग रकम) in NRs. · PASS / SHORTFALL badge per criterion.</CardDescription>
        </CardHeader>
        <CardContent className="space-y-2">
          {gapRow("AACT — Average Annual Construction Turnover (FIN-2)", aactRequired, aact, aactPass)}
          {gapRow(`Specific Experience — ${specificExpRuleRef}`, expEffectiveThreshold, expValue, expPass)}
          {gapRow("Liquid Assets / Line of Credit (net)", requiredLiquid, financialResources, financialPass)}
          {gapRow("Bid Capacity = (A × N × 1.5) − B", quotedBidNum, bidCapacityVal, bidCapacityPass)}
          {gapRow("Bank Guarantee Amount (verification)", parseMoney(bidForm.bidSecurityAmount), bgAmount, bgPass)}
          <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-slate-200 bg-white px-3 py-2">
            <div className="min-w-[220px]"><p className="text-sm font-semibold text-slate-900">Running Contracts Saturation (ITB 4.10 &amp; 4.11)</p><p className="text-xs text-slate-500">Required: &lt; 5 contracts · Bidder: {runningContractsNum}</p></div>
            <p className={cn("text-sm font-bold", saturationPass ? "text-emerald-700" : "text-red-700")}>{saturationPass ? `पुग / बचत: ${5 - runningContractsNum} slot(s) remaining` : `अपुग: ${runningContractsNum - 4} over limit`}</p>
            {statusBadge(saturationPass)}
          </div>
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2"><Calculator className="w-5 h-5" /> FIN-2 — 10-Year Annual Construction Turnover</CardTitle>
          <CardDescription>Up to 10 fiscal years of VAT-exclusive turnover with NRB Escalation Factors. Escalated Turnover = Raw Turnover × Escalation Factor. Configure Best K years (default 3, range 1–10).</CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div className="space-y-1"><Label>Best K Years out of last 10 (1–10, default 3)</Label><Input type="number" min="1" max="10" value={turnover.bestK} onChange={(e) => setTurnover((p) => ({ ...p, bestK: e.target.value }))} className="text-right" /></div>
            <div className="space-y-1"><Label>Required AACT — Employer Requirement (NRs.)</Label><Input type="text" value={turnover.requiredMinimum} onChange={(e) => setTurnover((p) => ({ ...p, requiredMinimum: e.target.value.replace(/[^0-9.]/g, "") }))} className="text-right" placeholder="0" /></div>
          </div>
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-5 gap-4">
            {[1, 2, 3, 4, 5, 6, 7, 8, 9, 10].map((i) => (
              <div key={i} className="space-y-2 rounded-lg border border-border/60 p-3">
                <div className="space-y-1"><Label>Year {i} Turnover (NRs., excl. VAT)</Label><Input type="text" value={turnover[`year${i}` as keyof TurnoverData] as string} onChange={(e) => setTurnover((p) => ({ ...p, [`year${i}`]: e.target.value.replace(/[^0-9.]/g, "") }))} className="text-right" placeholder="0" /></div>
                <div className="space-y-1"><Label>NRB Escalation Factor</Label><Input type="number" step="0.01" value={turnover[`escalationFactor${i}` as keyof TurnoverData] as string} onChange={(e) => setTurnover((p) => ({ ...p, [`escalationFactor${i}`]: e.target.value }))} /></div>
                <p className="text-xs text-muted-foreground">Escalated: <span className="font-mono font-medium text-slate-900">{fmt(turnoverYears[i - 1].value * turnoverYears[i - 1].factor)}</span></p>
              </div>
            ))}
          </div>
          <div className="bg-muted rounded-lg p-4 border border-border/50">
            <div className="flex justify-between text-sm mb-1"><span>Formula:</span><span className="font-mono text-primary text-right">AACT = Average of top {bestK} escalated years (of last 10)</span></div>
            <div className="flex justify-between text-sm mb-1"><span>Best {bestK} Years Selected:</span><span className="font-mono text-right">{bestKTurnovers.length > 0 ? bestKTurnovers.map((v) => fmt(v)).join(" + ") : "—"}</span></div>
            <div className="flex justify-between text-sm mb-1"><span>Calculation:</span><span className="font-mono text-right">({fmt(bestKSum)}) / {bestK}</span></div>
            <div className="flex justify-between text-sm font-semibold"><span>Result (AACT):</span><span className="font-mono">{fmt(aact)} NRs.</span></div>
            <div className="flex justify-between text-sm"><span>Required Minimum:</span><span className="font-mono">{fmt(aactRequired)} NRs.</span></div>
            <div className="flex justify-between text-sm mt-2"><span>Status:</span>{statusBadge(aactPass)}</div>
          </div>
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2"><FileText className="w-5 h-5" /> Specific Experience</CardTitle>
          <CardDescription>{specificExpRuleRef}: Required Specific Experience [40% for NRs. 20M–100M, 60% for &gt;100M] of Estimated Cost (excl. VAT) with ≥80% annual production rate.</CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="space-y-4">
            <div className="space-y-1"><Label>Contract Type</Label>
              <Select value={experience.contractType} onValueChange={(v) => setExperience((p) => ({ ...p, contractType: v as "single" | "two" }))}>
                <SelectTrigger className="w-full"><SelectValue placeholder="Select type" /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="single">Single Similar Contract (≥{specificExpPct * 100}% of Estimate)</SelectItem>
                  <SelectItem value="two">Two Similar Contracts (≥{specificExpPct * 100}% of Estimate)</SelectItem>
                </SelectContent>
              </Select>
            </div>
            <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
              <div className="space-y-1"><Label>Similar Contract Value (NRs., excl. VAT)</Label><Input type="text" value={experience.contractValue} onChange={(e) => setExperience((p) => ({ ...p, contractValue: e.target.value.replace(/[^0-9.]/g, "") }))} className="text-right" /></div>
              <div className="space-y-1"><Label>Estimated Cost excl. VAT (NRs.) — Employer Requirement</Label><Input type="text" value={experience.requiredThreshold} onChange={(e) => setExperience((p) => ({ ...p, requiredThreshold: e.target.value.replace(/[^0-9.]/g, "") }))} className="text-right" /></div>
              <div className="space-y-1"><Label>Annual Production Rate (%)</Label><Input type="number" step="0.1" value={experience.annualProductionRate} onChange={(e) => setExperience((p) => ({ ...p, annualProductionRate: e.target.value }))} className="text-right" placeholder="e.g. 80" /><p className="text-xs text-muted-foreground">Must be ≥ 80%.</p></div>
            </div>
          </div>
          <div className="bg-muted rounded-lg p-4 border border-border/50">
            <div className="flex justify-between text-sm mb-1"><span>Formula:</span><span className="font-mono text-primary text-right">Value ≥ {specificExpPct * 100}% × Estimate (excl. VAT) AND Production ≥ 80%</span></div>
            <div className="flex justify-between text-sm mb-1"><span>Effective Threshold ({specificExpPct * 100}% × Estimate):</span><span className="font-mono">{fmt(expEffectiveThreshold)} NRs.</span></div>
            <div className="flex justify-between text-sm mb-1"><span>Annual Production Rate:</span><span className={cn("font-mono font-semibold", productionRatePass ? "text-emerald-700" : "text-red-700")}>{experience.annualProductionRate || "—"}% {productionRatePass ? "PASS (≥80%)" : "FAIL (<80%)"}</span></div>
            <div className="flex justify-between text-sm font-semibold"><span>Your Value:</span><span className="font-mono">{fmt(expValue)} NRs.</span></div>
            <div className="flex justify-between text-sm mt-2"><span>Status:</span>{statusBadge(expPass)}</div>
          </div>
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2"><Briefcase className="w-5 h-5" /> Financial Resources / Liquid Assets &amp; Line of Credit</CardTitle>
          <CardDescription>Net Liquid Assets = Liquid Assets + Line of Credit − Current Commitments (excluding advance payments), checked against Employer&apos;s Required Liquid Assets / Line of Credit.</CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4">
            {moneyInput(financial.liquidAssets, (v) => setFinancial((p) => ({ ...p, liquidAssets: v })), "Liquid Assets (NRs.)")}
            {moneyInput(financial.lineOfCredit, (v) => setFinancial((p) => ({ ...p, lineOfCredit: v })), "Line of Credit (NRs.)")}
            {moneyInput(financial.currentCommitments, (v) => setFinancial((p) => ({ ...p, currentCommitments: v })), "Current Commitments (NRs.)")}
            {moneyInput(financial.requiredLiquid, (v) => setFinancial((p) => ({ ...p, requiredLiquid: v })), "Required Liquid Assets / Line of Credit (NRs.)")}
          </div>
          <div className="bg-muted rounded-lg p-4 border border-border/50">
            <div className="flex justify-between text-sm mb-1"><span>Formula:</span><span className="font-mono text-primary text-right">Net Liquid Assets = Liquid + Credit Line − Commitments (excl. advance)</span></div>
            <div className="flex justify-between text-sm mb-1"><span>Calculation:</span><span className="font-mono">{fmt(liquid)} + {fmt(loc)} − {fmt(commitments)}</span></div>
            <div className="flex justify-between text-sm font-semibold"><span>Result (Net Liquid Assets):</span><span className="font-mono">{fmt(financialResources)} NRs.</span></div>
            <div className="flex justify-between text-sm mt-2"><span>Status:</span>{statusBadge(financialPass)}</div>
          </div>
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2"><Layout className="w-5 h-5" /> Bid Capacity = (A × N × 1.5) − B</CardTitle>
          <CardDescription>Contract Duration N years + Current Commitments B. Checked against Quoted Bid Price.</CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="grid grid-cols-1 md:grid-cols-4 gap-4">
            {moneyInput(bidCapacity.a, (v) => setBidCapacity((p) => ({ ...p, a: v })), "A: Max annual turnover (NRs.)")}
            <div className="space-y-1"><Label>N: Contract Duration (years)</Label><Input type="number" step="0.1" value={bidCapacity.n} onChange={(e) => setBidCapacity((p) => ({ ...p, n: e.target.value }))} /></div>
            {moneyInput(bidCapacity.b, (v) => setBidCapacity((p) => ({ ...p, b: v })), "B: Current Commitments (NRs.)")}
            {moneyInput(bidCapacity.quotedBidPrice, (v) => setBidCapacity((p) => ({ ...p, quotedBidPrice: v })), "Quoted Bid Price (NRs.)")}
          </div>
          <div className="bg-muted rounded-lg p-4 border border-border/50">
            <div className="flex justify-between text-sm mb-1"><span>Formula:</span><span className="font-mono text-primary">Bid Capacity = (A × N × 1.5) − B</span></div>
            <div className="flex justify-between text-sm mb-1"><span>Calculation:</span><span className="font-mono">({fmt(a)} × {n} × 1.5) − {fmt(b)}</span></div>
            <div className="flex justify-between text-sm font-semibold"><span>Bid Capacity:</span><span className="font-mono">{fmt(bidCapacityVal)} NRs.</span></div>
            <div className="flex justify-between text-sm"><span>Quoted Bid Price:</span><span className="font-mono">{fmt(quotedBidNum)} NRs.</span></div>
            <div className="flex justify-between text-sm mt-2"><span>Status:</span>{statusBadge(bidCapacityPass)}</div>
          </div>
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2"><Shield className="w-5 h-5" /> Bid Security &amp; Performance Security</CardTitle>
          <CardDescription>Bid Security 2.5%–3% · Performance Security: 5% up to 15% below + 50% of excess below 15% · 8% front-loading/unbalanced additional security info per ITB 26.1 / 35.5.</CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            <div className="space-y-1"><Label>Estimated Cost (NRs.)</Label><Input type="text" value={security.estimate} onChange={(e) => setSecurity((p) => ({ ...p, estimate: e.target.value.replace(/[^0-9.]/g, "") }))} className="text-right" /></div>
            <div className="space-y-1"><Label>Bid Amount (NRs.)</Label><Input type="text" value={security.bidAmount} onChange={(e) => setSecurity((p) => ({ ...p, bidAmount: e.target.value.replace(/[^0-9.]/g, "") }))} className="text-right" /></div>
            <div className="space-y-1"><Label>Bid Security Rate (%)</Label>
              <Select value={security.bidSecurityRate} onValueChange={(v) => setSecurity((p) => ({ ...p, bidSecurityRate: v }))}>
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
            <div className="flex justify-between text-sm mb-1"><span>Front-loading additional security info (ITB 26.1 / 35.5):</span><span className="font-mono">NRs. {fmt(frontLoadingAdditional)} · 8% of bid = NRs. {fmt(quotedBidNum * 0.08)}</span></div>
            <div className="flex justify-between text-sm mb-1"><span>Below % vs Estimate (ITB 32.2 / 35.2):</span><span className={cn("font-mono font-bold", isLowBidDisqualified ? "text-red-700" : "text-slate-900")}>{belowPct.toFixed(2)}% below{isLowBidDisqualified ? " — DISQUALIFIED (>30%)" : ""}</span></div>
            <div className="flex justify-between text-sm"><span>Bid Security Validity:</span><span className={cn("font-mono font-semibold", bidSecurityValidityPass ? "text-emerald-700" : "text-red-700")}>{bidSecurityValidityDaysNum}d vs min {minBidSecurityValidity}d ({bidValidityDaysNum}d + 30d) — {bidSecurityValidityPass ? "PASS" : "FAIL"}</span></div>
            {isLowBidDisqualified && <p className="mt-2 text-sm font-bold text-red-700 bg-red-50 border border-red-300 rounded-lg px-3 py-2">⚠ 30% BELOW ESTIMATE ALERT (ITB 32.2 / 35.2): More than 30% below estimate — liable to disqualification.</p>}
            {!bidSecurityValidityPass && bidValidityDaysNum > 0 && <p className="mt-2 text-xs font-semibold text-red-700 bg-red-50 border border-red-200 rounded-lg px-3 py-2">Bid Security validity must be at least 30 days longer than Bid Validity.</p>}
          </div>
        </CardContent>
      </Card>
    </div>
  );
  const renderTabEgpChecklist = () => {
    const reqBadge = (it: EgpItem) => {
      if (!it.active) return <Badge variant="secondary">N/A</Badge>;
      if (it.requirement.startsWith("Mandatory") && !it.requirement.includes("Conditional")) return <Badge className="bg-red-600 text-white">Mandatory</Badge>;
      return <Badge className="bg-amber-500 text-white">Conditional Mandatory</Badge>;
    };
    const renderItemRow = (it: EgpItem, part: "A" | "B") => {
      const fieldMap: Record<string, keyof EgpChecklistData> = {
        techLetter: "techLetterReady", bidSecurity: "bidSecurityReady", firmReg: "firmRegReady", vatPan: "vatPanReady",
        businessLicense: "businessLicenseReady", taxClearance: "taxClearanceReady", poa: "poaReady", jvAgreement: "jvAgreementReady",
        qualificationDocs: "qualificationDocsReady", techAdditional: "techAdditionalReady", priceLetter: "priceLetterReady",
        boq: "boqReady", priceAdjustment: "priceAdjustmentReady", priceAdditional: "priceAdditionalReady",
      };
      const field = fieldMap[it.id];
      const checked = it.active ? it.ready : false;
      return (
        <div key={it.id} className={cn("flex flex-wrap items-start justify-between gap-3 rounded-xl border px-4 py-3", !it.active ? "border-slate-200 bg-slate-50 opacity-70" : it.ready ? "border-emerald-300 bg-emerald-50" : "border-red-300 bg-red-50")}>
          <div className="flex items-start gap-3 min-w-[260px] flex-1">
            <input type="checkbox" checked={checked} disabled={!it.active} onChange={(e) => field && setEgpReady(field, e.target.checked)} className="mt-1 h-5 w-5 accent-emerald-600 shrink-0" aria-label={`${part}${it.no} ${it.title} ready`} />
            <div>
              <p className="text-sm font-semibold text-slate-900">{part}{it.no}. {it.title}</p>
              <p className="text-xs text-slate-600 mt-0.5">{it.note}</p>
              <div className="flex flex-wrap gap-1.5 mt-1.5">
                {reqBadge(it)}
                <Badge variant="outline">{it.format}</Badge>
                {it.active ? (it.ready ? <Badge variant="success">READY</Badge> : <Badge variant="destructive">MISSING</Badge>) : <Badge variant="secondary">NOT APPLICABLE</Badge>}
              </div>
            </div>
          </div>
          {it.active && <span className="text-xs font-semibold text-slate-500 shrink-0">{it.ready ? "✓ Uploaded" : "✗ Not uploaded"}</span>}
        </div>
      );
    };
    return (
      <div className="space-y-6">
        <div className="rounded-xl border border-violet-200 bg-violet-50 px-4 py-3 text-sm leading-relaxed text-violet-950">
          <span className="font-semibold">PPMO e-GP Mandatory Document Checklist &amp; Non-Responsive Risk Gatekeeper</span> — based on <strong>ITB 21.1(b) (Works 1S2E) / ITB 23.1(b) (Goods 1S2E)</strong>. Two-envelope submission: Technical Bid (Part A, 10 items) and Price Bid (Part B, 4 items). Any missing <strong>Mandatory</strong> (or active Conditional Mandatory) document triggers the Note (a) non-responsive risk.
        </div>

        <div className={cn("rounded-xl border-2 px-4 py-3 text-sm leading-relaxed", egpNonResponsiveRisk ? "border-red-600 bg-red-50 text-red-950" : "border-emerald-600 bg-emerald-50 text-emerald-950")}>
          <span className="flex items-center gap-2 font-bold text-base">
            {egpNonResponsiveRisk ? <><ShieldAlert className="w-5 h-5 shrink-0 text-red-700" /> ⚠️ NON-RESPONSIVE RISK (Note a)</> : <><CheckCircle2 className="w-5 h-5 shrink-0 text-emerald-700" /> e-GP READY — NO NON-RESPONSIVE RISK</>}
          </span>
          {egpNonResponsiveRisk ? (
            <p className="mt-1 font-semibold">⚠️ NON-RESPONSIVE RISK (Note a): Missing mandatory document(s) will cause automatic bid rejection during Technical Evaluation. {egpMissingItems.length > 0 && <>Missing: {egpMissingItems.map((i) => i.title).join("; ")}.</>} {jvMissingLabels.length > 0 && <>JV partner documents missing: {jvMissingLabels.join("; ")}.</>} {isJV && !jvShareValid && <>JV shares sum to {jvShareTotal.toFixed(1)}% (must be 100%).</>}</p>
          ) : (
            <p className="mt-1 font-semibold">All active mandatory documents are verified ready. You may proceed to e-GP submission — keep the Confidentiality Guard below in mind for the Technical envelope.</p>
          )}
        </div>

        <div className="rounded-xl border-2 border-amber-500 bg-amber-50 px-4 py-3 text-sm leading-relaxed text-amber-950">
          <span className="flex items-center gap-2 font-bold text-amber-800"><EyeOff className="w-5 h-5 shrink-0" /> Confidentiality Guard (ITB 11.5 / 12.5)</span>
          <p className="mt-1 font-semibold">Do NOT upload any price / BoQ details inside the Technical Bid envelope or its PDFs. The Technical Bid must contain no price information whatsoever — price belongs only in the Price Bid envelope (Letter of Price Bid + BoQ). Uploading price details in the Technical envelope can cause rejection.</p>
        </div>

        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2"><FileCheck2 className="w-5 h-5" /> e-GP Readiness Score &amp; Bidding Mode</CardTitle>
            <CardDescription>Live score across all active mandatory documents (including JV partner-wise Note (b) rows when JV mode is active).</CardDescription>
          </CardHeader>
          <CardContent className="space-y-4">
            <div className="flex flex-wrap items-center gap-4">
              <div className="text-center">
                <p className={cn("text-4xl font-extrabold", egpScore === 100 ? "text-emerald-700" : egpScore >= 50 ? "text-amber-700" : "text-red-700")}>{egpScore}%</p>
                <p className="text-xs text-slate-500 font-medium">e-GP Readiness Score</p>
                <p className="text-xs text-slate-500">{egpReadyForScore} / {egpTotalForScore} checks ready</p>
              </div>
              <div className="flex-1 min-w-[220px]">
                <div className="h-4 rounded-full bg-slate-200 overflow-hidden">
                  <div className={cn("h-full transition-all", egpScore === 100 ? "bg-emerald-600" : egpScore >= 50 ? "bg-amber-500" : "bg-red-600")} style={{ width: `${egpScore}%` }} />
                </div>
                <p className="text-xs text-slate-500 mt-1.5">{egpActiveItems.length} active envelope document(s) · {jvDocTotal} JV partner document check(s) · {egpMissingItems.length + jvMissingLabels.length} missing</p>
              </div>
              <Badge variant={egpNonResponsiveRisk ? "destructive" : "success"} className="px-3 py-1.5 text-sm">{egpNonResponsiveRisk ? "NON-RESPONSIVE RISK" : "READY FOR e-GP"}</Badge>
            </div>
            <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
              <div className="space-y-1">
                <Label>Bidding Mode</Label>
                <div className="flex bg-slate-100 rounded-lg border border-slate-200 overflow-hidden">
                  <Button type="button" variant={egp.biddingMode === "single" ? "default" : "outline"} size="sm" onClick={() => setEgp((p) => ({ ...p, biddingMode: "single" }))} className={cn("flex-1 px-2 text-xs font-medium", egp.biddingMode === "single" && "bg-slate-900 hover:bg-slate-800 text-white")}>Single Entity</Button>
                  <Button type="button" variant={egp.biddingMode === "jv" ? "default" : "outline"} size="sm" onClick={() => setEgp((p) => ({ ...p, biddingMode: "jv" }))} className={cn("flex-1 px-2 text-xs font-medium", egp.biddingMode === "jv" && "bg-violet-600 hover:bg-violet-700 text-white")}>Joint Venture (JV — Up to 3 Partners)</Button>
                </div>
              </div>
              <div className="space-y-1">
                <Label>Bidder Type (domestic-only documents)</Label>
                <div className="flex bg-slate-100 rounded-lg border border-slate-200 overflow-hidden">
                  <Button type="button" variant={egp.domesticBidder ? "default" : "outline"} size="sm" onClick={() => setEgp((p) => ({ ...p, domesticBidder: true }))} className={cn("flex-1 px-2 text-xs font-medium", egp.domesticBidder && "bg-emerald-600 hover:bg-emerald-700 text-white")}>Domestic Bidder</Button>
                  <Button type="button" variant={!egp.domesticBidder ? "default" : "outline"} size="sm" onClick={() => setEgp((p) => ({ ...p, domesticBidder: false }))} className={cn("flex-1 px-2 text-xs font-medium", !egp.domesticBidder && "bg-slate-900 hover:bg-slate-800 text-white")}>Foreign Bidder</Button>
                </div>
              </div>
              <div className="space-y-1">
                <Label>Price Adjustment (BDS ITB 14.6 / 15.4)</Label>
                <div className="flex bg-slate-100 rounded-lg border border-slate-200 overflow-hidden">
                  <Button type="button" variant={!egp.priceAdjustmentApplicable ? "default" : "outline"} size="sm" onClick={() => setEgp((p) => ({ ...p, priceAdjustmentApplicable: false }))} className={cn("flex-1 px-2 text-xs font-medium", !egp.priceAdjustmentApplicable && "bg-slate-900 hover:bg-slate-800 text-white")}>Not Applicable</Button>
                  <Button type="button" variant={egp.priceAdjustmentApplicable ? "default" : "outline"} size="sm" onClick={() => setEgp((p) => ({ ...p, priceAdjustmentApplicable: true }))} className={cn("flex-1 px-2 text-xs font-medium", egp.priceAdjustmentApplicable && "bg-amber-600 hover:bg-amber-700 text-white")}>Applicable — Mandatory</Button>
                </div>
              </div>
            </div>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
              <div className="space-y-1"><Label>Business Registration Licence — Renewal Fiscal Year</Label>
                <Select value={egp.businessLicenseRenewalFY} onValueChange={(v) => setEgp((p) => ({ ...p, businessLicenseRenewalFY: v }))}>
                  <SelectTrigger className="w-full"><SelectValue /></SelectTrigger>
                  <SelectContent>
                    <SelectItem value="2080/81">2080/81</SelectItem>
                    <SelectItem value="2081/82">2081/82</SelectItem>
                    <SelectItem value="2082/83">2082/83</SelectItem>
                    <SelectItem value="2083/84">2083/84</SelectItem>
                  </SelectContent>
                </Select>
              </div>
              <div className="space-y-1"><Label>Tax Clearance Certificate — Fiscal Year</Label>
                <Select value={egp.taxClearanceFY} onValueChange={(v) => setEgp((p) => ({ ...p, taxClearanceFY: v }))}>
                  <SelectTrigger className="w-full"><SelectValue /></SelectTrigger>
                  <SelectContent>
                    <SelectItem value="2080/81">2080/81</SelectItem>
                    <SelectItem value="2081/82">2081/82</SelectItem>
                    <SelectItem value="2082/83">2082/83</SelectItem>
                    <SelectItem value="2083/84">2083/84</SelectItem>
                  </SelectContent>
                </Select>
              </div>
            </div>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2"><FileText className="w-5 h-5" /> Part A — Technical Bid Documents (10 Items)</CardTitle>
            <CardDescription>ITB 21.1(b) Works 1S2E / ITB 23.1(b) Goods 1S2E — Technical envelope. No price information permitted (ITB 11.5 / 12.5).</CardDescription>
          </CardHeader>
          <CardContent className="space-y-2">
            {egpTechItems.map((it) => renderItemRow(it, "A"))}
          </CardContent>
        </Card>

        {isJV && (
          <Card>
            <CardHeader>
              <CardTitle className="flex items-center gap-2"><Users className="w-5 h-5" /> Note (b) — JV Partner-wise Document Verification (per partner)</CardTitle>
              <CardDescription>Each JV partner must separately furnish: Company Registration, VAT/PAN, Business Licence, Tax Clearance, Bolpatra ID and Email Consent confirmation. Partner names &amp; shares are edited in Section IV → ELI-2 (Form 2).</CardDescription>
            </CardHeader>
            <CardContent className="space-y-4">
              <div className={cn("rounded-lg border px-3 py-2 text-sm font-semibold", jvShareValid ? "border-emerald-300 bg-emerald-50 text-emerald-900" : "border-red-300 bg-red-50 text-red-900")}>
                JV share total: {jvShareTotal.toFixed(1)}% — {jvShareValid ? "PASS (sums to 100%)" : "FAIL — partner shares must sum to 100% (edit shares in Section IV → ELI-2)"}
              </div>
              {jvPartnerIndices.map((pi) => (
                <div key={pi} className="rounded-xl border border-slate-200 bg-white p-4 space-y-2">
                  <p className="text-sm font-bold text-slate-900">{jvPartnerLabel(pi)}: <span className="font-semibold text-violet-800">{jvPartnerName(pi)}</span> <span className="text-xs font-medium text-slate-500">· Share: {jvPartners[pi]?.share || "—"}%{pi === 0 ? " · Lead Partner" : ""}</span></p>
                  <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-2">
                    {JV_DOC_DEFS.map((d) => {
                      const k = `p${pi}-${d.key}`;
                      const checked = !!egp.jvPartnerDocs[k];
                      return (
                        <label key={d.key} className={cn("flex items-center gap-2 rounded-lg border px-3 py-2 text-sm cursor-pointer", checked ? "border-emerald-300 bg-emerald-50" : "border-red-200 bg-red-50")}>
                          <input type="checkbox" checked={checked} onChange={(e) => setEgp((p) => ({ ...p, jvPartnerDocs: { ...p.jvPartnerDocs, [k]: e.target.checked } }))} className="h-4 w-4 accent-emerald-600 shrink-0" />
                          <span className="flex-1">{d.label}</span>
                          {checked ? <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" /> : <XCircle className="w-4 h-4 text-red-600 shrink-0" />}
                        </label>
                      );
                    })}
                  </div>
                </div>
              ))}
              <p className="text-xs text-slate-500">JV partner documents ready: {jvDocReady} / {jvDocTotal}. All rows must be checked — any missing partner document triggers the Note (a) non-responsive risk above.</p>
            </CardContent>
          </Card>
        )}

        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2"><Calculator className="w-5 h-5" /> Part B — Price Bid Documents (4 Items)</CardTitle>
            <CardDescription>ITB 21.1(b) Works 1S2E / ITB 23.1(b) Goods 1S2E — Price envelope only.</CardDescription>
          </CardHeader>
          <CardContent className="space-y-2">
            {egpPriceItems.map((it) => renderItemRow(it, "B"))}
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2"><Lock className="w-5 h-5" /> Additional Documents Specified in BDS (Conditional)</CardTitle>
            <CardDescription>Toggle ON only if the Bid Data Sheet specifies extra documents. When ON, the item becomes Conditional Mandatory and counts toward the readiness score &amp; Note (a) risk.</CardDescription>
          </CardHeader>
          <CardContent className="space-y-4">
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div className="space-y-2 rounded-lg border border-slate-200 p-3">
                <label className="flex items-center gap-2 text-sm font-semibold cursor-pointer">
                  <input type="checkbox" checked={egp.techAdditionalApplicable} onChange={(e) => setEgp((p) => ({ ...p, techAdditionalApplicable: e.target.checked }))} className="h-4 w-4 accent-violet-600" />
                  Technical Bid — ITB 11.2 (i) / 12.2 (h) applies
                </label>
                <Input value={egp.techAdditionalNote} onChange={(e) => setEgp((p) => ({ ...p, techAdditionalNote: e.target.value }))} placeholder="e.g. Manufacturer Authorization, Site Visit Certificate, Self-Declaration" disabled={!egp.techAdditionalApplicable} />
                <p className="text-xs text-slate-500">Examples: Manufacturer Authorization · Site Visit Certificate · Self-Declaration.</p>
              </div>
              <div className="space-y-2 rounded-lg border border-slate-200 p-3">
                <label className="flex items-center gap-2 text-sm font-semibold cursor-pointer">
                  <input type="checkbox" checked={egp.priceAdditionalApplicable} onChange={(e) => setEgp((p) => ({ ...p, priceAdditionalApplicable: e.target.checked }))} className="h-4 w-4 accent-violet-600" />
                  Price Bid — ITB 11.3 (e) / 12.3 (c) applies
                </label>
                <Input value={egp.priceAdditionalNote} onChange={(e) => setEgp((p) => ({ ...p, priceAdditionalNote: e.target.value }))} placeholder="Describe extra price-bid document(s) specified in BDS" disabled={!egp.priceAdditionalApplicable} />
                <p className="text-xs text-slate-500">Describe any extra document(s) the BDS requires in the Price Bid.</p>
              </div>
            </div>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2"><Printer className="w-5 h-5" /> Export e-GP Pre-Submission Audit Checklist</CardTitle>
            <CardDescription>Print the complete audit summary (this tab is included in Print / Save PDF), or export the formula-linked Excel workbook — it now includes an <strong>eGP_Checklist</strong> sheet with every Part A / Part B item, JV partner rows, readiness score and Note (a) risk status.</CardDescription>
          </CardHeader>
          <CardContent className="flex flex-wrap gap-2">
            <Button onClick={handlePrint} disabled={isPrinting} className="flex items-center gap-2 bg-slate-900 text-white hover:bg-slate-800 text-sm font-medium px-4 py-2">{isPrinting ? <Loader2 className="w-4 h-4 animate-spin" /> : <Printer className="w-4 h-4" />} Print Audit Checklist</Button>
            <Button onClick={handleExportExcel} disabled={isExporting} className="flex items-center gap-2 bg-green-600 text-white hover:bg-green-700 text-sm font-medium px-4 py-2">{isExporting ? <Loader2 className="w-4 h-4 animate-spin" /> : <Download className="w-4 h-4" />} Export Excel (incl. eGP_Checklist)</Button>
          </CardContent>
        </Card>
      </div>
    );
  };
  const renderTabChecklist = () => {
    const letterheadComplete = contractor.firmNameEn && contractor.firmNameNp && contractor.address && contractor.proprietorName && contractor.proprietorDesignation && contractor.phone && contractor.email && contractor.panVatNo && contractor.registrationNo && contractor.employerName && contractor.contractId && contractor.projectName && contractor.estimatedCost;
    const items = [
      { id: "letterhead", label: "Contractor Letterhead & Master Profile Complete", detail: "Firm name, address, proprietor/signatory, PAN/VAT, registration, employer, Contract ID & project", pass: !!letterheadComplete },
      { id: "signature", label: "Signature & Stamp Uploaded", detail: "Transparent PNG signature and company stamp in master profile", pass: !!contractor.signatureDataUrl && !!contractor.stampDataUrl },
      { id: "aact", label: `AACT — Best ${bestK} of last 10 years (FIN-2)`, detail: `Calculated: NRs. ${fmt(aact)} vs Required: NRs. ${fmt(aactRequired)} — ${aactGap >= 0 ? `पुग / बचत NRs. ${fmt(aactGap)}` : `अपुग रकम NRs. ${fmt(Math.abs(aactGap))}`}`, pass: aactPass },
      { id: "experience", label: `Specific Experience — ${specificExpRuleRef}`, detail: `Value: NRs. ${fmt(expValue)} vs Threshold: NRs. ${fmt(expEffectiveThreshold)}; Production: ${experience.annualProductionRate || "—"}% (≥80%)`, pass: expPass },
      { id: "financial", label: "Liquid Assets / Line of Credit", detail: `Net: NRs. ${fmt(financialResources)} vs Required: NRs. ${fmt(requiredLiquid)}`, pass: financialPass },
      { id: "bidcapacity", label: "Bid Capacity = (A × N × 1.5) − B", detail: `Capacity: NRs. ${fmt(bidCapacityVal)} vs Quoted: NRs. ${fmt(quotedBidNum)}`, pass: bidCapacityPass },
      { id: "saturation", label: "Running Contracts Saturation — ITB 4.10 & 4.11 (< 5)", detail: `${runningContractsNum} running open-competitive contract(s) (post-2078/12/03, excl. Rule 117 & foreign-funded)`, pass: saturationPass },
      { id: "bg", label: "Bank Guarantee Verification (≥ Bid Validity + 30 days)", detail: `${bankGuarantee.bankName || "—"} · ${bankGuarantee.guaranteeNo || "—"} · NRs. ${fmt(bgAmount)} · Valid to ${bankGuarantee.validityDate || "—"}`, pass: bgPass },
      { id: "lowbid", label: "30% Low-Bid Guard — ITB 32.2 / 35.2", detail: `Below estimate: ${belowPct.toFixed(2)}% (bids >30% below estimate liable to disqualification)`, pass: !isLowBidDisqualified },
      { id: "bidvalidity", label: `Bid Validity (${isTierA ? "45" : "90"} days default)`, detail: `Set: ${bidForm.bidValidityDays} days`, pass: parseInt(bidForm.bidValidityDays, 10) >= (isTierA ? 45 : 90) },
      { id: "securityvalidity", label: "Bid Security Validity (Bid Validity + 30 days)", detail: `Set: ${bidForm.bidSecurityValidityDays} days vs Minimum: ${minBidSecurityValidity} days`, pass: bidSecurityValidityPass },
      { id: "taxdocs", label: "Tax & Registration Documents", detail: "PAN/VAT certificate, registration certificate, tax clearance", pass: !!contractor.panVatNo && !!contractor.registrationNo },
      { id: "egp-gatekeeper", label: "PPMO e-GP Gatekeeper — ITB 21.1(b) / 23.1(b) (Note a/b)", detail: `Readiness ${egpScore}% (${egpReadyForScore}/${egpTotalForScore}) — ${egpNonResponsiveRisk ? "NON-RESPONSIVE RISK: missing mandatory document(s)" : "all active mandatory documents ready"}`, pass: !egpNonResponsiveRisk },
    ];
    const allPass = items.every((i) => i.pass);
    return (
      <div className="space-y-4">
        <div className={cn("rounded-xl border px-4 py-3 text-sm leading-relaxed", isTierA ? "border-emerald-200 bg-emerald-50 text-emerald-950" : isTierB ? "border-indigo-200 bg-indigo-50 text-indigo-950" : "border-violet-200 bg-violet-50 text-violet-950")}>
          <span className="font-semibold">{TIER_LABELS[procurementTier]}:</span> PPMO Standard Bidding Documents (Revised September 2026) — Section IV forms, EQC gap analysis (अपुग / बचत), Bank Guarantee verification and formula-linked Excel are included in Print and Export.
        </div>
        {isLowBidDisqualified && (
          <div className="rounded-xl border-2 border-red-600 bg-red-50 px-4 py-3 text-sm leading-relaxed text-red-950">
            <span className="flex items-center gap-2 font-bold text-red-700"><AlertTriangle className="w-5 h-5 shrink-0" /> 30% BELOW ESTIMATE — LEGAL DISQUALIFICATION ALERT (ITB 32.2 / 35.2)</span>
            <p className="mt-1 font-semibold">Quoted bid is {belowPct.toFixed(2)}% below the Approved Estimated Cost — more than 30% below estimate (ITB 32.2 / 35.2).</p>
          </div>
        )}
        <div className="flex items-center justify-between mb-2">
          <h3 className="text-lg font-semibold">Final Pre-Submission Readiness</h3>
          <Badge variant={allPass ? "success" : "destructive"} className="px-3 py-1.5">{allPass ? "READY FOR e-GP SUBMISSION" : "NOT READY — FIX ITEMS BELOW"}</Badge>
        </div>
        <div className="space-y-2">
          {items.map((item) => (
            <div key={item.id} className={cn("flex items-center justify-between p-3 rounded-lg border", item.pass ? "border-green/50 bg-green/5" : "border-red/50 bg-red/5")}>
              <div className="flex-1">
                <div className="flex items-center gap-2"><span className="font-medium">{item.label}</span>{item.pass ? <CheckCircle2 className="w-4 h-4 text-green-600" /> : <XCircle className="w-4 h-4 text-red-600" />}</div>
                <p className="text-xs text-muted-foreground mt-1">{item.detail}</p>
              </div>
              {statusBadge(item.pass)}
            </div>
          ))}
        </div>
        {!allPass && (
          <Card className="border-amber/50 bg-amber/5"><CardHeader><CardTitle>Action Required</CardTitle><CardDescription>Complete all failing items above before submitting through e-GP. Ensure "Print With Sign &amp; Stamp" is enabled and signature/stamp are uploaded.</CardDescription></CardHeader></Card>
        )}
        {allPass && (
          <Card className="border-emerald/50 bg-emerald/5"><CardHeader><CardTitle>All Clear ✓</CardTitle><CardDescription>All PPMO Sep 2026 checks pass — letterhead, Section IV forms, EQC gap analysis, saturation, BG verification and validity. You may now print and submit via e-GP.</CardDescription></CardHeader></Card>
        )}
      </div>
    );
  };

  const printHeader = () => (
    <div className="print-header">
      {letterheadMode === "letterhead" ? (
        <div className="print-letterhead">
          <div className="print-firm-name">{contractor.firmNameEn || "[Firm / Company Name]"}</div>
          {contractor.firmNameNp && <div className="print-firm-name-np">{contractor.firmNameNp}</div>}
          <div className="print-firm-address">{contractor.address || "[Address]"}</div>
          <div className="print-firm-contact">{contractor.phone} &nbsp;|&nbsp; {contractor.email} &nbsp;|&nbsp; PAN/VAT: {contractor.panVatNo} &nbsp;|&nbsp; Reg: {contractor.registrationNo}</div>
        </div>
      ) : (
        <div className="print-letterhead"><div className="print-firm-name">&nbsp;</div></div>
      )}
    </div>
  );
  const printSignBlock = () => printMode === "with-sign-stamp" ? (
    <div className="print-sign-block">
      {contractor.signatureDataUrl ? <img src={contractor.signatureDataUrl} alt="Signature" className="print-sig-img" /> : <div className="print-sig-placeholder">___________________</div>}
      <div className="print-sig-label">{contractor.proprietorName || "[Authorized Signatory]"}<br />{contractor.proprietorDesignation || "[Designation]"}<br />{contractor.firmNameEn || "[Firm Name]"}</div>
      {contractor.stampDataUrl ? <img src={contractor.stampDataUrl} alt="Stamp" className="print-stamp-img" /> : <div className="print-stamp-placeholder">[Company Stamp]</div>}
    </div>
  ) : null;

  const renderPrintLayout = () => (
    <div className="print-layout" ref={printRef}>
      <div className="print-page">
        {printHeader()}
        <div className="print-content">
          <h1 className="print-title">{isTwoEnvelope ? "Letter of Technical Bid (No Price Disclosed)" : "Letter of Bid"} / बोलपत्र फाराम</h1>
          <p className="print-subtitle">{TIER_LABELS[procurementTier]} — PPMO Standard Bidding Documents (Revised September 2026), Section IV</p>
          {isLowBidDisqualified && (
            <div className="print-section" style={{ border: "2px solid #b91c1c", background: "#fef2f2", padding: "3mm" }}>
              <p style={{ fontWeight: "bold", color: "#b91c1c" }}>30% BELOW ESTIMATE ALERT (ITB 32.2 / 35.2): Bid Disqualified from Evaluation</p>
              <p>Quoted bid is {belowPct.toFixed(2)}% below the Approved Estimated Cost — more than 30% below estimate.</p>
            </div>
          )}
          <div className="print-section"><p className="print-label">To:</p><p className="print-value">{contractor.employerName || "[Employer Name]"}</p></div>
          <div className="print-section"><p className="print-label">Contract Identification No.:</p><p className="print-value">{contractor.contractId || "[Contract ID]"}</p></div>
          <div className="print-section"><p className="print-label">Name of Contract / Project:</p><p className="print-value">{contractor.projectName || "[Project Name]"}</p></div>
          <div className="print-section"><p className="print-label">Estimated Cost:</p><p className="print-value">NRs. {formatNepaliNumber(contractor.estimatedCost)}</p></div>
          {!isTwoEnvelope && (
            <>
              <div className="print-section"><p className="print-label">Quoted Bid Amount (Figures):</p><p className="print-value font-mono font-bold">NRs. {formatNepaliNumber(bidForm.quotedBidAmount)}</p></div>
              <div className="print-section"><p className="print-label">Quoted Bid Amount (Words):</p><p className="print-value font-mono">{amountInWords(bidForm.quotedBidAmount)}</p></div>
            </>
          )}
          {isTwoEnvelope && <div className="print-section"><p className="print-label">Price Disclosure:</p><p className="print-value">No price is disclosed in this Technical Bid (NCB 1S2E Two-Envelope procedure). Price is submitted separately in the Letter of Price Bid.</p></div>}
          <div className="print-section"><p className="print-label">Bid Validity:</p><p className="print-value">{bidForm.bidValidityDays} days from date of submission</p></div>
          <div className="print-section"><p className="print-label">Bidder:</p><p className="print-value">{contractor.firmNameEn || "[Firm Name]"} ({contractor.firmNameNp || "[फर्मको नाम]"})</p></div>
          <div className="print-section"><p className="print-label">Proprietor / Authorized Signatory:</p><p className="print-value">{contractor.proprietorName || "[Name]"} — {contractor.proprietorDesignation || "[Designation]"}</p></div>
          <div className="print-section"><p className="print-label">Bid Security Amount:</p><p className="print-value">NRs. {formatNepaliNumber(bidForm.bidSecurityAmount)} (validity: {bidForm.bidSecurityValidityDays} days)</p></div>
          <div className="print-section"><p className="print-label">Performance Security Amount:</p><p className="print-value">NRs. {formatNepaliNumber(bidForm.performanceSecurityAmount)}</p></div>
          <div className="print-section"><p className="print-label">Declarations (PPMO Sep 2026):</p><p className="print-value">We confirm we are not blacklisted, have no conflict of interest, and have fewer than 5 running open-competitive construction contracts as per ITB 4.10 &amp; 4.11. We agree to abide by this Bid for {bidForm.bidValidityDays} days. Until a formal Contract is executed, this Bid together with your written acceptance shall constitute a binding Contract.</p></div>
          {printSignBlock()}
        </div>
      </div>

      {isTwoEnvelope && (
        <div className="print-page">
          {printHeader()}
          <div className="print-content">
            <h1 className="print-title">Letter of Price Bid</h1>
            <p className="print-subtitle">{TIER_LABELS[procurementTier]} — Price Envelope Only</p>
            <div className="print-section"><p className="print-label">To:</p><p className="print-value">{contractor.employerName || "[Employer Name]"}</p></div>
            <div className="print-section"><p className="print-label">Contract Identification No.:</p><p className="print-value">{contractor.contractId || "[Contract ID]"}</p></div>
            <div className="print-section"><p className="print-label">Name of Contract / Project:</p><p className="print-value">{contractor.projectName || "[Project Name]"}</p></div>
            <div className="print-section"><p className="print-label">Quoted Bid Amount (Figures):</p><p className="print-value font-mono font-bold">NRs. {formatNepaliNumber(bidForm.quotedBidAmount)}</p></div>
            <div className="print-section"><p className="print-label">Quoted Bid Amount (Words):</p><p className="print-value font-mono">{amountInWords(bidForm.quotedBidAmount)}</p></div>
            <div className="print-section"><p className="print-label">Bid Validity:</p><p className="print-value">{bidForm.bidValidityDays} days from date of submission</p></div>
            {printSignBlock()}
          </div>
        </div>
      )}

      <div className="print-page">
        {printHeader()}
        <div className="print-content">
          <h1 className="print-title">Bidder Information (ELI-1) &amp; JV Information (ELI-2)</h1>
          <div className="print-section"><p className="print-label">Bidder Name:</p><p className="print-value">{contractor.firmNameEn || "[Firm Name]"} ({contractor.firmNameNp || "[फर्मको नाम]"})</p></div>
          <div className="print-section"><p className="print-label">Address:</p><p className="print-value">{contractor.address || "[Address]"}</p></div>
          <div className="print-section"><p className="print-label">PAN / VAT No.:</p><p className="print-value">{contractor.panVatNo || "[PAN/VAT]"}</p></div>
          <div className="print-section"><p className="print-label">Registration No.:</p><p className="print-value">{contractor.registrationNo || "[Reg. No.]"}</p></div>
          <div className="print-section"><p className="print-label">Proprietor / Authorized Representative:</p><p className="print-value">{contractor.proprietorName || "[Name]"} — {contractor.proprietorDesignation || "[Designation]"}</p></div>
          <div className="print-section"><p className="print-label">Joint Venture Partners (ELI-2, BDS ITB 4.1(a)):</p>
            <div className="print-table"><table><thead><tr><th>Partner</th><th>Share %</th><th>Country</th></tr></thead><tbody>
              {jvPartners.filter((x) => x.name.trim() !== "").length > 0 ? jvPartners.filter((x) => x.name.trim() !== "").map((x, i) => (<tr key={i}><td>{x.name}</td><td>{x.share}</td><td>{x.country}</td></tr>)) : <tr><td colSpan={3}>Single entity — not applicable</td></tr>}
            </tbody></table></div>
          </div>
          <div className="print-section"><p className="print-label">Self-Declaration &amp; Running Contracts Saturation (ITB 4.10 &amp; 4.11):</p><p className="print-value print-declaration">I, {contractor.proprietorName || "[Name]"}, representing {contractor.firmNameEn || "[Firm Name]"}, hereby declare that my firm is not blacklisted, has no conflict of interest, and has fewer than 5 running open-competitive construction contracts (post-2078/12/03, excluding Rule 117 completed &amp; foreign-funded works). Running contracts declared: {runningContractsNum}. Date: {declaration.declarationDate || "—"} · Place: {declaration.declarationPlace || "—"}</p></div>
          {printSignBlock()}
        </div>
      </div>

      {!isTierA && (
        <div className="print-page">
          {printHeader()}
          <div className="print-content">
            <h1 className="print-title">Site Organization, Method Statement &amp; Mobilization Schedule</h1>
            <div className="print-section"><p className="print-label">Employer / Contract ID / Project:</p><p className="print-value">{contractor.employerName || "—"} · {contractor.contractId || "—"} · {contractor.projectName || "—"}</p></div>
            <div className="print-section"><p className="print-label">Method Statement:</p><p className="print-value">{siteData.methodStatement || "—"}</p></div>
            <div className="print-section"><p className="print-label">Mobilization Schedule:</p><p className="print-value">{siteData.mobilizationSchedule || "—"}</p></div>
            <div className="print-section"><p className="print-label">Key Personnel:</p>
              <div className="print-table"><table><thead><tr><th>Role</th><th>Name</th><th>Qualification</th><th>Experience</th></tr></thead><tbody>
                {personnel.map((r, i) => (<tr key={i}><td>{r.role}</td><td>{r.name || "—"}</td><td>{r.qualification || "—"}</td><td>{r.experience || "—"}</td></tr>))}
              </tbody></table></div>
            </div>
            <div className="print-section"><p className="print-label">Equipment:</p>
              <div className="print-table"><table><thead><tr><th>Item</th><th>Description</th><th>Capacity</th><th>Qty</th></tr></thead><tbody>
                {equipment.map((r, i) => (<tr key={i}><td>{r.item}</td><td>{r.description || "—"}</td><td>{r.capacity || "—"}</td><td>{r.quantity || "—"}</td></tr>))}
              </tbody></table></div>
            </div>
            {printSignBlock()}
          </div>
        </div>
      )}

      <div className="print-page">
        {printHeader()}
        <div className="print-content">
          <h1 className="print-title">Bank Guarantee Verification &amp; Securities</h1>
          <p className="print-subtitle">Bank Guarantee is issued by the commercial bank on its own letterhead — no BG letter template is generated. Verification details only.</p>
          <div className="print-section"><p className="print-label">Bank Name:</p><p className="print-value">{bankGuarantee.bankName || "—"}</p></div>
          <div className="print-section"><p className="print-label">Guarantee No.:</p><p className="print-value">{bankGuarantee.guaranteeNo || "—"}</p></div>
          <div className="print-section"><p className="print-label">BG Amount:</p><p className="print-value">NRs. {formatNepaliNumber(bankGuarantee.amount)}</p></div>
          <div className="print-section"><p className="print-label">BG Validity Date:</p><p className="print-value">{bankGuarantee.validityDate || "—"} (required ≥ Bid Validity + 30 days = {minBidSecurityValidity} days)</p></div>
          <div className="print-section"><p className="print-label">Bid Security:</p><p className="print-value">NRs. {fmt(bidSecurityCalc)} ({bidSecurityRate}% of bid) · Validity {bidSecurityValidityDaysNum} days — {bidSecurityValidityPass ? "PASS" : "FAIL"}</p></div>
          <div className="print-section"><p className="print-label">Performance Security:</p><p className="print-value">NRs. {fmt(performanceSecurityCalc)} — {belowPct > 15 ? "(0.05 × Bid) + 0.50 × ((0.85 × Estimate) − Bid)" : "0.05 × BidAmount"}</p></div>
          <div className="print-section"><p className="print-label">Front-loading / unbalanced additional security info (ITB 26.1 / 35.5):</p><p className="print-value">NRs. {fmt(frontLoadingAdditional)} · 8% of bid = NRs. {fmt(quotedBidNum * 0.08)}</p></div>
          {printSignBlock()}
        </div>
      </div>

      <div className="print-page">
        {printHeader()}
        <div className="print-content">
          <h1 className="print-title">Priced Bill of Quantities (BoQ)</h1>
          <div className="print-table"><table><thead><tr><th>Item No.</th><th>Description</th><th>Unit</th><th>Quantity</th><th>Rate (NRs.)</th><th>Amount (NRs.)</th></tr></thead><tbody>
            {boqRows.map((r, i) => (<tr key={i}><td>{r.no}</td><td>{r.desc}</td><td>{r.unit}</td><td>{r.qty}</td><td>{r.rate}</td><td>{fmt(parseMoney(r.qty) * parseMoney(r.rate))}</td></tr>))}
            <tr><td colSpan={5}><strong>Total BoQ Amount</strong></td><td><strong>{fmt(boqTotal)}</strong></td></tr>
            <tr><td colSpan={5}><strong>Adjusted Total ({boqAdjustNum}%)</strong></td><td><strong>{fmt(boqAdjustedTotal)}</strong></td></tr>
          </tbody></table></div>
          <div className="print-section mt-6"><p className="print-label">Below % vs Estimate (ITB 32.2 / 35.2):</p><p className="print-value">{belowPct.toFixed(2)}% below {isLowBidDisqualified ? "— DISQUALIFIED (>30%)" : ""}</p></div>
          <div className="print-section"><p className="print-label">Performance Security:</p><p className="print-value">NRs. {fmt(performanceSecurityCalc)}</p></div>
          {printSignBlock()}
        </div>
      </div>

      <div className="print-page">
        {printHeader()}
        <div className="print-content">
          <h1 className="print-title">Power of Attorney (PoA)</h1>
          <p className="print-subtitle">Section IV — Auto-generated · Technical Bid Item A7 (ITB 21.1(b) / 23.1(b))</p>
          <div className="print-section"><p className="print-value">We, <strong>{contractor.firmNameEn || "[Firm / Company Name]"}</strong> ({contractor.firmNameNp || "[फर्मको नाम]"}), having its registered office at {contractor.address || "[Address]"}, Registration No. {contractor.registrationNo || "[Reg. No.]"} and PAN/VAT No. {contractor.panVatNo || "[PAN/VAT]"}, do hereby appoint and authorize <strong>{authorizedRepName || "[Authorized Representative]"}</strong>, {authorizedRepDesignation || "[Designation]"}, as our true and lawful attorney-in-fact.</p></div>
          <div className="print-section"><p className="print-value">The Authorized Representative is hereby granted full authority to sign, submit, modify, withdraw and execute, on our behalf, the Bid and all related documents for <strong>Contract Identification No. {contractor.contractId || "[Contract ID]"}</strong> — <strong>{contractor.projectName || "[Name of Contract / Project]"}</strong> — including the Letter of Technical Bid, Letter of Price Bid, Bill of Quantities, Bid Security and all Section IV forms.</p></div>
          <div className="print-section"><p className="print-value">This Power of Attorney shall remain valid for the bid validity period of {bidForm.bidValidityDays} days from the date of bid submission and, if our Bid is accepted, until execution of the Contract.</p></div>
          <div className="print-section"><p className="print-value">Executed at {egp.poaPlace || "[Place]"} on {egp.poaDate || "[Date]"}.</p></div>
          {printSignBlock()}
        </div>
      </div>

      {isJV && (
        <div className="print-page">
          {printHeader()}
          <div className="print-content">
            <h1 className="print-title">Joint Venture (JV) Agreement</h1>
            <p className="print-subtitle">Section IV — Auto-generated template · Technical Bid Item A8 · ITB 4.1 (joint &amp; several liability)</p>
            <div className="print-section"><p className="print-value">This Joint Venture Agreement is made at {egp.jvAgreementPlace || "[Place]"} on {egp.jvAgreementDate || "[Date]"}, for <strong>Contract Identification No. {contractor.contractId || "[Contract ID]"}</strong> — <strong>{contractor.projectName || "[Name of Contract / Project]"}</strong>.</p></div>
            <div className="print-table"><table><thead><tr><th>Partner</th><th>Share %</th><th>Country</th><th>Designation</th></tr></thead><tbody>
              {jvPartners.map((p, i) => (<tr key={i}><td>{p.name.trim() || `[${jvPartnerLabel(i)} name]`}</td><td>{p.share || "—"}</td><td>{p.country || "—"}</td><td>{i === 0 ? "Lead Partner" : "Partner"}</td></tr>))}
              <tr><td><strong>Total</strong></td><td><strong>{jvShareTotal.toFixed(1)}%</strong></td><td colSpan={2}>{jvShareValid ? "PASS — sums to 100%" : "FAIL — must sum to 100%"}</td></tr>
            </tbody></table></div>
            <div className="print-section"><p className="print-value"><strong>Lead Partner:</strong> {jvPartners[0]?.name.trim() || "[Lead Partner]"} is designated as the Lead Partner and is authorized to act on behalf of the Joint Venture, including signing and submitting the Bid and receiving instructions and payments on behalf of all partners.</p></div>
            <div className="print-section"><p className="print-value"><strong>Joint &amp; Several Liability (ITB 4.1):</strong> All partners shall be jointly and severally liable for the execution of the Contract in accordance with the Contract terms. The JV shall submit a copy of this Agreement with the Bid, and the Agreement shall be legally binding on all partners.</p></div>
            <div className="print-section"><p className="print-value"><strong>Authorized Representative:</strong> {authorizedRepName || "[Authorized Representative]"}, {authorizedRepDesignation || "[Designation]"}, is authorized to sign, submit, modify and execute the Bid and Contract documents on behalf of the Joint Venture.</p></div>
            {printSignBlock()}
          </div>
        </div>
      )}

      <div className="print-page">
        {printHeader()}
        <div className="print-content">
          <h1 className="print-title">e-GP Pre-Submission Audit Checklist (ITB 21.1(b) / 23.1(b))</h1>
          <p className="print-subtitle">PPMO e-GP Mandatory Document Checklist &amp; Non-Responsive Risk Gatekeeper — Note (a) / Note (b) enforcement</p>
          <div className="print-section"><p className="print-value"><strong>Readiness Score:</strong> {egpScore}% ({egpReadyForScore}/{egpTotalForScore}) · <strong>Bidding Mode:</strong> {isJV ? "Joint Venture (JV — Up to 3 Partners)" : "Single Entity"} · <strong>Contract:</strong> {contractor.contractId || "—"} — {contractor.projectName || "—"}</p></div>
          <div className="print-section" style={{ border: egpNonResponsiveRisk ? "2px solid #b91c1c" : "2px solid #047857", background: egpNonResponsiveRisk ? "#fef2f2" : "#ecfdf5", padding: "3mm" }}>
            <p style={{ fontWeight: "bold", color: egpNonResponsiveRisk ? "#b91c1c" : "#047857" }}>{egpNonResponsiveRisk ? "⚠️ NON-RESPONSIVE RISK (Note a): Missing mandatory document(s) will cause automatic bid rejection during Technical Evaluation." : "CLEAR — all active mandatory documents ready. No non-responsive risk."}</p>
            <p><strong>Confidentiality Guard (ITB 11.5 / 12.5):</strong> Do NOT upload any price/BoQ details inside the Technical Bid envelope/PDFs.</p>
          </div>
          <div className="print-table"><table><thead><tr><th>Item</th><th>Requirement</th><th>Format</th><th>Status</th></tr></thead><tbody>
            {egpTechItems.map((it) => (<tr key={it.id}><td>A{it.no}. {it.title}</td><td>{it.requirement}</td><td>{it.format}</td><td>{!it.active ? "N/A" : it.ready ? "READY" : "MISSING"}</td></tr>))}
            {egpPriceItems.map((it) => (<tr key={it.id}><td>B{it.no}. {it.title}</td><td>{it.requirement}</td><td>{it.format}</td><td>{!it.active ? "N/A" : it.ready ? "READY" : "MISSING"}</td></tr>))}
          </tbody></table></div>
          {isJV && (
            <div className="print-table"><table><thead><tr><th>Note (b) — JV Partner Document</th><th>Status</th></tr></thead><tbody>
              {jvPartnerIndices.flatMap((pi) => JV_DOC_DEFS.map((d) => {
                const k = `p${pi}-${d.key}`;
                return (<tr key={k}><td>{jvPartnerLabel(pi)} ({jvPartnerName(pi)}) — {d.label}</td><td>{egp.jvPartnerDocs[k] ? "READY" : "MISSING"}</td></tr>);
              }))}
            </tbody></table></div>
          )}
          <div className="print-section"><p className="print-value">Business Licence Renewal FY: {egp.businessLicenseRenewalFY} · Tax Clearance FY: {egp.taxClearanceFY} · Authorized Representative (PoA): {authorizedRepName || "—"}, {authorizedRepDesignation || "—"}</p></div>
          {printSignBlock()}
        </div>
      </div>

      <div className="print-page">
        {printHeader()}
        <div className="print-content">
          <h1 className="print-title">Qualification &amp; Gap Analysis Summary (अपुग / बचत गणना)</h1>
          <p className="print-subtitle">{TIER_LABELS[procurementTier]} — FIN-2 Best {bestK} of last 10 years</p>
          <div className="print-table"><table><thead><tr><th>Criterion</th><th>Required (NRs.)</th><th>Bidder (NRs.)</th><th>Surplus / Shortfall (NRs.)</th><th>Status</th></tr></thead><tbody>
            <tr><td>AACT (FIN-2)</td><td>{fmt(aactRequired)}</td><td>{fmt(aact)}</td><td>{fmt(aactGap)}</td><td>{aactPass ? "PASS" : "SHORTFALL"}</td></tr>
            <tr><td>Specific Experience ({specificExpPct * 100}%)</td><td>{fmt(expEffectiveThreshold)}</td><td>{fmt(expValue)}</td><td>{fmt(expGap)}</td><td>{expPass ? "PASS" : "SHORTFALL"}</td></tr>
            <tr><td>Liquid Assets / Line of Credit</td><td>{fmt(requiredLiquid)}</td><td>{fmt(financialResources)}</td><td>{fmt(financialGap)}</td><td>{financialPass ? "PASS" : "SHORTFALL"}</td></tr>
            <tr><td>Bid Capacity (A×N×1.5−B)</td><td>{fmt(quotedBidNum)}</td><td>{fmt(bidCapacityVal)}</td><td>{fmt(bidCapacityGap)}</td><td>{bidCapacityPass ? "PASS" : "SHORTFALL"}</td></tr>
          </tbody></table></div>
          <div className="print-section mt-6"><p className="print-label">Bid Security:</p><p className="print-value">{fmt(bidSecurityCalc)} NRs. · Validity {bidSecurityValidityDaysNum}d (min {minBidSecurityValidity}d) — {bidSecurityValidityPass ? "PASS" : "FAIL"}</p></div>
          <div className="print-section"><p className="print-label">Performance Security:</p><p className="print-value">{fmt(performanceSecurityCalc)} NRs.</p></div>
          {printSignBlock()}
        </div>
      </div>
    </div>
  );
  return (
    <div className="thekka-sathi min-h-screen bg-slate-50">
      <Toaster />
      <header className="sticky top-0 z-50 bg-white/95 backdrop-blur-md border-b border-slate-200">
        <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4 p-4">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-primary text-white flex items-center justify-center text-lg font-bold">TS</div>
            <div>
              <h1 className="text-lg font-bold text-slate-900 tracking-tight">ठेक्का साथी (Thekka Sathi)</h1>
              <p className="text-xs text-slate-500 font-medium">{TIER_LABELS[procurementTier]}</p>
              <p className="text-[11px] text-slate-400 font-medium">PPMO Standard Bidding Documents (Revised September 2026) · Section IV</p>
            </div>
          </div>
          <div className="flex flex-col lg:flex-row gap-3 w-full lg:w-auto">
            <div className="flex flex-col gap-1.5 bg-slate-100 rounded-xl px-3 py-2 border border-slate-200">
              <span className="text-xs font-semibold text-slate-700">Procurement Tier (PPMO Sep 2026):</span>
              <div className="flex flex-col sm:flex-row bg-white rounded-lg border border-slate-200 overflow-hidden">
                <Button variant={isTierA ? "default" : "outline"} size="sm" onClick={() => selectTier("tierA-sealed")} className={cn("px-3 text-xs font-medium whitespace-nowrap", isTierA && "bg-emerald-600 hover:bg-emerald-700 text-white")}>Tier A — Sealed Quotation (≤ NRs. 2M)</Button>
                <Button variant={isTierB ? "default" : "outline"} size="sm" onClick={() => selectTier("tierB-1s1e")} className={cn("px-3 text-xs font-medium whitespace-nowrap", isTierB && "bg-indigo-600 hover:bg-indigo-700 text-white")}>Tier B — NCB 1S1E (≤ NRs. 20M)</Button>
                <Button variant={isTierC ? "default" : "outline"} size="sm" onClick={() => selectTier("tierC-1s2e")} className={cn("px-3 text-xs font-medium whitespace-nowrap", isTierC && "bg-violet-600 hover:bg-violet-700 text-white")}>Tier C — NCB 1S2E (&gt; NRs. 20M)</Button>
              </div>
            </div>
            <div className="flex items-center gap-2 bg-slate-100 rounded-xl px-3 py-2 border border-slate-200">
              <span className="text-xs font-medium text-slate-600">Document Mode:</span>
              <div className="flex bg-white rounded-lg border border-slate-200 overflow-hidden">
                <Button variant={letterheadMode === "letterhead" ? "default" : "outline"} size="sm" onClick={() => setLetterheadMode("letterhead")} className="px-3 text-xs font-medium">With Contractor Letterhead</Button>
                <Button variant={letterheadMode === "blank" ? "default" : "outline"} size="sm" onClick={() => setLetterheadMode("blank")} className="px-3 text-xs font-medium">Blank Pad</Button>
              </div>
            </div>
            <div className="flex items-center gap-2 bg-slate-100 rounded-xl px-3 py-2 border border-slate-200">
              <span className="text-xs font-medium text-slate-600">Print Mode:</span>
              <div className="flex bg-white rounded-lg border border-slate-200 overflow-hidden">
                <Button variant={printMode === "with-sign-stamp" ? "default" : "outline"} size="sm" onClick={() => setPrintMode("with-sign-stamp")} className="px-3 text-xs font-medium">Print With Sign &amp; Stamp</Button>
                <Button variant={printMode === "without-sign-stamp" ? "default" : "outline"} size="sm" onClick={() => setPrintMode("without-sign-stamp")} className="px-3 text-xs font-medium">Print Without Sign &amp; Stamp</Button>
              </div>
            </div>
            <div className="flex gap-2">
              <Button onClick={handlePrint} disabled={isPrinting} className="flex items-center gap-2 bg-slate-900 text-white hover:bg-slate-800 text-sm font-medium px-4 py-2">{isPrinting ? <Loader2 className="w-4 h-4 animate-spin" /> : <Printer className="w-4 h-4" />} Print / Save PDF</Button>
              <Button onClick={handleExportExcel} disabled={isExporting} className="flex items-center gap-2 bg-green-600 text-white hover:bg-green-700 text-sm font-medium px-4 py-2">{isExporting ? <Loader2 className="w-4 h-4 animate-spin" /> : <Download className="w-4 h-4" />} Export Linked Excel</Button>
              <Button onClick={handleBack} variant="outline" className="flex items-center gap-2 text-sm font-medium px-4 py-2"><ArrowLeft className="w-4 h-4" /> ← Back to Website</Button>
            </div>
          </div>
        </div>
      </header>

      <div className="max-w-7xl mx-auto py-6 px-4">
        <Tabs defaultValue="letterhead" onValueChange={(v) => setActiveTab(v as TabId)}>
          <TabsList className="w-full">
            <TabsTrigger value="letterhead" className="w-full"><div className="flex items-center gap-2"><Building className="w-4 h-4" /> Letterhead &amp; Tender Setup</div></TabsTrigger>
            <TabsTrigger value="forms" className="w-full"><div className="flex items-center gap-2"><FileText className="w-4 h-4" /> Section IV Bidding Forms</div></TabsTrigger>
            <TabsTrigger value="evaluation" className="w-full"><div className="flex items-center gap-2"><Calculator className="w-4 h-4" /> EQC — 10-Year Turnover &amp; Gap Analysis</div></TabsTrigger>
            <TabsTrigger value="egp-checklist" className="w-full"><div className="flex items-center gap-2"><ShieldAlert className="w-4 h-4" /> e-GP Submission Checklist (ITB 21.1 / 23.1){egpNonResponsiveRisk ? <Badge variant="destructive" className="ml-1">RISK</Badge> : <Badge variant="success" className="ml-1">{egpScore}%</Badge>}</div></TabsTrigger>
            <TabsTrigger value="checklist" className="w-full"><div className="flex items-center gap-2"><ClipboardCheck className="w-4 h-4" /> Final Checklist</div></TabsTrigger>
          </TabsList>
          <TabsContent value="letterhead" className="mt-6">{renderTabLetterhead()}</TabsContent>
          <TabsContent value="forms" className="mt-6">{renderTabForms()}</TabsContent>
          <TabsContent value="evaluation" className="mt-6">{renderTabEvaluation()}</TabsContent>
          <TabsContent value="egp-checklist" className="mt-6">{renderTabEgpChecklist()}</TabsContent>
          <TabsContent value="checklist" className="mt-6">{renderTabChecklist()}</TabsContent>
        </Tabs>
      </div>

      <div className="hidden" id="print-root">{renderPrintLayout()}</div>

      <style>{`
        @media print {
          .thekka-sathi * { visibility: hidden !important; }
          .thekka-sathi .print-layout, .thekka-sathi .print-layout * { visibility: visible !important; }
          .thekka-sathi .print-layout { position: absolute !important; top: 0; left: 0; width: 100%; background: white; }
          .thekka-sathi header, .thekka-sathi .tabs, .thekka-sathi button, .thekka-sathi input, .thekka-sathi select { display: none !important; }
          .print-page { page-break-after: always; width: 210mm; min-height: 296mm; padding: 15mm; margin: 0 auto; background: white; }
          .print-page:last-child { page-break-after: auto; }
          .print-header { border-bottom: 2px solid #000; padding-bottom: 8mm; margin-bottom: 8mm; }
          .print-letterhead { text-align: center; margin-bottom: 4mm; }
          .print-firm-name { font-size: 16pt; font-weight: bold; }
          .print-firm-name-np { font-size: 13pt; font-weight: bold; color: #444; }
          .print-firm-address { font-size: 9pt; color: #666; }
          .print-firm-contact { font-size: 8pt; color: #666; margin-top: 2mm; }
          .print-content { font-size: 10pt; line-height: 1.5; }
          .print-title { font-size: 15pt; font-weight: bold; text-align: center; margin-bottom: 2mm; }
          .print-subtitle { text-align: center; font-size: 9pt; color: #666; margin-bottom: 6mm; }
          .print-section { margin-bottom: 4mm; }
          .print-label { font-weight: bold; color: #333; }
          .print-value { margin-left: 6mm; text-align: justify; }
          .print-sign-block { margin-top: 8mm; }
          .print-sig-img { height: 10mm; margin-right: 4mm; }
          .print-stamp-img { height: 12mm; margin-left: 4mm; }
          .print-sig-placeholder { height: 10mm; width: 40mm; border-bottom: 1px solid #000; display: inline-block; margin-right: 4mm; }
          .print-stamp-placeholder { height: 12mm; width: 30mm; border: 1px solid #000; display: inline-block; margin-left: 4mm; }
          .print-sig-label { font-size: 8pt; margin-top: 2mm; }
          .print-declaration { font-style: italic; }
          .print-table { width: 100%; margin-top: 4mm; }
          .print-table table { width: 100%; border-collapse: collapse; font-size: 9pt; }
          .print-table th, .print-table td { border: 1px solid #000; padding: 2mm; text-align: left; }
          .print-table th { background: #f0f0f0; font-weight: bold; }
        }
      `}</style>
    </div>
  );
}

function StatCard({ title, value, required, pass, unit }: { title: string; value: string; required: string; pass: boolean | null; unit: string }) {
  return (
    <Card className="bg-white border border-slate-200"><CardContent className="p-4">
      <div className="flex items-center justify-between">
        <div><p className="text-xs text-slate-500 font-medium uppercase tracking-wider">{title}</p><p className="text-2xl font-bold text-slate-900">{value} {unit}</p>{required && <p className="text-xs text-slate-400">Required: {required} {unit}</p>}</div>
        {pass === null ? <Badge variant="secondary" className="h-7 w-7">—</Badge> : pass ? <Badge variant="success" className="h-7 w-7">PASS</Badge> : <Badge variant="destructive" className="h-7 w-7">FAIL</Badge>}
      </div>
    </CardContent></Card>
  );
}






