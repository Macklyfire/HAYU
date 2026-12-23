import { useEffect, useState } from "react";
import {
  Plus,
  Trash2,
  ChevronDown,
  ChevronRight,
  ReceiptText,
  Calculator,
  RefreshCw,
  Link2,
  Ruler,
  ListOrdered,
  Download,
  FileSpreadsheet,
} from "lucide-react";
import * as XLSX from "xlsx";
import {
  type IpcBill,
  type IpcBoqItem,
  type IpcMeasureMode,
  type MeasureRow,
  computeIpcItems,
  computeIpcSummary,
  computeOfficialIpcRows,
  computeOfficialIpcSummary,
  IPC_BILL_SEQUENCES,
  measuredTotal,
  rowQtyAbs,
  ipcItemMode,
  ipcEffectiveQty,
  ipcItemModeForItem,
  ipcEffectiveQtyForItem,
  boqSourceIds,
  isExpression,
  evalExpression,
  parseCellNumber,
  formatCellValue,
  formatCellValueBlank,
} from "@/lib/estimate";
import { formatNum, formatMoney, type Precision } from "@/lib/format";
import PrintHeader from "@/pms/components/PrintHeader";
import { IpcSignatureBlock, PrintSignatureFooter, WorkflowStamp } from "@/pms/components/SignatureBlocks";
import { pickPrintLabel, printCurrency } from "@/lib/printLabels";
import SpecDrawer, { SpecButton, type SpecItemRef } from "@/pms/components/SpecDrawer";
import { ROLE_META, type StaffDirectory, type WorkflowState } from "@/lib/auth";
import type { CompletionSettings } from "@/lib/estimate";
import type { LetterheadSettings } from "@/lib/letterhead";
import { contractPlaceholderFor, DEFAULT_MUNICIPALITY, letterheadLinesFromMunicipality, normalizeMunicipality, type MunicipalityProfile } from "@/lib/municipality";
import { buildWardOptions, normalizeTotalWards, normalizeWardLocation, UNASSIGNED_WARD_VALUE } from "@/lib/projects";
import DecimalInput from "@/pms/components/DecimalInput";
import { STATUTORY } from "@/lib/constants";
import { useExecutionMode } from "@/pms/context/ExecutionModeContext";

type Props = {
  items: IpcBoqItem[];
  bills: IpcBill[];
  activeIndex: number;
  onSelectBill: (index: number) => void;
  onAddBill: () => void;
  onDeleteBill: (index: number) => void;
  onUpdateBill: (index: number, patch: Partial<IpcBill>) => void;
  onUpdateQty: (billIndex: number, rowId: string, qty: number) => void;
  onUpdateSubRow: (billIndex: number, rowId: string, mId: string, patch: Partial<MeasureRow>) => void;
  onAddSubRow: (billIndex: number, rowId: string) => void;
  onDeleteSubRow: (billIndex: number, rowId: string, mId: string) => void;
  onSyncFromEstimate: (billIndex: number) => void;
  /** Estimate Measurement Sheet rows per BOQ row id — powers the per-item
      "Pull from Estimate" button and its new-row count. */
  estimateMeasurements?: Record<string, MeasureRow[]>;
  /** Pull Estimate rows into ONE IPC item. "add" appends only new rows
      (never overwrites edited IPC rows); "replace" swaps in a fresh clone. */
  onPullItemFromEstimate?: (billIndex: number, rowId: string, mode: "add" | "replace") => void;
  /** When set, locks the module to a single sub-view (Tab 6 = "measure"
      Running Bill sheet, Tab 7 = "summary" Thekka Bill) and hides the
      internal subtab switcher. Omit to keep the combined module. */
  initialSubView?: "measure" | "summary";
  /** Cross-tab navigation (Tab 6 ↔ Tab 7 links). */
  onNavigateTab?: (tab: string) => void;
  /** Opens the Billing & Completion Package selector (Tabs 6/7/8). */
  onPrintBillingPackage?: () => void;
  vatableShare: number;
  precision: Precision;
  amountWords: (n: number) => string;
  /** Public Contribution % (जनसहभागिता) — user_committee mode only. */
  publicContributionPct?: number;
  /** Editable public contribution % (AOC input lives in Module 5; IPC shows it read-only). */
  onChangePublicContributionPct?: (pct: number) => void;
  /** Print header particulars (office/project/contractor) — shown only when printing. */
  printHeader?: {
    officeName?: string;
    projectName?: string;
    location?: string;
    fiscalYear?: string;
    completion?: CompletionSettings;
    letterhead?: LetterheadSettings | null;
    /** Palika profile (Settings) — drives the Excel export letterhead rows. */
    municipality?: MunicipalityProfile | null;
  };
  /** Staff directory + workflow trail for the 4-column IPC print signatures. */
  staffDirectory?: StaffDirectory;
  workflow?: WorkflowState;
  /** Completion settings — feeds the official contract-mode header + variation columns. */
  completion?: CompletionSettings;
  /** Configured total wards — drives the strict Ward dropdown in the IPC header. */
  totalWards?: number;
};

const num = (v: string): number => {
  const n = Number(String(v).replace(/,/g, ""));
  return Number.isFinite(n) ? n : 0;
};

type SubView = "measure" | "summary";

export default function RunningBill({
  items,
  bills,
  activeIndex,
  onSelectBill,
  onAddBill,
  onDeleteBill,
  onUpdateBill,
  onUpdateQty,
  onUpdateSubRow,
  onAddSubRow,
  onDeleteSubRow,
  onSyncFromEstimate,
  estimateMeasurements,
  onPullItemFromEstimate,
  initialSubView,
  onNavigateTab,
  onPrintBillingPackage,
  vatableShare,
  precision,
  amountWords,
  publicContributionPct,
  onChangePublicContributionPct,
  printHeader,
  staffDirectory,
  workflow,
  completion,
  totalWards,
}: Props) {
  const [expanded, setExpanded] = useState<string[]>([]);
  const [internalSubView, setInternalSubView] = useState<SubView>("measure");
  /* Locked mode (Tab 6 / Tab 7): the parent workspace tab drives the
     sub-view; the internal switcher is hidden. */
  const subView: SubView = initialSubView ?? internalSubView;
  const setSubView = (v: SubView) => {
    if (!initialSubView) setInternalSubView(v);
  };
  const [editing, setEditing] = useState<string | null>(null);
  const [draft, setDraft] = useState<Record<string, string>>({});
  const [specItem, setSpecItem] = useState<SpecItemRef | null>(null);
  const money = (n: number) => formatMoney(n, precision);
  const fmt = (n: number) => formatNum(n, precision);
  const safeItems = Array.isArray(items) ? items.filter((it) => !!it && typeof it === "object") : [];
  const safeBills = (Array.isArray(bills) ? bills : []).filter((b) => !!b && typeof b === "object");
  const safeActiveIndex = Math.min(Math.max(0, Number(activeIndex) || 0), Math.max(0, safeBills.length - 1));
  const bill = safeBills[safeActiveIndex];
  /* Execution mode from the provider (Index.tsx wraps the workspace). */
  const { mode: execMode, isUserCommittee, currency: cur, vatMode: hookVatMode } = useExecutionMode();
  const effectiveVatMode = hookVatMode;
  /* Mode-pure printed label bound to the hook mode (Tender = English, UC = Nepali). */
  const PL = (neText: string, enText: string) => pickPrintLabel(execMode, neText, enText);
  /* Pure-language headings by execution mode (no mixed bilingual labels). */
  const billTitle = isUserCommittee ? "उपभोक्ता समिति बिल" : "Thekka Bill";
  const measureTitle = isUserCommittee ? "रनिङ बिल नापी खाता" : "Running Bill — IPC Measurement Sheet";
  const calcs = computeIpcItems(safeItems, safeBills, safeActiveIndex).map((calc) => ({
    ...calc,
    item: { ...calc, ...calc.item },
  }));
  const summary = computeIpcSummary({ items: calcs, bills: safeBills, billIndex: safeActiveIndex, vatMode: effectiveVatMode, vatableShare, executionMode: execMode, publicContributionPct: publicContributionPct ?? 0 });
  /* Official contract-mode figures (16-col table + Summary of IPC). Computed
     unconditionally but only RENDERED when executionMode === 'contract' —
     the user_committee UI below is completely untouched. */
  const officialRows = computeOfficialIpcRows({ items: safeItems, bills: safeBills, billIndex: safeActiveIndex, completion: completion ?? printHeader?.completion });
  const officialSummary = computeOfficialIpcSummary({ rows: officialRows, bill });
  const isApproved = workflow?.status === "Approved by CAO";
  const headerLocked = isApproved;
  const billSequenceValue = bill?.billSequence || (safeActiveIndex === 0 ? "1st Running Bill" : `${safeActiveIndex + 1}th Running Bill`);
  const headerProjectName = bill?.projectName || printHeader?.projectName || "";
  const headerWardLocation = normalizeWardLocation(bill?.wardLocation || printHeader?.location || "", totalWards ?? 5);
  const headerContractorName = bill?.contractorName || completion?.contractorName || printHeader?.completion?.contractorName || "";

  /** Export the official Thekka Bill (16-column) + Summary of IPC sheets (.xlsx).
      Contract mode only — reuses officialRows/officialSummary verbatim, so
      every figure matches the on-screen Tab 7 table and summary block. */
  const exportOfficialExcel = () => {
    const wb = XLSX.utils.book_new();
    const xl = (neText: string, enText: string) => (isUserCommittee ? neText : enText);
    const muni = normalizeMunicipality(printHeader?.municipality ?? DEFAULT_MUNICIPALITY);
    const muniLines = letterheadLinesFromMunicipality(muni);
    const letterheadRows: (string | number)[][] = [
      [muniLines.line1],
      [muniLines.line2],
      [muniLines.line3],
      [xl("ठेक्का सम्बन्धी बिल (अन्तरिम भुक्तानी प्रमाणपत्र)", "Thekka Bill / Interim Payment Certificate")],
      [],
    ];
    const meta: (string | number)[][] = [
      [xl("योजनाको नाम", "Project Name"), headerProjectName],
      [xl("वडा नं.", "Ward No."), headerWardLocation],
      [xl("निर्माण व्यवसायीको नाम", "Contractor Name"), headerContractorName],
      [xl("सम्झौता नं.", "Contract ID"), bill?.contractId || completion?.agreementNo || printHeader?.completion?.agreementNo || ""],
      [xl("बिल नं. / क्रम", "Bill No. / Sequence"), billSequenceValue],
      [xl("कार्य आदेश मिति (वि.सं.)", "Work Order Date (BS)"), bill?.workOrderDate || completion?.workOrderNo || printHeader?.completion?.workOrderNo || ""],
      [xl("सम्पन्न गर्नुपर्ने मिति (वि.सं.)", "Scheduled Completion Date (BS)"), bill?.scheduledCompletionDate || ""],
      [xl("म्याद थप / भेरिएसन मिति (वि.सं.)", "Time Extension / Variation Date (BS)"), bill?.timeExtensionDate || completion?.variationOrderDate || printHeader?.completion?.variationOrderDate || ""],
      [xl("काम सम्पन्न भएको मिति (वि.सं.)", "Actual Completion Date (BS)"), bill?.actualCompletionDate || completion?.completionDate || printHeader?.completion?.completionDate || ""],
      [xl("यो IPC सम्म सम्पन्न कार्य %", "Completion of Work % Upto This IPC"), `${fmt(officialSummary.completionPct)}%`],
      [],
    ];
    const header1 = [xl("क्र.सं.", "SN"), xl("कामको विवरण", "Description of Work"), xl("एकाइ", "Unit"), xl("परिमाण सूची बमोजिम", "As per BoQ"), "", "", xl("भेरिएसन भएकोमा", "As per Variation"), "", "", xl("हालसम्म अद्यावधिक काम", "Upto Date Work Done"), "", xl("अघिल्लो बिलमा चढेको", "Previous Bill"), "", xl("हाल भएको काम (यो IPC)", "This Bill (Current IPC)"), "", xl("बाँकी परिमाण", "Remaining Qty"), xl("कैफियत", "Remarks")];
    const header2 = ["", "", "", xl("परिमाण", "Qty"), xl("सम्झौता दर", "Contract Rate"), xl("रकम", "Amount"), xl("परिमाण", "Qty"), xl("स्वीकृत दर", "Approved Rate"), xl("रकम", "Amount"), xl("परिमाण", "Qty"), xl("रकम", "Amount"), xl("परिमाण", "Qty"), xl("रकम", "Amount"), xl("परिमाण", "Qty"), xl("रकम", "Amount"), "", ""];
    const partARow: (string | number)[][] = [
      ["", "Part A: Provisional Sum", "", "", "", "", "", "", "", "", "", "", "", "", "", "", ""],
      ["", "Provisional Sum (This Bill)", "LS", "", "", "", "", "", "", "", "", "", "", "", officialSummary.partA, "", ""],
      ["", "Sub-Total (A): Provisional Sum", "", "", "", "", "", "", "", "", "", "", "", "", officialSummary.partA, "", ""],
    ];
    const partBHeader: (string | number)[][] = [
      ["", "Part B: Civil Works", "", "", "", "", "", "", "", "", "", "", "", "", "", "", ""],
    ];
    const dataRows: (string | number)[][] = officialRows.map((r) => [
          r.sn,
          r.item?.desc ?? "",
          r.item?.unit ?? "",
          r.boqQty ?? 0,
          r.boqRate ?? 0,
          r.boqAmount ?? 0,
          r.variationQty ?? "",
          r.variationQty ? (r.variationRate ?? 0) : "",
          r.variationQty ? (r.variationAmount ?? 0) : "",
          r.uptoQty ?? 0,
          r.uptoAmount ?? 0,
          r.previousQty ?? 0,
          r.previousAmount ?? 0,
          r.thisQty ?? 0,
          r.thisAmount ?? 0,
          r.remainingQty ?? 0,
      r.remarks,
    ]);
    const partBRow: (string | number)[][] = [
      ["", "Sub-Total (B): Civil Works", "", "", "", "", "", "", "", "", "", "", "", "", officialSummary.partB, "", ""],
    ];
    const deductions: (string | number)[][] = [
      [],
      ["SUMMARY & DEDUCTIONS"],
      ["Part A: Provisional Sum (This Bill)", "", "", "", "", "", "", "", "", "", "", "", "", "", officialSummary.partA, "", ""],
      ["Part B: Civil Work Sub-Total (This Bill)", "", "", "", "", "", "", "", "", "", "", "", "", "", officialSummary.partB, "", ""],
      [`VAT @ ${STATUTORY.VAT_PCT}% on Civil Work (B)`, "", "", "", "", "", "", "", "", "", "", "", "", "", officialSummary.vat, "", ""],
      ["Total Civil Work with VAT (B + VAT)", "", "", "", "", "", "", "", "", "", "", "", "", "", officialSummary.civilWithVat, "", ""],
      ["Grand Total with PS (A + B + VAT)", "", "", "", "", "", "", "", "", "", "", "", "", "", officialSummary.grandTotal, "", ""],
      [`Less: TDS @ ${STATUTORY.TDS_PCT}% (on Civil Work Sub-Total B)`, "", "", "", "", "", "", "", "", "", "", "", "", "", officialSummary.tds, "", ""],
      ["Less: VAT Deduction @ 30% of VAT Amount (FCGO)", "", "", "", "", "", "", "", "", "", "", "", "", "", officialSummary.vatDeduction, "", ""],
      [`Less: Retention Money @ ${STATUTORY.RETENTION_PCT}% of Civil Work Sub-Total B`, "", "", "", "", "", "", "", "", "", "", "", "", "", officialSummary.retention, "", ""],
      ["Less: Mobilization Advance Deduction", "", "", "", "", "", "", "", "", "", "", "", "", "", officialSummary.mobAdvance, "", ""],
      ["Less: Material / Equipment Advance & Other Deductions", "", "", "", "", "", "", "", "", "", "", "", "", "", officialSummary.otherDeductions, "", ""],
      ["Net Payable Amount", "", "", "", "", "", "", "", "", "", "", "", "", "", officialSummary.netPayable, "", ""],
      ["Amount in words (Net Payable)", amountWords(officialSummary.netPayable)],
      [],
    ];
    const sigPerson = (role: "subeng" | "engineer" | "cao") => {
      const ev = role === "subeng" ? workflow?.submittedBy : role === "engineer" ? workflow?.checkedBy : workflow?.approvedBy;
      const dir = staffDirectory?.[role];
      const name = (typeof ev?.name === "string" ? ev.name.trim() : "") || (typeof dir?.name === "string" ? dir.name.trim() : "") || ROLE_META[role].defaultProfile.name;
      const designation = (typeof ev?.designation === "string" ? ev.designation.trim() : "") || (typeof dir?.designation === "string" ? dir.designation.trim() : "") || ROLE_META[role].defaultProfile.designation;
      const date = typeof ev?.date === "string" ? ev.date.trim() : "";
      return { name, designation, date };
    };
    const prepared = sigPerson("subeng");
    const checked = sigPerson("engineer");
    const approved = sigPerson("cao");
    const signatureRows: (string | number)[][] = [
      ["Contractor", "", "", "", "Prepared by", "", "", "", "Checked by", "", "", "", "Approved by", "", "", "", ""],
      ["Contractor Signature & Stamp", "", "", "", prepared.name, "", "", "", checked.name, "", "", "", approved.name, "", "", "", ""],
      ["", "", "", "", prepared.designation, "", "", "", checked.designation, "", "", "", approved.designation, "", "", "", ""],
      ["", "", "", "", prepared.date ? `Date: ${prepared.date}` : "", "", "", "", checked.date ? `Date: ${checked.date}` : "", "", "", "", approved.date ? `Date: ${approved.date}` : "", "", "", "", ""],
    ];
    const billSheet = XLSX.utils.aoa_to_sheet([...letterheadRows, ...meta, header1, header2, ...partARow, ...partBHeader, ...dataRows, ...partBRow, ...deductions, ...signatureRows]);
    /* Live formulas (F-004): amount columns recompute from the sheet's own
       qty × rate cells, and the summary block recomputes from the Part A/B
       subtotal cells — editing a quantity or rate in Excel flows through
       to Net Payable. Cached values keep the file readable before recalc.
       Row layout (1-based): letterhead 1–6, meta 7–17, header1 18,
       header2 19, Part A rows 20–22, Part B header 23, data 24…,
       Part B subtotal, then deductions block. */
    const firstDataRow = 24;
    const lastDataRow = firstDataRow + dataRows.length - 1;
    const partBSubtotalRow = lastDataRow + 1;
    const dedStartRow = partBSubtotalRow + 2; // after the blank separator row
    const setCellFormula = (addr: string, formula: string, cached: number) => {
      const cell = billSheet[addr];
      if (cell) {
        cell.f = formula;
        cell.v = cached;
      }
    };
    const colL = (n: number) => XLSX.utils.encode_col(n);
    dataRows.forEach((_, i) => {
          const r = firstDataRow + i;
          const row = officialRows[i];
          if (!row) return;
          setCellFormula(`${colL(5)}${r}`, `ROUND(D${r}*E${r},2)`, row.boqAmount ?? 0);
          if (row.variationQty) setCellFormula(`${colL(8)}${r}`, `ROUND(G${r}*H${r},2)`, row.variationAmount ?? 0);
          setCellFormula(`${colL(10)}${r}`, `ROUND(J${r}*K${r},2)`, row.uptoAmount ?? 0);
          setCellFormula(`${colL(12)}${r}`, `ROUND(L${r}*M${r},2)`, row.previousAmount ?? 0);
          setCellFormula(`${colL(14)}${r}`, `ROUND(N${r}*O${r},2)`, row.thisAmount ?? 0);
        });
    if (dataRows.length > 0) {
      setCellFormula(`${colL(14)}${partBSubtotalRow}`, `SUM(N${firstDataRow}:N${lastDataRow})`, officialSummary.partB);
    }
    /* Deductions block rows (1-based, col N = 14): Part A, Part B, VAT,
       Civil+VAT, Grand, TDS, VAT-deduction, Retention, MobAdv, Other, Net. */
    const dPartA = dedStartRow + 2;
    const dPartB = dedStartRow + 3;
    const dVat = dedStartRow + 4;
    const dCivil = dedStartRow + 5;
    const dGrand = dedStartRow + 6;
    const dTds = dedStartRow + 7;
    const dVatDed = dedStartRow + 8;
    const dRet = dedStartRow + 9;
    const dMob = dedStartRow + 10;
    const dOther = dedStartRow + 11;
    const dNet = dedStartRow + 12;
    const nCol = colL(13);
    setCellFormula(`${nCol}${dPartB}`, `N${partBSubtotalRow}`, officialSummary.partB);
    setCellFormula(`${nCol}${dVat}`, `ROUND(${nCol}${dPartB}*${STATUTORY.VAT_PCT / 100},2)`, officialSummary.vat);
    setCellFormula(`${nCol}${dCivil}`, `${nCol}${dPartB}+${nCol}${dVat}`, officialSummary.civilWithVat);
    setCellFormula(`${nCol}${dGrand}`, `${nCol}${dPartA}+${nCol}${dCivil}`, officialSummary.grandTotal);
    setCellFormula(`${nCol}${dTds}`, `ROUND(${nCol}${dPartB}*${STATUTORY.TDS_PCT / 100},2)`, officialSummary.tds);
    setCellFormula(`${nCol}${dVatDed}`, `ROUND(${nCol}${dVat}*0.3,2)`, officialSummary.vatDeduction);
    setCellFormula(`${nCol}${dRet}`, `ROUND(${nCol}${dPartB}*${STATUTORY.RETENTION_PCT / 100},2)`, officialSummary.retention);
    setCellFormula(
      `${nCol}${dNet}`,
      `${nCol}${dGrand}-${nCol}${dTds}-${nCol}${dVatDed}-${nCol}${dRet}-${nCol}${dMob}-${nCol}${dOther}`,
      officialSummary.netPayable,
    );
    billSheet["!cols"] = [
      { wch: 6 }, { wch: 52 }, { wch: 10 }, { wch: 12 }, { wch: 14 }, { wch: 16 },
      { wch: 12 }, { wch: 14 }, { wch: 16 }, { wch: 14 }, { wch: 16 }, { wch: 12 },
      { wch: 16 }, { wch: 12 }, { wch: 16 }, { wch: 14 }, { wch: 24 },
    ];
    billSheet["!merges"] = [
      { s: { r: 0, c: 0 }, e: { r: 0, c: 16 } },
      { s: { r: 1, c: 0 }, e: { r: 1, c: 16 } },
      { s: { r: 2, c: 0 }, e: { r: 2, c: 16 } },
      { s: { r: 3, c: 0 }, e: { r: 3, c: 16 } },
      { s: { r: 4, c: 0 }, e: { r: 4, c: 16 } },
    ];
    XLSX.utils.book_append_sheet(wb, billSheet, "Thekka Bill");
    const sumRows: (string | number)[][] = [
      ["SUMMARY OF IPC"],
      ["Part A: PS", officialSummary.partA],
      ["Part B: Civil Work", officialSummary.partB],
      [`VAT @ ${STATUTORY.VAT_PCT}%`, officialSummary.vat],
      ["Total with VAT & PS", officialSummary.grandTotal],
      [],
      [`TDS ${STATUTORY.TDS_PCT}%`, officialSummary.tds],
      ["30% VAT Deduction", officialSummary.vatDeduction],
      [`Retention ${STATUTORY.RETENTION_PCT}%`, officialSummary.retention],
      ["Mobilization/Other Deductions", officialSummary.mobAdvance + officialSummary.otherDeductions],
      ["Net Payable Amount", officialSummary.netPayable],
      [],
      [`Contingency @ ${STATUTORY.TP_PCT}% of Civil Work (separate budget line)`, officialSummary.contingency3],
      ["Completion of Work % Upto This IPC", `${fmt(officialSummary.completionPct)}%`],
      ["Amount in words (Net Payable)", amountWords(officialSummary.netPayable)],
    ];
    const sumSheet = XLSX.utils.aoa_to_sheet(sumRows);
    sumSheet["!cols"] = [{ wch: 58 }, { wch: 24 }];
    /* Live links (F-004): the summary sheet mirrors the bill sheet's own
       deduction-block cells so both sheets always agree. Layout (1-based):
       title 1, Part A 2, Part B 3, VAT 4, Grand 5, blank 6, TDS 7,
       VAT-deduction 8, Retention 9, Mob/Other 10, Net 11, blank 12,
       Contingency 13, Completion % 14, Amount in words 15. */
    {
      const setSumF = (addr: string, formula: string, cached: number) => {
        const cell = sumSheet[addr];
        if (cell) {
          cell.f = formula;
          cell.v = cached;
        }
      };
      setSumF("B2", `'Thekka Bill'!${nCol}${dPartA}`, officialSummary.partA);
      setSumF("B3", `'Thekka Bill'!${nCol}${dPartB}`, officialSummary.partB);
      setSumF("B4", `'Thekka Bill'!${nCol}${dVat}`, officialSummary.vat);
      setSumF("B5", `'Thekka Bill'!${nCol}${dGrand}`, officialSummary.grandTotal);
      setSumF("B7", `'Thekka Bill'!${nCol}${dTds}`, officialSummary.tds);
      setSumF("B8", `'Thekka Bill'!${nCol}${dVatDed}`, officialSummary.vatDeduction);
      setSumF("B9", `'Thekka Bill'!${nCol}${dRet}`, officialSummary.retention);
      setSumF("B10", `'Thekka Bill'!${nCol}${dMob}+'Thekka Bill'!${nCol}${dOther}`, officialSummary.mobAdvance + officialSummary.otherDeductions);
      setSumF("B11", `'Thekka Bill'!${nCol}${dNet}`, officialSummary.netPayable);
      setSumF("B13", `ROUND(B3*${STATUTORY.TP_PCT / 100},2)`, officialSummary.contingency3);
    }
    XLSX.utils.book_append_sheet(wb, sumSheet, "Summary of IPC");
    const safeLabel = (bill?.label || "IPC").replace(/[^\w-]+/g, "-");
    XLSX.writeFile(wb, `Thekka-Bill-${safeLabel}.xlsx`);
  };

  const toggleExpand = (rowId: string) =>
    setExpanded((x) => (x.includes(rowId) ? x.filter((v) => v !== rowId) : [...x, rowId]));

  /* Items that already carry sub-measurement rows start expanded so the
     field measurements are immediately visible/editable. Seeded per bill
     and re-seeded when a previously-empty item gains rows (e.g. after the
     auto-clone from Estimate) — user collapses afterwards are respected
     because the seed signature only changes when row presence changes. */
  const [expandedSeedKey, setExpandedSeedKey] = useState<string>("");
  useEffect(() => {
    if (!bill) return;
    const withRows = safeItems
      .filter((it) => boqSourceIds(it).some((id) => (bill.measurements?.[id] || []).length > 0))
      .map((it) => it.rowId);
    const seedKey = `${bill.id}:${withRows.join(",")}`;
    if (seedKey === expandedSeedKey) return;
    setExpandedSeedKey(seedKey);
    if (withRows.length) setExpanded((x) => Array.from(new Set([...x, ...withRows])));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [bill, safeItems]);

  /* How many Estimate rows are NOT yet in this IPC item (by content) —
     drives the per-item pull button label. Consolidated lines aggregate
     every source Tab 2 row behind them. */
  const newEstimateRowCount = (item: IpcBoqItem): number => {
    const srcIds = boqSourceIds(item);
    const est = srcIds.flatMap((id) => estimateMeasurements?.[id] || []);
    if (!est.length) return 0;
    const ipcRows = srcIds.flatMap((id) => bill?.measurements?.[id] || []);
    const sig = (r: MeasureRow) =>
      [
        String(r.description ?? "").trim(),
        Number(r.no) || 0,
        Number(r.length) || 0,
        Number(r.breadth) || 0,
        Number(r.height) || 0,
        r.deduction ? 1 : 0,
        String(r.remarks ?? "").trim(),
        r.rebar ? 1 : 0,
        Number(r.dia) || 0,
        Number(r.bars) || 0,
        Number(r.cutLength) || 0,
      ].join("|");
    const seen = new Set(ipcRows.map(sig));
    let count = 0;
    est.forEach((r) => {
      const s = sig(r);
      if (!seen.has(s)) {
        seen.add(s);
        count += 1;
      }
    });
    return count;
  };

  const handlePullItem = (item: IpcBoqItem, mode: "add" | "replace") => {
    if (!onPullItemFromEstimate) return;
    const srcIds = boqSourceIds(item);
    if (mode === "replace") {
      const ipcCount = srcIds.reduce((s, id) => s + (bill?.measurements?.[id] || []).length, 0);
      if (
        ipcCount > 0 &&
        !confirm(
          isUserCommittee
            ? `यो आइटमका सबै ${ipcCount} रनिङ बिल नापी पङ्क्तिहरू इस्टिमेटका नापीहरूले प्रतिस्थापन गर्ने? तपाईंले सम्पादन गरेका नापीहरू हट्नेछन्।`
            : `Replace all ${ipcCount} IPC measurement row(s) for this item with the Estimate Sheet rows? Your edited IPC rows will be discarded.`,
        )
      )
        return;
    }
    /* Pull each source Tab 2 row separately — saved IPC measurements stay
       keyed by the original row ids. */
    srcIds.forEach((id) => onPullItemFromEstimate(activeIndex, id, mode));
    setExpanded((x) => (x.includes(item.rowId) ? x : [...x, item.rowId]));
  };

  const setMode = (item: IpcBoqItem, mode: IpcMeasureMode) => {
    if (!bill) return;
    const nextMode = { ...(bill.measurementMode || {}) };
    boqSourceIds(item).forEach((id) => {
      nextMode[id] = mode;
    });
    onUpdateBill(activeIndex, { measurementMode: nextMode });
    if (mode === "rows") setExpanded((x) => (x.includes(item.rowId) ? x : [...x, item.rowId]));
  };

  const cellKey = (rowId: string, mId: string, field: string) => `${rowId}:${mId}:${field}`;

  /** Excel-style numeric cell: type a number or an expression like =2*5.4. */
  const numericCell = (rowId: string, r: MeasureRow, field: "no" | "length" | "breadth" | "height") => {
    const expr = r[`${field}Expr` as const];
    const key = cellKey(rowId, r.id, field);
    const isEditing = editing === key;
    // Excel-like: blank/0 dimensions render empty (with a "—" placeholder);
    // No. keeps its default "1" until cleared. While editing, show the draft.
    const display = expr || formatCellValueBlank(r[field] || 0);
    const value = isEditing ? (draft[key] ?? display) : display;
    const apply = (raw: string) => {
      const trimmed = raw.trim();
      if (isExpression(trimmed)) {
        const ev = evalExpression(trimmed);
        if (ev !== null) {
          onUpdateSubRow(activeIndex, rowId, r.id, { [field]: ev, [`${field}Expr`]: trimmed } as Partial<MeasureRow>);
          return;
        }
      }
      onUpdateSubRow(activeIndex, rowId, r.id, { [field]: parseCellNumber(trimmed), [`${field}Expr`]: undefined } as Partial<MeasureRow>);
    };
    return (
      <input
        className="measure-input measure-num xl-cell ipc-num-input"
        value={value}
        placeholder="—"
        title={expr ? `${expr} = ${formatCellValue(r[field] || 0)}` : "Type a number or expression, e.g. =2*5.4"}
        disabled={r.rebar}
        onFocus={(e) => {
          setEditing(key);
          setDraft((d) => ({ ...d, [key]: display }));
          e.target.select();
        }}
        onBlur={(e) => {
          setEditing(null);
          setDraft((d) => {
            const next = { ...d };
            delete next[key];
            return next;
          });
          apply(e.target.value);
        }}
        onChange={(e) => {
          const raw = e.target.value;
          setDraft((d) => ({ ...d, [key]: raw }));
          apply(raw);
        }}
        onKeyDown={(e) => {
          if (e.key === "Enter") {
            e.preventDefault();
            (e.target as HTMLInputElement).blur();
          }
        }}
      />
    );
  };

  return (
    <div className="suite-panel print-area" data-print-area="ipc">
      {staffDirectory && (
        <PrintSignatureFooter kind="ipc" directory={staffDirectory} workflow={workflow} executionMode={execMode} />
      )}
      {printHeader && (
        <PrintHeader
          officeName={printHeader.officeName}
          projectName={printHeader.projectName}
          location={printHeader.location}
          totalWards={totalWards}
          fiscalYear={printHeader.fiscalYear}
          completion={printHeader.completion}
          letterhead={printHeader.letterhead}
          municipality={printHeader.municipality}
          extraLine={bill ? `${bill.label}${bill.date ? ` — ${bill.date}` : ""}${bill.note ? ` · ${bill.note}` : ""}` : undefined}
        />
      )}
      <div className="panel-heading">
        <div>
          <div className="section-eyebrow">{isUserCommittee ? "मोड्युल ६ · रनिङ बिल (IPC)" : "MODULE 6 · RUNNING & THEKKA BILL (IPC)"}</div>
          <h2>{isUserCommittee ? "रनिङ बिल (IPC)" : "Running & Thekka Bill (IPC)"}</h2>
          <p>
            {isUserCommittee
              ? "नापी खाताबाट स्वतः लिङ्क गरिएको अन्तरक्रियात्मक रनिङ बिल नापी खाता। सम्पादन गर्नुहोस् — उपभोक्ता समिति बिल सारांश, कार्य सम्पन्न र Excel निर्यात तुरुन्तै अद्यावधिक हुन्छ।"
              : "Interactive IPC measurement sheet auto-linked from the Estimate. All amounts are valued at the Contractor Quoted Rates. Edit No × L × B × H rows — the Thekka Bill summary, Work Completion and Excel export update instantly."}
          </p>
        </div>
        <div className="heading-actions print:hidden">
          <button className="btn btn-outline" onClick={() => onSyncFromEstimate(activeIndex)} title={isUserCommittee ? "इस्टिमेटका उप-नापीहरू यो बिलमा तान्नुहोस् — नछोइएका आइटमहरू स्वतः भरिन्छन्, सम्पादन गरिएका नापीहरू कहिल्यै मेटिँदैनन्" : "Pull Estimate sub-measurements into this bill — untouched items are auto-filled, already-edited IPC rows are never overwritten"}>
          <Download size={15} /> {isUserCommittee ? "इस्टिमेटबाट नापी तान्नुहोस्" : "Pull / Sync from Estimate"}
        </button>
          {!isUserCommittee && (
            <button className="btn btn-outline" onClick={exportOfficialExcel} title="Export the official 16-column Thekka Bill and Summary of IPC sheets (.xlsx)">
              <FileSpreadsheet size={15} /> Export Thekka Bill (.xlsx)
            </button>
          )}
          {onPrintBillingPackage && (
            <button
              type="button"
              className="btn btn-primary print:hidden"
              onClick={onPrintBillingPackage}
              title={isUserCommittee ? "बिलिङ र सम्पन्न प्याकेज A4 मा एकै क्लिकमा प्रिन्ट गर्नुहोस्" : "Print the complete billing & completion package (Tabs 6/7/8) on A4 in one click"}
            >
              <ReceiptText size={15} /> {isUserCommittee ? "बिलिङ र सम्पन्न प्याकेज प्रिन्ट" : "Print Billing / Completion Package"}
            </button>
          )}
          <button className="btn btn-primary" onClick={onAddBill}>
            <Plus size={15} /> Add Running Bill
          </button>
        </div>
      </div>

      {/* Bill selector */}
      <div className="ipc-selector print:hidden">
        {safeBills.map((b, i) => (
          <div key={b.id} className={`ipc-chip ${i === safeActiveIndex ? "active" : ""}`}>
            <button type="button" onClick={() => onSelectBill(i)}>
              {b.label}
              {b.date ? <small>{b.date}</small> : null}
            </button>
            {safeBills.length > 1 && (
              <button type="button" className="ipc-chip-delete" title={isUserCommittee ? "यो बिल मेटाउनुहोस्" : "Delete this bill"} onClick={() => onDeleteBill(i)}>
                <Trash2 size={12} />
              </button>
            )}
          </div>
        ))}
        <button type="button" className="ipc-chip ipc-chip-add" onClick={onAddBill}>
          <Plus size={13} /> {isUserCommittee ? "नयाँ रनिङ बिल" : "New IPC"}
        </button>
      </div>

      {bill ? (
        <>
          {/* Official Thekka Bill header metadata (contract mode only).
              Editable in Draft; read-only once Approved by CAO. */}
          {!isUserCommittee && (
            <div className="ipc-header-card official-ipc-header">
              <div className="official-ipc-header-title">
                <b>{PL("ठेक्का सम्बन्धी बिल", "Thekka Bill / IPC")}</b>
                <span>{headerLocked ? PL("स्वीकृत — पढ्न मात्र", "Approved — read-only") : PL("मस्यौदा — सम्पादन योग्य", "Draft — editable")}</span>
              </div>
              <div className="ipc-header-fields">
                <label className="field wide">
                  <span>Project Name</span>
                  <input value={headerProjectName} disabled={headerLocked} placeholder="Project name" onChange={(e) => onUpdateBill(activeIndex, { projectName: e.target.value })} />
                </label>
                <label className="field">
                  <span>{PL("वडा नं.", "Ward No.")}</span>
                  <select
                    value={normalizeWardLocation(headerWardLocation ?? "", totalWards)}
                    disabled={headerLocked}
                    aria-label={PL("वडा नं.", "Ward No.")}
                    onChange={(e) => onUpdateBill(activeIndex, { wardLocation: e.target.value })}
                  >
                    {buildWardOptions(normalizeTotalWards(totalWards ?? 5)).map((w) => (
                      <option key={w} value={w}>{w}</option>
                    ))}
                    <option value={UNASSIGNED_WARD_VALUE}>{UNASSIGNED_WARD_VALUE}</option>
                  </select>
                </label>
                <label className="field wide">
                  <span>Contractor Name</span>
                  <input value={headerContractorName} disabled={headerLocked} placeholder="Contractor / firm name" onChange={(e) => onUpdateBill(activeIndex, { contractorName: e.target.value })} />
                </label>
                <label className="field wide">
                  <span>Contract ID</span>
                  <input value={bill.contractId ?? completion?.agreementNo ?? printHeader?.completion?.agreementNo ?? ""} disabled={headerLocked} placeholder={contractPlaceholderFor(printHeader?.municipality)} onChange={(e) => onUpdateBill(activeIndex, { contractId: e.target.value })} />
                </label>
                <label className="field">
                  <span>Bill Sequence</span>
                  <select value={billSequenceValue} disabled={headerLocked} onChange={(e) => onUpdateBill(activeIndex, { billSequence: e.target.value })}>
                    {IPC_BILL_SEQUENCES.map((s) => (
                      <option key={s} value={s}>{s}</option>
                    ))}
                    {!IPC_BILL_SEQUENCES.includes(billSequenceValue as (typeof IPC_BILL_SEQUENCES)[number]) && (
                      <option value={billSequenceValue}>{billSequenceValue}</option>
                    )}
                  </select>
                </label>
                <label className="field">
                  <span>Work Order Date (BS)</span>
                  <input value={bill.workOrderDate ?? completion?.workOrderNo ?? printHeader?.completion?.workOrderNo ?? ""} disabled={headerLocked} placeholder="DD/MM/YYYY" onChange={(e) => onUpdateBill(activeIndex, { workOrderDate: e.target.value })} />
                </label>
                <label className="field">
                  <span>Scheduled Completion Date (BS)</span>
                  <input value={bill.scheduledCompletionDate ?? ""} disabled={headerLocked} placeholder="DD/MM/YYYY" onChange={(e) => onUpdateBill(activeIndex, { scheduledCompletionDate: e.target.value })} />
                </label>
                <label className="field">
                  <span>Time Extension / Variation Date (BS)</span>
                  <input value={bill.timeExtensionDate ?? completion?.variationOrderDate ?? printHeader?.completion?.variationOrderDate ?? ""} disabled={headerLocked} placeholder="DD/MM/YYYY" onChange={(e) => onUpdateBill(activeIndex, { timeExtensionDate: e.target.value })} />
                </label>
                <label className="field">
                  <span>Actual Completion Date (BS)</span>
                  <input value={bill.actualCompletionDate ?? completion?.completionDate ?? printHeader?.completion?.completionDate ?? ""} disabled={headerLocked} placeholder="DD/MM/YYYY" onChange={(e) => onUpdateBill(activeIndex, { actualCompletionDate: e.target.value })} />
                </label>
                <label className="field">
                  <span>Completion of Work % Upto This IPC</span>
                  <input value={`${fmt(officialSummary.completionPct)}%`} readOnly aria-label="Completion of Work % Upto This IPC (auto-calculated)" />
                </label>
              </div>
              <div className="ipc-header-fields official-ipc-header-adv">
                <label className="field">
                  <span>Part A: Provisional Sum — This Bill (NRs.)</span>
                  <DecimalInput value={bill.provisionalSumThisBill || 0} placeholder="—" disabled={headerLocked} onChange={(n) => onUpdateBill(activeIndex, { provisionalSumThisBill: n })} />
                </label>
                <label className="field">
                  <span>Material / Equipment Advance &amp; Other Deductions (NRs.)</span>
                  <DecimalInput value={bill.otherDeductions || 0} placeholder="—" disabled={headerLocked} onChange={(n) => onUpdateBill(activeIndex, { otherDeductions: n })} />
                </label>
                <label className="field">
                  <span>Cheque No. (receipt)</span>
                  <input value={bill.chequeNo ?? ""} disabled={headerLocked} placeholder="Cheque no." onChange={(e) => onUpdateBill(activeIndex, { chequeNo: e.target.value })} />
                </label>
                <label className="field">
                  <span>Cheque Date (receipt)</span>
                  <input value={bill.chequeDate ?? ""} disabled={headerLocked} placeholder="DD/MM/YYYY" onChange={(e) => onUpdateBill(activeIndex, { chequeDate: e.target.value })} />
                </label>
              </div>
            </div>
          )}

          {/* Bill header */}
          <div className="ipc-header-card">
            <div className="ipc-header-fields">
              <label className="field">
                <span>{isUserCommittee ? "बिल नं." : "Bill Label"}</span>
                <input value={bill.label ?? ""} onChange={(e) => onUpdateBill(activeIndex, { label: e.target.value })} />
              </label>
              <label className="field">
                <span>{isUserCommittee ? "मिति" : "Bill Date"}</span>
                <input value={bill.date ?? ""} placeholder="DD/MM/YYYY" onChange={(e) => onUpdateBill(activeIndex, { date: e.target.value })} />
              </label>
              <label className="field wide">
                <span>{isUserCommittee ? "टिप्पणी / सम्पन्न कार्य" : "Note / Work Done Up To"}</span>
                <input value={bill.note || ""} placeholder={isUserCommittee ? "उदा. चेनेज ०+१२० सम्मको कार्य" : "e.g. Work done up to chainage 0+120"} onChange={(e) => onUpdateBill(activeIndex, { note: e.target.value })} />
              </label>
            </div>
            <div className="ipc-deductions print:hidden">
              <label className="field">
                <span>{isUserCommittee ? "धरौटी % — ०% (उपभोक्ता समिति)" : "Retention %"}</span>
                <DecimalInput value={bill.retentionPct || 0} placeholder="—" disabled={isUserCommittee} title={isUserCommittee ? "उपभोक्ता समिति मोड — धरौटी रकम ०%" : undefined} onChange={(n) => onUpdateBill(activeIndex, { retentionPct: n })} />
              </label>
              <label className="field">
                <span>{isUserCommittee ? "अग्रिम आयकर (TDS) % — ०% (उपभोक्ता समिति)" : "TDS %"}</span>
                <DecimalInput value={bill.tdsPct || 0} placeholder="—" disabled={isUserCommittee} title={isUserCommittee ? "उपभोक्ता समिति मोड — अग्रिम आयकर (TDS) ०%" : undefined} onChange={(n) => onUpdateBill(activeIndex, { tdsPct: n })} />
              </label>
              <label className="field">
                <span>{isUserCommittee ? "पेश्की फर्छ्यौट (रु.)" : "Mob. Advance Recovery (NRs.)"}</span>
                <DecimalInput value={bill.mobAdvanceRecovery || 0} placeholder="—" onChange={(n) => onUpdateBill(activeIndex, { mobAdvanceRecovery: n })} />
              </label>
              {isUserCommittee && (
                <label className="field">
                  <span>जनसहभागिता प्रतिशत</span>
                  <DecimalInput
                    value={publicContributionPct || 0}
                    placeholder="—"
                    onChange={(n) => onChangePublicContributionPct?.(Math.min(STATUTORY.PUBLIC_CONTRIBUTION_MAX, Math.max(STATUTORY.PUBLIC_CONTRIBUTION_MIN, n)))}
                  />
                </label>
              )}
            </div>
          </div>

          {/* Sub-view tabs (hidden when locked to Tab 6 / Tab 7 by the workspace nav) */}
          {!initialSubView && (
          <div className="ipc-subtabs print:hidden" role="tablist" aria-label="IPC views">
            <button
              type="button"
              role="tab"
              aria-selected={subView === "measure"}
              className={`ipc-subtab ${subView === "measure" ? "active" : ""}`}
              onClick={() => setSubView("measure")}
            >
              <Ruler size={15} /> {isUserCommittee ? "१) रनिङ बिल नापी खाता" : "1) Running Bill — IPC Measurement Sheet"}
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={subView === "summary"}
              className={`ipc-subtab ${subView === "summary" ? "active" : ""}`}
              onClick={() => setSubView("summary")}
            >
              <ListOrdered size={15} /> {isUserCommittee ? "२) उपभोक्ता समिति बिल तथा भुक्तानी सारांश" : "2) Thekka Bill Summary"}
            </button>
          </div>
          )}

          {/* १) IPC Measurement Sheet */}
          <div className={`report-section print-section ${subView === "measure" ? "" : "ipc-view-hidden"}`}>
            <div className="report-title">
              <div>
                <span className="report-letter print:hidden">IPC</span>
                <div>
                  <h3>{measureTitle} — {bill.label}</h3>
                  <p className="print:hidden">
                    {isUserCommittee
                      ? "उप-नापीहरू नापी खाताबाट स्वतः तानिन्छन्। No × L × B × H सम्पादन गर्नुहोस्, कटौती टगल गर्नुहोस्, वा एकमुष्ट परिमाणमा बदल्नुहोस्।"
                      : "Sub-measurements are auto-pulled from the Estimate Sheet. Edit No × L × B × H (expressions like =2*5.4 work), toggle Deduction, or switch an item to a lump-sum quantity."}
                  </p>
                </div>
              </div>
              <span className="row-count print:hidden">{safeItems.length} {isUserCommittee ? "आइटमहरू" : "items"}</span>
            </div>
            <div className="w-full max-w-full overflow-x-auto border border-slate-200 rounded-xl">
              <table className="report-table ipc-table min-w-max">
                <thead>
                  <tr>
                    <th className="print:hidden"></th>
                    <th>{PL("क्र.सं.", "S.N.")}</th>
                    <th>{PL("BOQ आइटम विवरण", "BOQ Item Description")}</th>
                    <th>{PL("एकाइ", "Unit")}</th>
                    <th className="num">{PL("अनुमानित परिमाण", "Estimated Qty")}</th>
                    <th className="num">{PL("अघिल्लो प्रमाणित परिमाण", "Previous Certified Qty")}</th>
                    <th className="num">{PL("यो बिलको परिमाण", "This Bill Qty")}</th>
                    <th className="num">{PL("हालसम्मको परिमाण", "Up-to-Date Qty")}</th>
                    <th className="num">{PL("बाँकी परिमाण", "Remaining Qty")}</th>
                    <th className="num">{PL(`दर (${cur})`, `Rate (${cur})`)}</th>
                    <th className="num">{PL(`हालसम्मको रकम (${cur})`, `Up-to-Date Amount (${cur})`)}</th>
                  </tr>
                </thead>
                <tbody>
                  {calcs.map((c, i) => {
                    const isOpen = expanded.includes(c.item.rowId);
                    /* Consolidated line: expand to every source Tab 2 row's
                       sub-measurements (each tagged with its source id) so
                       nothing is hidden and edits stay keyed by source. */
                    const srcIds = boqSourceIds(c.item);
                    const subGroups = srcIds.map((id) => ({
                      sourceId: id,
                      rows: bill.measurements?.[id] || [],
                    }));
                    const subRows = subGroups.flatMap((g) => g.rows);
                    const mode = ipcItemModeForItem(c.item, bill);
                    const synced = srcIds.some((id) => (bill.syncedRowIds || []).includes(id));
                    const thisQty = ipcEffectiveQtyForItem(c.item, bill);
                    return (
                      <>
                        <tr
                          key={c.item.rowId}
                          className(`${(c.remainingQty ?? 0) < -1e-9 ? "ipc-over-row" : ""} ipc-item-row`)
                          onClick={(e) => {
                            /* Clicking anywhere on the item row (except an
                               interactive control) expands/collapses its
                               sub-measurement table. */
                            const t = e.target as HTMLElement;
                            if (t.closest("button, input, select, textarea, a, label")) return;
                            toggleExpand(c.item.rowId);
                          }}
                        >
                          <td className="print:hidden">
                            <button type="button" className="icon-btn" title={isUserCommittee ? "उप-नापीहरू" : "Sub-measurements"} onClick={() => toggleExpand(c.item.rowId)}>
                              {isOpen ? <ChevronDown size={15} /> : <ChevronRight size={15} />}
                            </button>
                          </td>
                          <td>{i + 1}</td>
                          <td>
                            {c.item.desc}
                            {(c.remainingQty ?? 0) < -1e-9 && <span className="ipc-over-badge">{isUserCommittee ? "सम्झौताभन्दा बढी" : "Excess over agreement"}</span>}
                            {synced && (
                              <span className="ipc-sync-badge print:hidden" title={isUserCommittee ? "उप-नापीहरू नापी खाताबाट तानिएका" : "Sub-measurements pulled from the Estimate Sheet"}>
                                <Link2 size={10} /> {isUserCommittee ? "इस्टिमेटबाट" : "From Estimate"}
                              </span>
                            )}
                            <SpecButton
                              isUC={isUserCommittee}
                              onClick={() => setSpecItem({ desc: c.item.desc, unit: c.item.unit })}
                            />
                            {!isOpen && newEstimateRowCount(c.item as IpcBoqItem) > 0 && (
                                                          <button
                                type="button"
                                className="btn btn-outline ipc-row-pull print:hidden"
                                onClick={() => handlePullItem(c.item, "add")}
                                title={isUserCommittee ? "नयाँ नापी खाता पङ्क्तिहरू यो आइटममा तान्नुहोस्" : "Pull the new Estimate Sheet rows into this IPC item"}
                              >
                                <Download size={12} /> {isUserCommittee ? "इस्टिमेटबाट नापी तान्नुहोस्" : "Pull from Estimate"}
                                <span className="ipc-pull-count">+{newEstimateRowCount(c.item)} {isUserCommittee ? "नयाँ" : "new"}</span>
                              </button>
                            )}
                          </td>
                          <td>{c.item.unit}</td>
                          <td className="num">
                            <span className="ipc-qty-badge">{fmt(c.agreementQty ?? 0)}</span>
                          </td>
                          <td className="num">
                            <span className="ipc-qty-badge ipc-qty-badge-prev">{fmt(c.previousQty ?? 0)}</span>
                          </td>
                          <td className="num">
                            {mode === "lump" && srcIds.length <= 1 ? (
                              <>
                                <DecimalInput
                                  className="ipc-qty-input print:hidden"
                                  value={thisQty || 0}
                                  placeholder="—"
                                  onChange={(n) => onUpdateQty(activeIndex, c.item.rowId, n)}
                                  aria-label={`This bill quantity for ${c.item.desc}`}
                                />
                                <span className="ipc-qty-print">{fmt(thisQty)}</span>
                              </>
                            ) : (
                              <span className="ipc-qty-print ipc-qty-print-always">{fmt(thisQty)}</span>
                            )}
                          </td>
                          <td className="num strong">{fmt(c.upToDateQty ?? 0)}</td>
                                                    <td className={`num ${(c.remainingQty ?? 0) < 0 ? "ipc-negative" : ""}`}>{fmt(c.remainingQty ?? 0)}</td>
                          <td className="num">{money((c.item as IpcBoqItem).rate)}</td>
                          <td className="num strong">{money(c.upToDateAmount ?? 0)}</td>
                        </tr>
                        {isOpen && (
                          <tr key={`${c.item.rowId}-sub`} className="ipc-sub-row print:hidden">
                            <td colSpan={11}>
                              <div className="ipc-sub-wrap">
                                <div className="ipc-sub-head">
                                  <b>{isUserCommittee ? "यो बिलका उप-नापीहरू" : "Sub-measurements for this IPC"}</b>
                                  <span>
                                    {isUserCommittee ? "कुल" : "Total"}: <b>{fmt(measuredTotal(subRows))} {c.item.unit}</b>
                                  </span>
                                  <div className="ipc-mode-toggle" role="tablist" aria-label={isUserCommittee ? "परिमाण प्रविष्टि विधि" : "Quantity entry mode"}>
                                    <button
                                      type="button"
                                      role="tab"
                                      aria-selected={mode === "rows"}
                                      className={`ipc-mode-btn ${mode === "rows" ? "active" : ""}`}
                                      onClick={() => setMode(c.item as IpcBoqItem, "rows")}
                                    >
                                      <Ruler size={12} /> {isUserCommittee ? "विस्तृत (No × L × B × H)" : "Detailed (No × L × B × H)"}
                                    </button>
                                    <button
                                      type="button"
                                      role="tab"
                                      aria-selected={mode === "lump"}
                                      className={`ipc-mode-btn ${mode === "lump" ? "active" : ""}`}
                                      onClick={() => setMode(c.item as IpcBoqItem, "lump")}
                                    >
                                      {isUserCommittee ? "एकमुष्ट परिमाण" : "Lump Sum Qty"}
                                    </button>
                                  </div>
                                  {mode === "rows" && (
                                    <>
                                      <button
                                        type="button"
                                        className="btn btn-outline"
                                        onClick={() => handlePullItem(c.item, "add")}
                                        title={isUserCommittee ? "यो बिलमा नभएका नापी खाता पङ्क्तिहरू थप्नुहोस् — सम्पादन गरिएका नापीहरू अछुतो रहन्छन्" : "Append Estimate rows that are not yet in this IPC — edited IPC rows stay untouched"}
                                      >
                                        <Download size={13} /> {isUserCommittee ? "इस्टिमेटबाट नापी तान्नुहोस्" : "Pull from Estimate"}
                                        {newEstimateRowCount(c.item) > 0 && (
                                          <span className="ipc-pull-count">+{newEstimateRowCount(c.item)} {isUserCommittee ? "नयाँ" : "new"}</span>
                                        )}
                                      </button>
                                      {subRows.length > 0 && (
                                        <button
                                          type="button"
                                          className="btn btn-outline"
                                          onClick={() => handlePullItem(c.item, "replace")}
                                          title={isUserCommittee ? "नापीहरू हटाएर नापी खाता पङ्क्तिहरू पुनः प्रतिलिपि गर्नुहोस्" : "Discard the IPC rows and re-clone the Estimate Sheet rows for this item"}
                                        >
                                          <RefreshCw size={13} /> {isUserCommittee ? "इस्टिमेट पङ्क्तिहरूले प्रतिस्थापन गर्नुहोस्" : "Replace with Estimate Rows"}
                                        </button>
                                      )}
                                      <button type="button" className="btn btn-outline" onClick={() => onAddSubRow(activeIndex, srcIds[0] || c.item.rowId)}>
                                        <Plus size={13} /> {isUserCommittee ? "+ नापी पङ्क्ति थप्नुहोस्" : "+ Add Measurement Row"}
                                      </button>
                                    </>
                                  )}
                                </div>
                                {mode === "lump" ? (
                                  <div className="ipc-lump-wrap">
                                    {srcIds.length > 1 ? (
                                      <>
                                        <p className="muted-cell">
                                          {isUserCommittee
                                            ? "एकीकृत आइटम — एकमुष्ट परिमाणहरू तल प्रत्येक स्रोत पङ्क्ति अनुसार प्रविष्ट गरिन्छन्; बिलको कुल तिनको जम्मा हो।"
                                            : "Consolidated item — lump quantities are entered per source row below; the bill total is their sum."}
                                        </p>
                                        {srcIds.map((id, si) => (
                                          <label className="field" key={id}>
                                            <span>
                                              {isUserCommittee ? `स्रोत ${si + 1} — यो बिलको परिमाण (${c.item.unit})` : `Source ${si + 1} — This Bill Qty (${c.item.unit})`}
                                            </span>
                                            <DecimalInput
                                              value={ipcEffectiveQty(c.item as IpcBoqItem, bill) || 0}
                                              placeholder="—"
                                              onChange={(n) => onUpdateQty(activeIndex, id, n)}
                                            />
                                          </label>
                                        ))}
                                      </>
                                    ) : (
                                      <label className="field">
                                        <span>{isUserCommittee ? `यो बिलको परिमाण (${c.item.unit}) — एकमुष्ट` : `This Bill Qty (${c.item.unit}) — lump sum`}</span>
                                        <DecimalInput
                                          value={thisQty || 0}
                                          placeholder="—"
                                          onChange={(n) => onUpdateQty(activeIndex, c.item.rowId, n)}
                                        />
                                      </label>
                                    )}
                                    <p className="muted-cell">
                                      {isUserCommittee
                                        ? "एकमुष्ट प्रविष्टि — तलका विस्तृत पङ्क्तिहरू राखिन्छन् तर गणना हुँदैनन्। No × L × B × H पङ्क्तिहरूबाट बिल गर्न “विस्तृत” मा फर्कनुहोस्।"
                                        : "Lump-sum entry — the detailed rows below are kept but not counted. Switch back to “Detailed” to bill from No × L × B × H rows."}
                                    </p>
                                  </div>
                                ) : subRows.length ? (
                                  <div className="w-full max-w-full overflow-x-auto border border-slate-200 rounded-xl">
                                    <table className="report-table ipc-sub-table min-w-max">
                                      <thead>
                                        <tr>
                                          <th>{isUserCommittee ? "उप-विवरण / स्थान" : "Sub-Description / Location"}</th>
                                          <th className="num">No.</th>
                                          <th className="num">L</th>
                                          <th className="num">B</th>
                                          <th className="num">H</th>
                                          <th className="num">{isUserCommittee ? "पङ्क्ति परिमाण" : "Row Qty"}</th>
                                          <th>{isUserCommittee ? "कैफियत" : "Remarks"}</th>
                                          <th className="print:hidden">{isUserCommittee ? "कटौती" : "Deduction"}</th>
                                          <th className="print:hidden"></th>
                                        </tr>
                                      </thead>
                                      <tbody>
                                      {subGroups.flatMap((g, gi) =>
                                        (Array.isArray(g.rows) ? g.rows : []).map((m) => (
                                          <tr key={`${g.sourceId}:${m.id}`} className={m.deduction ? "row-deduction" : ""}>
                                            <td>
                                              <input
                                                className="measure-input measure-desc xl-cell"
                                                value={m.description}
                                                placeholder={isUserCommittee ? "स्थान / चेनेज…" : "Location / chainage…"}
                                                onFocus={(e) => e.currentTarget.select()}
                                                onChange={(e) => onUpdateSubRow(activeIndex, g.sourceId, m.id, { description: e.target.value })}
                                              />
                                              {srcIds.length > 1 && (
                                                <span className="ipc-sync-badge print:hidden" title={isUserCommittee ? "यो एकीकृत पङ्क्ति पछाडिको स्रोत नापी खाता पङ्क्ति" : "Source Tab 2 row behind this consolidated line"}>
                                                  {isUserCommittee ? "स्रोत" : "Src"} {gi + 1}
                                                </span>
                                              )}
                                            </td>
                                            <td className="num">{numericCell(g.sourceId, m, "no")}</td>
                                            <td className="num">{numericCell(g.sourceId, m, "length")}</td>
                                            <td className="num">{numericCell(g.sourceId, m, "breadth")}</td>
                                            <td className="num">{numericCell(g.sourceId, m, "height")}</td>
                                            <td className="num strong">
                                              {m.deduction ? "−" : ""}
                                              {fmt(rowQtyAbs(m))}
                                            </td>
                                            <td>
                                              <input
                                                className="measure-input xl-cell xl-remarks"
                                                value={m.remarks || ""}
                                                placeholder={isUserCommittee ? "कैफियत…" : "Remarks…"}
                                                onFocus={(e) => e.currentTarget.select()}
                                                onChange={(e) => onUpdateSubRow(activeIndex, g.sourceId, m.id, { remarks: e.target.value })}
                                              />
                                            </td>
                                            <td className="print:hidden">
                                              <input
                                                type="checkbox"
                                                checked={!!m.deduction}
                                                title={isUserCommittee ? "कटौती — कुलबाट घटाउनुहोस्" : "Deduction — subtract from total"}
                                                onChange={(e) => onUpdateSubRow(activeIndex, g.sourceId, m.id, { deduction: e.target.checked })}
                                              />
                                            </td>
                                            <td className="print:hidden">
                                              <button type="button" className="icon-btn delete" title={isUserCommittee ? "नापी पङ्क्ति मेटाउनुहोस्" : "Delete measurement row"} onClick={() => onDeleteSubRow(activeIndex, g.sourceId, m.id)}>
                                                <Trash2 size={13} />
                                              </button>
                                            </td>
                                          </tr>
                                        )),
                                      )}
                                    {/* Total in <tbody> (not <tfoot>) so it prints
                                        exactly ONCE — a <tfoot> repeats on every page. */}
                                    <tr>
                                      <td colSpan={5}>{isUserCommittee ? "यो बिलको परिमाण (Σ पङ्क्तिहरू)" : "This Bill Qty (Σ rows)"}</td>
                                      <td className="num strong">{fmt(measuredTotal(subRows))}</td>
                                      <td colSpan={3} className="print:hidden"></td>
                                    </tr>
                                    </tbody>
                                  </table>
                                  </div>
                                ) : (
                                  <p className="muted-cell">
                                    {isUserCommittee
                                      ? "अझै उप-नापी पङ्क्तिहरू छैनन् — माथि पङ्क्तिहरू थप्नुहोस्, वा यो आइटमका नापी खाता पङ्क्तिहरू प्रतिलिपि गर्न “इस्टिमेटबाट नापी तान्नुहोस्” प्रयोग गर्नुहोस्।"
                                      : "No sub-measurement rows yet — add rows above, or use “Pull from Estimate” to clone the Estimate Sheet rows for this item."}
                                  </p>
                                )}
                              </div>
                            </td>
                          </tr>
                        )}
                      </>
                    );
                  })}
                  {!safeItems.length && (
                    <tr>
                      <td colSpan={11} className="muted-cell">
                        {isUserCommittee
                          ? "पहिले मोड्युल २ / ३ मा BOQ आइटमहरू थप्नुहोस् — तिनीहरू यहाँ स्वतः देखिन्छन्।"
                          : "Add BOQ items in Module 2 / 3 first — they appear here automatically."}
                      </td>
                    </tr>
                  )}
                {/* Total in <tbody> (not <tfoot>) so it prints exactly ONCE
                    at the very bottom — a <tfoot> repeats on every page. */}
                <tr>
                  <td colSpan={10} className="num">{PL(`हालसम्म सम्पन्न कार्यको कुल मूल्य (${cur})`, `Total Up-to-Date Work Done Value (${cur})`)}</td>
                  <td className="num strong">{money(summary.upToDateGross)}</td>
                </tr>
                </tbody>
              </table>
            </div>
          </div>

          {/* Cross-link: Tab 6 (Running Bill) → Tab 7 (Thekka Bill) */}
          {initialSubView === "measure" && onNavigateTab && (
            <div className="ipc-crosslink print:hidden">
              <span>{isUserCommittee ? "नापी सकिएपछि भुक्तानी सारांश हेर्नुहोस्:" : "Measurements done? Open the payment summary:"}</span>
              <button type="button" className="btn btn-primary" onClick={() => onNavigateTab("thekkabill")}>
                <ListOrdered size={15} /> {isUserCommittee ? "७. उपभोक्ता समिति बिल →" : "7. Thekka Bill →"}
              </button>
            </div>
          )}

          {/* Official 16-column Thekka Bill (contract mode only) */}
          {!isUserCommittee && (
            <div className={`report-section print-section ${subView === "summary" ? "" : "ipc-view-hidden"}`}>
              <div className="report-title">
                <div>
                  <span className="report-letter print:hidden">
                    <ReceiptText size={14} />
                  </span>
                  <div>
                    <h3>{PL("ठेक्का सम्बन्धी बिल", "Thekka Bill")} — {bill.label}</h3>
                    <p className="print:hidden">
                      Official 16-column IPC — Part A: Provisional Sum · Part B: Civil Works. This Bill Qty = Upto Date Qty − Previous Qty.
                    </p>
                  </div>
                </div>
                <span className="row-count print:hidden">{officialRows.length} items</span>
              </div>
              <div className="w-full max-w-full overflow-x-auto border border-slate-200 rounded-xl official-ipc-wrap">
                <table className="report-table official-ipc-table min-w-max">
                  <thead>
                    <tr>
                      <th rowSpan={2}>{PL("क्र.सं.", "SN")}</th>
                      <th rowSpan={2}>{PL("कामको विवरण", "Description of Work")}</th>
                      <th rowSpan={2}>{PL("एकाइ", "Unit")}</th>
                      <th colSpan={3}>{PL("परिमाण सूची बमोजिम", "As per BoQ")}</th>
                      <th colSpan={3}>{PL("भेरिएसन भएकोमा", "As per Variation")}</th>
                      <th colSpan={2}>{PL("हालसम्म अद्यावधिक काम", "Upto Date Work Done")}</th>
                      <th colSpan={2}>{PL("अघिल्लो बिलमा चढेको", "Previous Bill")}</th>
                      <th colSpan={2}>{PL("हाल भएको काम", "This Bill (Current IPC)")}</th>
                      <th rowSpan={2}>{PL("बाँकी परिमाण", "Remaining Qty")}</th>
                      <th rowSpan={2}>{PL("कैफियत", "Remarks")}</th>
                    </tr>
                    <tr>
                      <th className="num">{PL("परिमाण", "Qty")}</th>
                      <th className="num">{PL("सम्झौता दर", "Contract Rate")}</th>
                      <th className="num">{PL("रकम", "Amount")}</th>
                      <th className="num">{PL("परिमाण", "Qty")}</th>
                      <th className="num">{PL("स्वीकृत दर", "Approved Rate")}</th>
                      <th className="num">{PL("रकम", "Amount")}</th>
                      <th className="num">{PL("परिमाण", "Qty")}</th>
                      <th className="num">{PL("रकम", "Amount")}</th>
                      <th className="num">{PL("परिमाण", "Qty")}</th>
                      <th className="num">{PL("रकम", "Amount")}</th>
                      <th className="num">{PL("परिमाण", "Qty")}</th>
                      <th className="num">{PL("रकम", "Amount")}</th>
                    </tr>
                  </thead>
                  <tbody>
                    <tr className="official-ipc-part-row">
                      <td colSpan={17}>Part A: Provisional Sum</td>
                    </tr>
                    <tr className="official-ipc-ps-row">
                      <td>—</td>
                      <td>Provisional Sum (This Bill)</td>
                      <td>LS</td>
                      <td className="num">—</td>
                      <td className="num">—</td>
                      <td className="num">—</td>
                      <td className="num">—</td>
                      <td className="num">—</td>
                      <td className="num">—</td>
                      <td className="num">—</td>
                      <td className="num">—</td>
                      <td className="num">—</td>
                      <td className="num">—</td>
                      <td className="num">—</td>
                      <td className="num strong">{money(officialSummary.partA)}</td>
                      <td className="num">—</td>
                      <td></td>
                    </tr>
                    <tr className="official-ipc-subtotal-row">
                      <td></td>
                      <td>Sub-Total (A): Provisional Sum</td>
                      <td></td>
                      <td className="num"></td>
                      <td className="num"></td>
                      <td className="num"></td>
                      <td className="num"></td>
                      <td className="num"></td>
                      <td className="num"></td>
                      <td className="num"></td>
                      <td className="num"></td>
                      <td className="num"></td>
                      <td className="num"></td>
                      <td className="num"></td>
                      <td className="num strong">{money(officialSummary.partA)}</td>
                      <td className="num"></td>
                      <td></td>
                    </tr>
                    <tr className="official-ipc-part-row">
                      <td colSpan={17}>Part B: Civil Works</td>
                    </tr>
                    {officialRows.map((r) => (
                                          <tr key={r.item?.rowId ?? r.sn} className={(r.remainingQty ?? 0) < -1e-9 ? "ipc-over-row" : ""}>
                                            <td>{r.sn}</td>
                                            <td>
                                              {r.item?.desc ?? ""}
                                              {(r.remainingQty ?? 0) < -1e-9 && <span className="ipc-over-badge">Excess over agreement</span>}
                                            </td>
                                            <td>{r.item?.unit ?? ""}</td>
                                            <td className="num">{fmt(r.boqQty ?? 0)}</td>
                                            <td className="num">{money(r.boqRate ?? 0)}</td>
                                            <td className="num">{money(r.boqAmount ?? 0)}</td>
                                            <td className="num">{r.variationQty ? fmt(r.variationQty ?? 0) : "—"}</td>
                                            <td className="num">{r.variationQty ? money(r.variationRate ?? 0) : "—"}</td>
                                            <td className="num">{r.variationQty ? money(r.variationAmount ?? 0) : "—"}</td>
                                            <td className="num strong">{fmt(r.uptoQty ?? 0)}</td>
                                            <td className="num strong">{money(r.uptoAmount ?? 0)}</td>
                                            <td className="num">{fmt(r.previousQty ?? 0)}</td>
                                            <td className="num">{money(r.previousAmount ?? 0)}</td>
                                            <td className="num strong">{fmt(r.thisQty ?? 0)}</td>
                                            <td className="num strong">{money(r.thisAmount ?? 0)}</td>
                                            <td className={`num ${(r.remainingQty ?? 0) < 0 ? "ipc-negative" : ""}`}>{fmt(r.remainingQty ?? 0)}</td>
                        <td>
                          <input
                            className="measure-input xl-cell official-ipc-remarks print:hidden"
                            value={r.remarks}
                            placeholder="Remarks…"
                            disabled={headerLocked}
                            onFocus={(e) => e.currentTarget.select()}
                            onChange={(e) => {
                              const nextRemarks = { ...(bill.remarks || {}) };
                              boqSourceIds(r.item as IpcBoqItem).forEach((id) => {
                                                              nextRemarks[id] = e.target.value;
                                                            });
                              onUpdateBill(activeIndex, { remarks: nextRemarks });
                            }}
                            aria-label={`Remarks for ${r.item?.desc ?? ""}`}
                            />
                          <span className="official-ipc-remarks-print">{r.remarks}</span>
                        </td>
                      </tr>
                    ))}
                    {!officialRows.length && (
                      <tr>
                        <td colSpan={17} className="muted-cell">
                          Add BOQ items in Module 2 / 3 first — they appear here automatically.
                        </td>
                      </tr>
                    )}
                  {/* Sub-total in <tbody> (not <tfoot>) so it prints exactly
                      ONCE at the very bottom — a <tfoot> repeats on every page. */}
                  <tr className="official-ipc-subtotal-row">
                    <td colSpan={14} className="num">Sub-Total (B): Civil Works (This Bill)</td>
                    <td className="num strong">{money(officialSummary.partB)}</td>
                    <td colSpan={2}></td>
                  </tr>
                  </tbody>
                </table>
              </div>
            </div>
          )}

          {/* २) Thekka Bill / IPC Summary */}
          <div className={`report-section print-section ${subView === "summary" ? "" : "ipc-view-hidden"}`}>
            {initialSubView === "summary" && onNavigateTab && (
              <div className="ipc-crosslink print:hidden">
                <span>{isUserCommittee ? "क्षेत्र नापी सम्पादन गर्न:" : "Edit field measurements:"}</span>
                <button type="button" className="btn btn-outline" onClick={() => onNavigateTab("runningbill")}>
                  <Ruler size={15} /> {isUserCommittee ? "← ६. रनिङ बिल" : "← 6. Running Bill"}
                </button>
              </div>
            )}
            <div className="report-title">
              <div>
                <span className="report-letter print:hidden">
                  <ReceiptText size={14} />
                </span>
                <div>
                  <h3>{billTitle} — {bill.label}</h3>
                  <p className="print:hidden">
                    {isUserCommittee
                      ? `नापी खाताबाट स्वतः गणना — हालको कुल रकम, VAT १३% (छनौट), धरौटी ०%, TDS ०% र जनसहभागिता कट्टी।`
                      : `Auto-calculated live from the measurement sheet — Current Gross, VAT ${STATUTORY.VAT_PCT}% (${effectiveVatMode === "full" ? "Full Contract" : "Selective"}), Retention, TDS & Advance Recovery.`}
                  </p>
                </div>
              </div>
            </div>
            <div className="thekka-card">
              <div className="thekka-line">
                <span>{PL("कुल कार्य सम्पन्न मूल्य (हालसम्म)", "Gross IPC Work Done (Up-to-Date)")}</span>
                <b>{cur} {money(summary.upToDateGross)}</b>
              </div>
              <div className="thekka-line">
                <span>{PL("घटाउनुहोस्: अघिल्लो प्रमाणित रकम", "Less: Previous Certified Amount")}</span>
                <b>{cur} {money(summary.previousCertified)}</b>
              </div>
              <div className="thekka-line thekka-subtotal">
                <span>{PL("हालको कुल बिल रकम (यो IPC)", "Current Gross Bill Amount (This IPC)")}</span>
                <b>{cur} {money(summary.currentGross)}</b>
              </div>
              <div className="thekka-line">
                <span>{PL("थप्नुहोस्: VAT १३% (छनौट)", `Add: VAT ${STATUTORY.VAT_PCT}% (${effectiveVatMode === "full" ? "Full Contract VAT" : "Selective VAT"})`)}</span>
                <b>{cur} {money(summary.vat)}</b>
              </div>
              <div className="thekka-line">
                <span>{PL(`घटाउनुहोस्: धरौटी रकम ${fmt(bill.retentionPct)}%`, `Less: Retention Money ${fmt(bill.retentionPct)}%`)}</span>
                <b>{cur} {money(summary.retention)}</b>
              </div>
              <div className="thekka-line">
                <span>{PL(`घटाउनुहोस्: अग्रिम आयकर (TDS) ${fmt(bill.tdsPct)}%`, `Less: Advance Tax (TDS) ${fmt(bill.tdsPct)}%`)}</span>
                <b>{cur} {money(summary.tds)}</b>
              </div>
              <div className="thekka-line">
                <span>{PL("घटाउनुहोस्: पेश्की फर्छ्यौट", "Less: Mobilization Advance Recovery")}</span>
                <b>{cur} {money(summary.mobAdvanceRecovery)}</b>
              </div>
              {isUserCommittee ? (
                <>
                  <div className="thekka-line thekka-subtotal">
                    <span>कुल लागत (सामग्री VAT सहित)</span>
                    <b>{cur} {money(summary.netPayable)}</b>
                  </div>
                  <div className="thekka-line">
                    <span>घटाउनुहोस्: जनसहभागिता {fmt(publicContributionPct ?? 10)}%</span>
                    <b>{cur} {money(summary.publicContribution)}</b>
                  </div>
                  <div className="thekka-net">
                    <span>गाउँपालिकाले भुक्तानी गर्ने खुद रकम</span>
                    <b>{cur} {money(summary.netMunicipalityPayable)}</b>
                  </div>
                  <div className="thekka-words">
                    <span>शब्दमा रकम</span>
                    <b>{amountWords(summary.netMunicipalityPayable)}</b>
                  </div>
                </>
              ) : (
                <>
                  <div className="thekka-net">
                    <span>Net Payable to Contractor</span>
                    <b>NRs. {money(summary.netPayable)}</b>
                  </div>
                  <div className="thekka-words">
                    <span>Amount in words</span>
                    <b>{amountWords(summary.netPayable)}</b>
                  </div>
                </>
              )}
              <div className="thekka-note print:hidden">
                <Calculator size={13} />{" "}
                {isUserCommittee
                  ? "उपभोक्ता समिति मोड: धरौटी र TDS ०% छन्; जनसहभागिता यो बिलबाट कट्टी हुन्छ। नापी खातामा सम्पादन गरिएको प्रत्येक परिमाण यहाँ तुरुन्तै आउँछ।"
                  : "Retention, TDS % and advance recovery are editable above and saved with this bill. Every quantity edited in the measurement sheet flows here instantly."}
              </div>
            </div>

            {/* Official Summary of IPC & Nepal Govt tax/deduction box (contract mode only) */}
            {!isUserCommittee && (
              <div className="thekka-card official-summary-card">
                <div className="official-summary-head">
                  <b>SUMMARY OF IPC</b>
                  <span>Auto-calculated from This Bill amounts</span>
                </div>
                <div className="thekka-line">
                  <span>Part A: Provisional Sum (This Bill)</span>
                  <b>NRs. {money(officialSummary.partA)}</b>
                </div>
                <div className="thekka-line">
                  <span>Part B: Civil Work Sub-Total (This Bill)</span>
                  <b>NRs. {money(officialSummary.partB)}</b>
                </div>
                <div className="thekka-line">
                  <span>VAT @ {STATUTORY.VAT_PCT}% on Civil Work (B)</span>
                  <b>NRs. {money(officialSummary.vat)}</b>
                </div>
                <div className="thekka-line thekka-subtotal">
                  <span>Total Civil Work with VAT (B + VAT)</span>
                  <b>NRs. {money(officialSummary.civilWithVat)}</b>
                </div>
                <div className="thekka-line thekka-subtotal">
                  <span>Grand Total with PS (A + B + VAT)</span>
                  <b>NRs. {money(officialSummary.grandTotal)}</b>
                </div>
                <div className="thekka-line">
                  <span>Less: TDS @ {STATUTORY.TDS_PCT}% (on Civil Work Sub-Total B)</span>
                  <b>NRs. {money(officialSummary.tds)}</b>
                </div>
                <div className="thekka-line">
                  <span>Less: VAT Deduction @ 30% of VAT Amount (FCGO withholding)</span>
                  <b>NRs. {money(officialSummary.vatDeduction)}</b>
                </div>
                <div className="thekka-line">
                  <span>Less: Retention Money @ {STATUTORY.RETENTION_PCT}% of Civil Work Sub-Total B</span>
                  <b>NRs. {money(officialSummary.retention)}</b>
                </div>
                <div className="thekka-line">
                  <span>Less: Mobilization Advance Deduction</span>
                  <b>NRs. {money(officialSummary.mobAdvance)}</b>
                </div>
                <div className="thekka-line">
                  <span>Less: Material / Equipment Advance &amp; Other Deductions</span>
                  <b>NRs. {money(officialSummary.otherDeductions)}</b>
                </div>
                <div className="thekka-net">
                  <span>Net Payable Amount</span>
                  <b>NRs. {money(officialSummary.netPayable)}</b>
                </div>
                <div className="thekka-words">
                  <span>Amount in words</span>
                  <b>{amountWords(officialSummary.netPayable)}</b>
                </div>
                <div className="thekka-line official-contingency-line">
                  <span>Contingency @ {STATUTORY.TP_PCT}% of Civil Work (separate budget line)</span>
                  <b>NRs. {money(officialSummary.contingency3)}</b>
                </div>
                <div className="thekka-note print:hidden">
                  <Calculator size={13} /> Net Payable = Grand Total with PS − (TDS {STATUTORY.TDS_PCT}% + 30% VAT Deduction + {STATUTORY.RETENTION_PCT}% Retention + Mobilization/Other Deductions). Mobilization &amp; other deductions are editable in the header above.
                </div>
              </div>
            )}
          </div>
          <WorkflowStamp workflow={workflow} executionMode={execMode} />
          {staffDirectory && (
            <IpcSignatureBlock directory={staffDirectory} workflow={workflow} executionMode={execMode} />
          )}
          {/* Receipt acknowledgement (contract mode) — printed with the bill */}
          {!isUserCommittee && (
            <div className="ipc-receipt">
              <p>
                Received the above amount of NRs. {money(officialSummary.netPayable)} as per this bill — Cheque No. {bill.chequeNo || "…………"}, Date: {bill.chequeDate || "…………"}.
              </p>
            </div>
          )}
        </>
      ) : (
        <div className="empty-state">
          <div className="empty-icon">
            <ReceiptText size={26} />
          </div>
          <b>{isUserCommittee ? "अझै रनिङ बिल छैन" : "No running bill yet"}</b>
          <span>{isUserCommittee ? "रनिङ बिल १ बनाउनुहोस् — यसका नापी पङ्क्तिहरू नापी खाताबाट स्वतः भरिन्छन्।" : "Create IPC-1 — its measurement rows are auto-filled from the Estimate Sheet."}</span>
          <button className="btn btn-primary" onClick={onAddBill}>
            <Plus size={15} /> {isUserCommittee ? "रनिङ बिल १ बनाउनुहोस्" : "Create IPC-1"}
          </button>
        </div>
      )}
      <SpecDrawer item={specItem} isUC={isUserCommittee} onClose={() => setSpecItem(null)} />
    </div>
  );
}
