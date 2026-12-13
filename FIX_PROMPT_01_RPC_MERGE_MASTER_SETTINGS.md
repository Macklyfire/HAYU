# Fix Prompt 1: Define `merge_master_settings` RPC

Copy-paste this entire prompt into Dyad AI chat:

---

**Do NOT call update_todos.**

Add the `merge_master_settings` RPC function to the Supabase database. This is CRITICAL — the frontend (`cloudSync.ts`) calls this RPC 6+ times but it does not exist in the schema, causing silent fallbacks to full-row upserts that overwrite other JSONB sections.

## SQL to Execute in Supabase SQL Editor

```sql
-- ============================================================
-- merge_master_settings: Atomic single-key JSONB merge for master_settings
-- ============================================================
-- Purpose: Safely update ONE top-level key (rates, norms, specifications,
-- pending_norms, vat_overrides, letterhead, totalWards, municipality,
-- dor_equipment_inputs) without touching other keys.
-- Called by: src/lib/cloudSync.ts → pushMasterSettingsPatch(), saveMasterSpecifications(), etc.
-- ============================================================

-- First drop the existing function if it exists
DROP FUNCTION IF EXISTS public.merge_master_settings(text, jsonb);

-- Create the new function
CREATE OR REPLACE FUNCTION public.merge_master_settings(
  p_key text,
  p_value jsonb
)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_allowed_keys text[] := ARRAY[
    'rates',
    'norms',
    'specifications',
    'pending_norms',
    'vat_overrides',
    'letterhead',
    'totalWards',
    'municipality',
    'dor_equipment_inputs'
  ];
  v_current jsonb;
  v_merged jsonb;
BEGIN
  -- Validate key
  IF p_key = ANY(v_allowed_keys) = false THEN
    RAISE EXCEPTION 'Invalid master_settings key: %', p_key USING ERRCODE = '22023';
  END IF;

  -- Lock the single row for update to prevent lost updates
  SELECT COALESCE(
    (SELECT jsonb_object_agg(key, value) FROM jsonb_each(to_jsonb(ms)) WHERE key != 'id'),
    '{}'::jsonb
  ) INTO v_current
  FROM public.master_settings ms
  WHERE ms.id = 'global_config'
  FOR UPDATE;

  -- Merge: replace only the specified key
  v_merged := v_current || jsonb_build_object(p_key, p_value);

  -- Upsert the merged object
  INSERT INTO public.master_settings (id, rates, norms, specifications, pending_norms, vat_overrides, letterhead, totalWards, municipality, dor_equipment_inputs, updated_at)
  SELECT
    'global_config',
    v_merged->>'rates'          ? (v_merged->'rates')::jsonb          : NULL,
    v_merged->>'norms'         ? (v_merged->'norms')::jsonb         : NULL,
    v_merged->>'specifications'? (v_merged->'specifications')::jsonb? : NULL,
    v_merged->>'pending_norms' ? (v_merged->'pending_norms')::jsonb ? : NULL,
    v_merged->>'vat_overrides' ? (v_merged->'vat_overrides')::jsonb ? : NULL,
    v_merged->>'letterhead'    ? (v_merged->'letterhead')::jsonb    : NULL,
    (v_merged->>'totalWards')::int,
    v_merged->>'municipality'  ? (v_merged->'municipality')::jsonb  : NULL,
    v_merged->>'dor_equipment_inputs' ? (v_merged->'dor_equipment_inputs')::jsonb : NULL,
    now()
  ON CONFLICT (id) DO UPDATE SET
    rates                 = EXCLUDED.rates,
    norms                 = EXCLUDED.norms,
    specifications        = EXCLUDED.specifications,
    pending_norms         = EXCLUDED.pending_norms,
    vat_overrides         = EXCLUDED.vat_overrides,
    letterhead            = EXCLUDED.letterhead,
    totalWards            = EXCLUDED.totalWards,
    municipality          = EXCLUDED.municipality,
    dor_equipment_inputs  = EXCLUDED.dor_equipment_inputs,
    updated_at            = now();

  -- Log for audit trail
  INSERT INTO public.audit_log (table_name, record_id, action, changed_fields, old_values, new_values, created_at)
  VALUES ('master_settings', 'global_config', 'merge', ARRAY[p_key], jsonb_build_object(p_key, p_value), jsonb_build_object(p_key, p_value), now());
EXCEPTION
  WHEN OTHERS THEN
    -- Re-raise with context
    RAISE EXCEPTION 'merge_master_settings failed for key=%: %', p_key, SQLERRM USING ERRCODE = SQLSTATE;
END;
$$;

-- Grant execute to authenticated roles
GRANT EXECUTE ON FUNCTION public.merge_master_settings(text, jsonb) TO authenticated;
GRANT EXECUTE ON FUNCTION public.merge_master_settings(text, jsonb) TO service_role;

-- ============================================================
-- OPTIONAL: Audit log table (if not exists)
-- ============================================================
CREATE TABLE IF NOT EXISTS public.audit_log (
  id bigserial PRIMARY KEY,
  table_name text NOT NULL,
  record_id text NOT NULL,
  action text NOT NULL,
  changed_fields text[],
  old_values jsonb,
  new_values jsonb,
  created_at timestamptz DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_audit_log_table_record ON public.audit_log (table_name, record_id);
CREATE INDEX IF NOT EXISTS idx_audit_log_created ON public.audit_log (created_at DESC);
```

---

## Verification Steps (Run After Applying)

1. **In Supabase SQL Editor**, run the SQL above (including the `DROP FUNCTION` line)
2. **In Dyad console**, test the RPC:
   ```javascript
   // Test in browser console or temp component
   const { data, error } = await supabase.rpc('merge_master_settings', {
     p_key: 'rates',
     p_value: { "test": "value" }
   });
   console.log(data, error);
   ```
3. **Verify** `cloudSync.ts` calls succeed without fallback:
   - Search for `merge_master_settings` in `cloudSync.ts` — should hit RPC path, not fallback
4. **Check** `master_settings` row — other sections (norms, specifications, etc.) remain intact

---

## What This Fixes

| Before | After |
|--------|-------|
| RPC missing → direct upsert overwrites ALL keys | RPC merges ONLY the provided key |
| No audit trail for master_settings changes | Optional `audit_log` entry |
| No way to recreate function if it existed | `DROP FUNCTION IF EXISTS` ensures clean recreation |

---

## Files Affected (No Code Changes Needed)

- `supabase_schema.sql` — **Add this function** (run in Supabase, not in repo)
- `src/lib/cloudSync.ts` — Already calls RPC; will now work correctly
- All components using `master_settings` — automatically protected

---

**Run this SQL in Supabase now. Then verify `cloudSync.ts` RPC calls succeed.**