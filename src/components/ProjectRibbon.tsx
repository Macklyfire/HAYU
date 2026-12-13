import { useEffect, useState, type Dispatch, type SetStateAction } from "react";
import { ArrowLeft, Check, Pencil, Users, FileSignature, X } from "lucide-react";
import { formatMoney, safeNumber, type Precision } from "@/lib/format";
import { EXECUTION_MODE_LABELS, type ExecutionMode } from "@/lib/estimate";
import { useExecutionMode } from "@/context/ExecutionModeContext";
import { formatDisplayProjectCode, parseMoney } from "@/lib/projects";
import { LanguageToggle } from "@/components/LanguageToggle";
import type { Language } from "@/lib/translations";

type Props = {
  projectName: string;
  /**
   * Human-readable project code (`projects.project_code`). Raw internal
   * ids (timestamp-random / UUID) are never rendered — they collapse to
   * a "Code Pending" pill. The internal DB id must never be passed here.
   */
  projectCode?: string;
  /** Click handler for the "Code Pending" pill — focuses Tab 1's Project Code input. */
  onCodePendingClick?: () => void;
  executionMode: ExecutionMode;
  allocatedBudget: number;
  /** Final Grand Total (incl. Overhead/VAT per execution mode) — aocTotals.grand. */
  estimatedCost: number;
  /** Live Public Participation (UCP) share of total cost (%) — from Summary of Cost. */
  publicParticipationPct: number;
  precision: Precision;
  language: Language;
  setLanguage: Dispatch<SetStateAction<Language>>;
  onBack: () => void;
  /** Inline quick-edit for allocated_budget (same handler the removed upper BudgetBar used). */
  onBudgetChange?: (value: number) => void;
};

/**
 * Sticky Project Context bar (single consolidated budget bar):
 * Back · Project name/code · Mode badge · Allocated Budget (inline ✏️ edit) ·
 * Total Estimated Cost (final Grand Total) · Budget Status pill ·
 * live UCP% (UC mode only) · Language toggle (hidden in workspace, locked by mode).
 * Opaque white, crisp slate text, no blur. Hidden in print (print:hidden + GovWorkflow.css).
 */
export default function ProjectRibbon({
  projectName,
  projectCode,
  onCodePendingClick,
  executionMode,
  allocatedBudget,
  estimatedCost,
  publicParticipationPct,
  precision,
  language,
  setLanguage,
  onBack,
  onBudgetChange,
}: Props) {
  const ne = language === "ne";
  const L = (neText: string, enText: string) => (ne ? neText : enText);
  const money = (n: number) => formatMoney(safeNumber(n), precision);
  const safeAllocated = safeNumber(allocatedBudget);
  const safeEstimated = safeNumber(estimatedCost);
  const safeUcp = safeNumber(publicParticipationPct);
  /* Execution mode from the provider (Index.tsx wraps the workspace);
     the `executionMode` prop is kept only for backward compatibility. */
  const { mode: safeMode, isUserCommittee: isUC } = useExecutionMode();
  const overBy = safeEstimated - safeAllocated;
  // Over-budget pill only when a budget is actually set (allocated > 0);
  // with no budget entered, show the neutral "No budget set" state instead
  // of a misleading "Over by" against NRs. 0.00.
  const overBudget = safeAllocated > 0 && overBy > 0;
  const noBudget = safeAllocated <= 0;
  // Clean display code only — an empty/missing/internal-timestamp code
  // collapses to the subtle "Code Pending" pill (never the raw id).
  const displayCode = formatDisplayProjectCode(projectCode);

  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState("");

  // Keep the draft in sync if the budget changes externally (e.g. Edit Project modal).
  useEffect(() => {
    if (!editing) setDraft(safeAllocated ? String(safeAllocated) : "");
  }, [safeAllocated, editing]);

  const startEdit = () => {
    setDraft(safeAllocated ? String(safeAllocated) : "");
    setEditing(true);
  };
  const commitEdit = () => {
    onBudgetChange?.(safeNumber(parseMoney(draft)));
    setEditing(false);
  };

  return (
    <div className="gov-ribbon print:hidden" role="status" aria-label={L("बजेट सारांश", "Budget summary")}>
      <button type="button" className="gov-ribbon-back" onClick={onBack}>
        <ArrowLeft size={15} /> {L("गृह · समग्र ड्यासबोर्ड", "Home · Global Dashboard")}
      </button>
      <span className="gov-ribbon-name">{projectName}</span>
      {displayCode ? (
        <span className="gov-ribbon-code">{displayCode}</span>
      ) : (
        <button
          type="button"
          className="gov-ribbon-code-pending"
          onClick={onCodePendingClick}
          title={L("योजना विवरणमा कोड हाल्नुहोस्", "Enter the code in Project Details")}
        >
          {isUC ? L("कोड नतोकिएको", "Code Pending") : L("कोड नतोकिएको", "Code Pending")}
        </button>
      )}
      <span className={`gov-ribbon-badge ${isUC ? "gov-ribbon-badge-uc" : "gov-ribbon-badge-contract"}`}>
        {isUC ? <Users size={13} /> : <FileSignature size={13} />}
        {isUC ? EXECUTION_MODE_LABELS.user_committee.ne : EXECUTION_MODE_LABELS.contract.en}
      </span>
      <span className="gov-ribbon-stat">
        {L("विनियोजित बजेट", "Allocated Budget")}
        {editing ? (
          <span className="gov-ribbon-budget-edit">
            <input
              autoFocus
              type="text" inputMode="decimal"
              min="0"
              step="any"
              value={draft}
              onFocus={(e) => e.currentTarget.select()}
              onChange={(e) => setDraft(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === "Enter") commitEdit();
                if (e.key === "Escape") setEditing(false);
              }}
              placeholder="—"
              aria-label={L("विनियोजित बजेट (रु.)", "Allocated Budget (NRs.)")}
            />
            <button type="button" className="icon-btn" title={L("सुरक्षित गर्नुहोस्", "Save (Enter)")} onClick={commitEdit}><Check size={13} /></button>
            <button type="button" className="icon-btn" title={L("रद्द गर्नुहोस्", "Cancel (Esc)")} onClick={() => setEditing(false)}><X size={13} /></button>
          </span>
        ) : (
          <b>
            NRs. {money(safeAllocated)}
            {onBudgetChange && (
              <button
                type="button"
                className="icon-btn gov-ribbon-pencil"
                title={L("विनियोजित बजेट सम्पादन गर्नुहोस्", "Edit allocated budget")}
                aria-label={L("विनियोजित बजेट सम्पादन गर्नुहोस्", "Edit allocated budget")}
                onClick={startEdit}
              >
                <Pencil size={12} />
              </button>
            )}
          </b>
        )}
      </span>
      <span className="gov-ribbon-stat gov-ribbon-total">
        {L("कुल अनुमानित लागत", "Total Estimated Cost")} <b>NRs. {money(safeEstimated)}</b>
      </span>
      {noBudget ? (
        <span className="gov-ribbon-status gov-ribbon-status-none">
          {L("बजेट तोकिएको छैन", "No budget set")}
        </span>
      ) : overBudget ? (
        <span className="gov-ribbon-status gov-ribbon-status-over">
          {L(`बजेटभन्दा बढी रु. ${money(overBy)}`, `Over by NRs. ${money(overBy)}`)}
        </span>
      ) : (
        <span className="gov-ribbon-status gov-ribbon-status-ok">
          {L("बजेटभित्र", "Within Budget")}
        </span>
      )}
      {isUC && (
        <span className="gov-ribbon-stat">
          {L("जनसहभागिता", "Public Participation (UCP)")} <b>{safeUcp.toFixed(2)}%</b>
        </span>
      )}
      <span className="gov-ribbon-spacer" />
      <LanguageToggle language={language} setLanguage={setLanguage} />
    </div>
  );
}
