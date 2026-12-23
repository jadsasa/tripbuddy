-- โควตาทริปต่อคน: เริ่ม 20, กดขยายเองได้ 1 ครั้งเป็น 40, เกิน 40 ส่งคำขอให้ผู้ดูแลระบบอนุมัติ (+20)
-- ย้อนกลับด้วย 20261223_trip_quota_rollback.sql
alter table public.profiles add column if not exists trip_quota int not null default 20;
alter table public.profiles drop constraint if exists profiles_trip_quota_chk;
alter table public.profiles add constraint profiles_trip_quota_chk check (trip_quota between 1 and 1000);

create or replace function public.enforce_trip_limit() returns trigger
language plpgsql security definer set search_path = public as $$
declare v_quota int;
begin
  if auth.uid() is not null then
    select coalesce(trip_quota, 20) into v_quota from public.profiles where id = auth.uid();
    if (select count(*) from public.trip_trips where created_by = auth.uid()) >= coalesce(v_quota, 20) then
      raise exception 'trip_limit';
    end if;
  end if;
  return new;
end $$;

create table if not exists public.trip_quota_requests (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles(id) on delete cascade,
  quota_at int not null,
  trip_count int not null,
  note text not null default '',
  status text not null default 'pending' check (status in ('pending','approved','rejected')),
  created_at timestamptz not null default now(),
  decided_at timestamptz
);
create unique index if not exists trip_quota_requests_one_pending on public.trip_quota_requests(user_id) where status = 'pending';
alter table public.trip_quota_requests enable row level security;
drop policy if exists trip_quota_requests_own on public.trip_quota_requests;
create policy trip_quota_requests_own on public.trip_quota_requests for select to authenticated using (user_id = auth.uid());

create or replace function public.get_my_trip_quota() returns jsonb
language sql stable security definer set search_path = public as $$
  select jsonb_build_object(
    'quota', coalesce((select trip_quota from public.profiles where id = auth.uid()), 20),
    'count', (select count(*) from public.trip_trips where created_by = auth.uid()),
    'pending', exists (select 1 from public.trip_quota_requests where user_id = auth.uid() and status = 'pending'),
    'self_max', 40);
$$;
revoke all on function public.get_my_trip_quota() from public, anon;
grant execute on function public.get_my_trip_quota() to authenticated;

-- ขยายเองได้ครั้งเดียว: 20 -> 40 (เมื่อใช้ครบ 20 แล้ว)
create or replace function public.expand_my_trip_quota() returns int
language plpgsql security definer set search_path = public as $$
declare v_q int; v_n int;
begin
  if auth.uid() is null then raise exception 'not_authenticated'; end if;
  select coalesce(trip_quota, 20) into v_q from public.profiles where id = auth.uid() for update;
  select count(*) into v_n from public.trip_trips where created_by = auth.uid();
  if v_q >= 40 then raise exception 'quota_self_max'; end if;
  if v_n < v_q then raise exception 'quota_not_full'; end if;
  update public.profiles set trip_quota = 40 where id = auth.uid();
  return 40;
end $$;
revoke all on function public.expand_my_trip_quota() from public, anon;
grant execute on function public.expand_my_trip_quota() to authenticated;

-- เกิน 40: ส่งคำขอ (ได้ทีละ 1 คำขอ)
create or replace function public.request_trip_quota(p_note text default '') returns uuid
language plpgsql security definer set search_path = public as $$
declare v_q int; v_n int; v_id uuid;
begin
  if auth.uid() is null then raise exception 'not_authenticated'; end if;
  select coalesce(trip_quota, 20) into v_q from public.profiles where id = auth.uid();
  select count(*) into v_n from public.trip_trips where created_by = auth.uid();
  if v_q < 40 then raise exception 'quota_expand_first'; end if;
  if v_n < v_q then raise exception 'quota_not_full'; end if;
  if exists (select 1 from public.trip_quota_requests where user_id = auth.uid() and status = 'pending') then raise exception 'quota_request_pending'; end if;
  insert into public.trip_quota_requests(user_id, quota_at, trip_count, note)
  values (auth.uid(), v_q, v_n, left(coalesce(p_note, ''), 300)) returning id into v_id;
  return v_id;
end $$;
revoke all on function public.request_trip_quota(text) from public, anon;
grant execute on function public.request_trip_quota(text) to authenticated;

-- ผู้ดูแลระบบ: ดู/อนุมัติคำขอ (แก้ได้เฉพาะโควตาทริป)
create or replace function public.admin_list_quota_requests() returns table(id uuid, username text, display_name text, quota_at int, trip_count int, note text, created_at timestamptz)
language plpgsql stable security definer set search_path = public as $$
begin
  if not public.is_admin() then raise exception 'not_admin'; end if;
  return query select r.id, p.username::text, coalesce(nullif(p.display_name,''), p.username::text), r.quota_at, r.trip_count, r.note, r.created_at
    from public.trip_quota_requests r join public.profiles p on p.id = r.user_id
    where r.status = 'pending' order by r.created_at;
end $$;
revoke all on function public.admin_list_quota_requests() from public, anon;
grant execute on function public.admin_list_quota_requests() to authenticated;

create or replace function public.admin_decide_quota_request(p_id uuid, p_approve boolean) returns void
language plpgsql security definer set search_path = public as $$
declare r public.trip_quota_requests;
begin
  if not public.is_admin() then raise exception 'not_admin'; end if;
  select * into r from public.trip_quota_requests where id = p_id and status = 'pending' for update;
  if r.id is null then raise exception 'request_not_found'; end if;
  update public.trip_quota_requests set status = case when p_approve then 'approved' else 'rejected' end, decided_at = now() where id = p_id;
  if p_approve then
    update public.profiles set trip_quota = least(1000, greatest(coalesce(trip_quota, 20), r.quota_at) + 20) where id = r.user_id;
  end if;
end $$;
revoke all on function public.admin_decide_quota_request(uuid, boolean) from public, anon;
grant execute on function public.admin_decide_quota_request(uuid, boolean) to authenticated;

create or replace function public.get_signup_settings() returns jsonb
language sql stable security definer set search_path = public as $$
  select jsonb_build_object('signup_enabled', public._signup_enabled(),
    'admin_contact', coalesce((select value #>> '{}' from public.app_settings where key = 'admin_contact'), ''),
    'trip_limit', 20, 'app_email', 'tripbuddy@jjandm.com');
$$;
