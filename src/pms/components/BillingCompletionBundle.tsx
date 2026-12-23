import { useState } from "react";
import { Printer, X, Check } from "lucide-react";
import {
  type CompletionSettings,
  type ExecutionMode,
  type FinalBillSettings,
  type IpcBill,
  type IpcBoqItem,
  computeCompletionItems,
  computeCompletionTotals,
  computeFinalBill,
  computeIpcItems,
  computeIpcSummary,
  computeOfficialIpcRows,
  computeOfficialIpcSummary,
  clampPublicContributionPct,
} from "@/lib/estimate";
import { formatMoney, formatNum, type Precision } from "@/lib/format";
import { formatDisplayProjectCode } from "@/lib/projects";
import type { LetterheadSettings } from "@/lib/letterhead";
import type { MunicipalityProfile } from "@/lib/municipality";
import type { StaffDirectory, WorkflowState } from "@/lib/auth";
import { pickPrintLabel } from "@/lib/printLabels";
import { useExecutionMode } from "@/pms/context/ExecutionModeContext";
import OfficialLetterhead from "@/pms/components/OfficialLetterhead";
import PrintHeaderModeToggle, { type PrintHeaderMode } from "@/pms/components/PrintHeaderModeToggle";
import { BillingSignatureBlock, CompletionSignatureBlock } from "@/pms/components/SignatureBlocks";
import { cleanPrintProjectName } from "@/pms/components/FullEstimateBundle";
import "./BillingCompletionBundle.css";

/* =====================================================================
   Print Billing & Completion Package — Complete Billing & Completion
   ---------------------------------------------------------------------
   Pure presentation layer: it only READS the already-computed workspace
   figures (IPC calcs, official Thekka rows, completion/variation rows,
   final-bill settlement, project photos) and renders the selected
   post-award documents sequentially inside #billing-completion-bundle-print
   for one A4 print job. It never writes workspace_state or
   master_settings, and it strictly preserves the execution-mode rules:
     - contract (Tender) → Pure English UI & print. 15% Contractor
       Overhead is already embedded in the BoQ/IPC unit rates; 13% VAT
       on the gross bill amount; 5% Retention Money (धरौटी) and 1.5%
       TDS (अग्रिम आयकर) deducted; NO People's Participation rows.
     - user_committee → Pure Nepali UI & print. 0% Contractor Overhead;
       13% VAT only on isVatable purchased materials (already baked
       into the passed vatableShare); proportional Public Contribution
       (जनसहभागिता कट्टी) deducted by the approved ratio; 0% Retention
       Money and 0% TDS.
   Header: respects the shared With Letterhead (3-column crimson
   municipal letterhead) vs Blank Pad (38mm empty top spacer) toggle
   stamped on <body data-print-header-mode> — see
   BillingCompletionBundle.css. Signatures: ONE clean horizontal line
   per column (border-t border-slate-800, min-h-[34px], no double top
   border) at the bottom of every document:
     - Tab 6 & Tab 7: PREPARED BY (blank) · CHECKED BY · REVIEWED BY ·
       APPROVED BY (BillingSignatureBlock).
     - Tab 8: CHECKED BY · REVIEWED BY · APPROVED BY + Official Office
       Stamp Box (कार्यालयको छाप) — STRICTLY NO Contractor signature
       (CompletionSignatureBlock).
   ===================================================================== */

export type BillingSectionId = "ipc" | "payment" | "completion";

export const BILLING_SECTIONS: Array<{
  id: BillingSectionId;
  en: string;
  ne: string;
  hintEn: string;
  hintNe: string;
}> = [
  {
    id: "ipc",
    en: "Running Bill / IPC Measurement & Abstract (Tab 6)",
    ne: "रनिङ बिल / IPC नापी र सारांश (ट्याब ६)",
    hintEn: "BoQ Qty · Previous / Current / Cumulative Qty · Unit Rate · Previous / Current / Cumulative Amount",
    hintNe: "BOQ परिमाण · अघिल्लो / हालको / हालसम्मको परिमाण · दर · अघिल्लो / हालको / हालसम्मको रकम",
  },
  {
    id: "payment",
    en: "Payment Certificate / Thekka & UC Bill (Tab 7)",
    ne: "भुक्तानी प्रमाणपत्र / ठेक्का र UC बिल (ट्याब ७)",
    hintEn: "Gross Work Done · Mobilization Advance Recovery · Statutory Deductions · Net Payable Amount",
    hintNe: "कुल कार्य सम्पन्न · पेश्की फर्छ्यौट · वैधानिक कट्टीहरू · खुद भुक्तानी रकम",
  },
  {
    id: "completion",
    en: "Work Completion Certificate & Variation Statement (Tab 8)",
    ne: "कार्य सम्पन्न प्रमाणपत्र र भेरिएसन विवरण (ट्याब ८)",
    hintEn: "BoQ vs Actual Executed Quantities · Variation (+/−) Qty & Amount · Final Cost Summary · Site Completion Photos",
    hintNe: "BOQ विरुद्ध वास्तविक सम्पन्न परिमाण · भेरिएसन (+/−) परिमाण र रकम · अन्तिम लागत सारांश · स्थलगत फोटोहरू",
  },
];

export const ALL_BILLING_SECTIONS: BillingSectionId[] = BILLING_SECTIONS.map((s) => s.id);

export type BillingBundleProps = {
  /** Selected documents, in bundle order (rendered sequentially). */
  sections: BillingSectionId[];
  precision: Precision;
  municipality: MunicipalityProfile;
  letterhead?: LetterheadSettings | null;
  projectName: string;
  projectCode: string;
  wardLocation: string;
  fiscalYear: string;
  /** BOQ lines (contractor quoted rates in contract mode). */
  items: IpcBoqItem[];
  bills: IpcBill[];
  activeIndex: number;
  completion: CompletionSettings;
  finalBill: FinalBillSettings;
  vatableShare: number;
  /** User Committee ONLY: approved जनसहभागिता ratio (%). */
  publicContributionPct: number;
  /** Site completion photos (project-media bucket / local) — Tab 8. */
  photos?: { pre: string; mid: string; final: string };
  staffDirectory?: StaffDirectory;
  workflow?: WorkflowState;
  signatures?: {
    prepared: { name: string; designation: string; date: string };
    checked: { name: string; designation: string; date: string };
    approved: { name: string; designation: string; date: string };
  };
  officeName?: string;
  officeAddress?: string;
  amountWords: (n: number) => string;
};

/* ------------------------------------------------------------------ */
/* Section selector modal (screen UI)                                  */
/* ------------------------------------------------------------------ */

export function BillingSectionSelector({
  open,
  printHeaderMode,
  onPrintHeaderModeChange,
  onClose,
  onGenerate,
}: {
  open: boolean;
  /** Print Header Mode — shared with the top-bar toggle (Index.tsx). */
  printHeaderMode?: PrintHeaderMode;
  onPrintHeaderModeChange?: (mode: PrintHeaderMode) => void;
  onClose: () => void;
  onGenerate: (sections: BillingSectionId[]) => void;
}) {
  /* Execution mode from the provider (Index.tsx wraps the workspace). */
  const { isUserCommittee: isUC, mode: execMode } = useExecutionMode();
  const [selected, setSelected] = useState<Record<BillingSectionId, boolean>>({
    ipc: true,
    payment: true,
    completion: true,
  });
  if (!open) return null;
  const toggle = (id: BillingSectionId) =>
    setSelected((prev) => ({ ...prev, [id]: !prev[id] }));
  const setAll = (on: boolean) =>
    setSelected({ ipc: on, payment: on, completion: on });
  const chosen = BILLING_SECTIONS.filter((s) => selected[s.id]).map((s) => s.id);
  return (
    <div className="modal-backdrop print:hidden" onClick={onClose}>
      <div
        className="modal gov-modal"
        onClick={(e) => e.stopPropagation()}
        role="dialog"
        aria-modal="true"
        aria-label={isUC ? "बिलिङ र सम्पन्न प्याकेज प्रिन्ट" : "Print Billing & Completion Package"}
      >
        <div className="modal-head gov-modal-head">
          <div>
            <span className="section-eyebrow gov-eyebrow">
              {isUC ? "बिलिङ र सम्पन्न प्याकेज · A4" : "COMPLETE BILLING & COMPLETION PACKAGE · A4"}
            </span>
            <h3>{isUC ? "बिलिङ र सम्पन्न प्याकेज प्रिन्ट" : "Print Billing & Completion Package"}</h3>
            <p>
              {isUC
                ? "बन्डलमा समावेश गर्ने कागजातहरू छान्नुहोस् — सबै कागजातहरू क्रमशः A4 पृष्ठहरूमा एकै क्लिकमा प्रिन्ट हुन्छन्।"
                : "Choose which post-award documents to include — they print sequentially on A4 pages in a single click."}
            </p>
          </div>
          <button type="button" className="icon-btn" onClick={onClose} aria-label={isUC ? "बन्द गर्नुहोस्" : "Close"}>
            <X size={18} />
          </button>
        </div>

        {printHeaderMode && onPrintHeaderModeChange && (
          <PrintHeaderModeToggle
            value={printHeaderMode}
            onChange={onPrintHeaderModeChange}
            variant="modal"
          />
        )}

        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 6 }}>
          <span style={{ fontSize: 12, color: "#73817c" }}>
            {isUC ? `${chosen.length} / ${BILLING_SECTIONS.length} कागजात छानियो` : `${chosen.length} of ${BILLING_SECTIONS.length} documents selected`}
          </span>
          <button type="button" className="bundle-select-all" onClick={() => setAll(chosen.length < BILLING_SECTIONS.length)}>
            <Check size={13} /> {isUC ? "सबै छान्नुहोस् / हटाउनुहोस्" : "Select / clear all"}
          </button>
        </div>

        <div className="bundle-section-list">
          {BILLING_SECTIONS.map((s, i) => (
            <label key={s.id} className={`bundle-section-row ${selected[s.id] ? "" : "is-off"}`}>
              <input
                type="checkbox"
                checked={selected[s.id]}
                onChange={() => toggle(s.id)}
                aria-label={isUC ? s.ne : s.en}
              />
              <span>
                <b>
                  {i + 1}. {isUC ? s.ne : s.en}
                </b>
                <small>{isUC ? s.hintNe : s.hintEn}</small>
              </span>
            </label>
          ))}
        </div>

        <div className="modal-actions">
          <button type="button" className="btn btn-outline" onClick={onClose}>
            {isUC ? "रद्द गर्नुहोस्" : "Cancel"}
          </button>
          <button
            type="button"
            className="btn btn-primary"
            disabled={!chosen.length}
            onClick={() => onGenerate(chosen)}
          >
            <Printer size={15} /> {isUC ? "A4 प्याकेज तयार गरी प्रिन्ट गर्नुहोस्" : "Generate & Print A4 Package"}
          </button>
        </div>
      </div>
    </div>
  );
}

/* ------------------------------------------------------------------ */
/* Shared print helpers                                                */
/* ------------------------------------------------------------------ */

type Ctx = {
  isUC: boolean;
  /** Hook execution mode — propagated to the plain section helpers below. */
  mode: ExecutionMode;
  /** Hook VAT mode — propagated to the plain section helpers below. */
  vatMode: "selective" | "full";
  cur: string;
  money: (n: number) => string;
  fmt: (n: number) => string;
  signed: (n: number) => string;
  signedMoney: (n: number) => string;
  L: (ne: string, en: string) => string;
};

/* `mode`/`vatMode`/`isUC`/`cur` come from useExecutionMode() in the bundle
   root (the provider wraps the workspace in Index.tsx). */
const makeCtx = (
  props: BillingBundleProps,
  mode: ExecutionMode,
  vatMode: "selective" | "full",
  isUC: boolean,
  cur: string,
): Ctx => {
  const money = (n: number) => formatMoney(n, props.precision);
  const fmt = (n: number) => formatNum(n, props.precision);
  return {
    isUC,
    mode,
    vatMode,
    cur,
    money,
    fmt,
    signed: (n: number) => `${n > 0 ? "+" : ""}${fmt(n)}`,
    signedMoney: (n: number) => `${n > 0 ? "+" : ""}${money(n)}`,
    L: (ne: string, en: string) => pickPrintLabel(mode, ne, en),
  };
};

/** Document head: official letterhead (or 38mm blank-pad spacer) + title +
 *  project particulars. The letterhead/spacer is per-document so every
 *  bundled document starts cleanly on its own A4 page(s). */
function BillingDocHead({
  props,
  ctx,
  no,
  title,
  extraLine,
}: {
  props: BillingBundleProps;
  ctx: Ctx;
  no: string;
  title: string;
  extraLine?: string;
}) {
  const cleanProjectName = cleanPrintProjectName(props.projectName);
  const contractorName =
    props.completion?.contractorName ||
    props.bills[props.activeIndex]?.contractorName ||
    "";
  return (
    <div className="billing-doc-head">
      {/* Blank-pad top spacer (print-only, blank_pad mode): reserves the
          38mm band occupied by the physical pre-printed letterhead.
          Screen-hidden; in with_letterhead mode it collapses to nothing
          and the OfficialLetterhead below renders instead. */}
      <div className="print-blank-pad-spacer" aria-hidden="true" />
      <OfficialLetterhead letterhead={props.letterhead} municipality={props.municipality} />
      <div className="billing-doc-title-row">
        <span className="billing-doc-no">{no}</span>
        <h2>{title}</h2>
      </div>
      <div className="billing-doc-particulars">
        <span>
          <b>{ctx.L("योजना", "Project")}:</b> {cleanProjectName || "—"}
        </span>
        {props.projectCode ? (
          <span>
            <b>{ctx.L("योजना कोड", "Project Code")}:</b> {formatDisplayProjectCode(props.projectCode)}
          </span>
        ) : null}
        {props.wardLocation ? (
          <span>
            <b>{ctx.L("वडा नं.", "Ward No.")}:</b> {props.wardLocation}
          </span>
        ) : null}
        {props.fiscalYear ? (
          <span>
            <b>{ctx.L("आर्थिक वर्ष", "Fiscal Year")}:</b> {props.fiscalYear}
          </span>
        ) : null}
        <span>
          <b>{ctx.L("कार्यान्वयन विधि", "Execution Mode")}:</b>{" "}
          {ctx.isUC ? "उपभोक्ता समिति" : "Contract / Tender"}
        </span>
        {contractorName ? (
          <span>
            <b>{ctx.L("निर्माण व्यवसायी", "Contractor")}:</b> {contractorName}
          </span>
        ) : null}
        {props.completion?.agreementNo ? (
          <span>
            <b>{ctx.L("सम्झौता नं.", "Agreement No.")}:</b> {props.completion.agreementNo}
          </span>
        ) : null}
        {extraLine ? <span>{extraLine}</span> : null}
      </div>
    </div>
  );
}

/* ------------------------------------------------------------------ */
/* Tab 6 — Running Bill / IPC Measurement & Abstract                   */
/* ------------------------------------------------------------------ */

function BillingIpcSection(props: BillingBundleProps, ctx: Ctx) {
  const { money, fmt, L, cur, mode: execMode, vatMode: effectiveVatMode } = ctx;
  const items = Array.isArray(props.items) ? props.items.filter((it) => !!it && typeof it === "object") : [];
  const bills = Array.isArray(props.bills) ? props.bills : [];
  const activeIndex = Math.min(Math.max(0, Number(props.activeIndex) || 0), Math.max(0, bills.length - 1));
  const bill = bills[activeIndex];
  const calcs = computeIpcItems(items, bills, activeIndex);
  const summary = computeIpcSummary({
    items: calcs,
    bills,
    billIndex: activeIndex,
    vatMode: effectiveVatMode,
    vatableShare: props.vatableShare,
    executionMode: execMode,
    publicContributionPct: props.publicContributionPct,
  });
  const totalPrevAmt = calcs.reduce((s, c) => s + (c.previousAmount ?? 0), 0);
  const totalCurrAmt = calcs.reduce((s, c) => s + (c.currentAmount ?? 0), 0);
  const totalCumAmt = calcs.reduce((s, c) => s + (c.upToDateAmount ?? 0), 0);
  const extraLine = bill
    ? `${bill.label}${bill.date ? ` — ${bill.date}` : ""}${bill.note ? ` · ${bill.note}` : ""}`
    : undefined;
  return (
    <section className="billing-section" aria-label={L("रनिङ बिल / IPC नापी र सारांश", "Running Bill / IPC Measurement & Abstract")}>
      <BillingDocHead
        props={props}
        ctx={ctx}
        no="06"
        title={`${L("रनिङ बिल / IPC नापी र सारांश", "Running Bill / IPC Measurement & Abstract")}${bill ? ` — ${bill.label}` : ""}`}
        extraLine={extraLine}
      />
      <div className="w-full max-w-full overflow-x-auto border border-slate-200 rounded-xl">
        <table className="billing-table billing-ipc-table min-w-max">
          <thead>
            <tr>
              <th>{L("क्र.सं.", "S.N.")}</th>
              <th>{L("BOQ आइटम विवरण", "BOQ Item Description")}</th>
              <th>{L("एकाइ", "Unit")}</th>
              <th className="num">{L("BOQ परिमाण", "BoQ Qty")}</th>
              <th className="num">{L("अघिल्लो सम्पन्न परिमाण", "Previous Executed Qty")}</th>
              <th className="num">{L("हालको बिल परिमाण", "Current Bill Qty")}</th>
              <th className="num">{L("हालसम्मको परिमाण", "Cumulative Qty")}</th>
              <th className="num">{L(`दर (${cur})`, `Unit Rate (${cur})`)}</th>
              <th className="num">{L(`अघिल्लो रकम (${cur})`, `Previous Amount (${cur})`)}</th>
              <th className="num">{L(`हालको रकम (${cur})`, `Current Amount (${cur})`)}</th>
              <th className="num">{L(`हालसम्मको रकम (${cur})`, `Cumulative Amount (${cur})`)}</th>
            </tr>
          </thead>
        <tbody>
          {calcs.map((c, i) => (
                      <tr key={c.rowId}>
              <td>{i + 1}</td>
              <td>{c.item?.desc || ""}</td>
              <td>{c.item?.unit || ""}</td>
              <td className="num">{fmt(c.agreementQty)}</td>
              <td className="num">{fmt(c.previousQty)}</td>
              <td className="num">{fmt(c.currentQty)}</td>
              <td className="num strong">{fmt(c.upToDateQty)}</td>
                            <td className="num">{money(c.rate)}</td>
              <td className="num">{money(c.previousAmount)}</td>
              <td className="num">{money(c.currentAmount)}</td>
              <td className="num strong">{money(c.upToDateAmount)}</td>
            </tr>
          ))}
          {!calcs.length && (
            <tr>
              <td colSpan={11} className="billing-empty">
                {L("BOQ आइटमहरू छैनन्।", "No BOQ items yet.")}
              </td>
            </tr>
          )}
          <tr className="billing-total-row">
            <td colSpan={8}>{L("जम्मा", "TOTAL")}</td>
            <td className="num strong">{money(totalPrevAmt)}</td>
            <td className="num strong">{money(totalCurrAmt)}</td>
            <td className="num strong">{money(totalCumAmt)}</td>
          </tr>
        </tbody>
      </table>
      </div>
      <div className="billing-summary-card">
        <div className="billing-summary-line">
          <span>{L("हालसम्म सम्पन्न कार्यको कुल मूल्य", "Total Up-to-Date Work Done Value")}</span>
          <b>
            {cur} {money(summary.upToDateGross)}
          </b>
        </div>
        <div className="billing-summary-line">
          <span>{L("घटाउनुहोस्: अघिल्लो प्रमाणित रकम", "Less: Previous Certified Amount")}</span>
          <b>
            {cur} {money(summary.previousCertified)}
          </b>
        </div>
        <div className="billing-summary-line billing-summary-subtotal">
          <span>{L("हालको कुल बिल रकम (यो IPC)", "Current Gross Bill Amount (This IPC)")}</span>
          <b>
            {cur} {money(summary.currentGross)}
          </b>
        </div>
      </div>
      {props.staffDirectory && (
        <BillingSignatureBlock directory={props.staffDirectory} workflow={props.workflow} executionMode={execMode} />
      )}
    </section>
  );
}

/* ------------------------------------------------------------------ */
/* Tab 7 — Payment Certificate / Thekka & UC Bill                      */
/* ------------------------------------------------------------------ */

function BillingPaymentSection(props: BillingBundleProps, ctx: Ctx) {
  const { money, fmt, L, cur, isUC, mode: execMode, vatMode: effectiveVatMode } = ctx;
  const items = Array.isArray(props.items) ? props.items.filter((it) => !!it && typeof it === "object") : [];
  const bills = Array.isArray(props.bills) ? props.bills : [];
  const activeIndex = Math.min(Math.max(0, Number(props.activeIndex) || 0), Math.max(0, bills.length - 1));
  const bill = bills[activeIndex];
  const calcs = computeIpcItems(items, bills, activeIndex);
  const summary = computeIpcSummary({
    items: calcs,
    bills,
    billIndex: activeIndex,
    vatMode: effectiveVatMode,
    vatableShare: props.vatableShare,
    executionMode: execMode,
    publicContributionPct: props.publicContributionPct,
  });
  /* Official contract-mode figures (Part A PS + Part B Civil Works with
     13% VAT, 1.5% TDS, 30% VAT deduction, 5% retention, mob/other
     deductions). Computed unconditionally; rendered only in contract
     mode — the UC certificate below is completely separate. */
  const officialRows = computeOfficialIpcRows({
    items,
    bills,
    billIndex: activeIndex,
    completion: props.completion,
  });
  const official = computeOfficialIpcSummary({ items: officialRows, bill });
  const extraLine = bill
    ? `${bill.label}${bill.date ? ` — ${bill.date}` : ""}${bill.note ? ` · ${bill.note}` : ""}`
    : undefined;
  const line = (label: string, value: number, cls = "") => (
    <div className={`billing-summary-line ${cls}`}>
      <span>{label}</span>
      <b>
        {cur} {money(value)}
      </b>
    </div>
  );
  return (
    <section className="billing-section" aria-label={L("भुक्तानी प्रमाणपत्र / ठेक्का र UC बिल", "Payment Certificate / Thekka & UC Bill")}>
      <BillingDocHead
        props={props}
        ctx={ctx}
        no="07"
        title={`${L("भुक्तानी प्रमाणपत्र / ठेक्का र UC बिल", "Payment Certificate / Thekka & UC Bill")}${bill ? ` — ${bill.label}` : ""}`}
        extraLine={extraLine}
      />
      {isUC ? (
        /* ---- User Committee (pure Nepali): 0% overhead · 13% VAT only on
           isVatable purchased materials (vatableShare) · जनसहभागिता कट्टी ·
           0% Retention · 0% TDS. Figures come from computeIpcSummary,
           which already enforces the UC rule set. ---- */
        <div className="billing-summary-card">
          {line(L("कुल कार्य सम्पन्न मूल्य (हालसम्म)", "Gross Work Done (Up-to-Date)"), summary.upToDateGross)}
          {line(L("घटाउनुहोस्: अघिल्लो प्रमाणित रकम", "Less: Previous Certified Amount"), summary.previousCertified)}
          {line(L("हालको कुल बिल रकम (यो IPC)", "Current Gross Bill Amount (This IPC)"), summary.currentGross, "billing-summary-subtotal")}
          {line(L("थप्नुहोस्: VAT १३% (भ्याट लाग्ने सामग्रीमा मात्र)", "Add: VAT 13% (on vatable materials only)"), summary.vat)}
          {line(L("घटाउनुहोस्: पेश्की फर्छ्यौट", "Less: Mobilization Advance Recovery"), summary.mobAdvanceRecovery)}
          {line(L("कुल लागत (सामग्री VAT सहित)", "Total Cost (incl. Material VAT)"), summary.netPayable, "billing-summary-subtotal")}
          {line(
            `${L("घटाउनुहोस्: जनसहभागिता कट्टी रकम", "Less: Public Contribution")} ${fmt(clampPublicContributionPct(props.publicContributionPct))}%`,
            summary.publicContribution,
          )}
          <div className="billing-summary-net">
            <span>{L("गाउँपालिकाले भुक्तानी गर्ने खुद रकम", "Net Payable Amount")}</span>
            <b>
              {cur} {money(summary.netMunicipalityPayable)}
            </b>
          </div>
          <div className="billing-summary-words">
            <span>{L("शब्दमा रकम", "Amount in Words")}</span>
            <b>{props.amountWords(summary.netMunicipalityPayable)}</b>
          </div>
        </div>
      ) : (
        /* ---- Contract / Tender (pure English): 15% overhead already
           embedded in the BoQ/IPC unit rates · 13% VAT on gross ·
           5% Retention Money (धरौटी) · 1.5% TDS (अग्रिम आयकर) · NO
           People's Participation rows. Figures come from the official
           Summary of IPC (computeOfficialIpcSummary). ---- */
        <div className="billing-summary-card">
          {line("Part A: Provisional Sum (This Bill)", official.partA)}
          {line("Part B: Civil Work Sub-Total (This Bill)", official.partB)}
          {line("VAT @ 13% on Civil Work (B)", official.vat)}
          {line("Total Civil Work with VAT (B + VAT)", official.civilWithVat, "billing-summary-subtotal")}
          {line("Grand Total with PS (A + B + VAT)", official.grandTotal, "billing-summary-subtotal")}
          {line("Less: TDS @ 1.5% (on Civil Work Sub-Total B)", official.tds)}
          {line("Less: VAT Deduction @ 30% of VAT Amount (FCGO)", official.vatDeduction)}
          {line("Less: Retention Money @ 5% of Civil Work Sub-Total B", official.retention)}
          {line("Less: Mobilization Advance Deduction", official.mobAdvance)}
          {line("Less: Material / Equipment Advance & Other Deductions", official.otherDeductions)}
          <div className="billing-summary-net">
            <span>Net Payable Amount</span>
            <b>
              {cur} {money(official.netPayable)}
            </b>
          </div>
          <div className="billing-summary-words">
            <span>Amount in Words</span>
            <b>{props.amountWords(official.netPayable)}</b>
          </div>
          {line("Contingency @ 3% of Civil Work (separate budget line)", official.contingency3)}
        </div>
      )}
      {props.staffDirectory && (
        <BillingSignatureBlock directory={props.staffDirectory} workflow={props.workflow} executionMode={execMode} />
      )}
    </section>
  );
}

/* ------------------------------------------------------------------ */
/* Tab 8 — Work Completion Certificate & Variation Statement           */
/* ------------------------------------------------------------------ */

function BillingCompletionSection(props: BillingBundleProps, ctx: Ctx) {
  const { money, fmt, signed, signedMoney, L, cur, isUC, mode: execMode, vatMode: effectiveVatMode } = ctx;
  const items = Array.isArray(props.items) ? props.items.filter((it) => !!it && typeof it === "object") : [];
  const bills = Array.isArray(props.bills) ? props.bills : [];
  const rows = computeCompletionItems(items, bills);
  const totals = computeCompletionTotals(rows);
  const fb = computeFinalBill({
      items,
      bills,
      vatMode: effectiveVatMode,
      vatableShare: props.vatableShare,
      settings: props.finalBill,
      executionMode: execMode,
      publicContributionPct: props.publicContributionPct,
    });
  const comp = props.completion && typeof props.completion === "object" ? props.completion : ({} as CompletionSettings);
  const photos = [
    { src: props.photos?.pre, label: L("काम सुरु हुनु अघि", "Pre-Project") },
    { src: props.photos?.mid, label: L("काम चलिरहेको", "Mid-Project") },
    { src: props.photos?.final, label: L("सम्पन्न पछि", "Final") },
  ].filter((p) => !!p.src);
  const line = (label: string, value: number, cls = "") => (
    <div className={`billing-summary-line ${cls}`}>
      <span>{label}</span>
      <b>
        {cur} {money(value)}
      </b>
    </div>
  );
  return (
    <section className="billing-section" aria-label={L("कार्य सम्पन्न प्रमाणपत्र र भेरिएसन विवरण", "Work Completion Certificate & Variation Statement")}>
      <BillingDocHead
        props={props}
        ctx={ctx}
        no="08"
        title={L("कार्य सम्पन्न प्रमाणपत्र र भेरिएसन विवरण", "Work Completion Certificate & Variation Statement")}
        extraLine={
          comp.completionDate
            ? `${L("सम्पन्न मिति", "Completion Date")}: ${comp.completionDate}`
            : undefined
        }
      />
      {/* Certificate particulars */}
      <div className="billing-cert-particulars">
        <div>
          <span>{L("निर्माण व्यवसायी / उपभोक्ता समिति", "Contractor / User Committee")}</span>
          <b>{comp.contractorName || "—"}</b>
        </div>
        <div>
          <span>{L("सम्झौता नं.", "Agreement No.")}</span>
          <b>{comp.agreementNo || "—"}</b>
        </div>
        <div>
          <span>{L("सम्झौता मिति", "Agreement Date")}</span>
          <b>{comp.agreementDate || "—"}</b>
        </div>
        <div>
          <span>{L("कार्य आदेश नं.", "Work Order No.")}</span>
          <b>{comp.workOrderNo || "—"}</b>
        </div>
        <div>
          <span>{L("सम्पन्न मिति", "Completion Date")}</span>
          <b>{comp.completionDate || "—"}</b>
        </div>
        {comp.remarks ? (
          <div>
            <span>{L("कैफियत", "Remarks")}</span>
            <b>{comp.remarks}</b>
          </div>
        ) : null}
      </div>

      {/* BoQ vs Actual Executed + Variation (+/−) */}
      <div className="w-full max-w-full overflow-x-auto border border-slate-200 rounded-xl">
        <table className="billing-table billing-variation-table min-w-max">
          <thead>
            <tr>
              <th>{L("क्र.सं.", "S.N.")}</th>
              <th>{L("BOQ आइटम विवरण", "BOQ Item Description")}</th>
              <th>{L("एकाइ", "Unit")}</th>
              <th className="num">{L("BOQ परिमाण", "BoQ Qty")}</th>
              <th className="num">{L("वास्तविक सम्पन्न परिमाण", "Actual Executed Qty")}</th>
              <th className="num">{L("भेरिएसन परिमाण (+/−)", "Variation Qty (+/−)")}</th>
              <th className="num">{L(`BOQ रकम (${cur})`, `BoQ Amount (${cur})`)}</th>
              <th className="num">{L(`वास्तविक रकम (${cur})`, `Actual Amount (${cur})`)}</th>
              <th className="num">{L(`भेरिएसन रकम (+/−) (${cur})`, `Variation Amount (+/−) (${cur})`)}</th>
              <th className="num">{L("% फरक", "% Variation")}</th>
            </tr>
          </thead>
        <tbody>
          {rows.map((r, i) => (
                      <tr key={r.rowId}>
                        <td>{i + 1}</td>
                        <td>{r.desc}</td>
                        <td>{r.unit}</td>
              <td className="num">{fmt(r.agreementQty)}</td>
              <td className="num strong">{fmt(r.executedQty)}</td>
              <td className="num strong">{signed(r.variationQty)}</td>
              <td className="num">{money(r.agreementAmount)}</td>
              <td className="num strong">{money(r.executedAmount)}</td>
              <td className="num strong">{signedMoney(r.variationAmount)}</td>
              <td className="num">{r.agreementQty !== 0 ? `${signed(r.variationPct)}%` : "—"}</td>
            </tr>
          ))}
          {!rows.length && (
            <tr>
              <td colSpan={10} className="billing-empty">
                {L("BOQ आइटमहरू र रनिङ बिलहरू छैनन्।", "No BOQ items or running bills yet.")}
              </td>
            </tr>
          )}
          <tr className="billing-total-row">
            <td colSpan={6}>{L("जम्मा", "TOTAL")}</td>
            <td className="num strong">{money(totals.agreementTotal)}</td>
            <td className="num strong">{money(totals.executedTotal)}</td>
            <td className="num strong">{signedMoney(totals.variationTotal)}</td>
            <td className="num strong">{signed(totals.variationPct)}%</td>
          </tr>
        </tbody>
      </table>
      </div>

      {/* Final Cost Summary */}
      <div className="billing-summary-card">
        <div className="billing-summary-title">{L("अन्तिम लागत सारांश", "Final Cost Summary")}</div>
        {line(L("कुल कार्य सम्पन्न मूल्य (सबै रनिङ बिल)", "Total Gross Work Done Value (all running bills)"), fb.totalGross)}
        {line(L("थप्नुहोस्: कुल VAT भुक्तानी (१३%)", "Add: Total VAT Paid (13%)"), fb.totalVat)}
        {line(L("घटाउनुहोस्: कुल धरौटी कट्टी", "Less: Total Retention Deducted"), fb.totalRetention)}
        {line(L("घटाउनुहोस्: कुल अग्रिम आयकर (TDS) कट्टी", "Less: Total TDS Deducted"), fb.totalTds)}
        {line(L("घटाउनुहोस्: कुल पेश्की फर्छ्यौट", "Less: Total Mobilization Advance Recovered"), fb.totalMobRecovery)}
        {line(L("रनिङ बिलहरूबाट भुक्तानी गरिएको खुद रकम", "Net Paid through Running Bills"), fb.netPaidRunning, "billing-summary-subtotal")}
        {isUC &&
          line(
            `${L("घटाउनुहोस्: कुल जनसहभागिता कट्टी रकम", "Less: Total Public Contribution")} ${fmt(clampPublicContributionPct(props.publicContributionPct))}%`,
            fb.totalPublicContribution,
          )}
        {isUC &&
          line(L("गाउँपालिकाले भुक्तानी गर्ने खुद रकम", "Net Municipality Payable"), fb.netMunicipalityPayable, "billing-summary-subtotal")}
        {line(L("थप्नुहोस्: अन्तिम बिलसँग फिर्ता धरौटी रकम", "Add: Retention Money Released with Final Bill"), fb.retentionRelease)}
        {line(L("थप्नुहोस् / घटाउनुहोस्: अन्य अन्तिम समायोजन", "Add / Less: Other Final Adjustments"), fb.otherAdjustments)}
        <div className="billing-summary-net">
          <span>{L("अन्तिम भुक्तानी योग्य रकम", "Final Payable Amount")}</span>
          <b>
            {cur} {money(fb.finalPayable)}
          </b>
        </div>
        <div className="billing-summary-words">
          <span>{L("शब्दमा रकम", "Amount in Words")}</span>
          <b>{props.amountWords(fb.finalPayable)}</b>
        </div>
        {line(
          L("मिलान गरिएको कुल सम्झौता मूल्य (खुद भुक्तानी + अन्तिम भुक्तानी)", "Total Contract Value Settled (Net Paid + Final Payable)"),
          fb.totalSettled,
        )}
        {line(L("रोक्का धरौटी (DLP सम्म)", "Retention Still Held"), fb.retentionHeld)}
      </div>

      {/* Site Completion Photos (project-media bucket) */}
      {photos.length > 0 && (
        <div className="billing-photos">
          <div className="billing-photos-title">{L("स्थलगत सम्पन्न फोटोहरू", "Site Completion Photos")}</div>
          <div className="billing-photo-grid">
            {photos.map((p) => (
              <figure className="billing-photo" key={p.label}>
                <img src={p.src} alt={p.label} />
                <figcaption>{p.label}</figcaption>
              </figure>
            ))}
          </div>
        </div>
      )}

      {/* Tab 8 signatures: Checked / Reviewed / Approved + Official Office
          Stamp Box (कार्यालयको छाप) — STRICTLY NO Contractor signature. */}
      {props.staffDirectory && (
        <CompletionSignatureBlock
          directory={props.staffDirectory}
          workflow={props.workflow}
          signatures={props.signatures}
          officeName={props.officeName}
          officeAddress={props.officeAddress}
          municipality={props.municipality}
          approvalDate={props.workflow?.approvedBy?.date}
          executionMode={execMode}
        />
      )}
    </section>
  );
}

/* ------------------------------------------------------------------ */
/* Bundle root — renders the selected documents sequentially           */
/* ------------------------------------------------------------------ */

export default function BillingCompletionBundle(props: BillingBundleProps) {
  /* Execution mode from the provider (Index.tsx wraps the workspace);
     hook values flow into the plain section helpers via ctx. */
  const { mode: execMode, vatMode: hookVatMode, isUserCommittee: isUC, currency: cur } = useExecutionMode();
  const ctx = makeCtx(props, execMode, hookVatMode, isUC, cur);
  const has = (id: BillingSectionId) => props.sections.includes(id);
  return (
    <div id="billing-completion-bundle-print" className="print:block print:w-full print:m-0">
      {has("ipc") && BillingIpcSection(props, ctx)}
      {has("payment") && BillingPaymentSection(props, ctx)}
      {has("completion") && BillingCompletionSection(props, ctx)}
    </div>
  );
}
