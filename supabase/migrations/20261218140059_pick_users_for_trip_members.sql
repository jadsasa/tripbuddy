-- migration 20261218140059 pick_users_for_trip_members (ดึงจากฐานข้อมูลจริง supabase_migrations.schema_migrations)
create or replace function public.list_addable_users(p_trip_id uuid)
returns table(id uuid, username text, display_name text)
language plpgsql stable security definer set search_path to 'public' as $$
begin
  if auth.uid() is null then raise exception 'not_authenticated'; end if;
  if not (public.is_admin() or public.is_trip_owner(p_trip_id)) then raise exception 'not_owner'; end if;
  return query
    select p.id, p.username::text, coalesce(nullif(p.display_name,''), p.username::text)
    from public.profiles p
    where p.is_active
      and not exists (select 1 from public.trip_memberships m where m.trip_id = p_trip_id and m.user_id = p.id)
    order by 3;
end $$;

create or replace function public.add_users_to_trip(p_trip_id uuid, p_user_ids uuid[])
returns int
language plpgsql security definer set search_path to 'public' as $$
declare u uuid; n int := 0;
begin
  if auth.uid() is null then raise exception 'not_authenticated'; end if;
  if not (public.is_admin() or public.is_trip_owner(p_trip_id)) then raise exception 'not_owner'; end if;
  if not exists (select 1 from public.trip_trips where id = p_trip_id) then raise exception 'trip_not_found'; end if;
  foreach u in array coalesce(p_user_ids, '{}') loop
    if exists (select 1 from public.profiles where id = u and is_active) then
      insert into public.trip_memberships(trip_id, user_id, role) values (p_trip_id, u, 'member') on conflict (trip_id, user_id) do nothing;
      perform public._link_member(p_trip_id, u);
      n := n + 1;
    end if;
  end loop;
  return n;
end $$;

revoke all on function public.list_addable_users(uuid) from public, anon;
revoke all on function public.add_users_to_trip(uuid, uuid[]) from public, anon;
grant execute on function public.list_addable_users(uuid) to authenticated;
grant execute on function public.add_users_to_trip(uuid, uuid[]) to authenticated;;
