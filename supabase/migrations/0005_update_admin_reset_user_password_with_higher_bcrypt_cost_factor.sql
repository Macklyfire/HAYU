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