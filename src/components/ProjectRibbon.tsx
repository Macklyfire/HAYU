import { ArrowLeft, Users, FileSignature } from "lucide-react";
import { formatMoney, safeNumber, type Precision } from "@/lib/format";
import { EXECUTION_MODE_LABELS, type ExecutionMode } from "@/lib/estimate";
import { LanguageToggle } from "@/components/LanguageToggle";
import type { Language } from "@/lib/translations";
import type { Dispatch, SetStateAction } from "react";

type Props = {
  projectName: string;
  projectId: string;
  executionMode: ExecutionMode;
  allocatedBudget: number;
  estimatedCost: number;
  /** Live Public Participation (UCP) share of total cost (%) — from Summary of Cost. */
  publicParticipationPct: number;
  precision: Precision;
  language: Language;
  setLanguage: Dispatch<SetStateAction<Language>>;
  onBack: () => void;
};

/**
 * Sticky workspace ribbon: Back · Project name/code · Mode badge ·
 * Allocated Budget · Estimate · live UCP% (or Within/Over Budget) ·
 * Language toggle. Hidden in print (see GovWorkflow.css).
 */
export default function ProjectRibbon({
  projectName,
  projectId,
  executionMode,
  allocatedBudget,
  estimatedCost,
  publicParticipationPct,
  precision,
  language,
  setLanguage,
  onBack,
}: Props) {
  const ne = language === "ne";
  const L = (neText: string, enText: string) => (ne ? neText : enText);
  const money = (n: number) => formatMoney(safeNumber(n), precision);
  const safeAllocated = safeNumber(allocatedBudget);
  const safeEstimated = safeNumber(estimatedCost);
  const safeUcp = safeNumber(publicParticipationPct);
  const safeMode: ExecutionMode = executionMode === "user_committee" ? "user_committee" : "contract";
  const isUC = safeMode === "user_committee";
  const overBudget = safeAllocated > 0 && safeEstimated > safeAllocated;

  return (
    <div className="gov-ribbon print:hidden">
      <button type="button" className="gov-ribbon-back" onClick={onBack}>
        <ArrowLeft size={15} /> {L("गृह · समग्र ड्यासबोर्ड", "Home · Global Dashboard")}
      </button>
      <span className="gov-ribbon-name">{projectName}</span>
      {projectId && <span className="gov-ribbon-code">{projectId}</span>}
      <span className={`gov-ribbon-badge ${isUC ? "gov-ribbon-badge-uc" : "gov-ribbon-badge-contract"}`}>
        {isUC ? <Users size={13} /> : <FileSignature size={13} />}
        {isUC ? EXECUTION_MODE_LABELS.user_committee.ne : EXECUTION_MODE_LABELS.contract.en}
      </span>
      <span className="gov-ribbon-stat">
        {L("विनियोजित बजेट", "Allocated Budget")} <b>NRs. {money(safeAllocated)}</b>
      </span>
      <span className="gov-ribbon-stat">
        {L("अनुमानित लागत", "Estimated Cost")} <b>NRs. {money(safeEstimated)}</b>
      </span>
      {isUC ? (
        <span className="gov-ribbon-stat">
          {L("जनसहभागिता (UCP)", "Public Participation (UCP)")} <b>{safeUcp.toFixed(2)}%</b>
        </span>
      ) : (
        <span className="gov-ribbon-stat">
          {safeAllocated > 0 ? (
            overBudget ? (
              <b className="gov-ribbon-over">{L("बजेटभन्दा बढी", "Over Budget")}</b>
            ) : (
              <b className="gov-ribbon-ok">{L("बजेटभित्र", "Within Budget")}</b>
            )
          ) : (
            <b>—</b>
          )}
        </span>
      )}
      <span className="gov-ribbon-spacer" />
      <LanguageToggle language={language} setLanguage={setLanguage} />
    </div>
  );
}
