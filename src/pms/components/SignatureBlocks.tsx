import type { StaffDirectory, WorkflowState } from "@/lib/auth";
import { ROLE_META } from "@/lib/auth";
import { isAutoSignMode } from "@/lib/signature";
import { DEFAULT_MUNICIPALITY, normalizeMunicipality, type MunicipalityProfile } from "@/lib/municipality";
import type { ExecutionMode } from "@/lib/estimate";
import { normalizeExecutionMode } from "@/lib/constants";
import {
  isUserCommitteeMode,
  officeStampLabel,
  printDateLabel,
  signatureColumnsFor,
  type SignatureKind,
} from "@/lib/printLabels";

type SigPerson = { name: string; designation: string; date?: string; signatureUrl?: string };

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
  /** Palika profile — fallback office identity when officeName/officeAddress
   *  are blank (normalized internally, so a raw stored profile is safe). */
  municipality?: MunicipalityProfile | null;
  /** Approval date shown in the Completion office block (CAO approval date). */
  approvalDate?: string;
  /** Optional override for the first column label (e.g. "Checked by"). */
  firstLabel?: string;
  /**
   * Execution mode — drives STRICT print language:
   *  contract (Tender) = Pure English signature labels;
   *  user_committee = Pure Nepali signature labels.
   * Falls back to contract when omitted.
   */
  executionMode?: ExecutionMode;
  /**
   * "bundle" = Full Estimate Package rendering: bare .sig-col children
   * (no .print-signatures-suite wrapper, no role label above the line)
   * showing Name + Designation ONCE, laid out by the .bundle-signatures
   * grid so break-inside:avoid keeps the block attached to the last
   * section — never an orphan signature-only page.
   */
  variant?: "default" | "bundle";
};

const person = (p?: SigPerson, fallbackName = "", fallbackDesig = "", fallbackSig?: string): SigPerson => ({
  name: (typeof p?.name === "string" ? p.name.trim() : "") || fallbackName,
  designation: (typeof p?.designation === "string" ? p.designation.trim() : "") || fallbackDesig,
  date: (typeof p?.date === "string" ? p.date.trim() : "") || "",
  signatureUrl:
    (typeof p?.signatureUrl === "string" ? p.signatureUrl.trim() : "") || fallbackSig || undefined,
});

const dirPerson = (directory: StaffDirectory | undefined, role: "subeng" | "engineer" | "cao"): SigPerson => {
  const entry = directory?.[role];
  const meta = ROLE_META[role];
  return {
    name: (typeof entry?.name === "string" ? entry.name : "") || meta?.defaultProfile?.name || "",
    designation: (typeof entry?.designation === "string" ? entry.designation : "") || meta?.defaultProfile?.designation || "",
    date: "",
    signatureUrl: (typeof entry?.signatureUrl === "string" ? entry.signatureUrl.trim() : "") || undefined,
  };
};

/**
 * Auto E-Sign image for a completed stage: rendered only when the global
 * Sign Mode is Auto E-Sign AND the stage has actually been signed (a
 * recorded workflow event with a name/date) AND the signatory has an
 * uploaded signature. Manual Sign mode, Pending… stages and users without
 * a signature leave the space above the line blank for wet ink.
 */
const autoSigSrc = (p: SigPerson, signed: boolean): string | undefined =>
  signed && isAutoSignMode() && p.signatureUrl ? p.signatureUrl : undefined;

/**
 * Transparent signature image centered directly above the signature line.
 * ALWAYS renders the fixed 36px slot (empty when no e-signature applies)
 * so every column's line stays on the exact same horizontal level —
 * signed, pending, manual-mode and contractor columns alike.
 * crossOrigin="anonymous" ensures transparent PNGs render crisply when
 * printing or saving to PDF (avoids CORS tainting the canvas).
 */
const SigImage = ({ src }: { src?: string }) =>
  src ? (
    <img
      src={src}
      alt=""
      aria-hidden="true"
      className="sig-image h-9 object-contain mx-auto -mb-2"
      draggable={false}
      crossOrigin="anonymous"
    />
  ) : (
    <span className="sig-image sig-image-empty" aria-hidden="true" />
  );

/** Resolve the effective execution mode (prop → contract). Callers pass
 *  the mode inline or via ExecutionModeContext. */
const resolveMode = (mode?: ExecutionMode): ExecutionMode => normalizeExecutionMode(mode);

/**
 * De-duplicate a designation against its column label so each signature
 * column shows the person's Name and Designation ONCE cleanly (no
 * duplicate role titles, e.g. designation "Sub-Engineer (5th Level)" is
 * kept as-is because the level adds information; an exact repeat of a
 * legacy parenthetical role suffix in the label is dropped).
 */
const cleanDesignation = (designation: string, label: string): string => {
  const d = (designation || "").trim();
  if (!d) return "";
  const m = label.match(/\(([^)]+)\)\s*$/);
  if (m && d.toLowerCase() === m[1].trim().toLowerCase()) return "";
  return d;
};

/**
 * Estimate / Measurement / AoC / BoQ / Rate Analysis / Technical Spec
 * print signature block (3 columns) — clean top labels, no parenthetical
 * role suffixes (Name + Designation show once under the line):
 *  Prepared by : · Checked by : · Approved by :
 * UC mode (pure Nepali):
 *  तयार गर्ने : · जाँच गर्ने : · स्वीकृत गर्ने :
 * Names come from the recorded workflow events first, then the legacy
 * editable signature fields, then the Staff Directory.
 */
export function EstimateSignatureBlock({ directory, workflow, signatures, executionMode, variant }: Props) {
  const mode = resolveMode(executionMode);
  const subD = dirPerson(directory, "subeng");
  const engD = dirPerson(directory, "engineer");
  const caoD = dirPerson(directory, "cao");
  const sub = person(
    workflow?.submittedBy ?? signatures?.prepared,
    subD.name,
    subD.designation,
    subD.signatureUrl,
  );
  const eng = person(
    workflow?.checkedBy ?? signatures?.checked,
    engD.name,
    engD.designation,
    engD.signatureUrl,
  );
  const cao = person(
    workflow?.approvedBy ?? signatures?.approved,
    caoD.name,
    caoD.designation,
    caoD.signatureUrl,
  );
  /* If the CAO's name is identical to their designation (e.g. both are
     "Chief Administrative Officer"), leave the name line blank for a
     manual signature and show the designation once cleanly underneath. */
  if (cao.name && cao.name === cao.designation) {
    cao.name = "";
  }
  const people: Record<string, SigPerson> = { prepared: sub, checked: eng, approved: cao };
  /* A stage counts as signed when its workflow event was recorded (or a
     legacy signature name/date exists) — Pending… stages stay blank. */
  const signedBy: Record<string, boolean> = {
    prepared: !!workflow?.submittedBy || !!sub.date,
    checked: !!workflow?.checkedBy || !!eng.date,
    approved: !!workflow?.approvedBy || !!cao.date,
  };
  const cols = signatureColumnsFor("estimate", mode);
  const dateLabel = printDateLabel(mode);
  /* Bundle variant: bare .sig-col children for the .bundle-signatures
     grid — Name + Designation ONCE, no role label above the line (the
     designation hint carries the role, e.g. "Engineer" / "Chief
     Administrative Officer"), so nothing duplicates. */
  if (variant === "bundle") {
    return (
      <>
        {cols.map(({ key, designationHint }) => {
          const p = people[key];
          const desig = cleanDesignation(p.designation, designationHint);
          return (
            <div className="sig-col" key={key}>
              <SigImage src={autoSigSrc(p, signedBy[key])} />
              <div className="sig-line min-h-[34px] border-t border-slate-800" />
              <b className="sig-name-print">{p.name}</b>
              {desig ? <small>{desig}</small> : null}
              {p.date ? <small className="sig-date-print">{dateLabel}: {p.date}</small> : null}
            </div>
          );
        })}
      </>
    );
  }
  return (
    <div className="print-signatures-suite print-signatures-3">
      {cols.map(({ key, label }) => {
        const p = people[key];
        const desig = cleanDesignation(p.designation, label);
        return (
          <div className="sig-col" key={key}>
            <span>{label} :</span>
            <SigImage src={autoSigSrc(p, signedBy[key])} />
            <div className="sig-line min-h-[34px] border-t border-slate-800" />
            <b className="sig-name-print">{p.name}</b>
            {desig ? <small>{desig}</small> : null}
            {p.date ? <small className="sig-date-print">{dateLabel}: {p.date}</small> : null}
          </div>
        );
      })}
    </div>
  );
}

/**
 * Running Bill / Payment Certificate (IPC) print signature block
 * (4 columns) — clean top labels, no parenthetical role suffixes:
 *  Contractor Signature (blank) · Checked by : ·
 *  Reviewed by : · Approved by :
 * UC mode (pure Nepali):
 *  निर्माण व्यवसायीको सही · जाँच गर्ने : ·
 *  पुनरावलोकन गर्ने : · स्वीकृत गर्ने :
 */
export function IpcSignatureBlock({ directory, workflow, executionMode }: Props) {
  const mode = resolveMode(executionMode);
  const subD = dirPerson(directory, "subeng");
  const engD = dirPerson(directory, "engineer");
  const caoD = dirPerson(directory, "cao");
  const sub = person(workflow?.submittedBy, subD.name, subD.designation, subD.signatureUrl);
  const eng = person(workflow?.checkedBy, engD.name, engD.designation, engD.signatureUrl);
  const cao = person(workflow?.approvedBy, caoD.name, caoD.designation, caoD.signatureUrl);
  const people: Record<string, SigPerson> = { checked: sub, reviewed: eng, approved: cao };
  const signedBy: Record<string, boolean> = {
    checked: !!workflow?.submittedBy,
    reviewed: !!workflow?.checkedBy,
    approved: !!workflow?.approvedBy,
  };
  const cols = signatureColumnsFor("ipc", mode);
  const dateLabel = printDateLabel(mode);
  return (
    <div className="print-signatures-suite print-signatures-4">
      {cols.map(({ key, label, designationHint }) => {
        if (key === "contractor") {
          return (
            <div className="sig-col" key={key}>
              <span>{label} :</span>
              <SigImage />
              <div className="sig-line min-h-[34px] border-t border-slate-800" />
              <small>{designationHint}</small>
            </div>
          );
        }
        const p = people[key];
        const desig = cleanDesignation(p.designation, label);
        return (
          <div className="sig-col" key={key}>
            <span>{label} :</span>
            <SigImage src={autoSigSrc(p, signedBy[key])} />
            <div className="sig-line min-h-[34px] border-t border-slate-800" />
            <b className="sig-name-print">{p.name}</b>
            {desig ? <small>{desig}</small> : null}
            {p.date ? <small className="sig-date-print">{dateLabel}: {p.date}</small> : null}
          </div>
        );
      })}
    </div>
  );
}

/**
 * Billing & Completion Package signature block for Tab 6 (Running Bill /
 * IPC) and Tab 7 (Payment Certificate) — 4 columns with a SINGLE clean
 * signature line per column (`border-t border-slate-800`, `min-h-[34px]`,
 * no double top border):
 *   PREPARED BY : (Contractor / उपभोक्ता समिति — blank for manual
 *   signature) · CHECKED BY : (Sub-Engineer) · REVIEWED BY : (Engineer) ·
 *   APPROVED BY : (Chief Administrative Officer)
 * UC mode (pure Nepali): तयार गर्ने · जाँच गर्ने · पुनरावलोकन गर्ने · स्वीकृत गर्ने.
 * Used only by the Billing & Completion Package print bundle; the
 * single-tab IPC block above is unchanged.
 */
export function BillingSignatureBlock({ directory, workflow, executionMode }: Props) {
  const mode = resolveMode(executionMode);
  const uc = isUserCommitteeMode(mode);
  const subD = dirPerson(directory, "subeng");
  const engD = dirPerson(directory, "engineer");
  const caoD = dirPerson(directory, "cao");
  const checked = person(workflow?.submittedBy, subD.name, subD.designation, subD.signatureUrl);
  const reviewed = person(workflow?.checkedBy, engD.name, engD.designation, engD.signatureUrl);
  const approved = person(workflow?.approvedBy, caoD.name, caoD.designation, caoD.signatureUrl);
  const people: Record<string, SigPerson> = { checked, reviewed, approved };
  const signedBy: Record<string, boolean> = {
    checked: !!workflow?.submittedBy,
    reviewed: !!workflow?.checkedBy,
    approved: !!workflow?.approvedBy,
  };
  const cols: Array<{ key: string; label: string; hint: string }> = uc
    ? [
        { key: "prepared", label: "तयार गर्ने", hint: "उपभोक्ता समिति" },
        { key: "checked", label: "जाँच गर्ने", hint: "सब-इन्जिनियर" },
        { key: "reviewed", label: "पुनरावलोकन गर्ने", hint: "इन्जिनियर" },
        { key: "approved", label: "स्वीकृत गर्ने", hint: "प्रमुख प्रशासकीय अधिकृत" },
      ]
    : [
        { key: "prepared", label: "PREPARED BY", hint: "Contractor" },
        { key: "checked", label: "CHECKED BY", hint: "Sub-Engineer" },
        { key: "reviewed", label: "REVIEWED BY", hint: "Engineer" },
        { key: "approved", label: "APPROVED BY", hint: "Chief Administrative Officer" },
      ];
  const dateLabel = printDateLabel(mode);
  return (
    <div className="print-signatures-suite print-signatures-4 billing-signatures">
      {cols.map(({ key, label, hint }) => {
        if (key === "prepared") {
          /* Blank for manual signature — Contractor / User Committee signs
             by hand above the line; only the role hint prints below it.
             The empty slot keeps its line level with the other columns. */
          return (
            <div className="sig-col" key={key}>
              <span>{label} :</span>
              <SigImage />
              <div className="sig-line min-h-[34px] border-t border-slate-800" />
              <small>{hint}</small>
            </div>
          );
        }
        const p = people[key];
        const desig = cleanDesignation(p.designation, hint);
        return (
          <div className="sig-col" key={key}>
            <span>{label} :</span>
            <SigImage src={autoSigSrc(p, signedBy[key])} />
            <div className="sig-line min-h-[34px] border-t border-slate-800" />
            <b className="sig-name-print">{p.name}</b>
            {desig ? <small>{desig}</small> : null}
            {p.date ? <small className="sig-date-print">{dateLabel}: {p.date}</small> : null}
          </div>
        );
      })}
    </div>
  );
}

/**
 * Work Completion Certificate signature block — NO contractor signature.
 * Clean 3-column Official Office Staff block — clean top labels, no
 * parenthetical role suffixes (Name + Designation show once under the
 * line):
 *   Checked by : · Reviewed by : · Approved by :
 * with the Official Office Name, Address and Office Stamp alongside.
 * UC mode (pure Nepali):
 *   जाँच गर्ने : · पुनरावलोकन गर्ने : ·
 *   स्वीकृत गर्ने : + कार्यालयको छाप
 * Names come from the recorded workflow events first, then the legacy
 * editable signature fields, then the Staff Directory.
 * Renders on screen (preview) and in print.
 */
export function CompletionSignatureBlock({ directory, workflow, signatures, officeName, officeAddress, municipality, approvalDate, firstLabel, executionMode }: Props) {
  const muni = normalizeMunicipality(municipality ?? undefined);
  const resolvedOfficeName = (typeof officeName === "string" ? officeName.trim() : "") || muni.nameEn || DEFAULT_MUNICIPALITY.nameEn;
  const resolvedOfficeAddress = (typeof officeAddress === "string" ? officeAddress.trim() : "") || muni.address || "";
  const mode = resolveMode(executionMode);
  const uc = isUserCommitteeMode(mode);
  const subD = dirPerson(directory, "subeng");
  const engD = dirPerson(directory, "engineer");
  const caoD = dirPerson(directory, "cao");
  const sub = person(
    workflow?.submittedBy ?? signatures?.prepared,
    subD.name,
    subD.designation,
    subD.signatureUrl,
  );
  const eng = person(
    workflow?.checkedBy ?? signatures?.checked,
    engD.name,
    engD.designation,
    engD.signatureUrl,
  );
  const cao = person(
    workflow?.approvedBy ?? signatures?.approved,
    caoD.name,
    caoD.designation,
    caoD.signatureUrl,
  );
  const people: Record<string, SigPerson> = { checked: sub, reviewed: eng, approved: cao };
  const signedBy: Record<string, boolean> = {
    checked: !!workflow?.submittedBy || !!sub.date,
    reviewed: !!workflow?.checkedBy || !!eng.date,
    approved: !!workflow?.approvedBy || !!cao.date,
  };
  const cols = signatureColumnsFor("completion", mode).map((c) =>
    c.key === "checked" && firstLabel ? { ...c, label: firstLabel } : c,
  );
  const approval = (typeof approvalDate === "string" ? approvalDate.trim() : "") || cao.date;
  const stamp = officeStampLabel(mode);
  const dateLabel = printDateLabel(mode);
  return (
    <div className="completion-signatures">
      <div className="completion-sig-grid">
        {cols.map(({ key, label }) => {
          const p = people[key];
          const desig = cleanDesignation(p.designation, label);
          return (
            <div className="completion-sig-col" key={key}>
              <span className="completion-sig-label">{label} :</span>
              <SigImage src={autoSigSrc(p, signedBy[key])} />
              <div className="completion-sig-line min-h-[34px] border-t border-slate-800" />
              <b className="completion-sig-name">{p.name}</b>
              {desig ? <small className="completion-sig-desig">{desig}</small> : null}
              {p.date ? <small className="completion-sig-date">{dateLabel}: {p.date}</small> : null}
            </div>
          );
        })}
      </div>
      <div className="completion-office-block">
        <div className="completion-office-details">
          <b className="completion-office-name">{String(resolvedOfficeName).toUpperCase()}</b>
          {resolvedOfficeAddress ? <div className="completion-office-address">{resolvedOfficeAddress}</div> : null}
          {approval ? (
            <div className="completion-office-approval">
              {uc ? "स्वीकृति मिति" : "Approval Date"}: <b>{approval}</b>
            </div>
          ) : null}
        </div>
        <div className="completion-office-stamp">
          <span>{stamp.title}</span>
          {stamp.sub ? <small>({stamp.sub})</small> : null}
        </div>
      </div>
    </div>
  );
}

/**
 * @deprecated Kept for backward compatibility — CompletionSheet now uses
 * CompletionSignatureBlock (3-column staff block + office stamp).
 */
export function CompletionOfficeBlock({ officeName, officeAddress, municipality, approvalDate, executionMode }: Props) {
  const mode = resolveMode(executionMode);
  const uc = isUserCommitteeMode(mode);
  const stamp = officeStampLabel(mode);
  const muni = normalizeMunicipality(municipality ?? undefined);
  const resolvedOfficeName = (typeof officeName === "string" ? officeName.trim() : "") || muni.nameEn || DEFAULT_MUNICIPALITY.nameEn;
  const resolvedOfficeAddress = (typeof officeAddress === "string" ? officeAddress.trim() : "") || muni.address || "";
  return (
    <div className="print-office-block">
      <div className="print-office-details">
        <b className="print-office-name">{String(resolvedOfficeName).toUpperCase()}</b>
        {resolvedOfficeAddress ? <div className="print-office-address">{resolvedOfficeAddress}</div> : null}
        {approvalDate ? (
          <div className="print-office-approval">
            {uc ? "स्वीकृति मिति" : "Approval Date"}: <b>{approvalDate}</b>
          </div>
        ) : null}
      </div>
      <div className="print-office-stamp">
        <span>{stamp.title}</span>
        {stamp.sub ? <small>({stamp.sub})</small> : null}
      </div>
    </div>
  );
}

/** Role badge label helper (re-exported for convenience). */
export const roleBadgeLabel = (role: keyof typeof ROLE_META): string => ROLE_META[role]?.badge ?? String(role ?? "");

/**
 * Print status stamp — a rubber-stamp style marker showing the project's
 * approval state on every printed sheet:
 *  - Draft → "DRAFT" (grey)
 *  - Submitted to Engineer → "SUBMITTED TO ENGINEER" (blue)
 *  - Checked by Engineer → "CHECKED BY ENGINEER" (amber)
 *  - Approved by CAO → "APPROVED BY CAO" + approval date (green)
 * Language is pure by execution mode (Tender = English, UC = Nepali).
 * Renders on screen (preview) and in print; hidden when no workflow given.
 */
export function WorkflowStamp({ workflow, executionMode }: { workflow?: WorkflowState; executionMode?: ExecutionMode }) {
  if (!workflow) return null;
  const mode = resolveMode(executionMode);
  const uc = isUserCommitteeMode(mode);
  const status = workflow.status;
  const approved = status === "Approved by CAO";
  const checked = status === "Checked by Engineer (Sent to CAO)";
  const submitted = status === "Submitted to Engineer";
  const label = uc
    ? approved
      ? "स्वीकृत"
      : checked
        ? "जाँच गरिएको"
        : submitted
          ? "पठाइएको"
          : "मस्यौदा"
    : approved
      ? "APPROVED BY CAO"
      : checked
        ? "CHECKED BY ENGINEER"
        : submitted
          ? "SUBMITTED TO ENGINEER"
          : "DRAFT";
  const sub = uc
    ? approved
      ? `${workflow.approvedBy?.date ?? ""}`.trim()
      : checked
        ? `${workflow.checkedBy?.date ?? ""}`.trim()
        : submitted
          ? `${workflow.submittedBy?.date ?? ""}`.trim()
          : "अझै स्वीकृत छैन"
    : approved
      ? `${workflow.approvedBy?.date ?? ""}`.trim()
      : checked
        ? `${workflow.checkedBy?.date ?? ""}`.trim()
        : submitted
          ? `${workflow.submittedBy?.date ?? ""}`.trim()
          : "Not yet approved";
  const tone = approved ? "approved" : checked ? "checked" : submitted ? "submitted" : "draft";
  return (
    <div className={`workflow-stamp workflow-stamp-${tone}`} aria-label={`Document status: ${status}`}>
      <b>{label}</b>
      {sub ? <small>{sub}</small> : null}
    </div>
  );
}

/* ------------------------------------------------------------------ */
/* Repeating per-page signature footer                                 */
/* ------------------------------------------------------------------ */

export type PrintSignatureFooterProps = Props & {
  /** Document kind — selects the exact signature columns for the footer. */
  kind: SignatureKind;
};

/**
 * Repeating signature footer rendered at the bottom of EVERY printed A4
 * page. Screen-hidden; under @media print it becomes `position: fixed;
 * bottom: 0` (see PrintSignatureFooter.css) so the browser repeats it on
 * every page. The matching `padding-bottom` on the printable content
 * (same stylesheet) guarantees table rows are never overlapped, and
 * `break-inside: avoid` on the in-flow signature block prevents an
 * orphan signature page.
 *
 * Each column shows the person's Name and Designation ONCE cleanly
 * (duplicate role titles are suppressed via `cleanDesignation`).
 */
export function PrintSignatureFooter({ kind, ...props }: PrintSignatureFooterProps) {
  if (kind === "ipc") {
    return (
      <div className="print-signature-footer print-signature-footer-ipc" aria-hidden="true">
        <IpcSignatureBlock {...props} />
      </div>
    );
  }
  if (kind === "completion") {
    return (
      <div className="print-signature-footer print-signature-footer-completion" aria-hidden="true">
        <CompletionSignatureBlock {...props} />
      </div>
    );
  }
  return (
    <div className="print-signature-footer print-signature-footer-estimate" aria-hidden="true">
      <EstimateSignatureBlock {...props} />
    </div>
  );
}
