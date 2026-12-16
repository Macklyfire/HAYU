-- =====================================================================
-- Evaluation Module Database Tables
-- =====================================================================

-- 1. evaluation_access - controls who can access the evaluation system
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

-- Grants
grant select, insert, update, delete on table public.evaluation_access to authenticated, service_role;

-- RLS
alter table public.evaluation_access enable row level security;

-- Users can read their own access record
drop policy if exists "users read own evaluation_access" on public.evaluation_access;
create policy "users read own evaluation_access"
  on public.evaluation_access for select
  to authenticated
  using (auth.uid() = user_id);

-- Users can insert their own access request
drop policy if exists "users insert own evaluation_access" on public.evaluation_access;
create policy "users insert own evaluation_access"
  on public.evaluation_access for insert
  to authenticated
  with check (auth.uid() = user_id);

-- Super Admin can read all
drop policy if exists "superadmin read all evaluation_access" on public.evaluation_access;
create policy "superadmin read all evaluation_access"
  on public.evaluation_access for select
  to authenticated
  using (
    exists (
      select 1 from public.user_profiles
      where id = auth.uid() and role = 'super_admin'
    )
    or lower(auth.jwt() ->> 'email') = 'sudiphayu@gmail.com'
  );

-- Super Admin can update all (approve/revoke)
drop policy if exists "superadmin update all evaluation_access" on public.evaluation_access;
create policy "superadmin update all evaluation_access"
  on public.evaluation_access for update
  to authenticated
  using (
    exists (
      select 1 from public.user_profiles
      where id = auth.uid() and role = 'super_admin'
    )
    or lower(auth.jwt() ->> 'email') = 'sudiphayu@gmail.com'
  );

-- 2. evaluation_projects - evaluation-specific projects
create table if not exists public.evaluation_projects (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  description text,
  budget numeric not null default 0,
  deadline timestamptz,
  status text not null default 'draft' check (status in ('draft', 'active', 'completed', 'archived')),
  created_by uuid references auth.users(id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- Grants
grant select, insert, update, delete on table public.evaluation_projects to authenticated, service_role;

-- RLS
alter table public.evaluation_projects enable row level security;

-- Approved users can read all projects
drop policy if exists "approved users read evaluation_projects" on public.evaluation_projects;
create policy "approved users read evaluation_projects"
  on public.evaluation_projects for select
  to authenticated
  using (
    exists (
      select 1 from public.evaluation_access
      where user_id = auth.uid() and is_approved = true
    )
    or exists (
      select 1 from public.user_profiles
      where id = auth.uid() and role = 'super_admin'
    )
    or lower(auth.jwt() ->> 'email') = 'sudiphayu@gmail.com'
  );

-- Approved users can insert projects
drop policy if exists "approved users insert evaluation_projects" on public.evaluation_projects;
create policy "approved users insert evaluation_projects"
  on public.evaluation_projects for insert
  to authenticated
  with check (
    exists (
      select 1 from public.evaluation_access
      where user_id = auth.uid() and is_approved = true
    )
    or exists (
      select 1 from public.user_profiles
      where id = auth.uid() and role = 'super_admin'
    )
    or lower(auth.jwt() ->> 'email') = 'sudiphayu@gmail.com'
  );

-- Approved users can update projects
drop policy if exists "approved users update evaluation_projects" on public.evaluation_projects;
create policy "approved users update evaluation_projects"
  on public.evaluation_projects for update
  to authenticated
  using (
    exists (
      select 1 from public.evaluation_access
      where user_id = auth.uid() and is_approved = true
    )
    or exists (
      select 1 from public.user_profiles
      where id = auth.uid() and role = 'super_admin'
    )
    or lower(auth.jwt() ->> 'email') = 'sudiphayu@gmail.com'
  )
  with check (
    exists (
      select 1 from public.evaluation_access
      where user_id = auth.uid() and is_approved = true
    )
    or exists (
      select 1 from public.user_profiles
      where id = auth.uid() and role = 'super_admin'
    )
    or lower(auth.jwt() ->> 'email') = 'sudiphayu@gmail.com'
  );

-- Super Admin can delete
drop policy if exists "superadmin delete evaluation_projects" on public.evaluation_projects;
create policy "superadmin delete evaluation_projects"
  on public.evaluation_projects for delete
  to authenticated
  using (
    exists (
      select 1 from public.user_profiles
      where id = auth.uid() and role = 'super_admin'
    )
    or lower(auth.jwt() ->> 'email') = 'sudiphayu@gmail.com'
  );

-- 3. evaluation_bidders - bidders for each project
create table if not exists public.evaluation_bidders (
  id uuid primary key default gen_random_uuid(),
  project_id uuid not null references public.evaluation_projects(id) on delete cascade,
  name text not null,
  company text not null,
  email text,
  phone text,
  address text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists evaluation_bidders_project_id_idx on public.evaluation_bidders(project_id);

-- Grants
grant select, insert, update, delete on table public.evaluation_bidders to authenticated, service_role;

-- RLS
alter table public.evaluation_bidders enable row level security;

-- Approved users can read bidders for their projects
drop policy if exists "approved users read evaluation_bidders" on public.evaluation_bidders;
create policy "approved users read evaluation_bidders"
  on public.evaluation_bidders for select
  to authenticated
  using (
    exists (
      select 1 from public.evaluation_access
      where user_id = auth.uid() and is_approved = true
    )
    or exists (
      select 1 from public.user_profiles
      where id = auth.uid() and role = 'super_admin'
    )
    or lower(auth.jwt() ->> 'email') = 'sudiphayu@gmail.com'
  );

-- Approved users can insert bidders
drop policy if exists "approved users insert evaluation_bidders" on public.evaluation_bidders;
create policy "approved users insert evaluation_bidders"
  on public.evaluation_bidders for insert
  to authenticated
  with check (
    exists (
      select 1 from public.evaluation_access
      where user_id = auth.uid() and is_approved = true
    )
    or exists (
      select 1 from public.user_profiles
      where id = auth.uid() and role = 'super_admin'
    )
    or lower(auth.jwt() ->> 'email') = 'sudiphayu@gmail.com'
  );

-- Approved users can update bidders
drop policy if exists "approved users update evaluation_bidders" on public.evaluation_bidders;
create policy "approved users update evaluation_bidders"
  on public.evaluation_bidders for update
  to authenticated
  using (
    exists (
      select 1 from public.evaluation_access
      where user_id = auth.uid() and is_approved = true
    )
    or exists (
      select 1 from public.user_profiles
      where id = auth.uid() and role = 'super_admin'
    )
    or lower(auth.jwt() ->> 'email') = 'sudiphayu@gmail.com'
  )
  with check (
    exists (
      select 1 from public.evaluation_access
      where user_id = auth.uid() and is_approved = true
    )
    or exists (
      select 1 from public.user_profiles
      where id = auth.uid() and role = 'super_admin'
    )
    or lower(auth.jwt() ->> 'email') = 'sudiphayu@gmail.com'
  );

-- Super Admin can delete bidders
drop policy if exists "superadmin delete evaluation_bidders" on public.evaluation_bidders;
create policy "superadmin delete evaluation_bidders"
  on public.evaluation_bidders for delete
  to authenticated
  using (
    exists (
      select 1 from public.user_profiles
      where id = auth.uid() and role = 'super_admin'
    )
    or lower(auth.jwt() ->> 'email') = 'sudiphayu@gmail.com'
  );

-- 4. evaluation_criteria - evaluation criteria for each project
create table if not exists public.evaluation_criteria (
  id uuid primary key default gen_random_uuid(),
  project_id uuid not null references public.evaluation_projects(id) on delete cascade,
  type text not null check (type in ('technical', 'financial')),
  name text not null,
  description text,
  weight numeric not null default 0,
  max_score numeric not null default 100,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists evaluation_criteria_project_id_idx on public.evaluation_criteria(project_id);
create index if not exists evaluation_criteria_type_idx on public.evaluation_criteria(type);

-- Grants
grant select, insert, update, delete on table public.evaluation_criteria to authenticated, service_role;

-- RLS
alter table public.evaluation_criteria enable row level security;

-- Approved users can read criteria
drop policy if exists "approved users read evaluation_criteria" on public.evaluation_criteria;
create policy "approved users read evaluation_criteria"
  on public.evaluation_criteria for select
  to authenticated
  using (
    exists (
      select 1 from public.evaluation_access
      where user_id = auth.uid() and is_approved = true
    )
    or exists (
      select 1 from public.user_profiles
      where id = auth.uid() and role = 'super_admin'
    )
    or lower(auth.jwt() ->> 'email') = 'sudiphayu@gmail.com'
  );

-- Approved users can insert criteria
drop policy if exists "approved users insert evaluation_criteria" on public.evaluation_criteria;
create policy "approved users insert evaluation_criteria"
  on public.evaluation_criteria for insert
  to authenticated
  with check (
    exists (
      select 1 from public.evaluation_access
      where user_id = auth.uid() and is_approved = true
    )
    or exists (
      select 1 from public.user_profiles
      where id = auth.uid() and role = 'super_admin'
    )
    or lower(auth.jwt() ->> 'email') = 'sudiphayu@gmail.com'
  );

-- Approved users can update criteria
drop policy if exists "approved users update evaluation_criteria" on public.evaluation_criteria;
create policy "approved users update evaluation_criteria"
  on public.evaluation_criteria for update
  to authenticated
  using (
    exists (
      select 1 from public.evaluation_access
      where user_id = auth.uid() and is_approved = true
    )
    or exists (
      select 1 from public.user_profiles
      where id = auth.uid() and role = 'super_admin'
    )
    or lower(auth.jwt() ->> 'email') = 'sudiphayu@gmail.com'
  )
  with check (
    exists (
      select 1 from public.evaluation_access
      where user_id = auth.uid() and is_approved = true
    )
    or exists (
      select 1 from public.user_profiles
      where id = auth.uid() and role = 'super_admin'
    )
    or lower(auth.jwt() ->> 'email') = 'sudiphayu@gmail.com'
  );

-- Super Admin can delete criteria
drop policy if exists "superadmin delete evaluation_criteria" on public.evaluation_criteria;
create policy "superadmin delete evaluation_criteria"
  on public.evaluation_criteria for delete
  to authenticated
  using (
    exists (
      select 1 from public.user_profiles
      where id = auth.uid() and role = 'super_admin'
    )
    or lower(auth.jwt() ->> 'email') = 'sudiphayu@gmail.com'
  );

-- 5. evaluation_evaluators - evaluators for each project
create table if not exists public.evaluation_evaluators (
  id uuid primary key default gen_random_uuid(),
  project_id uuid not null references public.evaluation_projects(id) on delete cascade,
  name text not null,
  designation text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists evaluation_evaluators_project_id_idx on public.evaluation_evaluators(project_id);

-- Grants
grant select, insert, update, delete on table public.evaluation_evaluators to authenticated, service_role;

-- RLS
alter table public.evaluation_evaluators enable row level security;

-- Approved users can read evaluators
drop policy if exists "approved users read evaluation_evaluators" on public.evaluation_evaluators;
create policy "approved users read evaluation_evaluators"
  on public.evaluation_evaluators for select
  to authenticated
  using (
    exists (
      select 1 from public.evaluation_access
      where user_id = auth.uid() and is_approved = true
    )
    or exists (
      select 1 from public.user_profiles
      where id = auth.uid() and role = 'super_admin'
    )
    or lower(auth.jwt() ->> 'email') = 'sudiphayu@gmail.com'
  );

-- Approved users can insert evaluators
drop policy if exists "approved users insert evaluation_evaluators" on public.evaluation_evaluators;
create policy "approved users insert evaluation_evaluators"
  on public.evaluation_evaluators for insert
  to authenticated
  with check (
    exists (
      select 1 from public.evaluation_access
      where user_id = auth.uid() and is_approved = true
    )
    or exists (
      select 1 from public.user_profiles
      where id = auth.uid() and role = 'super_admin'
    )
    or lower(auth.jwt() ->> 'email') = 'sudiphayu@gmail.com'
  );

-- Approved users can update evaluators
drop policy if exists "approved users update evaluation_evaluators" on public.evaluation_evaluators;
create policy "approved users update evaluation_evaluators"
  on public.evaluation_evaluators for update
  to authenticated
  using (
    exists (
      select 1 from public.evaluation_access
      where user_id = auth.uid() and is_approved = true
    )
    or exists (
      select 1 from public.user_profiles
      where id = auth.uid() and role = 'super_admin'
    )
    or lower(auth.jwt() ->> 'email') = 'sudiphayu@gmail.com'
  )
  with check (
    exists (
      select 1 from public.evaluation_access
      where user_id = auth.uid() and is_approved = true
    )
    or exists (
      select 1 from public.user_profiles
      where id = auth.uid() and role = 'super_admin'
    )
    or lower(auth.jwt() ->> 'email') = 'sudiphayu@gmail.com'
  );

-- Super Admin can delete evaluators
drop policy if exists "superadmin delete evaluation_evaluators" on public.evaluation_evaluators;
create policy "superadmin delete evaluation_evaluators"
  on public.evaluation_evaluators for delete
  to authenticated
  using (
    exists (
      select 1 from public.user_profiles
      where id = auth.uid() and role = 'super_admin'
    )
    or lower(auth.jwt() ->> 'email') = 'sudiphayu@gmail.com'
  );

-- 6. evaluation_scores - scores given by evaluators to bidders for criteria
create table if not exists public.evaluation_scores (
  id uuid primary key default gen_random_uuid(),
  project_id uuid not null references public.evaluation_projects(id) on delete cascade,
  bidder_id uuid not null references public.evaluation_bidders(id) on delete cascade,
  criterion_id uuid not null references public.evaluation_criteria(id) on delete cascade,
  evaluator_id uuid not null references public.evaluation_evaluators(id) on delete cascade,
  score numeric not null default 0,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique(bidder_id, criterion_id, evaluator_id)
);

create index if not exists evaluation_scores_project_id_idx on public.evaluation_scores(project_id);
create index if not exists evaluation_scores_bidder_id_idx on public.evaluation_scores(bidder_id);
create index if not exists evaluation_scores_criterion_id_idx on public.evaluation_scores(criterion_id);

-- Grants
grant select, insert, update, delete on table public.evaluation_scores to authenticated, service_role;

-- RLS
alter table public.evaluation_scores enable row level security;

-- Approved users can read scores
drop policy if exists "approved users read evaluation_scores" on public.evaluation_scores;
create policy "approved users read evaluation_scores"
  on public.evaluation_scores for select
  to authenticated
  using (
    exists (
      select 1 from public.evaluation_access
      where user_id = auth.uid() and is_approved = true
    )
    or exists (
      select 1 from public.user_profiles
      where id = auth.uid() and role = 'super_admin'
    )
    or lower(auth.jwt() ->> 'email') = 'sudiphayu@gmail.com'
  );

-- Approved users can insert scores
drop policy if exists "approved users insert evaluation_scores" on public.evaluation_scores;
create policy "approved users insert evaluation_scores"
  on public.evaluation_scores for insert
  to authenticated
  with check (
    exists (
      select 1 from public.evaluation_access
      where user_id = auth.uid() and is_approved = true
    )
    or exists (
      select 1 from public.user_profiles
      where id = auth.uid() and role = 'super_admin'
    )
    or lower(auth.jwt() ->> 'email') = 'sudiphayu@gmail.com'
  );

-- Approved users can update scores
drop policy if exists "approved users update evaluation_scores" on public.evaluation_scores;
create policy "approved users update evaluation_scores"
  on public.evaluation_scores for update
  to authenticated
  using (
    exists (
      select 1 from public.evaluation_access
      where user_id = auth.uid() and is_approved = true
    )
    or exists (
      select 1 from public.user_profiles
      where id = auth.uid() and role = 'super_admin'
    )
    or lower(auth.jwt() ->> 'email') = 'sudiphayu@gmail.com'
  )
  with check (
    exists (
      select 1 from public.evaluation_access
      where user_id = auth.uid() and is_approved = true
    )
    or exists (
      select 1 from public.user_profiles
      where id = auth.uid() and role = 'super_admin'
    )
    or lower(auth.jwt() ->> 'email') = 'sudiphayu@gmail.com'
  );

-- Super Admin can delete scores
drop policy if exists "superadmin delete evaluation_scores" on public.evaluation_scores;
create policy "superadmin delete evaluation_scores"
  on public.evaluation_scores for delete
  to authenticated
  using (
    exists (
      select 1 from public.user_profiles
      where id = auth.uid() and role = 'super_admin'
    )
    or lower(auth.jwt() ->> 'email') = 'sudiphayu@gmail.com'
  );

-- 7. Updated at triggers for all evaluation tables
create or replace function public.touch_updated_at()
returns trigger
language plpgsql
as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

drop trigger if exists evaluation_projects_touch_updated_at on public.evaluation_projects;
create trigger evaluation_projects_touch_updated_at
  before update on public.evaluation_projects
  for each row execute function public.touch_updated_at();

drop trigger if exists evaluation_bidders_touch_updated_at on public.evaluation_bidders;
create trigger evaluation_bidders_touch_updated_at
  before update on public.evaluation_bidders
  for each row execute function public.touch_updated_at();

drop trigger if exists evaluation_criteria_touch_updated_at on public.evaluation_criteria;
create trigger evaluation_criteria_touch_updated_at
  before update on public.evaluation_criteria
  for each row execute function public.touch_updated_at();

drop trigger if exists evaluation_evaluators_touch_updated_at on public.evaluation_evaluators;
create trigger evaluation_evaluators_touch_updated_at
  before update on public.evaluation_evaluators
  for each row execute function public.touch_updated_at();

drop trigger if exists evaluation_scores_touch_updated_at on public.evaluation_scores;
create trigger evaluation_scores_touch_updated_at
  before update on public.evaluation_scores
  for each row execute function public.touch_updated_at();

-- Realtime
do $$
begin
  if not exists (
    select 1 from pg_publication_tables
    where pubname = 'supabase_realtime'
      and schemaname = 'public'
      and tablename = 'evaluation_access'
  ) then
    alter publication supabase_realtime add table public.evaluation_access;
  end if;

  if not exists (
    select 1 from pg_publication_tables
    where pubname = 'supabase_realtime'
      and schemaname = 'public'
      and tablename = 'evaluation_projects'
  ) then
    alter publication supabase_realtime add table public.evaluation_projects;
  end if;

  if not exists (
    select 1 from pg_publication_tables
    where pubname = 'supabase_realtime'
      and schemaname = 'public'
      and tablename = 'evaluation_bidders'
  ) then
    alter publication supabase_realtime add table public.evaluation_bidders;
  end if;

  if not exists (
    select 1 from pg_publication_tables
    where pubname = 'supabase_realtime'
      and schemaname = 'public'
      and tablename = 'evaluation_criteria'
  ) then
    alter publication supabase_realtime add table public.evaluation_criteria;
  end if;

  if not exists (
    select 1 from pg_publication_tables
    where pubname = 'supabase_realtime'
      and schemaname = 'public'
      and tablename = 'evaluation_evaluators'
  ) then
    alter publication supabase_realtime add table public.evaluation_evaluators;
  end if;

  if not exists (
    select 1 from pg_publication_tables
    where pubname = 'supabase_realtime'
      and schemaname = 'public'
      and tablename = 'evaluation_scores'
  ) then
    alter publication supabase_realtime add table public.evaluation_scores;
  end if;
end $$;

alter table public.evaluation_projects replica identity full;
alter table public.evaluation_bidders replica identity full;
alter table public.evaluation_criteria replica identity full;
alter table public.evaluation_evaluators replica identity full;
alter table public.evaluation_scores replica identity full;
alter table public.evaluation_access replica identity full;