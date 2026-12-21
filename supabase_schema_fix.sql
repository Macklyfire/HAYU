-- Fix can_manage_staff_signature: remove role-based bypass for engineer_admins
-- Now only the signature owner can manage their signature, even if engineer_admin
drop function if exists public.can_manage_staff_signature(text);
create or replace function public.can_manage_staff_signature(object_name text)
returns boolean language sql stable security definer set search_path = ''
as $$\
  select public.is_municipal_staff() and exists (\n    select 1 from public.user_profiles p\n    where object_name = 'signatures/' || p.id::text || '.png'\n      and (p.municipal_staff or p.role = 'super_admin')\n      and p.id = auth.uid()\n  );$$;
revoke execute on function public.can_manage_staff_signature(text) from public, anon;
grant execute on function public.can_manage_staff_signature(text) to authenticated;