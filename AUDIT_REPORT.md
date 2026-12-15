# PMS Full Codebase Audit Report

**Date:** 2026-12-13
**Auditor:** Claude (via Explore agent)
**Scope:** All critical files per handover brief

---

## EXECUTIVE SUMMARY

| Severity | Count | Category |
|----------|-------|----------|
| 🔴 **CRITICAL** | 1 | Missing `merge_master_settings` RPC |
| 🟠 **HIGH** | 4 | Hardcoded statutory %, super admin email, execution mode branching, DOM coupling |
| 🟡 **MEDIUM** | 3 | Magic spec IDs, ward default, body stamp |
| 🟢 **LOW** | 2 | Hardcoded strings, financial summary duplication |

---

## 🔴 CRITICAL FINDINGS

### AUDIT-001: Missing `merge_master_settings` RPC
**Category:** rpc-merge | **Location:** `supabase_schema.sql` (not defined) + `src/lib/cloudSync.ts` (called 6×)

| Aspect | Detail |
|--------|--------|
| **Expected** | All `master_settings` writes use `supabase.rpc('merge_master_settings', {p_key, p_value})` to merge single JSONB keys without overwriting others |
| **Actual** | RPC **not defined in schema**; `cloudSync.ts` calls it at L497, L644, L697, L735, L764, L797 — falls back to direct upserts that **clobber other sections** (rates, norms, specs, pending_norms, vat_overrides, letterhead, totalWards, municipality) |
| **Evidence** | `cloudSync.ts:797` `pushMasterSettingsPatch` calls `supabase.rpc('merge_master_settings', {...})`; schema has no such function |
| **Fix** | Define `merge_master_settings` RPC in Supabase (see Fix Prompt 1) |

**Impact:** Data loss risk — saving District Rates could wipe Engineering Norms, or vice versa.

---

## 🟠 HIGH FINDINGS

### AUDIT-002: Hardcoded Statutory Percentages (20+ occurrences)
**Category:** calculation | **Location:** `src/lib/estimate.ts`, `src/pms/components/RunningBill.tsx`, `src/pms/components/FullEstimateBundle.tsx`

| Percentage | Hardcoded Values | Files/Lines |
|------------|------------------|-------------|
| VAT 13% | `0.13`, `13` | estimate.ts:806,1499,1828,2002; RunningBill.tsx:2002; FullEstimateBundle.tsx |
| Retention 5% | `5`, `0.05` | estimate.ts:1041,1500,2005; RunningBill.tsx:2005 |
| TDS 1.5% | `1.5`, `0.015` | estimate.ts:1041,1501,2006; RunningBill.tsx:2006 |
| Overhead 15% | `0.15`, `15` | estimate.ts:801,1473 |
| T&P 3% | `0.03`, `3` | estimate.ts:780,787; RunningBill.tsx:2008 |
| Contingency 3-4% | `4` (default), `3` (official) | estimate.ts:189,278; RunningBill.tsx:2008 |
| Public Contribution 10-30% | `10`, `30` | estimate.ts:189,370 |
| DLP 365 days / 12 months | `365`, `12` | estimate.ts:949,1035 |

**Expected:** Single `STATUTORY` constant object with execution-mode-aware config
**Actual:** Magic numbers scattered; changes require multi-file grep/replace
**Fix:** Extract constants + centralize execution mode config (Fix Prompt 2)

---

### AUDIT-003: Hardcoded Super Admin Email (5+ locations)
**Category:** rbac | **Location:** `supabase_schema.sql` (×4), `src/lib/auth.ts` (×1)

| Location | Line | Context |
|----------|------|---------|
| schema | L59 | `is_super_admin()` function |
| schema | L103 | `admin_reset_user_password` RPC |
| schema | L302 | `guard_profile_privileges` trigger |
| schema | L712 | Policy `super_admin_manages_all` |
| auth.ts | L325 | `SUPER_ADMIN_EMAIL` constant |

**Expected:** Single source of truth (env var or config table)
**Actual:** 5 independent hardcodings; changing email requires DB migration + code deploy
**Fix:** Move to `master_settings` or env var; reference everywhere (Fix Prompt 3)

---

### AUDIT-004: Execution Mode Branching Scattered (20+ occurrences)
**Category:** execution-mode | **Location:** `src/lib/estimate.ts` (15×), `src/pms/components/RunningBill.tsx` (20×), `src/pms/components/EstimateSheet.tsx`, `src/pms/components/FullEstimateBundle.tsx`

| Pattern | Count | Issue |
|---------|-------|-------|
| `executionMode === "user_committee"` | 35+ | No central config; adding new mode requires multi-file edit |
| `isUserCommittee` boolean | 20+ | Derived inline, not from config |
| Language purity (EN/NE) | 10+ | Tied to execution mode via ternary |

**Expected:** Central `EXECUTION_MODE_CONFIG` object with all mode-specific behaviors
**Actual:** Logic duplicated; violation of DRY; risk of inconsistency
**Fix:** Centralize config + create `useExecutionMode()` hook (Fix Prompt 4)

---

### AUDIT-005: DOM Dataset Coupling (Architecture Violation)
**Category:** ui | **Location:** `src/pms/components/EstimateSheet.tsx`, `src/pms/components/ProjectSidebar.tsx`

| Component | Reads From | Purpose |
|-----------|------------|---------|
| EstimateSheet | `document.body.dataset.normRates` | Live rates for smart picker |
| EstimateSheet | `document.body.dataset.normCodes` | Norm codes list |
| EstimateSheet | `document.body.dataset.executionMode` | Language mode |
| EstimateSheet | `document.body.dataset.techspecSignatures` | Signatures |
| ProjectSidebar | `document.body.dataset.pendingNormsCount` | Badge count |
| EstimateSheet | `CustomEvent("estimate-view-rate-analysis")` | Cross-tab nav |

**Expected:** Props / Context / State management
**Actual:** Side-channel via `document.body.dataset` and custom events — fragile, untestable, violates React data flow
**Fix:** Create `MasterSettingsContext` + `ProjectContext` + proper props (Fix Prompt 5)

---

## 🟡 MEDIUM FINDINGS

### AUDIT-006: Magic Spec IDs in Keyword Rules (26 rules)
**Category:** data-integrity | **Location:** `src/utils/specLookup.ts` L117-243

| Spec ID | Keywords | Count |
|---------|----------|-------|
| `DOR-3111` | dry stone, soling | 1 |
| `DOR-2600` | brick, masonry | 1 |
| `DOR-2014` | cement concrete | 1 |
| `DOR-1300` | bituminous | 1 |
| `DUDBC-11` | flooring, tile | 1 |
| `DWRI-2000-GATES` | grill, gate, truss | 1 |
| ... | ... | 26 total |

**Expected:** Enum/constants for spec IDs; keyword rules reference constants
**Actual:** Magic strings; typo in one rule breaks mapping silently
**Fix:** Extract `SPEC_ID` enum + typed keyword rules (Fix Prompt 6)

---

### AUDIT-007: Hardcoded Ward Default (7)
**Category:** data-integrity | **Location:** `src/pms/components/RunningBill.tsx:555`

```typescript
normalizeTotalWards(totalWards ?? 7)
```

**Expected:** Read from `master_settings.totalWards` (default from municipality profile)
**Actual:** Falls back to 7 if null; municipality may have different ward count
**Fix:** Remove fallback; enforce `totalWards` from master settings (Fix Prompt 7)

---

### AUDIT-008: Body Stamp for Pending Norms Count
**Category:** ui | **Location:** `src/pms/components/ProjectSidebar.tsx:104`

```typescript
document.body?.dataset.pendingNormsCount
```

**Expected:** Real-time count via Supabase subscription or context
**Actual:** DOM mutation side-channel; race conditions on load
**Fix:** Include in `ProjectContext` or `MasterSettingsContext` (covered in Fix Prompt 5)

---

## 🟢 LOW FINDINGS

### AUDIT-009: Hardcoded UI Strings
**Location:** `ProjectSidebar.tsx` ("Executive Console", "Project Management System", "Proudly Developed by Sudip Hayu")

### AUDIT-010: Financial Summary Duplication
**Location:** `FullEstimateBundle.tsx:318-326` recalculates `overheadContingencyAmount` — duplicates `computeAocTotals` logic

---

## RECOMMENDED FIX PRIORITY ORDER

| Priority | Fix | Prompt |
|----------|-----|--------|
| 1 | Define `merge_master_settings` RPC | Fix Prompt 1 |
| 2 | Extract statutory constants + execution mode config | Fix Prompt 2 |
| 3 | Single source for super admin email | Fix Prompt 3 |
| 4 | Centralize execution mode config + hook | Fix Prompt 4 |
| 5 | Replace DOM coupling with Context/Props | Fix Prompt 5 |
| 6 | Spec ID enum + typed keyword rules | Fix Prompt 6 |
| 7 | Remove ward default fallback | Fix Prompt 7 |

---

## FILES TO MODIFY (Summary)

| File | Fixes Applied |
|------|---------------|
| `supabase_schema.sql` | Add `merge_master_settings` RPC |
| `src/lib/constants.ts` | **NEW** — STATUTORY, EXECUTION_MODE_CONFIG, SUPER_ADMIN_EMAIL, SPEC_ID enum |
| `src/lib/estimate.ts` | Replace magic numbers with constants |
| `src/lib/auth.ts` | Use constant for super admin email |
| `src/lib/cloudSync.ts` | Verify RPC exists; remove deprecated fallback |
| `src/utils/specLookup.ts` | Use SPEC_ID enum |
| `src/pms/components/RunningBill.tsx` | Use constants; remove ward fallback |
| `src/pms/components/EstimateSheet.tsx` | Remove DOM dataset reads; use context |
| `src/pms/components/ProjectSidebar.tsx` | Remove body stamp; use context |
| `src/pms/components/FullEstimateBundle.tsx` | Use constants; dedupe financial calc |
| `src/pms/context/` | **NEW** — `MasterSettingsContext.tsx`, `ExecutionModeContext.tsx` |

---

## NEXT STEPS

1. Apply **Fix Prompt 1** first (RPC definition) — blocks all other master_settings writes
2. Apply **Fix Prompt 2** (constants) — foundation for all calculation fixes
3. Apply remaining prompts in order
4. Re-run audit after each fix to verify

---

*Generated by automated audit. Review each finding before applying fixes.*