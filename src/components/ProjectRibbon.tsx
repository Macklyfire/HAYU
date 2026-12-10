import { ArrowLeft, FileSignature, Users } from "lucide-react";
import { EXECUTION_MODE_LABELS, type ExecutionMode } from "@/lib/estimate";
import { formatMoney, formatNum, type Precision } from "@/lib/format";
import { LanguageToggle } from "@/components/LanguageToggle";
import type { Language } from "@/lib/translations";
import type { Dispatch, SetStateAction } from "react";

type Props = {
  projectName: string;
  projectId: string;
  executionMode: ExecutionMode;
  allocatedBudget: number;
  estimatedCost: number;
  publicParticipationPct: number;
  precision: Precision;
  language: Language;
  setLanguage: Dispatch<SetStateAction<Language>>;
  onBack: () => void;
};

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
  const money = (n: number) => formatMoney(n, precision);
  const isUC = executionMode === "user_committee";
  return (
    <div className="project-ribbon print:hidden" role="region" aria-label="Project ribbon">
      <button type="button" className="btn btn-outline project-ribbon-back" onClick={onBack}>
        <ArrowLeft size={15} /> ← ड्यासबोर्ड (Back)
      </button>
      <div className="project-ribbon-title">
        <b title={projectName}>{projectName || "—"}</b>
        <small>योजना ID: {projectId || "—"}</small>
      </div>
      <span className={`exec-mode-badge project-ribbon-mode ${isUC ? "exec-mode-uc" : "exec-mode-contract"}`}>
        {isUC ? <Users size={13} /> : <FileSignature size={13} />}
        {EXECUTION_MODE_LABELS[executionMode].full}
      </span>
      <div className="project-ribbon-stats">
        <span className="project-ribbon-stat">
          <small>कुल बजेट (Allocated Budget)</small>
          <b>NRs. {money(allocatedBudget)}</b>
        </span>
        <span className="project-ribbon-stat">
          <small>लागत अनुमान (Estimated Cost)</small>
          <b>NRs. {money(estimatedCost)}</b>
        </span>
        <span className="project-ribbon-stat project-ribbon-ucp">
          <small>जनसहभागिता % (UCP %)</small>
          <b>{formatNum(publicParticipationPct, 2)}%</b>
        </span>
      </div>
      <LanguageToggle language={language} setLanguage={setLanguage} />
    </div>
  );
}
