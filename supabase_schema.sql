-- =====================================================================
-- Demo Cost Estimate & Rate Analysis System — Supabase Schema
-- =====================================================================
-- HOW TO RUN (one click):
--   1. Open your Supabase project → SQL Editor → New query
--   2. Paste this ENTIRE file and click Run.
--   3. Set VITE_SUPABASE_URL / VITE_SUPABASE_ANON_KEY in Vercel (or .env)
--      and redeploy. The app then syncs to the cloud automatically.
--
-- Tables created:
--   • user_profiles   — staff role + name/designation per auth user
--   • projects        — one row per project (workspace_state JSONB)
--   • master_settings — shared rates / norms / vat_overrides (JSONB)
-- Roles (user_profiles.role):
--   • super_admin    — system creator only (sudiphayu@gmail.com): full
--                      admin powers + exclusive right to assign/revoke
--                      engineer_admin; account can never be demoted,
--                      deactivated or deleted by anyone else
--   • sub_engineer   — create/edit projects, submit to Engineer
--   • engineer_admin — full admin (rates & norms) + Verify & Forward
--   • cao            — final approval (Approve Estimate / Bill)
-- =====================================================================

-- ---------------------------------------------------------------------
-- 1. Extensions & helper functions
-- ---------------------------------------------------------------------
create extension if not exists "pgcrypto";

-- Returns the app role of the currently authenticated user (or null).
create or replace function public.current_app_role()
returns text
language sql
stable
as $$
  select role from public.user_profiles where id = auth.uid();
$$;

-- True when the current user is an Engineer (Admin) OR the Super Admin.
-- (The Super Admin has full engineer_admin powers plus exclusive rights.)
create or replace function public.is_engineer_admin()
returns boolean
language sql
stable
as $$
  select coalesce(public.current_app_role() in ('engineer_admin', 'super_admin'), false);
$$;

-- True only for the Super Admin: the creator email (sudiphayu@gmail.com)
-- OR the stored 'super_admin' role.
create or replace function public.is_super_admin()
returns boolean
language sql
stable
as $$
  select coalesce(
    public.current_app_role() = 'super_admin'
    or exists (
      select 1 from public.user_profiles
      where id = auth.uid() and lower(email) = 'sudiphayu@gmail.com'
    ),
    false
  );
$$;

-- Admin Instant Password Reset (no email — bypasses Supabase's
-- 2-email/hour free rate limit). Only an ACTIVE engineer_admin may call
-- it; the function then sets the target user's password directly in
-- auth.users. Called from the app via:
--   supabase.rpc('admin_reset_user_password', { target_user_id, new_password })
create or replace function public.admin_reset_user_password(target_user_id uuid, new_password text)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_caller_role text;
  v_caller_email text;
  v_target_email text;
begin
  select role, email into v_caller_role, v_caller_email
  from public.user_profiles where id = auth.uid() and is_active = true;

  if v_caller_role is null then
    raise exception 'Only Engineer (Admin) can reset passwords';
  end if;

  -- Super Admin = creator email OR super_admin role.
  if not (v_caller_role in ('engineer_admin', 'super_admin') or lower(v_caller_email) = 'sudiphayu@gmail.com') then
    raise exception 'Only Engineer (Admin) can reset passwords';
  end if;

  if new_password is null or length(new_password) < 6 then
    raise exception 'Password must be at least 6 characters';
  end if;

  if not exists (select 1 from auth.users where id = target_user_id) then
    raise exception 'Target user not found';
  end if;

  -- An Engineer (Admin) may never reset the Super Admin's password.
  select email into v_target_email from public.user_profiles where id = target_user_id;
  if lower(coalesce(v_target_email, '')) = 'sudiphayu@gmail.com'
     and not (v_caller_role = 'super_admin' or lower(v_caller_email) = 'sudiphayu@gmail.com') then
    raise exception 'Only Super Admin can reset the Super Admin password';
  end if;

  -- pgcrypto lives in the `extensions` schema on Supabase (search_path is
  -- locked to '' above), so qualify crypt/gen_salt explicitly.
  -- Use bcrypt with cost factor 12 (stronger than default ~6)
  update auth.users
  set encrypted_password = extensions.crypt(new_password, extensions.gen_salt('bf', 12)),
      updated_at = now()
  where id = target_user_id;
end;
$$;

-- Keep updated_at fresh on every row change.
create or replace function public.touch_updated_at()
returns trigger
language plpgsql
as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

-- ---------------------------------------------------------------------
-- 2. user_profiles — staff profiles linked to Supabase Auth users
-- ---------------------------------------------------------------------
create table if not exists public.user_profiles (
  id          uuid primary key references auth.users (id) on delete cascade,
  email       text,
  role        text not null check (role in ('super_admin', 'sub_engineer', 'engineer_admin', 'cao')),
  full_name   text not null default '',
  designation text not null default '',
  is_active   boolean not null default true,
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now()
);

-- Older databases created before is_active existed: add + backfill + lock.
alter table public.user_profiles add column if not exists is_active boolean not null default true;
update public.user_profiles set is_active = true where is_active is null;
alter table public.user_profiles alter column is_active set not null;

-- Digital signature image (transparent PNG stored in the `project-media`
-- bucket at signatures/<user_id>.png, upserted so replacing a signature
-- overwrites the old file). Nullable: users without one leave the signing
-- space blank on print for a manual wet-ink signature.
ALTER TABLE public.user_profiles ADD COLUMN IF NOT EXISTS signature_url text;

comment on table public.user_profiles is
  'Staff profiles: role (super_admin | sub_engineer | engineer_admin | cao), full_name, designation.';

-- Auto-create a profile row on Email & Password signup.
-- SECURITY: role is HARDCODED to 'sub_engineer' and is_active to true —
-- auth metadata can never self-assign engineer_admin/cao. Only the
-- Engineer (Admin) changes roles later (Settings → Users / Staff Accounts).
-- (The app also upserts the profile right after sign-in, so this is a safety net.)
create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  insert into public.user_profiles (id, email, full_name, designation, role, is_active)
  values (
    new.id,
    new.email,
    coalesce(new.raw_user_meta_data ->> 'full_name', split_part(new.email, '@', 1)),
    coalesce(new.raw_user_meta_data ->> 'designation', 'Sub-Engineer / Operator'),
    'sub_engineer',
    true
  )
  on conflict (id) do nothing;
  return new;
end;
$$;

drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function public.handle_new_user();

-- ---------------------------------------------------------------------
-- 3. projects — one row per project (full workspace snapshot as JSONB)
-- ---------------------------------------------------------------------
create table if not exists public.projects (
  id              text primary key,               -- app-generated project id
  project_code    text not null default '',
  project_name    text not null default '',
  ward_location   text not null default '',
  fiscal_year     text not null default '',
  allocated_budget numeric not null default 0,
  execution_mode  text not null default 'contract'
                    check (execution_mode in ('contract', 'user_committee')),
  workflow_status text not null default 'Draft (Sub-Engineer)',
  workspace_state jsonb not null default '{}'::jsonb,  -- BOQ, measurements, IPC bills…
  signatures      jsonb not null default '{}'::jsonb,  -- prepared / checked / approved
  created_by      uuid references auth.users (id) on delete set null,
  created_at      timestamptz not null default now(),
  updated_at      timestamptz not null default now()
);

comment on table public.projects is
  'Project portfolio rows. workspace_state holds the full per-project workbook JSON.';

create index if not exists projects_updated_at_idx on public.projects (updated_at desc);
create index if not exists projects_workflow_status_idx on public.projects (workflow_status);

drop trigger if exists projects_touch_updated_at on public.projects;
create trigger projects_touch_updated_at
  before update on public.projects
  for each row execute function public.touch_updated_at();

-- ---------------------------------------------------------------------
-- 4. master_settings — shared Master Rates & Norms (single row)
--    When the Engineer (Admin) updates a rate/norm here, every
--    Sub-Engineer and CAO receives it instantly via Realtime.
-- ---------------------------------------------------------------------
create table if not exists public.master_settings (
  id            text primary key default 'global_config',
  rates         jsonb not null default '{}'::jsonb,
  norms         jsonb not null default '{}'::jsonb,
  vat_overrides jsonb not null default '{}'::jsonb,
  specifications jsonb not null default '[]'::jsonb,
  pending_norms  jsonb not null default '[]'::jsonb,
  portfolio_cms  jsonb not null default '{}'::jsonb,
  updated_by    uuid references auth.users (id) on delete set null,
  updated_at    timestamptz not null default now()
);

-- Idempotent column adds for databases created before specifications /
-- pending_norms / portfolio_cms existed (create-table-if-not-exists is
-- a no-op there). portfolio_cms holds the public portfolio website
-- content (Super Admin Website CMS) — written ONLY via the
-- merge_master_settings RPC with p_key 'portfolio_cms'.
alter table public.master_settings
  add column if not exists specifications jsonb not null default '[]'::jsonb,
  add column if not exists pending_norms  jsonb not null default '[]'::jsonb,
  add column if not exists portfolio_cms jsonb not null default '{}'::jsonb;

comment on table public.master_settings is
  'Shared master data: rates, norms (incl. custom rates/norms), vat_overrides. Single row id=''global_config''.';

insert into public.master_settings (id) values ('global_config') on conflict (id) do nothing;

drop trigger if exists master_settings_touch_updated_at on public.master_settings;
create trigger master_settings_touch_updated_at
  before update on public.master_settings
  for each row execute function public.touch_updated_at();

-- ---------------------------------------------------------------------
-- 5. Row Level Security
-- ---------------------------------------------------------------------
-- Data API grants (RLS alone is not enough — the role also needs table
-- privileges to reach the API at all).
grant select, insert, update, delete on table public.user_profiles   to authenticated, service_role;
grant select, insert, update, delete on table public.projects        to authenticated, service_role;
grant select, insert, update, delete on table public.master_settings to authenticated, service_role;

-- Admin Instant Password Reset RPC: callable by signed-in users only
-- (the function itself verifies the caller is an active engineer_admin).
-- Revoke the default PUBLIC execute first so anon cannot call it.
revoke execute on function public.admin_reset_user_password(uuid, text) from public, anon;
grant execute on function public.admin_reset_user_password(uuid, text) to authenticated;

alter table public.user_profiles   enable row level security;
alter table public.projects        enable row level security;
alter table public.master_settings enable row level security;

-- user_profiles --------------------------------------------------------
-- Everyone signed in can read the staff directory (names print on bills).
drop policy if exists "profiles readable by signed-in staff" on public.user_profiles;
create policy "profiles readable by signed-in staff"
  on public.user_profiles for select
  to authenticated
  using (true);

-- A user may insert their own profile (first sign-in bootstrap).
drop policy if exists "users can create own profile" on public.user_profiles;
drop policy if exists "users can insert own profile" on public.user_profiles;
drop policy if exists "Allow users to insert own profile" on public.user_profiles;
create policy "users can insert own profile"
  on public.user_profiles for insert
  to authenticated
  with check (auth.uid() = id);

-- A user may update their own profile (name/designation). Role and
-- is_active changes are blocked by the guard trigger below — only the
-- Engineer (Admin) may change them (defense in depth: RLS + trigger).
drop policy if exists "users can update own profile" on public.user_profiles;
create policy "users can update own profile"
  on public.user_profiles for update
  to authenticated
  using (auth.uid() = id)
  with check (auth.uid() = id);

-- Drop any legacy permissive policies from older setups (USING (true)
-- FOR ALL let ANY signed-in user update/delete ANY profile — a hole).
drop policy if exists "Allow admin update delete profiles" on public.user_profiles;

-- Guard trigger: non-admins can never change role / is_active, even on
-- their own row via a direct API call. Engineer (Admin) and the
-- service_role bypass. This is the server-side enforcement behind the
-- Admin User Management panel and the is_active login gate.
create or replace function public.guard_profile_privileges()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_caller_role text;
  v_caller_email text;
  v_caller_is_super boolean;
begin
  -- Protect Super Admin account from being demoted or deactivated by anyone
  if lower(old.email) = 'sudiphayu@gmail.com' then
    if new.role is distinct from 'super_admin' or new.is_active = false then
      raise exception 'Super Admin account cannot be demoted or deactivated';
    end if;
  end if;

  -- Allow direct SQL Editor / service_role execution when auth.uid() is NULL
  if auth.uid() is null then
    return new;
  end if;

  -- Check caller's role from user_profiles
  select role, email into v_caller_role, v_caller_email
  from public.user_profiles
  where id = auth.uid() and is_active = true;

  v_caller_is_super := (v_caller_role = 'super_admin' or lower(coalesce(v_caller_email, '')) = 'sudiphayu@gmail.com');

  -- Allow if role/is_active didn't change (user updating own name/designation)
  if new.role is not distinct from old.role and new.is_active is not distinct from old.is_active then
    return new;
  end if;

  -- Only super_admin or engineer_admin can change roles or active status
  if v_caller_role not in ('super_admin', 'engineer_admin') and not v_caller_is_super then
    raise exception 'Only Super Admin or Engineer (Admin) can change roles';
  end if;

  -- Only super_admin can assign or revoke 'super_admin' or 'engineer_admin'
  if (new.role in ('super_admin', 'engineer_admin') or old.role in ('super_admin', 'engineer_admin'))
     and not v_caller_is_super then
    raise exception 'Only Super Admin can assign or revoke Engineer (Admin) privileges';
  end if;

  return new;
end;
$$;

drop trigger if exists user_profiles_guard_privileges on public.user_profiles;
create trigger user_profiles_guard_privileges
  before update on public.user_profiles
  for each row execute function public.guard_profile_privileges();

-- Engineer (Admin) manages every profile (create staff, fix roles).
drop policy if exists "engineer admin manages all profiles" on public.user_profiles;
create policy "engineer admin manages all profiles"
  on public.user_profiles for all
  to authenticated
  using (public.is_engineer_admin())
  with check (public.is_engineer_admin());

-- projects -------------------------------------------------------------
-- All signed-in staff share the same project portfolio (office-wide).
drop policy if exists "staff can read projects" on public.projects;
create policy "staff can read projects"
  on public.projects for select
  to authenticated
  using (true);

drop policy if exists "staff can create projects" on public.projects;
create policy "staff can create projects"
  on public.projects for insert
  to authenticated
  with check (auth.uid() is not null);

drop policy if exists "staff can update projects" on public.projects;
create policy "staff can update projects"
  on public.projects for update
  to authenticated
  using (true)
  with check (auth.uid() is not null);

drop policy if exists "engineer admin can delete projects" on public.projects;
create policy "engineer admin can delete projects"
  on public.projects for delete
  to authenticated
  using (public.is_engineer_admin());

-- master_settings ------------------------------------------------------
-- Everyone signed in reads the shared rates/norms instantly…
drop policy if exists "staff can read master settings" on public.master_settings;
create policy "staff can read master settings"
  on public.master_settings for select
  to authenticated
  using (true);

-- Public visitors on `/` read portfolio_cms (the public portfolio
-- website content) — SELECT only; UPDATE stays restricted below
-- (engineer_admin via RLS, portfolio_cms writes additionally require
-- Super Admin inside the merge RPC AND in the guard trigger below).
grant select on table public.master_settings to anon;
drop policy if exists "Public read master_settings" on public.master_settings;
create policy "Public read master_settings"
  on public.master_settings for select
  to anon
  using (true);

-- …but only the Engineer (Admin) may change them.
drop policy if exists "engineer admin can update master settings" on public.master_settings;
create policy "engineer admin can update master settings"
  on public.master_settings for update
  to authenticated
  using (public.is_engineer_admin())
  with check (public.is_engineer_admin());

drop policy if exists "engineer admin can insert master settings" on public.master_settings;
create policy "engineer admin can insert master settings"
  on public.master_settings for insert
  to authenticated
  with check (public.is_engineer_admin());

-- portfolio_cms (public portfolio website content) is Super Admin ONLY.
-- The merge RPC enforces this, but the engineer_admin UPDATE policy above
-- would otherwise let an engineer_admin change portfolio_cms via a direct
-- UPDATE — this BEFORE UPDATE trigger closes that bypass at the column
-- level. It only fires when the portfolio_cms value actually changes, so
-- ordinary PMS master-data writes (rates / norms / specs / …) are unaffected.
create or replace function public.guard_portfolio_cms_write()
returns trigger
language plpgsql
security definer
set search_path to 'pg_catalog', 'public', 'auth'
as $function$
begin
  if new.portfolio_cms is distinct from old.portfolio_cms
     and not public.is_super_admin() then
    raise exception 'Unauthorized: Super Admin required to edit website content' using errcode = '42501';
  end if;
  return new;
end;
$function$;

drop trigger if exists master_settings_guard_portfolio_cms on public.master_settings;
create trigger master_settings_guard_portfolio_cms
  before update on public.master_settings
  for each row execute function public.guard_portfolio_cms_write();

-- ---------------------------------------------------------------------
-- Custom Norm Proposal & Admin Verification (pending_norms)
-- Proposed norms live in master_settings.norms.pending_norms (separate
-- JSONB key) so live norms/rates are never polluted before approval.
-- All writes go through SECURITY DEFINER RPCs that merge with the live
-- row via JSONB `||` / `jsonb_set` — existing norms, rates,
-- vat_overrides, letterhead, totalWards and municipality are NEVER
-- overwritten by a proposal/approval.
-- ---------------------------------------------------------------------
create or replace function public.propose_pending_norm(p_norm jsonb)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_role text;
  v_norm jsonb;
begin
  select role into v_role from public.user_profiles where id = auth.uid();
  if v_role is distinct from 'sub_engineer' then
    raise exception 'Only Sub-Engineer can propose norms';
  end if;
  if p_norm is null or coalesce(p_norm ->> 'id', '') = '' then
    raise exception 'Proposed norm id is required';
  end if;
  if coalesce(p_norm ->> 'description', '') = '' then
    raise exception 'Proposed norm description is required';
  end if;

  v_norm := jsonb_build_object(
    'id', p_norm ->> 'id',
    'norm_code', coalesce(p_norm ->> 'norm_code', ''),
    'category', coalesce(p_norm ->> 'category', 'Custom'),
    'description', p_norm ->> 'description',
    'unit', coalesce(p_norm ->> 'unit', ''),
    'base_quantity', coalesce((p_norm ->> 'base_quantity')::numeric, 1),
    'manpower', coalesce(p_norm -> 'manpower', '[]'::jsonb),
    'materials', coalesce(p_norm -> 'materials', '[]'::jsonb),
    'equipment', coalesce(p_norm -> 'equipment', '[]'::jsonb),
    'proposed_by', jsonb_build_object(
      'id', auth.uid()::text,
      'full_name', coalesce((select full_name from public.user_profiles where id = auth.uid()), '')
    ),
    'proposed_at', coalesce(p_norm ->> 'proposed_at', to_char(now() at time zone 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS"Z"')),
    'status', 'pending'
  );

  update public.master_settings
  set norms = jsonb_set(
        coalesce(norms, '{}'::jsonb),
        array['pending_norms'],
        coalesce(norms -> 'pending_norms', '[]'::jsonb) || jsonb_build_array(v_norm),
        true
      ),
      updated_by = auth.uid()
  where id = 'global_config';

  if not found then
    insert into public.master_settings (id, norms, updated_by)
    values ('global_config', jsonb_build_object('pending_norms', jsonb_build_array(v_norm)), auth.uid());
  end if;
end;
$$;

create or replace function public.approve_pending_norm(p_norm jsonb)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_norm jsonb;
  v_pending jsonb;
  v_live jsonb;
  v_resources jsonb := '{}'::jsonb;
  v_item jsonb;
  v_base numeric;
  v_code text;
  v_desc text;
  v_category text;
  v_unit text;
  v_source text;
  v_authority text;
  v_sheet int;
begin
  if not public.is_engineer_admin() then
    raise exception 'Only Engineer (Admin) can approve norms';
  end if;
  if p_norm is null or coalesce(p_norm ->> 'id', '') = '' then
    raise exception 'Pending norm id is required';
  end if;

  select coalesce(norms -> 'pending_norms', '[]'::jsonb) into v_pending from public.master_settings where id = 'global_config';
  select elem into v_norm
  from jsonb_array_elements(coalesce(v_pending, '[]'::jsonb)) elem
  where elem ->> 'id' = (p_norm ->> 'id')
  limit 1;
  if v_norm is null then
    raise exception 'Pending norm not found';
  end if;
  if coalesce(v_norm ->> 'status', 'pending') <> 'pending' then
    raise exception 'Pending norm is not awaiting verification';
  end if;

  v_code := coalesce(nullif(p_norm ->> 'norm_code', ''), v_norm ->> 'norm_code', '');
  v_desc := coalesce(nullif(p_norm ->> 'description', ''), v_norm ->> 'description', '');
  v_category := coalesce(nullif(p_norm ->> 'category', ''), v_norm ->> 'category', 'Custom');
  v_unit := coalesce(nullif(p_norm ->> 'unit', ''), v_norm ->> 'unit', '');
  v_base := coalesce((p_norm ->> 'base_quantity')::numeric, (v_norm ->> 'base_quantity')::numeric, 1);
  if v_base is null or v_base <= 0 then v_base := 1; end if;

  v_source := case v_category when 'DWRI' then 'DWRI 2081' when 'DOR' then 'DOR 2075' when 'DUDBC' then 'DUDBC' else 'CUSTOM' end;
  v_authority := case v_category when 'DWRI' then 'DWRI' when 'DOR' then 'DOR' when 'DUDBC' then 'DUDBC' else 'CUSTOM' end;
  v_sheet := case when v_category = 'DOR' then 2 else 1 end;

  for v_item in
    select elem from jsonb_array_elements(
      coalesce(p_norm -> 'manpower', v_norm -> 'manpower', '[]'::jsonb)
      || coalesce(p_norm -> 'materials', v_norm -> 'materials', '[]'::jsonb)
      || coalesce(p_norm -> 'equipment', v_norm -> 'equipment', '[]'::jsonb)
    ) elem
  loop
    if coalesce(v_item ->> 'resourceCode', '') <> '' then
      v_resources := v_resources || jsonb_build_object(
        v_item ->> 'resourceCode',
        coalesce((v_item ->> 'coefficient')::numeric, 0) / v_base
      );
    end if;
  end loop;

  v_live := jsonb_build_object(
    'id', p_norm ->> 'id',
    'sheet', v_sheet,
    'desc', case when v_code <> '' then 'Norms ' || v_code || ' — ' || v_desc else v_desc end,
    'unit', v_unit,
    'resources', v_resources,
    'normRefCode', nullif(v_code, ''),
    'category', v_category,
    'descriptionEn', v_desc,
    'nameEn', v_desc,
    'baseQuantity', v_base,
    'outputUnit', v_unit,
    'source', v_source,
    'authority', v_authority,
    'section', nullif(v_code, '')
  );

  update public.master_settings
  set norms = jsonb_set(
        jsonb_set(
          coalesce(norms, '{}'::jsonb),
          array['norms'],
          (select coalesce(jsonb_agg(elem) filter (where lower(elem ->> 'desc') <> lower(v_live ->> 'desc')), '[]'::jsonb)
             || jsonb_build_array(v_live)
             from jsonb_array_elements(coalesce(norms -> 'norms', norms -> 'items', '[]'::jsonb)) elem),
          true
        ),
        array['pending_norms'],
        (select coalesce(jsonb_agg(elem), '[]'::jsonb)
           from jsonb_array_elements(coalesce(norms -> 'pending_norms', '[]'::jsonb)) elem
          where elem ->> 'id' <> (p_norm ->> 'id')),
        true
      ),
      updated_by = auth.uid()
  where id = 'global_config';
end;
$$;

create or replace function public.reject_pending_norm(p_norm_id text, p_remark text default null)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_pending jsonb;
  v_norm jsonb;
  v_updated jsonb;
  v_rejected jsonb;
begin
  if not public.is_engineer_admin() then
    raise exception 'Only Engineer (Admin) can reject norms';
  end if;
  if coalesce(p_norm_id, '') = '' then
    raise exception 'Pending norm id is required';
  end if;

  select coalesce(norms -> 'pending_norms', '[]'::jsonb) into v_pending from public.master_settings where id = 'global_config';
  select elem into v_norm
  from jsonb_array_elements(coalesce(v_pending, '[]'::jsonb)) elem
  where elem ->> 'id' = p_norm_id
  limit 1;
  if v_norm is null then
    raise exception 'Pending norm not found';
  end if;

  v_rejected := v_norm || jsonb_build_object(
    'status', 'rejected',
    'rejection_remark', nullif(trim(coalesce(p_remark, '')), ''),
    'rejected_by', jsonb_build_object(
      'id', auth.uid()::text,
      'full_name', coalesce((select full_name from public.user_profiles where id = auth.uid()), '')
    ),
    'rejected_at', to_char(now() at time zone 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS"Z"')
  );

  select coalesce(jsonb_agg(
    case when elem ->> 'id' = p_norm_id then v_rejected else elem end
    order by ordinality
  ), '[]'::jsonb)
  into v_updated
  from jsonb_array_elements(coalesce(v_pending, '[]'::jsonb)) with ordinality as t(elem, ordinality);

  update public.master_settings
  set norms = jsonb_set(coalesce(norms, '{}'::jsonb), array['pending_norms'], v_updated, true),
      updated_by = auth.uid()
  where id = 'global_config';
end;
$$;

revoke execute on function public.propose_pending_norm(jsonb) from public, anon;
revoke execute on function public.approve_pending_norm(jsonb) from public, anon;
revoke execute on function public.reject_pending_norm(text, text) from public, anon;
grant execute on function public.propose_pending_norm(jsonb) to authenticated;
grant execute on function public.approve_pending_norm(jsonb) to authenticated;
grant execute on function public.reject_pending_norm(text, text) to authenticated;

-- ---------------------------------------------------------------------
-- merge_master_settings — atomic single-key merge for master_settings
-- Called by src/lib/cloudSync.ts (pushMasterSettingsPatch,
-- saveMasterSpecifications, pushDorEquipmentInputs, spec-link patches).
-- SECURITY DEFINER with an explicit active-engineer_admin check inside
-- (RLS is bypassed by the definer, so the check MUST live here).
-- Object keys shallow-merge (||) into the live column so a section save
-- can never drop keys written by another flow; array keys replace, but
-- an empty array never erases a non-empty library. letterhead /
-- municipality are nested inside the norms JSONB (no such columns);
-- pending_norms is mirrored into both the column and norms.pending_norms.
-- ---------------------------------------------------------------------
create or replace function public.merge_master_settings(p_key text, p_value jsonb)
returns jsonb
language plpgsql
security definer
set search_path = pg_catalog, public, auth
as $$
declare
  v_updated jsonb;
  v_json_type text;
  v_nested text;
begin
  if p_key is null or p_key not in ('specifications', 'pending_norms', 'rates', 'norms', 'vat_overrides', 'letterhead', 'municipality', 'portfolio_cms') then
    raise exception 'Invalid master settings key';
  end if;
  if p_value is null or p_value = 'null'::jsonb then
    raise exception 'Settings payload cannot be NULL';
  end if;
  if auth.uid() is null or not exists (
    select 1 from public.user_profiles
    where id = auth.uid() and role in ('engineer_admin', 'super_admin') and is_active = true
  ) then
    raise exception 'Unauthorized: Active engineer_admin required' using errcode = '42501';
  end if;
  -- portfolio_cms (public portfolio website content) is Super Admin ONLY:
  -- the creator email (sudiphayu@gmail.com) OR the stored super_admin role.
  if p_key = 'portfolio_cms' and not public.is_super_admin() then
    raise exception 'Unauthorized: Super Admin required to edit website content' using errcode = '42501';
  end if;

  v_json_type := jsonb_typeof(p_value);
  if p_key in ('specifications', 'pending_norms') then
    if v_json_type <> 'array' then
      raise exception '% must be a JSON array', p_key;
    end if;
  elsif v_json_type <> 'object' then
    raise exception '% must be a JSON object', p_key;
  end if;

  if p_key in ('letterhead', 'municipality') then
    v_nested := p_key;
    execute format(
      'UPDATE public.master_settings AS ms SET norms = CASE WHEN jsonb_typeof($1) = ''object'' THEN COALESCE(ms.norms, ''{}''::jsonb) || jsonb_build_object(%1$L, $1) ELSE ms.norms END WHERE ms.id = ''global_config'' RETURNING to_jsonb(ms)',
      v_nested
    ) into v_updated using p_value;
  elsif p_key = 'pending_norms' then
    execute 'UPDATE public.master_settings AS ms SET norms = jsonb_set(COALESCE(ms.norms, ''{}''::jsonb), ARRAY[''pending_norms''], CASE WHEN $1 = ''[]''::jsonb AND COALESCE(ms.norms -> ''pending_norms'', ''[]''::jsonb) <> ''[]''::jsonb THEN ms.norms -> ''pending_norms'' ELSE $1 END, true), pending_norms = CASE WHEN $1 = ''[]''::jsonb AND COALESCE(ms.norms -> ''pending_norms'', ''[]''::jsonb) <> ''[]''::jsonb THEN ms.pending_norms ELSE $1 END WHERE ms.id = ''global_config'' RETURNING to_jsonb(ms)' into v_updated using p_value;
  else
    execute format(
      'UPDATE public.master_settings AS ms SET %1$I = CASE WHEN jsonb_typeof($1) = ''object'' THEN COALESCE(ms.%1$I, ''{}''::jsonb) || $1 WHEN jsonb_typeof($1) = ''array'' THEN CASE WHEN $1 = ''[]''::jsonb AND COALESCE(ms.%1$I, ''[]''::jsonb) <> ''[]''::jsonb THEN ms.%1$I ELSE $1 END END WHERE ms.id = ''global_config'' RETURNING to_jsonb(ms)',
      p_key
    ) into v_updated using p_value;
  end if;

  if v_updated is null then
    raise exception 'Global master configuration not found';
  end if;
  return v_updated;
end;
$$;

revoke execute on function public.merge_master_settings(text, jsonb) from public, anon;
grant execute on function public.merge_master_settings(text, jsonb) to authenticated;

-- ---------------------------------------------------------------------
-- audit_log — optional trail for master_settings merges (created in
-- the live DB; the RPC above does not depend on it). RLS on, readable
-- by engineer admins only; service_role has full access.
-- ---------------------------------------------------------------------
create table if not exists public.audit_log (
  id bigserial primary key,
  table_name text not null,
  record_id text not null,
  action text not null,
  changed_fields text[],
  old_values jsonb,
  new_values jsonb,
  created_at timestamptz default now()
);

grant select, insert, update, delete on table public.audit_log to service_role;
grant select on table public.audit_log to authenticated;

alter table public.audit_log enable row level security;

drop policy if exists "engineer admin can read audit log" on public.audit_log;
create policy "engineer admin can read audit log"
  on public.audit_log for select
  to authenticated
  using (public.is_engineer_admin());

create index if not exists idx_audit_log_table_record on public.audit_log (table_name, record_id);
create index if not exists idx_audit_log_created on public.audit_log (created_at desc);

-- ---------------------------------------------------------------------
-- 6. Realtime — broadcast project & master-data changes to all clients
-- ---------------------------------------------------------------------
do $$
begin
  if not exists (
    select 1 from pg_publication_tables
    where pubname = 'supabase_realtime'
      and schemaname = 'public'
      and tablename = 'projects'
  ) then
    alter publication supabase_realtime add table public.projects;
  end if;

  if not exists (
    select 1 from pg_publication_tables
    where pubname = 'supabase_realtime'
      and schemaname = 'public'
      and tablename = 'master_settings'
  ) then
    alter publication supabase_realtime add table public.master_settings;
  end if;

  if not exists (
    select 1 from pg_publication_tables
    where pubname = 'supabase_realtime'
      and schemaname = 'public'
      and tablename = 'user_profiles'
  ) then
    alter publication supabase_realtime add table public.user_profiles;
  end if;
end $$;

-- Full row images so DELETE events carry the row id to every client.
alter table public.projects        replica identity full;
alter table public.master_settings replica identity full;
alter table public.user_profiles   replica identity full;

-- ---------------------------------------------------------------------
-- 7. Storage — `project-media` bucket (progress photos + letterhead logos)
--    The app compresses images client-side (compressImage) and uploads
--    here; only the public URL is stored. Public read + authenticated
--    write. Safe to re-run (idempotent).
-- ---------------------------------------------------------------------
insert into storage.buckets (id, name, public)
values ('project-media', 'project-media', true)
on conflict (id) do nothing;

drop policy if exists "project-media public read" on storage.objects;
create policy "project-media public read"
  on storage.objects for select
  to public
  using (bucket_id = 'project-media');

drop policy if exists "project-media authenticated insert" on storage.objects;
create policy "project-media authenticated insert"
  on storage.objects for insert
  to authenticated
  with check (bucket_id = 'project-media');

drop policy if exists "project-media authenticated update" on storage.objects;
create policy "project-media authenticated update"
  on storage.objects for update
  to authenticated
  using (bucket_id = 'project-media')
  with check (bucket_id = 'project-media');

drop policy if exists "project-media authenticated delete" on storage.objects;
create policy "project-media authenticated delete"
  on storage.objects for delete
  to authenticated
  using (bucket_id = 'project-media');

-- =====================================================================
-- OPTIONAL: seed the first Engineer (Admin) account
-- =====================================================================
-- 1) Supabase Dashboard → Authentication → Users → Add user
--    (email + password, "Auto Confirm User" ON).
-- 2) Run ONE of the statements below with that user's email:
--
--    update public.user_profiles
--       set role = 'super_admin', full_name = 'Sudip Hayu', designation = 'System Creator & Super Admin'
--     where email = 'sudiphayu@gmail.com';
--
--    update public.user_profiles
--       set role = 'engineer_admin', full_name = 'Engineer', designation = 'Engineer (6th/7th Level)'
--     where email = 'engineer@demo.gov.np';
--
--    update public.user_profiles
--       set role = 'cao', full_name = 'Chief Administrative Officer', designation = 'Chief Administrative Officer (CAO)'
--     where email = 'cao@demo.gov.np';
--
--    update public.user_profiles
--       set role = 'sub_engineer', full_name = 'Sub-Engineer', designation = 'Sub-Engineer (5th Level)'
--     where email = 'subeng@demo.gov.np';
--
-- After that, the Engineer (Admin) can create further staff accounts
-- directly from the app: Settings → Staff Accounts (Supabase).
-- =====================================================================
