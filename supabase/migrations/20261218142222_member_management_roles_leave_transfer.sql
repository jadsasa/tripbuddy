-- migration 20261218142222 member_management_roles_leave_transfer (ดึงจากฐานข้อมูลจริง supabase_migrations.schema_migrations)
-- 1) schema
alter table public.trip_members add column if not exists left_at timestamptz;
alter table public.trip_memberships drop constraint if exists trip_memberships_role_check;
alter table public.trip_memberships add constraint trip_memberships_role_check check (role in ('owner','member','viewer'));

-- 2) helpers
create or replace function public.can_write_trip(p_trip_id uuid)
returns boolean language sql stable security definer set search_path to 'public' as $$
  select exists (
    select 1 from public.trip_memberships m
    join public.profiles p on p.id = m.user_id
    where m.trip_id = p_trip_id and m.user_id = auth.uid() and p.is_active and m.role <> 'viewer');
$$;

create or replace function public._trip_log(p_trip uuid, p_action text, p_entity text, p_summary text)
returns void language plpgsql security definer set search_path to 'public' as $$
declare v_name text;
begin
  select coalesce(nullif(display_name,''), username::text) into v_name from public.profiles where id = auth.uid();
  insert into public.trip_logs(trip_id, actor_name, action, entity_type, summary)
  values (p_trip, coalesce(v_name,'ระบบ'), p_action, p_entity, p_summary);
end $$;

create or replace function public._link_member(p_trip_id uuid, p_user_id uuid)
returns void language plpgsql security definer set search_path to 'public' as $$
declare v_name text; v_i int;
begin
  if exists (select 1 from public.trip_members where trip_id = p_trip_id and user_id = p_user_id) then
    update public.trip_members set left_at = null where trip_id = p_trip_id and user_id = p_user_id and left_at is not null;
    return;
  end if;
  select coalesce(nullif(display_name,''), username::text) into v_name from public.profiles where id = p_user_id;
  select count(*)::int into v_i from public.trip_members where trip_id = p_trip_id;
  insert into public.trip_members(trip_id, name, role, avatar_icon, color, user_id, created_by)
  values (p_trip_id, coalesce(v_name,'สมาชิก'), 'สมาชิก',
    (array['cat','bear','bunny','fox','panda','duck','frog'])[1 + v_i % 7],
    (array['#6366f1','#ec4899','#10b981','#f59e0b','#0ea5e9','#8b5cf6','#f43f5e','#14b8a6'])[1 + v_i % 8],
    p_user_id, p_user_id);
end $$;

create or replace function public._remove_member_core(p_trip_id uuid, p_member_id uuid)
returns text language plpgsql security definer set search_path to 'public' as $$
declare m public.trip_members; refs boolean; res text;
begin
  select * into m from public.trip_members where id = p_member_id and trip_id = p_trip_id;
  if m.id is null then raise exception 'member_not_found'; end if;
  if m.user_id is not null and exists (select 1 from public.trip_memberships where trip_id = p_trip_id and user_id = m.user_id and role = 'owner') then
    raise exception 'cannot_remove_owner';
  end if;
  refs := exists (select 1 from public.trip_expenses e where e.trip_id = p_trip_id and (
            e.paid_by = m.id
            or coalesce(e.split_members::text,'') like '%' || m.id::text || '%'
            or coalesce(e.split_amounts::text,'') like '%' || m.id::text || '%'))
          or exists (select 1 from public.trip_settlements s where s.trip_id = p_trip_id and (s.from_member_id = m.id or s.to_member_id = m.id));
  if m.user_id is not null then
    delete from public.trip_memberships where trip_id = p_trip_id and user_id = m.user_id;
  end if;
  if refs then
    update public.trip_members set left_at = coalesce(left_at, now()) where id = m.id;
    res := 'left';
  else
    delete from public.trip_members where id = m.id;
    res := 'deleted';
  end if;
  perform public._trip_log(p_trip_id, 'delete', 'member',
    case when res = 'left' then 'นำสมาชิก "' || m.name || '" ออกจากทริป (เก็บประวัติรายจ่ายไว้)' else 'ลบสมาชิก "' || m.name || '"' end);
  return res;
end $$;

-- 3) RPCs
create or replace function public.remove_trip_member(p_trip_id uuid, p_member_id uuid)
returns text language plpgsql security definer set search_path to 'public' as $$
begin
  if auth.uid() is null then raise exception 'not_authenticated'; end if;
  if not (public.is_admin() or public.is_trip_owner(p_trip_id)) then raise exception 'not_owner'; end if;
  return public._remove_member_core(p_trip_id, p_member_id);
end $$;

create or replace function public.leave_trip(p_trip_id uuid)
returns text language plpgsql security definer set search_path to 'public' as $$
declare mid uuid; r text;
begin
  if auth.uid() is null then raise exception 'not_authenticated'; end if;
  select role into r from public.trip_memberships where trip_id = p_trip_id and user_id = auth.uid();
  if r is null then raise exception 'not_member'; end if;
  if r = 'owner' then raise exception 'cannot_leave_as_owner'; end if;
  select id into mid from public.trip_members where trip_id = p_trip_id and user_id = auth.uid() limit 1;
  if mid is null then
    delete from public.trip_memberships where trip_id = p_trip_id and user_id = auth.uid();
    return 'deleted';
  end if;
  return public._remove_member_core(p_trip_id, mid);
end $$;

create or replace function public.transfer_trip_ownership(p_trip_id uuid, p_new_owner uuid)
returns void language plpgsql security definer set search_path to 'public' as $$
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
  perform public._trip_log(p_trip_id, 'update', 'member', 'โอนความเป็นเจ้าของทริปให้ "' || coalesce(v_name,'') || '"');
end $$;

create or replace function public.set_trip_member_access(p_trip_id uuid, p_user_id uuid, p_role text)
returns void language plpgsql security definer set search_path to 'public' as $$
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
end $$;

drop function if exists public.add_users_to_trip(uuid, uuid[]);
create or replace function public.add_users_to_trip(p_trip_id uuid, p_user_ids uuid[], p_access text default 'member')
returns int language plpgsql security definer set search_path to 'public' as $$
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
end $$;

create or replace function public.list_pickable_users()
returns table(id uuid, username text, display_name text)
language plpgsql stable security definer set search_path to 'public' as $$
begin
  if auth.uid() is null then raise exception 'not_authenticated'; end if;
  return query select p.id, p.username::text, coalesce(nullif(p.display_name,''), p.username::text)
    from public.profiles p where p.is_active and p.id <> auth.uid() order by 3;
end $$;

create or replace function public.admin_members_overview()
returns table(id uuid, username text, display_name text, role text, is_active boolean, must_change_password boolean,
              last_sign_in_at timestamptz, created_at timestamptz, trips jsonb)
language plpgsql stable security definer set search_path to 'public','auth' as $$
begin
  if not public.is_admin() then raise exception 'not_admin'; end if;
  return query
    select p.id, p.username::text, p.display_name, p.role, p.is_active, p.must_change_password,
           u.last_sign_in_at, p.created_at,
           coalesce((select jsonb_agg(jsonb_build_object('id', t.id, 'name', t.name, 'access', m.role) order by t.created_at desc)
                     from public.trip_memberships m join public.trip_trips t on t.id = m.trip_id where m.user_id = p.id), '[]'::jsonb)
    from public.profiles p left join auth.users u on u.id = p.id
    order by p.created_at desc;
end $$;

-- 4) policies: viewer = read-only; guest rows can no longer be created directly
drop policy if exists trip_categories_insert on public.trip_categories;
create policy trip_categories_insert on public.trip_categories for insert with check (public.can_write_trip(trip_id));
drop policy if exists trip_categories_update on public.trip_categories;
create policy trip_categories_update on public.trip_categories for update using (public.can_write_trip(trip_id)) with check (public.can_write_trip(trip_id));

drop policy if exists trip_expenses_insert on public.trip_expenses;
create policy trip_expenses_insert on public.trip_expenses for insert with check (public.can_write_trip(trip_id) and created_by = auth.uid());
drop policy if exists trip_expenses_update on public.trip_expenses;
create policy trip_expenses_update on public.trip_expenses for update using (public.can_write_trip(trip_id) and (created_by = auth.uid() or public.is_trip_owner(trip_id))) with check (public.can_write_trip(trip_id));
drop policy if exists trip_expenses_delete on public.trip_expenses;
create policy trip_expenses_delete on public.trip_expenses for delete using (public.can_write_trip(trip_id) and (public.is_trip_owner(trip_id) or created_by = auth.uid()));

drop policy if exists trip_itinerary_insert on public.trip_itinerary;
create policy trip_itinerary_insert on public.trip_itinerary for insert with check (public.can_write_trip(trip_id) and created_by = auth.uid());
drop policy if exists trip_itinerary_update on public.trip_itinerary;
create policy trip_itinerary_update on public.trip_itinerary for update using (public.can_write_trip(trip_id)) with check (public.can_write_trip(trip_id));
drop policy if exists trip_itinerary_delete on public.trip_itinerary;
create policy trip_itinerary_delete on public.trip_itinerary for delete using (public.can_write_trip(trip_id) and (public.is_trip_owner(trip_id) or created_by = auth.uid()));

drop policy if exists trip_settlements_insert on public.trip_settlements;
create policy trip_settlements_insert on public.trip_settlements for insert with check (public.can_write_trip(trip_id) and created_by = auth.uid());
drop policy if exists trip_settlements_update on public.trip_settlements;
create policy trip_settlements_update on public.trip_settlements for update using (public.can_write_trip(trip_id) and (created_by = auth.uid() or public.is_trip_owner(trip_id))) with check (public.can_write_trip(trip_id));
drop policy if exists trip_settlements_delete on public.trip_settlements;
create policy trip_settlements_delete on public.trip_settlements for delete using (public.can_write_trip(trip_id) and (public.is_trip_owner(trip_id) or created_by = auth.uid()));

drop policy if exists trip_logs_insert on public.trip_logs;
create policy trip_logs_insert on public.trip_logs for insert with check (public.can_write_trip(trip_id));

drop policy if exists trip_members_insert on public.trip_members;
create policy trip_members_insert on public.trip_members for insert
  with check (public.is_trip_member(trip_id) and created_by = auth.uid() and user_id = auth.uid());
drop policy if exists trip_members_update on public.trip_members;
create policy trip_members_update on public.trip_members for update
  using (public.can_write_trip(trip_id) and (public.is_trip_owner(trip_id) or created_by = auth.uid() or user_id = auth.uid()))
  with check (public.can_write_trip(trip_id));
drop policy if exists trip_members_delete on public.trip_members;
create policy trip_members_delete on public.trip_members for delete using (public.is_trip_owner(trip_id));

-- 5) grants
revoke all on function public.can_write_trip(uuid) from public, anon;
revoke all on function public._trip_log(uuid,text,text,text) from public, anon, authenticated;
revoke all on function public._remove_member_core(uuid,uuid) from public, anon, authenticated;
revoke all on function public.remove_trip_member(uuid,uuid) from public, anon;
revoke all on function public.leave_trip(uuid) from public, anon;
revoke all on function public.transfer_trip_ownership(uuid,uuid) from public, anon;
revoke all on function public.set_trip_member_access(uuid,uuid,text) from public, anon;
revoke all on function public.add_users_to_trip(uuid,uuid[],text) from public, anon;
revoke all on function public.list_pickable_users() from public, anon;
revoke all on function public.admin_members_overview() from public, anon;
grant execute on function public.can_write_trip(uuid) to authenticated;
grant execute on function public.remove_trip_member(uuid,uuid) to authenticated;
grant execute on function public.leave_trip(uuid) to authenticated;
grant execute on function public.transfer_trip_ownership(uuid,uuid) to authenticated;
grant execute on function public.set_trip_member_access(uuid,uuid,text) to authenticated;
grant execute on function public.add_users_to_trip(uuid,uuid[],text) to authenticated;
grant execute on function public.list_pickable_users() to authenticated;
grant execute on function public.admin_members_overview() to authenticated;;
