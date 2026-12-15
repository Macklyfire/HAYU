/* ------------------------------------------------------------------ */
/* Multi-Role Authentication & Approval Workflow                       */
/*                                                                     */
/* Authentication is Supabase-only: users sign in with                 */
/* `supabase.auth.signInWithPassword`, and their role                  */
/* (`super_admin` | `engineer_admin` | `sub_engineer` | `cao`) is read */
/* strictly from the `public.user_profiles` table. There are NO        */
/* hardcoded or environment-variable fallback credentials.             */
/*                                                                     */
/* Three roles (Sub-Engineer -> Engineer -> CAO):                      */
/*  - Sub-Engineer / Operator: prepares estimates, checks IPCs,        */
/*    submits to Engineer.                                             */
/*  - Engineer / System Admin: full Master Rates & Norms editing       */
/*    rights PLUS engineering check/review (Verify & Forward to CAO /  */
/*    Return to Sub-Engineer).                                         */
/*  - CAO / Chief Administrative Officer: final approving authority    */
/*    only (Approve Estimate / Bill, unlock for revision). CAO cannot  */
/*    edit Master Rates & Norms.                                       */
/* Real names & designations come from the user's `user_profiles` row  */
/* (and an editable local Staff Directory fallback for print labels).  */
/* ------------------------------------------------------------------ */

import { SUPER_ADMIN_EMAIL } from "@/pms/lib/constants";

export { SUPER_ADMIN_EMAIL };

export type RoleId = "subeng" | "engineer" | "cao";

export type StaffProfile = {
  name: string;
  designation: string;
  /** Transparent PNG signature URL (user_profiles.signature_url) — printed
   *  above the signature line in Auto E-Sign mode. Undefined = no signature. */
  signatureUrl?: string;
};

export type StaffDirectory = Record<RoleId, StaffProfile>;

export type WorkflowStatus =
  | "Draft (Sub-Engineer)"
  | "Submitted to Engineer"
  | "Checked by Engineer (Sent to CAO)"
  | "Approved by CAO";

export const WORKFLOW_STATUSES: WorkflowStatus[] = [
  "Draft (Sub-Engineer)",
  "Submitted to Engineer",
  "Checked by Engineer (Sent to CAO)",
  "Approved by CAO",
];

export const DEFAULT_WORKFLOW_STATUS: WorkflowStatus = "Draft (Sub-Engineer)";

/** One recorded workflow action (who did what, when). */
export type WorkflowEvent = {
  role: RoleId;
  action: string;
  name: string;
  designation: string;
  date: string;
  remarks?: string;
};

/** Per-project approval trail stored inside the workspace. */
export type WorkflowState = {
  status: WorkflowStatus;
  submittedBy?: WorkflowEvent;
  checkedBy?: WorkflowEvent;
  approvedBy?: WorkflowEvent;
  returnedBy?: WorkflowEvent;
  unlockedBy?: WorkflowEvent;
  /** Latest Engineer review remarks (shown in the workflow bar). */
  reviewRemarks?: string;
  /**
   * Append-only audit log of every workflow action (oldest first).
   * Newer projects record each submit/verify/return/approve/unlock here;
   * older projects without it fall back to the single-event fields above.
   */
  events?: WorkflowEvent[];
};

export const DEFAULT_WORKFLOW: WorkflowState = { status: DEFAULT_WORKFLOW_STATUS };

export const isWorkflowStatus = (v: unknown): v is WorkflowStatus =>
  typeof v === "string" && (WORKFLOW_STATUSES as string[]).includes(v);

/** Normalize any persisted/restored workflow value into a safe WorkflowState. */
export const normalizeWorkflow = (v: unknown): WorkflowState => {
  if (!v || typeof v !== "object") return { ...DEFAULT_WORKFLOW };
  const w = v as Partial<WorkflowState>;
  const events = Array.isArray(w.events)
    ? w.events.filter(
        (e): e is WorkflowEvent =>
          !!e && typeof e === "object" && typeof (e as WorkflowEvent).action === "string" && typeof (e as WorkflowEvent).role === "string",
      )
    : undefined;
  return {
    status: isWorkflowStatus(w.status) ? w.status : DEFAULT_WORKFLOW_STATUS,
    submittedBy: w.submittedBy,
    checkedBy: w.checkedBy,
    approvedBy: w.approvedBy,
    returnedBy: w.returnedBy,
    unlockedBy: w.unlockedBy,
    reviewRemarks: typeof w.reviewRemarks === "string" ? w.reviewRemarks : undefined,
    events: events && events.length ? events : undefined,
  };
};

/**
 * Full audit trail for a project: the append-only event log when present,
 * otherwise reconstructed (oldest first) from the single-event fields so
 * older projects still show their history.
 */
export const workflowAuditTrail = (workflow: WorkflowState | undefined): WorkflowEvent[] => {
  if (!workflow || typeof workflow !== "object") return [];
  if (Array.isArray(workflow.events) && workflow.events.length) {
    return workflow.events.filter((ev) => !!ev && typeof ev === "object");
  }
  const trail: WorkflowEvent[] = [];
  if (workflow.submittedBy) trail.push(workflow.submittedBy);
  if (workflow.returnedBy) trail.push(workflow.returnedBy);
  if (workflow.checkedBy) trail.push(workflow.checkedBy);
  if (workflow.approvedBy) trail.push(workflow.approvedBy);
  if (workflow.unlockedBy) trail.push(workflow.unlockedBy);
  return trail;
};

/* ------------------------------------------------------------------ */
/* Role metadata                                                       */
/* ------------------------------------------------------------------ */

export type RoleMeta = {
  id: RoleId;
  /** Short badge label shown in the header. */
  badge: string;
  /** Full role title. */
  title: string;
  /** Default staff profile (editable in Settings → Staff Directory). */
  defaultProfile: StaffProfile;
};

export const ROLE_META: Record<RoleId, RoleMeta> = {
  subeng: {
    id: "subeng",
    badge: "Sub-Engineer",
    title: "Sub-Engineer / Operator",
    defaultProfile: { name: "Sub-Engineer", designation: "Sub-Engineer (5th Level)" },
  },
  engineer: {
    id: "engineer",
    badge: "Engineer (Admin)",
    title: "Engineer / System Admin",
    defaultProfile: { name: "Engineer", designation: "Engineer (6th/7th Level)" },
  },
  cao: {
    id: "cao",
    badge: "CAO",
    title: "CAO / Chief Administrative Officer",
    defaultProfile: { name: "Chief Administrative Officer", designation: "Chief Administrative Officer (CAO)" },
  },
};

export const ROLE_ORDER: RoleId[] = ["subeng", "engineer", "cao"];

/** Numeric seniority — used for permission checks (cao > engineer > subeng). */
export const ROLE_LEVEL: Record<RoleId, number> = { subeng: 1, engineer: 2, cao: 3 };

/* ------------------------------------------------------------------ */
/* Staff Directory (editable in Settings, persisted locally)           */
/* ------------------------------------------------------------------ */

export const STAFF_DIRECTORY_KEY = "golanjor-staff-directory-v1";

export const DEFAULT_STAFF_DIRECTORY: StaffDirectory = {
  subeng: { ...ROLE_META.subeng.defaultProfile },
  engineer: { ...ROLE_META.engineer.defaultProfile },
  cao: { ...ROLE_META.cao.defaultProfile },
};

export const normalizeStaffDirectory = (v: unknown): StaffDirectory => {
  const out: StaffDirectory = {
    subeng: { ...DEFAULT_STAFF_DIRECTORY.subeng },
    engineer: { ...DEFAULT_STAFF_DIRECTORY.engineer },
    cao: { ...DEFAULT_STAFF_DIRECTORY.cao },
  };
  if (!v || typeof v !== "object") return out;
  const rec = v as Record<string, unknown>;
  ROLE_ORDER.forEach((role) => {
    const p = rec[role];
    if (p && typeof p === "object") {
      const prof = p as Partial<StaffProfile>;
      if (typeof prof.name === "string" && prof.name.trim()) out[role].name = prof.name;
      if (typeof prof.designation === "string" && prof.designation.trim()) out[role].designation = prof.designation;
      if (typeof prof.signatureUrl === "string" && prof.signatureUrl.trim()) out[role].signatureUrl = prof.signatureUrl.trim();
    }
  });
  return out;
};

export const readStaffDirectory = (): StaffDirectory => {
  try {
    const raw = localStorage.getItem(STAFF_DIRECTORY_KEY);
    if (raw) return normalizeStaffDirectory(JSON.parse(raw));
  } catch {
    /* fall through to defaults */
  }
  return { subeng: { ...DEFAULT_STAFF_DIRECTORY.subeng }, engineer: { ...DEFAULT_STAFF_DIRECTORY.engineer }, cao: { ...DEFAULT_STAFF_DIRECTORY.cao } };
};

export const writeStaffDirectory = (dir: StaffDirectory): void => {
  try {
    localStorage.setItem(STAFF_DIRECTORY_KEY, JSON.stringify(normalizeStaffDirectory(dir)));
  } catch {
    /* storage unavailable — directory simply won't persist */
  }
};

/* ------------------------------------------------------------------ */
/* Permissions                                                         */
/* ------------------------------------------------------------------ */

/** Tooltip shown on locked Master Rate & Norms controls. */
export const MASTER_LOCK_TOOLTIP = "मुख्य सेटिङ तथा दररेटहरू इन्जिनियर (प्रशासक) ले मात्र परिवर्तन गर्न मिल्छ।";

/**
 * Engineer (System Admin) unlocks Master Rates & Norms editing.
 * Sub-Engineer, CAO and logged-out users are strictly Read-Only here;
 * CAO is the final approving authority only. The Super Admin maps to
 * the internal "engineer" app role, so it is included automatically.
 */
export const canEditMasterRates = (role: RoleId | null): boolean => role === "engineer";

/**
 * Editing lock: once a project is Approved by CAO it is locked for everyone
 * except the CAO (who may unlock it for revision). While a project sits with
 * the Engineer or CAO for review, the Sub-Engineer can no longer edit it.
 */
export const isProjectLocked = (workflow: WorkflowState | undefined, role: RoleId | null): boolean => {
  const status = workflow?.status ?? DEFAULT_WORKFLOW_STATUS;
  if (status === "Approved by CAO") return role !== "cao";
  if (status === "Checked by Engineer (Sent to CAO)") return role === "subeng";
  if (status === "Submitted to Engineer") return role === "subeng";
  return false;
};

/** Today's date as DD/MM/YYYY (matches the app's other date fields). */
export const todayDateString = (): string => {
  const d = new Date();
  const dd = String(d.getDate()).padStart(2, "0");
  const mm = String(d.getMonth() + 1).padStart(2, "0");
  return `${dd}/${mm}/${d.getFullYear()}`;
};

/** Build a workflow event from the logged-in user's staff profile. */
export const makeWorkflowEvent = (
  role: RoleId,
  action: string,
  directory: StaffDirectory,
  remarks?: string,
): WorkflowEvent => ({
  role,
  action,
  name: directory?.[role]?.name || ROLE_META[role]?.defaultProfile?.name || "",
  designation: directory?.[role]?.designation || ROLE_META[role]?.defaultProfile?.designation || "",
  date: todayDateString(),
  remarks: remarks?.trim() ? remarks.trim() : undefined,
});

/**
 * Clean Nepali UI display labels for the workflow statuses. Display-only:
 * the underlying database enum values (`WORKFLOW_STATUSES`) are never
 * changed — every comparison, RBAC rule and Supabase query keeps using the
 * English enum strings.
 */
export const WORKFLOW_STATUS_LABELS_NE: Record<WorkflowStatus, string> = {
  "Draft (Sub-Engineer)": "मस्यौदा (सब-इन्जिनियर)",
  "Submitted to Engineer": "इन्जिनियर समक्ष पेश",
  "Checked by Engineer (Sent to CAO)": "प्र.प्र.अ. (CAO) समक्ष पेश",
  "Approved by CAO": "प्र.प्र.अ. (CAO) बाट स्वीकृत",
};

/**
 * Language-aware workflow status label for UI display. In Nepali mode the
 * status maps to its clean Nepali label; in English mode the enum value is
 * shown unchanged. Also accepts the spec's short `'Sent to CAO'` alias for
 * the checked stage so legacy/display strings map cleanly without touching
 * the stored enum.
 */
export const workflowStatusLabel = (
  status: WorkflowStatus | "Sent to CAO" | string | null | undefined,
  language: "ne" | "en" = "ne",
): string => {
  const raw = typeof status === "string" ? status : "";
  if (language !== "ne") return raw;
  if (raw === "Sent to CAO") return WORKFLOW_STATUS_LABELS_NE["Checked by Engineer (Sent to CAO)"];
  return WORKFLOW_STATUS_LABELS_NE[raw as WorkflowStatus] ?? raw;
};

/** CSS modifier for the approval status badge. */
export const workflowBadgeClass = (status: WorkflowStatus): string => {
  switch (status) {
    case "Approved by CAO":
      return "wf-badge wf-badge-approved";
    case "Checked by Engineer (Sent to CAO)":
      return "wf-badge wf-badge-checked";
    case "Submitted to Engineer":
      return "wf-badge wf-badge-submitted";
    default:
      return "wf-badge wf-badge-draft";
  }
};

/* ------------------------------------------------------------------ */
/* Supabase role mapping                                               */
/*                                                                     */
/* Cloud roles stored in `user_profiles.role` (and auth metadata):     */
/*  - super_admin    → engineer  (system creator — full admin powers,  */
/*                                displayed as "Super Admin")          */
/*  - engineer_admin → engineer  (Master Rates & Norms + Verify)       */
/*  - sub_engineer   → subeng    (create/edit, Submit to Engineer)     */
/*  - cao            → cao       (final Approve Estimate / Bill)       */
/*                                                                     */
/* `super_admin` is reserved exclusively for the system creator        */
/* (sudiphayu@gmail.com). It maps to the internal "engineer" app role  */
/* so workflow actions, signature blocks and cloud sync keep working, */
/* while `isSuperAdmin` (email OR role) drives the Super Admin label, */
/* badge and the exclusive right to assign/revoke `engineer_admin`.   */
/* ------------------------------------------------------------------ */

export type SupabaseRole = "super_admin" | "engineer_admin" | "sub_engineer" | "cao";

/** The one and only Super Admin account (system creator) — single source of truth in lib/constants (re-exported above). */

/** True when the given email belongs to the Super Admin account. */
export const isSuperAdminEmail = (email: string | null | undefined): boolean =>
  !!email && email.toLowerCase() === SUPER_ADMIN_EMAIL;

export const SUPABASE_ROLE_TO_APP: Record<SupabaseRole, RoleId> = {
  super_admin: "engineer",
  engineer_admin: "engineer",
  sub_engineer: "subeng",
  cao: "cao",
};

export const APP_ROLE_TO_SUPABASE: Record<RoleId, SupabaseRole> = {
  subeng: "sub_engineer",
  engineer: "engineer_admin",
  cao: "cao",
};

/** Normalize any persisted Supabase role value into a safe SupabaseRole. */
export const normalizeSupabaseRole = (v: unknown): SupabaseRole => {
  if (v === "super_admin") return "super_admin";
  if (v === "engineer_admin" || v === "engineer" || v === "admin") return "engineer_admin";
  if (v === "cao") return "cao";
  return "sub_engineer";
};

/** Map a Supabase role string to the app's internal RoleId. */
export const supabaseRoleToAppRole = (v: unknown): RoleId =>
  SUPABASE_ROLE_TO_APP[normalizeSupabaseRole(v)];

/** A staff profile row from the `user_profiles` table. */
export type UserProfile = {
  id: string;
  email: string;
  role: SupabaseRole;
  fullName: string;
  designation: string;
  /** Account active flag — inactive users are signed out at login. */
  isActive: boolean;
  /** Transparent PNG signature URL (user_profiles.signature_url) — null when
   *  the user has not uploaded one (print leaves the space blank). */
  signatureUrl: string | null;
};

/** Build the StaffDirectory entries implied by a cloud profile. */
export const staffProfileFromUserProfile = (p: UserProfile): StaffProfile => ({
  name: p.fullName || ROLE_META[SUPABASE_ROLE_TO_APP[p.role] ?? "subeng"]?.defaultProfile?.name || "",
  designation: p.designation || ROLE_META[SUPABASE_ROLE_TO_APP[p.role] ?? "subeng"]?.defaultProfile?.designation || "",
  signatureUrl: p.signatureUrl || undefined,
});

/**
 * Coerce any profile-shaped value (Supabase row, auth metadata fallback,
 * legacy cache) into a safe UserProfile so header badges and Admin panels
 * never crash on null fields:
 *  - fullName  → full_name || email || "User"
 *  - designation → designation || ""
 *  - role      → role || "sub_engineer" (via normalizeSupabaseRole)
 * Accepts both camelCase (UserProfile) and snake_case (DB row) keys.
 */
export const normalizeUserProfile = (v: unknown): UserProfile => {
  const o = v && typeof v === "object" ? (v as Record<string, unknown>) : {};
  const email = typeof o.email === "string" ? o.email : "";
  const rawName = o.fullName ?? o.full_name ?? o.name;
  const fullName =
    typeof rawName === "string" && rawName.trim() ? rawName : email || "User";
  const rawDesignation = o.designation;
  const rawSignature = o.signatureUrl ?? o.signature_url;
  return {
    id: typeof o.id === "string" ? o.id : String(o.id ?? ""),
    email,
    // The Super Admin email is ALWAYS super_admin, whatever the stored
    // role says — the system creator can never fall back to Sub-Engineer.
    role: isSuperAdminEmail(email) ? "super_admin" : normalizeSupabaseRole(o.role),
    fullName,
    designation: typeof rawDesignation === "string" ? rawDesignation : "",
    isActive: o.isActive === false || o.is_active === false ? false : true,
    signatureUrl:
      typeof rawSignature === "string" && rawSignature.trim() ? rawSignature.trim() : null,
  };
};

/* ------------------------------------------------------------------ */
/* Super Admin / Admin recognition                                     */
/*                                                                     */
/* isSuperAdmin = the creator email (sudiphayu@gmail.com) OR the       */
/* stored role is 'super_admin'. isAdmin = Super Admin OR              */
/* 'engineer_admin'. Only the Super Admin may assign/revoke the        */
/* 'engineer_admin' role (enforced in the Users panel + DB guard).     */
/* ------------------------------------------------------------------ */

/** True when the profile is the Super Admin (creator email or role). */
export const isSuperAdminProfile = (
  p: Pick<UserProfile, "email" | "role"> | null | undefined,
): boolean => !!p && (isSuperAdminEmail(p.email) || p.role === "super_admin");

/** True when the profile has admin powers (Super Admin or Engineer Admin). */
export const isAdminProfile = (
  p: Pick<UserProfile, "email" | "role"> | null | undefined,
): boolean =>
  !!p && (isSuperAdminProfile(p) || p.role === "engineer_admin");

/**
 * Clean display label for any cloud role — 'super_admin' → 'Super Admin'
 * (never falls back to 'Sub-Engineer').
 */
export const formatRoleLabel = (role: SupabaseRole | string | null | undefined): string => {
  switch (role) {
    case "super_admin":
      return "Super Admin";
    case "engineer_admin":
      return "Engineer (Admin)";
    case "cao":
      return "CAO";
    case "sub_engineer":
      return "Sub-Engineer";
    default:
      return "Sub-Engineer";
  }
};

/** Nepali display labels for cloud roles (UI only — stored roles unchanged). */
export const formatRoleLabelNe = (role: SupabaseRole | string | null | undefined): string => {
  switch (role) {
    case "super_admin":
      return "सुपर प्रशासक";
    case "engineer_admin":
      return "इन्जिनियर (प्रशासक)";
    case "cao":
      return "प्र.प्र.अ. (CAO)";
    case "sub_engineer":
      return "सब-इन्जिनियर";
    default:
      return "सब-इन्जिनियर";
  }
};

/** Nepali badge for an app role (UI only — ROLE_META badges stay English). */
export const roleBadgeLabelNe = (role: RoleId | string | null | undefined): string => {
  switch (role) {
    case "engineer":
      return "इन्जिनियर (प्रशासक)";
    case "cao":
      return "प्र.प्र.अ. (CAO)";
    case "subeng":
      return "सब-इन्जिनियर";
    default:
      return "";
  }
};

/** Display label for a profile — the Super Admin email always wins. */
export const profileRoleLabel = (
  p: Pick<UserProfile, "email" | "role"> | null | undefined,
): string => (isSuperAdminProfile(p) ? "Super Admin" : formatRoleLabel(p?.role));
