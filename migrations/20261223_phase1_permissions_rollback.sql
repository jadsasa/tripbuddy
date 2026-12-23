-- ROLLBACK สำหรับ 20261223_phase1_permissions.sql: คืนนิยามฟังก์ชัน สิทธิ์ และ policy เดิม

begin;

CREATE OR REPLACE FUNCTION public.add_users_to_trip(p_trip_id uuid, p_user_ids uuid[], p_access text DEFAULT 'member'::text)
 RETURNS integer
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare u uuid; n int := 0; v_names text := '';
begin
  if auth.uid() is null then raise exception 'not_authenticated'; end if;
  if not (public.is_admin() or public.is_trip_owner(p_trip_id)) then raise exception 'not_owner'; end if;
  if p_access not in ('member','viewer') then raise exception 'invalid_role'; end if;
  if not exists (select 1 from public.trip_trips where id = p_trip_id) then raise exception 'trip_not_found'; end if;
  foreach u in array coalesce(p_user_ids, '{}') loop
    if exists (select 1 from public.profiles where id = u and is_active) then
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

-- ACL เดิม: postgres=X/postgres authenticated=X/postgres service_role=X/postgres

CREATE OR REPLACE FUNCTION public.admin_add_user_to_trip(p_trip_id uuid, p_user_id uuid)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
begin
  if not public.is_admin() then raise exception 'not_admin'; end if;
  if not exists (select 1 from public.trip_trips where id = p_trip_id) then raise exception 'trip_not_found'; end if;
  if not exists (select 1 from public.profiles where id = p_user_id and is_active) then raise exception 'user_not_found'; end if;
  insert into public.trip_memberships(trip_id, user_id, role) values (p_trip_id, p_user_id, 'member') on conflict (trip_id, user_id) do nothing;
  perform public._link_member(p_trip_id, p_user_id);
end $function$;

-- ACL เดิม: postgres=X/postgres authenticated=X/postgres service_role=X/postgres

CREATE OR REPLACE FUNCTION public.admin_create_local_user(p_username text, p_password text, p_display_name text DEFAULT ''::text)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'auth', 'extensions'
AS $function$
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
  insert into public.profiles (id, username, display_name, role, must_change_password) values (v_uid, v_username, v_display, 'member', true);
  return jsonb_build_object('id', v_uid, 'username', v_username, 'display_name', v_display);
end $function$;

-- ACL เดิม: postgres=X/postgres authenticated=X/postgres service_role=X/postgres

CREATE OR REPLACE FUNCTION public.admin_remove_user_from_trip(p_trip_id uuid, p_user_id uuid)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
begin
  if not public.is_admin() then raise exception 'not_admin'; end if;
  if exists (select 1 from public.trip_memberships where trip_id = p_trip_id and user_id = p_user_id and role = 'owner') then raise exception 'cannot_remove_owner'; end if;
  delete from public.trip_memberships where trip_id = p_trip_id and user_id = p_user_id;
  update public.trip_members set user_id = null where trip_id = p_trip_id and user_id = p_user_id;
end $function$;

-- ACL เดิม: postgres=X/postgres authenticated=X/postgres service_role=X/postgres

CREATE OR REPLACE FUNCTION public.block_open_signup()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
begin
  if coalesce(current_setting('app.allow_user_create', true), '') = '1' then
    return new;
  end if;
  if not public._signup_enabled() then raise exception 'signup_disabled'; end if;
  if lower(coalesce(new.email, '')) like '%@local.tripbuddy.app' or coalesce(new.email, '') = '' then
    raise exception 'signup_disabled';
  end if;
  if (select count(*) from public.profiles where signup_source <> 'admin' and created_at > now() - interval '1 hour') >= 30 then
    raise exception 'signup_rate_limited';
  end if;
  return new;
end $function$;

-- ACL เดิม: postgres=X/postgres service_role=X/postgres

CREATE OR REPLACE FUNCTION public.can_access_asset(p_name text)
 RETURNS boolean
 LANGUAGE plpgsql
 STABLE
 SET search_path TO 'public', 'storage'
AS $function$
declare v uuid;
begin
  begin
    v := ((storage.foldername(p_name))[1])::uuid;
  exception when others then
    return false;
  end;
  return public.is_trip_member(v);
end $function$;

-- ACL เดิม: postgres=X/postgres authenticated=X/postgres service_role=X/postgres

CREATE OR REPLACE FUNCTION public.create_trip_invite(p_trip_id uuid, p_access text DEFAULT 'member'::text, p_days integer DEFAULT 7, p_max_uses integer DEFAULT NULL::integer)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare v public.trip_invites;
begin
  if auth.uid() is null then raise exception 'not_authenticated'; end if;
  if not (public.is_admin() or public.is_trip_owner(p_trip_id)) then raise exception 'not_owner'; end if;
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

-- ACL เดิม: postgres=X/postgres authenticated=X/postgres service_role=X/postgres

CREATE OR REPLACE FUNCTION public.enforce_trip_limit()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
begin
  if auth.uid() is not null and not public.is_admin()
     and (select count(*) from public.trip_trips where created_by = auth.uid()) >= 20 then
    raise exception 'trip_limit';
  end if;
  return new;
end $function$;

-- ACL เดิม: postgres=X/postgres service_role=X/postgres

CREATE OR REPLACE FUNCTION public.get_signup_settings()
 RETURNS jsonb
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
  select jsonb_build_object('signup_enabled', public._signup_enabled());
$function$;

-- ACL เดิม: postgres=X/postgres anon=X/postgres authenticated=X/postgres service_role=X/postgres

CREATE OR REPLACE FUNCTION public.handle_auth_signup()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare v_uname text; v_display text;
begin
  if coalesce(new.raw_user_meta_data->>'local_user', '') = 'true' then return new; end if;
  if exists (select 1 from public.profiles where id = new.id) then return new; end if;
  v_uname := public._unique_username(split_part(coalesce(new.email, ''), '@', 1));
  v_display := left(coalesce(nullif(trim(new.raw_user_meta_data->>'display_name'), ''), v_uname), 60);
  insert into public.profiles(id, username, display_name, role, must_change_password, signup_source)
  values (new.id, v_uname, v_display, 'member', false, 'email');
  return new;
end $function$;

-- ACL เดิม: postgres=X/postgres service_role=X/postgres

CREATE OR REPLACE FUNCTION public.list_addable_users(p_trip_id uuid)
 RETURNS TABLE(id uuid, username text, display_name text)
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
begin
  if auth.uid() is null then raise exception 'not_authenticated'; end if;
  if not (public.is_admin() or public.is_trip_owner(p_trip_id)) then raise exception 'not_owner'; end if;
  return query
    select p.id, p.username::text, coalesce(nullif(p.display_name,''), p.username::text)
    from public.profiles p
    where p.is_active
      and not exists (select 1 from public.trip_memberships m where m.trip_id = p_trip_id and m.user_id = p.id)
      and (public.is_admin() or exists (
        select 1 from public.trip_memberships a join public.trip_memberships b on a.trip_id = b.trip_id
        where a.user_id = auth.uid() and b.user_id = p.id))
    order by 3;
end $function$;

-- ACL เดิม: postgres=X/postgres authenticated=X/postgres service_role=X/postgres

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
      and (public.is_admin() or exists (
        select 1 from public.trip_memberships a join public.trip_memberships b on a.trip_id = b.trip_id
        where a.user_id = auth.uid() and b.user_id = p.id))
    order by 3;
end $function$;

-- ACL เดิม: postgres=X/postgres authenticated=X/postgres service_role=X/postgres

CREATE OR REPLACE FUNCTION public.remove_trip_member(p_trip_id uuid, p_member_id uuid)
 RETURNS text
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
begin
  if auth.uid() is null then raise exception 'not_authenticated'; end if;
  if not (public.is_admin() or public.is_trip_owner(p_trip_id)) then raise exception 'not_owner'; end if;
  return public._remove_member_core(p_trip_id, p_member_id);
end $function$;

-- ACL เดิม: postgres=X/postgres authenticated=X/postgres service_role=X/postgres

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
  if not (public.is_admin() or public.is_trip_owner(v_trip)) then raise exception 'not_owner'; end if;
  update public.trip_invites set revoked_at = now() where id = p_invite_id and revoked_at is null;
  perform public._trip_log(v_trip, 'delete', 'member', 'ยกเลิกลิงก์เชิญ');
end $function$;

-- ACL เดิม: postgres=X/postgres authenticated=X/postgres service_role=X/postgres

CREATE OR REPLACE FUNCTION public.self_signup_local(p_username text, p_password text, p_display_name text DEFAULT ''::text)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'auth', 'extensions'
AS $function$
declare
  v_username text := lower(trim(coalesce(p_username, '')));
  v_email text;
  v_uid uuid;
  v_display text := left(coalesce(nullif(trim(p_display_name), ''), lower(trim(coalesce(p_username, '')))), 60);
begin
  if not public._signup_enabled() then raise exception 'signup_disabled'; end if;
  if length(v_username) < 3 then raise exception 'username_too_short'; end if;
  if length(v_username) > 32 or v_username !~ '^[a-z0-9._-]+$' then raise exception 'username_invalid'; end if;
  if p_password is null or length(p_password) < 6 then raise exception 'password_too_short'; end if;
  if (select count(*) from public.profiles where signup_source <> 'admin' and created_at > now() - interval '1 hour') >= 30 then
    raise exception 'signup_rate_limited';
  end if;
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
  insert into public.profiles (id, username, display_name, role, must_change_password, signup_source)
  values (v_uid, v_username, v_display, 'member', false, 'username');
  return jsonb_build_object('username', v_username);
end $function$;

-- ACL เดิม: postgres=X/postgres anon=X/postgres authenticated=X/postgres service_role=X/postgres

CREATE OR REPLACE FUNCTION public.set_trip_member_access(p_trip_id uuid, p_user_id uuid, p_role text)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare v_name text;
begin
  if auth.uid() is null then raise exception 'not_authenticated'; end if;
  if not (public.is_admin() or public.is_trip_owner(p_trip_id)) then raise exception 'not_owner'; end if;
  if p_role not in ('member','viewer') then raise exception 'invalid_role'; end if;
  if exists (select 1 from public.trip_memberships where trip_id = p_trip_id and user_id = p_user_id and role = 'owner') then raise exception 'cannot_change_owner'; end if;
  update public.trip_memberships set role = p_role where trip_id = p_trip_id and user_id = p_user_id;
  if not found then raise exception 'not_member'; end if;
  select coalesce(nullif(display_name,''), username::text) into v_name from public.profiles where id = p_user_id;
  perform public._trip_log(p_trip_id, 'update', 'member', 'เปลี่ยนสิทธิ์ "' || coalesce(v_name,'') || '" เป็น ' || case when p_role = 'viewer' then 'ผู้ดูอย่างเดียว' else 'สมาชิก' end);
end $function$;

-- ACL เดิม: postgres=X/postgres authenticated=X/postgres service_role=X/postgres

CREATE OR REPLACE FUNCTION public.transfer_trip_ownership(p_trip_id uuid, p_new_owner uuid)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare v_name text;
begin
  if auth.uid() is null then raise exception 'not_authenticated'; end if;
  if not (public.is_admin() or public.is_trip_owner(p_trip_id)) then raise exception 'not_owner'; end if;
  if not exists (select 1 from public.trip_memberships where trip_id = p_trip_id and user_id = p_new_owner) then raise exception 'not_member'; end if;
  if not exists (select 1 from public.profiles where id = p_new_owner and is_active) then raise exception 'user_not_found'; end if;
  update public.trip_memberships set role = 'member' where trip_id = p_trip_id and role = 'owner' and user_id <> p_new_owner;
  update public.trip_memberships set role = 'owner' where trip_id = p_trip_id and user_id = p_new_owner;
  update public.trip_trips set created_by = p_new_owner, updated_at = now() where id = p_trip_id;
  select coalesce(nullif(display_name,''), username::text) into v_name from public.profiles where id = p_new_owner;
  perform public._trip_log(p_trip_id, 'update', 'member', 'โอนหัวหน้าทริปให้ "' || coalesce(v_name,'') || '"');
end $function$;

-- ACL เดิม: postgres=X/postgres authenticated=X/postgres service_role=X/postgres

-- policy เดิม
drop policy if exists trip_invites_select on public.trip_invites;
create policy trip_invites_select on public.trip_invites for select to authenticated using (public.is_trip_owner(trip_id) or public.is_admin());
drop policy if exists trip_assets_insert on storage.objects;
create policy trip_assets_insert on storage.objects for insert to authenticated with check ((bucket_id = 'trip-assets'::text) AND can_access_asset(name));
drop policy if exists trip_assets_update on storage.objects;
create policy trip_assets_update on storage.objects for update to authenticated using ((bucket_id = 'trip-assets'::text) AND can_access_asset(name) AND (owner = auth.uid())) with check ((bucket_id = 'trip-assets'::text) AND can_access_asset(name));
drop policy if exists trip_assets_delete on storage.objects;
create policy trip_assets_delete on storage.objects for delete to authenticated using ((bucket_id = 'trip-assets'::text) AND can_access_asset(name) AND ((owner = auth.uid()) OR is_trip_owner(((storage.foldername(name))[1])::uuid)));

-- สิทธิ์เดิม
grant execute on function public.admin_add_user_to_trip(uuid, uuid) to authenticated;
grant execute on function public.admin_remove_user_from_trip(uuid, uuid) to authenticated;
grant execute on function public.admin_create_local_user(text, text, text) to authenticated;
grant execute on function public.self_signup_local(text, text, text) to anon, authenticated;

-- ของใหม่ที่เพิ่มใน phase 1
drop function if exists public.username_available(text);
drop function if exists public.login_lookup(text, text);
drop function if exists public.verify_my_password(text);
drop function if exists public.admin_set_admin_contact(text);
drop function if exists public.can_write_asset(text);
drop table if exists public.login_attempts;
delete from public.app_settings where key = 'admin_contact';
commit;
