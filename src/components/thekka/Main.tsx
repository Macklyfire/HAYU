import { useState, useCallback, useEffect, useRef, type ChangeEvent } from "react";
import {
  ArrowLeft, Download, Printer, Loader2, Building, FileText,
  Calculator, ClipboardCheck, ShieldAlert,
} from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Tabs, TabsList, TabsTrigger, TabsContent } from "@/components/ui/tabs";
import { Badge } from "@/components/ui/badge";
import { Toaster } from "@/components/ui/sonner";
import { cn } from "@/lib/utils";
import { parseMoney, fmt, blankPartner, DEFAULT_EQC_SETTINGS, DEFAULT_PRICE_ADJ } from "./types";
import type { PartnerEqc, EqcSettings, PriceAdjData, PerDetail, EquDetail } from "./types";
import { calcCombined } from "./calc";
import { exportThekkaExcel } from "./excel";
import { renderAllPrintPages, type PrintCtx } from "./printForms";
import { buildEgpItems } from "./egp";
import {
  STORAGE_KEY_V3, STORAGE_KEY_V2, TIER_LABELS, TIER_DEFAULTS,
  DEFAULT_CONTRACTOR, DEFAULT_BG, DEFAULT_DECLARATION, DEFAULT_SITE,
  DEFAULT_PERSONNEL, DEFAULT_EQUIPMENT, DEFAULT_BOQ, DEFAULT_EGP,
  migrateLegacyToPartners, removeWhiteBackground,
  type LetterheadMode, type PrintMode, type ProcurementTier, type TabId,
  type ContractorData, type BidFormData, type BankGuaranteeData, type DeclarationData,
  type SiteData, type PersonnelRow, type EquipmentRow, type BoqRow, type CommissionRow,
  type EgpChecklistData,
} from "./state";
import { LetterheadTab } from "./TabsLetterhead";
import { FormsTab } from "./TabsForms";
import { EvaluationTab } from "./TabsEvaluation";
import { EgpChecklistTab } from "./TabsEgpChecklist";
import { ChecklistTab } from "./TabsChecklist";

export default function ThekkaSathiMain() {
  const [activeTab, setActiveTab] = useState<TabId>("letterhead");
  const [letterheadMode, setLetterheadMode] = useState<LetterheadMode>("letterhead");
  const [printMode, setPrintMode] = useState<PrintMode>("with-sign-stamp");
  const [procurementTier, setProcurementTier] = useState<ProcurementTier>("tierB-1s1e");
  const [isPrinting, setIsPrinting] = useState(false);
  const [isExporting, setIsExporting] = useState(false);
  const [uploadingSig, setUploadingSig] = useState(false);
  const [uploadingStamp, setUploadingStamp] = useState(false);
  const [contractor, setContractor] = useState<ContractorData>(DEFAULT_CONTRACTOR);
  const [partners, setPartners] = useState<PartnerEqc[]>(() => [blankPartner("p1")]);
  const [settings, setSettings] = useState<EqcSettings>(DEFAULT_EQC_SETTINGS);
  const [priceAdj, setPriceAdj] = useState<PriceAdjData>(DEFAULT_PRICE_ADJ);
  const [commissions, setCommissions] = useState<CommissionRow[]>([]);
  const [perDetails, setPerDetails] = useState<Record<string, PerDetail>>({});
  const [equDetails, setEquDetails] = useState<Record<string, EquDetail>>({});
  const [bankGuarantee, setBankGuarantee] = useState<BankGuaranteeData>(DEFAULT_BG);
  const [declaration, setDeclaration] = useState<DeclarationData>(DEFAULT_DECLARATION);
  const [siteData, setSiteData] = useState<SiteData>(DEFAULT_SITE);
  const [personnel, setPersonnel] = useState<PersonnelRow[]>(DEFAULT_PERSONNEL);
  const [equipment, setEquipment] = useState<EquipmentRow[]>(DEFAULT_EQUIPMENT);
  const [boqRows, setBoqRows] = useState<BoqRow[]>(DEFAULT_BOQ);
  const [boqAdjustPct, setBoqAdjustPct] = useState<string>("");
  const [bidSecurityRate, setBidSecurityRate] = useState<string>("2.5");
  const [bidForm, setBidForm] = useState<BidFormData>({
    quotedBidAmount: "", bidValidityDays: "90", bidSecurityAmount: "",
    bidSecurityValidityDays: "120", performanceSecurityAmount: "",
  });
  const [egp, setEgp] = useState<EgpChecklistData>(DEFAULT_EGP);
  const printRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    try {
      let raw = localStorage.getItem(STORAGE_KEY_V3);
      let isV3 = !!raw;
      if (!raw) {
        const v2 = localStorage.getItem(STORAGE_KEY_V2);
        if (v2) { raw = v2; isV3 = false; }
      }
      if (!raw) {
        const legacy = localStorage.getItem("thekka_sathi_data");
        if (legacy) { raw = legacy; isV3 = false; }
      }
      if (!raw) return;
      const p = JSON.parse(raw) as Record<string, unknown>;
      if (p.contractor) setContractor((prev) => ({ ...prev, ...(p.contractor as ContractorData) }));
      if (isV3) {
        if (Array.isArray(p.partners) && p.partners.length) setPartners(p.partners as PartnerEqc[]);
        if (p.settings) setSettings((prev) => ({ ...prev, ...(p.settings as EqcSettings) }));
        if (p.priceAdj) setPriceAdj((prev) => ({ ...prev, ...(p.priceAdj as PriceAdjData) }));
        if (Array.isArray(p.commissions)) setCommissions(p.commissions as CommissionRow[]);
        if (p.perDetails) setPerDetails(p.perDetails as Record<string, PerDetail>);
        if (p.equDetails) setEquDetails(p.equDetails as Record<string, EquDetail>);
        if (typeof p.bidSecurityRate === "string") setBidSecurityRate(p.bidSecurityRate);
      } else {
        setPartners(migrateLegacyToPartners(p));
        const turnover = (p.turnover || {}) as Record<string, string>;
        if (turnover.bestK) setSettings((prev) => ({ ...prev, bestK: turnover.bestK }));
        if (turnover.requiredMinimum) setSettings((prev) => ({ ...prev, requiredAact: turnover.requiredMinimum }));
      }
      if (p.bankGuarantee) setBankGuarantee((prev) => ({ ...prev, ...(p.bankGuarantee as BankGuaranteeData) }));
      if (p.declaration) setDeclaration((prev) => ({ ...prev, ...(p.declaration as DeclarationData) }));
      if (p.siteData) setSiteData((prev) => ({ ...prev, ...(p.siteData as SiteData) }));
      if (Array.isArray(p.personnel) && p.personnel.length) setPersonnel(p.personnel as PersonnelRow[]);
      if (Array.isArray(p.equipment) && p.equipment.length) setEquipment(p.equipment as EquipmentRow[]);
      if (Array.isArray(p.boqRows) && p.boqRows.length) setBoqRows(p.boqRows as BoqRow[]);
      setBoqAdjustPct((p.boqAdjustPct as string) || "");
      if (p.bidForm) setBidForm((prev) => ({ ...prev, ...(p.bidForm as BidFormData) }));
      if (p.egp) setEgp((prev) => ({ ...prev, ...(p.egp as EgpChecklistData), jvPartnerDocs: (p.egp as EgpChecklistData).jvPartnerDocs || {} }));
      setLetterheadMode((p.letterheadMode as LetterheadMode) || "letterhead");
      setPrintMode((p.printMode as PrintMode) || "with-sign-stamp");
      const tier = p.procurementTier as string;
      if (tier === "tierA-sealed" || tier === "tierC-1s2e" || tier === "tierB-1s1e") setProcurementTier(tier);
    } catch { /* ignore */ }
  }, []);

  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_KEY_V3, JSON.stringify({
        contractor, partners, settings, priceAdj, commissions, perDetails, equDetails,
        bankGuarantee, declaration, siteData, personnel, equipment, boqRows, boqAdjustPct,
        bidForm, bidSecurityRate, letterheadMode, printMode, procurementTier, egp,
      }));
    } catch { /* quota */ }
  }, [contractor, partners, settings, priceAdj, commissions, perDetails, equDetails, bankGuarantee, declaration, siteData, personnel, equipment, boqRows, boqAdjustPct, bidForm, bidSecurityRate, letterheadMode, printMode, procurementTier, egp]);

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
  const belowPct = estimatedCostNum > 0 && quotedBidNum > 0 ? ((estimatedCostNum - quotedBidNum) / estimatedCostNum) * 100 : 0;
  const isLowBidDisqualified = belowPct > 30;

  const combined = calcCombined(partners, settings, estimatedCostNum, quotedBidNum);
  const eachPct = parseMoney(settings.eachPartnerPct) || 25;
  const onePct = parseMoney(settings.onePartnerPct) || 40;
  const bestK = Math.min(10, Math.max(1, parseInt(settings.bestK, 10) || 3));
  const minAact = combined.perPartner.length ? Math.min(...combined.perPartner.map((c) => c.aact)) : 0;
  const minFin3 = combined.perPartner.length ? Math.min(...combined.perPartner.map((c) => c.fin3Total)) : 0;
  const minBidCap = combined.perPartner.length ? Math.min(...combined.perPartner.map((c) => c.bidCapacity)) : 0;
  const aactPass = combined.combinedAact >= combined.requiredAact && minAact >= combined.requiredAact * eachPct / 100 && combined.maxAact >= combined.requiredAact * onePct / 100;
  const expPass = combined.maxExpEscalated >= combined.expOneRequired && combined.perPartner.every((c) => c.expRatePass) && (!settings.complexWork || combined.minExpEachEscalated >= combined.expEachRequired);
  const financialPass = combined.combinedFin3 >= combined.requiredCashFlow && minFin3 >= combined.requiredCashFlow * eachPct / 100 && combined.maxFin3 >= combined.requiredCashFlow * onePct / 100;
  const bidCapacityPass = combined.combinedBidCapacity >= combined.requiredBidCapacity && minBidCap >= combined.requiredBidCapacity * eachPct / 100 && combined.maxBidCapacity >= combined.requiredBidCapacity * onePct / 100;
  const multiLotPass = !settings.multiLot || (combined.combinedAact >= combined.multiLotAactRequired && combined.maxExpEscalated >= combined.multiLotExpRequired && combined.combinedFin3 >= combined.multiLotCashRequired && combined.combinedBidCapacity >= combined.multiLotBidCapRequired);
  const eqcAllPass = combined.perPartner.every((c) => c.netWorthPass && c.runningPass && c.litPass) && aactPass && expPass && financialPass && bidCapacityPass && multiLotPass;

  const bidSecurityRateNum = parseFloat(bidSecurityRate) || 2.5;
  const bidSecurityCalc = (quotedBidNum * bidSecurityRateNum) / 100;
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

  const isJV = egp.biddingMode === "jv";
  const jvShareTotal = partners.reduce((s, x) => s + (parseFloat(x.share) || 0), 0);
  const jvShareValid = !isJV || Math.abs(jvShareTotal - 100) < 0.01;
  const authorizedRepName = egp.authorizedRepName.trim() || contractor.proprietorName;
  const authorizedRepDesignation = egp.authorizedRepDesignation.trim() || contractor.proprietorDesignation;

  const egpBuilt = buildEgpItems({
    egp, isJV, bgPass,
    bidSecurityAmountNum: parseMoney(bidForm.bidSecurityAmount),
    minBidSecurityValidity,
    registrationNo: contractor.registrationNo,
    panVatNo: contractor.panVatNo,
    aactPass, expPass, boqTotal,
    partnerNames: partners.map((p) => p.name),
    jvShareValid, jvShareTotal,
  });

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
        exportThekkaExcel({
          firmEn: contractor.firmNameEn, firmNp: contractor.firmNameNp, address: contractor.address,
          proprietor: contractor.proprietorName, designation: contractor.proprietorDesignation,
          panVat: contractor.panVatNo, regNo: contractor.registrationNo,
          employer: contractor.employerName, contractId: contractor.contractId, projectName: contractor.projectName,
          estimate: estimatedCostNum, quoted: quotedBidNum,
          bidValidity: bidValidityDaysNum, bidSecurityValidity: bidSecurityValidityDaysNum,
          bidSecurityAmount: parseMoney(bidForm.bidSecurityAmount), bidSecurityRate: bidSecurityRateNum,
          performanceSecurity: performanceSecurityCalc, belowPct,
          tierLabel: TIER_LABELS[procurementTier], isJV,
          partners, settings, boqRows, boqAdjustPct, priceAdj,
          egpScore: egpBuilt.score, egpReady: egpBuilt.readyForScore, egpTotal: egpBuilt.totalForScore, egpRisk: egpBuilt.nonResponsiveRisk,
        });
        toast.success("Linked Excel exported — EQC_Gap_Summary, FIN1_FIN2_10Yr, FIN3_FIN4_FIN5_B, EXP_Running_LIT, Quoted_BoQ, Price_Adjustment (live formulas, fullCalcOnLoad)");
      } catch {
        toast.error("Failed to export Excel workbook");
      } finally { setIsExporting(false); }
    }, 100);
  }, [contractor, bidForm, partners, settings, priceAdj, boqRows, boqAdjustPct, procurementTier, isJV, estimatedCostNum, quotedBidNum, bidValidityDaysNum, bidSecurityValidityDaysNum, bidSecurityRateNum, performanceSecurityCalc, belowPct, egpBuilt]);

  const printCtx: PrintCtx = {
    firmEn: contractor.firmNameEn, firmNp: contractor.firmNameNp, address: contractor.address,
    proprietor: contractor.proprietorName, designation: contractor.proprietorDesignation,
    phone: contractor.phone, email: contractor.email, panVat: contractor.panVatNo, regNo: contractor.registrationNo,
    employer: contractor.employerName, contractId: contractor.contractId, projectName: contractor.projectName,
    estimate: estimatedCostNum, quoted: quotedBidNum,
    bidValidity: bidForm.bidValidityDays, bidSecurityValidity: bidForm.bidSecurityValidityDays,
    bidSecurityAmount: bidForm.bidSecurityAmount, performanceSecurityAmount: bidForm.performanceSecurityAmount,
    tierLabel: TIER_LABELS[procurementTier], isTwoEnvelope, isTierA, isJV,
    partners, settings, priceAdj, personnel, equipment, perDetails, equDetails,
    boqRows, boqAdjustPct, authorizedRepName, authorizedRepDesignation,
    poaPlace: egp.poaPlace, poaDate: egp.poaDate, jvAgreementDate: egp.jvAgreementDate, jvAgreementPlace: egp.jvAgreementPlace,
    declarationDate: declaration.declarationDate, declarationPlace: declaration.declarationPlace,
    letterheadMode, printMode, signatureDataUrl: contractor.signatureDataUrl, stampDataUrl: contractor.stampDataUrl,
    egpScore: egpBuilt.score, egpReady: egpBuilt.readyForScore, egpTotal: egpBuilt.totalForScore, egpRisk: egpBuilt.nonResponsiveRisk,
    egpTechItems: egpBuilt.techItems, egpPriceItems: egpBuilt.priceItems, jvPartnerDocs: egp.jvPartnerDocs,
    belowPct, isLowBidDisqualified, performanceSecurityCalc, bidSecurityCalc, bidSecurityRate: bidSecurityRateNum,
    frontLoadingAdditional,
    lots: settings.lots.map((l) => ({ name: l.name, estimateV: l.estimateV, quoted: l.quoted })),
    commissions,
    methodStatement: siteData.methodStatement, mobilizationSchedule: siteData.mobilizationSchedule,
  };

  const letterheadComplete = !!(contractor.firmNameEn && contractor.firmNameNp && contractor.address && contractor.proprietorName && contractor.proprietorDesignation && contractor.phone && contractor.email && contractor.panVatNo && contractor.registrationNo && contractor.employerName && contractor.contractId && contractor.projectName && contractor.estimatedCost);
  const eqcDetail = `Combined AACT NRs. ${fmt(combined.combinedAact)} vs Req NRs. ${fmt(combined.requiredAact)} · Each (${eachPct}%) min NRs. ${fmt(minAact)} · One (${onePct}%) max NRs. ${fmt(combined.maxAact)} · EXP One NRs. ${fmt(combined.maxExpEscalated)} vs Req NRs. ${fmt(combined.expOneRequired)} · BidCap Combined NRs. ${fmt(combined.combinedBidCapacity)} vs Req NRs. ${fmt(combined.requiredBidCapacity)}`;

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
              <p className="text-[11px] text-slate-400 font-medium">PPMO Standard Bidding Documents (Revised September 2026) · Section III EQC &amp; Section IV Forms</p>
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
            <TabsTrigger value="evaluation" className="w-full"><div className="flex items-center gap-2"><Calculator className="w-4 h-4" /> Section III EQC Engine &amp; Gap Analysis</div></TabsTrigger>
            <TabsTrigger value="egp-checklist" className="w-full"><div className="flex items-center gap-2"><ShieldAlert className="w-4 h-4" /> e-GP Submission Checklist (ITB 21.1 / 23.1){egpBuilt.nonResponsiveRisk ? <Badge variant="destructive" className="ml-1">RISK</Badge> : <Badge variant="success" className="ml-1">{egpBuilt.score}%</Badge>}</div></TabsTrigger>
            <TabsTrigger value="checklist" className="w-full"><div className="flex items-center gap-2"><ClipboardCheck className="w-4 h-4" /> Final Checklist</div></TabsTrigger>
          </TabsList>
          <TabsContent value="letterhead" className="mt-6">
            <LetterheadTab
              contractor={contractor} setContractor={setContractor}
              procurementTier={procurementTier} selectTier={selectTier}
              isTierA={isTierA} isTierB={isTierB} isTierC={isTierC}
              egp={egp} setEgp={setEgp} isJV={isJV}
              uploadingSig={uploadingSig} uploadingStamp={uploadingStamp}
              onSignatureUpload={handleSignatureUpload} onStampUpload={handleStampUpload}
            />
          </TabsContent>
          <TabsContent value="forms" className="mt-6">
            <FormsTab
              contractor={contractor} setContractor={setContractor}
              procurementTier={procurementTier} isTierA={isTierA} isTierB={isTierB} isTierC={isTierC} isTwoEnvelope={isTwoEnvelope}
              bidForm={bidForm} setBidForm={setBidForm}
              partners={partners} setPartners={setPartners} isJV={isJV}
              declaration={declaration} setDeclaration={setDeclaration}
              siteData={siteData} setSiteData={setSiteData}
              personnel={personnel} setPersonnel={setPersonnel}
              equipment={equipment} setEquipment={setEquipment}
              perDetails={perDetails} setPerDetails={setPerDetails}
              equDetails={equDetails} setEquDetails={setEquDetails}
              bankGuarantee={bankGuarantee} setBankGuarantee={setBankGuarantee}
              boqRows={boqRows} setBoqRows={setBoqRows}
              boqAdjustPct={boqAdjustPct} setBoqAdjustPct={setBoqAdjustPct}
              priceAdj={priceAdj} setPriceAdj={setPriceAdj}
              commissions={commissions} setCommissions={setCommissions}
              egp={egp} setEgp={setEgp}
              authorizedRepName={authorizedRepName} authorizedRepDesignation={authorizedRepDesignation}
              belowPct={belowPct} isLowBidDisqualified={isLowBidDisqualified}
              boqTotal={boqTotal} boqAdjustedTotal={boqAdjustedTotal}
              performanceSecurityCalc={performanceSecurityCalc} bidSecurityCalc={bidSecurityCalc}
              bidSecurityRate={bidSecurityRateNum} frontLoadingAdditional={frontLoadingAdditional}
              bidSecurityValidityPass={bidSecurityValidityPass} minBidSecurityValidity={minBidSecurityValidity}
              bidSecurityValidityDaysNum={bidSecurityValidityDaysNum}
              bgPass={bgPass} bgValidityOk={bgValidityOk}
              saturationPass={saturationPass} runningContractsNum={runningContractsNum}
              jvShareTotal={jvShareTotal} jvShareValid={jvShareValid}
              quotedBidNum={quotedBidNum} estimatedCostNum={estimatedCostNum}
            />
          </TabsContent>
          <TabsContent value="evaluation" className="mt-6">
            <EvaluationTab
              procurementTier={procurementTier} isTierA={isTierA} isTierB={isTierB} isTierC={isTierC}
              partners={partners} setPartners={setPartners}
              settings={settings} setSettings={setSettings}
              estimateV={estimatedCostNum} quotedBid={quotedBidNum}
              belowPct={belowPct} isLowBidDisqualified={isLowBidDisqualified} isJV={isJV}
              bidSecurityCalc={bidSecurityCalc} performanceSecurityCalc={performanceSecurityCalc}
              bidSecurityValidityPass={bidSecurityValidityPass} minBidSecurityValidity={minBidSecurityValidity}
              bidSecurityValidityDaysNum={bidSecurityValidityDaysNum} bidValidityDaysNum={bidValidityDaysNum}
              bidSecurityRate={bidSecurityRate} setBidSecurityRate={setBidSecurityRate}
            />
          </TabsContent>
          <TabsContent value="egp-checklist" className="mt-6">
            <EgpChecklistTab
              egp={egp} setEgp={setEgp} isJV={isJV}
              techItems={egpBuilt.techItems} priceItems={egpBuilt.priceItems}
              score={egpBuilt.score} readyForScore={egpBuilt.readyForScore} totalForScore={egpBuilt.totalForScore}
              nonResponsiveRisk={egpBuilt.nonResponsiveRisk} missingItems={egpBuilt.missingItems}
              jvMissingLabels={egpBuilt.jvMissingLabels} jvDocTotal={egpBuilt.jvDocTotal} jvDocReady={egpBuilt.jvDocReady}
              jvPartnerIndices={egpBuilt.jvPartnerIndices}
              partnerNames={partners.map((p) => p.name)} partnerShares={partners.map((p) => p.share)}
              jvShareTotal={jvShareTotal} jvShareValid={jvShareValid}
              onPrint={handlePrint} onExport={handleExportExcel} isPrinting={isPrinting} isExporting={isExporting}
            />
          </TabsContent>
          <TabsContent value="checklist" className="mt-6">
            <ChecklistTab
              procurementTier={procurementTier} isTierA={isTierA} isTierB={isTierB} isTierC={isTierC}
              contractorComplete={letterheadComplete}
              hasSignature={!!contractor.signatureDataUrl} hasStamp={!!contractor.stampDataUrl}
              aactPass={aactPass} aact={combined.combinedAact} aactRequired={combined.requiredAact} aactGap={combined.combinedAact - combined.requiredAact} bestK={bestK}
              expPass={expPass} expValue={combined.maxExpEscalated} expThreshold={combined.expOneRequired}
              expRuleRef={combined.expOnePct === 0.6 ? "PPMO SBD Sep 2026 — >NRs. 100M (60%)" : "PPMO SBD Sep 2026 — up to NRs. 100M (40%)"}
              productionRate={combined.perPartner.every((c) => c.expRatePass) ? "PASS (all key activities ≥80%)" : "FAIL (some key activity <80%)"}
              financialPass={financialPass} financialResources={combined.combinedFin3} requiredLiquid={combined.requiredCashFlow}
              bidCapacityPass={bidCapacityPass} bidCapacityVal={combined.combinedBidCapacity} quotedBidNum={combined.requiredBidCapacity}
              saturationPass={saturationPass} runningContractsNum={runningContractsNum}
              bgPass={bgPass} bgDetail={`${bankGuarantee.bankName || "—"} · ${bankGuarantee.guaranteeNo || "—"} · NRs. ${fmt(bgAmount)} · Valid to ${bankGuarantee.validityDate || "—"}`}
              isLowBidDisqualified={isLowBidDisqualified} belowPct={belowPct}
              bidValidityPass={bidValidityDaysNum >= (isTierA ? 45 : 90)} bidValidityDays={bidForm.bidValidityDays} tierValidityLabel={isTierA ? "45" : "90"}
              bidSecurityValidityPass={bidSecurityValidityPass} bidSecurityValidityDaysNum={bidSecurityValidityDaysNum} minBidSecurityValidity={minBidSecurityValidity}
              taxDocsPass={!!contractor.panVatNo && !!contractor.registrationNo}
              egpScore={egpBuilt.score} egpReady={egpBuilt.readyForScore} egpTotal={egpBuilt.totalForScore} egpRisk={egpBuilt.nonResponsiveRisk}
              eqcAllPass={eqcAllPass} eqcDetail={eqcDetail}
            />
          </TabsContent>
        </Tabs>
        <p className="text-xs text-slate-400 mt-4">Active tab: {activeTab} · EQC: {eqcAllPass ? "ALL PASS" : "CHECK GAPS"} · e-GP: {egpBuilt.score}%</p>
      </div>

      <div id="print-root" className="print-root">
        <div className="print-layout" ref={printRef}>
          {renderAllPrintPages(printCtx)}
        </div>
      </div>

      <style>{`
        .print-root { display: none; }
        @media print {
          @page { size: A4; margin: 12mm; }
          html, body { background: #fff !important; height: auto !important; }
          body * { visibility: hidden !important; }
          .print-root, .print-root * { visibility: visible !important; }
          .print-root { display: block !important; position: absolute !important; top: 0; left: 0; width: 100%; height: auto !important; background: #fff; }
          .thekka-sathi > *:not(.print-root) { display: none !important; }
          .print-layout { width: 100%; background: #fff; }
          .print-page { page-break-after: always; break-after: page; width: 100%; padding: 0; margin: 0; background: #fff; color: #000; }
          .print-page:last-child { page-break-after: auto; break-after: auto; }
          .print-header { border-bottom: 2px solid #000; padding-bottom: 6mm; margin-bottom: 6mm; }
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
