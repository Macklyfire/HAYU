import { supabase } from "@/integrations/supabase/client";
import { accountScope, scopedKey } from "./browserStorage";

const inFlightIds = new Set<string>();

type Entity = "contractor_profile" | "contractor_partners" | "contractor_tender";
type Entry = {
  id: string;
  entity: Entity;
  target: string;
  payload: Record<string, unknown>;
  status: "pending" | "syncing" | "error";
};

export function createSyncQueue(userId: string) {
  const key = scopedKey(accountScope(userId), "sync-queue");
  let controller: AbortController | undefined;
  let flushing = false;

  function read(): Entry[] {
    try { return JSON.parse(localStorage.getItem(key) || "[]"); } catch { return []; }
  }

  function write(queue: Entry[]) {
    try { localStorage.setItem(key, JSON.stringify(queue)); } catch { /* storage unavailable */ }
  }

  function enqueueSync(entity: Entity, target: string, _operation: "upsert", payload: Record<string, unknown>) {
    if (!controller || payload.user_id !== userId) return;
    write([...read().filter((item) => item.entity !== entity || item.target !== target), {
      id: crypto.randomUUID(), entity, target, payload, status: "pending",
    }]);
  }

  function getQueueStats() {
    const queue = read();
    return {
      pending: queue.filter((entry) => entry.status === "pending").length,
      syncing: queue.filter((entry) => entry.status === "syncing").length,
      error: queue.filter((entry) => entry.status === "error").length,
      total: queue.length,
    };
  }

  function clearStuckQueue() {
        const queue = read();
        // Keep pending entries, preserve error entries, reset syncing to pending for retry
        // Only reset syncing entries that are not currently in-flight in this runtime
        const result: Entry[] = queue.map((entry) =>
          entry.status === "syncing" && !inFlightIds.has(entry.id)
            ? { ...entry, status: "pending" }
            : entry
        );
        write(result);
        return 0;
      }

  async function flushSyncQueue() {
    const signal = controller?.signal;
    if (flushing || !signal || signal.aborted || !navigator.onLine) return;
    flushing = true;
    try {
      const { data } = await supabase.auth.getUser();
      if (signal.aborted || data.user?.id !== userId) return;
      for (const item of read().filter((entry) => entry.status === "pending")) {
        const { data: { session } } = await supabase.auth.getSession();
        if (signal.aborted || session?.user.id !== userId) break;
        const queue = read();
        if (item.payload.user_id !== userId || !queue.some((entry) => entry.id === item.id)) continue;
        inFlightIds.add(item.id);
        write(queue.map((entry) => entry.id === item.id ? { ...entry, status: "syncing" } : entry));
        let failed = true;
        try {
          const { entity, target, payload } = item;
          
          // Reject invalid UUID targets (legacy t_* IDs) to prevent 22P02 errors.
          // Legacy targets are preserved in the queue for manual reconciliation.
          const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
          let uuidValid = true;
          if (entity === "contractor_tender" && !UUID_RE.test(target)) {
            uuidValid = false;
            failed = true;
          }
          
          if (uuidValid) {
            const result = entity === "contractor_profile"
              ? await supabase.from("contractor_profiles").upsert(payload, { onConflict: "user_id" }).abortSignal(signal)
              : entity === "contractor_partners"
                ? await supabase.from("contractor_partners").upsert(payload, { onConflict: "profile_id,sort_order" }).abortSignal(signal)
                : await supabase.from("contractor_tenders").upsert({ ...payload, id: target }, { onConflict: "id" }).abortSignal(signal);
            failed = !!result.error;
          }
        } finally {
                  const queue = read();
                  const entryIdx = queue.findIndex((entry) => entry.id === item.id);
                  // If another instance (e.g. clearStuckQueue) has already changed the
                  // entry's status from 'syncing' to 'pending', respect that change rather
                  // than overriding it. This prevents unsafe status transitions when
                  // multiple createSyncQueue() instances access the same localStorage queue.
                  if (entryIdx === -1) {
                    inFlightIds.delete(item.id);
                    write(queue);
                    return;
                  }
                  if (queue[entryIdx].status !== "syncing") {
                    inFlightIds.delete(item.id);
                    write(queue);
                    return;
                  }
                  write(signal.aborted || failed
                    ? queue.map((entry) => entry.id === item.id ? { ...entry, status: signal.aborted ? "pending" : "error" } : entry)
                    : queue.filter((entry) => entry.id !== item.id));
                  inFlightIds.delete(item.id);
                }
      }
    } finally {
      flushing = false;
    }
  }

  function start() {
    const active = new AbortController();
    controller = active;
    const onOnline = () => { void flushSyncQueue(); };
    window.addEventListener("online", onOnline);
    onOnline();
    return () => {
      active.abort();
      window.removeEventListener("online", onOnline);
      if (controller === active) controller = undefined;
    };
  }

  return { start, enqueueSync, flushSyncQueue, getQueueStats, clearStuckQueue };
}
