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
    <div className="gov-ribbon project-ribbon print:hidden" role="region" aria-label="Project ribbon">
      <button type="button" className="gov-ribbon-back project-ribbon-back" onClick={onBack}>
        <ArrowLeft size={15} /> ← ड्यासबोर्ड (Back)
      </button>
      <span className="gov-ribbon-name project-ribbon-title" title={projectName}>{projectName || "—"}</span>
      <span className="gov-ribbon-code">योजना ID: {projectId || "—"}</span>
      <span className={`gov-ribbon-badge ${isUC ? "gov-ribbon-badge-uc" : "gov-ribbon-badge-contract"} project-ribbon-mode`}>
        {isUC ? <Users size={13} /> : <FileSignature size={13} />}
        {EXECUTION_MODE_LABELS[executionMode].full}
      </span>
      <span className="gov-ribbon-stat">कुल बजेट (Allocated Budget) <b>NRs. {money(allocatedBudget)}</b></span>
      <span className="gov-ribbon-stat">लागत अनुमान (Estimated Cost) <b>NRs. {money(estimatedCost)}</b></span>
      <span className="gov-ribbon-stat">जनसहभागिता % (UCP %) <b>{formatNum(publicParticipationPct, 2)}%</b></span>
      <span className="gov-ribbon-spacer" />
      <LanguageToggle language={language} setLanguage={setLanguage} />
    </div>
  );
}
