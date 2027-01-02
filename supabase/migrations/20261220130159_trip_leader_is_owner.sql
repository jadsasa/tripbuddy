-- migration 20261220130159 trip_leader_is_owner (ดึงจากฐานข้อมูลจริง supabase_migrations.schema_migrations)
-- "หัวหน้าทริป" = สิทธิ์ owner แล้ว จึงเลิกใช้ป้ายบทบาทซ้ำ
update public.trip_members set role = 'สมาชิก' where role = 'หัวหน้าทริป';

create or replace function public.transfer_trip_ownership(p_trip_id uuid, p_new_owner uuid)
returns void language plpgsql security definer set search_path = public as $$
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
end $$;;
