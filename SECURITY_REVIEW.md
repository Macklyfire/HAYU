# Security Review Report

**Application:** Municipal Project Management System (PMS) + Thekka Sathi Pro  
**Date:** 2025-12-16  
**Reviewer:** Security Expert

---

## Executive Summary

The application uses **Supabase** as its backend with a well-structured Row Level Security (RLS) model. The codebase follows good security practices overall:
- Supabase **publishable (anon) key** used client-side (correct)
- **Service role key** only used in Edge Functions (server-side)
- RLS policies enforce per-user data isolation
- Server-side validation in SECURITY DEFINER functions
- No hardcoded private secrets found in client code

However, several vulnerabilities exist that could lead to data exposure or unauthorized access.

---

## Findings

<dyad-security-finding title="Public Read Access to keep_alive Table Without API Grants" level="medium">
**What**: The `keep_alive` table has a public SELECT policy (`"Allow public read"`) but **no GRANT SELECT to `anon` or `authenticated` roles**. The table contains only `id` (integer) and `status` (text) columns, likely used for health checks.

**Risk**: While the table contains no sensitive data, the missing grant means the API will return "permission denied for table keep_alive" before RLS is even evaluated. This could break health check endpoints or monitoring. The public policy is ineffective without the grant.

**Potential Solutions**:
1. Add the missing grant: `GRANT SELECT ON TABLE public.keep_alive TO anon, authenticated;`
2. If the table is truly public-read, also grant to `service_role` for admin operations

**Relevant Files**: `supabase_schema.sql` (table definition missing grants), database migration needed
</dyad-security-finding>

<dyad-security-finding title="Overly Permissive 'ALL' Policies Using Public Role on contractor_profiles" level="high">
**What**: The `contractor_profiles` table has a policy named `"Contractors manage own profile"` with `roles: "{public}"` and `cmd: "ALL"`. This policy allows **both authenticated AND anonymous (anon) users** to perform ALL operations (SELECT, INSERT, UPDATE, DELETE) on rows where `auth.uid() = user_id` OR the JWT email is `sudiphayu@gmail.com`.

**Risk**: 
- The `public` role includes `anon` (unauthenticated users). While the `qual` condition checks `auth.uid() = user_id` (which is null for anon), the policy structure is confusing and could be exploited if RLS logic changes.
- More critically, the policy uses `auth.jwt() ->> 'email'` which reads from the JWT claim. If an attacker can forge a JWT with the super admin email, they could bypass the `user_id` check. Supabase JWTs are signed, but relying on email claim for authorization is less secure than using `auth.uid()`.
- The `ALL` command with `public` role is a code smell - it should be restricted to `authenticated` role with explicit commands.

**Potential Solutions**:
1. Change `roles: "{public}"` to `roles: "{authenticated}"` 
2. Split into separate SELECT/INSERT/UPDATE/DELETE policies (as already done for other tables)
3. Remove the email-based check from the policy; rely on the existing super_admin SELECT/UPDATE policies
4. The existing policies `"Contractors can read own profile"`, `"Contractors can insert own profile"`, `"Contractors can update own profile"` already cover the needed permissions with `authenticated` role

**Relevant Files**: Database RLS policies (see `pg_policies` query output), `supabase_schema.sql` should be updated
</dyad-security-finding>

<dyad-security-finding title="Overly Permissive 'ALL' Policies Using Public Role on contractor_tenders" level="high">
**What**: The `contractor_tenders` table has a policy `"Contractors manage own tenders"` with `roles: "{public}"` and `cmd: "ALL"`. The policy qualifies access via a subquery joining `contractor_profiles` where `cp.user_id = auth.uid()` OR JWT email is super admin.

**Risk**: Same as above - `public` role includes `anon`. The subquery could be bypassed if RLS on `contractor_profiles` is misconfigured. An unauthenticated user could potentially access tender data if the join condition evaluates unexpectedly.

**Potential Solutions**:
1. Change `roles: "{public}"` to `roles: "{authenticated}"`
2. Split into explicit SELECT/INSERT/UPDATE/DELETE policies
3. Remove the email-based check; rely on the dedicated super_admin policies

**Relevant Files**: Database RLS policies, `supabase_schema.sql`
</dyad-security-finding>

<dyad-security-finding title="Duplicate/Conflicting RLS Policies on contractor_profiles" level="medium">
**What**: The `contractor_profiles` table has **7 policies** including:
- 3 granular policies (SELECT, INSERT, UPDATE) for `authenticated` role with `auth.uid() = user_id`
- 2 super_admin policies (SELECT, UPDATE) 
- 2 email-based policies (`profiles_select_superadmin`, `profiles_update_superadmin`)
- 1 overly broad `public` ALL policy

**Risk**: Policy evaluation order is not guaranteed. Multiple overlapping policies create confusion and increase attack surface. The email-based policies duplicate super_admin functionality but use a weaker check (JWT email claim vs role lookup).

**Potential Solutions**:
1. Remove the `"Contractors manage own profile"` (public ALL) policy entirely
2. Remove `profiles_select_superadmin` and `profiles_update_superadmin` - the `"Super admin can read/update all profiles"` policies already handle this via `is_super_admin()` function
3. Keep only: 3 granular authenticated policies + 2 super_admin policies

**Relevant Files**: Database RLS policies, `supabase_schema.sql`
</dyad-security-finding>

<dyad-security-finding title="Edge Function: Missing JWT Verification for Super Admin Check" level="medium">
**What**: In `supabase/functions/daily-expiry-reminders/index.ts`, the `isAuthorized` function verifies the caller by checking if the JWT token matches the service role key OR if the JWT's user email is `sudiphayu@gmail.com`. It uses `supabaseAdmin.auth.getUser(token)` which validates the JWT signature, but **does not verify the user's role in `user_profiles` table**.

**Risk**: If a user account with email `sudiphayu@gmail.com` is created (e.g., via self-signup before the real admin claims it), they could invoke this Edge Function. The function sends emails to all contractors and the admin - this could be abused for spam or information gathering.

**Potential Solutions**:
1. After `getUser()`, also query `user_profiles` to verify the user has `role = 'super_admin'` or `is_active = true`
2. Use the existing `is_super_admin()` database function via RPC for consistent authorization
3. Consider using a dedicated secret token for GitHub Actions cron instead of service role key

**Relevant Files**: `supabase/functions/daily-expiry-reminders/index.ts` (lines 140-160)
</dyad-security-finding>

<dyad-security-finding title="Admin Password Reset RPC Uses bcrypt (Weak Hash)" level="medium">
**What**: The `admin_reset_user_password` function in `supabase_schema.sql` uses `extensions.crypt(new_password, extensions.gen_salt('bf'))` which is **bcrypt**. While bcrypt is acceptable, Supabase Auth normally uses more modern hashing (scrypt/argon2). The function bypasses Supabase's built-in password handling.

**Risk**: 
- bcrypt with default cost factor may be weaker than Supabase's default
- Manual password handling bypasses Supabase's security features (breach detection, rate limiting, etc.)
- The function requires `engineer_admin` role but could be called by compromised admin account

**Potential Solutions**:
1. Use Supabase Admin API (`supabase.auth.admin.updateUserById`) from an Edge Function instead of direct SQL
2. If keeping SQL function, ensure cost factor is explicitly set: `gen_salt('bf', 12)` or higher
3. Add audit logging for password resets

**Relevant Files**: `supabase_schema.sql` (lines 72-125)
</dyad-security-finding>

<dyad-security-finding title="Client-Side Role Checks Can Be Bypassed (Defense in Depth Needed)" level="low">
**What**: The frontend uses `isSuperAdminEmail()`, `isAdminProfile()`, `isSuperAdminProfile()` from `src/lib/auth.ts` for UI gating (showing/hiding admin panels). These checks rely on email or role from `user_profiles` which comes from Supabase.

**Risk**: A malicious user could modify localStorage/React state to see admin UI elements. However, **all write operations go through RLS and SECURITY DEFINER RPCs which enforce server-side checks**, so this is only a UI information leak, not a data breach.

**Potential Solutions**:
1. Current architecture is acceptable since server-side enforcement is solid
2. Consider adding a `user_metadata` claim for role during login for faster client checks
3. No code changes required - this is a defense-in-depth observation

**Relevant Files**: `src/lib/auth.ts`, `src/thekka-sathi/ProAuth.tsx`, `src/portfolio/portfolioCms.ts`
</dyad-security-finding>

<dyad-security-finding title="Portfolio CMS: Public Read of master_settings Includes All Columns" level="low">
**What**: The `master_settings` table grants `SELECT` to `anon` and has a public read policy. This exposes **all columns** (rates, norms, vat_overrides, specifications, pending_norms, portfolio_cms) to unauthenticated visitors.

**Risk**: 
- Master rates/norms/specifications are business data - may be considered proprietary
- `pending_norms` contains unapproved proposals from sub-engineers
- `portfolio_cms` is intended for public website, but other columns are not

**Potential Solutions**:
1. Create a view or separate table for public portfolio content only
2. Or add a policy restricting anon to only `portfolio_cms` column (PostgreSQL column-level security)
3. Current risk is low since rates/norms are not highly sensitive, but consider for compliance

**Relevant Files**: `supabase_schema.sql` (grants and policies for master_settings)
</dyad-security-finding>

<dyad-security-finding title="No Rate Limiting on Auth Endpoints (Supabase Default Only)" level="low">
**What**: The application relies on Supabase's built-in rate limiting for auth (2 emails/hour for password reset). No additional application-level rate limiting on login, registration, or password reset.

**Risk**: Brute-force attacks on passwords, enumeration of valid emails via timing attacks on signup/login.

**Potential Solutions**:
1. Supabase has built-in protections (rate limits, CAPTCHA options)
2. Consider enabling "Protect against brute force" in Supabase Auth settings
3. Add Cloudflare Turnstile (already used in PMS login) to Thekka Sathi auth
4. Monitor Supabase auth logs for anomalies

**Relevant Files**: `src/lib/cloudSync.ts` (password reset), `src/thekka-sathi/ProAuth.tsx`
</dyad-security-finding>

---

## Positive Security Observations

| Area | Implementation |
|------|----------------|
| **Supabase Client** | Uses publishable anon key only; service role key never in client code |
| **Edge Functions** | Service role key used only server-side; proper CORS headers |
| **RLS** | Enabled on all tables; per-user isolation via `auth.uid() = user_id` |
| **Server-Side Auth** | SECURITY DEFINER functions verify caller role before mutations |
| **Super Admin Protection** | `guard_profile_privileges` trigger prevents demotion/deactivation |
| **Password Reset** | Admin reset bypasses email rate limit but requires engineer_admin role |
| **File Uploads** | Storage policies restrict to authenticated users; public read only for `project-media` |
| **Audit Trail** | `audit_log` table with RLS for engineer_admin only |
| **Realtime** | Full row replica identity for DELETE events |

---

## Recommended Action Items (Priority Order)

1. **HIGH**: Fix `contractor_profiles` and `contractor_tenders` RLS policies - remove `public` role from `ALL` policies, use `authenticated` role with explicit commands
2. **HIGH**: Remove duplicate/conflicting policies on `contractor_profiles`
3. **MEDIUM**: Add `GRANT SELECT ON keep_alive TO anon, authenticated;`
4. **MEDIUM**: Enhance Edge Function authorization to verify `user_profiles` role
5. **MEDIUM**: Update `admin_reset_user_password` to use higher bcrypt cost or Supabase Admin API
6. **LOW**: Consider column-level security for `master_settings` public read
7. **LOW**: Enable additional Supabase Auth protections (brute force, CAPTCHA)

---

## Database Migration for Fixes

```sql
-- 1. Fix keep_alive grants
GRANT SELECT ON TABLE public.keep_alive TO anon, authenticated;

-- 2. Remove overly permissive policies
DROP POLICY IF EXISTS "Contractors manage own profile" ON public.contractor_profiles;
DROP POLICY IF EXISTS "Contractors manage own tenders" ON public.contractor_tenders;
DROP POLICY IF EXISTS "profiles_select_superadmin" ON public.contractor_profiles;
DROP POLICY IF EXISTS "profiles_update_superadmin" ON public.contractor_profiles;

-- 3. Ensure granular policies exist (they already do per audit)
-- contractor_profiles: "Contractors can read/insert/update own profile" (authenticated)
-- contractor_tenders: "Contractors can read/insert/update/delete own tenders" (authenticated)
-- Super admin policies already exist for both tables
```

---

## Conclusion

The application has a **solid security foundation** with proper use of Supabase RLS, server-side authorization, and separation of client/server secrets. The primary risks are **misconfigured RLS policies** using the `public` role unnecessarily, which could theoretically be exploited if Supabase's internal handling changes. These are straightforward to fix with a database migration.

No critical vulnerabilities (data breach, authentication bypass, or secret exposure) were found in the client-side code or Edge Functions.