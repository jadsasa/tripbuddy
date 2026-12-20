-- เปิดให้สมัครเอง (อีเมล+ยืนยัน หรือ ชื่อผู้ใช้+รหัสผ่าน), ลิงก์เชิญเข้าทริป, จำกัดทริปต่อคน, สวิตช์ Admin

-- 1) การตั้งค่าระบบ
create table if not exists public.app_settings (
  key text primary key,
  value jsonb not null,
  updated_at timestamptz not null default now()
);
alter table public.app_settings enable row level security;
insert into public.app_settings(key, value) values ('signup_enabled', 'true'::jsonb) on conflict (key) do nothing;

create or replace function public._signup_enabled() returns boolean
language sql stable security definer set search_path = public as $$
  select coalesce((select (value)::text::boolean from public.app_settings where key = 'signup_enabled'), false);
$$;
revoke all on function public._signup_enabled() from public, anon, authenticated;

create or replace function public.get_signup_settings() returns jsonb
language sql stable security definer set search_path = public as $$
  select jsonb_build_object('signup_enabled', public._signup_enabled());
$$;
revoke all on function public.get_signup_settings() from public;
grant execute on function public.get_signup_settings() to anon, authenticated;

create or replace function public.admin_set_signup_enabled(p_enabled boolean) returns void
language plpgsql security definer set search_path = public as $$
begin
  if auth.uid() is null then raise exception 'not_authenticated'; end if;
  if not public.is_admin() then raise exception 'not_admin'; end if;
  insert into public.app_settings(key, value, updated_at) values ('signup_enabled', to_jsonb(coalesce(p_enabled, false)), now())
  on conflict (key) do update set value = excluded.value, updated_at = now();
end $$;
revoke all on function public.admin_set_signup_enabled(boolean) from public, anon;
grant execute on function public.admin_set_signup_enabled(boolean) to authenticated;

-- 2) ที่มาของบัญชี
alter table public.profiles add column if not exists signup_source text not null default 'admin';

-- 3) ตัวกันการสมัคร: ผ่านเมื่อเป็นงานของ RPC หรือเปิดการสมัครอยู่ (ไม่ให้สมัครด้วยโดเมนภายใน)
create or replace function public.block_open_signup() returns trigger
language plpgsql security definer set search_path = public as $$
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
end $$;
revoke all on function public.block_open_signup() from public, anon, authenticated;

-- 4) สร้าง profile ให้ผู้ที่สมัครด้วยอีเมล
create or replace function public._unique_username(p_base text) returns text
language plpgsql security definer set search_path = public as $$
declare v_base text; v_try text; i int := 0;
begin
  v_base := regexp_replace(lower(coalesce(p_base, '')), '[^a-z0-9._-]', '', 'g');
  v_base := left(v_base, 24);
  if length(v_base) < 3 then v_base := 'user' || v_base; end if;
  v_try := v_base;
  while exists (select 1 from public.profiles where username = v_try) loop
    i := i + 1;
    v_try := v_base || (100 + floor(random() * 9900))::int::text;
    if i > 20 then v_try := v_base || replace(gen_random_uuid()::text, '-', ''); exit; end if;
  end loop;
  return v_try;
end $$;
revoke all on function public._unique_username(text) from public, anon, authenticated;

create or replace function public.handle_auth_signup() returns trigger
language plpgsql security definer set search_path = public as $$
declare v_uname text; v_display text;
begin
  if coalesce(new.raw_user_meta_data->>'local_user', '') = 'true' then return new; end if;
  if exists (select 1 from public.profiles where id = new.id) then return new; end if;
  v_uname := public._unique_username(split_part(coalesce(new.email, ''), '@', 1));
  v_display := left(coalesce(nullif(trim(new.raw_user_meta_data->>'display_name'), ''), v_uname), 60);
  insert into public.profiles(id, username, display_name, role, must_change_password, signup_source)
  values (new.id, v_uname, v_display, 'member', false, 'email');
  return new;
end $$;
revoke all on function public.handle_auth_signup() from public, anon, authenticated;

drop trigger if exists trg_handle_auth_signup on auth.users;
create trigger trg_handle_auth_signup after insert on auth.users
  for each row execute function public.handle_auth_signup();

-- 5) สมัครด้วยชื่อผู้ใช้ + รหัสผ่าน
create or replace function public.self_signup_local(p_username text, p_password text, p_display_name text default '')
returns jsonb
language plpgsql security definer set search_path = public, auth, extensions as $$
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
end $$;
revoke all on function public.self_signup_local(text, text, text) from public;
grant execute on function public.self_signup_local(text, text, text) to anon, authenticated;

-- 6) จำกัดจำนวนทริปที่สร้างได้ต่อคน (Admin ไม่จำกัด)
create or replace function public.enforce_trip_limit() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if auth.uid() is not null and not public.is_admin()
     and (select count(*) from public.trip_trips where created_by = auth.uid()) >= 20 then
    raise exception 'trip_limit';
  end if;
  return new;
end $$;
revoke all on function public.enforce_trip_limit() from public, anon, authenticated;
drop trigger if exists trg_enforce_trip_limit on public.trip_trips;
create trigger trg_enforce_trip_limit before insert on public.trip_trips
  for each row execute function public.enforce_trip_limit();

-- 7) รายชื่อที่เลือกเพิ่มได้: Admin เห็นทุกคน, คนทั่วไปเห็นเฉพาะคนที่เคยร่วมทริปด้วย
create or replace function public.list_addable_users(p_trip_id uuid)
returns table(id uuid, username text, display_name text)
language plpgsql stable security definer set search_path = public as $$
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
end $$;

create or replace function public.list_pickable_users()
returns table(id uuid, username text, display_name text)
language plpgsql stable security definer set search_path = public as $$
begin
  if auth.uid() is null then raise exception 'not_authenticated'; end if;
  return query select p.id, p.username::text, coalesce(nullif(p.display_name,''), p.username::text)
    from public.profiles p
    where p.is_active and p.id <> auth.uid()
      and (public.is_admin() or exists (
        select 1 from public.trip_memberships a join public.trip_memberships b on a.trip_id = b.trip_id
        where a.user_id = auth.uid() and b.user_id = p.id))
    order by 3;
end $$;

-- 8) ลิงก์เชิญ
create table if not exists public.trip_invites (
  id uuid primary key default gen_random_uuid(),
  trip_id uuid not null references public.trip_trips(id) on delete cascade,
  token text not null unique default encode(extensions.gen_random_bytes(12), 'hex'),
  access text not null default 'member' check (access in ('member', 'viewer')),
  created_by uuid not null default auth.uid(),
  created_at timestamptz not null default now(),
  expires_at timestamptz not null,
  max_uses int check (max_uses is null or max_uses between 1 and 100),
  uses int not null default 0,
  revoked_at timestamptz
);
create index if not exists trip_invites_trip_idx on public.trip_invites(trip_id);
alter table public.trip_invites enable row level security;
drop policy if exists trip_invites_select on public.trip_invites;
create policy trip_invites_select on public.trip_invites for select to authenticated
  using (public.is_trip_owner(trip_id) or public.is_admin());

create or replace function public.create_trip_invite(p_trip_id uuid, p_access text default 'member', p_days int default 7, p_max_uses int default null)
returns jsonb
language plpgsql security definer set search_path = public as $$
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
end $$;
revoke all on function public.create_trip_invite(uuid, text, int, int) from public, anon;
grant execute on function public.create_trip_invite(uuid, text, int, int) to authenticated;

create or replace function public.revoke_trip_invite(p_invite_id uuid) returns void
language plpgsql security definer set search_path = public as $$
declare v_trip uuid;
begin
  if auth.uid() is null then raise exception 'not_authenticated'; end if;
  select trip_id into v_trip from public.trip_invites where id = p_invite_id;
  if v_trip is null then raise exception 'invite_not_found'; end if;
  if not (public.is_admin() or public.is_trip_owner(v_trip)) then raise exception 'not_owner'; end if;
  update public.trip_invites set revoked_at = now() where id = p_invite_id and revoked_at is null;
  perform public._trip_log(v_trip, 'delete', 'member', 'ยกเลิกลิงก์เชิญ');
end $$;
revoke all on function public.revoke_trip_invite(uuid) from public, anon;
grant execute on function public.revoke_trip_invite(uuid) to authenticated;

create or replace function public._invite_status(v public.trip_invites) returns text
language sql stable as $$
  select case
    when v.id is null then 'not_found'
    when v.revoked_at is not null then 'revoked'
    when v.expires_at <= now() then 'expired'
    when v.max_uses is not null and v.uses >= v.max_uses then 'used_up'
    else 'ok' end;
$$;
revoke all on function public._invite_status(public.trip_invites) from public, anon, authenticated;

create or replace function public.get_trip_invite(p_token text) returns jsonb
language plpgsql stable security definer set search_path = public as $$
declare v public.trip_invites; t public.trip_trips; v_status text; v_inviter text;
begin
  select * into v from public.trip_invites where token = lower(trim(coalesce(p_token, '')));
  v_status := public._invite_status(v);
  if v_status <> 'ok' then return jsonb_build_object('status', v_status); end if;
  select * into t from public.trip_trips where id = v.trip_id;
  select coalesce(nullif(display_name, ''), username::text) into v_inviter from public.profiles where id = v.created_by;
  return jsonb_build_object(
    'status', 'ok', 'trip_name', t.name, 'destination', t.destination,
    'start_date', t.start_date, 'end_date', t.end_date, 'cover_icon', t.cover_icon,
    'access', v.access, 'inviter', coalesce(v_inviter, ''),
    'already_member', case when auth.uid() is null then false
      else exists (select 1 from public.trip_memberships m where m.trip_id = v.trip_id and m.user_id = auth.uid()) end);
end $$;
revoke all on function public.get_trip_invite(text) from public;
grant execute on function public.get_trip_invite(text) to anon, authenticated;

create or replace function public.accept_trip_invite(p_token text) returns jsonb
language plpgsql security definer set search_path = public as $$
declare v public.trip_invites; v_status text; v_name text;
begin
  if auth.uid() is null then raise exception 'not_authenticated'; end if;
  if not exists (select 1 from public.profiles where id = auth.uid() and is_active) then raise exception 'user_inactive'; end if;
  select * into v from public.trip_invites where token = lower(trim(coalesce(p_token, ''))) for update;
  v_status := public._invite_status(v);
  if exists (select 1 from public.trip_memberships where trip_id = v.trip_id and user_id = auth.uid()) then
    return jsonb_build_object('status', 'already_member', 'trip_id', v.trip_id);
  end if;
  if v_status <> 'ok' then raise exception 'invite_%', v_status; end if;
  insert into public.trip_memberships(trip_id, user_id, role) values (v.trip_id, auth.uid(), v.access)
    on conflict (trip_id, user_id) do nothing;
  perform public._link_member(v.trip_id, auth.uid());
  update public.trip_invites set uses = uses + 1 where id = v.id;
  select coalesce(nullif(display_name, ''), username::text) into v_name from public.profiles where id = auth.uid();
  perform public._trip_log(v.trip_id, 'create', 'member', coalesce(v_name, 'สมาชิก') || ' เข้าร่วมทริปผ่านลิงก์เชิญ'
    || case when v.access = 'viewer' then ' (ผู้ดูอย่างเดียว)' else '' end);
  return jsonb_build_object('status', 'joined', 'trip_id', v.trip_id);
end $$;
revoke all on function public.accept_trip_invite(text) from public, anon;
grant execute on function public.accept_trip_invite(text) to authenticated;
