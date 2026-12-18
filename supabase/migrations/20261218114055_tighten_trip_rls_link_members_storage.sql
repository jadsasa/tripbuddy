
-- ===== คอลัมน์ผู้สร้าง / ผูกบัญชี =====
alter table public.trip_members add column if not exists user_id uuid references public.profiles(id) on delete set null;
alter table public.trip_members add column if not exists created_by uuid default auth.uid();
create unique index if not exists trip_members_trip_user_uidx on public.trip_members(trip_id, user_id) where user_id is not null;
alter table public.trip_expenses add column if not exists created_by uuid default auth.uid();
alter table public.trip_itinerary add column if not exists created_by uuid default auth.uid();
alter table public.trip_settlements add column if not exists created_by uuid default auth.uid();

-- ===== helper =====
create or replace function public.is_trip_member(p_trip_id uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (
    select 1 from public.trip_memberships m
    join public.profiles p on p.id = m.user_id
    where m.trip_id = p_trip_id and m.user_id = auth.uid() and p.is_active
  );
$$;

create or replace function public.is_trip_owner(p_trip_id uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select public.is_trip_member(p_trip_id) and (
    exists (select 1 from public.trip_memberships m where m.trip_id = p_trip_id and m.user_id = auth.uid() and m.role = 'owner')
    or exists (select 1 from public.trip_trips t where t.id = p_trip_id and t.created_by = auth.uid())
  );
$$;
revoke execute on function public.is_trip_owner(uuid) from public, anon;
grant execute on function public.is_trip_owner(uuid) to authenticated;

-- ===== ล้าง policy เดิมของ trip_* แล้วสร้างใหม่ =====
do $$ declare r record; begin
  for r in select schemaname, tablename, policyname from pg_policies where schemaname='public' and tablename like 'trip\_%' escape '\' loop
    execute format('drop policy %I on %I.%I', r.policyname, r.schemaname, r.tablename);
  end loop;
end $$;

-- trips
create policy trip_trips_select on public.trip_trips for select to authenticated using (created_by = auth.uid() or public.is_trip_member(id));
create policy trip_trips_insert on public.trip_trips for insert to authenticated with check (auth.uid() is not null and created_by = auth.uid());
create policy trip_trips_update on public.trip_trips for update to authenticated using (public.is_trip_owner(id)) with check (public.is_trip_owner(id));
create policy trip_trips_delete on public.trip_trips for delete to authenticated using (public.is_trip_owner(id));

-- memberships (เพิ่มได้ผ่านฟังก์ชันเท่านั้น)
create policy trip_memberships_select on public.trip_memberships for select to authenticated using (user_id = auth.uid() or public.is_trip_member(trip_id));
create policy trip_memberships_delete on public.trip_memberships for delete to authenticated using (user_id = auth.uid() or public.is_trip_owner(trip_id));

-- members
create policy trip_members_select on public.trip_members for select to authenticated using (public.is_trip_member(trip_id));
create policy trip_members_insert on public.trip_members for insert to authenticated
  with check (public.is_trip_member(trip_id) and created_by = auth.uid() and (user_id is null or user_id = auth.uid()));
create policy trip_members_update on public.trip_members for update to authenticated
  using (public.is_trip_member(trip_id) and (public.is_trip_owner(trip_id) or created_by = auth.uid() or user_id = auth.uid()))
  with check (public.is_trip_member(trip_id));
create policy trip_members_delete on public.trip_members for delete to authenticated
  using (public.is_trip_owner(trip_id) or created_by = auth.uid());
revoke update on public.trip_members from authenticated;
grant update (name, role, avatar_url, avatar_icon, color) on public.trip_members to authenticated;

-- categories
create policy trip_categories_select on public.trip_categories for select to authenticated using (public.is_trip_member(trip_id));
create policy trip_categories_insert on public.trip_categories for insert to authenticated with check (public.is_trip_member(trip_id));
create policy trip_categories_update on public.trip_categories for update to authenticated using (public.is_trip_member(trip_id)) with check (public.is_trip_member(trip_id));
create policy trip_categories_delete on public.trip_categories for delete to authenticated using (public.is_trip_owner(trip_id));

-- itinerary: ทุกคนในทริปช่วยกันแก้ได้, ลบได้เฉพาะคนสร้าง/เจ้าของทริป
create policy trip_itinerary_select on public.trip_itinerary for select to authenticated using (public.is_trip_member(trip_id));
create policy trip_itinerary_insert on public.trip_itinerary for insert to authenticated with check (public.is_trip_member(trip_id) and created_by = auth.uid());
create policy trip_itinerary_update on public.trip_itinerary for update to authenticated using (public.is_trip_member(trip_id)) with check (public.is_trip_member(trip_id));
create policy trip_itinerary_delete on public.trip_itinerary for delete to authenticated using (public.is_trip_owner(trip_id) or created_by = auth.uid());
revoke update on public.trip_itinerary from authenticated;
grant update (day_date, time_start, time_end, location, activity, notes, updated_by, updated_at) on public.trip_itinerary to authenticated;

-- expenses / settlements: แก้-ลบได้เฉพาะคนสร้างหรือเจ้าของทริป
create policy trip_expenses_select on public.trip_expenses for select to authenticated using (public.is_trip_member(trip_id));
create policy trip_expenses_insert on public.trip_expenses for insert to authenticated with check (public.is_trip_member(trip_id) and created_by = auth.uid());
create policy trip_expenses_update on public.trip_expenses for update to authenticated
  using (public.is_trip_member(trip_id) and (created_by = auth.uid() or public.is_trip_owner(trip_id)))
  with check (public.is_trip_member(trip_id));
create policy trip_expenses_delete on public.trip_expenses for delete to authenticated using (public.is_trip_owner(trip_id) or created_by = auth.uid());
revoke update on public.trip_expenses from authenticated;
grant update (title, amount, currency, exchange_rate, amount_base, category_id, paid_by, split_type, split_members, split_amounts, expense_date, bill_image_url, notes, updated_by, updated_at) on public.trip_expenses to authenticated;

create policy trip_settlements_select on public.trip_settlements for select to authenticated using (public.is_trip_member(trip_id));
create policy trip_settlements_insert on public.trip_settlements for insert to authenticated with check (public.is_trip_member(trip_id) and created_by = auth.uid());
create policy trip_settlements_update on public.trip_settlements for update to authenticated
  using (public.is_trip_member(trip_id) and (created_by = auth.uid() or public.is_trip_owner(trip_id)))
  with check (public.is_trip_member(trip_id));
create policy trip_settlements_delete on public.trip_settlements for delete to authenticated using (public.is_trip_owner(trip_id) or created_by = auth.uid());
revoke update on public.trip_settlements from authenticated;
grant update (from_member_id, to_member_id, amount_base, note, paid_at, updated_by) on public.trip_settlements to authenticated;

-- logs: เพิ่ม/อ่านได้ ห้ามแก้หรือลบ (audit)
create policy trip_logs_select on public.trip_logs for select to authenticated using (public.is_trip_member(trip_id));
create policy trip_logs_insert on public.trip_logs for insert to authenticated with check (public.is_trip_member(trip_id));

-- ===== ข้อ 3: เข้าร่วมทริป/แอดมินเพิ่มผู้ใช้เข้าทริป พร้อมผูกสมาชิก =====
create or replace function public._link_member(p_trip_id uuid, p_user_id uuid) returns void
language plpgsql security definer set search_path = public as $$
declare v_name text; v_i int;
begin
  if exists (select 1 from public.trip_members where trip_id = p_trip_id and user_id = p_user_id) then return; end if;
  select coalesce(nullif(display_name,''), username::text) into v_name from public.profiles where id = p_user_id;
  select count(*)::int into v_i from public.trip_members where trip_id = p_trip_id;
  insert into public.trip_members(trip_id, name, role, avatar_icon, color, user_id, created_by)
  values (p_trip_id, coalesce(v_name,'สมาชิก'), 'สมาชิก',
    (array['cat','bear','bunny','fox','panda','duck','frog'])[1 + v_i % 7],
    (array['#6366f1','#ec4899','#10b981','#f59e0b','#0ea5e9','#8b5cf6','#f43f5e','#14b8a6'])[1 + v_i % 8],
    p_user_id, p_user_id);
end $$;
revoke execute on function public._link_member(uuid,uuid) from public, anon, authenticated;

create or replace function public.join_trip_by_code(p_code text) returns trip_trips
language plpgsql security definer set search_path = public as $$
declare v_trip public.trip_trips;
begin
  if auth.uid() is null then raise exception 'not_authenticated'; end if;
  if not exists (select 1 from public.profiles where id = auth.uid() and is_active) then raise exception 'user_inactive'; end if;
  select * into v_trip from public.trip_trips where upper(code) = upper(trim(p_code)) limit 1;
  if v_trip.id is null then raise exception 'trip_not_found'; end if;
  insert into public.trip_memberships(trip_id, user_id, role) values (v_trip.id, auth.uid(), 'member') on conflict (trip_id, user_id) do nothing;
  perform public._link_member(v_trip.id, auth.uid());
  return v_trip;
end $$;

create or replace function public.admin_user_trips(p_user_id uuid)
returns table(id uuid, name text, code text, status text, is_member boolean)
language sql stable security definer set search_path = public as $$
  select t.id, t.name, t.code, t.status,
         exists (select 1 from public.trip_memberships m where m.trip_id = t.id and m.user_id = p_user_id)
  from public.trip_trips t where public.is_admin() order by t.created_at desc;
$$;

create or replace function public.admin_add_user_to_trip(p_trip_id uuid, p_user_id uuid) returns void
language plpgsql security definer set search_path = public as $$
begin
  if not public.is_admin() then raise exception 'not_admin'; end if;
  if not exists (select 1 from public.trip_trips where id = p_trip_id) then raise exception 'trip_not_found'; end if;
  if not exists (select 1 from public.profiles where id = p_user_id and is_active) then raise exception 'user_not_found'; end if;
  insert into public.trip_memberships(trip_id, user_id, role) values (p_trip_id, p_user_id, 'member') on conflict (trip_id, user_id) do nothing;
  perform public._link_member(p_trip_id, p_user_id);
end $$;

create or replace function public.admin_remove_user_from_trip(p_trip_id uuid, p_user_id uuid) returns void
language plpgsql security definer set search_path = public as $$
begin
  if not public.is_admin() then raise exception 'not_admin'; end if;
  if exists (select 1 from public.trip_memberships where trip_id = p_trip_id and user_id = p_user_id and role = 'owner') then raise exception 'cannot_remove_owner'; end if;
  delete from public.trip_memberships where trip_id = p_trip_id and user_id = p_user_id;
  update public.trip_members set user_id = null where trip_id = p_trip_id and user_id = p_user_id;
end $$;

revoke execute on function public.admin_user_trips(uuid), public.admin_add_user_to_trip(uuid,uuid), public.admin_remove_user_from_trip(uuid,uuid) from public, anon;
grant execute on function public.admin_user_trips(uuid), public.admin_add_user_to_trip(uuid,uuid), public.admin_remove_user_from_trip(uuid,uuid) to authenticated;
revoke execute on function public.join_trip_by_code(text) from public, anon;
grant execute on function public.join_trip_by_code(text) to authenticated;

-- ===== Storage: จำกัดไฟล์ + ไม่ให้ลิสต์สาธารณะ =====
update storage.buckets set file_size_limit = 5242880, allowed_mime_types = array['image/jpeg','image/png','image/webp'] where id = 'trip-assets';
drop policy if exists trip_assets_select on storage.objects;
drop policy if exists trip_assets_update on storage.objects;
drop policy if exists trip_assets_delete on storage.objects;
create policy trip_assets_select on storage.objects for select to authenticated using (bucket_id = 'trip-assets' and owner = auth.uid());
create policy trip_assets_update on storage.objects for update to authenticated using (bucket_id = 'trip-assets' and owner = auth.uid()) with check (bucket_id = 'trip-assets' and owner = auth.uid());
create policy trip_assets_delete on storage.objects for delete to authenticated using (bucket_id = 'trip-assets' and owner = auth.uid());

