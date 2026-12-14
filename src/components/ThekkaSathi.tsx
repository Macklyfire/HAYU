import {
  useState,
  useCallback,
  useEffect,
  useRef,
  type ChangeEvent,
} from "react";
import {
  ArrowLeft,
  Download,
  FileText,
  Printer,
  Stamp,
  Signature,
  Building,
  User,
  Calculator,
  CheckCircle2,
  XCircle,
  Loader2,
  Trash2,
  Image as ImageIcon,
  Layout,
  ClipboardCheck,
  Hash,
  AlertTriangle,
} from "lucide-react";
import { toast } from "sonner";
import * as XLSX from "xlsx";

import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import {
  Tabs,
  TabsList,
  TabsTrigger,
  TabsContent,
} from "@/components/ui/tabs";
import { Badge } from "@/components/ui/badge";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Separator } from "@/components/ui/separator";
import { Toaster } from "@/components/ui/sonner";
import { cn } from "@/lib/utils";

/* ------------------------------------------------------------------ */
/* Types                                                              */
/* ------------------------------------------------------------------ */

type LetterheadMode = "letterhead" | "blank";
type PrintMode = "with-sign-stamp" | "without-sign-stamp";
type TenderThreshold = "tier1-up-to-20m" | "tier2-20m-to-100m" | "tier3-above-100m";
type TabId = "letterhead" | "forms" | "evaluation" | "checklist";

interface ContractorData {
  firmNameEn: string;
  firmNameNp: string;
  address: string;
  proprietorName: string;
  proprietorDesignation: string;
  phone: string;
  email: string;
  panVatNo: string;
  registrationNo: string;
  employerName: string;
  contractId: string;
  projectName: string;
  estimatedCost: string;
  signatureDataUrl: string | null;
  stampDataUrl: string | null;
}

interface BidFormData {
  quotedBidAmount: string;
  bidValidityDays: string;
  bidSecurityAmount: string;
  bidSecurityValidityDays: string;
  performanceSecurityAmount: string;
}

interface TurnoverData {
  year1: string;
  year2: string;
  year3: string;
  year4: string;
  year5: string;
  year6: string;
  year7: string;
  year8: string;
  year9: string;
  year10: string;
  escalationFactor1: string;
  escalationFactor2: string;
  escalationFactor3: string;
  escalationFactor4: string;
  escalationFactor5: string;
  escalationFactor6: string;
  escalationFactor7: string;
  escalationFactor8: string;
  escalationFactor9: string;
  escalationFactor10: string;
  requiredMinimum: string;
}

interface ExperienceData {
  contractValue: string;
  requiredThreshold: string;
  contractType: "single" | "two";
  annualProductionRate: string;
}

interface FinancialData {
  liquidAssets: string;
  lineOfCredit: string;
  currentCommitments: string;
}

interface BidCapacityData {
  a: string;
  n: string;
  b: string;
  quotedBidPrice: string;
}

interface SecurityData {
  estimate: string;
  bidAmount: string;
  bidSecurityRate: string; // 2.5% or 3%
}

/* ------------------------------------------------------------------ */
/* Constants                                                          */
/* ------------------------------------------------------------------ */

const STORAGE_KEY = "thekka_sathi_data";

const EQ_NOT_REQUIRED_NOTE =
  "Per Rule 31A & Section 11(4) of the Public Procurement Act, 2063 (up to 2nd Amendment 2083) and Public Procurement Rules, 2064 (up to 16th Amendment 2083), for works up to NRs. 20 Million (रु. २ करोडसम्म), NO Evaluation & Qualification (EQ) criteria (Turnover, Bid Capacity, Line of Credit) apply — Single-Envelope / Bidding Forms Only.";

const TIER_LABELS: Record<TenderThreshold, string> = {
  "tier1-up-to-20m":
    "Tier 1: Up to NRs. 20 Million (रु. २ करोडसम्म — Single-Envelope / Bidding Forms Only)",
  "tier2-20m-to-100m":
    "Tier 2: NRs. 20 Million to 100 Million (रु. २ करोडदेखि १० करोडसम्म — Two-Envelope / Bidding Forms + EQ Criteria)",
  "tier3-above-100m":
    "Tier 3: Above NRs. 100 Million (रु. १० करोडभन्दा माथि — Two-Envelope / Bidding Forms + EQ Criteria)",
};

const DEFAULT_CONTRACTOR: ContractorData = {
  firmNameEn: "",
  firmNameNp: "",
  address: "",
  proprietorName: "",
  proprietorDesignation: "",
  phone: "",
  email: "",
  panVatNo: "",
  registrationNo: "",
  employerName: "",
  contractId: "",
  projectName: "",
  estimatedCost: "",
  signatureDataUrl: null,
  stampDataUrl: null,
};

const DEFAULT_TURNOVER: TurnoverData = {
  year1: "",
  year2: "",
  year3: "",
  year4: "",
  year5: "",
  year6: "",
  year7: "",
  year8: "",
  year9: "",
  year10: "",
  escalationFactor1: "1.0",
  escalationFactor2: "1.0",
  escalationFactor3: "1.0",
  escalationFactor4: "1.0",
  escalationFactor5: "1.0",
  escalationFactor6: "1.0",
  escalationFactor7: "1.0",
  escalationFactor8: "1.0",
  escalationFactor9: "1.0",
  escalationFactor10: "1.0",
  requiredMinimum: "",
};

const DEFAULT_EXPERIENCE: ExperienceData = {
  contractValue: "",
  requiredThreshold: "",
  contractType: "single",
  annualProductionRate: "",
};

const DEFAULT_FINANCIAL: FinancialData = {
  liquidAssets: "",
  lineOfCredit: "",
  currentCommitments: "",
};

const DEFAULT_BID_CAPACITY: BidCapacityData = {
  a: "",
  n: "",
  b: "",
  quotedBidPrice: "",
};

const DEFAULT_SECURITY: SecurityData = {
  estimate: "",
  bidAmount: "",
  bidSecurityRate: "2.5",
};

/* ------------------------------------------------------------------ */
/* Helpers                                                            */
/* ------------------------------------------------------------------ */

function formatNepaliNumber(num: string): string {
  if (!num) return "";
  const n = parseFloat(num.replace(/,/g, ""));
  if (isNaN(n)) return num;
  return n.toLocaleString("en-NP");
}

function amountInWords(amount: string): string {
  const n = parseFloat(amount.replace(/,/g, ""));
  if (isNaN(n)) return "रुपैयाँ शून्य";
  const whole = Math.floor(n);
  const paisa = Math.round((n - whole) * 100);
  const nepaliDigits = ["०", "१", "२", "३", "४", "५", "६", "७", "८", "९"];
  const toNepali = (num: number): string =>
    num
      .toString()
      .split("")
      .map((d) => nepaliDigits[parseInt(d)])
      .join("");
  const units = ["", "हजार", "लाख", "करोड"];
  let result = "";
  let remaining = whole;
  let unitIndex = 0;
  while (remaining > 0) {
    if (unitIndex === 0) {
      const group = remaining % 1000;
      if (group > 0) result = toNepali(group) + (units[unitIndex] || "") + (result ? " " : "") + result;
      remaining = Math.floor(remaining / 1000);
    } else if (unitIndex === 1) {
      const group = remaining % 100;
      if (group > 0) result = toNepali(group) + " " + units[unitIndex] + (result ? " " : "") + result;
      remaining = Math.floor(remaining / 100);
    } else {
      const group = remaining % 100;
      if (group > 0) result = toNepali(group) + " " + units[unitIndex] + (result ? " " : "") + result;
      remaining = Math.floor(remaining / 100);
    }
    unitIndex++;
    if (unitIndex > 3) break;
  }
  if (!result) result = "शून्य";
  result += " रुपैयाँ";
  if (paisa > 0) result += " र " + toNepali(paisa) + " पैसा";
  return result;
}

function parseMoney(s: string): number {
  return parseFloat(s.replace(/,/g, "")) || 0;
}

/* ------------------------------------------------------------------ */
/* Canvas Background Remover                                          */
/* ------------------------------------------------------------------ */

function removeWhiteBackground(
  file: File
): Promise<{ dataUrl: string; sizeKB: number }> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => {
      const canvas = document.createElement("canvas");
      const ctx = canvas.getContext("2d");
      if (!ctx) {
        reject(new Error("Canvas context unavailable"));
        return;
      }
      // Scale down large images for performance
      const maxDim = 800;
      let { width, height } = img;
      if (width > maxDim || height > maxDim) {
        const scale = maxDim / Math.max(width, height);
        width = Math.round(width * scale);
        height = Math.round(height * scale);
      }
      canvas.width = width;
      canvas.height = height;
      ctx.drawImage(img, 0, 0, width, height);

      const imageData = ctx.getImageData(0, 0, width, height);
      const data = imageData.data;
      const threshold = 40; // tolerance for near-white

      for (let i = 0; i < data.length; i += 4) {
        const r = data[i];
        const g = data[i + 1];
        const b = data[i + 2];
        // If pixel is near-white, make it transparent
        if (r > 245 - threshold && g > 245 - threshold && b > 245 - threshold) {
          data[i + 3] = 0;
        }
      }

      ctx.putImageData(imageData, 0, 0);
      canvas.toBlob(
        (blob) => {
          if (!blob) {
            reject(new Error("Failed to create blob"));
            return;
          }
          const reader = new FileReader();
          reader.onloadend = () => {
            const dataUrl = reader.result as string;
            const sizeKB = Math.round((blob.size / 1024) * 10) / 10;
            resolve({ dataUrl, sizeKB });
          };
          reader.readAsDataURL(blob);
        },
        "image/png",
        0.92
      );
    };
    img.onerror = () => reject(new Error("Failed to load image"));
    img.src = URL.createObjectURL(file);
  });
}

/* ------------------------------------------------------------------ */
/* ThekkaSathi Component                                              */
/* ------------------------------------------------------------------ */

export default function ThekkaSathi() {
  const [activeTab, setActiveTab] = useState<TabId>("letterhead");
  const [letterheadMode, setLetterheadMode] = useState<LetterheadMode>("letterhead");
  const [printMode, setPrintMode] = useState<PrintMode>("with-sign-stamp");
  const [tenderThreshold, setTenderThreshold] =
    useState<TenderThreshold>("tier1-up-to-20m");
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
  const [bidForm, setBidForm] = useState<BidFormData>({
    quotedBidAmount: "",
    bidValidityDays: "90",
    bidSecurityAmount: "",
    bidSecurityValidityDays: "120",
    performanceSecurityAmount: "",
  });

  const printRef = useRef<HTMLDivElement>(null);

  /* ------------------------------------------------------------------ */
  /* Load / Save to localStorage                                        */
  /* ------------------------------------------------------------------ */

  useEffect(() => {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (raw) {
        const parsed = JSON.parse(raw);
        setContractor((prev) => ({ ...prev, ...parsed.contractor }));
        setTurnover((prev) => ({ ...prev, ...parsed.turnover }));
        setExperience((prev) => ({ ...prev, ...parsed.experience }));
        setFinancial((prev) => ({ ...prev, ...parsed.financial }));
        setBidCapacity((prev) => ({ ...prev, ...parsed.bidCapacity }));
        setSecurity((prev) => ({ ...prev, ...parsed.security }));
        setBidForm((prev) => ({ ...prev, ...parsed.bidForm }));
        setLetterheadMode(parsed.letterheadMode || "letterhead");
        setPrintMode(parsed.printMode || "with-sign-stamp");
        setTenderThreshold(
          parsed.tenderThreshold === "tier2-20m-to-100m" ||
            parsed.tenderThreshold === "above-20m"
            ? "tier2-20m-to-100m"
            : parsed.tenderThreshold === "tier3-above-100m"
              ? "tier3-above-100m"
              : "tier1-up-to-20m"
        );
      }
    } catch {
      // ignore parse errors
    }
  }, []);

  const saveToStorage = useCallback(() => {
    try {
      localStorage.setItem(
        STORAGE_KEY,
        JSON.stringify({
          contractor,
          turnover,
          experience,
          financial,
          bidCapacity,
          security,
          bidForm,
          letterheadMode,
          printMode,
          tenderThreshold,
        })
      );
    } catch {
      // ignore quota errors
    }
  }, [
    contractor,
    turnover,
    experience,
    financial,
    bidCapacity,
    security,
    bidForm,
    letterheadMode,
    printMode,
    tenderThreshold,
  ]);

  /* Auto-save on any change */
  useEffect(() => {
    saveToStorage();
  }, [
    contractor,
    turnover,
    experience,
    financial,
    bidCapacity,
    security,
    bidForm,
    letterheadMode,
    printMode,
    tenderThreshold,
    saveToStorage,
  ]);

  /* ------------------------------------------------------------------ */
  /* Computed values                                                    */
  /* ------------------------------------------------------------------ */

  const estimatedCostNum = parseMoney(contractor.estimatedCost);
  const quotedBidNum = parseMoney(bidForm.quotedBidAmount);

  /* PPA 2063 / PPR 2064 tiers:
     Tier 1 (≤20M): Rule 31A & Sec 11(4) — Single-Envelope, Bidding Forms Only, NO EQ
     Tier 2 (20M–100M): Rule 26(1)(c)(1) — Two-Envelope, Forms + EQ, Specific Exp ≥40%
     Tier 3 (>100M): Rule 26(1)(c)(2) — Two-Envelope, Forms + EQ, Specific Exp ≥60% */
  const isTier1 = tenderThreshold === "tier1-up-to-20m";
  const isTier2 = tenderThreshold === "tier2-20m-to-100m";
  const isTier3 = tenderThreshold === "tier3-above-100m";
  const isAbove20m = isTier2 || isTier3;
  const specificExpPct = isTier3 ? 0.6 : 0.4;
  const specificExpRuleRef = isTier3 ? "Rule 26(1)(c)(2)" : "Rule 26(1)(c)(1)";

  /* 30% Low-Bid Disqualification Guard — Section 25(7b) */
  const belowPct =
    estimatedCostNum > 0 && quotedBidNum > 0
      ? ((estimatedCostNum - quotedBidNum) / estimatedCostNum) * 100
      : 0;
  const isLowBidDisqualified = belowPct > 30;

  /* AACT — Rule 26(1)(b) & 26(2): average of best 3 years out of last 10 years,
     VAT-exclusive amounts adjusted by NRB Price Index escalation factors */
  const turnoverYears: { value: number; factor: number }[] = [
    { value: parseMoney(turnover.year1), factor: parseFloat(turnover.escalationFactor1) || 1 },
    { value: parseMoney(turnover.year2), factor: parseFloat(turnover.escalationFactor2) || 1 },
    { value: parseMoney(turnover.year3), factor: parseFloat(turnover.escalationFactor3) || 1 },
    { value: parseMoney(turnover.year4), factor: parseFloat(turnover.escalationFactor4) || 1 },
    { value: parseMoney(turnover.year5), factor: parseFloat(turnover.escalationFactor5) || 1 },
    { value: parseMoney(turnover.year6), factor: parseFloat(turnover.escalationFactor6) || 1 },
    { value: parseMoney(turnover.year7), factor: parseFloat(turnover.escalationFactor7) || 1 },
    { value: parseMoney(turnover.year8), factor: parseFloat(turnover.escalationFactor8) || 1 },
    { value: parseMoney(turnover.year9), factor: parseFloat(turnover.escalationFactor9) || 1 },
    { value: parseMoney(turnover.year10), factor: parseFloat(turnover.escalationFactor10) || 1 },
  ];
  const escalatedTurnovers = turnoverYears
    .map((y) => y.value * y.factor)
    .filter((v) => v > 0)
    .sort((x, y) => y - x);
  const best3Turnovers = escalatedTurnovers.slice(0, 3);
  const best3Sum = best3Turnovers.reduce((s, v) => s + v, 0);
  const aact = best3Turnovers.length > 0 ? best3Sum / 3 : 0;
  const aactRequired = parseMoney(turnover.requiredMinimum);
  const aactPass = aactRequired > 0 ? aact >= aactRequired : false;

  /* Specific Experience — Rule 26(1)(c)(1)/(2): ≥40% (Tier 2) / ≥60% (Tier 3)
     of Estimated Cost (excl. VAT), with ≥80% annual production rate */
  const expValue = parseMoney(experience.contractValue);
  const expRequired = parseMoney(experience.requiredThreshold);
  const expEffectiveThreshold = expRequired * specificExpPct;
  const annualProductionRate = parseFloat(experience.annualProductionRate) || 0;
  const productionRatePass = annualProductionRate >= 80;
  const expPass =
    expRequired > 0
      ? expValue >= expEffectiveThreshold && productionRatePass
      : false;

  /* Financial Resources / Net Liquid Assets — Rule 26(1)(d):
     Net Liquid Assets = Liquid Assets + Credit Line − Current Commitments
     (excluding advance payments) */
  const liquid = parseMoney(financial.liquidAssets);
  const loc = parseMoney(financial.lineOfCredit);
  const commitments = parseMoney(financial.currentCommitments);
  const financialResources = liquid + loc - commitments;
  const financialPass = financialResources >= 0;

  /* Bid Capacity — Rule 26(1)(d): Bid Capacity = (A × N × 1.5) − B */
  const a = parseMoney(bidCapacity.a);
  const n = parseMoney(bidCapacity.n);
  const b = parseMoney(bidCapacity.b);
  const bidCapacityVal = (a * n * 1.5) - b;
  const bidCapacityPass = quotedBidNum > 0 ? bidCapacityVal >= quotedBidNum : false;

  /* Security */
  const bidSecurityRate = parseFloat(security.bidSecurityRate) || 2.5;
  const bidSecurityCalc = (quotedBidNum * bidSecurityRate) / 100;
  /* Performance Security — Section 13(2)(dha1) & Section 27(4):
     ≤15% below estimate: 0.05 × BidAmount
     >15% below estimate: (0.05 × BidAmount) + 0.50 × ((0.85 × Estimate) − BidAmount) */
  const performanceSecurityCalc =
    estimatedCostNum > 0 && quotedBidNum > 0
      ? belowPct > 15
        ? 0.05 * quotedBidNum + 0.5 * (0.85 * estimatedCostNum - quotedBidNum)
        : 0.05 * quotedBidNum
      : 0;

  /* Bid Security Validity — Section 13(2)(dha): ≥ Bid Validity + 30 days */
  const bidValidityDaysNum = parseInt(bidForm.bidValidityDays, 10) || 0;
  const bidSecurityValidityDaysNum =
    parseInt(bidForm.bidSecurityValidityDays, 10) || 0;
  const minBidSecurityValidity = bidValidityDaysNum + 30;
  const bidSecurityValidityPass =
    bidValidityDaysNum > 0 && bidSecurityValidityDaysNum >= minBidSecurityValidity;

  /* ------------------------------------------------------------------ */
  /* Signature / Stamp handlers                                         */
  /* ------------------------------------------------------------------ */

  const handleSignatureUpload = async (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setUploadingSig(true);
    try {
      const result = await removeWhiteBackground(file);
      setContractor((prev) => ({ ...prev, signatureDataUrl: result.dataUrl }));
      toast.success(`Signature uploaded (${result.sizeKB} KB)`);
    } catch {
      toast.error("Failed to process signature image");
    } finally {
      setUploadingSig(false);
      e.currentTarget.value = "";
    }
  };

  const handleStampUpload = async (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setUploadingStamp(true);
    try {
      const result = await removeWhiteBackground(file);
      setContractor((prev) => ({ ...prev, stampDataUrl: result.dataUrl }));
      toast.success(`Company stamp uploaded (${result.sizeKB} KB)`);
    } catch {
      toast.error("Failed to process stamp image");
    } finally {
      setUploadingStamp(false);
      e.currentTarget.value = "";
    }
  };

  const clearSignature = () => {
    setContractor((prev) => ({ ...prev, signatureDataUrl: null }));
  };

  const clearStamp = () => {
    setContractor((prev) => ({ ...prev, stampDataUrl: null }));
  };

  /* ------------------------------------------------------------------ */
  /* Print                                                              */
  /* ------------------------------------------------------------------ */

  const handlePrint = useCallback(() => {
    setIsPrinting(true);
    // Give React a moment to update, then print
    setTimeout(() => {
      window.print();
      setIsPrinting(false);
    }, 100);
  }, []);

  /* ------------------------------------------------------------------ */
  /* Excel Export with SheetJS (live formulas)                          */
/* ------------------------------------------------------------------ */

  const handleExportExcel = useCallback(() => {
    setIsExporting(true);
    setTimeout(() => {
      try {
        const wb = XLSX.utils.book_new();

        /* Sheet 1: Summary_Check */
        const summaryData = [
          ["ठेक्का साथी (Thekka Sathi) — Summary Check", "", ""],
          ["Firm / Company (EN)", contractor.firmNameEn, ""],
          ["Firm / Company (NP)", contractor.firmNameNp, ""],
          ["Address", contractor.address, ""],
          ["Proprietor / Rep.", contractor.proprietorName, ""],
          ["Designation", contractor.proprietorDesignation, ""],
          ["Phone", contractor.phone, ""],
          ["Email", contractor.email, ""],
          ["PAN / VAT No.", contractor.panVatNo, ""],
          ["Registration No.", contractor.registrationNo, ""],
          ["Employer", contractor.employerName, ""],
          ["Contract ID", contractor.contractId, ""],
          ["Project Name", contractor.projectName, ""],
          ["Estimated Cost (NRs.)", contractor.estimatedCost, ""],
          ["Quoted Bid Amount (NRs.)", bidForm.quotedBidAmount, ""],
          ["Bid Validity (days)", bidForm.bidValidityDays, ""],
          ["Bid Security (NRs.)", bidForm.bidSecurityAmount, ""],
          ["Bid Security Validity (days)", bidForm.bidSecurityValidityDays, ""],
          ["Performance Security (NRs.)", bidForm.performanceSecurityAmount, ""],
          ["", "", ""],
          ["Procurement Tier (PPA 2063 / PPR 2064)", TIER_LABELS[tenderThreshold], ""],
          [
            "Below % vs Estimate (Section 25(7b))",
            belowPct.toFixed(2) + "%",
            isLowBidDisqualified ? "DISQUALIFIED — >30% below estimate" : "",
          ],
          [
            "Bid Security Validity Check (Section 13(2)(dha))",
            `Bid Validity ${bidValidityDaysNum}d → Min Security Validity ${minBidSecurityValidity}d; Actual ${bidSecurityValidityDaysNum}d`,
            bidSecurityValidityPass ? "PASS" : "FAIL",
          ],
          ...(isAbove20m
            ? [
                ["QUALIFICATION RESULTS", "", ""],
                ["AACT — Best 3 of Last 10 Years (Rule 26(1)(b) & 26(2)) (NRs.)", aact.toFixed(2), aactPass ? "PASS" : "FAIL"],
                ["AACT Required (NRs.)", turnover.requiredMinimum, ""],
                ["Experience Value (NRs.)", experience.contractValue, ""],
                [`Experience Required — ${specificExpRuleRef} ≥${specificExpPct * 100}% of Estimate (excl. VAT) (NRs.)`, experience.requiredThreshold, ""],
                ["Experience Effective Threshold (NRs.)", expEffectiveThreshold.toFixed(2), ""],
                ["Annual Production Rate (%)", experience.annualProductionRate, productionRatePass ? "PASS (≥80%)" : "FAIL (<80%)"],
                ["Experience Status", "", expPass ? "PASS" : "FAIL"],
                ["Net Liquid Assets = Liquid + Credit Line − Commitments (Rule 26(1)(d)) (NRs.)", financialResources.toFixed(2), financialPass ? "PASS" : "FAIL"],
                ["Bid Capacity = (A×N×1.5)−B (Rule 26(1)(d)) (NRs.)", bidCapacityVal.toFixed(2), bidCapacityPass ? "PASS" : "FAIL"],
                ["Bid Security Calc (NRs.)", bidSecurityCalc.toFixed(2), ""],
                ["Performance Security Calc — Sec 13(2)(dha1) & 27(4) (NRs.)", performanceSecurityCalc.toFixed(2), ""],
              ]
            : [
                ["Bid Security Calc (NRs.)", bidSecurityCalc.toFixed(2), ""],
                ["Performance Security Calc — Sec 13(2)(dha1) & 27(4) (NRs.)", performanceSecurityCalc.toFixed(2), ""],
                ["PPA/PPR Compliance Note (Rule 31A & Sec 11(4))", EQ_NOT_REQUIRED_NOTE, ""],
              ]),
        ];
        const wsSummary = XLSX.utils.aoa_to_sheet(summaryData);
        XLSX.utils.book_append_sheet(wb, wsSummary, "Summary_Check");

        /* Sheet 2: Qualification_Formulas (live Excel formulas) — Tier 2 & 3 only.
           Uses SheetJS live-formula cells { t: 'n', f: '...' } so Excel recalculates. */
        if (isAbove20m) {
          const num = (v: string) => parseMoney(v) || 0;
          const wsFormulas = XLSX.utils.aoa_to_sheet([
            ["Qualification Criterion (PPA 2063 / PPR 2064)", "Input / Value", "Result (live formula)", "Threshold", "Status"],
            ["AACT — Best 3 of Last 10 Years, NRB-escalated (Rule 26(1)(b) & 26(2))", "", "", "", ""],
            ["  Year 1 Turnover × Escalation", num(turnover.year1) * (parseFloat(turnover.escalationFactor1) || 1), "", "", ""],
            ["  Year 2 Turnover × Escalation", num(turnover.year2) * (parseFloat(turnover.escalationFactor2) || 1), "", "", ""],
            ["  Year 3 Turnover × Escalation", num(turnover.year3) * (parseFloat(turnover.escalationFactor3) || 1), "", "", ""],
            ["  Year 4 Turnover × Escalation", num(turnover.year4) * (parseFloat(turnover.escalationFactor4) || 1), "", "", ""],
            ["  Year 5 Turnover × Escalation", num(turnover.year5) * (parseFloat(turnover.escalationFactor5) || 1), "", "", ""],
            ["  Year 6 Turnover × Escalation", num(turnover.year6) * (parseFloat(turnover.escalationFactor6) || 1), "", "", ""],
            ["  Year 7 Turnover × Escalation", num(turnover.year7) * (parseFloat(turnover.escalationFactor7) || 1), "", "", ""],
            ["  Year 8 Turnover × Escalation", num(turnover.year8) * (parseFloat(turnover.escalationFactor8) || 1), "", "", ""],
            ["  Year 9 Turnover × Escalation", num(turnover.year9) * (parseFloat(turnover.escalationFactor9) || 1), "", "", ""],
            ["  Year 10 Turnover × Escalation", num(turnover.year10) * (parseFloat(turnover.escalationFactor10) || 1), "", "", ""],
            ["  AACT = (LARGE(B3:B12,1)+LARGE(B3:B12,2)+LARGE(B3:B12,3))/3", "", { t: "n", f: "(LARGE(B3:B12,1)+LARGE(B3:B12,2)+LARGE(B3:B12,3))/3" }, num(turnover.requiredMinimum), '=IF(C13>=D13,"PASS","FAIL")'],
            ["Specific Experience — ≥" + specificExpPct * 100 + "% of Estimate excl. VAT, ≥80% production (" + specificExpRuleRef + ")", "", "", "", ""],
            ["  Similar Contract Value (NRs.)", num(experience.contractValue), "", "", ""],
            ["  Estimated Cost excl. VAT (NRs.)", num(experience.requiredThreshold), "", "", ""],
            ["  Required % (" + (specificExpPct * 100) + "%)", specificExpPct, "", "", ""],
            ["  Annual Production Rate (%)", num(experience.annualProductionRate), "", "", ""],
            ["  Effective Threshold = Estimate × " + specificExpPct, "", { t: "n", f: "B16*B17" }, "", ""],
            ["  Experience Status (value ≥ threshold AND production ≥80%)", "", "", "", '=IF(AND(B15>=C19,B18>=80),"PASS","FAIL")'],
            ["Net Liquid Assets (Rule 26(1)(d)) = Liquid + Credit Line − Commitments (excl. advance)", "", "", "", ""],
            ["  Liquid Assets (NRs.)", num(financial.liquidAssets), "", "", ""],
            ["  Line of Credit (NRs.)", num(financial.lineOfCredit), "", "", ""],
            ["  Current Commitments (NRs.)", num(financial.currentCommitments), "", "", ""],
            ["  Net Liquid Assets", "", { t: "n", f: "B22+B23-B24" }, 0, '=IF(C25>=D25,"PASS","FAIL")'],
            ["Bid Capacity (Rule 26(1)(d)) = (A × N × 1.5) − B", "", "", "", ""],
            ["  A: Max Annual Turnover (NRs.)", num(bidCapacity.a), "", "", ""],
            ["  N: Completion Period (years)", num(bidCapacity.n), "", "", ""],
            ["  B: Current Commitments (NRs.)", num(bidCapacity.b), "", "", ""],
            ["  Quoted Bid Price (NRs.)", num(bidForm.quotedBidAmount), "", "", ""],
            ["  Bid Capacity", "", { t: "n", f: "(B27*B28*1.5)-B29" }, { t: "n", f: "B30" }, '=IF(C31>=D31,"PASS","FAIL")'],
            ["Bid Security (Section 13(2)(dha))", "", "", "", ""],
            ["  Bid Amount (NRs.)", num(bidForm.quotedBidAmount), "", "", ""],
            ["  Bid Security Rate (%)", num(security.bidSecurityRate) || 2.5, "", "", ""],
            ["  Bid Security = Bid × Rate%", "", { t: "n", f: "B33*B34/100" }, "", ""],
            ["  Bid Validity (days)", bidValidityDaysNum, "", "", ""],
            ["  Bid Security Validity (days)", bidSecurityValidityDaysNum, "", "", ""],
            ["  Min Required Security Validity = Bid Validity + 30", "", { t: "n", f: "B36+30" }, "", ""],
            ["  Validity Status (≥ Bid Validity + 30 days)", "", "", "", '=IF(B37>=C38,"PASS","FAIL")'],
            ["Performance Security (Section 13(2)(dha1) & 27(4))", "", "", "", ""],
            ["  Approved Estimated Cost (NRs.)", num(contractor.estimatedCost), "", "", ""],
            ["  Quoted Bid Amount (NRs.)", num(bidForm.quotedBidAmount), "", "", ""],
            ["  Below % = (Estimate − Bid) / Estimate × 100", "", { t: "n", f: "(B41-B42)/B41*100" }, 30, '=IF(C43>30,"DISQUALIFIED — Sec 25(7b)","OK")'],
            ["  Performance Security = IF(Below%≤15, 0.05×Bid, 0.05×Bid + 0.50×((0.85×Estimate)−Bid))", "", { t: "n", f: "IF(C43<=15,0.05*B42,0.05*B42+0.5*((0.85*B41)-B42))" }, "", ""],
          ]);
          XLSX.utils.book_append_sheet(wb, wsFormulas, "Qualification_Formulas");
        }

        /* Sheet 3: Quoted_BoQ */
        const boqData = [
          ["Item No.", "Description", "Unit", "Quantity", "Rate (NRs.)", "Amount (NRs.)"],
          ["1", "Earthwork excavation", "cum", "", "", "=D2*E2"],
          ["2", "RCC work (M20)", "cum", "", "", "=D3*E3"],
          ["3", "Stone masonry", "cum", "", "", "=D4*E4"],
          ["4", "Formwork", "sqm", "", "", "=D5*E5"],
          ["5", "Reinforcement", "kg", "", "", "=D6*E6"],
          ["", "Total BoQ Amount", "", "", "", "=SUM(F2:F6)"],
          ["", "Below/Above % adjustment", "", "", "", ""],
          ["", "Adjusted Total", "", "", "", "=F7*(1+G8/100)"],
        ];
        const wsBoq = XLSX.utils.aoa_to_sheet(boqData);
        XLSX.utils.book_append_sheet(wb, wsBoq, "Quoted_BoQ");

        /* Force full calc on load so formulas evaluate when opened */
        wb.Workbook = wb.Workbook || {};
        wb.Workbook.FullCalcOnLoad = true;

        XLSX.writeFile(
          wb,
          isTier1
            ? "Thekka_Sathi_Tier1_UpTo_20M_Bidding_Forms.xlsx"
            : isTier2
              ? "Thekka_Sathi_Tier2_20M_to_100M_Bid_Formulas.xlsx"
              : "Thekka_Sathi_Tier3_Above_100M_Bid_Formulas.xlsx"
        );
        toast.success(
          isTier1
            ? "Excel workbook exported — Tier 1 Bidding Forms only (EQ excluded per Rule 31A & Sec 11(4))"
            : `Excel workbook exported with live formulas — ${TIER_LABELS[tenderThreshold]}`
        );
      } catch {
        toast.error("Failed to export Excel workbook");
      } finally {
        setIsExporting(false);
      }
    }, 100);
  }, [
    contractor,
    bidForm,
    turnover,
    experience,
    financial,
    bidCapacity,
    security,
    aact,
    aactPass,
    expPass,
    expEffectiveThreshold,
    productionRatePass,
    specificExpPct,
    specificExpRuleRef,
    financialResources,
    financialPass,
    bidCapacityVal,
    bidCapacityPass,
    bidSecurityCalc,
    performanceSecurityCalc,
    belowPct,
    isLowBidDisqualified,
    bidValidityDaysNum,
    bidSecurityValidityDaysNum,
    minBidSecurityValidity,
    bidSecurityValidityPass,
    isTier1,
    isTier2,
    isAbove20m,
    tenderThreshold,
  ]);

  /* ------------------------------------------------------------------ */
  /* Back to website                                                    */
/* ------------------------------------------------------------------ */

  const handleBack = () => {
    window.location.href = "/";
  };

  /* ------------------------------------------------------------------ */
  /* Render helpers                                                     */
/* ------------------------------------------------------------------ */

  const statusBadge = (pass: boolean | null) => {
    if (pass === null) return <Badge variant="secondary">—</Badge>;
    return pass ? (
      <Badge variant="success">PASS</Badge>
    ) : (
      <Badge variant="destructive">FAIL</Badge>
    );
  };

  const moneyInput = (
    value: string,
    onChange: (v: string) => void,
    label?: string
  ) => (
    <div className="space-y-1">
      {label && <Label className="text-xs font-medium text-muted-foreground">{label}</Label>}
      <Input
        type="text"
        value={value}
        onChange={(e) => onChange(e.target.value.replace(/[^0-9.]/g, ""))}
        className="text-right"
        placeholder="0.00"
      />
    </div>
  );

  /* ------------------------------------------------------------------ */
  /* Tab 1: Contractor Letterhead                                       */
/* ------------------------------------------------------------------ */

  const renderTabLetterhead = () => (
    <div className="space-y-6">
      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <Building className="w-5 h-5" /> ठेकेदारको लेटरहेड विवरण
          </CardTitle>
          <CardDescription>
            Firm/company details that will appear on all bidding forms.
            Fill in both English and Nepali where applicable.
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4">
            <div className="space-y-1">
              <Label>Firm / Company Name (English)</Label>
              <Input
                value={contractor.firmNameEn}
                onChange={(e) =>
                  setContractor((prev) => ({ ...prev, firmNameEn: e.target.value }))
                }
                placeholder="e.g. Himalayan Construction Pvt. Ltd."
              />
            </div>
            <div className="space-y-1">
              <Label>फर्म / कम्पनीको नाम (नेपाली)</Label>
              <Input
                value={contractor.firmNameNp}
                onChange={(e) =>
                  setContractor((prev) => ({ ...prev, firmNameNp: e.target.value }))
                }
                placeholder="e.g. हिमालयन निर्माण प्रा.लि."
              />
            </div>
            <div className="space-y-1">
              <Label>Address / ठेगाना</Label>
              <Input
                value={contractor.address}
                onChange={(e) =>
                  setContractor((prev) => ({ ...prev, address: e.target.value }))
                }
                placeholder="Ward No., Municipality, District"
              />
            </div>
            <div className="space-y-1">
              <Label>Proprietor / Authorized Rep. Name</Label>
              <Input
                value={contractor.proprietorName}
                onChange={(e) =>
                  setContractor((prev) => ({
                    ...prev,
                    proprietorName: e.target.value,
                  }))
                }
                placeholder="Full name"
              />
            </div>
            <div className="space-y-1">
              <Label>Designation / पद</Label>
              <Input
                value={contractor.proprietorDesignation}
                onChange={(e) =>
                  setContractor((prev) => ({
                    ...prev,
                    proprietorDesignation: e.target.value,
                  }))
                }
                placeholder="e.g. Proprietor / Authorized Representative"
              />
            </div>
            <div className="space-y-1">
              <Label>Phone / फोन</Label>
              <Input
                type="tel"
                value={contractor.phone}
                onChange={(e) =>
                  setContractor((prev) => ({ ...prev, phone: e.target.value }))
                }
                placeholder="98xxxxxxxx"
              />
            </div>
            <div className="space-y-1">
              <Label>Email / इमेल</Label>
              <Input
                type="email"
                value={contractor.email}
                onChange={(e) =>
                  setContractor((prev) => ({ ...prev, email: e.target.value }))
                }
                placeholder="info@example.com"
              />
            </div>
            <div className="space-y-1">
              <Label>PAN / VAT No.</Label>
              <Input
                value={contractor.panVatNo}
                onChange={(e) =>
                  setContractor((prev) => ({ ...prev, panVatNo: e.target.value }))
                }
                placeholder="e.g. 609xxxxxx"
              />
            </div>
            <div className="space-y-1">
              <Label>Registration No. / दर्ता नम्बर</Label>
              <Input
                value={contractor.registrationNo}
                onChange={(e) =>
                  setContractor((prev) => ({
                    ...prev,
                    registrationNo: e.target.value,
                  }))
                }
                placeholder="e.g. 123456/078/79"
              />
            </div>
          </div>

          <Separator orientation="horizontal" className="my-4" />

          <div className="space-y-1">
            <Label className="font-medium">Tender / Employer Details</Label>
            <p className="text-xs text-muted-foreground">
              Employer, Contract ID, Project Name, and Estimated Cost
            </p>
          </div>

          <div className="rounded-xl border border-slate-200 bg-slate-50 p-4 space-y-3">
            <div>
              <Label className="font-semibold text-slate-900">
                Procurement Tier &amp; Envelope Rule Selector / खरिद तह र खाम नियम
              </Label>
              <p className="text-xs text-slate-500 mt-1">
                Public Procurement Act, 2063 (up to 2nd Amendment 2083) &amp;
                Public Procurement Rules, 2064 (up to 16th Amendment 2083) —
                select the tier matching your tender&apos;s estimated cost.
                This controls which forms appear in the UI, A4 Print and
                Excel export.
              </p>
            </div>
            <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
              <button
                type="button"
                onClick={() => setTenderThreshold("tier1-up-to-20m")}
                aria-pressed={isTier1}
                className={cn(
                  "text-left rounded-xl border-2 p-4 transition bg-white",
                  isTier1
                    ? "border-emerald-600 ring-2 ring-emerald-100"
                    : "border-slate-200 hover:border-slate-300"
                )}
              >
                <span className="flex items-center justify-between gap-2">
                  <span className="font-semibold text-sm text-slate-900">
                    Tier 1: Up to NRs. 20 Million
                  </span>
                  {isTier1 && (
                    <Badge className="bg-emerald-600 text-white">Selected</Badge>
                  )}
                </span>
                <span className="block text-xs text-slate-600 mt-1">
                  रु. २ करोडसम्म — Single-Envelope / Bidding Forms Only
                </span>
                <span className="block text-xs text-slate-500 mt-2 leading-relaxed">
                  Per Rule 31A &amp; Section 11(4), NO EQ criteria (Turnover,
                  Bid Capacity, Line of Credit) apply. Show and print ONLY
                  the required Bidding Forms.
                </span>
              </button>
              <button
                type="button"
                onClick={() => setTenderThreshold("tier2-20m-to-100m")}
                aria-pressed={isTier2}
                className={cn(
                  "text-left rounded-xl border-2 p-4 transition bg-white",
                  isTier2
                    ? "border-indigo-600 ring-2 ring-indigo-100"
                    : "border-slate-200 hover:border-slate-300"
                )}
              >
                <span className="flex items-center justify-between gap-2">
                  <span className="font-semibold text-sm text-slate-900">
                    Tier 2: NRs. 20M – 100M
                  </span>
                  {isTier2 && (
                    <Badge className="bg-indigo-600 text-white">Selected</Badge>
                  )}
                </span>
                <span className="block text-xs text-slate-600 mt-1">
                  रु. २ करोडदेखि १० करोडसम्म — Two-Envelope / Bidding Forms + EQ Criteria
                </span>
                <span className="block text-xs text-slate-500 mt-2 leading-relaxed">
                  Per Rule 26(1)(c)(1), Specific Experience requires at least
                  1 similar contract ≥ 40% of Estimated Cost (excluding VAT)
                  with ≥ 80% annual production rate.
                </span>
              </button>
              <button
                type="button"
                onClick={() => setTenderThreshold("tier3-above-100m")}
                aria-pressed={isTier3}
                className={cn(
                  "text-left rounded-xl border-2 p-4 transition bg-white",
                  isTier3
                    ? "border-violet-600 ring-2 ring-violet-100"
                    : "border-slate-200 hover:border-slate-300"
                )}
              >
                <span className="flex items-center justify-between gap-2">
                  <span className="font-semibold text-sm text-slate-900">
                    Tier 3: Above NRs. 100 Million
                  </span>
                  {isTier3 && (
                    <Badge className="bg-violet-600 text-white">Selected</Badge>
                  )}
                </span>
                <span className="block text-xs text-slate-600 mt-1">
                  रु. १० करोडभन्दा माथि — Two-Envelope / Bidding Forms + EQ Criteria
                </span>
                <span className="block text-xs text-slate-500 mt-2 leading-relaxed">
                  Per Rule 26(1)(c)(2), Specific Experience requires at least
                  1 similar contract ≥ 60% of Estimated Cost (excluding VAT)
                  with ≥ 80% annual production rate.
                </span>
              </button>
            </div>
            {isTier1 && (
              <p className="text-xs leading-relaxed text-emerald-900 bg-emerald-50 border border-emerald-200 rounded-lg px-3 py-2">
                {EQ_NOT_REQUIRED_NOTE}
              </p>
            )}
            {isTier2 && (
              <p className="text-xs leading-relaxed text-indigo-900 bg-indigo-50 border border-indigo-200 rounded-lg px-3 py-2">
                Tier 2 — Rule 26(1)(c)(1): Specific Experience ≥ 40% of
                Estimated Cost (excluding VAT) with ≥ 80% annual production
                rate. Two-Envelope: Bidding Forms + EQ Criteria.
              </p>
            )}
            {isTier3 && (
              <p className="text-xs leading-relaxed text-violet-900 bg-violet-50 border border-violet-200 rounded-lg px-3 py-2">
                Tier 3 — Rule 26(1)(c)(2): Specific Experience ≥ 60% of
                Estimated Cost (excluding VAT) with ≥ 80% annual production
                rate. Two-Envelope: Bidding Forms + EQ Criteria.
              </p>
            )}
          </div>
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4">
            <div className="space-y-1">
              <Label>Employer Name / कार्यालयको नाम</Label>
              <Input
                value={contractor.employerName}
                onChange={(e) =>
                  setContractor((prev) => ({ ...prev, employerName: e.target.value }))
                }
                placeholder="e.g. Rural Municipality"
              />
            </div>
            <div className="space-y-1">
              <Label>Contract ID / सम्झौता नम्बर</Label>
              <Input
                value={contractor.contractId}
                onChange={(e) =>
                  setContractor((prev) => ({ ...prev, contractId: e.target.value }))
                }
                placeholder="e.g. NCB/Works/084/01"
              />
            </div>
            <div className="space-y-1">
              <Label>Project Name / योजनाको नाम</Label>
              <Input
                value={contractor.projectName}
                onChange={(e) =>
                  setContractor((prev) => ({ ...prev, projectName: e.target.value }))
                }
                placeholder="e.g. Road Gravelling Work"
              />
            </div>
            <div className="space-y-1">
              <Label>Estimated Cost (NRs.) / अनुमानित लागत</Label>
              <Input
                type="text"
                value={contractor.estimatedCost}
                onChange={(e) =>
                  setContractor((prev) => ({
                    ...prev,
                    estimatedCost: e.target.value.replace(/[^0-9.]/g, ""),
                  }))
                }
                placeholder="e.g. 1,50,00,000"
                className="text-right"
              />
            </div>
          </div>
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <Signature className="w-5 h-5" /> हस्ताक्षर र छाप — Signature & Stamp
          </CardTitle>
          <CardDescription>
            Upload transparent PNG signature and company stamp. White paper
            background is auto-removed. Stored in browser memory only.
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-6">
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            <div className="space-y-4">
              <div className="flex items-center justify-between">
                <Label>Authorized Signature / अधिकृत हस्ताक्षर</Label>
                {contractor.signatureDataUrl && (
                  <Button
                    variant="outline"
                    size="sm"
                    onClick={clearSignature}
                    className="text-xs"
                  >
                    <Trash2 className="w-3 h-3 mr-1" /> Clear
                  </Button>
                )}
              </div>
              <div className="border border-border rounded-lg p-4 relative group">
                {contractor.signatureDataUrl ? (
                  <div className="relative">
                    <img
                      src={contractor.signatureDataUrl}
                      alt="Signature"
                      className="max-w-full max-h-32 object-contain rounded border border-border/50"
                    />
                    <button
                      type="button"
                      onClick={clearSignature}
                      className="absolute top-1 right-1 bg-red-500/90 text-white rounded-full p-1 hover:bg-red-600 transition"
                      aria-label="Remove signature"
                    >
                      <XCircle className="w-3 h-3" />
                    </button>
                  </div>
                ) : (
                  <div className="flex flex-col items-center justify-center h-32 bg-muted/50 rounded border border-dashed border-muted">
                    <ImageIcon className="w-8 h-8 text-muted-foreground mb-2" />
                    <p className="text-xs text-muted-foreground">No signature uploaded</p>
                    <label className="cursor-pointer flex items-center gap-2 px-4 py-2 bg-primary text-primary-foreground rounded hover:bg-primary/90 transition text-sm font-medium">
                      <ImageIcon className="w-3 h-3" /> Choose Image
                      <input
                        type="file"
                        accept="image/*"
                        hidden
                        onChange={handleSignatureUpload}
                        disabled={uploadingSig}
                      />
                    </label>
                    {uploadingSig && (
                      <p className="text-xs text-primary mt-2">Processing…</p>
                    )}
                  </div>
                )}
              </div>
            </div>

            <div className="space-y-4">
              <div className="flex items-center justify-between">
                <Label>Company Stamp / कम्पनीको छाप</Label>
                {contractor.stampDataUrl && (
                  <Button
                    variant="outline"
                    size="sm"
                    onClick={clearStamp}
                    className="text-xs"
                  >
                    <Trash2 className="w-3 h-3 mr-1" /> Clear
                  </Button>
                )}
              </div>
              <div className="border border-border rounded-lg p-4 relative group">
                {contractor.stampDataUrl ? (
                  <div className="relative">
                    <img
                      src={contractor.stampDataUrl}
                      alt="Stamp"
                      className="max-w-full max-h-32 object-contain rounded border border-border/50"
                    />
                    <button
                      type="button"
                      onClick={clearStamp}
                      className="absolute top-1 right-1 bg-red-500/90 text-white rounded-full p-1 hover:bg-red-600 transition"
                      aria-label="Remove stamp"
                    >
                      <XCircle className="w-3 h-3" />
                    </button>
                  </div>
                ) : (
                  <div className="flex flex-col items-center justify-center h-32 bg-muted/50 rounded border border-dashed border-muted">
                    <Stamp className="w-8 h-8 text-muted-foreground mb-2" />
                    <p className="text-xs text-muted-foreground">No stamp uploaded</p>
                    <label className="cursor-pointer flex items-center gap-2 px-4 py-2 bg-primary text-primary-foreground rounded hover:bg-primary/90 transition text-sm font-medium">
                      <ImageIcon className="w-3 h-3" /> Choose Image
                      <input
                        type="file"
                        accept="image/*"
                        hidden
                        onChange={handleStampUpload}
                        disabled={uploadingStamp}
                      />
                    </label>
                    {uploadingStamp && (
                      <p className="text-xs text-primary mt-2">Processing…</p>
                    )}
                  </div>
                )}
              </div>
            </div>
          </div>
        </CardContent>
      </Card>
    </div>
  );

  /* ------------------------------------------------------------------ */
  /* Tab 2: Bidding Forms                                               */
/* ------------------------------------------------------------------ */

  const renderTabForms = () => (
    <div className="space-y-6">
      <div
        className={cn(
          "rounded-xl border px-4 py-3 text-sm leading-relaxed",
          isTier1
            ? "border-emerald-200 bg-emerald-50 text-emerald-950"
            : isTier2
              ? "border-indigo-200 bg-indigo-50 text-indigo-950"
              : "border-violet-200 bg-violet-50 text-violet-950"
        )}
      >
        <span className="font-semibold">{TIER_LABELS[tenderThreshold]}: </span>
        {isTier1
          ? "Per Rule 31A & Section 11(4), only the required Bidding Forms below apply — Letter of Bid, Bidder Information Form, Self-Declaration Letter, Bid Security details and Quoted BoQ. NO EQ criteria (Turnover, Bid Capacity, Line of Credit) apply; EQ sheets are excluded from A4 Print and Excel export."
          : isTier2
            ? "Per Rule 26(1)(c)(1), Specific Experience requires ≥ 40% of Estimated Cost (excluding VAT) with ≥ 80% annual production rate. Bidding Forms below are included together with the complete Evaluation & Qualification (EQ) criteria tab, A4 Print and Formula-Linked Excel export."
            : "Per Rule 26(1)(c)(2), Specific Experience requires ≥ 60% of Estimated Cost (excluding VAT) with ≥ 80% annual production rate. Bidding Forms below are included together with the complete Evaluation & Qualification (EQ) criteria tab, A4 Print and Formula-Linked Excel export."}
      </div>

      {isLowBidDisqualified && (
        <div className="rounded-xl border-2 border-red-600 bg-red-50 px-4 py-3 text-sm leading-relaxed text-red-950">
          <span className="flex items-center gap-2 font-bold text-red-700">
            <AlertTriangle className="w-5 h-5 shrink-0" />
            LEGAL WARNING — Section 25(7b): Bid Disqualified from Evaluation
          </span>
          <p className="mt-1 font-semibold">
            Your quoted bid is {belowPct.toFixed(2)}% below the Approved
            Estimated Cost — more than 30% below estimate. Per Section 25(7b)
            of the Public Procurement Act, 2063, bids more than 30% below the
            estimate are legally disqualified from evaluation.
          </p>
        </div>
      )}
      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <FileText className="w-5 h-5" /> १. बोलपत्र फाराम — Letter of Bid
          </CardTitle>
          <CardDescription>
            Official PPMO Letter of Bid with auto-calculated quoted amount
            in figures and words, 90-day validity.
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div className="space-y-1">
              <Label>Quoted Bid Amount (NRs.)</Label>
              <Input
                type="text"
                value={bidForm.quotedBidAmount}
                onChange={(e) =>
                  setBidForm((prev) => ({
                    ...prev,
                    quotedBidAmount: e.target.value.replace(/[^0-9.]/g, ""),
                  }))
                }
                className="text-right font-mono"
                placeholder="e.g. 1,50,00,000"
              />
            </div>
            <div className="space-y-1">
              <Label>Bid Validity (days)</Label>
              <Input
                type="number"
                value={bidForm.bidValidityDays}
                onChange={(e) =>
                  setBidForm((prev) => ({ ...prev, bidValidityDays: e.target.value }))
                }
                placeholder="90"
              />
            </div>
          </div>

          <div className="bg-muted rounded-lg p-4 border border-border/50">
            <div className="flex justify-between text-sm mb-1">
              <span className="text-muted-foreground">Quoted Amount (Figures):</span>
              <span className="font-mono font-medium">
                NRs. {formatNepaliNumber(bidForm.quotedBidAmount)}
              </span>
            </div>
            <div className="flex justify-between text-sm">
              <span className="text-muted-foreground">Quoted Amount (Words):</span>
              <span className="font-mono font-medium text-primary">
                {amountInWords(bidForm.quotedBidAmount)}
              </span>
            </div>
            <div className="flex justify-between text-sm mt-2 border-t border-border/50 pt-2">
              <span className="text-muted-foreground">
                Below % vs Approved Estimate (Section 25(7b)):
              </span>
              <span
                className={cn(
                  "font-mono font-bold",
                  isLowBidDisqualified ? "text-red-700" : "text-slate-900"
                )}
              >
                {belowPct.toFixed(2)}% below
              </span>
            </div>
            {isLowBidDisqualified && (
              <p className="mt-2 text-sm font-bold text-red-700 bg-red-50 border border-red-300 rounded-lg px-3 py-2">
                ⚠ LEGAL WARNING (Section 25(7b)): This bid is more than 30%
                below the Approved Estimated Cost and is legally disqualified
                from evaluation.
              </p>
            )}
          </div>

          <div className="bg-primary/5 border border-primary/10 rounded-lg p-4">
            <h4 className="text-sm font-semibold text-primary mb-2">Letter of Bid (Preview)</h4>
            <div className="text-sm text-muted-foreground space-y-2">
              <p>
                To: <strong>{contractor.employerName}</strong><br />
                Contract ID: <strong>{contractor.contractId}</strong><br />
                Project: <strong>{contractor.projectName}</strong>
              </p>
              <p>
                I / We, <strong>{contractor.firmNameEn}</strong> ({contractor.firmNameNp}),
                hereby submit our bid for the above-mentioned works with an estimated
                cost of NRs. {formatNepaliNumber(contractor.estimatedCost)}.
              </p>
              <p>
                Our quoted bid amount is <strong>NRs. {formatNepaliNumber(
                  bidForm.quotedBidAmount
                )}</strong> ({amountInWords(bidForm.quotedBidAmount)}).
              </p>
              <p>
                This bid shall remain valid for <strong>{bidForm.bidValidityDays} days</strong>
                from the date of bid submission.
              </p>
              <p>
                Firm: {contractor.firmNameEn} &nbsp;|&nbsp; Proprietor:
                {contractor.proprietorName} &nbsp;|&nbsp; PAN/VAT:
                {contractor.panVatNo}
              </p>
            </div>
          </div>
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <User className="w-5 h-5" /> २. बिडर इनफर्मेशन एण्ड जेवी विवरण
          </CardTitle>
          <CardDescription>
            Bidder Information &amp; Joint Venture Details Form.
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div className="space-y-1">
              <Label>Bidder Name</Label>
              <Input
                value={contractor.firmNameEn}
                onChange={(e) =>
                  setContractor((prev) => ({ ...prev, firmNameEn: e.target.value }))
                }
              />
            </div>
            <div className="space-y-1">
              <Label>Address</Label>
              <Input
                value={contractor.address}
                onChange={(e) =>
                  setContractor((prev) => ({ ...prev, address: e.target.value }))
                }
              />
            </div>
            <div className="space-y-1">
              <Label>PAN / VAT No.</Label>
              <Input
                value={contractor.panVatNo}
                onChange={(e) =>
                  setContractor((prev) => ({ ...prev, panVatNo: e.target.value }))
                }
              />
            </div>
            <div className="space-y-1">
              <Label>Registration No.</Label>
              <Input
                value={contractor.registrationNo}
                onChange={(e) =>
                  setContractor((prev) => ({
                    ...prev,
                    registrationNo: e.target.value,
                  }))
                }
              />
            </div>
            <div className="space-y-1">
              <Label>JV Partner (if any)</Label>
              <Input
                placeholder="Not applicable"
                readOnly
                className="bg-muted/50"
              />
            </div>
            <div className="space-y-1">
              <Label>JV Share %</Label>
              <Input type="number" placeholder="100" readOnly className="bg-muted/50" />
            </div>
          </div>
          <p className="text-xs text-muted-foreground">
            If bidding as a Joint Venture, attach the JV agreement. For single
            entity bids, the above firm details apply.
          </p>
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <ClipboardCheck className="w-5 h-5" /> ३. स्व-घोषणा पत्र — Self-Declaration
          </CardTitle>
          <CardDescription>
            Self-declaration that the bidder is not blacklisted and has no
            conflict of interest.
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="bg-muted/50 rounded-lg p-4 border border-border/50">
            <p className="text-sm text-muted-foreground italic">
              "म, {contractor.proprietorName}, {contractor.firmNameEn} को
              प्रतिनिधि, यो घोषणा गर्दछु कि मेरो फर्म कालोसूचीमा परेको छैन र
              यो बोलपत्रमा कुनै स्वार्थ टकराव छैन।"
            </p>
            <p className="text-sm text-muted-foreground mt-2">
              "I, {contractor.proprietorName}, representing {contractor.firmNameEn},
              hereby declare that my firm is not blacklisted and there is no
              conflict of interest in this bid."
            </p>
          </div>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div className="space-y-1">
              <Label>Declared By (Name)</Label>
              <Input
                value={contractor.proprietorName}
                onChange={(e) =>
                  setContractor((prev) => ({
                    ...prev,
                    proprietorName: e.target.value,
                  }))
                }
              />
            </div>
            <div className="space-y-1">
              <Label>Designation</Label>
              <Input
                value={contractor.proprietorDesignation}
                onChange={(e) =>
                  setContractor((prev) => ({
                    ...prev,
                    proprietorDesignation: e.target.value,
                  }))
                }
              />
            </div>
            <div className="space-y-1">
              <Label>Date</Label>
              <Input type="date" />
            </div>
            <div className="space-y-1">
              <Label>Place</Label>
              <Input value={contractor.address} />
            </div>
          </div>
          <p className="text-xs text-muted-foreground">
            This declaration must be signed and stamped when
            "Print With Sign & Stamp" is enabled.
          </p>
        </CardContent>
      </Card>

      {isAbove20m && (
      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <Hash className="w-5 h-5" /> ४. की पर्सनल र उपकरण घोषणा फाराम
          </CardTitle>
          <CardDescription>
            Key Personnel &amp; Equipment Declaration Form (EQ Criteria — Tier 2 &amp; Tier 3 Two-Envelope only).
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="space-y-3">
            <p className="text-xs text-muted-foreground">
              For Tier 2 (NRs. 20M–100M) and Tier 3 (above NRs. 100M), declare
              key personnel and equipment as per the EQ criteria in the
              tender document.
            </p>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-sm border-collapse">
              <thead>
                <tr className="text-left text-muted-foreground border-b border-border">
                  <th className="pb-2">#</th>
                  <th className="pb-2">Personnel / Equipment</th>
                  <th className="pb-2">Name / Description</th>
                  <th className="pb-2">Qualification / Capacity</th>
                  <th className="pb-2">Experience (Years)</th>
                </tr>
              </thead>
              <tbody>
                {[1, 2, 3, 4, 5].map((i) => (
                  <tr key={i} className="border-b border-border/50">
                    <td className="py-2 text-muted-foreground">{i}</td>
                    <td className="py-2">
                      {i === 1 ? "Site Supervisor" : i === 2 ? "Foreman" : i === 3 ? "Excavator" : i === 4 ? "Roller" : "Concrete Mixer"}
                    </td>
                    <td className="py-2">
                      <Input
                        className="h-8 text-sm bg-transparent border-none focus:ring-0"
                        placeholder="Enter name / model"
                      />
                    </td>
                    <td className="py-2">
                      <Input
                        className="h-8 text-sm bg-transparent border-none focus:ring-0"
                        placeholder="e.g. Diploma Civil / 10 cum"
                      />
                    </td>
                    <td className="py-2">
                      <Input
                        className="h-8 text-sm bg-transparent border-none focus:ring-0 text-right"
                        type="number"
                        placeholder="0"
                      />
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </CardContent>
      </Card>
      )}

      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <Shield className="w-5 h-5" /> {isAbove20m ? "५" : "४"}. बिड सिक्योरिटी विवरण — Bid Security Details
          </CardTitle>
          <CardDescription>
            Bid Security and Performance Security details for this bid.
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            <div className="space-y-1">
              <Label>Bid Security Amount (NRs.)</Label>
              <Input
                type="text"
                value={bidForm.bidSecurityAmount}
                onChange={(e) =>
                  setBidForm((prev) => ({
                    ...prev,
                    bidSecurityAmount: e.target.value.replace(/[^0-9.]/g, ""),
                  }))
                }
                className="text-right font-mono"
                placeholder="e.g. 375000"
              />
            </div>
            <div className="space-y-1">
              <Label>Bid Security Validity (days)</Label>
              <Input
                type="number"
                value={bidForm.bidSecurityValidityDays}
                onChange={(e) =>
                  setBidForm((prev) => ({
                    ...prev,
                    bidSecurityValidityDays: e.target.value,
                  }))
                }
                placeholder="120"
              />
            </div>
            <div className="space-y-1">
              <Label>Performance Security Amount (NRs.)</Label>
              <Input
                type="text"
                value={bidForm.performanceSecurityAmount}
                onChange={(e) =>
                  setBidForm((prev) => ({
                    ...prev,
                    performanceSecurityAmount: e.target.value.replace(/[^0-9.]/g, ""),
                  }))
                }
                className="text-right font-mono"
                placeholder="e.g. 750000"
              />
            </div>
          </div>
          <div className="bg-muted rounded-lg p-4 border border-border/50 text-sm space-y-1">
            <div className="flex justify-between">
              <span className="text-muted-foreground">Bid Security (calculated):</span>
              <span className="font-mono font-medium">
                NRs. {bidSecurityCalc.toFixed(2)}
              </span>
            </div>
            <div className="flex justify-between">
              <span className="text-muted-foreground">Performance Security (calculated):</span>
              <span className="font-mono font-medium">
                NRs. {performanceSecurityCalc.toFixed(2)}
              </span>
            </div>
            <div className="flex justify-between border-t border-border/50 pt-2 mt-2">
              <span className="text-muted-foreground">
                Performance Security Formula (Sec 13(2)(dha1) &amp; 27(4)):
              </span>
              <span className="font-mono text-primary text-right">
                {belowPct > 15
                  ? "(0.05 × Bid) + 0.50 × ((0.85 × Estimate) − Bid)"
                  : "0.05 × BidAmount (≤15% below estimate)"}
              </span>
            </div>
            <div className="flex justify-between">
              <span className="text-muted-foreground">
                Bid Security Validity Check (Sec 13(2)(dha)):
              </span>
              <span
                className={cn(
                  "font-mono font-semibold",
                  bidSecurityValidityPass ? "text-emerald-700" : "text-red-700"
                )}
              >
                {bidSecurityValidityDaysNum}d vs min {minBidSecurityValidity}d (
                {bidValidityDaysNum}d + 30d) —{" "}
                {bidSecurityValidityPass ? "PASS" : "FAIL"}
              </span>
            </div>
            {!bidSecurityValidityPass && bidValidityDaysNum > 0 && (
              <p className="text-xs font-semibold text-red-700 bg-red-50 border border-red-200 rounded-lg px-3 py-2 mt-2">
                Bid Security validity must be at least 30 days longer than Bid
                Validity (e.g. 90 days Bid Validity → minimum 120 days Bid
                Security validity).
              </p>
            )}
          </div>
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <Calculator className="w-5 h-5" /> {isAbove20m ? "६" : "५"}. कोटेड बिल अफ क्वान्टिटीज — Quoted BoQ
          </CardTitle>
          <CardDescription>
            Bill of Quantities with Below/Above % quick adjuster.
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="space-y-1">
            <Label>Below / Above % Adjuster</Label>
            <Input
              type="number"
              step="0.1"
              value=""
              placeholder="e.g. -5 for 5% below, +5 for 5% above"
              className="text-right"
            />
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-sm border-collapse">
              <thead>
                <tr className="text-left text-muted-foreground border-b border-border">
                  <th className="pb-2">Item No.</th>
                  <th className="pb-2">Description</th>
                  <th className="pb-2">Unit</th>
                  <th className="pb-2 text-right">Quantity</th>
                  <th className="pb-2 text-right">Rate (NRs.)</th>
                  <th className="pb-2 text-right">Amount (NRs.)</th>
                </tr>
              </thead>
              <tbody>
                {[
                  { no: "1", desc: "Earthwork excavation", unit: "cum" },
                  { no: "2", desc: "RCC work (M20)", unit: "cum" },
                  { no: "3", desc: "Stone masonry", unit: "cum" },
                  { no: "4", desc: "Formwork", unit: "sqm" },
                  { no: "5", desc: "Reinforcement", unit: "kg" },
                ].map((row) => (
                  <tr key={row.no} className="border-b border-border/50">
                    <td className="py-2 text-muted-foreground">{row.no}</td>
                    <td className="py-2">{row.desc}</td>
                    <td className="py-2">{row.unit}</td>
                    <td className="py-2 text-right">
                      <Input className="h-8 text-sm bg-transparent border-none focus:ring-0 text-right" type="number" />
                    </td>
                    <td className="py-2 text-right">
                      <Input className="h-8 text-sm bg-transparent border-none focus:ring-0 text-right" type="number" />
                    </td>
                    <td className="py-2 text-right font-mono text-muted-foreground">—</td>
                  </tr>
                ))}
                <tr className="border-t border-border font-semibold">
                  <td colSpan="5" className="py-2 text-right">Total BoQ Amount</td>
                  <td className="py-2 text-right font-mono">—</td>
                </tr>
              </tbody>
            </table>
          </div>
        </CardContent>
      </Card>
    </div>
  );

  /* ------------------------------------------------------------------ */
  /* Tab 3: Evaluation & Qualification                                  */
/* ------------------------------------------------------------------ */

  const renderTabEvaluation = () => {
    if (isTier1) {
      return (
        <div className="space-y-6">
          <Card className="border-emerald-200 bg-emerald-50">
            <CardHeader>
              <CardTitle className="flex items-center gap-2 text-emerald-950">
                <ClipboardCheck className="w-5 h-5" /> Evaluation &amp;
                Qualification (EQ) — Not Applicable (Tier 1)
              </CardTitle>
              <CardDescription className="text-emerald-900 leading-relaxed">
                {EQ_NOT_REQUIRED_NOTE}
              </CardDescription>
            </CardHeader>
            <CardContent className="space-y-4">
              <p className="text-sm text-emerald-950 leading-relaxed">
                In <strong>Tier 1: Up to NRs. 20 Million (रु. २ करोडसम्म —
                Single-Envelope / Bidding Forms Only)</strong> mode, only the
                required Bidding Forms apply: Letter of Bid, Bidder
                Information Form, Self-Declaration Letter, Bid Security
                details and Quoted BoQ. Detailed EQ criteria — AACT Turnover,
                Specific Experience, Financial Resources / Line of Credit,
                Bid Capacity and Key Personnel &amp; Equipment — are not
                required per Rule 31A &amp; Section 11(4) and are excluded
                from A4 Print and Excel export.
              </p>
              <div className="flex flex-wrap gap-2">
                <Button
                  type="button"
                  variant="outline"
                  className="bg-white"
                  onClick={() => setActiveTab("forms")}
                >
                  <FileText className="w-4 h-4 mr-2" /> Go to Bidding Forms
                </Button>
                <Button
                  type="button"
                  className="bg-indigo-600 hover:bg-indigo-700 text-white"
                  onClick={() => setTenderThreshold("tier2-20m-to-100m")}
                >
                  Switch to Tier 2: NRs. 20M–100M (Forms + EQ)
                </Button>
                <Button
                  type="button"
                  className="bg-violet-600 hover:bg-violet-700 text-white"
                  onClick={() => setTenderThreshold("tier3-above-100m")}
                >
                  Switch to Tier 3: Above NRs. 100M (Forms + EQ)
                </Button>
              </div>
            </CardContent>
          </Card>
        </div>
      );
    }

    return (
    <div className="space-y-6">
      <div
        className={cn(
          "rounded-xl border px-4 py-3 text-sm leading-relaxed",
          isTier2
            ? "border-indigo-200 bg-indigo-50 text-indigo-950"
            : "border-violet-200 bg-violet-50 text-violet-950"
        )}
      >
        <span className="font-semibold">{TIER_LABELS[tenderThreshold]}:</span>{" "}
        Complete Evaluation &amp; Qualification criteria with live formulas —
        AACT (best 3 of last 10 years, Rule 26(1)(b) &amp; 26(2)), Specific
        Experience ({specificExpRuleRef}: ≥{specificExpPct * 100}% of
        Estimated Cost excl. VAT with ≥80% annual production rate), Net
        Liquid Assets / Line of Credit and Bid Capacity = (A × N × 1.5) − B
        (Rule 26(1)(d)), Key Personnel &amp; Equipment, and Bid / Performance
        Security — are enabled here and included in A4 Print and
        Formula-Linked Excel export.
      </div>

      {isLowBidDisqualified && (
        <div className="rounded-xl border-2 border-red-600 bg-red-50 px-4 py-3 text-sm leading-relaxed text-red-950">
          <span className="flex items-center gap-2 font-bold text-red-700">
            <AlertTriangle className="w-5 h-5 shrink-0" />
            LEGAL WARNING — Section 25(7b): Bid Disqualified from Evaluation
          </span>
          <p className="mt-1 font-semibold">
            Your quoted bid is {belowPct.toFixed(2)}% below the Approved
            Estimated Cost — more than 30% below estimate. Per Section 25(7b)
            of the Public Procurement Act, 2063, bids more than 30% below the
            estimate are legally disqualified from evaluation.
          </p>
        </div>
      )}
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4">
        <StatCard
          title="AACT"
          value={aact.toFixed(2)}
          required={turnover.requiredMinimum}
          pass={aactPass}
          unit="NRs."
        />
        <StatCard
          title="Experience"
          value={experience.contractValue}
          required={experience.requiredThreshold}
          pass={expPass}
          unit="NRs."
        />
        <StatCard
          title="Financial Resources"
          value={financialResources.toFixed(2)}
          required="0"
          pass={financialPass}
          unit="NRs."
        />
        <StatCard
          title="Bid Capacity"
          value={bidCapacityVal.toFixed(2)}
          required={bidForm.quotedBidAmount || "0"}
          pass={bidCapacityPass}
          unit="NRs."
        />
      </div>

      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <Calculator className="w-5 h-5" /> औसत वार्षिक निर्माण कारोबार — AACT
          </CardTitle>
          <CardDescription>
            Rule 26(1)(b) &amp; 26(2): Average of the best 3 years out of the
            last 10 years (VAT-exclusive amounts adjusted by NRB Price Index
            escalation factors).
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-5 gap-4">
            {(
              [
                ["year1", "escalationFactor1", "Year 1"],
                ["year2", "escalationFactor2", "Year 2"],
                ["year3", "escalationFactor3", "Year 3"],
                ["year4", "escalationFactor4", "Year 4"],
                ["year5", "escalationFactor5", "Year 5"],
                ["year6", "escalationFactor6", "Year 6"],
                ["year7", "escalationFactor7", "Year 7"],
                ["year8", "escalationFactor8", "Year 8"],
                ["year9", "escalationFactor9", "Year 9"],
                ["year10", "escalationFactor10", "Year 10"],
              ] as const
            ).map(([yearKey, factorKey, label]) => (
              <div key={yearKey} className="space-y-2 rounded-lg border border-border/60 p-3">
                <div className="space-y-1">
                  <Label>{label} Turnover (NRs., excl. VAT)</Label>
                  <Input
                    type="text"
                    value={turnover[yearKey]}
                    onChange={(e) =>
                      setTurnover((prev) => ({
                        ...prev,
                        [yearKey]: e.target.value.replace(/[^0-9.]/g, ""),
                      }))
                    }
                    className="text-right"
                    placeholder="0"
                  />
                </div>
                <div className="space-y-1">
                  <Label>NRB Escalation Factor</Label>
                  <Input
                    type="number"
                    step="0.01"
                    value={turnover[factorKey]}
                    onChange={(e) =>
                      setTurnover((prev) => ({
                        ...prev,
                        [factorKey]: e.target.value,
                      }))
                    }
                  />
                </div>
              </div>
            ))}
          </div>
          <div className="space-y-1">
            <Label>Required Minimum Turnover (NRs.)</Label>
            <Input
              type="text"
              value={turnover.requiredMinimum}
              onChange={(e) =>
                setTurnover((prev) => ({
                  ...prev,
                  requiredMinimum: e.target.value.replace(/[^0-9.]/g, ""),
                }))
              }
              className="text-right"
            />
          </div>

          <div className="bg-muted rounded-lg p-4 border border-border/50">
            <div className="flex justify-between text-sm mb-1">
              <span>Formula (Rule 26(1)(b) &amp; 26(2)):</span>
              <span className="font-mono text-primary text-right">
                AACT = (Best 3 escalated turnovers of last 10 years) / 3
              </span>
            </div>
            <div className="flex justify-between text-sm mb-1">
              <span>Best 3 Years Selected:</span>
              <span className="font-mono text-right">
                {best3Turnovers.length > 0
                  ? best3Turnovers.map((v) => v.toFixed(2)).join(" + ")
                  : "—"}
              </span>
            </div>
            <div className="flex justify-between text-sm mb-1">
              <span>Calculation:</span>
              <span className="font-mono text-right">
                ({best3Sum.toFixed(2)}) / 3
              </span>
            </div>
            <div className="flex justify-between text-sm font-semibold">
              <span>Result (AACT):</span>
              <span className="font-mono">{aact.toFixed(2)} NRs.</span>
            </div>
            <div className="flex justify-between text-sm">
              <span>Required Minimum:</span>
              <span className="font-mono">{turnover.requiredMinimum || "—"} NRs.</span>
            </div>
            <div className="flex justify-between text-sm mt-2">
              <span>Status:</span>
              {statusBadge(aactPass)}
            </div>
          </div>
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <FileText className="w-5 h-5" /> विशिष्ट निर्माण अनुभव — Specific Experience
          </CardTitle>
          <CardDescription>
            {specificExpRuleRef}: At least 1 similar contract ≥{" "}
            {specificExpPct * 100}% of Estimated Cost (excluding VAT) with ≥
            80% annual production rate.
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="space-y-4">
            <div className="space-y-1">
              <Label>Contract Type</Label>
              <Select
                value={experience.contractType}
                onValueChange={(v) =>
                  setExperience((prev) => ({ ...prev, contractType: v }))
                }
              >
                <SelectTrigger className="w-full">
                  <SelectValue placeholder="Select type" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="single">
                    Single Similar Contract (≥{specificExpPct * 100}% of Estimate)
                  </SelectItem>
                  <SelectItem value="two">
                    Two Similar Contracts (≥{specificExpPct * 100}% of Estimate)
                  </SelectItem>
                </SelectContent>
              </Select>
            </div>
            <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
              <div className="space-y-1">
                <Label>Similar Contract Value (NRs., excl. VAT)</Label>
                <Input
                  type="text"
                  value={experience.contractValue}
                  onChange={(e) =>
                    setExperience((prev) => ({
                      ...prev,
                      contractValue: e.target.value.replace(/[^0-9.]/g, ""),
                    }))
                  }
                  className="text-right"
                />
              </div>
              <div className="space-y-1">
                <Label>Estimated Cost excl. VAT (NRs.)</Label>
                <Input
                  type="text"
                  value={experience.requiredThreshold}
                  onChange={(e) =>
                    setExperience((prev) => ({
                      ...prev,
                      requiredThreshold: e.target.value.replace(/[^0-9.]/g, ""),
                    }))
                  }
                  className="text-right"
                />
              </div>
              <div className="space-y-1">
                <Label>Annual Production Rate (%)</Label>
                <Input
                  type="number"
                  step="0.1"
                  value={experience.annualProductionRate}
                  onChange={(e) =>
                    setExperience((prev) => ({
                      ...prev,
                      annualProductionRate: e.target.value,
                    }))
                  }
                  className="text-right"
                  placeholder="e.g. 80"
                />
                <p className="text-xs text-muted-foreground">
                  Must be ≥ 80% ({specificExpRuleRef}).
                </p>
              </div>
            </div>
          </div>

          <div className="bg-muted rounded-lg p-4 border border-border/50">
            <div className="flex justify-between text-sm mb-1">
              <span>Formula ({specificExpRuleRef}):</span>
              <span className="font-mono text-primary text-right">
                Value ≥ {specificExpPct * 100}% × Estimate (excl. VAT) AND
                Production ≥ 80%
              </span>
            </div>
            <div className="flex justify-between text-sm mb-1">
              <span>Effective Threshold ({specificExpPct * 100}% × Estimate):</span>
              <span className="font-mono">{expEffectiveThreshold.toFixed(2)} NRs.</span>
            </div>
            <div className="flex justify-between text-sm mb-1">
              <span>Annual Production Rate:</span>
              <span
                className={cn(
                  "font-mono font-semibold",
                  productionRatePass ? "text-emerald-700" : "text-red-700"
                )}
              >
                {experience.annualProductionRate || "—"}%{" "}
                {productionRatePass ? "PASS (≥80%)" : "FAIL (<80%)"}
              </span>
            </div>
            <div className="flex justify-between text-sm font-semibold">
              <span>Your Value:</span>
              <span className="font-mono">{expValue.toFixed(2)} NRs.</span>
            </div>
            <div className="flex justify-between text-sm mt-2">
              <span>Status:</span>
              {statusBadge(expPass)}
            </div>
          </div>
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <CreditCard className="w-5 h-5" /> वित्तीय स्रोत / क्रेडिट लाइन — Financial Resources
          </CardTitle>
          <CardDescription>
            Rule 26(1)(d): Net Liquid Assets = Liquid Assets + Credit Line −
            Current Commitments (excluding advance payments).
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            {moneyInput(
              financial.liquidAssets,
              (v) => setFinancial((prev) => ({ ...prev, liquidAssets: v })),
              "Liquid Assets (NRs.)"
            )}
            {moneyInput(
              financial.lineOfCredit,
              (v) => setFinancial((prev) => ({ ...prev, lineOfCredit: v })),
              "Line of Credit (NRs.)"
            )}
            {moneyInput(
              financial.currentCommitments,
              (v) => setFinancial((prev) => ({ ...prev, currentCommitments: v })),
              "Current Commitments (NRs.)"
            )}
          </div>

          <div className="bg-muted rounded-lg p-4 border border-border/50">
            <div className="flex justify-between text-sm mb-1">
              <span>Formula (Rule 26(1)(d)):</span>
              <span className="font-mono text-primary text-right">
                Net Liquid Assets = Liquid Assets + Credit Line − Current
                Commitments (excl. advance payments)
              </span>
            </div>
            <div className="flex justify-between text-sm mb-1">
              <span>Calculation:</span>
              <span className="font-mono">
                {liquid} + {loc} − {commitments}
              </span>
            </div>
            <div className="flex justify-between text-sm font-semibold">
              <span>Result (Net Liquid Assets):</span>
              <span className="font-mono">{financialResources.toFixed(2)} NRs.</span>
            </div>
            <div className="flex justify-between text-sm mt-2">
              <span>Status:</span>
              {statusBadge(financialPass)}
            </div>
          </div>
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <Layout className="w-5 h-5" /> बिड क्षमता सूत्र — Bid Capacity Formula
          </CardTitle>
          <CardDescription>
            Rule 26(1)(d): Bid Capacity = (A × N × 1.5) − B, checked against
            Quoted Bid Price.
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="grid grid-cols-1 md:grid-cols-4 gap-4">
            {moneyInput(
              bidCapacity.a,
              (v) => setBidCapacity((prev) => ({ ...prev, a: v })),
              "A: Max annual turnover (NRs.)"
            )}
            <div className="space-y-1">
              <Label>N: Completion period (years)</Label>
              <Input
                type="number"
                step="0.1"
                value={bidCapacity.n}
                onChange={(e) =>
                  setBidCapacity((prev) => ({ ...prev, n: e.target.value }))
                }
              />
            </div>
            {moneyInput(
              bidCapacity.b,
              (v) => setBidCapacity((prev) => ({ ...prev, b: v })),
              "B: Current commitments (NRs.)"
            )}
            {moneyInput(
              bidCapacity.quotedBidPrice,
              (v) => setBidCapacity((prev) => ({ ...prev, quotedBidPrice: v })),
              "Quoted Bid Price (NRs.)"
            )}
          </div>

          <div className="bg-muted rounded-lg p-4 border border-border/50">
            <div className="flex justify-between text-sm mb-1">
              <span>Formula (Rule 26(1)(d)):</span>
              <span className="font-mono text-primary">
                Bid Capacity = (A × N × 1.5) − B
              </span>
            </div>
            <div className="flex justify-between text-sm mb-1">
              <span>Calculation:</span>
              <span className="font-mono">
                ({a} × {n} × 1.5) − {b}
              </span>
            </div>
            <div className="flex justify-between text-sm font-semibold">
              <span>Bid Capacity:</span>
              <span className="font-mono">{bidCapacityVal.toFixed(2)} NRs.</span>
            </div>
            <div className="flex justify-between text-sm">
              <span>Quoted Bid Price:</span>
              <span className="font-mono">{quotedBidNum.toFixed(2)} NRs.</span>
            </div>
            <div className="flex justify-between text-sm mt-2">
              <span>Status:</span>
              {statusBadge(bidCapacityPass)}
            </div>
          </div>
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <Shield className="w-5 h-5" /> बिड सिक्योरिटी र परफोर्मेन्स सिक्योरिटी
          </CardTitle>
          <CardDescription>
            Bid Security (2.5%–3%, Sec 13(2)(dha)) &amp; Performance Security
            (Sec 13(2)(dha1) &amp; 27(4)).
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            <div className="space-y-1">
              <Label>Estimated Cost (NRs.)</Label>
              <Input
                type="text"
                value={security.estimate}
                onChange={(e) =>
                  setSecurity((prev) => ({
                    ...prev,
                    estimate: e.target.value.replace(/[^0-9.]/g, ""),
                  }))
                }
                className="text-right"
              />
            </div>
            <div className="space-y-1">
              <Label>Bid Amount (NRs.)</Label>
              <Input
                type="text"
                value={security.bidAmount}
                onChange={(e) =>
                  setSecurity((prev) => ({
                    ...prev,
                    bidAmount: e.target.value.replace(/[^0-9.]/g, ""),
                  }))
                }
                className="text-right"
              />
            </div>
            <div className="space-y-1">
              <Label>Bid Security Rate (%)</Label>
              <Select
                value={security.bidSecurityRate}
                onValueChange={(v) =>
                  setSecurity((prev) => ({ ...prev, bidSecurityRate: v }))
                }
              >
                <SelectTrigger className="w-full">
                  <SelectValue placeholder="2.5% or 3%" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="2.5">2.5%</SelectItem>
                  <SelectItem value="3.0">3.0%</SelectItem>
                </SelectContent>
              </Select>
            </div>
          </div>

          <div className="bg-muted rounded-lg p-4 border border-border/50">
            <div className="flex justify-between text-sm mb-1">
              <span>Bid Security (2.5%–3%):</span>
              <span className="font-mono font-semibold">{bidSecurityCalc.toFixed(2)} NRs.</span>
            </div>
            <div className="flex justify-between text-sm mb-1">
              <span>Formula:</span>
              <span className="font-mono text-primary">
                Bid Amount × Rate ÷ 100
              </span>
            </div>
            <div className="flex justify-between text-sm mb-1 border-t border-border/50 pt-2">
              <span>Performance Security:</span>
              <span className="font-mono font-semibold">{performanceSecurityCalc.toFixed(2)} NRs.</span>
            </div>
            <div className="flex justify-between text-sm mb-1">
              <span>Formula (Sec 13(2)(dha1) &amp; 27(4)):</span>
              <span className="font-mono text-primary text-right">
                {belowPct > 15
                  ? "(0.05 × Bid) + 0.50 × ((0.85 × Estimate) − Bid)  [>15% below]"
                  : "0.05 × BidAmount  [≤15% below estimate]"}
              </span>
            </div>
            <div className="flex justify-between text-sm mb-1">
              <span>Below % vs Estimate (Sec 25(7b)):</span>
              <span
                className={cn(
                  "font-mono font-bold",
                  isLowBidDisqualified ? "text-red-700" : "text-slate-900"
                )}
              >
                {belowPct.toFixed(2)}% below
                {isLowBidDisqualified ? " — DISQUALIFIED (>30%)" : ""}
              </span>
            </div>
            <div className="flex justify-between text-sm">
              <span>Bid Security Validity (Sec 13(2)(dha)):</span>
              <span
                className={cn(
                  "font-mono font-semibold",
                  bidSecurityValidityPass ? "text-emerald-700" : "text-red-700"
                )}
              >
                {bidSecurityValidityDaysNum}d vs min {minBidSecurityValidity}d (
                {bidValidityDaysNum}d + 30d) —{" "}
                {bidSecurityValidityPass ? "PASS" : "FAIL"}
              </span>
            </div>
            {isLowBidDisqualified && (
              <p className="mt-2 text-sm font-bold text-red-700 bg-red-50 border border-red-300 rounded-lg px-3 py-2">
                ⚠ LEGAL WARNING (Section 25(7b)): This bid is more than 30%
                below the Approved Estimated Cost and is legally disqualified
                from evaluation.
              </p>
            )}
            {!bidSecurityValidityPass && bidValidityDaysNum > 0 && (
              <p className="mt-2 text-xs font-semibold text-red-700 bg-red-50 border border-red-200 rounded-lg px-3 py-2">
                Bid Security validity must be at least 30 days longer than Bid
                Validity (e.g. 90 days Bid Validity → minimum 120 days Bid
                Security validity).
              </p>
            )}
          </div>
        </CardContent>
      </Card>
    </div>
    );
  };

  /* ------------------------------------------------------------------ */
  /* Tab 4: Final Checklist                                             */
/* ------------------------------------------------------------------ */

  const renderTabChecklist = () => {
    const letterheadComplete =
      contractor.firmNameEn &&
      contractor.firmNameNp &&
      contractor.address &&
      contractor.proprietorName &&
      contractor.proprietorDesignation &&
      contractor.phone &&
      contractor.email &&
      contractor.panVatNo &&
      contractor.registrationNo &&
      contractor.employerName &&
      contractor.contractId &&
      contractor.projectName &&
      contractor.estimatedCost;

    const allQualPass =
      aactPass && expPass && financialPass && bidCapacityPass;

    const eqItems = isAbove20m
      ? [
          {
            id: "aact",
            label: "Average Annual Turnover (AACT) — Rule 26(1)(b) & 26(2)",
            detail: `Best 3 of last 10 years (NRB-escalated): ${aact.toFixed(2)} NRs. vs Required: ${turnover.requiredMinimum || "—"} NRs.`,
            pass: aactPass,
          },
          {
            id: "experience",
            label: `Specific Construction Experience — ${specificExpRuleRef}`,
            detail: `Value: ${expValue.toFixed(2)} NRs. vs Effective Threshold (${specificExpPct * 100}% of Estimate excl. VAT): ${expEffectiveThreshold.toFixed(2)} NRs.; Production: ${experience.annualProductionRate || "—"}% (≥80% required)`,
            pass: expPass,
          },
          {
            id: "financial",
            label: "Net Liquid Assets / Line of Credit — Rule 26(1)(d)",
            detail: `Net Liquid Assets (Liquid + Credit Line − Commitments, excl. advance): ${financialResources.toFixed(2)} NRs.`,
            pass: financialPass,
          },
          {
            id: "bidcapacity",
            label: "Bid Capacity — Rule 26(1)(d)",
            detail: `Capacity (A×N×1.5−B): ${bidCapacityVal.toFixed(2)} NRs. vs Quoted: ${quotedBidNum.toFixed(2)} NRs.`,
            pass: bidCapacityPass,
          },
        ]
      : [];

    const items = [
      {
        id: "letterhead",
        label: "Contractor Letterhead Complete",
        detail: "Firm name, address, proprietor, PAN/VAT, registration, employer & tender details",
        pass: letterheadComplete,
      },
      {
        id: "signature",
        label: "Signature & Stamp Uploaded",
        detail: "Authorized signature and company stamp uploaded (transparent PNG)",
        pass: !!contractor.signatureDataUrl && !!contractor.stampDataUrl,
      },
      ...eqItems,
      {
        id: "lowbid",
        label: "30% Low-Bid Guard — Section 25(7b)",
        detail: `Below estimate: ${belowPct.toFixed(2)}% (bids >30% below estimate are legally disqualified from evaluation)`,
        pass: !isLowBidDisqualified,
      },
      {
        id: "bidvalidity",
        label: "Bid Validity (90 days)",
        detail: `Set: ${bidForm.bidValidityDays} days`,
        pass: parseInt(bidForm.bidValidityDays, 10) >= 90,
      },
      {
        id: "securityvalidity",
        label: "Bid Security Validity — Section 13(2)(dha) (Bid Validity + 30 days)",
        detail: `Set: ${bidForm.bidSecurityValidityDays} days vs Minimum: ${minBidSecurityValidity} days (${bidValidityDaysNum}d Bid Validity + 30d)`,
        pass: bidSecurityValidityPass,
      },
      {
        id: "taxdocs",
        label: "Tax & Registration Documents",
        detail: "PAN/VAT certificate, registration certificate, tax clearance",
        pass: !!contractor.panVatNo && !!contractor.registrationNo,
      },
    ];

    const allPass = items.every((i) => i.pass);

    return (
      <div className="space-y-4">
        {isTier1 && (
          <div className="rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm leading-relaxed text-emerald-950">
            <span className="font-semibold">{TIER_LABELS[tenderThreshold]}:</span>{" "}
            {EQ_NOT_REQUIRED_NOTE} EQ criteria are excluded from this Final
            Check, A4 Print and Excel export in this mode.
          </div>
        )}
        {isTier2 && (
          <div className="rounded-xl border border-indigo-200 bg-indigo-50 px-4 py-3 text-sm leading-relaxed text-indigo-950">
            <span className="font-semibold">{TIER_LABELS[tenderThreshold]}:</span>{" "}
            Per Rule 26(1)(c)(1), Specific Experience requires ≥ 40% of
            Estimated Cost (excluding VAT) with ≥ 80% annual production rate.
            Bidding Forms and the complete Evaluation &amp; Qualification (EQ)
            criteria are included in this Final Check, A4 Print and
            Formula-Linked Excel export.
          </div>
        )}
        {isTier3 && (
          <div className="rounded-xl border border-violet-200 bg-violet-50 px-4 py-3 text-sm leading-relaxed text-violet-950">
            <span className="font-semibold">{TIER_LABELS[tenderThreshold]}:</span>{" "}
            Per Rule 26(1)(c)(2), Specific Experience requires ≥ 60% of
            Estimated Cost (excluding VAT) with ≥ 80% annual production rate.
            Bidding Forms and the complete Evaluation &amp; Qualification (EQ)
            criteria are included in this Final Check, A4 Print and
            Formula-Linked Excel export.
          </div>
        )}

        {isLowBidDisqualified && (
          <div className="rounded-xl border-2 border-red-600 bg-red-50 px-4 py-3 text-sm leading-relaxed text-red-950">
            <span className="flex items-center gap-2 font-bold text-red-700">
              <AlertTriangle className="w-5 h-5 shrink-0" />
              LEGAL WARNING — Section 25(7b): Bid Disqualified from Evaluation
            </span>
            <p className="mt-1 font-semibold">
              Your quoted bid is {belowPct.toFixed(2)}% below the Approved
              Estimated Cost — more than 30% below estimate. Per Section
              25(7b) of the Public Procurement Act, 2063, bids more than 30%
              below the estimate are legally disqualified from evaluation.
            </p>
          </div>
        )}
        <div className="flex items-center justify-between mb-2">
          <h3 className="text-lg font-semibold">Final Pre-Submission Readiness</h3>
          <Badge
            variant={allPass ? "success" : "destructive"}
            className="px-3 py-1.5"
          >
            {allPass ? "READY FOR e-GP SUBMISSION" : "NOT READY — FIX ITEMS BELOW"}
          </Badge>
        </div>

        <div className="space-y-2">
          {items.map((item) => (
            <div
              key={item.id}
              className={cn(
                "flex items-center justify-between p-3 rounded-lg border",
                item.pass
                  ? "border-green/50 bg-green/5"
                  : "border-red/50 bg-red/5"
              )}
            >
              <div className="flex-1">
                <div className="flex items-center gap-2">
                  <span className="font-medium">{item.label}</span>
                  {item.pass ? (
                    <CheckCircle2 className="w-4 h-4 text-green-600" />
                  ) : (
                    <XCircle className="w-4 h-4 text-red-600" />
                  )}
                </div>
                <p className="text-xs text-muted-foreground mt-1">{item.detail}</p>
              </div>
              {statusBadge(item.pass)}
            </div>
          ))}
        </div>

        {!allPass && (
          <Card className="border-amber/50 bg-amber/5">
            <CardHeader>
              <CardTitle>Action Required</CardTitle>
              <CardDescription>
                Please complete all failing items above before submitting
                through e-GP. Ensure "Print With Sign & Stamp" is enabled
                and signature/stamp are uploaded for signed documents.
              </CardDescription>
            </CardHeader>
          </Card>
        )}

        {allPass && (
          <Card className="border-emerald/50 bg-emerald/5">
            <CardHeader>
              <CardTitle>All Clear ✓</CardTitle>
              <CardDescription>
                {isAbove20m
                  ? "All qualification criteria pass, letterhead is complete, signature & stamp are uploaded, and bid/security validity meets requirements. You may now print and submit via e-GP."
                  : "All required Bidding Forms checks pass, letterhead is complete, signature & stamp are uploaded, and bid/security validity meets requirements. EQ criteria are not required in Tier 1 (Up to NRs. 20 Million) mode per Rule 31A & Section 11(4). You may now print and submit via e-GP."}
              </CardDescription>
            </CardHeader>
          </Card>
        )}
      </div>
    );
  };

  /* ------------------------------------------------------------------ */
  /* A4 Print Layout                                                    */
/* ------------------------------------------------------------------ */

  const renderPrintLayout = () => (
    <div className="print-layout" ref={printRef}>
      {/* Page 1: Letterhead + Letter of Bid */}
      <div className="print-page">
        <div className="print-header">
          {letterheadMode === "letterhead" && (
            <div className="print-letterhead">
              <div className="print-firm-name">
                {contractor.firmNameEn || "[Firm / Company Name]"}
              </div>
              {contractor.firmNameNp && (
                <div className="print-firm-name-np">
                  {contractor.firmNameNp}
                </div>
              )}
              <div className="print-firm-address">
                {contractor.address || "[Address]"}
              </div>
              <div className="print-firm-contact">
                {contractor.phone} &nbsp;|&nbsp; {contractor.email} &nbsp;|&nbsp;
                PAN/VAT: {contractor.panVatNo} &nbsp;|&nbsp; Reg: {contractor.registrationNo}
              </div>
            </div>
          )}
          {printMode === "with-sign-stamp" && contractor.signatureDataUrl && (
            <div className="print-signature">
              <img src={contractor.signatureDataUrl} alt="Signature" />
            </div>
          )}
          {printMode === "with-sign-stamp" && contractor.stampDataUrl && (
            <div className="print-stamp">
              <img src={contractor.stampDataUrl} alt="Stamp" />
            </div>
          )}
        </div>

        <div className="print-content">
          <h1 className="print-title">Letter of Bid / बोलपत्र फाराम</h1>
          <p className="print-subtitle">
            {TIER_LABELS[tenderThreshold]} — Public Procurement Act, 2063
            (up to 2nd Amendment 2083) &amp; Public Procurement Rules, 2064
            (up to 16th Amendment 2083)
          </p>

          {isLowBidDisqualified && (
            <div className="print-section" style={{ border: "2px solid #b91c1c", background: "#fef2f2", padding: "3mm" }}>
              <p style={{ fontWeight: "bold", color: "#b91c1c" }}>
                LEGAL WARNING — Section 25(7b): Bid Disqualified from
                Evaluation
              </p>
              <p>
                Quoted bid is {belowPct.toFixed(2)}% below the Approved
                Estimated Cost — more than 30% below estimate. Per Section
                25(7b), bids more than 30% below estimate are legally
                disqualified from evaluation.
              </p>
            </div>
          )}

          <div className="print-section">
            <p className="print-label">To:</p>
            <p className="print-value">{contractor.employerName || "[Employer]"}</p>
          </div>

          <div className="print-section">
            <p className="print-label">Contract ID:</p>
            <p className="print-value">{contractor.contractId || "[Contract ID]"}</p>
          </div>

          <div className="print-section">
            <p className="print-label">Project Name:</p>
            <p className="print-value">{contractor.projectName || "[Project Name]"}</p>
          </div>

          <div className="print-section">
            <p className="print-label">Estimated Cost:</p>
            <p className="print-value">
              NRs. {formatNepaliNumber(contractor.estimatedCost)}
            </p>
          </div>

          <div className="print-section">
            <p className="print-label">Quoted Bid Amount (Figures):</p>
            <p className="print-value font-mono font-bold">
              NRs. {formatNepaliNumber(bidForm.quotedBidAmount)}
            </p>
          </div>

          <div className="print-section">
            <p className="print-label">Quoted Bid Amount (Words):</p>
            <p className="print-value font-mono">
              {amountInWords(bidForm.quotedBidAmount)}
            </p>
          </div>

          <div className="print-section">
            <p className="print-label">Bid Validity:</p>
            <p className="print-value">
              {bidForm.bidValidityDays} days from date of submission
            </p>
          </div>

          <div className="print-section">
            <p className="print-label">Bidder:</p>
            <p className="print-value">
              {contractor.firmNameEn || "[Firm Name]"} ({contractor.firmNameNp ||
                "[फर्मको नाम]"})
            </p>
          </div>

          <div className="print-section">
            <p className="print-label">Proprietor / Authorized Rep.:</p>
            <p className="print-value">
              {contractor.proprietorName || "[Name]"} —
              {contractor.proprietorDesignation || "[Designation]"}
            </p>
          </div>

          <div className="print-section">
            <p className="print-label">Bid Security Amount:</p>
            <p className="print-value">
              NRs. {formatNepaliNumber(bidForm.bidSecurityAmount)} (validity:{" "}
              {bidForm.bidSecurityValidityDays} days)
            </p>
          </div>
          <div className="print-section">
            <p className="print-label">Performance Security Amount:</p>
            <p className="print-value">
              NRs. {formatNepaliNumber(bidForm.performanceSecurityAmount)}
            </p>
          </div>

          {printMode === "with-sign-stamp" && (
            <div className="print-sign-block">
              {contractor.signatureDataUrl && (
                <img src={contractor.signatureDataUrl} alt="Signature" className="print-sig-img" />
              )}
              {!contractor.signatureDataUrl && (
                <div className="print-sig-placeholder">___________________</div>
              )}
              <div className="print-sig-label">
                {contractor.proprietorName || "[Authorized Signatory]"}<br />
                {contractor.proprietorDesignation || "[Designation]"}
              </div>
              {contractor.stampDataUrl && (
                <img src={contractor.stampDataUrl} alt="Stamp" className="print-stamp-img" />
              )}
              {!contractor.stampDataUrl && (
                <div className="print-stamp-placeholder">[Company Stamp]</div>
              )}
            </div>
          )}
        </div>
      </div>

      {/* Page 2: Bidder Information & Self-Declaration */}
      <div className="print-page">
        <div className="print-header">
          <div className="print-firm-name">
            {contractor.firmNameEn || "[Firm / Company Name]"}
          </div>
          <div className="print-firm-address">
            {contractor.address || "[Address]"}
          </div>
        </div>

        <div className="print-content">
          <h1 className="print-title">Bidder Information &amp; Self-Declaration</h1>

          <div className="print-section">
            <p className="print-label">Bidder Name:</p>
            <p className="print-value">{contractor.firmNameEn || "[Firm Name]"}</p>
          </div>
          <div className="print-section">
            <p className="print-label">Address:</p>
            <p className="print-value">{contractor.address || "[Address]"}</p>
          </div>
          <div className="print-section">
            <p className="print-label">PAN / VAT No.:</p>
            <p className="print-value">{contractor.panVatNo || "[PAN/VAT]"}</p>
          </div>
          <div className="print-section">
            <p className="print-label">Registration No.:</p>
            <p className="print-value">{contractor.registrationNo || "[Reg. No.]"}</p>
          </div>

          <div className="print-section">
            <p className="print-label">Self-Declaration (स्व-घोषणा पत्र):</p>
            <p className="print-value print-declaration">
              I, {contractor.proprietorName || "[Name]"}, representing
              {contractor.firmNameEn || "[Firm Name]"}, hereby declare that my
              firm is not blacklisted and there is no conflict of interest in
              this bid.
            </p>
          </div>

          {printMode === "with-sign-stamp" && (
            <div className="print-sign-block">
              {contractor.signatureDataUrl && (
                <img src={contractor.signatureDataUrl} alt="Signature" className="print-sig-img" />
              )}
              {!contractor.signatureDataUrl && (
                <div className="print-sig-placeholder">___________________</div>
              )}
              <div className="print-sig-label">
                {contractor.proprietorName || "[Authorized Signatory]"}<br />
                {contractor.proprietorDesignation || "[Designation]"}
              </div>
              {contractor.stampDataUrl && (
                <img src={contractor.stampDataUrl} alt="Stamp" className="print-stamp-img" />
              )}
              {!contractor.stampDataUrl && (
                <div className="print-stamp-placeholder">[Company Stamp]</div>
              )}
            </div>
          )}
        </div>
      </div>

      {/* Page 3: Qualification Summary — Tier 2 & Tier 3 (EQ) only */}
      {isAbove20m && (
      <div className="print-page">
        <div className="print-header">
          <div className="print-firm-name">
            {contractor.firmNameEn || "[Firm / Company Name]"}
          </div>
        </div>

        <div className="print-content">
          <h1 className="print-title">Qualification &amp; Evaluation Summary</h1>
          <p className="print-subtitle">{TIER_LABELS[tenderThreshold]}</p>

          <div className="print-table">
            <table>
              <thead>
                <tr>
                  <th>Criterion</th>
                  <th className="text-right">Value</th>
                  <th className="text-right">Required</th>
                  <th>Status</th>
                </tr>
              </thead>
              <tbody>
                <tr>
                  <td>Average Annual Turnover (AACT) — Rule 26(1)(b) &amp; 26(2), best 3 of last 10 years</td>
                  <td className="text-right">{aact.toFixed(2)}</td>
                  <td className="text-right">{turnover.requiredMinimum || "—"}</td>
                  <td>{aactPass ? "PASS" : "FAIL"}</td>
                </tr>
                <tr>
                  <td>Specific Construction Experience — {specificExpRuleRef} (≥{specificExpPct * 100}% of Estimate excl. VAT, ≥80% production)</td>
                  <td className="text-right">{expValue.toFixed(2)}</td>
                  <td className="text-right">{expEffectiveThreshold.toFixed(2)}</td>
                  <td>{expPass ? "PASS" : "FAIL"}</td>
                </tr>
                <tr>
                  <td>Net Liquid Assets — Rule 26(1)(d) (Liquid + Credit Line − Commitments)</td>
                  <td className="text-right">{financialResources.toFixed(2)}</td>
                  <td className="text-right">0</td>
                  <td>{financialPass ? "PASS" : "FAIL"}</td>
                </tr>
                <tr>
                  <td>Bid Capacity — Rule 26(1)(d) ((A × N × 1.5) − B)</td>
                  <td className="text-right">{bidCapacityVal.toFixed(2)}</td>
                  <td className="text-right">{quotedBidNum.toFixed(2)}</td>
                  <td>{bidCapacityPass ? "PASS" : "FAIL"}</td>
                </tr>
              </tbody>
            </table>
          </div>

          <div className="print-section mt-6">
            <p className="print-label">Bid Security (2.5%–3%):</p>
            <p className="print-value">{bidSecurityCalc.toFixed(2)} NRs.</p>
          </div>
          <div className="print-section">
            <p className="print-label">Performance Security (Sec 13(2)(dha1) &amp; 27(4)):</p>
            <p className="print-value">{performanceSecurityCalc.toFixed(2)} NRs.</p>
          </div>
          <div className="print-section">
            <p className="print-label">Bid Security Validity (Sec 13(2)(dha)):</p>
            <p className="print-value">
              {bidSecurityValidityDaysNum} days (minimum {minBidSecurityValidity}{" "}
              days = {bidValidityDaysNum} days Bid Validity + 30 days) —{" "}
              {bidSecurityValidityPass ? "PASS" : "FAIL"}
            </p>
          </div>
        </div>
      </div>
      )}
    </div>
  );

  /* ------------------------------------------------------------------ */
  /* Main Render                                                        */
/* ------------------------------------------------------------------ */

  return (
    <div className="thekka-sathi min-h-screen bg-slate-50">
      <Toaster />

      {/* Sticky Top Bar */}
      <header className="sticky top-0 z-50 bg-white/95 backdrop-blur-md border-b border-slate-200">
        <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4 p-4">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-primary text-white flex items-center justify-center text-lg font-bold">
              TS
            </div>
            <div>
              <h1 className="text-lg font-bold text-slate-900 tracking-tight">
                ठेक्का साथी (Thekka Sathi)
              </h1>
              <p className="text-xs text-slate-500 font-medium">
                {TIER_LABELS[tenderThreshold]}
              </p>
              <p className="text-[11px] text-slate-400 font-medium">
                PPA 2063 (2nd Amdt 2083) · PPR 2064 (16th Amdt 2083)
              </p>
            </div>
          </div>

          <div className="flex flex-col lg:flex-row gap-3 w-full lg:w-auto">
            <div className="flex flex-col gap-1.5 bg-slate-100 rounded-xl px-3 py-2 border border-slate-200">
              <span className="text-xs font-semibold text-slate-700">
                Procurement Tier &amp; Envelope Rule:
              </span>
              <div className="flex flex-col sm:flex-row bg-white rounded-lg border border-slate-200 overflow-hidden">
                <Button
                  variant={isTier1 ? "default" : "outline"}
                  size="sm"
                  onClick={() => setTenderThreshold("tier1-up-to-20m")}
                  className={cn(
                    "px-3 text-xs font-medium whitespace-nowrap",
                    isTier1 && "bg-emerald-600 hover:bg-emerald-700 text-white"
                  )}
                >
                  Tier 1: Up to NRs. 20 Million (रु. २ करोडसम्म — Single-Envelope / Bidding Forms Only)
                </Button>
                <Button
                  variant={isTier2 ? "default" : "outline"}
                  size="sm"
                  onClick={() => setTenderThreshold("tier2-20m-to-100m")}
                  className={cn(
                    "px-3 text-xs font-medium whitespace-nowrap",
                    isTier2 && "bg-indigo-600 hover:bg-indigo-700 text-white"
                  )}
                >
                  Tier 2: NRs. 20M–100M (रु. २ करोडदेखि १० करोडसम्म — Two-Envelope / Forms + EQ)
                </Button>
                <Button
                  variant={isTier3 ? "default" : "outline"}
                  size="sm"
                  onClick={() => setTenderThreshold("tier3-above-100m")}
                  className={cn(
                    "px-3 text-xs font-medium whitespace-nowrap",
                    isTier3 && "bg-violet-600 hover:bg-violet-700 text-white"
                  )}
                >
                  Tier 3: Above NRs. 100M (रु. १० करोडभन्दा माथि — Two-Envelope / Forms + EQ)
                </Button>
              </div>
            </div>

            <div className="flex items-center gap-2 bg-slate-100 rounded-xl px-3 py-2 border border-slate-200">
              <span className="text-xs font-medium text-slate-600">Document Mode:</span>
              <div className="flex bg-white rounded-lg border border-slate-200 overflow-hidden">
                <Button
                  variant={letterheadMode === "letterhead" ? "default" : "outline"}
                  size="sm"
                  onClick={() => setLetterheadMode("letterhead")}
                  className="px-3 text-xs font-medium"
                >
                  With Contractor Letterhead
                </Button>
                <Button
                  variant={letterheadMode === "blank" ? "default" : "outline"}
                  size="sm"
                  onClick={() => setLetterheadMode("blank")}
                  className="px-3 text-xs font-medium"
                >
                  Blank Pad
                </Button>
              </div>
            </div>

            <div className="flex items-center gap-2 bg-slate-100 rounded-xl px-3 py-2 border border-slate-200">
              <span className="text-xs font-medium text-slate-600">Print Mode:</span>
              <div className="flex bg-white rounded-lg border border-slate-200 overflow-hidden">
                <Button
                  variant={printMode === "with-sign-stamp" ? "default" : "outline"}
                  size="sm"
                  onClick={() => setPrintMode("with-sign-stamp")}
                  className="px-3 text-xs font-medium"
                >
                  Print With Sign &amp; Stamp
                </Button>
                <Button
                  variant={printMode === "without-sign-stamp" ? "default" : "outline"}
                  size="sm"
                  onClick={() => setPrintMode("without-sign-stamp")}
                  className="px-3 text-xs font-medium"
                >
                  Print Without Sign &amp; Stamp
                </Button>
              </div>
            </div>

            <div className="flex gap-2">
              <Button
                onClick={handlePrint}
                disabled={isPrinting}
                className="flex items-center gap-2 bg-slate-900 text-white hover:bg-slate-800 text-sm font-medium px-4 py-2"
              >
                {isPrinting ? (
                  <Loader2 className="w-4 h-4 animate-spin" />
                ) : (
                  <Printer className="w-4 h-4" />
                )}
                Print / Save PDF
              </Button>
              <Button
                onClick={handleExportExcel}
                disabled={isExporting}
                className="flex items-center gap-2 bg-green-600 text-white hover:bg-green-700 text-sm font-medium px-4 py-2"
              >
                {isExporting ? (
                  <Loader2 className="w-4 h-4 animate-spin" />
                ) : (
                  <Download className="w-4 h-4" />
                )}
                Export Formula Excel
              </Button>
              <Button
                onClick={handleBack}
                variant="outline"
                className="flex items-center gap-2 text-sm font-medium px-4 py-2"
              >
                <ArrowLeft className="w-4 h-4" /> ← Back to Website
              </Button>
            </div>
          </div>
        </div>
      </header>

      {/* Tabs */}
      <div className="max-w-7xl mx-auto py-6 px-4">
        <Tabs
          defaultValue="letterhead"
          onValueChange={(v) => setActiveTab(v as TabId)}
        >
          <TabsList className="w-full">
            <TabsTrigger value="letterhead" className="w-full">
              <div className="flex items-center gap-2">
                <Building className="w-4 h-4" />
                Letterhead Setup
              </div>
            </TabsTrigger>
            <TabsTrigger value="forms" className="w-full">
              <div className="flex items-center gap-2">
                <FileText className="w-4 h-4" />
                Bidding Forms
              </div>
            </TabsTrigger>
            <TabsTrigger value="evaluation" className="w-full">
              <div className="flex items-center gap-2">
                <Calculator className="w-4 h-4" />
                {isTier1
                  ? "Evaluation (N/A — Tier 1 ≤20M)"
                  : isTier2
                    ? "Evaluation & Qualification (EQ) — Tier 2"
                    : "Evaluation & Qualification (EQ) — Tier 3"}
              </div>
            </TabsTrigger>
            <TabsTrigger value="checklist" className="w-full">
              <div className="flex items-center gap-2">
                <ClipboardCheck className="w-4 h-4" />
                Final Checklist
              </div>
            </TabsTrigger>
          </TabsList>

          <TabsContent value="letterhead" className="mt-6">
            {renderTabLetterhead()}
          </TabsContent>
          <TabsContent value="forms" className="mt-6">
            {renderTabForms()}
          </TabsContent>
          <TabsContent value="evaluation" className="mt-6">
            {renderTabEvaluation()}
          </TabsContent>
          <TabsContent value="checklist" className="mt-6">
            {renderTabChecklist()}
          </TabsContent>
        </Tabs>
      </div>

      {/* Hidden print layout */}
      <div className="hidden" id="print-root">
        {renderPrintLayout()}
      </div>

      {/* Print styles injected via style tag */}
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
          .print-signature, .print-stamp { float: right; margin-top: -8mm; }
          .print-signature img, .print-stamp img { height: 12mm; }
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

/* ------------------------------------------------------------------ */
/* Sub-components                                                     */
/* ------------------------------------------------------------------ */

function StatCard({
  title,
  value,
  required,
  pass,
  unit,
}: {
  title: string;
  value: string;
  required: string;
  pass: boolean | null;
  unit: string;
}) {
  return (
    <Card className="bg-white border border-slate-200">
      <CardContent className="p-4">
        <div className="flex items-center justify-between">
          <div>
            <p className="text-xs text-slate-500 font-medium uppercase tracking-wider">{title}</p>
            <p className="text-2xl font-bold text-slate-900">{value} {unit}</p>
            {required && (
              <p className="text-xs text-slate-400">Required: {required} {unit}</p>
            )}
          </div>
          {statusBadgeInline(pass)}
        </div>
      </CardContent>
    </Card>
  );
}

function statusBadgeInline(pass: boolean | null) {
  if (pass === null) return <Badge variant="secondary" className="h-7 w-7">—</Badge>;
  return pass ? (
    <Badge variant="success" className="h-7 w-7">PASS</Badge>
  ) : (
    <Badge variant="destructive" className="h-7 w-7">FAIL</Badge>
  );
}

// CreditCard icon fallback (lucide-react may not export it)
function CreditCard({ className }: { className?: string }) {
  return (
    <svg
      xmlns="http://www.w3.org/2000/svg"
      width={20}
      height={20}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={2}
      strokeLinecap="round"
      strokeLinejoin="round"
      className={className}
    >
      <rect x="1" y="4" width="22" height="16" rx="2" ry="2" />
      <line x1="1" y1="10" x2="23" y2="10" />
    </svg>
  );
}

// Shield icon fallback
function Shield({ className }: { className?: string }) {
  return (
    <svg
      xmlns="http://www.w3.org/2000/svg"
      width={20}
      height={20}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={2}
      strokeLinecap="round"
      strokeLinejoin="round"
      className={className}
    >
      <path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10" />
    </svg>
  );
}
