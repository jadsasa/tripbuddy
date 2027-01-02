-- migration 20261219011455 idea_votes (ดึงจากฐานข้อมูลจริง supabase_migrations.schema_migrations)
alter table public.trip_itinerary add column if not exists votes uuid[] not null default '{}';
create or replace function public.toggle_idea_vote(p_item_id uuid)
returns int language plpgsql security definer set search_path = public as $$
declare v_trip uuid; v_votes uuid[];
begin
  if auth.uid() is null then raise exception 'not_authenticated'; end if;
  select trip_id into v_trip from public.trip_itinerary where id = p_item_id and is_idea;
  if v_trip is null then raise exception 'not_found'; end if;
  if not public.is_trip_member(v_trip) then raise exception 'not_member'; end if;
  update public.trip_itinerary
     set votes = case when auth.uid() = any(votes) then array_remove(votes, auth.uid()) else array_append(votes, auth.uid()) end
   where id = p_item_id returning votes into v_votes;
  return coalesce(array_length(v_votes, 1), 0);
end $$;
revoke all on function public.toggle_idea_vote(uuid) from public, anon;
grant execute on function public.toggle_idea_vote(uuid) to authenticated;;
