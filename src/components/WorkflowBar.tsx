import { useState } from "react";
import {
  Send,
  Undo2,
  BadgeCheck,
  LockOpen,
  Lock,
  MessageSquareText,
  UserRound,
  CalendarDays,
  History,
  ChevronDown,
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
} from "@/lib/auth";
import type { Language } from "@/lib/translations";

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

const STEPS: Array<{ status: WorkflowState["status"]; label: string }> = [
  { status: "Draft (Sub-Engineer)", label: "Draft (Sub-Engineer)" },
  { status: "Submitted to Engineer", label: "Submitted to Engineer" },
  { status: "Checked by Engineer (Sent to CAO)", label: "Checked by Engineer (Sent to CAO)" },
  { status: "Approved by CAO", label: "Approved by CAO" },
];

const stepIndex = (status: WorkflowState["status"]): number =>
  Math.max(0, STEPS.findIndex((s) => s.status === status));

/**
 * Approval workflow action bar shown at the top of every opened project.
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

  const trail: Array<{ label: string; name?: string; designation?: string; date?: string }> = [
    {
      label: L("तयार / पेश गर्ने (सब-इन्जिनियर)", "Prepared / Submitted by (Sub-Engineer)"),
      name: safeWorkflow.submittedBy?.name,
      designation: safeWorkflow.submittedBy?.designation,
      date: safeWorkflow.submittedBy?.date,
    },
    {
      label: L("जाँच / समीक्षा गर्ने (इन्जिनियर)", "Checked / Reviewed by (Engineer)"),
      name: safeWorkflow.checkedBy?.name,
      designation: safeWorkflow.checkedBy?.designation,
      date: safeWorkflow.checkedBy?.date,
    },
    {
      label: L("स्वीकृत गर्ने (प्र.प्र.अ.)", "Approved by (CAO)"),
      name: safeWorkflow.approvedBy?.name,
      designation: safeWorkflow.approvedBy?.designation,
      date: safeWorkflow.approvedBy?.date,
    },
  ];

  return (
    <section className="workflow-bar print:hidden" aria-label={L("स्वीकृति प्रक्रिया", "Approval workflow")}>
      <div className="workflow-bar-head">
        <div className="workflow-bar-title">
          <span className="section-eyebrow">{L("स्वीकृति प्रक्रिया", "APPROVAL WORKFLOW")}</span>
          <h3>{L("सब-इन्जिनियर → इन्जिनियर → प्र.प्र.अ.", "Sub-Engineer → Engineer → CAO")}</h3>
        </div>
        <span className={workflowBadgeClass(status)}>{workflowStatusLabel(status, language)}</span>
      </div>

      {/* Stepper */}
      <ol className="workflow-steps">
        {STEPS.map((s, i) => (
          <li
            key={s.status}
            className={`workflow-step ${i < current ? "done" : ""} ${i === current ? "current" : ""}`}
          >
            <span className="workflow-step-dot">{i + 1}</span>
            <span className="workflow-step-label">{workflowStatusLabel(s.status, language)}</span>
          </li>
        ))}
      </ol>

      {/* Who signed what */}
      <div className="workflow-trail">
        {trail.map((t) => (
          <div className="workflow-trail-item" key={t.label}>
            <span className="workflow-trail-label">{t.label}</span>
            {t.name ? (
              <span className="workflow-trail-who">
                <UserRound size={12} /> <b>{t.name}</b>
                {t.designation ? <small>{t.designation}</small> : null}
                {t.date ? (
                  <small>
                    <CalendarDays size={11} /> {t.date}
                  </small>
                ) : null}
              </span>
            ) : (
              <span className="workflow-trail-pending">{L("बाँकी…", "Pending…")}</span>
            )}
          </div>
        ))}
      </div>

      {safeWorkflow.reviewRemarks && (
        <p className="workflow-remarks">
          <MessageSquareText size={14} /> <b>{L("इन्जिनियरको टिप्पणी:", "Engineer Remarks:")}</b> {safeWorkflow.reviewRemarks}
        </p>
      )}

      {/* Audit history — every recorded workflow action, oldest first */}
      {auditTrail.length > 0 && (
        <div className="workflow-history">
          <button
            type="button"
            className="workflow-history-toggle"
            onClick={() => setShowHistory((v) => !v)}
            aria-expanded={showHistory}
          >
            <History size={14} />
            {L(`कार्यवाही विवरण (${auditTrail.length} ${auditTrail.length === 1 ? "कार्य" : "कार्यहरू"})`, `Audit History (${auditTrail.length} ${auditTrail.length === 1 ? "action" : "actions"})`)}
            <ChevronDown size={14} className={`workflow-history-chevron ${showHistory ? "open" : ""}`} />
          </button>
          {showHistory && (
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
          )}
        </div>
      )}

      {locked && (
        <p className="workflow-lock-note">
          <Lock size={14} /> {ne ? <>यो योजना हाल <b>{workflowStatusLabel(status, language)}</b> अवस्थामा छ — सम्पादन लक गरिएको छ।</> : <>This project is locked at “<b>{workflowStatusLabel(status, language)}</b>” for your role.</>}
        </p>
      )}

      {/* Role actions */}
      <div className="workflow-actions">
        {role && profile && (
          <span className="workflow-actor">
            {ne ? <>लगइन भएको: <b>{profile.name}</b> · {profile.designation} ·{" "}</> : <>Logged in as <b>{profile.name}</b> · {profile.designation} ·{" "}</>}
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
            <Send size={15} /> {L("जाँचको लागि इन्जिनियरलाई पठाउनुहोस्", "Submit to Engineer")}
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
              <BadgeCheck size={15} /> {L("जाँच/समीक्षा गरी प्र.प्र.अ.लाई पठाउनुहोस्", "Verify & Forward to CAO")}
            </button>
            <button
              type="button"
              className="btn btn-outline workflow-btn workflow-btn-return"
              onClick={() => {
                onReturnToSubEngineer(remarks);
                setRemarks("");
              }}
            >
              <Undo2 size={15} /> {L("सब-इन्जिनियरलाई फिर्ता पठाउनुहोस्", "Return to Sub-Engineer")}
            </button>
          </>
        )}

        {canApprove && (
          <button type="button" className="btn workflow-btn workflow-btn-approve" onClick={onApprove}>
            <BadgeCheck size={15} /> {L("अनुमान / बिल स्वीकृत गर्नुहोस्", "Approve Estimate / Bill")}
          </button>
        )}

        {canUnlock && (
          <button type="button" className="btn btn-outline workflow-btn" onClick={onUnlock}>
            <LockOpen size={15} /> {L("पुनरावलोकनको लागि अनलक गर्नुहोस्", "Unlock for Revision")}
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
    </section>
  );
}
