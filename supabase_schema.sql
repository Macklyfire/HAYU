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
--   • super_admin    — explicitly provisioned administrator: full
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
begin;

create extension if not exists "pgcrypto" with schema extensions;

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
  is_active   boolean not null default false,
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now()
);

alter table public.user_profiles
  add column if not exists is_active boolean not null default false,
  add column if not exists municipal_staff boolean not null default false,
  add column if not exists signature_url text;
alter table public.user_profiles alter column is_active set default false;

-- Caller identity comes from Auth; staff membership and roles can only be set by trusted administration.
create or replace function public.current_app_role()
returns text language sql stable security definer set search_path = ''
as $$
  select role from public.user_profiles where id = auth.uid() and is_active;
$$;

create or replace function public.is_super_admin()
returns boolean language sql stable set search_path = ''
as $$ select coalesce(public.current_app_role() = 'super_admin', false); $$;

create or replace function public.is_municipal_staff()
returns boolean language sql stable security definer set search_path = ''
as $$
  select exists (
    select 1 from public.user_profiles
    where id = auth.uid() and is_active and (municipal_staff or role = 'super_admin')
  );
$$;

create or replace function public.is_engineer_admin()
returns boolean language sql stable set search_path = ''
as $$
  select public.is_municipal_staff() and coalesce(public.current_app_role() in ('engineer_admin', 'super_admin'), false);
$$;

revoke execute on function public.current_app_role(), public.is_super_admin(), public.is_municipal_staff(), public.is_engineer_admin() from public, anon;
grant execute on function public.current_app_role(), public.is_super_admin(), public.is_municipal_staff(), public.is_engineer_admin() to authenticated, service_role;

create or replace function public.admin_reset_user_password(target_user_id uuid, new_password text)
returns void language plpgsql security definer set search_path = ''
as $$
begin
  if not public.is_engineer_admin() then
    raise exception 'Active municipal Engineer Admin required' using errcode = '42501';
  end if;
  if not exists (
    select 1 from public.user_profiles
    where id = target_user_id and (municipal_staff or role = 'super_admin')
      and (public.is_super_admin() or role not in ('super_admin', 'engineer_admin'))
  ) then
    raise exception 'Not authorized to reset this account' using errcode = '42501';
  end if;
  if new_password is null or length(new_password) < 6 or octet_length(new_password) > 72 then
    raise exception 'Password must contain at least 6 characters and at most 72 bytes';
  end if;
  update auth.users
  set encrypted_password = extensions.crypt(new_password, extensions.gen_salt('bf', 12)), updated_at = now()
  where id = target_user_id;
end;
$$;

-- Signup creates a pending profile only. Never trust auth user metadata for privileges.
create or replace function public.handle_new_user()
returns trigger language plpgsql security definer set search_path = ''
as $$
begin
  insert into public.user_profiles (id, email, full_name, designation, role, is_active, municipal_staff)
  values (new.id, new.email,
    coalesce(new.raw_user_meta_data ->> 'full_name', split_part(coalesce(new.email, ''), '@', 1)),
    coalesce(new.raw_user_meta_data ->> 'designation', ''), 'sub_engineer', false, false)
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

alter table public.projects add column if not exists updated_by uuid references auth.users(id) on delete set null;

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
revoke all on public.user_profiles from public, anon, authenticated;
grant select, delete on public.user_profiles to authenticated;
grant update (full_name, designation, role, is_active, municipal_staff, signature_url) on public.user_profiles to authenticated;
grant select, insert, update, delete on public.user_profiles to service_role;
revoke all on public.projects, public.master_settings from public, anon;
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

-- Staff directory is office-wide; non-staff can see only their own profile.
drop policy if exists "profiles readable by signed-in staff" on public.user_profiles;
drop policy if exists "profile read boundary" on public.user_profiles;
create policy "profile read boundary" on public.user_profiles as restrictive for select to authenticated
  using (id = auth.uid() or public.is_municipal_staff());
create policy "profiles readable by signed-in staff" on public.user_profiles for select to authenticated
  using (id = auth.uid() or public.is_municipal_staff());

drop policy if exists "users can create own profile" on public.user_profiles;
drop policy if exists "users can insert own profile" on public.user_profiles;
drop policy if exists "Allow users to insert own profile" on public.user_profiles;
drop policy if exists "Allow admin update delete profiles" on public.user_profiles;
drop policy if exists "engineer admin manages all profiles" on public.user_profiles;
drop policy if exists "users can update own profile" on public.user_profiles;
create policy "users can update own profile" on public.user_profiles for update to authenticated
  using (id = auth.uid() or public.is_engineer_admin())
  with check (id = auth.uid() or public.is_engineer_admin());
drop policy if exists "staff admin deletes non-privileged profile" on public.user_profiles;
create policy "staff admin deletes non-privileged profile" on public.user_profiles for delete to authenticated
  using (public.is_engineer_admin() and id <> auth.uid() and role <> 'super_admin'
    and (public.is_super_admin() or role <> 'engineer_admin'));

create or replace function public.guard_profile_privileges()
returns trigger language plpgsql security definer set search_path = ''
as $$
begin
  if auth.uid() is null then
    if tg_op = 'DELETE' then return old; end if;
    return new;
  end if;
  if tg_op = 'DELETE' then
    if not public.is_engineer_admin() or old.id = auth.uid() or old.role = 'super_admin'
      or (old.role = 'engineer_admin' and not public.is_super_admin()) then
      raise exception 'Not authorized to delete this profile' using errcode = '42501';
    end if;
    return old;
  end if;
  if new.id is distinct from old.id or new.email is distinct from old.email
    or new.created_at is distinct from old.created_at then
    raise exception 'Profile identity is server-managed' using errcode = '42501';
  end if;
  if old.id <> auth.uid() and not public.is_engineer_admin() then
    raise exception 'Not authorized to edit this profile' using errcode = '42501';
  end if;
  if (new.role, new.is_active, new.municipal_staff) is distinct from (old.role, old.is_active, old.municipal_staff) then
    if old.id = auth.uid() or not public.is_engineer_admin() or 'super_admin' in (old.role, new.role)
      or (not public.is_super_admin() and ('engineer_admin' in (old.role, new.role)
        or new.municipal_staff is distinct from old.municipal_staff)) then
      raise exception 'Not authorized to change these privileges' using errcode = '42501';
    end if;
  end if;
  if new.signature_url is distinct from old.signature_url and (
    not public.is_municipal_staff() or
    (new.signature_url is not null and new.signature_url <> 'signatures/' || new.id::text || '.png')
    or (old.role = 'super_admin' and old.id <> auth.uid())
  ) then
    raise exception 'Invalid signature reference' using errcode = '42501';
  end if;
  return new;
end;
$$;

drop trigger if exists user_profiles_guard_privileges on public.user_profiles;
create trigger user_profiles_guard_privileges before update or delete on public.user_profiles
  for each row execute function public.guard_profile_privileges();

-- All authorized staff share this single municipality's project portfolio.
drop policy if exists "project staff boundary" on public.projects;
create policy "project staff boundary" on public.projects as restrictive for all to authenticated
  using (public.is_municipal_staff()) with check (public.is_municipal_staff());
drop policy if exists "staff can read projects" on public.projects;
create policy "staff can read projects" on public.projects for select to authenticated
  using (public.is_municipal_staff());
drop policy if exists "staff can create projects" on public.projects;
create policy "staff can create projects" on public.projects for insert to authenticated
  with check (public.is_municipal_staff());
drop policy if exists "staff can update projects" on public.projects;
create policy "staff can update projects" on public.projects for update to authenticated
  using (public.is_municipal_staff()) with check (public.is_municipal_staff());
drop policy if exists "engineer admin can delete projects" on public.projects;
drop policy if exists "projects_delete_owner_only" on public.projects;
create policy "projects_delete_owner_only" on public.projects as permissive for delete to authenticated
  using (created_by = auth.uid() and workflow_status <> 'Approved by CAO' and public.current_app_role() <> 'cao');
drop policy if exists "project deletion boundary" on public.projects;
create policy "project deletion boundary" on public.projects as restrictive for delete to authenticated
  using (created_by = auth.uid() and workflow_status <> 'Approved by CAO' and public.current_app_role() <> 'cao');

create or replace function public.guard_project_workflow()
returns trigger language plpgsql security definer set search_path = ''
as $$
declare
  actor_role text := public.current_app_role();
  draft constant text := 'Draft (Sub-Engineer)';
  submitted constant text := 'Submitted to Engineer';
  checked constant text := 'Checked by Engineer (Sent to CAO)';
  approved constant text := 'Approved by CAO';
  stage text;
  event_field text;
  event_action text;
  actor_name text;
  actor_designation text;
  actor_signature text;
  remarks text;
  event_data jsonb;
  workflow jsonb;
begin
  if auth.uid() is null then return new; end if;
  if not public.is_municipal_staff() then
    raise exception 'Active municipal staff required' using errcode = '42501';
  end if;
  new.updated_by := auth.uid();
  if tg_op = 'INSERT' then
    if actor_role = 'cao' or new.workflow_status <> draft then
      raise exception 'Only a new draft may be created' using errcode = '42501';
    end if;
    new.created_by := auth.uid();
    new.workspace_state := jsonb_set(new.workspace_state, '{workflow}', jsonb_build_object('status', draft));
    return new;
  end if;
  if (new.id, new.created_by, new.created_at) is distinct from (old.id, old.created_by, old.created_at) then
    raise exception 'Project identity cannot change' using errcode = '42501';
  end if;
  workflow := coalesce(old.workspace_state -> 'workflow', '{}'::jsonb);
  if old.workflow_status = approved and actor_role = 'cao' and new.workflow_status = draft then
    -- Unlock only. Never accept content edits in the same operation.
    new := old;
    new.workflow_status := draft;
    new.updated_by := auth.uid();
  elsif old.workflow_status = approved or (actor_role = 'sub_engineer' and old.workflow_status in (submitted, checked)) then
    if ((to_jsonb(new) - array['workflow_status','workspace_state','updated_at','updated_by'])
        is distinct from (to_jsonb(old) - array['workflow_status','workspace_state','updated_at','updated_by']))
        or (new.workspace_state - 'workflow') is distinct from (old.workspace_state - 'workflow') then
      raise exception 'Project is locked until it is returned or unlocked' using errcode = '42501';
    end if;
  end if;
  if new.workflow_status = old.workflow_status then
    new.workspace_state := jsonb_set(new.workspace_state, '{workflow}', workflow || jsonb_build_object('status', old.workflow_status));
    return new;
  end if;

  if actor_role = 'sub_engineer' and old.workflow_status = draft and new.workflow_status = submitted then
    stage := 'subeng'; event_field := 'submittedBy'; event_action := submitted;
    workflow := workflow - 'reviewRemarks';
  elsif actor_role in ('engineer_admin', 'super_admin') and old.workflow_status = submitted and new.workflow_status in (draft, checked) then
    stage := 'engineer';
    event_field := case when new.workflow_status = checked then 'checkedBy' else 'returnedBy' end;
    event_action := case when new.workflow_status = checked then 'Verified & Forwarded to CAO' else 'Returned to Sub-Engineer' end;
    remarks := nullif(left(btrim(new.workspace_state #>> '{workflow,reviewRemarks}'), 2000), '');
    workflow := (workflow - 'reviewRemarks') || jsonb_strip_nulls(jsonb_build_object('reviewRemarks', remarks));
  elsif actor_role = 'cao' and old.workflow_status = checked and new.workflow_status = approved then
    stage := 'cao'; event_field := 'approvedBy'; event_action := 'Approved Estimate / Bill';
  elsif actor_role = 'cao' and old.workflow_status = approved and new.workflow_status = draft then
    stage := 'cao'; event_field := 'unlockedBy'; event_action := 'Unlocked for Revision';
    workflow := workflow - 'approvedBy' - 'checkedBy' - 'submittedBy';
  else
    raise exception 'Invalid project approval transition' using errcode = '42501';
  end if;
  select full_name, designation, signature_url into actor_name, actor_designation, actor_signature
    from public.user_profiles where id = auth.uid();
  event_data := jsonb_strip_nulls(jsonb_build_object(
    'userId', auth.uid(), 'role', stage, 'action', event_action, 'name', actor_name, 'designation', actor_designation,
    'signatureUrl', case when actor_signature = 'signatures/' || auth.uid()::text || '.png' then actor_signature end,
    'date', to_char(now() at time zone 'Asia/Kathmandu', 'DD/MM/YYYY'), 'remarks', remarks));
  if new.workflow_status = draft then workflow := workflow - 'submittedBy' - 'checkedBy' - 'approvedBy'; end if;
  workflow := workflow || jsonb_build_object('status', new.workflow_status, event_field, event_data,
    'events', (case when jsonb_typeof(workflow -> 'events') = 'array' then workflow -> 'events' else '[]'::jsonb end) || jsonb_build_array(event_data));
  new.workspace_state := jsonb_set(new.workspace_state, '{workflow}', workflow);
  return new;
end;
$$;

drop trigger if exists project_workflow_guard on public.projects;
create trigger project_workflow_guard before insert or update on public.projects
  for each row execute function public.guard_project_workflow();

-- Only this specific document, not the table or its Realtime rows, is public.
drop policy if exists "Public read master_settings" on public.master_settings;
drop policy if exists "staff can read master settings" on public.master_settings;
drop policy if exists "master settings staff boundary" on public.master_settings;
create policy "master settings staff boundary" on public.master_settings as restrictive for all to authenticated
  using (public.is_municipal_staff()) with check (public.is_municipal_staff());
create policy "staff can read master settings" on public.master_settings for select to authenticated
  using (public.is_municipal_staff());

create or replace function public.get_public_portfolio_cms()
returns jsonb language sql stable security definer set search_path = ''
as $$ select portfolio_cms from public.master_settings where id = 'global_config'; $$;
revoke execute on function public.get_public_portfolio_cms() from public;
grant execute on function public.get_public_portfolio_cms() to anon, authenticated;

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
  if auth.uid() is not null and not public.is_super_admin() and (
    (tg_op = 'INSERT' and new.portfolio_cms <> '{}'::jsonb)
    or (tg_op = 'UPDATE' and new.portfolio_cms is distinct from old.portfolio_cms)
  ) then
    raise exception 'Unauthorized: Super Admin required to edit website content' using errcode = '42501';
  end if;
  return new;
end;
$function$;

drop trigger if exists master_settings_guard_portfolio_cms on public.master_settings;
create trigger master_settings_guard_portfolio_cms
  before insert or update on public.master_settings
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
  v_role := public.current_app_role();
  if not public.is_municipal_staff() then
    raise exception 'Active municipal staff required' using errcode = '42501';
  end if;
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
  if not public.is_engineer_admin() then
    raise exception 'Unauthorized: Active engineer_admin required' using errcode = '42501';
  end if;
  -- portfolio_cms (public portfolio website content) is Super Admin ONLY:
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
-- 7. Storage — never serve legacy signatures through a public bucket.
-- Move verified legacy copies with the Storage API, then remove all of the old
-- objects. Until then the entire legacy bucket fails closed for public URLs.
-- Reapply after cleanup to restore ordinary public media URLs.
-- ---------------------------------------------------------------------
insert into storage.buckets (id, name, public)
values ('project-media', 'project-media', not exists (
  select 1 from storage.objects where bucket_id = 'project-media' and name like 'signatures/%'
))
on conflict (id) do update set public = excluded.public;

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('staff-signatures', 'staff-signatures', false, 65536, array['image/png'])
on conflict (id) do update set public = false, file_size_limit = excluded.file_size_limit,
  allowed_mime_types = excluded.allowed_mime_types;

create or replace function public.can_manage_staff_signature(object_name text)
returns boolean language sql stable security definer set search_path = ''
as $$
  select public.is_municipal_staff() and exists (
    select 1 from public.user_profiles p
    where object_name = 'signatures/' || p.id::text || '.png'
      and (p.municipal_staff or p.role = 'super_admin')
      and (p.id = auth.uid() or public.is_super_admin()
        or (public.is_engineer_admin() and p.role not in ('engineer_admin', 'super_admin')))
  );
$$;
revoke execute on function public.can_manage_staff_signature(text) from public, anon;
grant execute on function public.can_manage_staff_signature(text) to authenticated;

-- Restrictive policies also contain older permissive policies on these buckets.
drop policy if exists "signature object read boundary" on storage.objects;
create policy "signature object read boundary" on storage.objects as restrictive for select to anon, authenticated
  using (not (bucket_id = 'project-media' and name like 'signatures/%')
    and (bucket_id <> 'staff-signatures' or auth.role() = 'authenticated'));
create or replace function public.can_read_staff_signature(object_name text)
returns boolean language sql stable security definer set search_path = ''
as $$
  select public.is_municipal_staff() and (
    object_name = 'signatures/' || auth.uid()::text || '.png'
    or public.is_engineer_admin()
    or exists (
      select 1 from public.projects p
      where object_name in (
        'signatures/' || (p.workspace_state #>> '{workflow,submittedBy,userId}') || '.png',
        'signatures/' || (p.workspace_state #>> '{workflow,checkedBy,userId}') || '.png',
        'signatures/' || (p.workspace_state #>> '{workflow,approvedBy,userId}') || '.png'
      )
    )
  );
$$;
revoke execute on function public.can_read_staff_signature(text) from public, anon;
grant execute on function public.can_read_staff_signature(text) to authenticated;

drop policy if exists "staff signature read boundary" on storage.objects;
create policy "staff signature read boundary" on storage.objects as restrictive for select to authenticated
  using (bucket_id <> 'staff-signatures' or public.can_read_staff_signature(name));
drop policy if exists "staff signatures read" on storage.objects;
create policy "staff signatures read" on storage.objects for select to authenticated
  using (bucket_id = 'staff-signatures' and public.can_read_staff_signature(name));

drop policy if exists "project-media public read" on storage.objects;
create policy "project-media public read" on storage.objects for select to public
  using (bucket_id = 'project-media' and name not like 'signatures/%');

create or replace function public.can_write_protected_media(bucket text, object_name text, object_owner text, replacing boolean)
returns boolean language sql stable set search_path = ''
as $$
  select case
    when bucket = 'staff-signatures' then public.can_manage_staff_signature(object_name)
    when bucket <> 'project-media' then true
    when object_name like 'signatures/%' then false
    when object_name like 'portfolio/%' then public.is_super_admin()
    else public.is_municipal_staff() and (not replacing or object_owner = auth.uid()::text or public.is_engineer_admin())
  end;
$$;
revoke execute on function public.can_write_protected_media(text,text,text,boolean) from public, anon;
grant execute on function public.can_write_protected_media(text,text,text,boolean) to authenticated;

drop policy if exists "project-media authenticated insert" on storage.objects;
drop policy if exists "project-media authenticated update" on storage.objects;
drop policy if exists "project-media authenticated delete" on storage.objects;
do $$
declare operation text; policy_name text; condition text;
begin
  foreach operation in array array['insert', 'update', 'delete'] loop
    policy_name := 'protected media ' || operation;
    execute format('drop policy if exists %I on storage.objects', policy_name);
    execute format('drop policy if exists %I on storage.objects', policy_name || ' boundary');
    execute format('drop policy if exists %I on storage.objects', policy_name || ' anonymous boundary');
    condition := case operation
      when 'insert' then 'with check (public.can_write_protected_media(bucket_id, name, owner_id::text, false))'
      when 'update' then 'using (public.can_write_protected_media(bucket_id, name, owner_id::text, true)) with check (public.can_write_protected_media(bucket_id, name, owner_id::text, false))'
      else 'using (public.can_write_protected_media(bucket_id, name, owner_id::text, true))'
    end;
    execute format('create policy %I on storage.objects as restrictive for %s to authenticated %s', policy_name || ' boundary', operation, condition);
    execute format('create policy %I on storage.objects as restrictive for %s to anon %s', policy_name || ' anonymous boundary', operation,
      case operation
        when 'insert' then 'with check (bucket_id not in (''project-media'', ''staff-signatures''))'
        when 'update' then 'using (bucket_id not in (''project-media'', ''staff-signatures'')) with check (bucket_id not in (''project-media'', ''staff-signatures''))'
        else 'using (bucket_id not in (''project-media'', ''staff-signatures''))'
      end);
    execute format('create policy %I on storage.objects for %s to authenticated %s', policy_name, operation,
      replace(condition, '(public.can_write_protected_media', '(bucket_id in (''project-media'', ''staff-signatures'') and public.can_write_protected_media'));
  end loop;
end $$;

-- The evaluation workspace stores projects locally. Disable the unused cloud
-- data plane entirely instead of treating an approved account as an assignment.
create table if not exists public.evaluation_access (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  email text not null,
  full_name text,
  office_name text,
  is_approved boolean not null default false,
  requested_at timestamptz not null default now(),
  approved_at timestamptz,
  approved_by uuid references auth.users(id) on delete set null
);
alter table public.evaluation_access add column if not exists approval_reviewed boolean not null default false;
alter table public.evaluation_access enable row level security;
revoke all on public.evaluation_access from public, anon, authenticated;
grant select on public.evaluation_access to authenticated;
grant select, insert, update, delete on public.evaluation_access to service_role;
drop policy if exists "users read own evaluation_access" on public.evaluation_access;
drop policy if exists "users insert own evaluation_access" on public.evaluation_access;
drop policy if exists "superadmin read all evaluation_access" on public.evaluation_access;
drop policy if exists "superadmin update all evaluation_access" on public.evaluation_access;
drop policy if exists "evaluation access read boundary" on public.evaluation_access;
create policy "evaluation access read boundary" on public.evaluation_access as restrictive for select to authenticated
  using (auth.uid() = user_id or public.is_super_admin());
create policy "users read own evaluation_access" on public.evaluation_access for select to authenticated
  using (auth.uid() = user_id or public.is_super_admin());

create or replace function public.request_evaluation_access()
returns void language plpgsql security definer set search_path = ''
as $$
begin
  if auth.uid() is null then raise exception 'Authentication required' using errcode = '42501'; end if;
  perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended(auth.uid()::text, 0));
  insert into public.evaluation_access (user_id, email, full_name, office_name, is_approved, approved_at, approved_by, approval_reviewed)
  select id, coalesce(email, ''), raw_user_meta_data ->> 'full_name', raw_user_meta_data ->> 'office_name', false, null, null, false
    from auth.users where id = auth.uid() and not exists (
      select 1 from public.evaluation_access where user_id = auth.uid());
end;
$$;

create or replace function public.set_evaluation_approval(p_user_id uuid, p_approved boolean)
returns void language plpgsql security definer set search_path = ''
as $$
begin
  if not public.is_super_admin() then raise exception 'Active Super Admin required' using errcode = '42501'; end if;
  update public.evaluation_access set is_approved = p_approved,
    approved_at = case when p_approved then now() end,
    approved_by = case when p_approved then auth.uid() end, approval_reviewed = p_approved
    where user_id = p_user_id;
  if not found then raise exception 'Access request not found'; end if;
end;
$$;
revoke execute on function public.request_evaluation_access(), public.set_evaluation_approval(uuid, boolean) from public, anon;
grant execute on function public.request_evaluation_access(), public.set_evaluation_approval(uuid, boolean) to authenticated;

-- Revoke browser use of the legacy full-snapshot store and lookup. Retain
-- existing records for a controlled incident review, not public lookup.
do $$
declare relation text; signature regprocedure;
begin
  foreach relation in array array['evaluation_projects', 'evaluation_bidders', 'evaluation_criteria',
    'evaluation_evaluators', 'evaluation_scores', 'verified_documents'] loop
    if to_regclass(format('public.%I', relation)) is not null then
      execute format('revoke all on table public.%I from public, anon, authenticated', relation);
      execute format('alter table public.%I enable row level security', relation);
      execute format('drop policy if exists "legacy cloud data boundary" on public.%I', relation);
      execute format('create policy "legacy cloud data boundary" on public.%I as restrictive for all to anon, authenticated using (false) with check (false)', relation);
      if exists (select 1 from pg_publication_tables where pubname = 'supabase_realtime'
        and schemaname = 'public' and tablename = relation) then
        execute format('alter publication supabase_realtime drop table public.%I', relation);
      end if;
    end if;
  end loop;
  for signature in select p.oid::regprocedure from pg_proc p join pg_namespace n on n.oid = p.pronamespace
    where n.nspname = 'public' and p.proname = 'get_verified_document' and p.prokind = 'f' loop
    execute format('revoke execute on function %s from public, anon, authenticated', signature);
  end loop;
end $$;

-- Explicit server-side publication only. The verifier never receives bid data.
create table if not exists public.published_bid_references (
  code text primary key check (code ~ '^TS-[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$'),
  published_at timestamptz not null default now()
);
alter table public.published_bid_references enable row level security;
revoke all on public.published_bid_references from public, anon, authenticated;
grant select, insert, delete on public.published_bid_references to service_role;

create or replace function public.check_published_bid_reference(p_code text)
returns boolean language sql stable security definer set search_path = ''
as $$
  select exists (select 1 from public.published_bid_references where code = p_code);
$$;
revoke execute on function public.check_published_bid_reference(text) from public;
grant execute on function public.check_published_bid_reference(text) to anon, authenticated;

commit;
