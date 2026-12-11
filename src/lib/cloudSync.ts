/* ------------------------------------------------------------------ */
/* Cloud sync layer (Supabase)                                         */
/*                                                                     */
/* - `master_settings` (single row id='global_config'): shared rates / */
/*   vat_overrides. The Engineer (Admin) writes; everyone receives     */
/*   updates instantly via Realtime.                                   */
/* - `projects`: one row per project; `workspace_state` + `signatures` */
/*   JSONB hold the full per-project workbook.                         */
/* - `user_profiles`: staff role + name/designation per auth user.     */
/*                                                                     */
/* Everything is a no-op when Supabase is not configured; login is     */
/* Supabase-only, so without the keys the app runs read-only locally.  */
/* ------------------------------------------------------------------ */

import type { SupabaseClient } from "@supabase/supabase-js";
import { supabase, isSupabaseConfigured } from "@/lib/supabase";
import {
  normalizeUserProfile,
  type SupabaseRole,
  type UserProfile,
} from "@/lib/auth";
import type { GlobalData, ProjectRecord, WorkspaceState } from "@/lib/projects";
import {
  buildDistrictRatesPayload,
  deriveStatus,
  districtRatesFromRates,
  dorEquipmentInputsFromRates,
  flattenDistrictRates,
  normalizeGlobalData,
  normalizeProjectRecord,
  normalizeTotalWards,
  normalizeWorkspaceState,
  workflowStatusOf,
  type DistrictRatesPayload,
} from "@/lib/projects";
import { safeNumber } from "@/lib/format";
import { normalizeLetterhead, type LetterheadSettings } from "@/lib/letterhead";
import {
  normalizeDistrictEquipmentInputs,
  type DistrictEquipmentInputs,
} from "@/data/dorEquipment";
import { toNormsDatabase } from "@/lib/norms-types";

export { isSupabaseConfigured };

/* ------------------------------------------------------------------ */
/* Types                                                               */
/* ------------------------------------------------------------------ */

export type CloudProjectRow = {
  id: string;
  project_code: string;
  project_name: string;
  ward_location: string;
  fiscal_year: string;
  allocated_budget: number;
  execution_mode: string;
  workflow_status: string;
  workspace_state: WorkspaceState;
  signatures: unknown;
  created_by: string | null;
  updated_at: string;
  /** Last writer (from `updated_by` when present, else `created_by`). */
  updated_by?: string | null;
};

export type CloudMasterSettings = {
  rates: Record<string, number>;
  norms: unknown;
  vatOverrides: Record<string, boolean>;
  /** Total number of wards (कुल वडा संख्या) — Admin-configurable, 1–35. */
  totalWards: number;
  /** Official print letterhead (norms.letterhead) — null when never set. */
  letterhead: LetterheadSettings | null;
  /** DoR Plant & Machinery district input rates (rates.dor_equipment_inputs). */
  dorEquipmentInputs: DistrictEquipmentInputs;
  /** Grouped district master rates (rates.manpower/materials/equipment_rental/transportation) — null when the row is flat-only. */
  districtRates: DistrictRatesPayload | null;
  updatedAt: string | null;
  updatedBy: string | null;
};

export type CloudSyncStatus = "local" | "syncing" | "synced" | "error" | "offline";

/* ------------------------------------------------------------------ */
/* Password reset (Supabase Auth)                                      */
/* ------------------------------------------------------------------ */

/** Exact Nepali message shown when Supabase's free email rate limit (2/hour) is hit. */
export const PASSWORD_RESET_RATE_LIMIT_MESSAGE =
  "इमेल पठाउने सीमा (२ इमेल/घण्टा) पूरा भयो। कृपया १ घण्टा पर्खनुहोस् वा Engineer (Admin) मार्फत तुरुन्तै पासवर्ड रिसेट गराउनुहोस्।";

/**
 * Send a password-reset email. The link returns to the app with a
 * recovery session in the URL (detectSessionInUrl), after which the
 * user sets a new password via `updatePassword`.
 * A 429 / rate-limit error is mapped to the helpful Nepali message above.
 */
export const sendPasswordResetEmail = async (
  email: string,
): Promise<{ ok: boolean; error?: string; rateLimited?: boolean }> => {
  if (!supabase) return { ok: false, error: "Supabase not configured" };
  try {
    const { error } = await supabase.auth.resetPasswordForEmail(email, {
      redirectTo: window.location.origin,
    });
    if (!error) return { ok: true };
    const status = (error as { status?: number }).status;
    const msg = error.message || "";
    const rateLimited =
      status === 429 || /rate limit|too many|over_email_send_rate_limit/i.test(msg);
    return {
      ok: false,
      rateLimited,
      error: rateLimited ? PASSWORD_RESET_RATE_LIMIT_MESSAGE : msg,
    };
  } catch (e) {
    return { ok: false, error: e instanceof Error ? e.message : "Network error" };
  }
};

/** Set a new password for the currently signed-in (recovery) session. */
export const updatePassword = async (password: string): Promise<{ ok: boolean; error?: string }> => {
  if (!supabase) return { ok: false, error: "Supabase not configured" };
  try {
    const { error } = await supabase.auth.updateUser({ password });
    return error ? { ok: false, error: error.message } : { ok: true };
  } catch (e) {
    return { ok: false, error: e instanceof Error ? e.message : "Network error" };
  }
};

/**
 * Admin Instant Password Reset (no email, no rate limit): the Engineer
 * (Admin) sets any staff member's password directly via the
 * `admin_reset_user_password` RPC, which verifies the caller is an
 * active engineer_admin server-side before updating auth.users.
 */
export const adminResetUserPassword = async (
  targetUserId: string,
  newPassword: string,
): Promise<{ ok: boolean; error?: string }> => {
  if (!supabase) return { ok: false, error: "Supabase not configured" };
  try {
    const { error } = await supabase.rpc("admin_reset_user_password", {
      target_user_id: targetUserId,
      new_password: newPassword,
    });
    return error ? { ok: false, error: error.message } : { ok: true };
  } catch (e) {
    return { ok: false, error: e instanceof Error ? e.message : "Network error" };
  }
};

/* ------------------------------------------------------------------ */
/* user_profiles                                                       */
/* ------------------------------------------------------------------ */

const rowToProfile = (row: Record<string, unknown>): UserProfile => {
  // Defensive: fullName falls back to email || "User", designation to "",
  // role to "sub_engineer" — header badges/Admin panels never see nulls.
  const profile = normalizeUserProfile(row);
  return {
    ...profile,
    // Missing column (older DB) → treat as active so nobody is locked out.
    isActive: row.is_active === false ? false : true,
  };
};

/**
 * Result of a profile fetch. `error` distinguishes a transient failure
 * (network delay, timeout, RLS hiccup) from a confirmed missing row —
 * callers must NEVER sign the user out on `error`; only an explicit
 * `profile.isActive === false` (or a confirmed missing row at explicit
 * login) may end the session.
 */
export type FetchProfileResult =
  | { profile: UserProfile; error: null }
  | { profile: null; error: string };

/** Read the signed-in user's profile row (null when unavailable). */
export const fetchUserProfile = async (userId: string): Promise<UserProfile | null> => {
  const res = await fetchUserProfileDetailed(userId);
  return res.profile;
};

/** Detailed profile fetch — never throws; reports transient errors separately. */
export const fetchUserProfileDetailed = async (userId: string): Promise<FetchProfileResult> => {
  if (!supabase) return { profile: null, error: "Supabase is not configured" };
  try {
    const { data, error } = await supabase
      .from("user_profiles")
      .select("id, email, role, full_name, designation, is_active")
      .eq("id", userId)
      .maybeSingle();
    if (error) return { profile: null, error: error.message || "Profile fetch failed" };
    if (!data) return { profile: null, error: "Profile row not found" };
    return { profile: rowToProfile(data as Record<string, unknown>), error: null };
  } catch (e) {
    return { profile: null, error: e instanceof Error ? e.message : "Network error" };
  }
};

/**
 * Create (or update) a `user_profiles` row for a staff account, seeding
 * role / full_name / designation from the supplied values.
 *
 * NOTE: Login uses `fetchUserProfileDetailed` and only signs out when the
 * DB explicitly confirms `is_active === false`; transient failures fall
 * back to user_metadata and retry in the background. This helper is only
 * for the Engineer (Admin) staff-creation flow in Settings.
 */
export const ensureUserProfile = async (
  userId: string,
  email: string,
  role: SupabaseRole,
  fullName: string,
  designation: string,
): Promise<UserProfile | null> => {
  if (!supabase) return null;
  try {
    const { data, error } = await supabase
      .from("user_profiles")
      .upsert(
        {
          id: userId,
          email,
          role,
          full_name: fullName,
          designation,
          is_active: true,
        },
        { onConflict: "id" },
      )
      .select("id, email, role, full_name, designation, is_active")
      .maybeSingle();

    if (error || !data) return null;
    return rowToProfile(data as Record<string, unknown>);
  } catch {
    return null;
  }
};

/** All staff profiles (Engineer Admin can manage them; everyone can read). */
export const fetchAllUserProfiles = async (): Promise<UserProfile[]> => {
  if (!supabase) return [];
  try {
    const { data, error } = await supabase
      .from("user_profiles")
      .select("id, email, role, full_name, designation, is_active")
      .order("created_at", { ascending: true });
    if (error || !data) return [];
    return (data as Record<string, unknown>[]).map(rowToProfile);
  } catch {
    return [];
  }
};

/** Update a staff profile (Engineer Admin only, enforced by RLS). */
export const updateUserProfile = async (
  id: string,
  patch: Partial<Pick<UserProfile, "role" | "fullName" | "designation" | "isActive">>,
): Promise<boolean> => {
  if (!supabase) return false;
  const payload: Record<string, unknown> = {};
  if (patch.role !== undefined) payload.role = patch.role;
  if (patch.fullName !== undefined) payload.full_name = patch.fullName;
  if (patch.designation !== undefined) payload.designation = patch.designation;
  if (patch.isActive !== undefined) payload.is_active = patch.isActive;
  try {
    const { error } = await supabase.from("user_profiles").update(payload).eq("id", id);
    return !error;
  } catch {
    return false;
  }
};

/** Delete a staff profile row (Engineer Admin only, enforced by RLS). */
export const deleteUserProfile = async (id: string): Promise<boolean> => {
  if (!supabase) return false;
  try {
    const { error } = await supabase.from("user_profiles").delete().eq("id", id);
    return !error;
  } catch {
    return false;
  }
};

/* ------------------------------------------------------------------ */
/* master_settings (shared rates / norms / vat_overrides)              */
/* ------------------------------------------------------------------ */

/** Single shared row key (matches the live `master_settings.id` text PK). */
const MASTER_ID = "global_config";

/**
 * Normalize a raw master_settings row (REST fetch or Realtime payload) into
 * CloudMasterSettings. `norms` is sanitized through normalizeGlobalData so
 * missing/null JSONB sections (norms, custom, customRates, vat_overrides,
 * fees …) default to [] / {} instead of null.
 */
const rowToMasterSettings = (row: Record<string, unknown>): CloudMasterSettings => {
  const normsPayload =
    row.norms && typeof row.norms === "object" && !Array.isArray(row.norms)
      ? (row.norms as Record<string, unknown>)
      : {};
  const sanitized = normalizeGlobalData({
    rates: row.rates,
    /* Legacy `norms` array AND newer NormsDatabase `items`/`sections`
       (DWRI 2081 / DOR 2075 / DUDBC) — unioned inside normalizeGlobalData
       so neither copy is ever hidden. */
    norms: normsPayload.norms,
    items: normsPayload.items,
    sections: normsPayload.sections,
    custom: normsPayload.custom,
    customRates: normsPayload.customRates,
    removedRateKeys: normsPayload.removedRateKeys,
    vatOverrides: row.vat_overrides,
    vatMode: normsPayload.vatMode,
    fees: normsPayload.fees,
    precision: normsPayload.precision,
    totalWards: normsPayload.totalWards,
    letterhead: normsPayload.letterhead,
    /* Canonical home is master_settings.rates.dor_equipment_inputs;
       fall back to the legacy norms.dorEquipmentInputs payload. */
    dorEquipmentInputs: dorEquipmentInputsFromRates(row.rates, normsPayload.dorEquipmentInputs),
  });
  const cleanRates: Record<string, number> = { ...sanitized.rates };
  delete cleanRates.dor_equipment_inputs;
  return {
    rates: cleanRates,
    districtRates: sanitized.districtRates ?? districtRatesFromRates(row.rates),
    norms: {
      norms: sanitized.norms,
      custom: sanitized.custom,
      customRates: sanitized.customRates,
      removedRateKeys: sanitized.removedRateKeys,
      vatMode: sanitized.vatMode,
      fees: sanitized.fees,
      precision: sanitized.precision,
      totalWards: sanitized.totalWards,
      letterhead: sanitized.letterhead,
      dorEquipmentInputs: sanitized.dorEquipmentInputs,
    },
    vatOverrides: sanitized.vatOverrides,
    totalWards: sanitized.totalWards,
    letterhead: sanitized.letterhead,
    dorEquipmentInputs: sanitized.dorEquipmentInputs,
    updatedAt: typeof row.updated_at === "string" ? row.updated_at : null,
    updatedBy: typeof row.updated_by === "string" ? row.updated_by : null,
  };
};

/** Read the shared master settings row (null when not seeded yet). */
export const fetchMasterSettings = async (): Promise<CloudMasterSettings | null> => {
  if (!supabase) return null;
  try {
    const { data, error } = await supabase
      .from("master_settings")
      .select("rates, norms, vat_overrides, updated_at, updated_by")
      .eq("id", MASTER_ID)
      .maybeSingle();
    if (error || !data) return null;
    return rowToMasterSettings(data as Record<string, unknown>);
  } catch {
    return null;
  }
};

/**
 * Persist ONLY the DoR district equipment inputs into
 * `master_settings.rates.dor_equipment_inputs` (engineer_admin only,
 * enforced by RLS + the caller). Reads the current row first and merges
 * — existing master rates are never overwritten. Returns true on success.
 */
export const pushDorEquipmentInputs = async (
  inputs: DistrictEquipmentInputs,
  userId: string | null,
): Promise<boolean> => {
  if (!supabase) return false;
  try {
    const { data, error: readError } = await supabase
      .from("master_settings")
      .select("rates")
      .eq("id", MASTER_ID)
      .maybeSingle();
    if (readError) {
      console.warn("[cloudSync] pushDorEquipmentInputs read failed", readError.message);
      return false;
    }
    const currentRates =
      data?.rates && typeof data.rates === "object" && !Array.isArray(data.rates)
        ? (data.rates as Record<string, unknown>)
        : {};
    /* Non-destructive: keep every existing key (flat rates AND grouped
       district sections) — only dor_equipment_inputs is replaced. */
    const mergedRates: Record<string, unknown> = {
      ...currentRates,
      dor_equipment_inputs: normalizeDistrictEquipmentInputs(inputs),
    };
    const { error } = await supabase.from("master_settings").upsert(
      { id: MASTER_ID, rates: mergedRates, updated_by: userId },
      { onConflict: "id" },
    );
    if (error) console.warn("[cloudSync] pushDorEquipmentInputs failed", error.message);
    return !error;
  } catch (e) {
    console.warn("[cloudSync] pushDorEquipmentInputs threw", e instanceof Error ? e.message : e);
    return false;
  }
};

/**
 * Persist the shared master data. Only the Engineer (Admin) can write
 * (RLS); other roles silently skip. `norms` carries the full global
 * library payload (norms + custom norms + custom rates + removed keys
 * + fees + precision) so every client rebuilds identical globals.
 */
export const pushMasterSettings = async (
  globalData: GlobalData,
  userId: string | null,
): Promise<boolean> => {
  if (!supabase) return false;
  try {
    /* Read-merge-write: never drop keys written by other flows
       (dor_equipment_inputs, grouped district sections, meta keys).
       The grouped payload is rebuilt from the live flat rates + registry
       so both shapes stay consistent; flat keys win over grouped values. */
    const { data: current } = await supabase
      .from("master_settings")
      .select("rates")
      .eq("id", MASTER_ID)
      .maybeSingle();
    const currentRates =
      current?.rates && typeof current.rates === "object" && !Array.isArray(current.rates)
        ? (current.rates as Record<string, unknown>)
        : {};
    const existingGrouped = districtRatesFromRates(currentRates) ?? globalData.districtRates ?? null;
    const registry = [
      ...globalData.customRates,
      ...flattenDistrictRates(existingGrouped, {}, {}).items,
    ];
    const grouped = buildDistrictRatesPayload(existingGrouped, globalData.rates, registry, globalData.vatOverrides);
    const mergedRates: Record<string, unknown> = {
      ...currentRates,
      ...(globalData.rates as Record<string, unknown>),
      manpower: grouped.manpower,
      materials: grouped.materials,
      equipment_rental: grouped.equipment_rental,
      transportation: grouped.transportation,
      dor_equipment_inputs: normalizeDistrictEquipmentInputs(globalData.dorEquipmentInputs),
    };
    if (grouped.fiscal_year) mergedRates.fiscal_year = grouped.fiscal_year;
    if (grouped.municipality) mergedRates.municipality = grouped.municipality;
    const { error } = await supabase.from("master_settings").upsert(
      {
        id: MASTER_ID,
        rates: mergedRates,
        norms: {
          norms: globalData.norms,
          /* NormsDatabase mirror (DWRI 2081 / DOR 2075 / DUDBC items +
             sections) — written alongside the legacy array so both
             shapes stay in sync and neither hides the other. */
          items: globalData.norms,
          sections: toNormsDatabase(globalData.norms).sections,
          custom: globalData.custom,
          customRates: globalData.customRates,
          removedRateKeys: globalData.removedRateKeys,
          vatMode: globalData.vatMode,
          fees: globalData.fees,
          precision: globalData.precision,
          totalWards: normalizeTotalWards(globalData.totalWards),
          letterhead: normalizeLetterhead(globalData.letterhead),
          dorEquipmentInputs: normalizeDistrictEquipmentInputs(globalData.dorEquipmentInputs),
        },
        vat_overrides: globalData.vatOverrides,
        updated_by: userId,
      },
      { onConflict: "id" },
    );
    if (error) console.warn("[cloudSync] pushMasterSettings failed", error.message);
    return !error;
  } catch (e) {
    console.warn("[cloudSync] pushMasterSettings threw", e instanceof Error ? e.message : e);
    return false;
  }
};

/* ------------------------------------------------------------------ */
/* projects                                                            */
/* ------------------------------------------------------------------ */

const rowToProjectRecord = (row: CloudProjectRow): ProjectRecord => {
  // Defensive normalization: null/missing workspace_state JSONB becomes a
  // complete empty workspace; signatures (separate column) are merged in
  // when the workspace copy is empty; every numeric field is coerced.
  const rawWorkspace = (row.workspace_state ?? {}) as unknown;
  const workspace = normalizeWorkspaceState(rawWorkspace);
  const sigRaw = row.signatures as unknown;
  const hasSig =
    sigRaw &&
    typeof sigRaw === "object" &&
    !Array.isArray(sigRaw) &&
    Object.keys(sigRaw as Record<string, unknown>).length > 0;
  const sigEmpty =
    !workspace.signatures.prepared.name &&
    !workspace.signatures.checked.name &&
    !workspace.signatures.approved.name;
  if (hasSig && sigEmpty) {
    workspace.signatures = normalizeWorkspaceState({ signatures: sigRaw }).signatures;
  }
  const record = normalizeProjectRecord({
    id: row.id,
    projectCode: row.project_code ?? "",
    projectName: row.project_name ?? "",
    wardLocation: row.ward_location ?? "",
    fiscalYear: row.fiscal_year ?? "",
    allocatedBudget: safeNumber(row.allocated_budget),
    workspaceState: workspace,
  });
  return {
    ...record,
    status: deriveStatus(workspace),
    workflowStatus: workflowStatusOf(workspace),
  };
};

/** Load every project row from the cloud portfolio. */
export const fetchCloudProjects = async (): Promise<ProjectRecord[]> => {
  if (!supabase) return [];
  try {
    const { data, error } = await supabase
      .from("projects")
      .select(
        "id, project_code, project_name, ward_location, fiscal_year, allocated_budget, execution_mode, workflow_status, workspace_state, signatures, created_by, updated_at",
      )
      .order("updated_at", { ascending: false });
    if (error || !data) return [];
    return (data as unknown as CloudProjectRow[]).map(rowToProjectRecord);
  } catch {
    return [];
  }
};

/** Upsert a single project row (create or update). */
export const pushCloudProject = async (
  record: ProjectRecord,
  userId: string | null,
): Promise<boolean> => {
  if (!supabase) return false;
  const ws = normalizeWorkspaceState(record.workspaceState);
  const payload: Record<string, unknown> = {
    id: record.id,
    project_code: record.projectCode,
    project_name: record.projectName,
    ward_location: record.wardLocation,
    fiscal_year: record.fiscalYear,
    allocated_budget: safeNumber(record.allocatedBudget),
    execution_mode: ws.executionMode,
    workflow_status: workflowStatusOf(ws),
    workspace_state: ws,
    signatures: ws.signatures,
    created_by: userId,
  };
  // `updated_by` lets other clients ignore their own Realtime echo.
  // (Column added by the live schema; harmless if an older DB lacks it —
  //  the upsert is retried without it below.)
  if (userId) payload.updated_by = userId;
  try {
    let { error } = await supabase.from("projects").upsert(payload, { onConflict: "id" });
    if (error && "updated_by" in payload) {
      delete payload.updated_by;
      ({ error } = await supabase.from("projects").upsert(payload, { onConflict: "id" }));
    }
    if (error) console.warn("[cloudSync] pushCloudProject failed", error.message);
    return !error;
  } catch (e) {
    console.warn("[cloudSync] pushCloudProject threw", e instanceof Error ? e.message : e);
    return false;
  }
};

/** Delete a project row (Engineer Admin only, enforced by RLS). */
export const deleteCloudProject = async (id: string): Promise<boolean> => {
  if (!supabase) return false;
  try {
    const { error } = await supabase.from("projects").delete().eq("id", id);
    return !error;
  } catch {
    return false;
  }
};

/* ------------------------------------------------------------------ */
/* Realtime subscriptions                                              */
/* ------------------------------------------------------------------ */

export type CloudRealtimeHandlers = {
  onProjectChange: (record: ProjectRecord | null, deletedId: string | null, updatedBy: string | null) => void;
  onMasterChange: (settings: CloudMasterSettings) => void;
  onProfileChange: () => void;
};

/**
 * Subscribe to Realtime changes on projects / master_settings /
 * user_profiles. Returns an unsubscribe function.
 */
export const subscribeToCloud = (
  client: SupabaseClient,
  handlers: CloudRealtimeHandlers,
): (() => void) => {
  const channel = client
    .channel("golanjor-cloud-sync")
    .on(
      "postgres_changes",
      { event: "*", schema: "public", table: "projects" },
      (payload) => {
        if (payload.eventType === "DELETE") {
          const oldRow = payload.old as { id?: string };
          handlers.onProjectChange(null, oldRow?.id ?? null, null);
          return;
        }
        const row = payload.new as CloudProjectRow;
        if (row && row.id) {
          handlers.onProjectChange(rowToProjectRecord(row), null, row.updated_by ?? row.created_by ?? null);
        }
      },
    )
    .on(
      "postgres_changes",
      { event: "*", schema: "public", table: "master_settings" },
      (payload) => {
        const row = payload.new as Record<string, unknown>;
        if (!row) return;
        handlers.onMasterChange(rowToMasterSettings(row));
      },
    )
    .on(
      "postgres_changes",
      { event: "*", schema: "public", table: "user_profiles" },
      () => handlers.onProfileChange(),
    )
    .subscribe();

  return () => {
    void client.removeChannel(channel);
  };
};
