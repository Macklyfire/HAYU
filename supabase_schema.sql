-- ============================================================
-- FIX: Restrict anonymous access to master_settings table
-- ============================================================
-- Create a view that only exposes the portfolio_cms column,
-- so anonymous visitors cannot read rates, norms, specifications,
-- pending_norms, or other internal data.

-- Step 1: Create the view (or replace if it already exists)
create or replace view public.portfolio_cms_view as
select portfolio_cms
from public.master_settings
where id = 'global_config';

-- Step 2: Grant SELECT on the view to anon (anonymous visitors)
-- This allows the public portfolio page to read only portfolio_cms
grant select on public.portfolio_cms_view to anon;

-- Step 3: Revoke SELECT on the base table from anon
-- This prevents anon from reading other columns via direct table access
revoke select on public.master_settings from anon;

-- Step 4: Update the get_public_portfolio_cms RPC to use the view
-- This RPC is used by the portfolio website to fetch CMS content
drop function if exists public.get_public_portfolio_cms();
create or replace function public.get_public_portfolio_cms()
returns jsonb language sql stable set search_path = 'public'
as $$
  select portfolio_cms::jsonb
  from public.portfolio_cms_view;
$$;

-- Step 5: Ensure the RPC is also granted to anon for execution
grant execute on function public.get_public_portfolio_cms() to anon;

-- OPTIONAL: If you want to keep the base table SELECT for authenticated users only,
-- uncomment the following line to grant SELECT to authenticated users:
-- grant select on public.master_settings to authenticated;