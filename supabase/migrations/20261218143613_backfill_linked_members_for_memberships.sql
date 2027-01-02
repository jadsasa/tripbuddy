-- migration 20261218143613 backfill_linked_members_for_memberships (ดึงจากฐานข้อมูลจริง supabase_migrations.schema_migrations)
do $$
declare r record;
begin
  for r in select ms.trip_id, ms.user_id, ms.role from public.trip_memberships ms
           where not exists (select 1 from public.trip_members m where m.trip_id = ms.trip_id and m.user_id = ms.user_id and m.left_at is null)
  loop
    perform public._link_member(r.trip_id, r.user_id);
    if r.role = 'owner' then
      update public.trip_members set role = 'หัวหน้าทริป' where trip_id = r.trip_id and user_id = r.user_id;
    end if;
  end loop;
end $$;;
