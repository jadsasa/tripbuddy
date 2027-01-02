-- migration 20261223123317 delete_my_account (ดึงจากฐานข้อมูลจริง supabase_migrations.schema_migrations)
-- สรุปผลก่อนลบบัญชีตัวเอง
create or replace function public.my_account_deletion_preview() returns jsonb
language plpgsql stable security definer set search_path = public as $$
declare uid uuid := auth.uid();
begin
  if uid is null then raise exception 'not_authenticated'; end if;
  return jsonb_build_object(
    'last_admin', public.is_admin() and (select count(*) from public.profiles where role = 'admin' and is_active and id <> uid) = 0,
    'owner_shared', coalesce((select jsonb_agg(jsonb_build_object('id', t.id, 'name', t.name) order by t.name)
        from public.trip_memberships m join public.trip_trips t on t.id = m.trip_id
        where m.user_id = uid and m.role = 'owner'
          and exists (select 1 from public.trip_memberships o where o.trip_id = m.trip_id and o.user_id <> uid)), '[]'::jsonb),
    'owner_solo', coalesce((select jsonb_agg(jsonb_build_object('id', t.id, 'name', t.name) order by t.name)
        from public.trip_memberships m join public.trip_trips t on t.id = m.trip_id
        where m.user_id = uid and m.role = 'owner'
          and not exists (select 1 from public.trip_memberships o where o.trip_id = m.trip_id and o.user_id <> uid)), '[]'::jsonb),
    'member_of', coalesce((select jsonb_agg(jsonb_build_object('id', t.id, 'name', t.name) order by t.name)
        from public.trip_memberships m join public.trip_trips t on t.id = m.trip_id
        where m.user_id = uid and m.role <> 'owner'), '[]'::jsonb));
end $$;
revoke all on function public.my_account_deletion_preview() from public, anon;
grant execute on function public.my_account_deletion_preview() to authenticated;

-- ลบบัญชีตัวเอง: ทริปที่อยู่คนเดียวถูกลบ, ทริปที่เป็นสมาชิกจะออกโดยเก็บชื่อในประวัติรายจ่าย
create or replace function public.delete_my_account(p_confirm text) returns jsonb
language plpgsql security definer set search_path = public, auth as $$
declare uid uuid := auth.uid(); r record; n_deleted int := 0; n_left int := 0; mid uuid;
begin
  if uid is null then raise exception 'not_authenticated'; end if;
  if coalesce(p_confirm, '') <> 'ลบบัญชี' then raise exception 'confirm_required'; end if;
  if public.is_admin() and (select count(*) from public.profiles where role = 'admin' and is_active and id <> uid) = 0 then
    raise exception 'last_admin';
  end if;
  if exists (select 1 from public.trip_memberships m where m.user_id = uid and m.role = 'owner'
             and exists (select 1 from public.trip_memberships o where o.trip_id = m.trip_id and o.user_id <> uid)) then
    raise exception 'owner_of_shared_trips';
  end if;
  -- ทริปที่อยู่คนเดียว → ลบทั้งทริป
  for r in select m.trip_id from public.trip_memberships m where m.user_id = uid and m.role = 'owner' loop
    delete from public.trip_trips where id = r.trip_id;
    n_deleted := n_deleted + 1;
  end loop;
  -- ทริปที่เป็นสมาชิก → ออกจากทริป (เก็บชื่อไว้ถ้ามีรายจ่ายเกี่ยวข้อง)
  for r in select m.trip_id from public.trip_memberships m where m.user_id = uid loop
    select id into mid from public.trip_members where trip_id = r.trip_id and user_id = uid limit 1;
    if mid is not null then perform public._remove_member_core(r.trip_id, mid);
    else delete from public.trip_memberships where trip_id = r.trip_id and user_id = uid; end if;
    n_left := n_left + 1;
  end loop;
  update public.trip_members set user_id = null where user_id = uid;
  update public.trip_trips set created_by = null where created_by = uid;
  delete from public.profiles where id = uid;
  delete from auth.users where id = uid;
  return jsonb_build_object('deleted_trips', n_deleted, 'left_trips', n_left);
end $$;
revoke all on function public.delete_my_account(text) from public, anon;
grant execute on function public.delete_my_account(text) to authenticated;;
