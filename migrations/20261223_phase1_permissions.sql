-- Phase 1: สิทธิ์และบัญชี (TripBuddy) — ย้อนกลับด้วย 20261223_phase1_permissions_rollback.sql
-- ข้อ 1,2,4,5,7,8,9 + จำกัด 20 ทริปทุกคน

-- ===== ข้อ 7/8: ตัดสิทธิ์พิเศษของผู้ดูแลระบบออกจากฟังก์ชันของทริป =====
CREATE OR REPLACE FUNCTION public.create_trip_invite(p_trip_id uuid, p_access text DEFAULT 'member'::text, p_days integer DEFAULT 7, p_max_uses integer DEFAULT NULL::integer)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare v public.trip_invites;
begin
  if auth.uid() is null then raise exception 'not_authenticated'; end if;
  if not (public.is_trip_owner(p_trip_id)) then raise exception 'not_owner'; end if;
  if p_access not in ('member', 'viewer') then raise exception 'invalid_role'; end if;
  if p_days is null or p_days < 1 or p_days > 30 then raise exception 'invalid_days'; end if;
  if p_max_uses is not null and (p_max_uses < 1 or p_max_uses > 100) then raise exception 'invalid_max_uses'; end if;
  if (select count(*) from public.trip_invites where trip_id = p_trip_id and revoked_at is null and expires_at > now()) >= 20 then
    raise exception 'too_many_invites';
  end if;
  insert into public.trip_invites(trip_id, access, expires_at, max_uses, created_by)
  values (p_trip_id, p_access, now() + make_interval(days => p_days), p_max_uses, auth.uid())
  returning * into v;
  perform public._trip_log(p_trip_id, 'create', 'member', 'สร้างลิงก์เชิญ (' || case when p_access = 'viewer' then 'ดูอย่างเดียว' else 'สมาชิก' end || ', ' || p_days || ' วัน)');
  return jsonb_build_object('id', v.id, 'token', v.token, 'expires_at', v.expires_at, 'access', v.access, 'max_uses', v.max_uses);
end $function$;

CREATE OR REPLACE FUNCTION public.revoke_trip_invite(p_invite_id uuid)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare v_trip uuid;
begin
  if auth.uid() is null then raise exception 'not_authenticated'; end if;
  select trip_id into v_trip from public.trip_invites where id = p_invite_id;
  if v_trip is null then raise exception 'invite_not_found'; end if;
  if not (public.is_trip_owner(v_trip)) then raise exception 'not_owner'; end if;
  update public.trip_invites set revoked_at = now() where id = p_invite_id and revoked_at is null;
  perform public._trip_log(v_trip, 'delete', 'member', 'ยกเลิกลิงก์เชิญ');
end $function$;

CREATE OR REPLACE FUNCTION public.list_addable_users(p_trip_id uuid)
 RETURNS TABLE(id uuid, username text, display_name text)
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
begin
  if auth.uid() is null then raise exception 'not_authenticated'; end if;
  if not (public.is_trip_owner(p_trip_id)) then raise exception 'not_owner'; end if;
  return query
    select p.id, p.username::text, coalesce(nullif(p.display_name,''), p.username::text)
    from public.profiles p
    where p.is_active
      and not exists (select 1 from public.trip_memberships m where m.trip_id = p_trip_id and m.user_id = p.id)
      and (exists (
        select 1 from public.trip_memberships a join public.trip_memberships b on a.trip_id = b.trip_id
        where a.user_id = auth.uid() and b.user_id = p.id))
    order by 3;
end $function$;

CREATE OR REPLACE FUNCTION public.list_pickable_users()
 RETURNS TABLE(id uuid, username text, display_name text)
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
begin
  if auth.uid() is null then raise exception 'not_authenticated'; end if;
  return query select p.id, p.username::text, coalesce(nullif(p.display_name,''), p.username::text)
    from public.profiles p
    where p.is_active and p.id <> auth.uid()
      and (exists (
        select 1 from public.trip_memberships a join public.trip_memberships b on a.trip_id = b.trip_id
        where a.user_id = auth.uid() and b.user_id = p.id))
    order by 3;
end $function$;

CREATE OR REPLACE FUNCTION public.remove_trip_member(p_trip_id uuid, p_member_id uuid)
 RETURNS text
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
begin
  if auth.uid() is null then raise exception 'not_authenticated'; end if;
  if not (public.is_trip_owner(p_trip_id)) then raise exception 'not_owner'; end if;
  return public._remove_member_core(p_trip_id, p_member_id);
end $function$;

CREATE OR REPLACE FUNCTION public.set_trip_member_access(p_trip_id uuid, p_user_id uuid, p_role text)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare v_name text;
begin
  if auth.uid() is null then raise exception 'not_authenticated'; end if;
  if not (public.is_trip_owner(p_trip_id)) then raise exception 'not_owner'; end if;
  if p_role not in ('member','viewer') then raise exception 'invalid_role'; end if;
  if exists (select 1 from public.trip_memberships where trip_id = p_trip_id and user_id = p_user_id and role = 'owner') then raise exception 'cannot_change_owner'; end if;
  update public.trip_memberships set role = p_role where trip_id = p_trip_id and user_id = p_user_id;
  if not found then raise exception 'not_member'; end if;
  select coalesce(nullif(display_name,''), username::text) into v_name from public.profiles where id = p_user_id;
  perform public._trip_log(p_trip_id, 'update', 'member', 'เปลี่ยนสิทธิ์ "' || coalesce(v_name,'') || '" เป็น ' || case when p_role = 'viewer' then 'ผู้ดูอย่างเดียว' else 'สมาชิก' end);
end $function$;

CREATE OR REPLACE FUNCTION public.transfer_trip_ownership(p_trip_id uuid, p_new_owner uuid)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare v_name text;
begin
  if auth.uid() is null then raise exception 'not_authenticated'; end if;
  if not (public.is_trip_owner(p_trip_id)) then raise exception 'not_owner'; end if;
  if not exists (select 1 from public.trip_memberships where trip_id = p_trip_id and user_id = p_new_owner) then raise exception 'not_member'; end if;
  if not exists (select 1 from public.profiles where id = p_new_owner and is_active) then raise exception 'user_not_found'; end if;
  update public.trip_memberships set role = 'member' where trip_id = p_trip_id and role = 'owner' and user_id <> p_new_owner;
  update public.trip_memberships set role = 'owner' where trip_id = p_trip_id and user_id = p_new_owner;
  update public.trip_trips set created_by = p_new_owner, updated_at = now() where id = p_trip_id;
  select coalesce(nullif(display_name,''), username::text) into v_name from public.profiles where id = p_new_owner;
  perform public._trip_log(p_trip_id, 'update', 'member', 'โอนหัวหน้าทริปให้ "' || coalesce(v_name,'') || '"');
end $function$;

CREATE OR REPLACE FUNCTION public.enforce_trip_limit()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
begin
  if auth.uid() is not null
     and (select count(*) from public.trip_trips where created_by = auth.uid()) >= 20 then
    raise exception 'trip_limit';
  end if;
  return new;
end $function$;

CREATE OR REPLACE FUNCTION public.add_users_to_trip(p_trip_id uuid, p_user_ids uuid[], p_access text DEFAULT 'member'::text)
 RETURNS integer
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare u uuid; n int := 0; v_names text := '';
begin
  if auth.uid() is null then raise exception 'not_authenticated'; end if;
  if not (public.is_trip_owner(p_trip_id)) then raise exception 'not_owner'; end if;
  if p_access not in ('member','viewer') then raise exception 'invalid_role'; end if;
  if not exists (select 1 from public.trip_trips where id = p_trip_id) then raise exception 'trip_not_found'; end if;
  foreach u in array coalesce(p_user_ids, '{}') loop
    -- เพิ่มได้เฉพาะคนที่เคยร่วมทริปกับหัวหน้าทริปมาก่อน คนอื่นต้องเข้าผ่านลิงก์เชิญ
    if exists (select 1 from public.profiles where id = u and is_active)
       and exists (select 1 from public.trip_memberships a join public.trip_memberships b on a.trip_id = b.trip_id
                   where a.user_id = auth.uid() and b.user_id = u) then
      insert into public.trip_memberships(trip_id, user_id, role) values (p_trip_id, u, p_access) on conflict (trip_id, user_id) do nothing;
      perform public._link_member(p_trip_id, u);
      v_names := v_names || case when v_names = '' then '' else ', ' end || (select coalesce(nullif(display_name,''), username::text) from public.profiles where id = u);
      n := n + 1;
    end if;
  end loop;
  if n > 0 then
    perform public._trip_log(p_trip_id, 'create', 'member', 'เพิ่มสมาชิก ' || n || ' คน: ' || v_names || case when p_access = 'viewer' then ' (ผู้ดูอย่างเดียว)' else '' end);
  end if;
  return n;
end $function$;

drop policy if exists trip_invites_select on public.trip_invites;
create policy trip_invites_select on public.trip_invites for select to authenticated
  using (public.is_trip_owner(trip_id));

-- ฟังก์ชันจัดการทริปของผู้ดูแลระบบ: ปิด (ข้อ 7) / สร้างบัญชีให้คนอื่น: ปิด (ข้อ 5)
revoke execute on function public.admin_add_user_to_trip(uuid, uuid) from authenticated;
revoke execute on function public.admin_remove_user_from_trip(uuid, uuid) from authenticated;
revoke execute on function public.admin_create_local_user(text, text, text) from authenticated;

-- ===== ข้อ 1: สมัครด้วยอีเมลเท่านั้น =====
revoke execute on function public.self_signup_local(text, text, text) from anon, authenticated;

create or replace function public.username_available(p_username text) returns boolean
language sql stable security definer set search_path = public as $$
  select lower(trim(coalesce(p_username, ''))) ~ '^[a-z0-9._-]{3,32}$'
     and not exists (select 1 from public.profiles where username = lower(trim(p_username)));
$$;
revoke all on function public.username_available(text) from public;
grant execute on function public.username_available(text) to anon, authenticated;

-- สมัครด้วยอีเมล: ใช้ชื่อผู้ใช้ที่ผู้สมัครตั้ง (ถ้าซ้ำ → สมัครไม่สำเร็จ)
create or replace function public.handle_auth_signup() returns trigger
language plpgsql security definer set search_path = public as $$
declare v_uname text; v_display text; v_want text;
begin
  if coalesce(new.raw_user_meta_data->>'local_user', '') = 'true' then return new; end if;
  if exists (select 1 from public.profiles where id = new.id) then return new; end if;
  v_want := lower(trim(coalesce(new.raw_user_meta_data->>'username', '')));
  if v_want <> '' then
    if v_want !~ '^[a-z0-9._-]{3,32}$' then raise exception 'username_invalid'; end if;
    if exists (select 1 from public.profiles where username = v_want) then raise exception 'username_exists'; end if;
    v_uname := v_want;
  else
    v_uname := public._unique_username(split_part(coalesce(new.email, ''), '@', 1));
  end if;
  v_display := left(coalesce(nullif(trim(new.raw_user_meta_data->>'display_name'), ''), v_uname), 60);
  insert into public.profiles(id, username, display_name, role, must_change_password, signup_source)
  values (new.id, v_uname, v_display, 'member', false, 'email');
  return new;
end $$;

-- ===== ข้อ 2: ล็อกอินด้วยชื่อผู้ใช้ โดยไม่เปิดเผยอีเมล =====
create table if not exists public.login_attempts (
  username text primary key,
  fails int not null default 0,
  locked_until timestamptz,
  updated_at timestamptz not null default now()
);
alter table public.login_attempts enable row level security;

-- คืนอีเมลให้เฉพาะคนที่ใส่รหัสผ่านถูก (ผิดเกิน 10 ครั้ง ล็อก 15 นาที)
create or replace function public.login_lookup(p_username text, p_password text) returns text
language plpgsql security definer set search_path = public, auth, extensions as $$
declare v_u text := lower(trim(coalesce(p_username, ''))); v_email text; v_hash text; a public.login_attempts;
begin
  if v_u = '' or coalesce(p_password, '') = '' then return null; end if;
  select * into a from public.login_attempts where username = v_u;
  if a.locked_until is not null and a.locked_until > now() then raise exception 'login_locked'; end if;
  select u.email, u.encrypted_password into v_email, v_hash
    from public.profiles p join auth.users u on u.id = p.id where p.username = v_u;
  if v_hash is not null and v_hash <> '' and extensions.crypt(p_password, v_hash) = v_hash then
    delete from public.login_attempts where username = v_u;
    return v_email;
  end if;
  insert into public.login_attempts(username, fails, updated_at) values (v_u, 1, now())
  on conflict (username) do update set
    fails = case when login_attempts.updated_at < now() - interval '15 minutes' then 1 else login_attempts.fails + 1 end,
    locked_until = case when (case when login_attempts.updated_at < now() - interval '15 minutes' then 1 else login_attempts.fails + 1 end) >= 10
                        then now() + interval '15 minutes' else null end,
    updated_at = now();
  return null;
end $$;
revoke all on function public.login_lookup(text, text) from public;
grant execute on function public.login_lookup(text, text) to anon, authenticated;

-- ===== ระยะที่ 2 (ก): ตรวจรหัสผ่านปัจจุบันก่อนเปลี่ยนอีเมล =====
create or replace function public.verify_my_password(p_password text) returns boolean
language plpgsql security definer set search_path = public, auth, extensions as $$
declare v_hash text; v_u text;
begin
  if auth.uid() is null then raise exception 'not_authenticated'; end if;
  select username into v_u from public.profiles where id = auth.uid();
  if exists (select 1 from public.login_attempts where username = v_u and locked_until > now()) then raise exception 'login_locked'; end if;
  select encrypted_password into v_hash from auth.users where id = auth.uid();
  if v_hash is not null and extensions.crypt(coalesce(p_password, ''), v_hash) = v_hash then return true; end if;
  insert into public.login_attempts(username, fails, updated_at) values (v_u, 1, now())
  on conflict (username) do update set fails = login_attempts.fails + 1,
    locked_until = case when login_attempts.fails + 1 >= 10 then now() + interval '15 minutes' else null end, updated_at = now();
  return false;
end $$;
revoke all on function public.verify_my_password(text) from public, anon;
grant execute on function public.verify_my_password(text) to authenticated;

-- ===== จำกัด 20 ทริปทุกคน + ช่องทางติดต่อผู้ดูแลระบบ =====
insert into public.app_settings(key, value) values ('admin_contact', '""'::jsonb) on conflict (key) do nothing;
create or replace function public.get_signup_settings() returns jsonb
language sql stable security definer set search_path = public as $$
  select jsonb_build_object('signup_enabled', public._signup_enabled(),
    'admin_contact', coalesce((select value #>> '{}' from public.app_settings where key = 'admin_contact'), ''),
    'trip_limit', 20);
$$;
create or replace function public.admin_set_admin_contact(p_contact text) returns void
language plpgsql security definer set search_path = public as $$
begin
  if auth.uid() is null then raise exception 'not_authenticated'; end if;
  if not public.is_admin() then raise exception 'not_admin'; end if;
  insert into public.app_settings(key, value, updated_at) values ('admin_contact', to_jsonb(left(trim(coalesce(p_contact, '')), 200)), now())
  on conflict (key) do update set value = excluded.value, updated_at = now();
end $$;
revoke all on function public.admin_set_admin_contact(text) from public, anon;
grant execute on function public.admin_set_admin_contact(text) to authenticated;

-- ===== ข้อ 9: viewer อ่านไฟล์ได้ แต่อัปโหลด/แก้/ลบไม่ได้ =====
create or replace function public.can_write_asset(p_name text) returns boolean
language plpgsql stable set search_path = public, storage as $$
declare v uuid;
begin
  begin v := ((storage.foldername(p_name))[1])::uuid; exception when others then return false; end;
  return public.can_write_trip(v);
end $$;
revoke all on function public.can_write_asset(text) from public, anon;
grant execute on function public.can_write_asset(text) to authenticated;

drop policy if exists trip_assets_insert on storage.objects;
create policy trip_assets_insert on storage.objects for insert to authenticated
  with check (bucket_id = 'trip-assets' and public.can_write_asset(name));
drop policy if exists trip_assets_update on storage.objects;
create policy trip_assets_update on storage.objects for update to authenticated
  using (bucket_id = 'trip-assets' and public.can_write_asset(name) and owner = auth.uid())
  with check (bucket_id = 'trip-assets' and public.can_write_asset(name));
drop policy if exists trip_assets_delete on storage.objects;
create policy trip_assets_delete on storage.objects for delete to authenticated
  using (bucket_id = 'trip-assets' and public.can_write_asset(name)
         and (owner = auth.uid() or public.is_trip_owner(((storage.foldername(name))[1])::uuid)));
