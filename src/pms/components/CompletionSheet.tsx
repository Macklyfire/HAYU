import { useEffect, useState } from "react";
import { BadgeCheck, FileCheck2, FileSpreadsheet, TrendingDown, TrendingUp, Camera, GitBranch, ShieldCheck, Award, ReceiptText } from "lucide-react";
import * as XLSX from "xlsx";
import {
  type CompletionSettings,
  type FinalBillSettings,
  type IpcBill,
  type IpcBoqItem,
  computeCompletionItems,
  computeCompletionTotals,
  computeExecutiveSummary,
  computeFinalBill,
  computeVariationOrderRows,
  computeVariationOrderSummary,
  computeCompletionReportRows,
  addDaysToBsDate,
  boqSourceIds,
} from "@/lib/estimate";
import { formatNum, formatMoney, type Precision } from "@/lib/format";
import PrintHeader from "@/pms/components/PrintHeader";
import { agreementPlaceholderFor, type MunicipalityProfile } from "@/lib/municipality";
import { CompletionSignatureBlock, PrintSignatureFooter, WorkflowStamp } from "@/pms/components/SignatureBlocks";
import { pickPrintLabel } from "@/lib/printLabels";
import { STATUTORY, WARD_DEFAULTS } from "@/lib/constants";
import { useExecutionMode } from "@/pms/context/ExecutionModeContext";
import SpecDrawer, { SpecButton, type SpecItemRef } from "@/pms/components/SpecDrawer";
import type { StaffDirectory, WorkflowState } from "@/lib/auth";
import type { LetterheadSettings } from "@/lib/letterhead";
import { normalizeWardLocation } from "@/lib/projects";
import DecimalInput from "@/pms/components/DecimalInput";

type Props = {
  items: IpcBoqItem[];
  bills: IpcBill[];
  completion: CompletionSettings;
  onChangeCompletion: (patch: Partial<CompletionSettings>) => void;
  finalBill: FinalBillSettings;
  onChangeFinalBill: (patch: Partial<FinalBillSettings>) => void;
  vatableShare: number;
  precision: Precision;
  amountWords: (n: number) => string;
  /** Public Contribution % (जनसहभागिता) — user_committee mode only. */
  publicContributionPct?: number;
  /** Print header particulars (office/project) — shown only when printing. */
  printHeader?: {
    officeName?: string;
    officeAddress?: string;
    projectName?: string;
    location?: string;
    fiscalYear?: string;
    letterhead?: LetterheadSettings | null;
    /** Palika profile (Settings) — accepted for parity with RunningBill. */
    municipality?: MunicipalityProfile | null;
  };
  /** Staff directory + workflow trail for the 3-column office signature block. */
  staffDirectory?: StaffDirectory;
  workflow?: WorkflowState;
  /** Legacy editable signature fields (fallback names/designations). */
  signatures?: {
    prepared: { name: string; designation: string; date: string };
    checked: { name: string; designation: string; date: string };
    approved: { name: string; designation: string; date: string };
  };
  /** Progress photos from Tab 1 (Pre / Mid / Final) — shown on the certificate. */
  photos?: { pre: string; mid: string; final: string };
  /**
   * AOC Provisional Sum (NRs.) — used in the Variation Order totals block
   * unless the VO has its own override (completion.voProvisionalSum).
   */
  provisionalSum?: number;
  /** Configured total wards — used to normalize the print-header ward. */
  totalWards?: number;
  /** Opens the Billing & Completion Package selector (Tabs 6/7/8). */
  onPrintBillingPackage?: () => void;
};

export default function CompletionSheet({
  items,
  bills,
  completion,
  onChangeCompletion,
  finalBill,
  onChangeFinalBill,
  vatableShare,
  precision,
  amountWords,
  publicContributionPct,
  printHeader,
  staffDirectory,
  workflow,
  signatures,
  photos,
  provisionalSum,
  totalWards,
  onPrintBillingPackage,
}: Props) {
  const money = (n: number) => formatMoney(n, precision);
  const fmt = (n: number) => formatNum(n, precision);
  /* Execution mode from the provider (Index.tsx wraps the workspace). */
  const { mode: execMode, isUserCommittee, currency: cur, vatMode: hookVatMode } = useExecutionMode();
  const effectiveVatMode = hookVatMode;
  /* Mode-pure printed label bound to the hook mode (Tender = English, UC = Nepali). */
  const PL = (neText: string, enText: string) => pickPrintLabel(execMode, neText, enText);
  const safeItems = Array.isArray(items) ? items.filter((it) => !!it && typeof it === "object") : [];
  const safeBills = (Array.isArray(bills) ? bills : []).filter((b) => !!b && typeof b === "object");
  const safeCompletion = completion && typeof completion === "object" ? completion : ({} as CompletionSettings);
  const safeFinalBill = finalBill && typeof finalBill === "object" ? finalBill : ({} as FinalBillSettings);
  const rows = computeCompletionItems(safeItems, safeBills);
  const totals = computeCompletionTotals(rows);
  /* Official contract-mode panels (Variation Order + Completion Report).
     Computed unconditionally, rendered only when executionMode === 'contract'. */
  const voRows = computeVariationOrderRows({ items: safeItems, completion: safeCompletion });
  const reportRows = computeCompletionReportRows({ items: safeItems, bills: safeBills, completion: safeCompletion });
  const voExceedsCount = voRows.filter((r) => r.exceeds25).length;
  const voTotalAmount = voRows.reduce((s, r) => s + (r.variationAmount ?? 0), 0);
  const reportTotals = {
    agreementAmount: reportRows.reduce((s, r) => s + (r.agreementAmount ?? 0), 0),
    variationAmount: reportRows.reduce((s, r) => s + (r.variationAmount ?? 0), 0),
    actualAmount: reportRows.reduce((s, r) => s + (r.actualAmount ?? 0), 0),
    diffInitialAmount: reportRows.reduce((s, r) => s + (r.diffInitialAmount ?? 0), 0),
    diffVariationAmount: reportRows.reduce((s, r) => s + (r.diffVariationAmount ?? 0), 0),
  };
  /* Consolidated lines: variation entries stay keyed by the original Tab 2
     source ids. Quantity edits distribute across sources (first source takes
     the remainder) so the summed revised quantity equals the typed value;
     rate/remark edits write every source id. */
  const patchVariationQty = (item: IpcBoqItem, qty: number) => {
    const srcIds = boqSourceIds(item);
    const next = { ...(safeCompletion.variationQuantities || {}) };
    if (srcIds.length <= 1) {
      next[item.rowId] = qty;
    } else {
      const prevSum = srcIds.reduce((s, id) => s + (Number(next[id]) || 0), 0);
      const firstPrev = Number(next[srcIds[0]]) || 0;
      srcIds.forEach((id, i) => {
        next[id] = i === 0 ? firstPrev + (qty - prevSum) : Number(next[id]) || 0;
      });
    }
    onChangeCompletion({ variationQuantities: next });
  };
  const patchVariationRate = (item: IpcBoqItem, rate: number) => {
    const next = { ...(safeCompletion.variationRates || {}) };
    boqSourceIds(item).forEach((id) => {
      next[id] = rate;
    });
    onChangeCompletion({ variationRates: next });
  };
  const patchVoAbove25Rate = (item: IpcBoqItem, rate: number) => {
    const next = { ...(safeCompletion.voAbove25Rates || {}) };
    boqSourceIds(item).forEach((id) => {
      next[id] = rate;
    });
    onChangeCompletion({ voAbove25Rates: next });
  };
  const patchVariationRemark = (item: IpcBoqItem, text: string) => {
    const next = { ...(safeCompletion.variationRemarks || {}) };
    boqSourceIds(item).forEach((id) => {
      next[id] = text;
    });
    onChangeCompletion({ variationRemarks: next });
  };
  /* VO totals (अनुसूची ७.१): PS = VO override if set, else AOC Provisional Sum
     (prop — Index.tsx passes aoc.provisionalSum inline). */
  const voPsOverride = safeCompletion.voProvisionalSum;
  const voProvisionalSum = Number.isFinite(Number(voPsOverride)) && voPsOverride !== undefined && voPsOverride !== null
    ? Number(voPsOverride)
    : Number.isFinite(Number(provisionalSum)) ? Number(provisionalSum)
    : 0;
  const voSummary = computeVariationOrderSummary({ rows: voRows, provisionalSum: voProvisionalSum });
  /* Completion Report header dates — completion fields first, then latest IPC bill. */
  const lastBill = safeBills.length ? safeBills[safeBills.length - 1] : undefined;
  const reportWorkOrderDate = safeCompletion.workOrderDate || lastBill?.workOrderDate || safeCompletion.workOrderNo || "";
  const reportScheduledDate = safeCompletion.scheduledCompletionDate || lastBill?.scheduledCompletionDate || "";
  const reportTimeExtDate = safeCompletion.timeExtensionVoDate || lastBill?.timeExtensionDate || safeCompletion.variationOrderDate || "";
  const reportActualDate = safeCompletion.actualCompletionDate || lastBill?.actualCompletionDate || safeCompletion.completionDate || "";
  const agreementAmount = reportTotals.agreementAmount ?? 0;
  const variationAmount = reportTotals.variationAmount ?? 0;
  const actualAmount = reportTotals.actualAmount ?? 0;
  const pctVsInitialEstimate = agreementAmount !== 0
    ? ((actualAmount - agreementAmount) / agreementAmount) * 100 : 0;
  const pctVsRevisedEstimate = variationAmount !== 0
    ? ((actualAmount - variationAmount) / variationAmount) * 100 : 0;
  const exec = computeExecutiveSummary({ items: safeItems, bills: safeBills, vatMode: effectiveVatMode, vatableShare, executionMode: execMode, publicContributionPct: publicContributionPct ?? 0 });
    const fb = computeFinalBill({ items: safeItems, bills: safeBills, vatMode: effectiveVatMode, vatableShare, settings: safeFinalBill, executionMode: execMode, publicContributionPct: publicContributionPct ?? 0 });
  /* Two-stage sub-tabs inside Tab 8 (contract mode) — Rules 117 & 118:
     1. Work Acceptance Report (post-construction) · 2. Work Completion
     Certificate (post-DLP) · 3. Variation Order & Site Photos.
     Screen-only filter — sections are always mounted (hidden on screen via
     .tab8-screen-hidden) so @media print shows every stage together
     regardless of the active sub-tab. */
  const [subView, setSubView] = useState<"acceptance" | "certificate" | "vo">("acceptance");
  const showAcceptance = isUserCommittee || subView === "acceptance";
  const showCertificate = isUserCommittee || subView === "certificate";
  const showVo = isUserCommittee || subView === "vo";
  const showPhotos = isUserCommittee || subView === "vo";
  /* DLP tracking (Stage 1 → Stage 2): duration defaults to 365 days; the end
     date auto-calculates from the Actual Construction Completion Date. */
  const dlpDays = Number.isFinite(Number(safeCompletion.dlpDays)) && Number(safeCompletion.dlpDays) > 0
    ? Number(safeCompletion.dlpDays) : 365;
  const dlpEndDate = addDaysToBsDate(reportActualDate, dlpDays);
  const dlpStatus = safeCompletion.dlpInspectionStatus === "no-defects" || safeCompletion.dlpInspectionStatus === "rectified"
    ? safeCompletion.dlpInspectionStatus : "none";
  const retentionHeldTotal = fb.totalRetention;
  const retentionReleaseEligible = dlpStatus !== "none" && retentionHeldTotal > 0;
  /* DLP readiness (Stage 2 gate): certificate may be issued only when the
     construction completion date is recorded, the DLP end date has been
     calculated, and the DLP inspection is satisfactory. */
  const dlpReady = !!reportActualDate && !!dlpEndDate && dlpStatus !== "none";
  const dlpReadyLabel = !reportActualDate
    ? "Awaiting Actual Construction Completion Date"
    : !dlpEndDate
      ? "DLP End Date could not be calculated — check the completion date format (DD/MM/YYYY)"
      : dlpStatus === "none"
        ? "DLP in progress — inspection pending"
        : "Ready to issue — DLP concluded & inspection satisfactory";
  /** Export Variation Order + Work Completion Report sheets (.xlsx). */
  const exportVoCompletionExcel = () => {
    const wb = XLSX.utils.book_new();
    const xl = (neText: string, enText: string) => (isUserCommittee ? neText : enText);
    const voHeader1 = ["S.N.", "BOQ Item Description", "Unit", "Initial BoQ Qty (Q_boq)", "Initial Contract Rate (R_contract) (NRs.)", "Revised Qty (Q_rev)", "% Qty Change", "Qty upto +25% (NRs. @ R_contract)", "Amount (NRs.)", "VO Qty above 25% in original BoQ", "New Analyzed Rate (R_new) (NRs.)", "Amount (NRs.)", "Contract Amount After Variation (NRs.)", "Remarks"];
    const voData = voRows.map((r) => [
        r.sn, r.item?.desc || "", r.item?.unit || "", r.initialQty, r.initialRate, r.revisedQty,
        r.initialQty !== 0 ? Number((r.increasePct ?? 0).toFixed(2)) : "",
        r.upto125Qty, r.upto125Amount, r.above25Qty > 0 ? (r.above25Qty ?? 0) : "",
        r.above25Qty > 0 ? (r.above25Rate ?? 0) : "", r.above25Qty > 0 ? (r.above25Amount ?? 0) : "",
        r.variationAmount ?? 0, r.remarks,
      ]);
    const voSheet = XLSX.utils.aoa_to_sheet([
      [xl("भेरिएसन आदेश (अनुसूची ७.१) — PPMO +२५% नियम", "Variation Order (Schedule 7.1) — PPMO +25% Rule")],
      [xl("भेरिएसन आदेश नं.", "Variation Order No."), safeCompletion.variationOrderNo ?? ""],
      [xl("भेरिएसन आदेश मिति (वि.सं.)", "Variation Order Date (BS)"), safeCompletion.variationOrderDate ?? ""],
      [xl("योजना", "Project"), printHeader?.projectName ?? ""],
      [],
      voHeader1,
      ...voData,
      [],
      ["Initial Contract Amount (NRs.)", voSummary.initialContractAmount],
      ["Contract Amount After Variation (NRs.)", voSummary.variationContractAmount],
      ["Change in Amount (NRs.)", voSummary.changeInAmount],
      ["% of Change Against Contract Amount", `${fmt(voSummary.pctChangeAgainstContract)}%`],
      ["Sub-Total Civil Works (NRs.)", voSummary.subTotalCivilWorks],
      ["13% VAT (NRs.)", voSummary.vat13],
      ["Provisional Sum (NRs.)", voSummary.provisionalSum],
      ["Grand Total Including PS & VAT (NRs.)", voSummary.grandTotalIncludingPsVat],
    ]);
    voSheet["!cols"] = [{ wch: 6 }, { wch: 52 }, { wch: 10 }, { wch: 16 }, { wch: 20 }, { wch: 14 }, { wch: 12 }, { wch: 18 }, { wch: 16 }, { wch: 20 }, { wch: 20 }, { wch: 16 }, { wch: 22 }, { wch: 24 }];
    /* Live formulas (F-004): % change, +25% split and totals derive from the
       sheet's own cells, mirroring computeVariationOrderRows/Summary.
       Layout (1-based): title 1, meta 2–4, blank 5, header 6, data 7…,
       blank, then 8-row totals block (label col A, value col B). */
    {
      const firstVoRow = 7;
      const lastVoRow = firstVoRow + voData.length - 1;
      const sumStart = lastVoRow + 2; // blank row after the data block
      const rInitial = sumStart;
      const rAfterVar = sumStart + 1;
      const rChange = sumStart + 2;
      const rSubTotal = sumStart + 4;
      const rVat = sumStart + 5;
      const rGrand = sumStart + 7;
      const setVoF = (addr: string, formula: string, cached: number) => {
        const cell = voSheet[addr];
        if (cell) {
          cell.f = formula;
          cell.v = cached;
        }
      };
      voData.forEach((_, i) => {
              const r = firstVoRow + i;
              const row = voRows[i];
              if (!row) return;
              if (row.initialQty !== 0) setVoF(`G${r}`, `IF(D${r}=0,"",ROUND((F${r}-D${r})/D${r}*100,2))`, Number((row.increasePct ?? 0).toFixed(2)));
              setVoF(`H${r}`, `MIN(F${r},D${r}*1.25)`, row.upto125Qty ?? 0);
              setVoF(`I${r}`, `ROUND(H${r}*E${r},2)`, row.upto125Amount ?? 0);
              if ((row.above25Qty ?? 0) > 0) {
                setVoF(`J${r}`, `MAX(0,F${r}-D${r}*1.25)`, row.above25Qty ?? 0);
                setVoF(`L${r}`, `ROUND(J${r}*K${r},2)`, row.above25Amount ?? 0);
              }
              setVoF(`M${r}`, `ROUND(SUM(I${r},L${r}),2)`, row.variationAmount ?? 0);
            });
      if (voData.length > 0) {
        setVoF(`B${rInitial}`, `SUMPRODUCT(D${firstVoRow}:D${lastVoRow},E${firstVoRow}:E${lastVoRow})`, voSummary.initialContractAmount);
        setVoF(`B${rAfterVar}`, `SUM(M${firstVoRow}:M${lastVoRow})`, voSummary.variationContractAmount);
        setVoF(`B${rChange}`, `B${rAfterVar}-B${rInitial}`, voSummary.changeInAmount);
        setVoF(`B${rSubTotal}`, `B${rAfterVar}`, voSummary.subTotalCivilWorks);
        setVoF(`B${rVat}`, `ROUND(B${rSubTotal}*${STATUTORY.VAT_PCT / 100},2)`, voSummary.vat13);
        setVoF(`B${rGrand}`, `B${rSubTotal}+B${rVat}+B${rGrand - 1}`, voSummary.grandTotalIncludingPsVat);
      }
    }
    XLSX.utils.book_append_sheet(wb, voSheet, "Variation Order");
    const repHeader1 = [xl("क्र.सं.", "SN"), xl("कार्य विवरण", "Description of Work"), xl("एकाइ", "Unit"), xl("सम्झौता बमोजिम — परिमाण", "As per Agreement — Qty"), xl("दर (रु.)", "Rate (NRs.)"), xl("रकम (रु.)", "Amount (NRs.)"), xl("भेरिएसन बमोजिम — परिमाण", "As per Variation — Qty"), xl("दर (रु.)", "Rate (NRs.)"), xl("रकम (रु.)", "Amount (NRs.)"), xl("खुद भएको काम — परिमाण", "Actual Work Done — Qty"), xl("दर (रु.)", "Rate (NRs.)"), xl("रकम (रु.)", "Amount (NRs.)"), xl("फरक (प्रारम्भिक विरुद्ध वास्तविक) — परिमाण", "Difference (Initial vs Actual) — Qty"), xl("रकम (रु.)", "Amount (NRs.)"), xl("फरक (भेरिएसन विरुद्ध वास्तविक) — परिमाण", "Difference (Variation vs Actual) — Qty"), xl("रकम (रु.)", "Amount (NRs.)")];
    const repData = reportRows.map((r) => [
          r.sn, r.item?.desc ?? "", r.item?.unit ?? "",
          r.agreementQty ?? 0, r.agreementRate ?? 0, r.agreementAmount ?? 0,
          r.variationQty ?? 0, r.variationRate ?? 0, r.variationAmount ?? 0,
          r.actualQty ?? 0, r.actualRate ?? 0, r.actualAmount ?? 0,
          r.diffInitialQty ?? 0, r.diffInitialAmount ?? 0,
          r.diffVariationQty ?? 0, r.diffVariationAmount ?? 0,
        ]);
    const repSheet = XLSX.utils.aoa_to_sheet([
      [xl("कार्य स्वीकार प्रतिवेदन — चरण १: निर्माण पछि (नियम ११७)", "Work Acceptance Report — Stage 1: Post Construction (Rule 117)")],
      [xl("प्रतिवेदन मिति (वि.सं.)", "Report Date (BS)"), safeCompletion.reportDate ?? ""],
      [xl("प्रारम्भिक अनुमानित लागत (रु.)", "Initial Estimated Cost (NRs.)"), reportTotals.agreementAmount],
      [xl("वास्तविक खर्च (रु.)", "Actual Expenditure (NRs.)"), reportTotals.actualAmount],
      [xl("% फरक (प्रारम्भिक अनुमान विरुद्ध)", "% Variation vs Initial Estimate"), `${fmt(pctVsInitialEstimate)}%`],
      [xl("% फरक (संशोधित अनुमान विरुद्ध)", "% Variation vs Revised Estimate"), `${fmt(pctVsRevisedEstimate)}%`],
      [xl("कार्य आदेश मिति (वि.सं.)", "Work Order Date (BS)"), reportWorkOrderDate],
      [xl("सम्पन्न गर्नुपर्ने मिति (वि.सं.)", "Scheduled Completion Date (BS)"), reportScheduledDate],
      [xl("म्याद थप/भेरिएसन मिति (वि.सं.)", "Time Extension/VO Date (BS)"), reportTimeExtDate],
      [xl("काम सम्पन्न भएको मिति (वि.सं.)", "Actual Construction Completion Date (BS)"), reportActualDate],
      [xl("त्रुटि सच्याउने अवधि (दिन)", "Defect Liability Period (days)"), dlpDays],
      [xl("DLP सकिने मिति (वि.सं.)", "DLP End Date (BS)"), dlpEndDate],
      [xl("घटी / बढीको पुस्ट्याइँ", "Justification for Variation / Savings"), safeCompletion.justificationVariation ?? ""],
      [],
      repHeader1,
      ...repData,
      ["", "TOTAL", "", "", "", reportTotals.agreementAmount, "", "", reportTotals.variationAmount, "", "", reportTotals.actualAmount, "", reportTotals.diffInitialAmount, "", reportTotals.diffVariationAmount],
    ]);
    repSheet["!cols"] = [{ wch: 6 }, { wch: 52 }, { wch: 10 }, { wch: 16 }, { wch: 14 }, { wch: 16 }, { wch: 16 }, { wch: 14 }, { wch: 16 }, { wch: 16 }, { wch: 14 }, { wch: 16 }, { wch: 16 }, { wch: 16 }, { wch: 16 }, { wch: 16 }];
        /* Live formulas (F-004): amount columns = qty × rate from the sheet's
       own cells; difference columns = actual − initial / variation.
       Layout (1-based): title 1, meta 2–14, blank 15, header 16,
       data 17…, TOTAL last row. Cached values keep the file readable
       before recalc. */
    {
      const firstRepRow = 17;
      const lastRepRow = firstRepRow + repData.length - 1;
      const totalRepRow = lastRepRow + 1;
      const setF = (addr: string, formula: string, cached: number) => {
        const cell = repSheet[addr];
        if (cell) {
          cell.f = formula;
          cell.v = cached;
        }
      };
      repData.forEach((_, i) => {
              const r = firstRepRow + i;
              const row = reportRows[i];
              if (!row) return;
              setF(`F${r}`, `ROUND(D${r}*E${r},2)`, row.agreementAmount ?? 0);
              setF(`I${r}`, `ROUND(G${r}*H${r},2)`, row.variationAmount ?? 0);
              setF(`L${r}`, `ROUND(J${r}*K${r},2)`, row.actualAmount ?? 0);
              setF(`M${r}`, `J${r}-D${r}`, row.diffInitialQty ?? 0);
              setF(`N${r}`, `L${r}-F${r}`, row.diffInitialAmount ?? 0);
              setF(`O${r}`, `J${r}-G${r}`, row.diffVariationQty ?? 0);
              setF(`P${r}`, `L${r}-I${r}`, row.diffVariationAmount ?? 0);
            });
      if (repData.length > 0) {
        setF(`F${totalRepRow}`, `SUM(F${firstRepRow}:F${lastRepRow})`, reportTotals.agreementAmount);
        setF(`I${totalRepRow}`, `SUM(I${firstRepRow}:I${lastRepRow})`, reportTotals.variationAmount);
        setF(`L${totalRepRow}`, `SUM(L${firstRepRow}:L${lastRepRow})`, reportTotals.actualAmount);
        setF(`N${totalRepRow}`, `SUM(N${firstRepRow}:N${lastRepRow})`, reportTotals.diffInitialAmount);
        setF(`P${totalRepRow}`, `SUM(P${firstRepRow}:P${lastRepRow})`, reportTotals.diffVariationAmount);
      }
    }
XLSX.utils.book_append_sheet(wb, repSheet, "Work Acceptance Report");
    /* Stage 2 sheet — Work Completion Certificate (post-DLP, Rule 118). */
    const certSheet = XLSX.utils.aoa_to_sheet([
      [xl("कार्य सम्पन्न प्रमाणपत्र — चरण २: DLP पछि (नियम ११८)", "Work Completion Certificate — Stage 2: Post DLP (Rule 118)")],
      [xl("योजना", "Project"), printHeader?.projectName ?? ""],
      ["Contractor / Firm", safeCompletion.contractorName ?? ""],
      ["Agreement No.", safeCompletion.agreementNo ?? ""],
      ["Construction Completion Date (BS)", reportActualDate],
      ["DLP Duration (days)", dlpDays],
      ["DLP Expiry Date (BS)", dlpEndDate],
      ["DLP Inspection Status", dlpStatus === "no-defects" ? "No Defects Found" : dlpStatus === "rectified" ? "Defects Rectified" : "Not Inspected"],
      ["DLP Inspection Date (BS)", safeCompletion.dlpInspectionDate ?? ""],
      ["DLP Inspection Remarks", safeCompletion.dlpInspectionRemarks ?? ""],
      ["Retention Money Held across Running Bills (5%) (NRs.)", retentionHeldTotal],
      ["Retention Money Release Eligibility", retentionReleaseEligible ? "Eligible for release after DLP" : "Not yet eligible"],
      [],
      ["The Defect Liability Period has successfully concluded as per the Public Procurement Rules, and the work is certified as finally completed."],
    ]);
    certSheet["!cols"] = [{ wch: 52 }, { wch: 44 }];
    XLSX.utils.book_append_sheet(wb, certSheet, "Work Completion Certificate");
    const safeName = (printHeader?.projectName || "project").replace(/[^\w-]+/g, "-").replace(/^-+|-+$/g, "") || "project";
    XLSX.writeFile(wb, `Variation-Order-Completion-${safeName}.xlsx`);
  };
  const num = (v: string): number => {
    const n = Number(String(v).replace(/,/g, ""));
    return Number.isFinite(n) ? n : 0;
  };
  const signed = (n: number) => `${n > 0 ? "+" : ""}${fmt(n)}`;
  const signedMoney = (n: number) => `${n > 0 ? "+" : ""}${money(n)}`;
  const [specItem, setSpecItem] = useState<SpecItemRef | null>(null);
  /* Re-read the AOC Provisional Sum stamp once Index has mounted (first-load timing). */
  const [, setPsTick] = useState(0);
  useEffect(() => { setPsTick((t) => t + 1); }, []);

  return (
    <div className="suite-panel print-area" data-print-area="completion">
      {staffDirectory && (
        <PrintSignatureFooter
          kind="completion"
          directory={staffDirectory}
          workflow={workflow}
          signatures={signatures}
          officeName={printHeader?.officeName}
          officeAddress={printHeader?.officeAddress}
          municipality={printHeader?.municipality}
          approvalDate={workflow?.approvedBy?.date}
          executionMode={execMode}
        />
      )}
      {printHeader && (
        <PrintHeader
          officeName={printHeader.officeName}
          projectName={printHeader.projectName}
          location={normalizeWardLocation(printHeader.location, totalWards ?? WARD_DEFAULTS.DEFAULT)}
          totalWards={totalWards}
          fiscalYear={printHeader.fiscalYear}
          completion={completion}
          letterhead={printHeader.letterhead}
          municipality={printHeader.municipality}
        />
      )}
      <div className="panel-heading">
        <div>
          <div className="section-eyebrow">{isUserCommittee ? "मोड्युल ८ · कार्य सम्पन्न र सारांश" : "MODULE 8 · COMPLETION & SUMMARY"}</div>
          <h2>{isUserCommittee ? "कार्य सम्पन्न र सारांश" : "Work Completion & Summary"}</h2>
          <p>{isUserCommittee ? "सम्झौता र कार्यान्वयन बीचको भिन्नता विवरण, कार्य सम्पन्न प्रमाणपत्र शीर्षक र मुख्य कार्यकारी सारांश।" : "Agreement vs as-executed variation statement, completion certificate header and the master executive summary. All amounts value at the Contractor Quoted Rates."}</p>
        </div>
        {onPrintBillingPackage && (
          <div className="heading-actions print:hidden">
            <button
              type="button"
              className="btn btn-primary print:hidden"
              onClick={onPrintBillingPackage}
              title={isUserCommittee ? "बिलिङ र सम्पन्न प्याकेज A4 मा एकै क्लिकमा प्रिन्ट गर्नुहोस्" : "Print the complete billing & completion package (Tabs 6/7/8) on A4 in one click"}
            >
              <ReceiptText size={15} /> {isUserCommittee ? "बिलिङ र सम्पन्न प्याकेज प्रिन्ट" : "Print Billing / Completion Package"}
            </button>
          </div>
        )}
      </div>

      {/* Completion certificate header */}
      <div className="report-section print-section">
        <div className="report-title">
          <div>
            <span className="report-letter print:hidden">
              <BadgeCheck size={14} />
            </span>
            <div>
              <h3>
                <input
                  className="completion-title-input"
                  value={safeCompletion.certificateTitle ?? ""}
                  onChange={(e) => onChangeCompletion({ certificateTitle: e.target.value })}
                  aria-label={isUserCommittee ? "कार्य सम्पन्न प्रमाणपत्र शीर्षक" : "Work completion certificate title"}
                />
              </h3>
              <p className="print:hidden">{isUserCommittee ? "सम्पादन योग्य प्रमाणपत्र शीर्षक — सम्पन्न विवरणको माथि छापिन्छ।" : "Editable certificate header — printed at the top of the completion sheet."}</p>
            </div>
          </div>
        </div>
        <div className="completion-fields">
          <label className="field wide">
            <span>{isUserCommittee ? "उपभोक्ता समितिको नाम" : "Name of Contractor / Construction Firm"}</span>
            <input value={safeCompletion.contractorName ?? ""} onChange={(e) => onChangeCompletion({ contractorName: e.target.value })} placeholder={isUserCommittee ? "उपभोक्ता समितिको नाम" : "Contractor / firm name"} />
          </label>
          <label className="field">
            <span>{isUserCommittee ? "सम्झौता नं." : "Contract / Agreement No."}</span>
            <input value={safeCompletion.agreementNo ?? ""} onChange={(e) => onChangeCompletion({ agreementNo: e.target.value })} placeholder={agreementPlaceholderFor(printHeader?.municipality)} />
          </label>
          <label className="field">
            <span>{isUserCommittee ? "सम्झौता मिति" : "Agreement Date"}</span>
            <input value={safeCompletion.agreementDate ?? ""} onChange={(e) => onChangeCompletion({ agreementDate: e.target.value })} placeholder="DD/MM/YYYY" />
          </label>
          <label className="field">
            <span>{isUserCommittee ? "कार्य आदेश नं." : "Work Order No."}</span>
            <input value={safeCompletion.workOrderNo ?? ""} onChange={(e) => onChangeCompletion({ workOrderNo: e.target.value })} placeholder={isUserCommittee ? "कार्य आदेश सन्दर्भ" : "Work order reference"} />
          </label>
          <label className="field">
            <span>{isUserCommittee ? "सम्पन्न मिति" : "Completion Date"}</span>
            <input value={safeCompletion.completionDate ?? ""} onChange={(e) => onChangeCompletion({ completionDate: e.target.value })} placeholder="DD/MM/YYYY" />
          </label>
          <label className="field wide">
            <span>{isUserCommittee ? "कैफियत" : "Remarks"}</span>
            <input value={safeCompletion.remarks ?? ""} onChange={(e) => onChangeCompletion({ remarks: e.target.value })} placeholder={isUserCommittee ? "सम्पन्न कैफियत…" : "Completion remarks…"} />
          </label>
        </div>
      </div>

      {/* Tab 8 two-stage sub-tab switcher (contract mode, screen only — print shows all stages) */}
      {!isUserCommittee && (
        <div className="tab8-subview-toggle print:hidden" role="tablist" aria-label="Work Acceptance and Completion stages">
          <button type="button" role="tab" aria-selected={subView === "acceptance"} className={subView === "acceptance" ? "tab8-subview-btn active" : "tab8-subview-btn"} onClick={() => setSubView("acceptance")}>
            <BadgeCheck size={14} /> 1. Work Acceptance Report (कार्य स्वीकार प्रतिवेदन - Post Construction)
          </button>
          <button type="button" role="tab" aria-selected={subView === "certificate"} className={subView === "certificate" ? "tab8-subview-btn active" : "tab8-subview-btn"} onClick={() => setSubView("certificate")}>
            <Award size={14} /> 2. Work Completion Certificate (कार्य सम्पन्न प्रमाणपत्र - Post DLP)
          </button>
          <button type="button" role="tab" aria-selected={subView === "vo"} className={subView === "vo" ? "tab8-subview-btn active" : "tab8-subview-btn"} onClick={() => setSubView("vo")}>
            <GitBranch size={14} /> 3. Variation Order (अनुसूची ७.१) &amp; Site Photos
          </button>
          <button type="button" className="btn btn-outline tab8-export-btn" onClick={exportVoCompletionExcel} title="Export Variation Order, Work Acceptance Report and Work Completion Certificate sheets (.xlsx)">
            <FileSpreadsheet size={15} /> Export VO &amp; Completion (.xlsx)
          </button>
        </div>
      )}

      {/* Official Variation Order (अनुसूची ७.१) — PPMO +25% rule (contract mode only) */}
      {!isUserCommittee && (
        <div className={`report-section print-section ${showVo ? "" : "tab8-screen-hidden"}`}>
          <div className="report-title">
            <div>
              <span className="report-letter print:hidden">
                <GitBranch size={14} />
              </span>
              <div>
                <h3>{isUserCommittee ? "भेरिएसन अर्डर (अनुसूची ७.१)" : "Variation Order (अनुसूची ७.१)"}</h3>
                <p className="print:hidden">
                  {isUserCommittee
                    ? "PPMO +२५% नियम: BOQ को १२५% सम्मको परिमाण प्रारम्भिक सम्झौता दरमा; १२५% भन्दा बढी परिमाण नयाँ विश्लेषित दरमा छुट्टै पङ्क्तिमा विभाजन हुन्छ।"
                    : "PPMO +25% rule: quantity up to 125% of BoQ uses the Initial Contract Rate; quantity above 125% splits into a separate line at the New Analyzed Rate."}
                </p>
              </div>
            </div>
            <span className="row-count print:hidden">{voRows.length} {isUserCommittee ? "आइटमहरू" : "items"}</span>
          </div>
          <div className="completion-fields vo-meta-fields">
            <label className="field">
              <span>{isUserCommittee ? "भेरिएसन अर्डर नं." : "Variation Order No."}</span>
              <input value={safeCompletion.variationOrderNo ?? ""} onChange={(e) => onChangeCompletion({ variationOrderNo: e.target.value })} placeholder={isUserCommittee ? "उदा. VO-1" : "e.g. VO-1"} />
            </label>
            <label className="field">
              <span>{isUserCommittee ? "भेरिएसन अर्डर मिति (वि.सं.)" : "Variation Order Date (BS)"}</span>
              <input value={safeCompletion.variationOrderDate ?? ""} onChange={(e) => onChangeCompletion({ variationOrderDate: e.target.value })} placeholder="DD/MM/YYYY" />
            </label>
          </div>
          {voExceedsCount > 0 && (
            <div className="vo-alert" role="alert">
              {isUserCommittee
                ? <><b>{voExceedsCount} आइटम{voExceedsCount === 1 ? "" : "हरू"}</b> BOQ परिमाणको +२५% भन्दा बढी छन् — १२५% भन्दा बढी परिमाण तल नयाँ विश्लेषित दरमा विभाजन गरिएको छ (PPMO नियम)।</>
                : <><b>{voExceedsCount} item{voExceedsCount === 1 ? "" : "s"}</b> exceed +25% of the BoQ quantity — the quantity above 125% is split below at the New Analyzed Rate (PPMO rule).</>}
            </div>
          )}
          <div className="table-wrap">
            <table className="report-table variation-order-table">
              <thead>
                <tr>
                  <th>{PL("क्र.सं.", "S.N.")}</th>
                  <th>{PL("BOQ आइटम विवरण", "BOQ Item Description")}</th>
                  <th>{PL("एकाइ", "Unit")}</th>
                  <th className="num">{PL("प्रारम्भिक BOQ परिमाण", "Initial BoQ Qty")}</th>
                  <th className="num">{PL(`प्रारम्भिक सम्झौता दर (${cur})`, `Initial Contract Rate (${cur})`)}</th>
                  <th className="num">{PL("संशोधित परिमाण", "Revised Qty")}</th>
                  <th className="num">{PL("% वृद्धि", "% Increase")}</th>
                  <th className="num">{PL("+२५% सम्मको परिमाण (प्रारम्भिक दरमा)", "Qty upto +25% @ Initial Rate")}</th>
                  <th className="num">{PL(`रकम (${cur})`, `Amount (${cur})`)}</th>
                  <th className="num">{PL("मूल BOQ मा +२५% भन्दा बढी VO परिमाण", "VO Qty above 25% in original BoQ")}</th>
                  <th className="num">{PL(`नयाँ विश्लेषित दर (R_new) (${cur})`, `New Analyzed Rate (R_new) (${cur})`)}</th>
                  <th className="num">{PL(`रकम (${cur})`, `Amount (${cur})`)}</th>
                  <th className="num">{PL(`भेरिएसन पछिको सम्झौता रकम (${cur})`, `Contract Amount After Variation (${cur})`)}</th>
                  <th>{PL("कैफियत", "Remarks")}</th>
                </tr>
              </thead>
              <tbody>
                {voRows.map((r) => (
                                  <tr key={r.item?.rowId ?? r.sn} className={r.exceeds25 ? "var-excess-row" : ""}>
                                    <td>{r.sn}</td>
                                    <td>
                                      {r.item?.desc ?? ""}
                                      {r.exceeds25 && (
                                        <span className="var-badge var-excess">
                                          <TrendingUp size={11} /> Above +25% — split applied
                                        </span>
                                      )}
                                    </td>
                                    <td>{r.item?.unit ?? ""}</td>
                                    <td className="num">{fmt(r.initialQty ?? 0)}</td>
                                    <td className="num">{money(r.initialRate ?? 0)}</td>
                                    <td className="num">
                                      <DecimalInput
                                                              className="measure-input xl-cell vo-qty-input print:hidden"
                                                              value={r.revisedQty ?? 0}
                                                              placeholder={fmt(r.initialQty ?? 0)}
                                                              title={isUserCommittee ? "संशोधित परिमाण — खाली = प्रारम्भिक BOQ परिमाण" : "Revised quantity — blank = initial BoQ quantity"}
                                                              onChange={(n) => patchVariationQty(r as unknown as IpcBoqItem, n)}
                                                              aria-label={isUserCommittee ? `संशोधित परिमाण: ${r.item?.desc ?? ""}` : `Revised quantity for ${r.item?.desc ?? ""}`}
                                                            />
                                      <span className="vo-qty-print">{fmt(r.revisedQty ?? 0)}</span>
                                    </td>
                                    <td className={`num ${(r.increasePct ?? 0) > 25 ? "var-excess-text" : ""}`}>{(r.initialQty ?? 0) !== 0 ? `${signed(r.increasePct ?? 0)}%` : "—"}</td>
                                    <td className="num">{fmt(r.upto125Qty ?? 0)}</td>
                                    <td className="num">{money(r.upto125Amount ?? 0)}</td>
                                    <td className={`num strong ${r.exceeds25 ? "var-excess-text" : ""}`}>{(r.above25Qty ?? 0) > 0 ? fmt(r.above25Qty ?? 0) : "—"}</td>
                                    <td className="num">
                                      {(r.above25Qty ?? 0) > 0 ? (
                                        <>
                                          <DecimalInput
                                                                      className="measure-input xl-cell vo-rate-input print:hidden"
                                                                      value={r.above25Rate ?? 0}
                                                                      placeholder="—"
                                                                      title={isUserCommittee ? "BOQ को १२५% भन्दा बढी परिमाणको लागि नयाँ विश्लेषित दर" : "New Analyzed Rate for the quantity above 125% of BoQ"}
                                                                      onChange={(n) => patchVoAbove25Rate(r as unknown as IpcBoqItem, n)}
                                                                      aria-label={isUserCommittee ? `नयाँ विश्लेषित दर: ${r.item?.desc ?? ""}` : `New analyzed rate for ${r.item?.desc ?? ""}`}
                                                                    />
                                          <span className="vo-rate-print">{money(r.above25Rate ?? 0)}</span>
                                        </>
                                      ) : (
                                        "—"
                                      )}
                                    </td>
                                    <td className="num">{(r.above25Qty ?? 0) > 0 ? money(r.above25Amount ?? 0) : "—"}</td>
                                    <td className="num strong">{money(r.variationAmount ?? 0)}</td>
                    <td>
                                          <input
                                            className="measure-input xl-cell vo-remarks-input print:hidden"
                                            value={r.remarks}
                                            placeholder="Remarks…"
                                            onFocus={(e) => e.currentTarget.select()}
                                            onChange={(e) => patchVariationRemark(r as unknown as IpcBoqItem, e.target.value)}
                                                                                        aria-label={`Variation remarks for ${r.item?.desc ?? ""}`}
                                          />
                                          <span className="vo-remarks-print">{r.remarks}</span>
                                        </td>
                  </tr>
                ))}
                {!voRows.length && (
                  <tr>
                    <td colSpan={14} className="muted-cell">
                      {isUserCommittee ? "पहिले BOQ आइटमहरू थप्नुहोस् — संशोधित परिमाण प्रारम्भिक BOQ परिमाणमा स्वतः आउँछ।" : "Add BOQ items first — revised quantities default to the initial BoQ quantities."}
                    </td>
                  </tr>
                )}
              {/* Total in <tbody> (not <tfoot>) so it prints exactly ONCE
                  at the very bottom — a <tfoot> repeats on every page. */}
              <tr>
                <td colSpan={12}>{isUserCommittee ? "कुल भेरिएसन रकम" : "TOTAL VARIATION AMOUNT"}</td>
                <td className="num strong">{money(voTotalAmount)}</td>
                <td></td>
              </tr>
              </tbody>
            </table>
          </div>
          {/* VO totals block: change vs contract + VAT/PS grand total */}
          <div className="vo-summary-card">
            <div className="vo-summary-line">
              <span>{PL("प्रारम्भिक सम्झौता रकम", "Initial Contract Amount")}</span>
              <b>{cur} {money(voSummary.initialContractAmount)}</b>
            </div>
            <div className="vo-summary-line">
              <span>{PL("भेरिएसन पछिको सम्झौता रकम", "Contract Amount After Variation")}</span>
              <b>{cur} {money(voSummary.variationContractAmount)}</b>
            </div>
            <div className={`vo-summary-line ${voSummary.changeInAmount > 0 ? "var-excess-text" : voSummary.changeInAmount < 0 ? "var-saving-text" : ""}`}>
              <span>{PL("रकममा परिवर्तन", "Change in Amount")}</span>
              <b>{cur} {signedMoney(voSummary.changeInAmount)}</b>
            </div>
            <div className={`vo-summary-line ${voSummary.pctChangeAgainstContract > 0 ? "var-excess-text" : voSummary.pctChangeAgainstContract < 0 ? "var-saving-text" : ""}`}>
              <span>{PL("सम्झौता रकमको % परिवर्तन", "% of Change Against Contract Amount")}</span>
              <b>{signed(voSummary.pctChangeAgainstContract)}%</b>
            </div>
            <div className="vo-summary-line vo-summary-subtotal">
              <span>{PL("सिभिल कार्य उपजम्मा", "Sub-Total Civil Works")}</span>
              <b>{cur} {money(voSummary.subTotalCivilWorks)}</b>
            </div>
            <div className="vo-summary-line">
              <span>{PL("१३% VAT", "13% VAT")}</span>
              <b>{cur} {money(voSummary.vat13)}</b>
            </div>
            <div className="vo-summary-line">
              <span>{PL("प्रोभिजनल रकम", "Provisional Sum")}</span>
              <span className="vo-ps-edit print:hidden">
                <DecimalInput
                  className="measure-input xl-cell vo-ps-input"
                  value={voProvisionalSum || 0}
                  placeholder="0"
                  title={isUserCommittee ? "प्रोभिजनल रकम — AoC प्रोभिजनल रकम पूर्वनिर्धारित; यो भेरिएसन अर्डरको लागि सम्पादन गर्नुहोस्" : "Provisional Sum — defaults to the AOC Provisional Sum; edit to override for this VO"}
                  onChange={(n) => onChangeCompletion({ voProvisionalSum: n })}
                  aria-label={isUserCommittee ? "भेरिएसन अर्डर कुलको लागि प्रोभिजनल रकम" : "Provisional Sum for Variation Order totals"}
                />
                <span>{isUserCommittee ? "रु." : "NRs."}</span>
              </span>
              <b className="vo-ps-print">{cur} {money(voSummary.provisionalSum)}</b>
            </div>
            <div className="vo-summary-grand">
              <span>{PL("प्रोभिजनल रकम र VAT सहित कुल जम्मा", "Grand Total Including PS & VAT")}</span>
              <b>{cur} {money(voSummary.grandTotalIncludingPsVat)}</b>
            </div>
            <div className="vo-summary-words">
              <span>{PL("शब्दमा रकम", "Amount in words")}</span>
              <b>{amountWords(voSummary.grandTotalIncludingPsVat)}</b>
            </div>
          </div>
          <div className="variation-legend print:hidden">
            <span className="var-badge var-excess">
              <TrendingUp size={11} /> {isUserCommittee ? "संशोधित परिमाण > BOQ को १२५% — बढी भाग नयाँ विश्लेषित दरमा विभाजन" : "Revised Qty > 125% of BoQ — excess split at New Analyzed Rate"}
            </span>
            <span>{isUserCommittee ? "स्वीकृत भेरिएसन दर (सम्पन्न प्रतिवेदनको लागि) प्रारम्भिक सम्झौता दर पूर्वनिर्धारित छ — तलको प्रतिवेदनमा सम्पादन गर्नुहोस्।" : "Approved variation rate (for the Completion Report) defaults to the Initial Contract Rate — edit it in the report below."}</span>
          </div>
        </div>
      )}

      {/* Stage 1 — Work Acceptance Report (कार्य स्वीकार प्रतिवेदन), Rule 117:
          issued immediately after construction finishes (contract mode only) */}
      {!isUserCommittee && (
        <div className={`report-section print-section ${showAcceptance ? "" : "tab8-screen-hidden"}`}>
          <div className="report-title">
            <div>
              <span className="report-letter print:hidden">
                <BadgeCheck size={14} />
              </span>
              <div>
                <h3>Work Acceptance Report (कार्य स्वीकार प्रतिवेदन)</h3>
                <p className="print:hidden">
                  Stage 1 (Rule 117) — issued immediately after construction finishes. As per Agreement vs As per Variation vs Actual Work Done, with both differences and % variation.
                </p>
              </div>
            </div>
            <span className="row-count print:hidden">{reportRows.length} items</span>
          </div>
          {/* Header Summary — Demo Rural Municipality completion format */}
          <div className="completion-report-summary">
            <div className="completion-report-summary-grid">
              <div className="completion-report-stat">
                <span>{PL("प्रारम्भिक अनुमानित लागत", "Initial Estimated Cost")}</span>
                <b>{cur} {money(reportTotals.agreementAmount)}</b>
              </div>
              <div className="completion-report-stat">
                <span>{PL("वास्तविक खर्च", "Actual Expenditure")}</span>
                <b>{cur} {money(reportTotals.actualAmount)}</b>
              </div>
              <div className={`completion-report-stat ${pctVsInitialEstimate > 0 ? "var-excess-text" : pctVsInitialEstimate < 0 ? "var-saving-text" : ""}`}>
                <span>{PL("% फरक (प्रारम्भिक अनुमान विरुद्ध)", "% Variation vs Initial Estimate")}</span>
                <b>{signed(pctVsInitialEstimate)}%</b>
              </div>
              <div className={`completion-report-stat ${pctVsRevisedEstimate > 0 ? "var-excess-text" : pctVsRevisedEstimate < 0 ? "var-saving-text" : ""}`}>
                <span>{PL("% फरक (संशोधित अनुमान विरुद्ध)", "% Variation vs Revised Estimate")}</span>
                <b>{signed(pctVsRevisedEstimate)}%</b>
              </div>
            </div>
            <div className="completion-fields completion-report-dates">
              <label className="field">
                <span>{PL("प्रतिवेदन मिति", "Report Date")}</span>
                <input value={safeCompletion.reportDate ?? ""} onChange={(e) => onChangeCompletion({ reportDate: e.target.value })} placeholder="DD/MM/YYYY" />
              </label>
              <label className="field">
                <span>{PL("कार्य आदेश मिति", "Work Order Date")}</span>
                <input value={reportWorkOrderDate} onChange={(e) => onChangeCompletion({ workOrderDate: e.target.value })} placeholder="DD/MM/YYYY" />
              </label>
              <label className="field">
                <span>{PL("सम्पन्न गर्नुपर्ने मिति", "Scheduled Completion Date")}</span>
                <input value={reportScheduledDate} onChange={(e) => onChangeCompletion({ scheduledCompletionDate: e.target.value })} placeholder="DD/MM/YYYY" />
              </label>
              <label className="field">
                <span>{PL("म्याद थप/भेरिएसन मिति", "Time Extension / VO Date")}</span>
                <input value={reportTimeExtDate} onChange={(e) => onChangeCompletion({ timeExtensionVoDate: e.target.value })} placeholder="DD/MM/YYYY" />
              </label>
              <label className="field">
                <span>{PL("काम सम्पन्न भएको मिति", "Actual Construction Completion Date")}</span>
                <input value={reportActualDate} onChange={(e) => onChangeCompletion({ actualCompletionDate: e.target.value })} placeholder="DD/MM/YYYY" />
              </label>
            </div>
            {/* DLP Tracking Box — Stage 1 hands over to Stage 2 after the DLP ends */}
            <div className="dlp-tracking-box">
              <div className="dlp-tracking-title">
                <ShieldCheck size={15} />
                <span>{PL("त्रुटि सच्याउने अवधि ट्र्याकिङ", "Defect Liability Period Tracking")}</span>
              </div>
              <div className="dlp-tracking-grid">
                <label className="field">
                  <span>{PL("त्रुटि सच्याउने अवधि (पूर्वनिर्धारित ३६५ दिन)", "Defect Liability Period (default 365 days)")}</span>
                  <DecimalInput
                    value={dlpDays || 0}
                    placeholder="365"
                    title={isUserCommittee ? "DLP अवधि दिनमा — पूर्वनिर्धारित ३६५" : "DLP duration in days — default 365"}
                    onChange={(n) => onChangeCompletion({ dlpDays: n })}
                  />
                </label>
                <div className="dlp-end-field">
                  <span>{PL("DLP सकिने मिति", "DLP End Date")}</span>
                  <b>{dlpEndDate || "—"}</b>
                  <small className="print:hidden">{PL("काम सम्पन्न भएको मिति + DLP दिनबाट स्वतः गणना", "Auto-calculated from Actual Construction Completion Date + DLP days")}</small>
                </div>
              </div>
            </div>
            <label className="field completion-report-justification">
              <span>{PL("घटी / बढीको पुस्ट्याइँ", "Justification for Variation / Savings")}</span>
              <textarea
                value={safeCompletion.justificationVariation ?? ""}
                onChange={(e) => onChangeCompletion({ justificationVariation: e.target.value })}
                placeholder={PL("घटी / बढीको कारण र पुस्ट्याइँ यहाँ लेख्नुहोस्…", "Reason and justification for excess / saving…")}
                rows={3}
              />
            </label>
          </div>
          <div className="table-wrap">
            <table className="report-table completion-report-table">
              <thead>
                <tr>
                  <th rowSpan={2}>{PL("क्र.सं.", "SN")}</th>
                  <th rowSpan={2}>{PL("कार्य विवरण", "Description of Work")}</th>
                  <th rowSpan={2}>{PL("एकाइ", "Unit")}</th>
                  <th colSpan={3}>{PL("सम्झौता बमोजिम", "As per Agreement")}</th>
                  <th colSpan={3}>{PL("भेरिएसन बमोजिम", "As per Variation")}</th>
                  <th colSpan={3}>{PL("खुद भएको काम", "Actual Work Done")}</th>
                  <th colSpan={2}>{PL("फरक (प्रारम्भिक विरुद्ध वास्तविक)", "Difference (Initial vs Actual)")}</th>
                  <th colSpan={2}>{PL("फरक (भेरिएसन विरुद्ध वास्तविक)", "Difference (Variation vs Actual)")}</th>
                  <th rowSpan={2}>{PL("% फरक (सम्झौता विरुद्ध)", "% Variation (vs Agreement)")}</th>
                  <th rowSpan={2}>{PL("% फरक (भेरिएसन विरुद्ध)", "% Variation (vs Variation)")}</th>
                </tr>
                <tr>
                  <th className="num">{PL("परिमाण", "Qty")}</th>
                  <th className="num">{PL(`दर (${cur})`, `Rate (${cur})`)}</th>
                  <th className="num">{PL(`रकम (${cur})`, `Amount (${cur})`)}</th>
                  <th className="num">{PL("परिमाण", "Qty")}</th>
                  <th className="num">{PL(`दर (${cur})`, `Rate (${cur})`)}</th>
                  <th className="num">{PL(`रकम (${cur})`, `Amount (${cur})`)}</th>
                  <th className="num">{PL("परिमाण", "Qty")}</th>
                  <th className="num">{PL(`दर (${cur})`, `Rate (${cur})`)}</th>
                  <th className="num">{PL(`रकम (${cur})`, `Amount (${cur})`)}</th>
                  <th className="num">{PL("परिमाण", "Qty")}</th>
                  <th className="num">{PL(`रकम (${cur})`, `Amount (${cur})`)}</th>
                  <th className="num">{PL("परिमाण", "Qty")}</th>
                  <th className="num">{PL(`रकम (${cur})`, `Amount (${cur})`)}</th>
                </tr>
              </thead>
              <tbody>
                {reportRows.map((r) => (
                                  <tr key={r.item?.rowId ?? r.sn}>
                                    <td>{r.sn}</td>
                                    <td>{r.item?.desc ?? ""}</td>
                                    <td>{r.item?.unit ?? ""}</td>
                                    <td className="num">{fmt(r.agreementQty ?? 0)}</td>
                                    <td className="num">{money(r.agreementRate ?? 0)}</td>
                                    <td className="num">{money(r.agreementAmount ?? 0)}</td>
                                    <td className="num">{fmt(r.variationQty ?? 0)}</td>
                                    <td className="num">
                                      <DecimalInput
                                                              className="measure-input xl-cell vo-rate-input print:hidden"
                                                              value={r.variationRate ?? 0}
                                                              placeholder="—"
                                                              title={isUserCommittee ? "स्वीकृत भेरिएसन दर — प्रारम्भिक सम्झौता दर पूर्वनिर्धारित" : "Approved variation rate — defaults to the initial contract rate"}
                                                              onChange={(n) => patchVariationRate(r as unknown as IpcBoqItem, n)}
                                                              aria-label={isUserCommittee ? `स्वीकृत भेरिएसन दर: ${r.item?.desc ?? ""}` : `Approved variation rate for ${r.item?.desc ?? ""}`}
                                                            />
                                      <span className="vo-rate-print">{money(r.variationRate ?? 0)}</span>
                                    </td>
                                    <td className="num">{money(r.variationAmount ?? 0)}</td>
                                    <td className="num strong">{fmt(r.actualQty ?? 0)}</td>
                                    <td className="num strong">{money(r.actualRate ?? 0)}</td>
                                    <td className="num strong">{money(r.actualAmount ?? 0)}</td>
                                    <td className={`num ${(r.diffInitialQty ?? 0) > 0 ? "var-excess-text" : (r.diffInitialQty ?? 0) < 0 ? "var-saving-text" : ""}`}>{signed(r.diffInitialQty ?? 0)}</td>
                                    <td className={`num ${(r.diffInitialAmount ?? 0) > 0 ? "var-excess-text" : (r.diffInitialAmount ?? 0) < 0 ? "var-saving-text" : ""}`}>{signedMoney(r.diffInitialAmount ?? 0)}</td>
                                    <td className={`num ${(r.diffVariationQty ?? 0) > 0 ? "var-excess-text" : (r.diffVariationQty ?? 0) < 0 ? "var-saving-text" : ""}`}>{signed(r.diffVariationQty ?? 0)}</td>
                                    <td className={`num ${(r.diffVariationAmount ?? 0) > 0 ? "var-excess-text" : (r.diffVariationAmount ?? 0) < 0 ? "var-saving-text" : ""}`}>{signedMoney(r.diffVariationAmount ?? 0)}</td>
                                    <td className={`num ${(r.pctVsAgreement ?? 0) > 0 ? "var-excess-text" : (r.pctVsAgreement ?? 0) < 0 ? "var-saving-text" : ""}`}>
                                      {(r.agreementQty ?? 0) !== 0 ? `${signed(r.pctVsAgreement ?? 0)}%` : "—"}
                                    </td>
                                    <td className={`num ${(r.pctVsVariation ?? 0) > 0 ? "var-excess-text" : (r.pctVsVariation ?? 0) < 0 ? "var-saving-text" : ""}`}>
                                      {(r.variationQty ?? 0) !== 0 ? `${signed(r.pctVsVariation ?? 0)}%` : "—"}
                                    </td>
                                  </tr>
                                ))}
                {!reportRows.length && (
                  <tr>
                    <td colSpan={18} className="muted-cell">
                      {isUserCommittee ? "कार्य सम्पन्न प्रतिवेदन तयार गर्न BOQ आइटमहरू र रनिङ बिलहरू थप्नुहोस्।" : "Add BOQ items and running bills to generate the completion report."}
                    </td>
                  </tr>
                )}
              {/* Total in <tbody> (not <tfoot>) so it prints exactly ONCE
                  at the very bottom — a <tfoot> repeats on every page. */}
              <tr>
                <td colSpan={5}>{isUserCommittee ? "कुल जम्मा" : "TOTAL"}</td>
                <td className="num strong">{money(reportTotals.agreementAmount)}</td>
                <td colSpan={2}></td>
                <td className="num strong">{money(reportTotals.variationAmount)}</td>
                <td colSpan={2}></td>
                <td className="num strong">{money(reportTotals.actualAmount)}</td>
                <td colSpan={2}></td>
                <td className="num strong">{signedMoney(reportTotals.diffInitialAmount)}</td>
                <td colSpan={2}></td>
                <td className="num strong">{signedMoney(reportTotals.diffVariationAmount)}</td>
                <td colSpan={2}></td>
              </tr>
              </tbody>
            </table>
          </div>
          {/* Acceptance declaration (Stage 1) */}
          <p className="acceptance-declaration">
            उपर्युक्त बमोजिम भएको कार्य सुरु सम्झौताको स्वीकृत डिजाइन, स्पेसिफिकेसन र भेरिएसन आदेश बमोजिम सम्पन्न भएको हुँदा कार्य स्वीकार (Work Acceptance) गरिएको छ।
          </p>
          {/* Stage 1 signatures: Checked by · Reviewed by · Approved by + Office Stamp — NO Contractor */}
          {staffDirectory && (
            <CompletionSignatureBlock
              directory={staffDirectory}
              workflow={workflow}
              signatures={signatures}
              officeName={printHeader?.officeName}
              officeAddress={printHeader?.officeAddress}
              municipality={printHeader?.municipality}
              approvalDate={workflow?.approvedBy?.date}
              executionMode={execMode}
            />
          )}
        </div>
      )}

      {/* Stage 2 — Work Completion Certificate (कार्य सम्पन्न प्रमाणपत्र), Rule 118:
          issued ONLY after the Defect Liability Period ends (contract mode only) */}
      {!isUserCommittee && (
        <div className={`report-section print-section ${showCertificate ? "" : "tab8-screen-hidden"}`}>
          <div className="report-title">
            <div>
              <span className="report-letter print:hidden">
                <Award size={14} />
              </span>
              <div>
                <h3>Work Completion Certificate (कार्य सम्पन्न प्रमाणपत्र)</h3>
                <p className="print:hidden">
                  Stage 2 (Rule 118) — issued only after the Defect Liability Period ends and the DLP inspection is satisfactory.
                </p>
              </div>
            </div>
          </div>
          {/* DLP Verification Checklist */}
          <div className="dlp-checklist">
            <div className="dlp-checklist-title">
              <ShieldCheck size={15} />
              <span>DLP Verification Checklist (त्रुटि दायित्व अवधि प्रमाणीकरण)</span>
            </div>
            <div className="dlp-checklist-grid">
              <div className="dlp-check-item">
                <span>Construction Completion Date</span>
                <b>{reportActualDate || "—"}</b>
              </div>
              <div className="dlp-check-item">
                <span>DLP Duration (365 Days)</span>
                <b>{dlpDays} days</b>
              </div>
              <div className="dlp-check-item">
                <span>DLP Expiry Date</span>
                <b>{dlpEndDate || "—"}</b>
              </div>
              <div className="dlp-check-item">
                <span>DLP Inspection Date</span>
                <input
                  value={safeCompletion.dlpInspectionDate ?? ""}
                  onChange={(e) => onChangeCompletion({ dlpInspectionDate: e.target.value })}
                  placeholder="DD/MM/YYYY"
                  aria-label="DLP Inspection Date"
                />
              </div>
            </div>
            <div className="dlp-inspection-status">
              <span className="dlp-inspection-label">DLP Inspection Status</span>
              <label className="dlp-check-option">
                <input
                  type="checkbox"
                  checked={dlpStatus === "no-defects"}
                  onChange={(e) => onChangeCompletion({ dlpInspectionStatus: e.target.checked ? "no-defects" : "none" })}
                />
                <span>No Defects Found</span>
              </label>
              <label className="dlp-check-option">
                <input
                  type="checkbox"
                  checked={dlpStatus === "rectified"}
                  onChange={(e) => onChangeCompletion({ dlpInspectionStatus: e.target.checked ? "rectified" : "none" })}
                />
                <span>Defects Rectified</span>
              </label>
              <span className={`dlp-status-badge ${dlpStatus === "none" ? "dlp-status-pending" : "dlp-status-ok"}`}>
                {dlpStatus === "no-defects" ? "No Defects Found" : dlpStatus === "rectified" ? "Defects Rectified" : "Not Inspected"}
              </span>
            </div>
            <label className="field dlp-inspection-remarks">
              <span>DLP Inspection Remarks</span>
              <input
                value={safeCompletion.dlpInspectionRemarks ?? ""}
                onChange={(e) => onChangeCompletion({ dlpInspectionRemarks: e.target.value })}
                placeholder="DLP inspection remarks…"
              />
            </label>
            <div className={`dlp-retention-box ${retentionReleaseEligible ? "dlp-retention-eligible" : ""}`}>
              <span>{PL("धरौटी रकम फिर्ता योग्यता", "Retention Money Release Eligibility")}</span>
              <b>{cur} {money(retentionHeldTotal)}</b>
              <small>
                {PL("रनिङ बिलहरूमा रोक्का गरिएको कुल ५% धरौटी — ", "Total 5% Retention held across Running Bills — ")}
                {retentionReleaseEligible
                  ? PL("DLP पछि फिर्ता गर्न तयार (DLP निरीक्षण सन्तोषजनक)।", "ready for release after DLP (DLP inspection satisfactory).")
                  : PL("माथि DLP निरीक्षण अभिलेख भएपछि DLP पछि फिर्ता गरिनेछ।", "release after DLP once the DLP inspection is recorded above.")}
              </small>
            </div>
            {/* DLP readiness gate (screen only — the printed certificate is the official record) */}
            <div className={`dlp-readiness ${dlpReady ? "dlp-readiness-ok" : "dlp-readiness-pending"} print:hidden`} role="status">
              <span className="dlp-readiness-label">Certificate Readiness</span>
              <b>{dlpReadyLabel}</b>
            </div>
          </div>
          {/* Official certificate body (Stage 2) */}
          <div className="completion-certificate-body">
            <p>
              यो प्रमाणित गरिन्छ कि मिति <b>{reportActualDate || "…………"}</b> मा सम्पन्न भएको कार्यको त्रुटि सच्याउने अवधि{" "}
              <b>{dlpDays} दिन</b> (मिति <b>{dlpEndDate || "…………"}</b> सम्म) सफलतापूर्वक समाप्त भएको छ। सार्वजनिक खरिद नियमावली बमोजिम त्रुटि दायित्व अवधि सफलतापूर्वक सम्पन्न भएको हुँदा उक्त कार्य अन्तिम रूपमा सम्पन्न भएको प्रमाणित गरिएको छ।
            </p>
            {!isUserCommittee && (
              <p className="completion-certificate-body-en">
                It is certified that the Defect Liability Period of <b>{dlpDays} days</b> (up to <b>{dlpEndDate || "…………"}</b>) for the work completed on <b>{reportActualDate || "…………"}</b> has successfully concluded as per the Public Procurement Rules, and the work is certified as finally completed.
              </p>
            )}
          </div>
          {/* Stage 2 signatures: Checked by · Reviewed by · Approved by + Office Stamp — NO Contractor */}
          {staffDirectory && (
            <CompletionSignatureBlock
              directory={staffDirectory}
              workflow={workflow}
              signatures={signatures}
              officeName={printHeader?.officeName}
              officeAddress={printHeader?.officeAddress}
              municipality={printHeader?.municipality}
              approvalDate={workflow?.approvedBy?.date}
              executionMode={execMode}
            />
          )}
        </div>
      )}

      {/* Variation comparison */}
      <div className="report-section print-section">
        <div className="report-title">
          <div>
            <span className="report-letter print:hidden">VAR</span>
            <div>
              <h3>{isUserCommittee ? "कार्य सम्पन्न / भेरिएसन तुलना तालिका" : "Work Completion / Variation Comparison Sheet"}</h3>
              <p className="print:hidden">{isUserCommittee ? "सम्झौता अनुसार विरुद्ध सम्पन्न अनुसार (हालसम्म बिल गरिएको परिमाणहरू)। बढी (+) र बचत (−) स्वतः हाइलाइट हुन्छन्।" : "As per Agreement vs As Executed (up-to-date billed quantities). Excess (+) and Saving (−) highlighted automatically."}</p>
            </div>
          </div>
          <span className="row-count print:hidden">{rows.length} {isUserCommittee ? "आइटमहरू" : "items"}</span>
        </div>
        <div className="table-wrap">
          <table className="report-table completion-table">
            <thead>
              <tr>
                <th>{PL("क्र.सं.", "S.N.")}</th>
                <th>{PL("BOQ आइटम विवरण", "BOQ Item Description")}</th>
                <th>{PL("एकाइ", "Unit")}</th>
                <th className="num">{PL("सम्झौता परिमाण", "Agreement Qty")}</th>
                <th className="num">{PL("सम्पन्न परिमाण", "Executed Qty")}</th>
                <th className="num">{PL("भेरिएसन परिमाण", "Variation Qty")}</th>
                <th className="num">{PL(`सम्झौता रकम (${cur})`, `Agreement Amount (${cur})`)}</th>
                <th className="num">{PL(`सम्पन्न रकम (${cur})`, `Executed Amount (${cur})`)}</th>
                <th className="num">{PL(`भेरिएसन रकम (${cur})`, `Variation Amount (${cur})`)}</th>
                <th className="num">{PL("% फरक", "% Variation")}</th>
              </tr>
            </thead>
            <tbody>
              {rows.map((r, i) => {
                              const excess = (r.variationQty ?? 0) > 1e-9;
                              const saving = (r.variationQty ?? 0) < -1e-9;
                              return (
                                <tr key={r.item?.rowId ?? `${i}`} className={excess ? "var-excess-row" : saving ? "var-saving-row" : ""}>
                                  <td>{i + 1}</td>
                                  <td>
                                    {r.item?.desc ?? ""}
                                    {excess && (
                                      <span className="var-badge var-excess">
                                        <TrendingUp size={11} /> Excess (+)
                                      </span>
                                    )}
                                    {saving && (
                                      <span className="var-badge var-saving">
                                        <TrendingDown size={11} /> Saving (−)
                                      </span>
                                    )}
                                    <SpecButton
                                      isUC={isUserCommittee}
                                      onClick={() => setSpecItem({ desc: r.item?.desc ?? "", unit: r.item?.unit ?? "" })}
                                    />
                                  </td>
                                  <td>{r.item?.unit ?? ""}</td>
                                  <td className="num">{fmt(r.agreementQty ?? 0)}</td>
                                  <td className="num strong">{fmt(r.executedQty ?? 0)}</td>
                                  <td className={`num strong ${excess ? "var-excess-text" : saving ? "var-saving-text" : ""}`}>{signed(r.variationQty ?? 0)}</td>
                                  <td className="num">{money(r.agreementAmount ?? 0)}</td>
                                  <td className="num strong">{money(r.executedAmount ?? 0)}</td>
                                  <td className={`num strong ${(r.variationAmount ?? 0) > 0 ? "var-excess-text" : (r.variationAmount ?? 0) < 0 ? "var-saving-text" : ""}`}>
                                    {signedMoney(r.variationAmount ?? 0)}
                                  </td>
                                  <td className={`num ${(r.variationPct ?? 0) > 0 ? "var-excess-text" : (r.variationPct ?? 0) < 0 ? "var-saving-text" : ""}`}>
                                    {(r.agreementQty ?? 0) !== 0 ? `${signed(r.variationPct ?? 0)}%` : "—"}
                                  </td>
                                </tr>
                              );
                            })}
              {!rows.length && (
                <tr>
                  <td colSpan={10} className="muted-cell">
                      {isUserCommittee ? "भिन्नता विवरण तयार गर्न BOQ आइटमहरू र रनिङ बिलहरू थप्नुहोस्।" : "Add BOQ items and running bills to generate the variation statement."}
                    </td>
                </tr>
              )}
            {/* Total in <tbody> (not <tfoot>) so it prints exactly ONCE
                at the very bottom — a <tfoot> repeats on every page. */}
            <tr>
                          <td colSpan={6}>{isUserCommittee ? "कुल जम्मा" : "TOTAL"}</td>
                          <td className="num strong">{money(totals.agreementTotal ?? 0)}</td>
                          <td className="num strong">{money(totals.executedTotal ?? 0)}</td>
                          <td className={`num strong ${(totals.variationTotal ?? 0) > 0 ? "var-excess-text" : (totals.variationTotal ?? 0) < 0 ? "var-saving-text" : ""}`}>
                            {signedMoney(totals.variationTotal ?? 0)}
                          </td>
                          <td className="num strong">{signed(totals.variationPct ?? 0)}%</td>
                        </tr>
            </tbody>
          </table>
        </div>
        <div className="variation-legend print:hidden">
          <span className="var-badge var-excess">
            <TrendingUp size={11} /> Excess (+) — executed more than agreement
          </span>
          <span className="var-badge var-saving">
            <TrendingDown size={11} /> Saving (−) — executed less than agreement
          </span>
          <span>
                      Total excess: <b>{money(totals.excessTotal ?? 0)}</b> · Total saving: <b>{money(Math.abs(totals.savingTotal ?? 0))}</b>
                    </span>
        </div>
      </div>

      {/* Master Executive Summary */}
      <div className="report-section print-section">
        <div className="report-title">
          <div>
            <span className="report-letter print:hidden">SUM</span>
            <div>
              <h3>{isUserCommittee ? "मुख्य कार्यकारी सारांश तालिका" : "Master Executive Summary Sheet"}</h3>
              <p className="print:hidden">{isUserCommittee ? "सम्पूर्ण सम्झौताको एक-पृष्ठ अवलोकन — सम्झौता, बिलिङ, कटौतीहरू, खुद भुक्तानी र प्रगति।" : "Single-page overview of the whole contract — agreement, billing, deductions, net paid and progress."}</p>
            </div>
          </div>
        </div>
        <div className="exec-grid">
          <div className="exec-card">
            <span>{PL("सम्झौता रकम", "Agreement Amount")}</span>
            <b>{cur} {money(exec.agreementAmount)}</b>
            <small>{PL("सम्झौता BOQ बमोजिम", "As per agreement BOQ")}</small>
          </div>
          <div className="exec-card">
            <span>{PL("कुल बिल गरिएको (सम्पन्न कार्य)", "Total Billed (Gross Work Done)")}</span>
            <b>{cur} {money(exec.totalBilledGross)}</b>
            <small>{PL(`रनिङ बिल ${safeBills.length} वटा`, `Across ${safeBills.length} running bill${safeBills.length === 1 ? "" : "s"}`)}</small>
          </div>
          <div className="exec-card">
            <span>{PL("कुल VAT भुक्तानी", "Total VAT Paid")}</span>
            <b>{cur} {money(exec.totalVat)}</b>
            <small>13% · {PL(effectiveVatMode === "full" ? "पूर्ण ठेक्का" : "छनौट", effectiveVatMode === "full" ? "Full Contract" : "Selective")}</small>
          </div>
          <div className="exec-card">
            <span>{PL("कुल कट्टीहरू", "Total Deductions")}</span>
            <b>{cur} {money(exec.totalRetention + exec.totalTds + exec.totalMobRecovery)}</b>
            <small>
              {PL("धरौटी", "Retention")} {money(exec.totalRetention)} · TDS {money(exec.totalTds)} · {PL("पेश्की", "Mob. Adv.")} {money(exec.totalMobRecovery)}
            </small>
          </div>
          <div className="exec-card highlight">
            <span>{PL("गाउँपालिकाले भुक्तानी गर्ने खुद रकम", "Net Paid to Contractor")}</span>
            <b>{cur} {money(isUserCommittee ? exec.netMunicipalityPayable : exec.netPaid)}</b>
            <small>{amountWords(isUserCommittee ? exec.netMunicipalityPayable : exec.netPaid)}</small>
          </div>
          {isUserCommittee && (
            <div className="exec-card">
              <span>जनसहभागिता</span>
              <b>रु. {money(exec.totalPublicContribution)}</b>
              <small>बिल गरिएको रकमको {fmt(publicContributionPct ?? 10)}% — उपभोक्ता समितिले व्यहोर्ने</small>
            </div>
          )}
          <div className="exec-card">
            <span>{PL("भौतिक प्रगति", "Physical Progress")}</span>
            <b>{fmt(exec.physicalProgressPct)}%</b>
            <small>{PL("सम्पन्न परिमाण ÷ सम्झौता परिमाण", "Executed qty ÷ agreement qty")}</small>
            <div className="exec-progress">
              <i style={{ width: `${Math.min(100, Math.max(0, exec.physicalProgressPct))}%` }} />
            </div>
          </div>
          <div className="exec-card">
            <span>{PL("वित्तीय प्रगति", "Financial Progress")}</span>
            <b>{fmt(exec.financialProgressPct)}%</b>
            <small>{isUserCommittee ? "सम्पन्न रकम ÷ सम्झौता रकम" : "Executed amount ÷ agreement amount"}</small>
            <div className="exec-progress">
              <i style={{ width: `${Math.min(100, Math.max(0, exec.financialProgressPct))}%` }} />
            </div>
          </div>
        </div>
      </div>
      {/* Final Bill Statement */}
      <div className="report-section print-section">
        <div className="report-title">
          <div>
            <span className="report-letter print:hidden">
              <FileCheck2 size={14} />
            </span>
            <div>
              <h3>{isUserCommittee ? "अन्तिम बिल विवरण" : "Final Bill Statement"}</h3>
              <p className="print:hidden">
                {isUserCommittee
                  ? "सम्पूर्ण कार्यको अन्तिम मिलान — अन्तिम बिलसँग फिर्ता धरौटी, रोक्का रकम र अन्तिम भुक्तानी।"
                  : "Settles the whole contract — retention released with the final bill, amounts still held, and the final payable to the contractor."}
              </p>
            </div>
          </div>
        </div>
        <div className="final-bill-card">
          <div className="thekka-line">
            <span>{PL("कुल कार्य सम्पन्न मूल्य (सबै रनिङ बिल)", "Total Gross Work Done Value (all running bills)")}</span>
            <b>{cur} {money(fb.totalGross)}</b>
          </div>
          <div className="thekka-line">
            <span>{PL("थप्नुहोस्: कुल VAT भुक्तानी (१३%)", "Add: Total VAT Paid (13%)")}</span>
            <b>{cur} {money(fb.totalVat)}</b>
          </div>
          <div className="thekka-line">
            <span>{PL("घटाउनुहोस्: कुल धरौटी कट्टी", "Less: Total Retention Deducted")}</span>
            <b>{cur} {money(fb.totalRetention)}</b>
          </div>
          <div className="thekka-line">
            <span>{PL("घटाउनुहोस्: कुल अग्रिम आयकर (TDS) कट्टी", "Less: Total TDS Deducted")}</span>
            <b>{cur} {money(fb.totalTds)}</b>
          </div>
          <div className="thekka-line">
            <span>{PL("घटाउनुहोस्: कुल पेश्की फर्छ्यौट", "Less: Total Mobilization Advance Recovered")}</span>
            <b>{cur} {money(fb.totalMobRecovery)}</b>
          </div>
          <div className="thekka-line thekka-subtotal">
            <span>{PL("रनिङ बिलहरूबाट भुक्तानी गरिएको खुद रकम", "Net Paid through Running Bills")}</span>
            <b>{cur} {money(fb.netPaidRunning)}</b>
          </div>
          {isUserCommittee && (
            <>
              <div className="thekka-line">
                <span>घटाउनुहोस्: कुल जनसहभागिता {fmt(publicContributionPct ?? 10)}%</span>
                <b>{cur} {money(fb.totalPublicContribution)}</b>
              </div>
              <div className="thekka-line thekka-subtotal">
                <span>गाउँपालिकाले भुक्तानी गर्ने खुद रकम</span>
                <b>{cur} {money(fb.netMunicipalityPayable)}</b>
              </div>
            </>
          )}
          <div className="thekka-line">
            <span>{PL("थप्नुहोस्: अन्तिम बिलसँग फिर्ता धरौटी रकम", "Add: Retention Money Released with Final Bill")}</span>
            <b>{cur} {money(fb.retentionRelease)}</b>
          </div>
          <div className="thekka-line">
            <span>{PL("थप्नुहोस् / घटाउनुहोस्: अन्य अन्तिम समायोजन", "Add / Less: Other Final Adjustments")}</span>
            <b>{cur} {money(fb.otherAdjustments)}</b>
          </div>
          <div className="thekka-net">
            <span>{PL("अन्तिम भुक्तानी योग्य रकम", "Final Payable Amount")}</span>
            <b>{cur} {money(fb.finalPayable)}</b>
          </div>
          <div className="thekka-words">
            <span>{PL("शब्दमा रकम", "Amount in words")}</span>
            <b>{amountWords(fb.finalPayable)}</b>
          </div>
          <div className="thekka-line">
            <span>{PL("मिलान गरिएको कुल सम्झौता मूल्य (खुद भुक्तानी + अन्तिम भुक्तानी)", "Total Contract Value Settled (Net Paid + Final Payable)")}</span>
            <b>{cur} {money(fb.totalSettled)}</b>
          </div>
          <div className="thekka-line">
            <span>{PL("रोक्का धरौटी (DLP सम्म)", "Retention Still Held")}</span>
            <b>{cur} {money(fb.retentionHeld)}</b>
          </div>
          <div className="thekka-line">
            <span>{PL("त्रुटि दायित्व अवधि", "Defect Liability Period")}</span>
            <b>{fb.dlpMonths} {PL("महिना", "months")}</b>
          </div>
        </div>
        <div className="final-bill-fields print:hidden">
          <label className="field">
            <span>{isUserCommittee ? "फिर्ता धरौटी रकम (रु.)" : "Retention Release (NRs.)"}</span>
            <DecimalInput value={safeFinalBill.retentionRelease || 0} placeholder="—" onChange={(n) => onChangeFinalBill({ retentionRelease: n })} />
          </label>
          <label className="field">
            <span>{isUserCommittee ? "रोक्का धरौटी रकम (रु.)" : "Retention Held (NRs.)"}</span>
            <DecimalInput value={safeFinalBill.retentionHeld || 0} placeholder="—" onChange={(n) => onChangeFinalBill({ retentionHeld: n })} />
          </label>
          <label className="field">
            <span>{isUserCommittee ? "अन्य समायोजनहरू (रु., +/−)" : "Other Adjustments (NRs., +/−)"}</span>
            <DecimalInput value={safeFinalBill.otherAdjustments || 0} placeholder="—" onChange={(n) => onChangeFinalBill({ otherAdjustments: n })} />
          </label>
          <label className="field">
            <span>{isUserCommittee ? "DLP (महिना)" : "DLP (months)"}</span>
            <DecimalInput value={safeFinalBill.dlpMonths || 0} placeholder="—" onChange={(n) => onChangeFinalBill({ dlpMonths: n })} />
          </label>
          <label className="field">
            <span>{isUserCommittee ? "अन्तिम बिल मिति" : "Final Bill Date"}</span>
            <input value={safeFinalBill.finalBillDate ?? ""} placeholder="DD/MM/YYYY" onChange={(e) => onChangeFinalBill({ finalBillDate: e.target.value })} />
          </label>
          <label className="field wide">
            <span>{isUserCommittee ? "अन्तिम बिल कैफियत" : "Final Bill Remarks"}</span>
            <input value={safeFinalBill.finalBillRemarks ?? ""} placeholder={isUserCommittee ? "उदा. सन्तोषजनक सम्पन्न पछि फिर्ता धरौटी" : "e.g. Retention released after satisfactory completion"} onChange={(e) => onChangeFinalBill({ finalBillRemarks: e.target.value })} />
          </label>
        </div>
        {safeFinalBill.finalBillRemarks && (
          <p className="final-bill-remarks">
            <b>{PL("कैफियत", "Remarks")}:</b> {safeFinalBill.finalBillRemarks}
            {safeFinalBill.finalBillDate ? ` · ${PL("मिति", "Date")}: ${safeFinalBill.finalBillDate}` : ""}
          </p>
        )}
      </div>
      {/* Progress photos (from Tab 1) — printed with the certificate */}
      {photos && (photos.pre || photos.mid || photos.final) && (
        <div className={`report-section print-section ${showPhotos ? "" : "tab8-screen-hidden"}`}>
          <div className="report-title">
            <div>
              <span className="report-letter print:hidden">
                <Camera size={14} />
              </span>
              <div>
                <h3>{isUserCommittee ? "प्रगति फोटोहरू" : "Progress Photos"}</h3>
              </div>
            </div>
          </div>
          <div className="gov-photo-grid gov-photo-grid-print">
            {(
              [
                ["pre", isUserCommittee ? "काम सुरु हुनु अघि" : "Pre-Project"],
                ["mid", isUserCommittee ? "काम चलिरहेको" : "Mid-Project"],
                ["final", isUserCommittee ? "सम्पन्न पछि" : "Final"],
              ] as const
            ).map(([key, label]) =>
              photos[key] ? (
                <figure className="gov-photo-figure" key={key}>
                  <img src={photos[key]} alt={label} />
                  <figcaption>{label}</figcaption>
                </figure>
              ) : null,
            )}
          </div>
        </div>
      )}

      {/* Completion sign-off: NO contractor signature — 3-column office staff
          block (Checked / Reviewed / Approved) + official office stamp.
          Shown on screen as a preview and in print. In contract mode the
          Stage 1 & Stage 2 blocks above carry their own signatures, so this
          shared block renders only for user_committee mode. */}
      <WorkflowStamp workflow={workflow} executionMode={execMode} />
      {isUserCommittee && staffDirectory && (
        <CompletionSignatureBlock
          directory={staffDirectory}
          workflow={workflow}
          signatures={signatures}
          officeName={printHeader?.officeName}
          officeAddress={printHeader?.officeAddress}
          municipality={printHeader?.municipality}
          approvalDate={workflow?.approvedBy?.date}
          executionMode={execMode}
        />
      )}
      <SpecDrawer item={specItem} isUC={isUserCommittee} onClose={() => setSpecItem(null)} />
    </div>
  );
}
