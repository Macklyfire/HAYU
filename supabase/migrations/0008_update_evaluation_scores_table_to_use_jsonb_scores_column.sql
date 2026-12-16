-- Drop the existing evaluation_scores table and recreate with JSONB scores
drop table if exists public.evaluation_scores cascade;

create table if not exists public.evaluation_scores (
  id uuid primary key default gen_random_uuid(),
  project_id uuid not null references public.evaluation_projects(id) on delete cascade,
  bidder_id uuid not null references public.evaluation_bidders(id) on delete cascade,
  scores jsonb not null default '{}'::jsonb,  -- criterion_id -> score mapping
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique(project_id, bidder_id)
);

create index if not exists evaluation_scores_project_id_idx on public.evaluation_scores(project_id);
create index if not exists evaluation_scores_bidder_id_idx on public.evaluation_scores(bidder_id);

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

-- Updated at trigger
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
      and tablename = 'evaluation_scores'
  ) then
    alter publication supabase_realtime add table public.evaluation_scores;
  end if;
end $$;

alter table public.evaluation_scores replica identity full;