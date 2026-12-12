import type { CompletionSettings } from "@/lib/estimate";
import { EXECUTION_MODE_LABELS, type ExecutionMode } from "@/lib/estimate";
import OfficialLetterhead from "@/components/OfficialLetterhead";
import type { LetterheadSettings } from "@/lib/letterhead";
import { DEFAULT_MUNICIPALITY } from "@/lib/municipality";
import { normalizeWardLocation, UNASSIGNED_WARD_VALUE } from "@/lib/projects";

type Props = {
  /** Office name printed at the top (project.officeName). */
  officeName?: string;
  /** Project name (data.project.name). */
  projectName?: string;
  /** Project ward (data.project.location) — normalized to an official ward. */
  location?: string;
  /** Configured total wards — used to normalize legacy free-text ward values. */
  totalWards?: number;
  /** Fiscal year (data.project.year). */
  fiscalYear?: string;
  /** Execution mode label line (contract / user committee). */
  executionMode?: ExecutionMode;
  /** Shared contract details (contractor, agreement no./date, work order). */
  completion?: CompletionSettings;
  /** Extra line under the contract details (e.g. bill label + date for IPC). */
  extraLine?: string;
  /** Official letterhead (आधिकारिक लेटरप्याड) — rendered above the office line when active. */
  letterhead?: LetterheadSettings | null;
};

/**
 * Official print header for billing documents (IPC, Completion, Final Bill):
 * office name, project particulars, execution mode and contractor/agreement
 * details. Screen-hidden (print-only) so it never clutters the workspace.
 */
export default function PrintHeader({ officeName, projectName, location, totalWards, fiscalYear, executionMode, completion, extraLine, letterhead }: Props) {
  const hasContract = completion && (completion.contractorName || completion.agreementNo || completion.agreementDate || completion.workOrderNo);
  const normalizedWard = normalizeWardLocation(location, totalWards ?? 7);
  return (
    <div className="print-header">
      <OfficialLetterhead letterhead={letterhead} />
      <div className="print-header-office">{String(officeName || DEFAULT_MUNICIPALITY.nameEn).toUpperCase()}</div>
      <div className="print-header-title">
        <span>Project: {projectName || "—"}</span>
        {normalizedWard !== UNASSIGNED_WARD_VALUE ? <span> · Ward: {normalizedWard}</span> : null}
        {fiscalYear ? <span> · F/Y: {fiscalYear}</span> : null}
      </div>
      {executionMode && <div className="print-header-sub">{executionMode === "user_committee" ? EXECUTION_MODE_LABELS.user_committee.ne : EXECUTION_MODE_LABELS.contract.en}</div>}
      {hasContract && (
        <div className="print-header-sub">
          {completion!.contractorName ? <span>Contractor: {completion!.contractorName}</span> : null}
          {completion!.agreementNo ? <span> · Agreement No.: {completion!.agreementNo}</span> : null}
          {completion!.agreementDate ? <span> · Agreement Date: {completion!.agreementDate}</span> : null}
          {completion!.workOrderNo ? <span> · Work Order No.: {completion!.workOrderNo}</span> : null}
        </div>
      )}
      {extraLine ? <div className="print-header-sub">{extraLine}</div> : null}
    </div>
  );
}
