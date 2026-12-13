import type { CompletionSettings } from "@/lib/estimate";
import { EXECUTION_MODE_LABELS, type ExecutionMode } from "@/lib/estimate";
import OfficialLetterhead from "@/components/OfficialLetterhead";
import type { LetterheadSettings } from "@/lib/letterhead";
import { DEFAULT_MUNICIPALITY, normalizeMunicipality, type MunicipalityProfile } from "@/lib/municipality";
import { normalizeWardLocation, UNASSIGNED_WARD_VALUE } from "@/lib/projects";
import { pickPrintLabel } from "@/lib/printLabels";
import { useExecutionMode } from "@/context/ExecutionModeContext";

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
     (the bilingual letterhead above is the sole exception).
     Execution mode from the provider (Index.tsx wraps the workspace);
     the `executionMode` prop is kept only for backward compatibility. */
  const { mode: execMode, isUserCommittee: uc } = useExecutionMode();
  const PL = (neText: string, enText: string) => pickPrintLabel(execMode, neText, enText);
  const modeLabel = uc ? EXECUTION_MODE_LABELS.user_committee.ne : EXECUTION_MODE_LABELS.contract.en;
  return (
    <div className="print-header">
      <OfficialLetterhead letterhead={letterhead} municipality={municipality} />
      <div className="print-header-office">{String(resolvedOfficeName).toUpperCase()}</div>
      <div className="print-header-title">
        <span>{PL("योजना", "Project")}: {projectName || "—"}</span>
        {normalizedWard !== UNASSIGNED_WARD_VALUE ? <span> · {PL("वडा", "Ward")}: {normalizedWard}</span> : null}
        {fiscalYear ? <span> · {PL("आ.व.", "F/Y")}: {fiscalYear}</span> : null}
      </div>
      {execMode && <div className="print-header-sub">{modeLabel}</div>}
      {hasContract && (
        <div className="print-header-sub">
          {completion!.contractorName ? <span>{PL("निर्माण व्यवसायी", "Contractor")}: {completion!.contractorName}</span> : null}
          {completion!.agreementNo ? <span> · {PL("सम्झौता नं.", "Agreement No.")}: {completion!.agreementNo}</span> : null}
          {completion!.agreementDate ? <span> · {PL("सम्झौता मिति", "Agreement Date")}: {completion!.agreementDate}</span> : null}
          {completion!.workOrderNo ? <span> · {PL("कार्य आदेश नं.", "Work Order No.")}: {completion!.workOrderNo}</span> : null}
        </div>
      )}
      {extraLine ? <div className="print-header-sub">{extraLine}</div> : null}
    </div>
  );
}
