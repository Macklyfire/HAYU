import { useState } from "react";
import {
  Send,
  Undo2,
  BadgeCheck,
  LockOpen,
  Lock,
  MessageSquareText,
  CalendarDays,
  History,
  ChevronDown,
  ChevronRight,
} from "lucide-react";
import {
  ROLE_META,
  roleBadgeLabelNe,
  workflowAuditTrail,
  workflowBadgeClass,
  workflowStatusLabel,
  type RoleId,
  type StaffDirectory,
  type WorkflowState,
} from "@/pms/lib/auth";
import type { Language } from "@/pms/lib/translations";

type Props = {
  workflow: WorkflowState;
  /** Currently logged-in role (null = not logged in). */
  role: RoleId | null;
  /** Staff directory (for showing who will sign). */
  directory: StaffDirectory;
  /** True when the project is locked for the current role. */
  locked: boolean;
  /** UI language — drives clean Nepali workflow status display labels. */
  language?: Language;
  onSubmitToEngineer: () => void;
  onVerifyForward: (remarks: string) => void;
  onReturnToSubEngineer: (remarks: string) => void;
  onApprove: () => void;
  onUnlock: () => void;
};

const STEPS: Array<{ status: WorkflowState["status"]; en: string; ne: string }> = [
  { status: "Draft (Sub-Engineer)", en: "Draft", ne: "मस्यौदा" },
  { status: "Submitted to Engineer", en: "Submitted", ne: "पेश" },
  { status: "Checked by Engineer (Sent to CAO)", en: "Checked", ne: "जाँच" },
  { status: "Approved by CAO", en: "Approved", ne: "स्वीकृत" },
];

const stepIndex = (status: WorkflowState["status"]): number =>
  Math.max(0, STEPS.findIndex((s) => s.status === status));

/**
 * Approval workflow action bar shown at the top of every opened project.
 * Ultra-compact single-row layout: title + status pill, the 4 step pills,
 * inline signatory badges and the role action button(s) all sit on one
 * horizontal flex row (wrapping gracefully on smaller screens).
 * Buttons appear according to the logged-in role and the current status:
 *  - Sub-Engineer: Submit to Engineer
 *  - Engineer: Verify & Forward to CAO / Return to Sub-Engineer (+ remarks)
 *  - CAO: Approve (green) / Unlock for revision
 */
export default function WorkflowBar({
  workflow,
  role,
  directory,
  locked,
  language = "ne",
  onSubmitToEngineer,
  onVerifyForward,
  onReturnToSubEngineer,
  onApprove,
  onUnlock,
}: Props) {
  const [remarks, setRemarks] = useState("");
  const [showHistory, setShowHistory] = useState(false);
  const safeWorkflow = workflow && typeof workflow === "object" ? workflow : ({} as WorkflowState);
  const status = safeWorkflow.status ?? "Draft (Sub-Engineer)";
  const auditTrail = workflowAuditTrail(safeWorkflow);
  const current = stepIndex(status);
  const profile = role ? directory?.[role] ?? null : null;

  const showRemarks = role === "engineer" && status === "Submitted to Engineer";
  const canSubmit = role === "subeng" && (status === "Draft (Sub-Engineer)" || status === "Submitted to Engineer");
  const canVerify = role === "engineer" && status === "Submitted to Engineer";
  const canApprove = role === "cao" && status === "Checked by Engineer (Sent to CAO)";
  const canUnlock = role === "cao" && status === "Approved by CAO";

  const ne = language === "ne";
  const L = (neText: string, enText: string) => (ne ? neText : enText);

  const trail: Array<{ short: string; label: string; name?: string; designation?: string; date?: string }> = [
    {
      short: L("तयार", "Prepared"),
      label: L("तयार / पेश गर्ने (सब-इन्जिनियर)", "Prepared / Submitted by (Sub-Engineer)"),
      name: safeWorkflow.submittedBy?.name,
      designation: safeWorkflow.submittedBy?.designation,
      date: safeWorkflow.submittedBy?.date,
    },
    {
      short: L("जाँच", "Checked"),
      label: L("जाँच / समीक्षा गर्ने (इन्जिनियर)", "Checked / Reviewed by (Engineer)"),
      name: safeWorkflow.checkedBy?.name,
      designation: safeWorkflow.checkedBy?.designation,
      date: safeWorkflow.checkedBy?.date,
    },
    {
      short: L("स्वीकृत", "Approved"),
      label: L("स्वीकृत गर्ने (प्र.प्र.अ.)", "Approved by (CAO)"),
      name: safeWorkflow.approvedBy?.name,
      designation: safeWorkflow.approvedBy?.designation,
      date: safeWorkflow.approvedBy?.date,
    },
  ];

  return (
    <section className="workflow-bar print:hidden" aria-label={L("स्वीकृति प्रक्रिया", "Approval workflow")}>
      {/* Single compact row: title + status · steps · signatories · actions */}
      <div className="workflow-bar-row">
        <span className="workflow-bar-title-inline">
          {L("कार्यप्रवाह:", "WORKFLOW:")}
          <span className={workflowBadgeClass(status)}>{workflowStatusLabel(status, language)}</span>
        </span>

        {/* Stepper pills */}
        <div className="workflow-steps-compact" role="list" aria-label={L("स्वीकृति चरणहरू", "Approval steps")}>
          {STEPS.map((s, i) => (
            <span key={s.status} className="workflow-step-wrap">
              <span
                role="listitem"
                aria-current={i === current ? "step" : undefined}
                className={`workflow-step ${i < current ? "done" : ""} ${i === current ? "current" : ""}`}
              >
                <span className="workflow-step-dot">{i + 1}</span>
                <span className="workflow-step-label">{ne ? s.ne : s.en}</span>
              </span>
              {i < STEPS.length - 1 && (
                <ChevronRight size={12} className="workflow-step-arrow" aria-hidden="true" />
              )}
            </span>
          ))}
        </div>

        {/* Compact inline signatory summary */}
        <div className="workflow-signatories" aria-label={L("हस्ताक्षरकर्ता", "Signatories")}>
          {trail.map((t, i) => (
            <span key={t.label} className="workflow-sig-wrap">
              {i > 0 && (
                <span className="workflow-sig-sep" aria-hidden="true">
                  •
                </span>
              )}
              <span
                className={`workflow-sig ${t.name ? "signed" : "pending"}`}
                title={t.designation ? `${t.label} — ${t.designation}` : t.label}
              >
                <b>{t.short}:</b>{" "}
                {t.name ? (
                  <>
                    {t.name}
                    {t.date ? <span className="workflow-sig-date"> · {t.date}</span> : null}
                  </>
                ) : (
                  <span className="workflow-sig-pending">{L("बाँकी…", "Pending…")}</span>
                )}
              </span>
            </span>
          ))}
        </div>

        {/* Role actions */}
        <div className="workflow-bar-actions">
          {role && profile && (
            <span className="workflow-actor" title={profile.designation}>
              {ne ? <>लगइन भएको: <b>{profile.name}</b> ·{" "}</> : <>Logged in as <b>{profile.name}</b> ·{" "}</>}
              <span className="workflow-role-badge">{ne ? roleBadgeLabelNe(role) : ROLE_META[role]?.badge ?? role}</span>
            </span>
          )}

          {showRemarks && (
            <label className="workflow-remarks-field">
              <span>{L("समीक्षा टिप्पणी", "Review Remarks")}</span>
              <input
                value={remarks}
                onChange={(e) => setRemarks(e.target.value)}
                placeholder={L("उदाहरण: नापी जाँच भयो — ठीक छ / सुधार आवश्यक…", "e.g. Measurements verified — OK / Correction needed…")}
              />
            </label>
          )}

          {canSubmit && (
            <button type="button" className="btn btn-primary workflow-btn" onClick={onSubmitToEngineer}>
              <Send size={13} /> {L("जाँचको लागि इन्जिनियरलाई पठाउनुहोस्", "Submit to Engineer")}
            </button>
          )}

          {canVerify && (
            <>
              <button
                type="button"
                className="btn btn-primary workflow-btn"
                onClick={() => {
                  onVerifyForward(remarks);
                  setRemarks("");
                }}
              >
                <BadgeCheck size={13} /> {L("जाँच/समीक्षा गरी प्र.प्र.अ.लाई पठाउनुहोस्", "Verify & Forward to CAO")}
              </button>
              <button
                type="button"
                className="btn btn-outline workflow-btn workflow-btn-return"
                onClick={() => {
                  onReturnToSubEngineer(remarks);
                  setRemarks("");
                }}
              >
                <Undo2 size={13} /> {L("सब-इन्जिनियरलाई फिर्ता पठाउनुहोस्", "Return to Sub-Engineer")}
              </button>
            </>
          )}

          {canApprove && (
            <button type="button" className="btn workflow-btn workflow-btn-approve" onClick={onApprove}>
              <BadgeCheck size={13} /> {L("अनुमान / बिल स्वीकृत गर्नुहोस्", "Approve Estimate / Bill")}
            </button>
          )}

          {canUnlock && (
            <button type="button" className="btn btn-outline workflow-btn" onClick={onUnlock}>
              <LockOpen size={13} /> {L("पुनरावलोकनको लागि अनलक गर्नुहोस्", "Unlock for Revision")}
            </button>
          )}

          {auditTrail.length > 0 && (
            <button
              type="button"
              className="workflow-history-toggle-btn"
              onClick={() => setShowHistory((v) => !v)}
              aria-expanded={showHistory}
            >
              <History size={13} />
              {L(`कार्यवाही विवरण (${auditTrail.length})`, `Audit History (${auditTrail.length})`)}
              <ChevronDown size={13} className={`workflow-history-chevron ${showHistory ? "open" : ""}`} />
            </button>
          )}

          {!role && (
            <span className="workflow-login-hint">
              {ne ? <>कार्य गर्न माथिको <b>लगइन / भूमिका परिवर्तन</b> बटनबाट लगइन गर्नुहोस्।</> : <>Log in with the <b>Login / Switch Role</b> button above to act on this project.</>}
            </span>
          )}
          {role === "subeng" && status === "Checked by Engineer (Sent to CAO)" && (
            <span className="workflow-login-hint">{L("इन्जिनियरले जाँच गरी प्र.प्र.अ.लाई पठाइसक्नुभएको छ — प्र.प्र.अ.को स्वीकृतिको प्रतीक्षा गर्नुहोस्।", "Checked by Engineer and sent to CAO — awaiting CAO approval.")}</span>
          )}
          {role === "engineer" && status === "Draft (Sub-Engineer)" && (
            <span className="workflow-login-hint">{L("सब-इन्जिनियरले इन्जिनियरलाई पठाएपछि यहाँ जाँच/समीक्षा गर्न सकिन्छ।", "Available after the Sub-Engineer submits it to the Engineer.")}</span>
          )}
          {role === "cao" && status === "Submitted to Engineer" && (
            <span className="workflow-login-hint">{L("इन्जिनियरको जाँच बाँकी छ — इन्जिनियरले प्र.प्र.अ.लाई पठाएपछि स्वीकृत गर्न सकिन्छ।", "Awaiting Engineer verification before CAO approval.")}</span>
          )}
          {role === "cao" && status === "Draft (Sub-Engineer)" && (
            <span className="workflow-login-hint">{L("यो योजना अझै मस्यौदा अवस्थामा छ।", "This project is still in Draft.")}</span>
          )}
        </div>
      </div>

      {safeWorkflow.reviewRemarks && (
        <p className="workflow-remarks">
          <MessageSquareText size={13} /> <b>{L("इन्जिनियरको टिप्पणी:", "Engineer Remarks:")}</b> {safeWorkflow.reviewRemarks}
        </p>
      )}

      {locked && (
        <p className="workflow-lock-note">
          <Lock size={13} /> {ne ? <>यो योजना हाल <b>{workflowStatusLabel(status, language)}</b> अवस्थामा छ — सम्पादन लक गरिएको छ।</> : <>This project is locked at “<b>{workflowStatusLabel(status, language)}</b>” for your role.</>}
        </p>
      )}

      {/* Audit history — every recorded workflow action, oldest first (collapsed by default) */}
      {showHistory && auditTrail.length > 0 && (
        <div className="workflow-history">
          <ol className="workflow-history-list">
            {auditTrail.map((ev, i) => (
              <li className="workflow-history-item" key={`${ev.action}-${ev.date}-${i}`}>
                <span className={`workflow-history-dot workflow-history-dot-${ev.role}`} />
                <div className="workflow-history-body">
                  <b>{ev.action}</b>
                  <span className="workflow-history-who">
                    {ev.name} · {ev.designation} · <span className="workflow-role-badge">{ne ? roleBadgeLabelNe(ev.role) : ROLE_META[ev.role]?.badge ?? ev.role}</span>
                  </span>
                  {ev.remarks ? <span className="workflow-history-remarks">“{ev.remarks}”</span> : null}
                </div>
                <span className="workflow-history-date">
                  <CalendarDays size={11} /> {ev.date}
                </span>
              </li>
            ))}
          </ol>
        </div>
      )}
    </section>
  );
}
