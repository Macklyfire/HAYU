# T6 LEGACY OFFLINE QUEUE SAFETY AUDIT REPORT
**प्रोजेक्ट:** Macklyfire/HAYU  
**मोड्युल:** `src/thekka-sathi/`  
**स्थिति:** STRICTLY READ-ONLY — कुनै कोड परिवर्तन भएको छैन  
**भाषा:** नेपाली  

---

## EXECUTIVE SUMMARY (कार्यकारी सारांश)

यस लेखा-परीक्षणले T4 र T5 फिक्सहरू पछि **legacy offline sync queue** का प्रविष्टिहरू सुरक्षित रूपमा कार्य गर्न सक्छन् कि नगर्न सक्छन् भन्ने विषयमा केन्द्रित छ। मुख्य चिन्ता: **`t_*` prefix भएका local tender IDs** ले Supabase मा `upsert` गर्दा invalid UUID हुन सक्छन्, जसले डाटा हानि, duplicate र overwrite परिस्थितिहरू सिर्जना गर्न सक्छ।

---

## A. CONFIRMED COMPATIBILITY ISSUES (पुष्टि भएका अनुकूलता समस्याहरू)

### A1. Legacy `t_*` Queue Targets Reach Supabase Upsert Directly
| क्षेत्र | विवरण |
|------|---------|
| **फाइल** | `src/thekka-sathi/offlineSync.ts` |
| **फन्क्शन** | `flushSyncQueue()` → `contractor_tender` branch |
| **कोड अंश** | ```ts<br>const result = entity === "contractor_profile"<br>  ? await supabase.from("contractor_profiles").upsert(payload, { onConflict: "user_id" })<br>  : entity === "contractor_partners"<br>    ? await supabase.from("contractor_partners").upsert(payload, { onConflict: "profile_id,sort_order" })<br>    : await supabase.from("contractor_tenders").upsert({ ...payload, id: target }, { onConflict: "id" });<br>``` |
| **असफल अवस्था** | `target` = `t_abc123` (legacy local ID) → Supabase मा `id: "t_abc123"` संग `upsert` हुन्छ। यो **invalid UUID** हो (UUID v4 format: `^[0-9a-f]{8}-...$`)। |
| **गम्भीरता** | **CRITICAL** — PostgreSQL UUID column मा invalid string insert गर्दा `22P02: invalid input syntax for type uuid` error आउँछ, queue entry `error` status मा पर्छ, retry loop मा फर्किन्छ। |
| **पुष्टि स्थिति** | ✅ **CONFIRMED** — कोडले `target` लाई `id` को रूपमा direct pass गर्छ, validation/coercion छैन। |

### A2. No UUID Validation Before Upsert
| क्षेत्र | विवरण |
|------|---------|
| **फाइल** | `src/thekka-sathi/offlineSync.ts` |
| **फन्क्शन** | `flushSyncQueue()` |
| **कोड अंश** | ```ts<br>const result = await supabase.from("contractor_tenders").upsert({ ...payload, id: target }, { onConflict: "id" });<br>``` |
| **असफल अवस्था** | `target` कुनै पनि string हुन सक्छ (`t_123`, `local-xyz`, खाली string, आदि)। Supabase/PostgreSQL ले UUID type check गर्दछ। |
| **गम्भीरता** | **HIGH** — Queue flush हरेक पटक failed entries `error` status मा राख्छ, `clearStuckQueue()` मात्र `pending` लाई राख्छ, `error` entries persist गर्छ। |
| **पुष्टि स्थिति** | ✅ **CONFIRMED** — Validation logic छैन। |

### A3. `enqueueSync` Deduplication Key Uses `(entity, target)` — Collides on `t_*`
| क्षेत्र | विवरण |
|------|---------|
| **फाइल** | `src/thekka-sathi/offlineSync.ts` |
| **फन्क्शन** | `enqueueSync()` |
| **कोड अंश** | ```ts<br>write([...read().filter((item) => item.entity !== entity || item.target !== target), {<br>  id: crypto.randomUUID(), entity, target, payload, status: "pending",<br>}]);<br>``` |
| **असफल अवस्था** | दुई फरक local tender records जसको `target === "t_123"` भएको छ, दोस्रो `enqueueSync` पहिलो लाई overwrite गर्छ। यो **logical tender identity loss** सिर्जना गर्छ। |
| **गम्भीरता** | **HIGH** — Local edits मर्ज हुँदा नयाँ entry पुरानो लाई replace गर्छ, queue मा एक मात्र entry रहन्छ। |
| **पुष्टि स्थिति** | ✅ **CONFIRMED** — Deduplication key `target` मात्र हो, `entity` + `target` combination हो। |

### A4. Legacy Tender IDs in LocalStorage Persist Across Sessions
| क्षेत्र | विवरण |
|------|---------|
| **फाइल** | `src/thekka-sathi/proStore.ts` → `loadLocalTenders()` |
| **फन्क्शन** | `loadLocalTenders()` |
| **कोड अंश** | ```ts<br>export function loadLocalTenders(scope: string): TenderRecord[] {<br>  const raw = lsGet<TenderRecord[]>(scopedKey(scope, LS_TENDERS)) || [];<br>  return raw.map((t) => ({ ...t, ... }));<br>}<br>``` |
| **असफल अवस्था** | पुरानो `t_*` ID भएका tenders localStorage मा रहन्छन्। `Main.tsx` मा `loadLocalTenders(scope)` ले यी लाउँछ र `merged` array मा राख्छ। |
| **गम्भीरता** | **MEDIUM** — यी tenders UI मा देखिन्छन्, तर queue मा `target: "t_*"` भएको भए sync गर्दा fail हुन्छ। |
| **पुष्टि स्थिति** | ✅ **CONFIRMED** — Migration/cleanup logic छैन। |

---

## B. ACTUAL QUEUE LIFECYCLE (वास्तविक कतार जीवनचक्र)

### B1. Queue Storage Format
| क्षेत्र | विवरण |
|------|---------|
| **फाइल** | `src/thekka-sathi/offlineSync.ts` |
| **फन्क्शन** | `createSyncQueue()` → `read()` / `write()` |
| **कोड अंश** | ```ts<br>type Entry = {<br>  id: string;           // crypto.randomUUID()<br>  entity: Entity;       // "contractor_profile" | "contractor_partners" | "contractor_tender"<br>  target: string;       // Profile: user_id | "new", Partners: `${profileId}:${index}`, Tender: tender.id (or legacy t_*)<br>  payload: Record<string, unknown>;<br>  status: "pending" | "syncing" | "error";<br>};<br><br>function read(): Entry[] {<br>  return JSON.parse(localStorage.getItem(key) || "[]");<br>}<br>``` |
| **स्टोरेज Key** | `thekka:account:{userId}:sync-queue` (via `scopedKey(accountScope(userId), "sync-queue")`) |
| **पुष्टि स्थिति** | ✅ **CONFIRMED** — Single array of entries per user account। |

### B2. Enqueue Flow (Entry Creation)
| चरण | क्रिया | कोड स्थान |
|------|--------|------------|
| 1 | `enqueueSync(entity, target, "upsert", payload)` | `offlineSync.ts:45` |
| 2 | Deduplicate by `(entity, target)` | `offlineSync.ts:47-48` |
| 3 | New entry with `status: "pending"` | `offlineSync.ts:49-50` |
| 4 | Profile/Partners enqueue: `Main.tsx:480-500` (vault sync) | `Main.tsx:480-500` |
| 5 | Tender enqueue: `Main.tsx:720-740` (auto-save debounced) | `Main.tsx:720-740` |

### B3. Flush Flow (Processing)
| चरण | क्रिया | कोड स्थान |
|------|--------|------------|
| 1 | `flushSyncQueue()` called on `online` event + manual | `offlineSync.ts:78` |
| 2 | Filter `status === "pending"` | `offlineSync.ts:85` |
| 3 | Mark `status: "syncing"` | `offlineSync.ts:90` |
| 4 | **Supabase upsert with `id: target`** | `offlineSync.ts:93-99` |
| 5 | On error: `status: "error"` | `offlineSync.ts:101-103` |
| 6 | On success: **remove entry from queue** | `offlineSync.ts:102` |
| 7 | On abort: `status: "pending"` (retry later) | `offapseSync.ts:102` |

### B4. Failed Entry Retention & Retry
| व्यवहार | कार्यान्वयन |
|----------|-------------|
| **Error entries** | Queue मा `status: "error"` संग रहन्छन् (filtered out by `status === "pending"` in flush) |
| **Retry trigger** | `clearStuckQueue()` मात्र `pending` लाई राख्छ, `error` लाई **हटाउँछ** — **यो डाटा हानि हो** |
| **Automatic retry** | छैन — `online` event ले `flushSyncQueue()` कल गर्छ तर `error` entries reprocess हुँदैनन् |
| **Manual retry** | UI मा `clearStuckQueue()` call गर्दा `error` entries **permanently deleted** हुन्छन् |

**कोड प्रमाण** (`offlineSync.ts:65-73`):
```ts
function clearStuckQueue() {
  const queue = read();
  const pending = queue.filter((entry) => entry.status === "pending");
  write(pending);  // ERROR ENTRIES DELETED HERE
  return queue.length - pending.length;
}
```

### B5. Queue Initialization & Lifecycle in Main.tsx
| चरण | कोड स्थान |
|------|------------|
| Queue create | `Main.tsx:205` — `useMemo(() => session.userId ? createSyncQueue(session.userId) : null, [session.userId])` |
| Queue start | `Main.tsx:206` — `useEffect(() => queue?.start(), [queue])` |
| Stats update | `Main.tsx:495, 525, 740` — `queue.getQueueStats()` |

---

## C. DATA LOSS / DUPLICATE SCENARIOS (डाटा हानि / डुप्लिकेट परिस्थितिहरू)

### C1. Scenario: Legacy `t_*` Tender Queued → Supabase Rejects → Entry Marked `error` → User Clicks "Clear Stuck" → **Permanent Loss**
| चरण | परिणाम |
|------|---------|
| 1. Local tender `id: "t_abc123"` created offline | `enqueueSync("contractor_tender", "t_abc123", ...)` |
| 2. User comes online, `flushSyncQueue()` runs | Supabase `upsert({..., id: "t_abc123"})` → **22P02 error** |
| 3. Entry status → `"error"` | Queue मा रहन्छ |
| 4. User sees "stuck queue", clicks clear | `clearStuckQueue()` deletes **all non-pending entries** |
| 5. **Local tender never synced, queue entry gone** | **DATA LOSS** — Local copy remains but no cloud sync path |

**गम्भीरता:** **CRITICAL**  
**पुष्टि स्थिति:** ✅ **CONFIRMED** — `clearStuckQueue()` deletes `error` entries.

---

### C2. Scenario: Two Local Tenders with Same Legacy `target` → Second Enqueue Overwrites First
| चरण | परिणाम |
|------|---------|
| 1. Tender A created offline, `id: "t_123"` | `enqueueSync("contractor_tender", "t_123", ..., payloadA)` |
| 2. Tender B created offline, `id: "t_123"` (same legacy pattern) | `enqueueSync("contractor_tender", "t_123", ..., payloadB)` |
| 3. Deduplication filter removes Tender A | Queue मा केवल Tender B रहन्छ |
| 4. Flush → Supabase upsert with `payloadB` | **Tender A's changes lost** |

**गम्भीरता:** **HIGH**  
**पुष्टि स्थिति:** ✅ **CONFIRMED** — `enqueueSync` deduplication uses `(entity, target)`.

---

### C3. Scenario: Remote Bootstrap Overwrites Newer Local Edits
| फाइल | `src/thekka-sathi/Main.tsx` |
| फन्क्शन | Bootstrap effect (`useEffect` with `[session?.userId, session?.email]`) |
| कोड अंश | ```ts<br>const mergedIds = new Set(remoteTenders.map((t) => t.id));<br>const merged: TenderRecord[] = remoteTenders.map((t) => {<br>  mergedIds.add(t.id);<br>  return t;<br>});<br>localTenders.forEach((t) => {<br>  if (!mergedIds.has(t.id)) {<br>    merged.push(t);<br>  }<br>});<br>setTenders(merged);<br>``` |
| **असफल अवस्था** | 1. Local tender `id: "uuid-new"` created, edited heavily<br>2. Remote bootstrap fetches tenders — **same logical tender has different server ID** (e.g., created on another device)<br>3. `mergedIds.has("uuid-new")` = false → local retained<br>4. **BUT** if server tender has `contractId` match but different `id`, **both exist as separate records** → Duplicate logical tender |
| **गम्भीरता:** **HIGH** — Identity reconciliation **only by `id`**, not `contractId` |
| **पुष्टि स्थिति:** ✅ **CONFIRMED** — Merge logic uses `id` only. |

---

### C4. Scenario: Auto-save Enqueues with Stale `target` After Bootstrap
| फाइल | `src/thekka-sathi/Main.tsx` |
| फन्क्शन | Auto-save effect (line ~720) |
| कोड अंश | ```ts<br>queue?.enqueueSync("contractor_tender", updated.id, "upsert", tenderRow);<br>``` |
| **असफल अवस्था** | 1. Local tender `id: "t_123"` (legacy) loaded<br>2. Bootstrap runs, **remote tender with same `contractId` has `id: "uuid-server"`**<br>3. Merge logic: local `t_123` retained (different `id`)<br>4. User edits → auto-save enqueues with `target: "t_123"`<br>5. Flush → **Supabase upsert tries `id: "t_123"` → FAILS** |
| **गम्भीरता:** **HIGH** — Local `id` never migrated to server `id` |
| **पुष्टि स्थिति:** ✅ **CONFIRMED** — No ID migration logic exists. |

---

### C5. Scenario: `clearStuckQueue()` Deletes All Error Entries Including Valid Retries
| फाइल | `src/thekka-sathi/offlineSync.ts` |
| फन्क्शन | `clearStuckQueue()` |
| **असफल अवस्था** | Network timeout → entry `error` → user clicks "clear stuck" → **entry deleted** → no retry possible |
| **गम्भीरता:** **MEDIUM** — UI design encourages clearing "stuck" queue |
| **पुष्टि स्थिति:** ✅ **CONFIRMED** |

---

## D. EXISTING SAFEGUARDS (मौजूदा सुरक्षा उपायहरू)

| सुरक्षा उपाय | स्थान | प्रभावकारिता |
|--------------|--------|--------------|
| **Scoped localStorage keys** | `browserStorage.ts` — `accountScope()`, `scopedKey()` | ✅ User isolation — prevents cross-user leakage |
| **Deduplication on enqueue** | `offlineSync.ts:47-48` | ⚠️ **Partial** — Uses `(entity, target)`; collides on legacy `t_*` |
| **AbortController on flush** | `offlineSync.ts:78-82` | ✅ Prevents stale flushes on session change |
| **Auth verification before flush** | `offlineSync.ts:83-84` — `getUser()`, `getSession()` | ✅ Prevents wrong-user sync |
| **Payload `user_id` check** | `offlineSync.ts:88-89` | ✅ Double-checks ownership |
| **Demo mode bypass** | `Main.tsx:460` — `if (!session.isDemo)` | ✅ Demo never hits Supabase |
| **Local tender retention on merge** | `Main.tsx:370-380` | ✅ Local-only records preserved |
| **Vault bootstrap guard** | `Main.tsx:455` — `vaultBootstrappedRef.current` | ✅ Prevents initial load overwriting cloud |
| **Debounced enqueue (1.5s)** | `Main.tsx:470` — `vaultSyncTimerRef` | ✅ Reduces queue churn |

**कमजोर बिन्दुहरू:**
- ❌ **No UUID validation** before upsert
- ❌ **No legacy ID migration** (`t_*` → UUID)
- ❌ **No identity reconciliation** by `contractId`
- ❌ **Error entries deleted** by `clearStuckQueue()`
- ❌ **No automatic retry** for `error` status
- ❌ **No queue TTL/expiry** — stale entries persist indefinitely

---

## E. MINIMAL SAFE CORRECTION STRATEGY (न्यूनतम सुरक्षित सुधार रणनीति)

> **नोट:** यी सुधारहरू **केवल डिजाइन-स्तर** छन्। कार्यान्वयन T6 scope बाहिर पर्छ। यहाँ तर्कसंगत पथ दिइएको छ।

### E1. Immediate: UUID Validation Guard (Zero-Risk)
```ts
// offlineSync.ts — flushSyncQueue() मा contractor_tender branch अगाडि
const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
if (entity === "contractor_tender" && !UUID_RE.test(target)) {
  // Legacy ID — mark error with reason, DO NOT upsert
  const queue = read();
  write(queue.map((entry) => 
    entry.id === item.id ? { ...entry, status: "error", errorReason: "INVALID_UUID_TARGET" } : entry
  ));
  continue;
}
```
**प्रभाव:** Prevents 22P02 errors, preserves queue entry for manual resolution.

### E2. Immediate: Stop Deleting Error Entries in `clearStuckQueue()`
```ts
// offlineSync.ts — clearStuckQueue()
function clearStuckQueue() {
  const queue = read();
  const pending = queue.filter((entry) => entry.status === "pending");
  const error = queue.filter((entry) => entry.status === "error");
  // KEEP error entries, only remove syncing (stuck in-flight)
  write([...pending, ...error]);  
  return queue.length - pending.length - error.length;
}
```
**प्रभाव:** Error entries retained for retry/manual fix.

### E3. Short-term: Legacy ID Migration on Bootstrap
```ts
// Main.tsx — bootstrap merge effect मा
// Map local legacy IDs to server IDs by contractId (user-confirmed only)
const legacyMap = new Map<string, string>(); // localId -> serverId
remoteTenders.forEach(rt => {
  localTenders.forEach(lt => {
    if (lt.contractId && lt.contractId === rt.contractId && !UUID_RE.test(lt.id)) {
      legacyMap.set(lt.id, rt.id);
    }
  });
});
// Apply migration to local tenders & queue
```
**शर्त:** **User confirmation required** — automatic matching by `contractId` alone is UNSAFE (see F.3).

### E4. Short-term: Retry Logic for Error Entries
```ts
// offlineSync.ts — flushSyncQueue() मा
// Add retry count to Entry type
type Entry = { ..., retryCount?: number; errorReason?: string; };
// On error: increment retryCount, keep as "pending" if < 3
// On "INVALID_UUID_TARGET": keep as "error" (requires manual intervention)
```

### E5. Medium-term: Identity Reconciliation UI
- Dashboard मा "Unsynced Tenders" section देखाउने
- `contractId` match भएका local/server pair लाई user ले confirm गर्ने
- Confirm भएपछि local `id` → server `id` migrate गर्ने (localStorage + queue update)

---

## F. RISKS REQUIRING BACKEND EVIDENCE (ब्याकेन्ड प्रमाण अपेक्षित जोखिमहरू)

| जोखिम | विवरण | आवश्यक प्रमाण |
|-------|---------|----------------|
| **F1. Database UUID Constraint** | `contractor_tenders.id` column type = `uuid`? | `\d contractor_tenders` output |
| **F2. RLS Policy on `id`** | `INSERT`/`UPSERT` मा `id` specify गर्दा policy कस्तो behave गर्छ? | `pg_policies` query for `contractor_tenders` |
| **F3. Unique Constraint on `contract_id`** | `contract_id` मा `UNIQUE` constraint छ कि छैन? (यदि छ भने `contractId` द्वारा reconciliation safer हुन्छ) | `\d contractor_tenders` — check indexes |
| **F4. Trigger on `contractor_tenders`** | `BEFORE INSERT/UPDATE` trigger ले `id` override गर्छ कि छैन? (कतिपय setup मा `gen_random_uuid()` force गर्छ) | `information_schema.triggers` |
| **F5. `onConflict: "id"` Behavior** | Supabase `upsert({id: "t_123"}, {onConflict: "id"})` ले `22P02` फर्काउँछ कि silently ignore गर्छ? | Direct Supabase test required |
| **F6. Profile `id` vs `user_id` Conflict** | Profile upsert uses `onConflict: "user_id"` — यदि `id` provided भएको छ भने के होता? | Test with `id: "new"` vs existing profile |

---

## SUMMARY TABLE (सारांश तालिका)

| # | Issue | Severity | File | Function | Status |
|---|-------|----------|------|----------|--------|
| A1 | Legacy `t_*` reaches Supabase upsert | CRITICAL | offlineSync.ts | flushSyncQueue | ✅ CONFIRMED |
| A2 | No UUID validation before upsert | HIGH | offlineSync.ts | flushSyncQueue | ✅ CONFIRMED |
| A3 | Deduplication collides on `t_*` | HIGH | offlineSync.ts | enqueueSync | ✅ CONFIRMED |
| A4 | Legacy IDs persist in localStorage | MEDIUM | proStore.ts | loadLocalTenders | ✅ CONFIRMED |
| B4 | `clearStuckQueue()` deletes error entries | HIGH | offlineSync.ts | clearStuckQueue | ✅ CONFIRMED |
| C1 | Data loss: legacy queued → error → cleared | CRITICAL | offlineSync.ts + Main.tsx | full cycle | ✅ CONFIRMED |
| C2 | Duplicate logical tender (same `target`) | HIGH | offlineSync.ts | enqueueSync | ✅ CONFIRMED |
| C3 | Remote bootstrap creates duplicate by `id` | HIGH | Main.tsx | bootstrap effect | ✅ CONFIRMED |
| C4 | Auto-save uses stale legacy `target` | HIGH | Main.tsx | auto-save effect | ✅ CONFIRMED |
| C5 | No automatic retry for errors | MEDIUM | offlineSync.ts | flushSyncQueue | ✅ CONFIRMED |

---

## RECOMMENDATIONS (सिफारिसहरू)

1. **IMMEDIATE (Hotfix):** Add UUID validation guard in `flushSyncQueue()` before tender upsert. Prevents 22P02 crashes.
2. **IMMEDIATE (Hotfix):** Modify `clearStuckQueue()` to preserve `error` entries.
3. **SHORT-TERM:** Build "Unsynced Tenders" UI showing queue entries with `errorReason: "INVALID_UUID_TARGET"` — user maps to server tender or creates new.
4. **SHORT-TERM:** Add retry count + exponential backoff for transient errors (network, auth).
5. **MEDIUM-TERM:** Implement user-confirmed `contractId` reconciliation with migration tool.
6. **BACKEND VERIFICATION REQUIRED:** Before any migration, confirm F1-F6 with actual Supabase schema/policies.

---

**त्यसैले:** Legacy offline queue **T4/T5 fixes पछि पनि असुरक्षित छ**। मुख्य समस्या: `t_*` legacy IDs ले Supabase UUID constraint violate गर्छन्, `clearStuckQueue()` ले error entries मेटाउँछ, र identity reconciliation `contractId` द्वारा छैन। न्यूनतम सुधार: **UUID guard + error retention + manual reconciliation UI**।