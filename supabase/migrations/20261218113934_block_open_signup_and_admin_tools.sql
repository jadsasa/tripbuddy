
-- ===== ข้อ 1: ปิดสมัครเองทุกช่องทางที่ระดับ DB =====
create or replace function public.block_open_signup() returns trigger
language plpgsql set search_path = public as $$
begin
  if coalesce(current_setting('app.allow_user_create', true), '') <> '1' then
    raise exception 'signup_disabled';
  end if;
  return new;
end $$;
revoke all on function public.block_open_signup() from public, anon, authenticated;

drop trigger if exists trg_block_open_signup on auth.users;
create trigger trg_block_open_signup before insert on auth.users
  for each row execute function public.block_open_signup();

-- profiles: ไม่ให้ client insert ตรงๆ (ใช้ฟังก์ชัน security definer เท่านั้น) + สถานะใช้งาน
drop policy if exists profiles_insert_admin on public.profiles;
alter table public.profiles add column if not exists is_active boolean not null default true;

-- สร้างผู้ใช้/แอดมินคนแรก: เปิดแฟล็กอนุญาตเฉพาะใน transaction นี้
create or replace function public.admin_create_local_user(p_username text, p_password text, p_display_name text default '')
returns jsonb language plpgsql security definer set search_path = public, auth, extensions as $$
declare
  v_username text := lower(trim(p_username));
  v_email text;
  v_uid uuid;
  v_display text := coalesce(nullif(trim(p_display_name),''), lower(trim(p_username)));
begin
  if auth.uid() is null then raise exception 'not_authenticated'; end if;
  if not public.is_admin() then raise exception 'not_admin'; end if;
  if v_username is null or length(v_username) < 3 then raise exception 'username_too_short'; end if;
  if v_username !~ '^[a-z0-9._-]+$' then raise exception 'username_invalid'; end if;
  if p_password is null or length(p_password) < 6 then raise exception 'password_too_short'; end if;
  if exists (select 1 from public.profiles where username = v_username) then raise exception 'username_exists'; end if;
  v_email := v_username || '@local.tripbuddy.app';
  if exists (select 1 from auth.users where lower(email) = lower(v_email)) then raise exception 'username_exists'; end if;
  v_uid := gen_random_uuid();
  perform set_config('app.allow_user_create', '1', true);
  insert into auth.users (instance_id, id, aud, role, email, encrypted_password, email_confirmed_at,
    raw_app_meta_data, raw_user_meta_data, created_at, updated_at, confirmation_token, email_change, email_change_token_new, recovery_token, is_sso_user, is_anonymous)
  values ('00000000-0000-0000-0000-000000000000', v_uid, 'authenticated', 'authenticated', v_email,
    extensions.crypt(p_password, extensions.gen_salt('bf')), now(),
    jsonb_build_object('provider','email','providers', jsonb_build_array('email')),
    jsonb_build_object('username', v_username, 'display_name', v_display, 'local_user', true),
    now(), now(), '', '', '', '', false, false);
  perform set_config('app.allow_user_create', '', true);
  insert into auth.identities (id, user_id, provider_id, identity_data, provider, last_sign_in_at, created_at, updated_at)
  values (gen_random_uuid(), v_uid, v_uid::text, jsonb_build_object('sub', v_uid::text, 'email', v_email, 'email_verified', true, 'phone_verified', false), 'email', now(), now(), now());
  insert into public.profiles (id, username, display_name, role) values (v_uid, v_username, v_display, 'member');
  return jsonb_build_object('id', v_uid, 'username', v_username, 'display_name', v_display);
end $$;

create or replace function public.bootstrap_first_admin(p_username text, p_password text, p_display_name text default '')
returns jsonb language plpgsql security definer set search_path = public, auth, extensions as $$
declare
  v_username text := lower(trim(p_username));
  v_email text;
  v_uid uuid;
  v_display text := coalesce(nullif(trim(p_display_name),''), lower(trim(p_username)));
begin
  perform pg_advisory_xact_lock(777001);
  if exists (select 1 from public.profiles where role='admin') then raise exception 'admin_already_exists'; end if;
  if v_username is null or length(v_username) < 3 then raise exception 'username_too_short'; end if;
  if v_username !~ '^[a-z0-9._-]+$' then raise exception 'username_invalid'; end if;
  if p_password is null or length(p_password) < 6 then raise exception 'password_too_short'; end if;
  v_email := v_username || '@local.tripbuddy.app';
  if exists (select 1 from auth.users where lower(email) = lower(v_email)) then raise exception 'username_exists'; end if;
  v_uid := gen_random_uuid();
  perform set_config('app.allow_user_create', '1', true);
  insert into auth.users (instance_id, id, aud, role, email, encrypted_password, email_confirmed_at,
    raw_app_meta_data, raw_user_meta_data, created_at, updated_at, confirmation_token, email_change, email_change_token_new, recovery_token, is_sso_user, is_anonymous)
  values ('00000000-0000-0000-0000-000000000000', v_uid, 'authenticated', 'authenticated', v_email,
    extensions.crypt(p_password, extensions.gen_salt('bf')), now(),
    jsonb_build_object('provider','email','providers', jsonb_build_array('email')),
    jsonb_build_object('username', v_username, 'display_name', v_display, 'local_user', true),
    now(), now(), '', '', '', '', false, false);
  perform set_config('app.allow_user_create', '', true);
  insert into auth.identities (id, user_id, provider_id, identity_data, provider, last_sign_in_at, created_at, updated_at)
  values (gen_random_uuid(), v_uid, v_uid::text, jsonb_build_object('sub', v_uid::text, 'email', v_email, 'email_verified', true, 'phone_verified', false), 'email', now(), now(), now());
  insert into public.profiles (id, username, display_name, role) values (v_uid, v_username, v_display, 'admin');
  return jsonb_build_object('id', v_uid, 'username', v_username, 'display_name', v_display, 'role', 'admin');
end $$;

-- ===== รายชื่อผู้ใช้ (เพิ่ม is_active, trip_count) =====
drop function if exists public.list_local_users();
create function public.list_local_users()
returns table(id uuid, username text, display_name text, role text, is_active boolean, created_at timestamptz, trip_count int)
language sql stable security definer set search_path = public as $$
  select p.id, p.username::text, p.display_name, p.role, p.is_active, p.created_at,
         (select count(*)::int from public.trip_memberships m where m.user_id = p.id)
  from public.profiles p
  where public.is_admin()
  order by p.created_at desc;
$$;

create or replace function public.admin_set_user_role(p_user_id uuid, p_role text)
returns void language plpgsql security definer set search_path = public as $$
begin
  if not public.is_admin() then raise exception 'not_admin'; end if;
  if p_role not in ('admin','member') then raise exception 'invalid_role'; end if;
  if p_user_id = auth.uid() then raise exception 'cannot_change_self'; end if;
  update public.profiles set role = p_role where id = p_user_id;
  if not found then raise exception 'user_not_found'; end if;
end $$;

create or replace function public.admin_set_user_active(p_user_id uuid, p_active boolean)
returns void language plpgsql security definer set search_path = public, auth as $$
begin
  if not public.is_admin() then raise exception 'not_admin'; end if;
  if p_user_id = auth.uid() then raise exception 'cannot_change_self'; end if;
  update public.profiles set is_active = p_active where id = p_user_id;
  if not found then raise exception 'user_not_found'; end if;
  update auth.users set banned_until = case when p_active then null else 'infinity'::timestamptz end where id = p_user_id;
  if not p_active then delete from auth.sessions where user_id = p_user_id; end if;
end $$;

create or replace function public.admin_update_user_display_name(p_user_id uuid, p_display_name text)
returns void language plpgsql security definer set search_path = public as $$
begin
  if not public.is_admin() then raise exception 'not_admin'; end if;
  if nullif(trim(p_display_name),'') is null then raise exception 'name_required'; end if;
  update public.profiles set display_name = trim(p_display_name) where id = p_user_id;
  if not found then raise exception 'user_not_found'; end if;
end $$;

create or replace function public.change_my_password(p_old text, p_new text)
returns void language plpgsql security definer set search_path = public, auth, extensions as $$
declare h text;
begin
  if auth.uid() is null then raise exception 'not_authenticated'; end if;
  if p_new is null or length(p_new) < 6 then raise exception 'password_too_short'; end if;
  select encrypted_password into h from auth.users where id = auth.uid();
  if h is null or h <> extensions.crypt(p_old, h) then raise exception 'wrong_password'; end if;
  update auth.users set encrypted_password = extensions.crypt(p_new, extensions.gen_salt('bf')), updated_at = now() where id = auth.uid();
end $$;

grant execute on function public.list_local_users(), public.admin_set_user_role(uuid,text), public.admin_set_user_active(uuid,boolean),
  public.admin_update_user_display_name(uuid,text), public.change_my_password(text,text) to authenticated;
revoke execute on function public.list_local_users(), public.admin_set_user_role(uuid,text), public.admin_set_user_active(uuid,boolean),
  public.admin_update_user_display_name(uuid,text), public.change_my_password(text,text) from public, anon;

-- ล็อก EXECUTE ฟังก์ชันที่ไม่ควรเปิด anon
revoke execute on function public.admin_create_local_user(text,text,text), public.admin_delete_local_user(uuid),
  public.admin_reset_local_user_password(uuid,text), public.join_trip_by_code(text), public.is_admin(), public.is_trip_member(uuid) from public, anon;
grant execute on function public.admin_create_local_user(text,text,text), public.admin_delete_local_user(uuid),
  public.admin_reset_local_user_password(uuid,text), public.join_trip_by_code(text), public.is_admin(), public.is_trip_member(uuid) to authenticated;
revoke execute on function public.handle_new_trip_membership() from public, anon, authenticated;
revoke execute on function public.bootstrap_first_admin(text,text,text) from public, authenticated;
grant execute on function public.bootstrap_first_admin(text,text,text) to anon;
revoke execute on function public.has_admin() from public;
grant execute on function public.has_admin() to anon, authenticated;

