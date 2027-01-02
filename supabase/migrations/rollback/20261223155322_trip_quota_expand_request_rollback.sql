begin;
create or replace function public.enforce_trip_limit() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if auth.uid() is not null
     and (select count(*) from public.trip_trips where created_by = auth.uid()) >= 20 then
    raise exception 'trip_limit';
  end if;
  return new;
end $$;
create or replace function public.get_signup_settings() returns jsonb
language sql stable security definer set search_path = public as $$
  select jsonb_build_object('signup_enabled', public._signup_enabled(),
    'admin_contact', coalesce((select value #>> '{}' from public.app_settings where key = 'admin_contact'), ''),
    'trip_limit', 20);
$$;
drop function if exists public.get_my_trip_quota();
drop function if exists public.expand_my_trip_quota();
drop function if exists public.request_trip_quota(text);
drop function if exists public.admin_list_quota_requests();
drop function if exists public.admin_decide_quota_request(uuid, boolean);
drop table if exists public.trip_quota_requests;
alter table public.profiles drop constraint if exists profiles_trip_quota_chk;
alter table public.profiles drop column if exists trip_quota;
commit;
