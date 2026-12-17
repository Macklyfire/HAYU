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
  DISTRICT_NON_RATE_KEYS,
  DISTRICT_RATE_GROUPS,
  districtRatesFromRates,
  dorEquipmentInputsFromRates,
  flattenDistrictRates,
  formatDisplayProjectCode,
  normalizeGlobalData,
  normalizeProjectRecord,
  normalizeTotalWards,
  normalizeWorkspaceState,
  sanitizeRatesForWrite,
  workflowStatusOf,
  type DistrictRatesPayload,
} from "@/lib/projects";
import { safeNumber } from "@/lib/format";
import { normalizeLetterhead, type LetterheadSettings } from "@/lib/letterhead";
import { normalizeMunicipality, type MunicipalityProfile } from "@/lib/municipality";
import {
  normalizeDistrictEquipmentInputs,
  type DistrictEquipmentInputs,
} from "@/lib/data/dorEquipment";
import {
  normalizePendingNorms,
  pendingNormToNormItem,
  toNormsDatabase,
  type NormItem,
  type PendingNorm,
} from "@/lib/norms-types";
import {
  normalizeMasterSpecifications,
  type MasterSpecification,
} from "@/types/masterSpecification";
import {
  convertLegacyBase64Signature,
  isLegacyBase64Signature,
} from "@/lib/signature";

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
  /** Palika profile (norms.municipality) — null when the block was never saved. */
  municipality: MunicipalityProfile | null;
  /** DoR Plant & Machinery district input rates (rates.dor_equipment_inputs). */
  dorEquipmentInputs: DistrictEquipmentInputs;
  /** Grouped district master rates (rates.manpower/materials/equipment_rental/transportation) — null when the row is flat-only. */
  districtRates: DistrictRatesPayload | null;
  /** Proposed norms awaiting verification (norms.pending_norms) — separate
      from the live library until an engineer_admin approves one. */
  pendingNorms: PendingNorm[];
  /** Master Specifications library (master_settings.specifications). */
  specifications: MasterSpecification[];
  updatedAt: string | null;
  updatedBy: string | null;
};

export type CloudSyncStatus = "local" | "syncing" | "synced" | "error" | "offline";

/* ------------------------------------------------------------------ */
/* Password reset (Supabase Auth)                                      */
/* ------------------------------------------------------------------ */

/** Exact Nepali message shown when Supabase's free email rate limit (2/hour) is hit. */
export const PASSWORD_RESET_RATE_LIMIT_MESSAGE =
  "इमेल पठाउने सीमा (२ इमेल/घण्टा) पूरा भयो। कृपया १ घण्टा पर्खनुहोस् वा इन्जिनियर (प्रशासक) मार्फत तुरुन्तै पासवर्ड रिसेट गराउनुहोस्।";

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
      /* Recovery links must land in the PMS portal (/pms), not the
         personal portfolio at the site root. */
      redirectTo: new URL("/pms", window.location.origin).href,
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
      .select("id, email, role, full_name, designation, is_active, signature_url")
      .eq("id", userId)
      .maybeSingle();
    if (error) return { profile: null, error: error.message || "Profile fetch failed" };
    if (!data) return { profile: null, error: "Profile row not found" };
    const profile = rowToProfile(data as Record<string, unknown>);
    // Background conversion for legacy Base64 signatures
    if (isLegacyBase64Signature(profile.signatureUrl)) {
      void convertAndUpdateSignature(userId, profile.signatureUrl!);
    }
    return { profile, error: null };
  } catch (e) {
    return { profile: null, error: e instanceof Error ? e.message : "Network error" };
  }
};

/**
 * Background conversion of a legacy Base64 signature to Supabase Storage.
 * Runs fire-and-forget; updates the DB on success.
 */
async function convertAndUpdateSignature(userId: string, base64Url: string): Promise<void> {
  if (!supabase || !isSupabaseConfigured) return;
  try {
    const storageUrl = await convertLegacyBase64Signature(userId, base64Url);
    if (storageUrl) {
      await supabase.from("user_profiles").update({ signature_url: storageUrl }).eq("id", userId);
    }
  } catch {
    // Silent failure — the legacy signature remains usable
  }
}

/**
 * Create (or update) a `user_profiles` row for a staff account, seeding
 * role / full_name / designation from the supplied values.
 *
 * NOTE: Login uses `fetchUserProfileDetailed` and only signs out when the
 * DB explicitly confirms `is_active === false`; transient failures fall
 * back to user_metadata and retry in the background. This helper is only
 * for the Engineer (Admin) staff-creation flow in Settings.
 *
 * NEW: All newly created accounts start with `is_active: false` (pending
 * Super Admin approval). Only the Super Admin can activate them via the
 * Users Management page. The Super Admin's own account (sudiphayu@gmail.com)
 * is always created as active.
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
    const isSuperAdminEmail = email.toLowerCase() === "sudiphayu@gmail.com";
    const { data, error } = await supabase
      .from("user_profiles")
      .upsert(
        {
          id: userId,
          email,
          role,
          full_name: fullName,
          designation,
          // Super Admin account is always active; all others start pending approval
          is_active: isSuperAdminEmail,
        },
        { onConflict: "id" },
      )
      .select("id, email, role, full_name, designation, is_active, signature_url")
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
      .select("id, email, role, full_name, designation, is_active, signature_url")
      .order("created_at", { ascending: true });
    if (error || !data) return [];
    const profiles = (data as Record<string, unknown>[]).map(rowToProfile);
    // Background conversion for legacy Base64 signatures
    for (const profile of profiles) {
      if (isLegacyBase64Signature(profile.signatureUrl)) {
        void convertAndUpdateSignature(profile.id, profile.signatureUrl!);
      }
    }
    return profiles;
  } catch {
    return [];
  }
};

/** Update a staff profile (Engineer Admin only, enforced by RLS). */
export const updateUserProfile = async (
  id: string,
  patch: Partial<Pick<UserProfile, "role" | "fullName" | "designation" | "isActive" | "signatureUrl">>,
): Promise<boolean> => {
  if (!supabase) return false;
  const payload: Record<string, unknown> = {};
  if (patch.role !== undefined) payload.role = patch.role;
  if (patch.fullName !== undefined) payload.full_name = patch.fullName;
  if (patch.designation !== undefined) payload.designation = patch.designation;
  if (patch.isActive !== undefined) payload.is_active = patch.isActive;
  if (patch.signatureUrl !== undefined) payload.signature_url = patch.signatureUrl;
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
    municipality: normsPayload.municipality,
    pendingNorms: normsPayload.pending_norms ?? normsPayload.pendingNorms,
    specifications: row.specifications,
    /* Canonical home is master_settings.rates.dor_equipment_inputs;
       fall back to the legacy norms.dorEquipmentInputs payload. */
    dorEquipmentInputs: dorEquipmentInputsFromRates(row.rates, normsPayload.dorEquipmentInputs),
  });
  const cleanRates: Record<string, number> = { ...sanitized.rates };
  delete cleanRates.dor_equipment_inputs;
  /* Grouped district sections must never leak into the flat map as
     numbers (`manpower: 0` from a corrupted row) — drop them defensively
     even though normalizeRatesMap already excludes them. */
  DISTRICT_RATE_GROUPS.forEach((group) => {
    delete cleanRates[group];
  });
  DISTRICT_NON_RATE_KEYS.forEach((key) => {
    if (typeof cleanRates[key] !== "number") delete cleanRates[key];
  });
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
      municipality: sanitized.municipality,
      dorEquipmentInputs: sanitized.dorEquipmentInputs,
      pending_norms: sanitized.pendingNorms ?? [],
    },
    vatOverrides: sanitized.vatOverrides,
    totalWards: sanitized.totalWards,
    letterhead: sanitized.letterhead,
    municipality:
      normsPayload.municipality && typeof normsPayload.municipality === "object"
        ? sanitized.municipality
        : null,
    dorEquipmentInputs: sanitized.dorEquipmentInputs,
    pendingNorms: sanitized.pendingNorms ?? [],
    specifications: normalizeMasterSpecifications(row.specifications),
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
      .select("rates, norms, vat_overrides, specifications, updated_at, updated_by")
      .eq("id", MASTER_ID)
      .maybeSingle();
    if (error || !data) return null;
    return rowToMasterSettings(data as Record<string, unknown>);
  } catch {
    return null;
  }
};

/** Plain-object guard for raw JSONB payloads. */
const isPlainRecord = (v: unknown): v is Record<string, unknown> =>
  typeof v === "object" && v !== null && !Array.isArray(v);

/**
 * Read the current `master_settings` row (rates + norms + vat_overrides).
 * Every master write starts here: saves merge into the live DB row instead
 * of overwriting it with local/default state.
 */
const fetchMasterRowRaw = async (): Promise<{
  rates: Record<string, unknown>;
  norms: Record<string, unknown>;
  vatOverrides: Record<string, unknown>;
} | null> => {
  if (!supabase) return null;
  try {
    const { data, error } = await supabase
      .from("master_settings")
      .select("rates, norms, vat_overrides")
      .eq("id", MASTER_ID)
      .maybeSingle();
    if (error || !data) return null;
    const row = data as Record<string, unknown>;
    return {
      rates: isPlainRecord(row.rates) ? row.rates : {},
      norms: isPlainRecord(row.norms) ? row.norms : {},
      vatOverrides: isPlainRecord(row.vat_overrides) ? row.vat_overrides : {},
    };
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
    const current = await fetchMasterRowRaw();
    if (!current) {
      console.warn("[cloudSync] pushDorEquipmentInputs read failed");
      return false;
    }
    /* Non-destructive: keep every existing key (flat rates AND grouped
       district sections) — only dor_equipment_inputs is replaced. The
       grouped sections are sanitized so a previously corrupted numeric
       group (`manpower: 0`) can never be re-written as a number. */
    const mergedRates: Record<string, unknown> = {
      ...sanitizeRatesForWrite(current.rates),
      dor_equipment_inputs: normalizeDistrictEquipmentInputs(inputs),
    };
    /* RPC-only write (engineer_admin verified server-side). The merged
       object is sent whole so the RPC's shallow `||` merge is a no-op
       replace of the already-merged payload. */
    const { error } = await supabase.rpc("merge_master_settings", {
      p_key: "rates",
      p_value: mergedRates,
    });
    if (error) console.warn("[cloudSync] pushDorEquipmentInputs failed", error.message);
    return !error;
  } catch (e) {
    console.warn("[cloudSync] pushDorEquipmentInputs threw", e instanceof Error ? e.message : e);
    return false;
  }
};

/**
 * Per-section master-settings patch. Each section is written independently:
 * saving rates never touches norms/vat_overrides, saving norms never
 * touches rates, etc. Every write reads the current row first and merges
 * only the edited keys, so one section's save can never clobber another
 * section with stale local/default state.
 */
export type MasterSettingsPatch = {
  /** Flat + grouped district rates (written to `rates` only). */
  rates?: GlobalData;
  /** Norms library (written to `norms` only; `items`/`sections` mirrors kept in sync). */
  norms?: GlobalData;
  /** VAT overrides (written to `vat_overrides` only). */
  vatOverrides?: GlobalData;
  /** Letterhead (written to `norms.letterhead` only). */
  letterhead?: GlobalData;
  /** Total wards (written to `norms.totalWards` only). */
  totalWards?: GlobalData;
  /** Palika profile (written to `norms.municipality` only; also syncs
      `norms.totalWards` from `municipality.totalWards`). */
  municipality?: GlobalData;
};

/**
 * Build the `norms` JSONB payload for a norms-section write.
 *
 * NON-DESTRUCTIVE: `pending_norms` is carried through verbatim from the
 * caller's GlobalData (normalized) so an engineer norms save can never
 * drop proposals a sub_engineer submitted via RPC. Callers that load
 * cloud state always populate `pendingNorms` from the DB row first.
 */
const buildNormsPayload = (globalData: GlobalData): Record<string, unknown> => ({
  norms: globalData.norms,
  /* NormsDatabase mirror (DWRI 2081 / DOR 2075 / DUDBC items + sections)
     — written alongside the legacy array so both shapes stay in sync and
     neither hides the other. `items` must never be dropped. */
  items: globalData.norms,
  sections: toNormsDatabase(globalData.norms as unknown as NormItem[]).sections,
  custom: globalData.custom,
  customRates: globalData.customRates,
  removedRateKeys: globalData.removedRateKeys,
  vatMode: globalData.vatMode,
  fees: globalData.fees,
  precision: globalData.precision,
  totalWards: normalizeTotalWards(globalData.totalWards),
  letterhead: normalizeLetterhead(globalData.letterhead),
  municipality: normalizeMunicipality({
    ...(globalData.municipality && typeof globalData.municipality === "object"
      ? (globalData.municipality as unknown as Record<string, unknown>)
      : {}),
    totalWards: normalizeTotalWards(globalData.totalWards),
  }),
  dorEquipmentInputs: normalizeDistrictEquipmentInputs(globalData.dorEquipmentInputs),
  /* Proposed norms ride along ONLY when the caller explicitly includes them
     (buildNormsPayload is used by the norms-section save, which must never
     drop pending proposals written by sub_engineers via RPC). */
  pending_norms: normalizePendingNorms(globalData.pendingNorms),
});

/* ------------------------------------------------------------------ */
/* Custom Norm Proposal & Admin Verification (pending_norms)           */
/*                                                                     */
/* All writes go through SECURITY DEFINER RPCs that merge with the     */
/* live DB row using JSONB `||` / `jsonb_set` — existing `norms`,      */
/* `rates`, `vat_overrides`, `letterhead`, `totalWards` and            */
/* `municipality` are NEVER overwritten by a proposal/approval.        */
/* ------------------------------------------------------------------ */

/** Result of a pending-norm RPC call. */
export type PendingNormResult = { ok: boolean; error?: string };

const pendingNormRpc = async (
  fn: string,
  args: Record<string, unknown>,
): Promise<PendingNormResult> => {
  if (!supabase) return { ok: false, error: "Supabase not configured" };
  try {
    const { error } = await supabase.rpc(fn, args);
    if (error) {
      console.warn(`[cloudSync] ${fn} failed`, error.message);
      return { ok: false, error: error.message };
    }
    return { ok: true };
  } catch (e) {
    const message = e instanceof Error ? e.message : "Network error";
    console.warn(`[cloudSync] ${fn} threw`, message);
    return { ok: false, error: message };
  }
};

/**
 * Submit a proposed norm for admin verification (sub_engineer only,
 * enforced server-side). Appends to `norms.pending_norms` with
 * `status: 'pending'` via JSONB merge — live norms/rates untouched.
 */
export const proposePendingNorm = async (
  norm: PendingNorm,
): Promise<PendingNormResult> =>
  pendingNormRpc("propose_pending_norm", { p_norm: norm });

/**
 * Approve a pending norm (engineer_admin only): merges it into the live
 * `norms` library (immediately searchable for all users) and removes it
 * from `pending_norms`. `p_norm` carries any admin edits to coefficients.
 */
export const approvePendingNorm = async (
  norm: PendingNorm,
): Promise<PendingNormResult> =>
  pendingNormRpc("approve_pending_norm", { p_norm: norm });

/**
 * Reject a pending norm (engineer_admin only): marks it `rejected` with
 * an optional remark the proposer can see in "My Proposed Norms".
 */
export const rejectPendingNorm = async (
  normId: string,
  remark?: string,
): Promise<PendingNormResult> =>
  pendingNormRpc("reject_pending_norm", {
    p_norm_id: normId,
    p_remark: remark?.trim() ? remark.trim() : null,
  });

/** Convert a pending norm to its live NormItem shape (local use / preview). */
export const pendingNormAsLiveItem = (norm: PendingNorm): NormItem =>
  pendingNormToNormItem(norm);

/**
 * Preserve a Master Specification link on a freshly proposed norm.
 *
 * The `propose_pending_norm` RPC rebuilds the stored pending norm from an
 * explicit field list and does not carry `linked_spec_id`, so after a
 * successful proposal this helper patches ONLY that field onto the stored
 * pending entry (inside `norms.pending_norms`) and writes the norms object
 * back through the `merge_master_settings` RPC. Every other key of the
 * live row is sent back verbatim from the just-read DB row.
 * Returns true only when the database confirmed the write.
 */
export const patchPendingNormSpecLink = async (
  normId: string,
  linkedSpecId: string,
): Promise<boolean> => {
  if (!supabase) return false;
  const specId = String(linkedSpecId || "").trim();
  if (!normId || !specId) return false;
  try {
    const current = await fetchMasterRowRaw();
    if (!current) {
      console.warn("[cloudSync] patchPendingNormSpecLink read failed");
      return false;
    }
    const pending = current.norms.pending_norms;
    if (!Array.isArray(pending)) return false;
    const nextPending = pending.map((item) => {
      if (!isPlainRecord(item) || item.id !== normId) return item;
      return { ...item, linked_spec_id: specId };
    });
    const nextNorms: Record<string, unknown> = {
      ...current.norms,
      pending_norms: nextPending,
    };
    const { error } = await supabase.rpc("merge_master_settings", {
      p_key: "norms",
      p_value: nextNorms,
    });
    if (error) {
      console.warn("[cloudSync] patchPendingNormSpecLink failed", error.message);
      return false;
    }
    return true;
  } catch (e) {
    const message = e instanceof Error ? e.message : "Network error";
    console.warn("[cloudSync] patchPendingNormSpecLink threw", message);
    return false;
  }
};

/**
 * Preserve a Master Specification link on a freshly approved norm.
 *
 * The `approve_pending_norm` RPC builds the live norm from an explicit
 * field list and does not carry `linked_spec_id`, so after a successful
 * approval this helper patches ONLY that field onto the approved norm
 * (in both the `norms` and `items` mirrors) and writes the norms object
 * back through the `merge_master_settings` RPC (engineer_admin only,
 * server-verified). Every other key of the live row is sent back
 * verbatim from the just-read DB row — nothing else changes.
 * Returns true only when the database confirmed the write.
 */
export const patchApprovedNormSpecLink = async (
  normId: string,
  linkedSpecId: string,
): Promise<boolean> => {
  if (!supabase) return false;
  const specId = String(linkedSpecId || "").trim();
  if (!normId || !specId) return false;
  try {
    const current = await fetchMasterRowRaw();
    if (!current) {
      console.warn("[cloudSync] patchApprovedNormSpecLink read failed");
      return false;
    }
    const patchArray = (value: unknown): unknown => {
      if (!Array.isArray(value)) return value;
      return value.map((item) => {
        if (!isPlainRecord(item) || item.id !== normId) return item;
        return { ...item, linked_spec_id: specId };
      });
    };
    const nextNorms: Record<string, unknown> = {
      ...current.norms,
      norms: patchArray(current.norms.norms),
      items: patchArray(current.norms.items),
    };
    const { error } = await supabase.rpc("merge_master_settings", {
      p_key: "norms",
      p_value: nextNorms,
    });
    if (error) {
      console.warn("[cloudSync] patchApprovedNormSpecLink failed", error.message);
      return false;
    }
    return true;
  } catch (e) {
    const message = e instanceof Error ? e.message : "Network error";
    console.warn("[cloudSync] patchApprovedNormSpecLink threw", message);
    return false;
  }
};

/* ------------------------------------------------------------------ */
/* Master Specifications library (master_settings.specifications)      */
/*                                                                     */
/* RPC-only save: the `merge_master_settings` RPC (engineer_admin      */
/* only, server-verified) writing ONLY the `specifications` column.    */
/* No direct table writes — the RPC refuses to replace a non-empty     */
/* library with an empty array, so an emptied library is rejected      */
/* with an explicit error instead of silently erasing the library.     */
/* ------------------------------------------------------------------ */

export type SaveSpecificationsResult = { ok: boolean; error?: string };

const isPermissionError = (message: string): boolean =>
  /permission denied|unauthorized|42501|not authorized|only engineer|engineer_admin required/i.test(
    message,
  );

/**
 * Persist the Master Specifications library via the
 * `merge_master_settings` RPC only (engineer_admin verified
 * server-side). A permission failure is surfaced immediately. An
 * emptied library is rejected explicitly — the RPC refuses to erase a
 * non-empty library with an empty array, and no direct table write is
 * used as a fallback. Returns `{ ok: true }` only when the database
 * confirmed the write.
 */
export const saveMasterSpecifications = async (
  newSpecifications: MasterSpecification[],
): Promise<SaveSpecificationsResult> => {
  if (!supabase) return { ok: false, error: "Supabase not configured" };
  const specs = normalizeMasterSpecifications(newSpecifications);
  if (specs.length === 0) {
    return {
      ok: false,
      error:
        "Cannot save an empty Master Specifications library — delete individual specifications instead of clearing the whole library.",
    };
  }
  try {
    const { error } = await supabase.rpc("merge_master_settings", {
      p_key: "specifications",
      p_value: specs,
    });
    if (!error) return { ok: true };
    const message = error.message || "merge_master_settings failed";
    if (isPermissionError(message)) {
      return {
        ok: false,
        error: `Authorization failed — only an active Engineer (Admin) can save Master Specifications. (${message})`,
      };
    }
    return { ok: false, error: `Failed to save Master Specifications: ${message}` };
  } catch (e) {
    const message = e instanceof Error ? e.message : "Network error";
    return { ok: false, error: `Failed to save Master Specifications: ${message}` };
  }
};

/**
 * Persist ONLY the sections present in `patch` (rates / norms /
 * vat_overrides / letterhead / totalWards), each merged into the current
 * DB row independently. Sections absent from the patch are never written.
 * Only the Engineer (Admin) can write (RLS); other roles silently skip.
 */
export const pushMasterSettingsPatch = async (
  patch: MasterSettingsPatch,
  userId: string | null,
): Promise<boolean> => {
  if (!supabase) return false;
  const hasRates = patch.rates !== undefined;
  const hasNorms = patch.norms !== undefined;
  const hasVat = patch.vatOverrides !== undefined;
  const hasLetterhead = patch.letterhead !== undefined;
  const hasTotalWards = patch.totalWards !== undefined;
  const hasMunicipality = patch.municipality !== undefined;
  if (!hasRates && !hasNorms && !hasVat && !hasLetterhead && !hasTotalWards && !hasMunicipality) return true;
  try {
    /* Read-merge-write: start from the live DB row so keys written by
       other flows (dor_equipment_inputs, grouped district sections,
       letterhead, totalWards, …) are never dropped. */
    const current = await fetchMasterRowRaw();
    if (!current) {
      console.warn("[cloudSync] pushMasterSettingsPatch read failed");
      return false;
    }
    /* RPC-only writes: each section is sent through
       `merge_master_settings` (engineer_admin verified server-side).
       Object payloads are pre-merged against the live DB row above, so
       the RPC's shallow `||` merge never drops keys. */
    const payload: Record<string, unknown> = {};

    if (hasRates) {
      const globalData = patch.rates!;
      const currentRates = current.rates;
      const existingGrouped =
        districtRatesFromRates(currentRates) ?? globalData.districtRates ?? null;
      const registry = [
        ...globalData.customRates,
        ...flattenDistrictRates(existingGrouped, {}, {}).items,
      ];
      const grouped = buildDistrictRatesPayload(
        existingGrouped,
        globalData.rates,
        registry,
        globalData.vatOverrides,
      );
      /* Flat rates merge over the DB row (DB keys not present locally are
         kept); grouped sections are ALWAYS objects — a corrupted numeric
         group in either source falls back to the other, never to 0. */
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
      payload.rates = sanitizeRatesForWrite(mergedRates, currentRates);
    }

    if (hasNorms) {
      /* Norms save touches ONLY the norms payload — rates and
         vat_overrides columns are left exactly as they are in the DB. */
      payload.norms = buildNormsPayload(patch.norms!);
    }

    if (hasVat) {
      payload.vat_overrides = patch.vatOverrides!.vatOverrides;
    }

    /* Letterhead / totalWards live INSIDE the norms JSONB. When a norms
       payload is already being written in this same patch, merge into it
       (never replace it — replacing would silently drop the norms save);
       otherwise merge into the current DB norms object. */
    if (hasLetterhead) {
      const base = isPlainRecord(payload.norms)
        ? (payload.norms as Record<string, unknown>)
        : current.norms;
      payload.norms = {
        ...base,
        letterhead: normalizeLetterhead(patch.letterhead!.letterhead),
      };
    }

    if (hasTotalWards) {
      const base = isPlainRecord(payload.norms)
        ? (payload.norms as Record<string, unknown>)
        : current.norms;
      payload.norms = {
        ...base,
        totalWards: normalizeTotalWards(patch.totalWards!.totalWards),
      };
    }

    /* Palika profile lives INSIDE the norms JSONB as `municipality`.
       Merge-only: rates / norms / vat_overrides / letterhead are never
       touched by this section. `totalWards` is mirrored from
       `municipality.totalWards` (single source of truth) so older builds
       reading `norms.totalWards` stay in sync. */
    if (hasMunicipality) {
      const base = isPlainRecord(payload.norms)
        ? (payload.norms as Record<string, unknown>)
        : current.norms;
      const profile = normalizeMunicipality({
        ...(patch.municipality!.municipality && typeof patch.municipality!.municipality === "object"
          ? (patch.municipality!.municipality as unknown as Record<string, unknown>)
          : {}),
        totalWards: normalizeTotalWards(patch.municipality!.totalWards),
      });
      payload.norms = {
        ...base,
        municipality: profile,
        totalWards: profile.totalWards,
      };
    }

    /* Write each present section through the RPC. A permission failure
       is surfaced immediately (never silently treated as success). */
    const sections: Array<{ key: string; value: unknown }> = [];
    if (hasRates) sections.push({ key: "rates", value: payload.rates });
    if (payload.norms !== undefined) sections.push({ key: "norms", value: payload.norms });
    if (hasVat) sections.push({ key: "vat_overrides", value: payload.vat_overrides });
    for (const section of sections) {
      const { error } = await supabase.rpc("merge_master_settings", {
        p_key: section.key,
        p_value: section.value,
      });
      if (error) {
        console.warn(`[cloudSync] pushMasterSettingsPatch ${section.key} failed`, error.message);
        return false;
      }
    }
    return true;
  } catch (e) {
    console.warn("[cloudSync] pushMasterSettingsPatch threw", e instanceof Error ? e.message : e);
    return false;
  }
};

/**
 * Persist the shared master data. Only the Engineer (Admin) can write
 * (RLS); other roles silently skip.
 *
 * DEPRECATED full-row write — kept only for explicit full restores
 * (backup restore). Normal autosave must use `pushMasterSettingsPatch`
 * so each section (rates / norms / vat_overrides / letterhead /
 * totalWards) is merged independently and one section's save can never
 * overwrite another with stale local/default state. This wrapper still
 * read-merge-writes and sanitizes the grouped sections (never numbers),
 * and refuses to write an empty norms library over a populated DB row.
 */
export const pushMasterSettings = async (
  globalData: GlobalData,
  userId: string | null,
): Promise<boolean> => {
  if (!supabase) return false;
  try {
    const current = await fetchMasterRowRaw();
    if (!current) {
      console.warn("[cloudSync] pushMasterSettings read failed");
      return false;
    }
    /* Guard: never overwrite a populated DB norms library with an empty
       local one (the mount/default-state overwrite bug). */
    const dbNormsCount = Array.isArray(current.norms.norms)
      ? (current.norms.norms as unknown[]).length
      : Array.isArray(current.norms.items)
        ? (current.norms.items as unknown[]).length
        : 0;
    if (dbNormsCount > 0 && (!Array.isArray(globalData.norms) || globalData.norms.length === 0)) {
      console.warn("[cloudSync] pushMasterSettings refused: empty local norms over populated DB row");
      return false;
    }
    const currentRates = current.rates;
    const existingGrouped =
      districtRatesFromRates(currentRates) ?? globalData.districtRates ?? null;
    const registry = [
      ...globalData.customRates,
      ...flattenDistrictRates(existingGrouped, {}, {}).items,
    ];
    const grouped = buildDistrictRatesPayload(
      existingGrouped,
      globalData.rates,
      registry,
      globalData.vatOverrides,
    );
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
    /* RPC-only writes (engineer_admin verified server-side). Payloads
       are pre-merged against the live DB row, so the RPC's shallow
       merge is a no-op replace. */
    const writes: Array<{ key: string; value: unknown }> = [
      { key: "rates", value: sanitizeRatesForWrite(mergedRates, currentRates) },
      { key: "norms", value: buildNormsPayload(globalData) },
      { key: "vat_overrides", value: globalData.vatOverrides },
    ];
    for (const write of writes) {
      const { error } = await supabase.rpc("merge_master_settings", {
        p_key: write.key,
        p_value: write.value,
      });
      if (error) {
        console.warn(`[cloudSync] pushMasterSettings ${write.key} failed`, error.message);
        return false;
      }
    }
    return true;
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
    createdBy: row.created_by ?? null,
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
    /* Persist only the clean human-readable code — a legacy internal
       timestamp/UUID id stored in project_code is cleaned to "" on sync
       instead of round-tripping forever. The primary key (`id`) is
       never touched. */
    project_code: formatDisplayProjectCode(record),
    project_name: record.projectName,
    ward_location: record.wardLocation,
    fiscal_year: record.fiscalYear,
    allocated_budget: safeNumber(record.allocatedBudget),
    execution_mode: ws.executionMode,
    workflow_status: workflowStatusOf(ws),
    workspace_state: ws,
    signatures: ws.signatures,
    /* Ownership: a NEW project is stamped with the creator (auth.uid());
       an existing project keeps its original created_by — never
       reassigned on update (the DB trigger also freezes it). */
    created_by: record.createdBy ?? userId,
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

/**
 * Delete a project row. Owner-only, enforced by RLS
 * (`projects_delete_owner_only`): only the creator may delete, never on
 * an "Approved by CAO" project, and never for the cao role.
 * Returns "deleted" when the row was actually removed, "blocked" when
 * RLS silently filtered it out (0 rows affected — not the owner, or the
 * project is approved), and "error" on a transport/DB failure.
 */
export type DeleteProjectResult = "deleted" | "blocked" | "error";

export const deleteCloudProject = async (id: string): Promise<DeleteProjectResult> => {
  if (!supabase) return "error";
  try {
    const { data, error } = await supabase
      .from("projects")
      .delete()
      .eq("id", id)
      .select("id");
    if (error) {
      console.warn("[cloudSync] deleteCloudProject failed", error.message);
      return "error";
    }
    return data && data.length > 0 ? "deleted" : "blocked";
  } catch (e) {
    console.warn("[cloudSync] deleteCloudProject threw", e instanceof Error ? e.message : e);
    return "error";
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
