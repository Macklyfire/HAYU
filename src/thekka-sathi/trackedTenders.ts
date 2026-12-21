import { scopedKey } from "./browserStorage";
import { supabase } from "@/integrations/supabase/client";

/**
 * "My Tracked Tenders" (Bid Tracker) — tenders a contractor spotted on
 * Nepal e-GP (Bolpatra) and wants to chase, before they become full
 * workspace tenders (contractor_tenders).
 *
 * Storage: Supabase `tracked_tenders` table (RLS: owner-only) for real
 * accounts; localStorage mirror for Demo Sandbox and as an offline
 * fallback — same pattern as proStore.ts.
 */

export type TrackedTenderStatus = "preparing" | "bid_security_ready" | "jv_agreement_done" | "submitted";

export type ProcurementType = "NCB" | "Sealed Quotation" | "ICB" | "Consulting";

export const PROCUREMENT_TYPE_OPTIONS: ProcurementType[] = ["NCB", "Sealed Quotation", "ICB", "Consulting"];

export interface TrackedTender {
  id: string;
  profileId: string | null;
  userId: string | null;
  /** IFB / Contract ID as published on Bolpatra. */
  contractId: string;
  projectTitle: string;
  /** Procuring Entity — Palika / Office name. */
  procuringEntity: string;
  /** NCB / Sealed Quotation / ICB / Consulting. */
  procurementType: ProcurementType;
  /** Bid submission deadline (YYYY-MM-DD) or null when not set. */
  submissionDeadline: string | null;
  status: TrackedTenderStatus;
  notes: string;
  createdAt: string;
  updatedAt: string;
}

export const TRACKED_STATUS_LABELS: Record<TrackedTenderStatus, { en: string; np: string }> = {
  preparing: { en: "Preparing Docs", np: "कागजात तयार गर्दै" },
  bid_security_ready: { en: "Bid Security Ready", np: "बिड सेक्युरिटी तयार" },
  jv_agreement_done: { en: "JV Agreement Done", np: "JV सम्झौता भयो" },
  submitted: { en: "Submitted", np: "पेस भयो" },
};

const LS_KEY = "thekka_pro_tracked_tenders";

function lsGet(scope: string): TrackedTender[] {
  try {
    const raw = localStorage.getItem(scopedKey(scope, LS_KEY));
    return raw ? (JSON.parse(raw) as TrackedTender[]) : [];
  } catch {
    return [];
  }
}

function lsSet(scope: string, list: TrackedTender[]) {
  try {
    localStorage.setItem(scopedKey(scope, LS_KEY), JSON.stringify(list));
  } catch {
    /* quota */
  }
}

export function loadLocalTrackedTenders(scope: string): TrackedTender[] {
  return lsGet(scope);
}

export function saveLocalTrackedTenders(scope: string, list: TrackedTender[]): void {
  lsSet(scope, list);
}

function normalizeStatus(raw: unknown): TrackedTenderStatus {
  const s = String(raw ?? "").toLowerCase();
  if (s === "jv_agreement_done" || s.includes("jv")) return "jv_agreement_done";
  if (s === "bid_security_ready" || s.includes("security")) return "bid_security_ready";
  if (s === "submitted" || s.includes("submit")) return "submitted";
  return "preparing";
}

function normalizeProcurementType(raw: unknown): ProcurementType {
  const s = String(raw ?? "").trim();
  const found = PROCUREMENT_TYPE_OPTIONS.find((o) => o.toLowerCase() === s.toLowerCase());
  return found || "NCB";
}

function rowToTracked(r: Record<string, unknown>): TrackedTender {
  return {
    id: (r.id as string) || "",
    profileId: (r.profile_id as string) || null,
    userId: (r.user_id as string) || null,
    contractId: (r.contract_id as string) || "",
    projectTitle: (r.project_title as string) || "",
    procuringEntity: (r.procuring_entity as string) || "",
    procurementType: normalizeProcurementType(r.procurement_type),
    submissionDeadline: (r.submission_deadline as string) || null,
    status: normalizeStatus(r.status),
    notes: (r.notes as string) || "",
    createdAt: (r.created_at as string) || "",
    updatedAt: (r.updated_at as string) || (r.created_at as string) || "",
  };
}

function trackedToRow(t: TrackedTender) {
  return {
    profile_id: t.profileId,
    user_id: t.userId,
    contract_id: t.contractId,
    project_title: t.projectTitle,
    procuring_entity: t.procuringEntity,
    procurement_type: t.procurementType || "NCB",
    submission_deadline: t.submissionDeadline || null,
    status: t.status,
    notes: t.notes || "",
  };
}

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export async function fetchTrackedTenders(
  profileId: string | null,
  userId: string | null,
): Promise<TrackedTender[]> {
  let q = supabase
    .from("tracked_tenders")
    .select("*")
    .order("submission_deadline", { ascending: true, nullsFirst: false })
    .order("created_at", { ascending: false });
  // Primary filter: the logged-in user's user_id (RLS owner-only).
  // profile_id is only a fallback for legacy rows saved before user_id.
  if (userId) q = q.eq("user_id", userId);
  else if (profileId) q = q.eq("profile_id", profileId);
  const { data, error } = await q;
  if (error || !data) return [];
  return (data as Record<string, unknown>[]).map(rowToTracked);
}

export async function upsertTrackedTender(t: TrackedTender): Promise<TrackedTender> {
  const row = trackedToRow(t);
  if (t.id && UUID_RE.test(t.id)) {
    const { data, error } = await supabase
      .from("tracked_tenders")
      .update(row)
      .eq("id", t.id)
      .select("*")
      .single();
    if (error) throw error;
    return rowToTracked(data as Record<string, unknown>);
  }
  const { data, error } = await supabase
    .from("tracked_tenders")
    .insert(row)
    .select("*")
    .single();
  if (error) throw error;
  return rowToTracked(data as Record<string, unknown>);
}

export async function deleteTrackedTenderRemote(id: string): Promise<void> {
  await supabase.from("tracked_tenders").delete().eq("id", id);
}

export function newTrackedTenderId(): string {
  return `tt_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
}

export function blankTrackedTender(profileId: string | null, userId: string | null): TrackedTender {
  const now = new Date().toISOString();
  return {
    id: newTrackedTenderId(),
    profileId,
    userId,
    contractId: "",
    projectTitle: "",
    procuringEntity: "",
    procurementType: "NCB",
    submissionDeadline: null,
    status: "preparing",
    notes: "",
    createdAt: now,
    updatedAt: now,
  };
}

/** Days remaining until the deadline (calendar-day diff, local midnight). */
export function daysUntilDeadline(deadline: string | null): number | null {
  if (!deadline) return null;
  const t = new Date(deadline + "T00:00:00").getTime();
  if (isNaN(t)) return null;
  const now = new Date();
  now.setHours(0, 0, 0, 0);
  return Math.round((t - now.getTime()) / 86400000);
}

export type DeadlineTone = "ok" | "warn" | "overdue" | "none";

export function deadlineTone(days: number | null): DeadlineTone {
  if (days === null) return "none";
  if (days < 0) return "overdue";
  if (days <= 5) return "warn";
  return "ok";
}
