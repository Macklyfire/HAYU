import type { StaffDirectory, WorkflowState } from "@/lib/auth";
import { ROLE_META } from "@/lib/auth";
import { DEFAULT_MUNICIPALITY } from "@/lib/municipality";

type SigPerson = { name: string; designation: string; date?: string };

type Props = {
  /** Staff directory (real names & designations from Settings). */
  directory: StaffDirectory;
  /** Recorded workflow events — preferred source for names/dates when present. */
  workflow?: WorkflowState;
  /** Legacy editable signature fields (Estimate/Cost Report screen block). */
  signatures?: { prepared: SigPerson; checked: SigPerson; approved: SigPerson };
  /** Office particulars for the Completion official stamp block. */
  officeName?: string;
  officeAddress?: string;
  /** Approval date shown in the Completion office block (CAO approval date). */
  approvalDate?: string;
  /** Optional override for the first column label (e.g. "Checked by (Sub-Engineer)"). */
  firstLabel?: string;
  /**
   * "bundle" — Full Estimate Package print variant: each column renders
   * Name + Designation ONCE (no duplicate role label above the line and
   * again below it), e.g. "Er. Admin Engineer / Engineer",
   * "Chief Administrative Officer". Default keeps the legacy
   * "Prepared by / Checked by / Approved by" labels for single-tab prints.
   */
  variant?: "default" | "bundle";
};

const person = (p?: SigPerson, fallbackName = "", fallbackDesig = ""): SigPerson => ({
  name: (typeof p?.name === "string" ? p.name.trim() : "") || fallbackName,
  designation: (typeof p?.designation === "string" ? p.designation.trim() : "") || fallbackDesig,
  date: (typeof p?.date === "string" ? p.date.trim() : "") || "",
});

const dirPerson = (directory: StaffDirectory | undefined, role: "subeng" | "engineer" | "cao"): SigPerson => {
  const entry = directory?.[role];
  const meta = ROLE_META[role];
  return {
    name: (typeof entry?.name === "string" ? entry.name : "") || meta?.defaultProfile?.name || "",
    designation: (typeof entry?.designation === "string" ? entry.designation : "") || meta?.defaultProfile?.designation || "",
    date: "",
  };
};

/**
 * Estimate / Measurement / AOC print signature block (3 columns):
 * Prepared by (Sub-Engineer) · Checked by (Engineer) · Approved by (CAO).
 * Names come from the recorded workflow events first, then the legacy
 * editable signature fields, then the Staff Directory.
 */
export function EstimateSignatureBlock({ directory, workflow, signatures }: Props) {
  const subD = dirPerson(directory, "subeng");
  const engD = dirPerson(directory, "engineer");
  const caoD = dirPerson(directory, "cao");
  const sub = person(
    workflow?.submittedBy ?? signatures?.prepared,
    subD.name,
    subD.designation,
  );
  const eng = person(
    workflow?.checkedBy ?? signatures?.checked,
    engD.name,
    engD.designation,
  );
  const cao = person(
    workflow?.approvedBy ?? signatures?.approved,
    caoD.name,
    caoD.designation,
  );
  const cols: Array<{ label: string; p: SigPerson }> = [
    { label: "Prepared by", p: sub },
    { label: "Checked by", p: eng },
    { label: "Approved by", p: cao },
  ];
  return (
    <div className="print-signatures-suite print-signatures-3">
      {cols.map(({ label, p }) => (
        <div className="sig-col" key={label}>
          <span>{label}:</span>
          <div className="sig-line" />
          <b className="sig-name-print">{p.name}</b>
          <small>{p.designation}</small>
          {p.date ? <small className="sig-date-print">Date: {p.date}</small> : null}
        </div>
      ))}
    </div>
  );
}

/**
 * Running Bill / Thekka Bill (IPC) print signature block (4 columns):
 * Contractor Signature (निर्माण व्यवसायीको सही) — completely blank ·
 * Prepared by (Sub-Engineer) · Checked by (Engineer) · Approved by (CAO).
 */
export function IpcSignatureBlock({ directory, workflow }: Props) {
  const subD = dirPerson(directory, "subeng");
  const engD = dirPerson(directory, "engineer");
  const caoD = dirPerson(directory, "cao");
  const sub = person(workflow?.submittedBy, subD.name, subD.designation);
  const eng = person(workflow?.checkedBy, engD.name, engD.designation);
  const cao = person(workflow?.approvedBy, caoD.name, caoD.designation);
  return (
    <div className="print-signatures-suite print-signatures-4">
      <div className="sig-col">
        <span>Contractor Signature (निर्माण व्यवसायीको सही):</span>
        <div className="sig-line" />
        <small>Contractor Signature &amp; Stamp</small>
      </div>
      <div className="sig-col">
        <span>Prepared by (Sub-Engineer):</span>
        <div className="sig-line" />
        <b className="sig-name-print">{sub.name}</b>
        <small>{sub.designation}</small>
        {sub.date ? <small className="sig-date-print">Date: {sub.date}</small> : null}
      </div>
      <div className="sig-col">
        <span>Checked by (Engineer):</span>
        <div className="sig-line" />
        <b className="sig-name-print">{eng.name}</b>
        <small>{eng.designation}</small>
        {eng.date ? <small className="sig-date-print">Date: {eng.date}</small> : null}
      </div>
      <div className="sig-col">
        <span>Approved by (CAO):</span>
        <div className="sig-line" />
        <b className="sig-name-print">{cao.name}</b>
        <small>{cao.designation}</small>
        {cao.date ? <small className="sig-date-print">Date: {cao.date}</small> : null}
      </div>
    </div>
  );
}

/**
 * Work Completion & Summary signature block — NO contractor signature.
 * Clean 3-column Official Office Staff block:
 *   Checked by (Sub-Engineer / Estimate Preparer) · Reviewed by (Engineer) ·
 *   Approved by (CAO / Chief Administrative Officer)
 * with the Official Office Name, Address and Office Stamp alongside.
 * Names come from the recorded workflow events first, then the legacy
 * editable signature fields, then the Staff Directory.
 * Renders on screen (preview) and in print.
 */
export function CompletionSignatureBlock({ directory, workflow, signatures, officeName, officeAddress, approvalDate, firstLabel }: Props) {
  const subD = dirPerson(directory, "subeng");
  const engD = dirPerson(directory, "engineer");
  const caoD = dirPerson(directory, "cao");
  const sub = person(
    workflow?.submittedBy ?? signatures?.prepared,
    subD.name,
    subD.designation,
  );
  const eng = person(
    workflow?.checkedBy ?? signatures?.checked,
    engD.name,
    engD.designation,
  );
  const cao = person(
    workflow?.approvedBy ?? signatures?.approved,
    caoD.name,
    caoD.designation,
  );
  const cols: Array<{ label: string; p: SigPerson }> = [
    { label: firstLabel || "Prepared/Checked by (Sub-Engineer)", p: sub },
    { label: "Reviewed by (Engineer)", p: eng },
    { label: "Approved by (CAO)", p: cao },
  ];
  const approval = (typeof approvalDate === "string" ? approvalDate.trim() : "") || cao.date;
  return (
    <div className="completion-signatures">
      <div className="completion-sig-grid">
        {cols.map(({ label, p }) => (
          <div className="completion-sig-col" key={label}>
            <span className="completion-sig-label">{label}:</span>
            <div className="completion-sig-line" />
            <b className="completion-sig-name">{p.name}</b>
            <small className="completion-sig-desig">{p.designation}</small>
            {p.date ? <small className="completion-sig-date">Date: {p.date}</small> : null}
          </div>
        ))}
      </div>
      <div className="completion-office-block">
        <div className="completion-office-details">
          <b className="completion-office-name">{String(officeName || DEFAULT_MUNICIPALITY.nameEn).toUpperCase()}</b>
          {officeAddress ? <div className="completion-office-address">{officeAddress}</div> : null}
          {approval ? (
            <div className="completion-office-approval">
              Approval Date (स्वीकृति मिति): <b>{approval}</b>
            </div>
          ) : null}
        </div>
        <div className="completion-office-stamp">
          <span>कार्यालयको छाप</span>
          <small>(Official Office Stamp)</small>
        </div>
      </div>
    </div>
  );
}

/**
 * @deprecated Kept for backward compatibility — CompletionSheet now uses
 * CompletionSignatureBlock (3-column staff block + office stamp).
 */
export function CompletionOfficeBlock({ officeName, officeAddress, approvalDate }: Props) {
  return (
    <div className="print-office-block">
      <div className="print-office-details">
        <b className="print-office-name">{String(officeName || DEFAULT_MUNICIPALITY.nameEn).toUpperCase()}</b>
        {officeAddress ? <div className="print-office-address">{officeAddress}</div> : null}
        {approvalDate ? (
          <div className="print-office-approval">
            Approval Date (स्वीकृति मिति): <b>{approvalDate}</b>
          </div>
        ) : null}
      </div>
      <div className="print-office-stamp">
        <span>कार्यालयको छाप</span>
        <small>(Official Office Stamp)</small>
      </div>
    </div>
  );
}

/** Role badge label helper (re-exported for convenience). */
export const roleBadgeLabel = (role: keyof typeof ROLE_META): string => ROLE_META[role]?.badge ?? String(role ?? "");

/**
 * Print status stamp — a rubber-stamp style marker showing the project's
 * approval state on every printed sheet:
 *  - Draft → "DRAFT · मस्यौदा" (grey)
 *  - Submitted to Engineer → "SUBMITTED TO ENGINEER" (blue)
 *  - Checked by Engineer → "CHECKED BY ENGINEER" (amber)
 *  - Approved by CAO → "APPROVED BY CAO · स्वीकृत" + approval date (green)
 * Renders on screen (preview) and in print; hidden when no workflow given.
 */
export function WorkflowStamp({ workflow }: { workflow?: WorkflowState }) {
  if (!workflow) return null;
  const status = workflow.status;
  const approved = status === "Approved by CAO";
  const checked = status === "Checked by Engineer (Sent to CAO)";
  const submitted = status === "Submitted to Engineer";
  const label = approved
    ? "APPROVED BY CAO"
    : checked
      ? "CHECKED BY ENGINEER"
      : submitted
        ? "SUBMITTED TO ENGINEER"
        : "DRAFT";
  const sub = approved
    ? `स्वीकृत · ${workflow.approvedBy?.date ?? ""}`.trim()
    : checked
      ? `जाँच गरिएको · ${workflow.checkedBy?.date ?? ""}`.trim()
      : submitted
        ? `पठाइएको · ${workflow.submittedBy?.date ?? ""}`.trim()
        : "मस्यौदा · Not yet approved";
  const tone = approved ? "approved" : checked ? "checked" : submitted ? "submitted" : "draft";
  return (
    <div className={`workflow-stamp workflow-stamp-${tone}`} aria-label={`Document status: ${status}`}>
      <b>{label}</b>
      <small>{sub}</small>
    </div>
  );
}
