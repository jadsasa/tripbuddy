-- migration 20261218133020 force_password_change_flag (ดึงจากฐานข้อมูลจริง supabase_migrations.schema_migrations)
alter table public.profiles add column if not exists must_change_password boolean not null default false;

create or replace function public.admin_create_local_user(p_username text, p_password text, p_display_name text default '')
returns jsonb language plpgsql security definer set search_path to 'public','auth','extensions' as $function$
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

create or replace function public.admin_reset_local_user_password(p_user_id uuid, p_password text)
returns jsonb language plpgsql security definer set search_path to 'public','auth','extensions' as $function$
begin
  if auth.uid() is null then raise exception 'not_authenticated'; end if;
  if not public.is_admin() then raise exception 'not_admin'; end if;
  if p_password is null or length(p_password) < 6 then raise exception 'password_too_short'; end if;
  if not exists (select 1 from public.profiles where id = p_user_id) then raise exception 'user_not_found'; end if;
  update auth.users
     set encrypted_password = extensions.crypt(p_password, extensions.gen_salt('bf')),
         updated_at = now()
   where id = p_user_id;
  update public.profiles set must_change_password = (p_user_id <> auth.uid()) where id = p_user_id;
  delete from auth.sessions where user_id = p_user_id;
  return jsonb_build_object('id', p_user_id, 'ok', true);
end;
$function$;

create or replace function public.change_my_password(p_old text, p_new text)
returns void language plpgsql security definer set search_path to 'public','auth','extensions' as $function$
declare h text;
begin
  if auth.uid() is null then raise exception 'not_authenticated'; end if;
  if p_new is null or length(p_new) < 6 then raise exception 'password_too_short'; end if;
  select encrypted_password into h from auth.users where id = auth.uid();
  if h is null or h <> extensions.crypt(p_old, h) then raise exception 'wrong_password'; end if;
  update auth.users set encrypted_password = extensions.crypt(p_new, extensions.gen_salt('bf')), updated_at = now() where id = auth.uid();
  update public.profiles set must_change_password = false where id = auth.uid();
end $function$;;
