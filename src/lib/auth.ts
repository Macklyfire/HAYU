/* ------------------------------------------------------------------ */
/* Multi-Role Authentication & Approval Workflow                       */
/*                                                                     */
/* Three login roles (Sub-Engineer -> Engineer -> CAO):                */
/*  - Sub-Engineer / Operator: prepares estimates, checks IPCs,        */
/*    submits to Engineer.                                             */
/*  - Engineer / System Admin: full Master Rates & Norms editing       */
/*    rights PLUS engineering check/review (Verify & Forward to CAO /  */
/*    Return to Sub-Engineer). The legacy single Admin login is        */
/*    merged into this role — no second login is needed.               */
/*  - CAO / Chief Administrative Officer: final approving authority    */
/*    only (Approve Estimate / Bill, unlock for revision). CAO cannot  */
/*    edit Master Rates & Norms.                                       */
/* Credentials come from Vercel Environment Variables with sensible    */
/* defaults; real names & designations live in an editable Staff       */
/* Directory (Settings) so they print automatically on every document. */
/* ------------------------------------------------------------------ */

export type RoleId = "subeng" | "engineer" | "cao";

export type StaffProfile = {
  name: string;
  designation: string;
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
  if (!workflow) return [];
  if (workflow.events && workflow.events.length) return workflow.events;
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
  /** Default login ID (overridable via Vercel env vars). */
  defaultId: string;
  /** Default password (overridable via Vercel env vars). */
  defaultPass: string;
  /** Default staff profile (editable in Settings → Staff Directory). */
  defaultProfile: StaffProfile;
};

export const ROLE_META: Record<RoleId, RoleMeta> = {
  subeng: {
    id: "subeng",
    badge: "Sub-Engineer",
    title: "Sub-Engineer / Operator",
    defaultId: "subeng",
    defaultPass: "subeng123",
    defaultProfile: { name: "Sub-Engineer", designation: "Sub-Engineer (5th Level)" },
  },
  engineer: {
    id: "engineer",
    badge: "Engineer (Admin)",
    title: "Engineer / System Admin",
    defaultId: "admin",
    defaultPass: "Golanjor@2083",
    defaultProfile: { name: "Engineer", designation: "Engineer (6th/7th Level)" },
  },
  cao: {
    id: "cao",
    badge: "CAO",
    title: "CAO / Chief Administrative Officer",
    defaultId: "cao",
    defaultPass: "cao123",
    defaultProfile: { name: "Chief Administrative Officer", designation: "Chief Administrative Officer (CAO)" },
  },
};

export const ROLE_ORDER: RoleId[] = ["subeng", "engineer", "cao"];

/** Numeric seniority — used for permission checks (cao > engineer > subeng). */
export const ROLE_LEVEL: Record<RoleId, number> = { subeng: 1, engineer: 2, cao: 3 };

/* ------------------------------------------------------------------ */
/* Credentials (Vercel env vars with sensible defaults)                */
/* ------------------------------------------------------------------ */

const env = (key: string): string | undefined => {
  try {
    const v = (import.meta as unknown as { env?: Record<string, string | undefined> }).env?.[key];
    return v && v.trim() ? v : undefined;
  } catch {
    return undefined;
  }
};

export type RoleCredentials = Record<RoleId, { id: string; pass: string }>;

export const getRoleCredentials = (): RoleCredentials => ({
  subeng: {
    id: env("VITE_SUBENG_ID") || ROLE_META.subeng.defaultId,
    pass: env("VITE_SUBENG_PASS") || ROLE_META.subeng.defaultPass,
  },
  engineer: {
    // Engineer is the System Admin: VITE_ADMIN_* takes precedence, with
    // VITE_ENG_* kept as a fallback for existing deployments.
    id: env("VITE_ADMIN_ID") || env("VITE_ENG_ID") || ROLE_META.engineer.defaultId,
    pass: env("VITE_ADMIN_PASSWORD") || env("VITE_ENG_PASS") || ROLE_META.engineer.defaultPass,
  },
  cao: {
    id: env("VITE_CAO_ID") || ROLE_META.cao.defaultId,
    pass: env("VITE_CAO_PASS") || ROLE_META.cao.defaultPass,
  },
});

/** Legacy single-admin credentials (kept so old VITE_ADMIN_* deployments still work). */
export const getLegacyAdminCredentials = (): { id: string; pass: string } => ({
  id: env("VITE_ADMIN_ID") || "admin",
  pass: env("VITE_ADMIN_PASSWORD") || "Golanjor@2083",
});

/**
 * Authenticate a login attempt. Returns the matched role, or null.
 * The legacy admin ID/password (VITE_ADMIN_ID / VITE_ADMIN_PASSWORD) is
 * accepted as the Engineer (System Admin) role — Admin is merged into
 * Engineer, so the old admin login now also unlocks engineering review.
 */
export const authenticate = (id: string, pass: string): RoleId | null => {
  const cleanId = id.trim();
  if (!cleanId || !pass) return null;
  const creds = getRoleCredentials();
  for (const role of ROLE_ORDER) {
    if (cleanId === creds[role].id && pass === creds[role].pass) return role;
  }
  const legacy = getLegacyAdminCredentials();
  // Also accept the old lowercase default password when no env password is set.
  if (cleanId === legacy.id && (pass === legacy.pass || (!env("VITE_ADMIN_PASSWORD") && pass === "golanjor@2083"))) return "engineer";
  return null;
};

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
/* Session (who is logged in right now)                                */
/* ------------------------------------------------------------------ */

export const SESSION_KEY = "golanjor-session-role";

export const readSessionRole = (): RoleId | null => {
  try {
    const v = sessionStorage.getItem(SESSION_KEY);
    if (v === "subeng" || v === "engineer" || v === "cao") return v;
    // Legacy single-admin session flag → Engineer (System Admin).
    if (sessionStorage.getItem("golanjor-admin") === "1") return "engineer";
  } catch {
    /* ignore */
  }
  return null;
};

export const writeSessionRole = (role: RoleId | null): void => {
  try {
    if (role) {
      sessionStorage.setItem(SESSION_KEY, role);
      if (role === "engineer") sessionStorage.setItem("golanjor-admin", "1");
      else sessionStorage.removeItem("golanjor-admin");
    } else {
      sessionStorage.removeItem(SESSION_KEY);
      sessionStorage.removeItem("golanjor-admin");
    }
  } catch {
    /* ignore */
  }
};

/* ------------------------------------------------------------------ */
/* Permissions                                                         */
/* ------------------------------------------------------------------ */

/** Tooltip shown on locked Master Rate & Norms controls. */
export const MASTER_LOCK_TOOLTIP = "दररेट र नर्म्स सच्याउन Engineer (Admin) लगइन आवश्यक छ";

/**
 * Engineer (System Admin) unlocks Master Rates & Norms editing.
 * Sub-Engineer, CAO and logged-out users are strictly Read-Only here;
 * CAO is the final approving authority only.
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
  name: directory[role]?.name || ROLE_META[role].defaultProfile.name,
  designation: directory[role]?.designation || ROLE_META[role].defaultProfile.designation,
  date: todayDateString(),
  remarks: remarks?.trim() ? remarks.trim() : undefined,
});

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
/*  - sub_engineer   → subeng    (create/edit, Submit to Engineer)     */
/*  - engineer_admin → engineer  (Master Rates & Norms + Verify)       */
/*  - cao            → cao       (final Approve Estimate / Bill)       */
/* ------------------------------------------------------------------ */

export type SupabaseRole = "sub_engineer" | "engineer_admin" | "cao";

export const SUPABASE_ROLE_TO_APP: Record<SupabaseRole, RoleId> = {
  sub_engineer: "subeng",
  engineer_admin: "engineer",
  cao: "cao",
};

export const APP_ROLE_TO_SUPABASE: Record<RoleId, SupabaseRole> = {
  subeng: "sub_engineer",
  engineer: "engineer_admin",
  cao: "cao",
};

/** Normalize any persisted Supabase role value into a safe SupabaseRole. */
export const normalizeSupabaseRole = (v: unknown): SupabaseRole => {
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
};

/** Build the StaffDirectory entries implied by a cloud profile. */
export const staffProfileFromUserProfile = (p: UserProfile): StaffProfile => ({
  name: p.fullName || ROLE_META[SUPABASE_ROLE_TO_APP[p.role]].defaultProfile.name,
  designation: p.designation || ROLE_META[SUPABASE_ROLE_TO_APP[p.role]].defaultProfile.designation,
});
