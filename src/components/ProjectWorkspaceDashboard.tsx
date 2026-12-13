import {
  BadgeCheck,
  CalendarDays,
  ClipboardList,
  FileSignature,
  Gauge,
  Hash,
  IndianRupee,
  PenLine,
  ReceiptText,
  TrendingUp,
  Users,
} from "lucide-react";
import {
  type IpcBill,
  type IpcBoqItem,
  type ExecutionMode,
  EXECUTION_MODE_LABELS,
  computeCompletionItems,
  computeCompletionTotals,
  computeExecutiveSummary,
} from "@/lib/estimate";
import { useExecutionMode } from "@/context/ExecutionModeContext";
import { formatNum, formatMoney, safeNumber, type Precision } from "@/lib/format";
import { workflowBadgeClass, workflowStatusLabel, type WorkflowStatus } from "@/lib/auth";
import { formatDisplayProjectCode, formatWardLabel, normalizeWardLocation, UNASSIGNED_WARD_VALUE } from "@/lib/projects";
import type { Language } from "@/lib/translations";

/**
 * Project Workspace Dashboard — Tab 0 of the 9-tab workspace.
 *
 * Shows ONLY the single open project (never aggregates from other
 * projects):
 *  - Identity widgets: Project Code, Fiscal Year, Execution Mode, Status.
 *  - Progress: physical/financial % when bills/measurements exist.
 *  - Financial: allocated budget vs paid so far (+ agreement/estimate).
 *  - Signatures status: prepared / checked / approved — signed or pending.
 *
 * All figures derive from the active project's own items/bills passed in
 * by Index.tsx — no other project's data is read here.
 */

type Signature = { name: string; designation: string; date: string };

type Props = {
  projectName: string;
  projectCode: string;
  fiscalYear: string;
  wardLocation: string;
  /** Configured total wards — used to normalize legacy free-text ward values. */
  totalWards?: number;
  executionMode: ExecutionMode;
  workflowStatus: WorkflowStatus;
  allocatedBudget: number;
  items: IpcBoqItem[];
  bills: IpcBill[];
  agreementGrandTotal: number;
  directSubtotal: number;
  vatMode: "selective" | "full";
  vatableShare: number;
  precision: Precision;
  language: Language;
  /** Public Contribution % (जनसहभागिता) — user_committee mode only. */
  publicContributionPct?: number;
  signatures: { prepared: Signature; checked: Signature; approved: Signature };
  onGoTab: (tab: string) => void;
};

export default function ProjectWorkspaceDashboard({
  projectName,
  projectCode,
  fiscalYear,
  wardLocation,
  totalWards,
  executionMode,
  workflowStatus,
  allocatedBudget,
  items,
  bills,
  agreementGrandTotal,
  directSubtotal,
  vatMode,
  vatableShare,
  precision,
  language,
  publicContributionPct,
  signatures,
  onGoTab,
}: Props) {
  const ne = language === "ne";
  const L = (neText: string, enText: string) => (ne ? neText : enText);
  const money = (n: number) => formatMoney(safeNumber(n), precision);
  const fmt = (n: number) => formatNum(safeNumber(n), precision);

  const safeItems = (Array.isArray(items) ? items : []).filter((it) => !!it && typeof it === "object").map((it) => ({ ...it, qty: safeNumber(it.qty), rate: safeNumber(it.rate) }));
  const safeBills = Array.isArray(bills) ? bills : [];
  const safeAllocated = safeNumber(allocatedBudget);
  const safeAgreement = safeNumber(agreementGrandTotal);
  const safeDirect = safeNumber(directSubtotal);
  const safeVatableShare = Math.min(1, Math.max(0, safeNumber(vatableShare) || 1));
  /* Execution mode from the provider (Index.tsx wraps the workspace);
     the `executionMode`/`vatMode` props are kept only for backward
     compatibility — internal logic sources values from the hook. */
  const { mode: execMode, isUserCommittee, vatMode: hookVatMode } = useExecutionMode();
  const effectiveVatMode = hookVatMode;

  const exec = computeExecutiveSummary({
    items: safeItems,
    bills: safeBills,
    vatMode: effectiveVatMode,
    vatableShare: safeVatableShare,
    executionMode: execMode,
    publicContributionPct: isUserCommittee ? publicContributionPct : undefined,
  });
  const completionRows = computeCompletionItems(safeItems, safeBills);
  const completionTotals = computeCompletionTotals(completionRows);

  const paid = isUserCommittee ? exec.netMunicipalityPayable : exec.netPaid;
  const hasBills = safeBills.length > 0;
  const hasMeasurements = safeItems.length > 0;
  const financialPct = Math.min(100, Math.max(0, safeNumber(exec.financialProgressPct)));
  const physicalPct = Math.min(100, Math.max(0, safeNumber(exec.physicalProgressPct)));
  const paidPctOfBudget = safeAllocated > 0 ? Math.min(100, (paid / safeAllocated) * 100) : 0;
  const balance = safeAllocated - paid;

  const sigRows: Array<{ key: "prepared" | "checked" | "approved"; labelNe: string; labelEn: string }> = [
    { key: "prepared", labelNe: "तयार गर्ने", labelEn: "Prepared by" },
    { key: "checked", labelNe: "जाँच गर्ने", labelEn: "Checked by" },
    { key: "approved", labelNe: "स्वीकृत गर्ने", labelEn: "Approved by" },
  ];

  const identity = [
    {
      icon: Hash,
      label: L("योजना कोड", "Project Code"),
      value: formatDisplayProjectCode(projectCode) || "—",
    },
    {
      icon: CalendarDays,
      label: L("आर्थिक वर्ष", "Fiscal Year"),
      value: fiscalYear || "—",
    },
    {
      icon: isUserCommittee ? Users : FileSignature,
      label: L("कार्यान्वयन विधि", "Execution Mode"),
      value: isUserCommittee ? EXECUTION_MODE_LABELS.user_committee.ne : EXECUTION_MODE_LABELS.contract.en,
    },
    {
      icon: BadgeCheck,
      label: L("अवस्था", "Status"),
      value: workflowStatusLabel(workflowStatus, language),
      badge: true,
    },
  ];

  return (
    <div className="suite-panel print-area" data-print-area="dashboard">
      <div className="panel-heading">
        <div>
          <div className="section-eyebrow">{L("योजना कार्यक्षेत्र · ड्यासबोर्ड", "Project Workspace · Dashboard")}</div>
          <h2>{projectName || L("शीर्षकविहीन योजना", "Untitled Project")}</h2>
          <p>
            {(() => {
              const normalized = normalizeWardLocation(wardLocation, totalWards ?? 7);
              return normalized !== UNASSIGNED_WARD_VALUE ? `${formatWardLabel(wardLocation, totalWards ?? 7, language)} · ` : "";
            })()}
            {L(
              "यो योजनाको मात्र विवरण — अन्य योजनाको तथ्याङ्क यहाँ मिसिँदैन।",
              "This project's details only — no other project's figures are mixed in.",
            )}
          </p>
        </div>
      </div>

      {/* Identity widgets: Code · FY · Mode · Status */}
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        {identity.map((w) => (
          <div key={w.label} className="ec-kpi">
            <div className="flex items-center gap-2" style={{ color: "var(--ec-cyan)" }}>
              <w.icon size={16} />
              <span className="ec-kpi-label">{w.label}</span>
            </div>
            <div className="mt-2 text-base font-bold leading-snug text-slate-800 dark:text-slate-100" style={{ color: "var(--ec-text)", overflowWrap: "anywhere" }} title={w.value}>
              {w.badge ? <span className={workflowBadgeClass(workflowStatus)}>{w.value}</span> : w.value}
            </div>
          </div>
        ))}
      </div>

      {/* Progress */}
      <div className="report-section print-section mt-5">
        <div className="report-title">
          <div>
            <span className="report-letter print:hidden">
              <Gauge size={14} />
            </span>
            <div>
              <h3>{L("प्रगति", "Progress")}</h3>
              <p className="print:hidden">
                {hasBills || hasMeasurements
                  ? L("बिल/नापी अनुसारको प्रगति।", "Progress based on bills/measurements.")
                  : L("बिल वा नापी भरिएपछि प्रगति यहाँ देखिनेछ।", "Progress appears here once bills or measurements are filled.")}
              </p>
            </div>
          </div>
        </div>
        <div className="dash-progress-grid">
          <div className="dash-progress">
            <div className="dash-progress-head">
              <span>{L("वित्तीय प्रगति", "Financial Progress")}</span>
              <b>{fmt(financialPct)}%</b>
            </div>
            <div className="exec-progress dash-progress-bar">
              <i style={{ width: `${financialPct}%` }} />
            </div>
            <small>
              {L("कार्यान्वयन", "Executed")} NRs. {money(completionTotals.executedTotal)} / NRs. {money(completionTotals.agreementTotal)}
            </small>
          </div>
          <div className="dash-progress">
            <div className="dash-progress-head">
              <span>{L("भौतिक प्रगति", "Physical Progress")}</span>
              <b>{fmt(physicalPct)}%</b>
            </div>
            <div className="exec-progress dash-progress-bar">
              <i style={{ width: `${physicalPct}%` }} />
            </div>
            <small>{L("कार्यान्वयन परिमाण ÷ सम्झौता परिमाण", "Executed quantities ÷ agreement quantities")}</small>
          </div>
        </div>
      </div>

      {/* Financial: allocated vs paid */}
      <div className="grid gap-3 md:grid-cols-3 mt-5">
        <button
          type="button"
          className="ec-kpi"
          style={{ textAlign: "left", cursor: "pointer", width: "100%" }}
          onClick={() => onGoTab("detail")}
        >
          <div className="flex items-center gap-2" style={{ color: "var(--ec-emerald)" }}>
            <IndianRupee size={16} />
            <span className="ec-kpi-label">
              {L("विनियोजित बजेट", "Allocated Budget")}
            </span>
          </div>
          <div className="mt-2 text-2xl font-extrabold tracking-tight text-slate-900 tabular-nums ec-num" style={{ color: "var(--ec-text)" }}>NRs. {money(safeAllocated)}</div>
          <div className="mt-0.5 text-xs font-medium text-slate-500" style={{ color: "var(--ec-muted)" }}>
            {L("सम्झौता", "Agreement")} NRs. {money(safeAgreement)} · {L("प्रत्यक्ष लागत", "Direct")} NRs. {money(safeDirect)}
          </div>
        </button>

        <button
          type="button"
          className="ec-kpi"
          style={{ textAlign: "left", cursor: "pointer", width: "100%" }}
          onClick={() => onGoTab("runningbill")}
        >
          <div className="flex items-center gap-2" style={{ color: "var(--ec-cyan)" }}>
            <ReceiptText size={16} />
            <span className="ec-kpi-label">
              {isUserCommittee ? L("गाउँपालिकाले भुक्तानी गर्ने", "Municipality Payable") : L("हालसम्मको भुक्तानी", "Paid So Far")}
            </span>
          </div>
          <div className="mt-2 text-2xl font-extrabold tracking-tight text-slate-900 tabular-nums ec-num" style={{ color: "var(--ec-text)" }}>NRs. {money(paid)}</div>
          <div className="mt-0.5 text-xs font-medium text-slate-500" style={{ color: "var(--ec-muted)" }}>
            {safeBills.length} {L("रनिङ बिल", "running bill(s)")} · {L("कुल बिल", "Gross billed")} NRs. {money(exec.totalBilledGross)}
          </div>
        </button>

        <div className="ec-kpi">
          <div className="flex items-center gap-2" style={{ color: "var(--ec-violet)" }}>
            <TrendingUp size={16} />
            <span className="ec-kpi-label">
              {L("बाँकी बजेट", "Remaining Budget")}
            </span>
          </div>
          <div className="mt-2 text-2xl font-extrabold tracking-tight text-slate-900 tabular-nums ec-num" style={{ color: balance < 0 ? "var(--ec-rose)" : "var(--ec-text)" }}>
            NRs. {money(balance)}
          </div>
          <div className="mt-2 h-2 overflow-hidden rounded-full" style={{ background: "rgba(148,163,184,.18)" }}>
            <div className="h-full rounded-full" style={{ width: `${paidPctOfBudget}%`, background: "linear-gradient(90deg,var(--ec-emerald),var(--ec-cyan))" }} />
          </div>
          <div className="mt-1 text-xs font-medium text-slate-500" style={{ color: "var(--ec-muted)" }}>
            {fmt(paidPctOfBudget)}% {L("बजेट खर्च भएको", "of budget paid")}
          </div>
        </div>
      </div>

      {/* Quick module links */}
      <div className="mt-5 flex flex-wrap gap-2 print:hidden">
        <button type="button" className="btn btn-outline" onClick={() => onGoTab("detail")}>
          <ClipboardList size={15} /> {L("योजना विवरण", "Project Details")}
        </button>
        <button type="button" className="btn btn-outline" onClick={() => onGoTab("estimate")}>
          <Gauge size={15} /> {L("परिमाण अनुमान", "Quantity Estimate")}
        </button>
        <button type="button" className="btn btn-outline" onClick={() => onGoTab("runningbill")}>
          <ReceiptText size={15} /> {L("रनिङ बिल", "Running Bill")}
        </button>
        <button type="button" className="btn btn-primary" onClick={() => onGoTab("completion")}>
          <BadgeCheck size={15} /> {L("कार्य सम्पन्न", "Work Completion")}
        </button>
      </div>

      {/* Signatures status */}
      <div className="report-section print-section mt-5">
        <div className="report-title">
          <div>
            <span className="report-letter print:hidden">
              <PenLine size={14} />
            </span>
            <div>
              <h3>{L("हस्ताक्षर अवस्था", "Signatures Status")}</h3>
              <p className="print:hidden">{L("कसको हस्ताक्षर भयो / बाँकी छ", "Who has signed / who is pending")}</p>
            </div>
          </div>
        </div>
        <div className="grid gap-3 md:grid-cols-3">
          {sigRows.map(({ key, labelNe, labelEn }) => {
            const sig = signatures?.[key] ?? { name: "", designation: "", date: "" };
            const signed = Boolean(sig.name?.trim() || sig.date?.trim());
            return (
              <div key={key} className="ec-kpi">
                <div className="flex items-center justify-between gap-2">
                  <span className="ec-kpi-label">
                    {ne ? labelNe : labelEn}
                  </span>
                  <span
                    className="ec-pill"
                    style={signed ? { background: "rgba(16,185,129,.16)", color: "var(--ec-emerald)", borderColor: "rgba(16,185,129,.45)" } : { background: "rgba(245,158,11,.16)", color: "var(--ec-amber)", borderColor: "rgba(245,158,11,.4)" }}
                  >
                    {signed ? L("हस्ताक्षर भयो", "Signed") : L("बाँकी", "Pending")}
                  </span>
                </div>
                <div className="mt-2 text-sm font-semibold" style={{ color: "var(--ec-text)" }}>{sig.name?.trim() || "—"}</div>
                <div className="text-xs" style={{ color: "var(--ec-muted)" }}>
                  {sig.designation?.trim() || "—"}
                  {sig.date?.trim() ? ` · ${sig.date}` : ""}
                </div>
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
}
