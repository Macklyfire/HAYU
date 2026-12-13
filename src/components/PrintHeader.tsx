import type { CompletionSettings } from "@/lib/estimate";
import { EXECUTION_MODE_LABELS, type ExecutionMode } from "@/lib/estimate";
import OfficialLetterhead from "@/components/OfficialLetterhead";
import type { LetterheadSettings } from "@/lib/letterhead";
import { DEFAULT_MUNICIPALITY, normalizeMunicipality, type MunicipalityProfile } from "@/lib/municipality";
import { normalizeWardLocation, UNASSIGNED_WARD_VALUE } from "@/lib/projects";
import { isUserCommitteeMode, pickPrintLabel } from "@/lib/printLabels";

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
  /** Palika profile — drives the dynamic 3-column letterhead (banner fallback). */
  municipality?: MunicipalityProfile | null;
};

/**
 * Official print header for billing documents (IPC, Completion, Final Bill):
 * office name, project particulars, execution mode and contractor/agreement
 * details. Screen-hidden (print-only) so it never clutters the workspace.
 */
export default function PrintHeader({ officeName, projectName, location, totalWards, fiscalYear, executionMode, completion, extraLine, letterhead, municipality }: Props) {
  const muni = normalizeMunicipality(municipality ?? undefined);
  const resolvedOfficeName = (typeof officeName === "string" ? officeName.trim() : "") || muni.nameEn || DEFAULT_MUNICIPALITY.nameEn;
  const hasContract = completion && (completion.contractorName || completion.agreementNo || completion.agreementDate || completion.workOrderNo);
  const normalizedWard = normalizeWardLocation(location, totalWards ?? 7);
  /* Strict print language: Tender = Pure English, UC = Pure Nepali
     (the bilingual letterhead above is the sole exception). */
  const uc = isUserCommitteeMode(executionMode);
  const modeLabel = uc ? EXECUTION_MODE_LABELS.user_committee.ne : EXECUTION_MODE_LABELS.contract.en;
  return (
    <div className="print-header">
      <OfficialLetterhead letterhead={letterhead} municipality={municipality} />
      <div className="print-header-office">{String(resolvedOfficeName).toUpperCase()}</div>
      <div className="print-header-title">
        <span>{pickPrintLabel(executionMode, "योजना", "Project")}: {projectName || "—"}</span>
        {normalizedWard !== UNASSIGNED_WARD_VALUE ? <span> · {pickPrintLabel(executionMode, "वडा", "Ward")}: {normalizedWard}</span> : null}
        {fiscalYear ? <span> · {pickPrintLabel(executionMode, "आ.व.", "F/Y")}: {fiscalYear}</span> : null}
      </div>
      {executionMode && <div className="print-header-sub">{modeLabel}</div>}
      {hasContract && (
        <div className="print-header-sub">
          {completion!.contractorName ? <span>{pickPrintLabel(executionMode, "निर्माण व्यवसायी", "Contractor")}: {completion!.contractorName}</span> : null}
          {completion!.agreementNo ? <span> · {pickPrintLabel(executionMode, "सम्झौता नं.", "Agreement No.")}: {completion!.agreementNo}</span> : null}
          {completion!.agreementDate ? <span> · {pickPrintLabel(executionMode, "सम्झौता मिति", "Agreement Date")}: {completion!.agreementDate}</span> : null}
          {completion!.workOrderNo ? <span> · {pickPrintLabel(executionMode, "कार्य आदेश नं.", "Work Order No.")}: {completion!.workOrderNo}</span> : null}
        </div>
      )}
      {extraLine ? <div className="print-header-sub">{extraLine}</div> : null}
    </div>
  );
}
