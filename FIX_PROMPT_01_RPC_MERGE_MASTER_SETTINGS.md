# Fix Prompt 1 — CORRECTED: No SQL चलाउनु पर्दैन

## मैले गरेको गल्ती (सुधार)

पहिलो Audit मा `merge_master_settings` RPC छैन भनेर लेखेको थिएँ — **त्यो गलत थियो।**
तपाईंको `supabase_schema.sql` को line 639-706 मा RPC पहिले नै छ र सही छ:

- `returns jsonb` हो (मैले void लेखेको थिएँ — त्यसैले "cannot change return type" त्रुटि आयो)
- तपाईंको टेबलमा `totalWards`, `municipality`, `letterhead`, `dor_equipment_inputs` **कलम नै छैनन्** — `letterhead`/`municipality` `norms` JSONB भित्र nested छन् (मैले कलम छन् भनेर गलत SQL लेखेको थिएँ — त्यसैले syntax/logic त्रुटि आयो)
- Postgres मा `? :` ternary operator हुँदैन — मेरो SQL TypeScript शैलीमा थियो, गलत थियो

**त्यसैले: Fix Prompt 1 रद्द। Supabase मा केही पनि चलाउनुहोस् न।**

---

## Audit-001 को सही स्थिति

| कुरा | सही जानकारी |
|---|---|
| RPC छ कि छैन? | ✅ छ — `supabase_schema.sql:650` |
| Return type | `jsonb` |
| टेबल कलमहरू | `rates, norms, vat_overrides, specifications, pending_norms` मात्र |
| `cloudSync.ts` प्रयोग | ✅ ६+ ठाउँमा सही RPC कल गर्दछ |

---

## अब Dyad मा पठाउने सही प्रोम्प्ट (copy-paste)

**Do NOT call update_todos.**

Verify only — do not modify any code or database. Confirm that `public.merge_master_settings(p_key text, p_value jsonb)` exists in `supabase_schema.sql` (around line 650), returns `jsonb`, and that every write path in `src/lib/cloudSync.ts` (pushMasterSettingsPatch, saveMasterSpecifications, pushDorEquipmentInputs, spec-link patches) goes through this RPC with no direct full-row upsert fallback that overwrites `rates`, `norms`, `specifications`, `pending_norms`, or `vat_overrides`. Report in comments only: (1) RPC definition confirmed yes/no with line number, (2) any direct `.upsert()` / `.update()` on `master_settings` outside the RPC with file:line, (3) whether an empty `{}` or `[]` could overwrite a non-empty library. Make no edits.
