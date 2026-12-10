import type { StaffDirectory, WorkflowState } from "@/lib/auth";
import { ROLE_META } from "@/lib/auth";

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
};

const person = (p?: SigPerson, fallbackName = "", fallbackDesig = ""): SigPerson => ({
  name: p?.name?.trim() || fallbackName,
  designation: p?.designation?.trim() || fallbackDesig,
  date: p?.date?.trim() || "",
});

/**
 * Estimate / Measurement / AOC print signature block (3 columns):
 * Prepared by (Sub-Engineer) · Checked by (Engineer) · Approved by (CAO).
 * Names come from the recorded workflow events first, then the legacy
 * editable signature fields, then the Staff Directory.
 */
export function EstimateSignatureBlock({ directory, workflow, signatures }: Props) {
  const sub = person(
    workflow?.submittedBy ?? signatures?.prepared,
    directory.subeng.name,
    directory.subeng.designation,
  );
  const eng = person(
    workflow?.checkedBy ?? signatures?.checked,
    directory.engineer.name,
    directory.engineer.designation,
  );
  const cao = person(
    workflow?.approvedBy ?? signatures?.approved,
    directory.cao.name,
    directory.cao.designation,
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
 * Prepared by (Contractor) — completely blank · Checked by (Sub-Engineer) ·
 * Reviewed by (Engineer) · Approved by (CAO).
 */
export function IpcSignatureBlock({ directory, workflow }: Props) {
  const sub = person(workflow?.submittedBy, directory.subeng.name, directory.subeng.designation);
  const eng = person(workflow?.checkedBy, directory.engineer.name, directory.engineer.designation);
  const cao = person(workflow?.approvedBy, directory.cao.name, directory.cao.designation);
  return (
    <div className="print-signatures-suite print-signatures-4">
      <div className="sig-col">
        <span>Prepared by (Contractor):</span>
        <div className="sig-line" />
        <small>Contractor Signature &amp; Stamp</small>
      </div>
      <div className="sig-col">
        <span>Checked by:</span>
        <div className="sig-line" />
        <b className="sig-name-print">{sub.name}</b>
        <small>{sub.designation}</small>
        {sub.date ? <small className="sig-date-print">Date: {sub.date}</small> : null}
      </div>
      <div className="sig-col">
        <span>Reviewed by:</span>
        <div className="sig-line" />
        <b className="sig-name-print">{eng.name}</b>
        <small>{eng.designation}</small>
        {eng.date ? <small className="sig-date-print">Date: {eng.date}</small> : null}
      </div>
      <div className="sig-col">
        <span>Approved by:</span>
        <div className="sig-line" />
        <b className="sig-name-print">{cao.name}</b>
        <small>{cao.designation}</small>
        {cao.date ? <small className="sig-date-print">Date: {cao.date}</small> : null}
      </div>
    </div>
  );
}

/**
 * Work Completion & Summary print block — NO individual staff/contractor
 * signatures. Only the Official Office Block: office name, address,
 * approval date and the official office stamp box.
 */
export function CompletionOfficeBlock({ officeName, officeAddress, approvalDate }: Props) {
  return (
    <div className="print-office-block">
      <div className="print-office-details">
        <b className="print-office-name">{(officeName || "Golanjor Rural Municipality").toUpperCase()}</b>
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
export const roleBadgeLabel = (role: keyof typeof ROLE_META): string => ROLE_META[role].badge;
