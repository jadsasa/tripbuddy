-- migration 20261218164303 trip_stays (ดึงจากฐานข้อมูลจริง supabase_migrations.schema_migrations)
create table if not exists public.trip_stays (
  id uuid primary key default gen_random_uuid(),
  trip_id uuid not null references public.trip_trips(id) on delete cascade,
  name text not null check (length(btrim(name)) between 1 and 200),
  kind text not null default 'hotel' check (kind in ('hotel','resort','homestay','camp','friend','other')),
  status text not null default 'booked' check (status in ('searching','booked','paid','pay_onsite','option')),
  check_in date,
  nights int not null default 1 check (nights between 1 and 60),
  check_in_time text not null default '14:00',
  check_out_time text not null default '12:00',
  booked_via text not null default '',
  phone text not null default '',
  line_id text not null default '',
  location text not null default '',
  link_url text not null default '' check (link_url = '' or link_url ~* '^https?://'),
  booking_ref text not null default '',
  price numeric check (price is null or price >= 0),
  amenities jsonb not null default '[]'::jsonb check (jsonb_typeof(amenities) = 'array'),
  rooms jsonb not null default '[]'::jsonb check (jsonb_typeof(rooms) = 'array'),
  attachments jsonb not null default '[]'::jsonb check (jsonb_typeof(attachments) = 'array' and jsonb_array_length(attachments) <= 10),
  votes uuid[] not null default '{}',
  notes text not null default '',
  updated_by text not null default '',
  created_by uuid default auth.uid(),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists trip_stays_trip_idx on public.trip_stays(trip_id);
alter table public.trip_stays enable row level security;
drop policy if exists trip_stays_select on public.trip_stays;
drop policy if exists trip_stays_insert on public.trip_stays;
drop policy if exists trip_stays_update on public.trip_stays;
drop policy if exists trip_stays_delete on public.trip_stays;
create policy trip_stays_select on public.trip_stays for select to authenticated using (public.is_trip_member(trip_id));
create policy trip_stays_insert on public.trip_stays for insert to authenticated with check (public.can_write_trip(trip_id) and created_by = auth.uid());
create policy trip_stays_update on public.trip_stays for update to authenticated using (public.can_write_trip(trip_id)) with check (public.can_write_trip(trip_id));
create policy trip_stays_delete on public.trip_stays for delete to authenticated using (public.can_write_trip(trip_id) and (public.is_trip_owner(trip_id) or created_by = auth.uid()));
grant select, insert, update, delete on public.trip_stays to authenticated;
revoke all on public.trip_stays from anon;

create or replace function public.toggle_stay_vote(p_stay_id uuid)
returns int language plpgsql security definer set search_path = public as $$
declare v_trip uuid; v_votes uuid[];
begin
  if auth.uid() is null then raise exception 'not_authenticated'; end if;
  select trip_id into v_trip from public.trip_stays where id = p_stay_id;
  if v_trip is null then raise exception 'not_found'; end if;
  if not public.is_trip_member(v_trip) then raise exception 'not_member'; end if;
  update public.trip_stays
     set votes = case when auth.uid() = any(votes) then array_remove(votes, auth.uid()) else array_append(votes, auth.uid()) end
   where id = p_stay_id
  returning votes into v_votes;
  return coalesce(array_length(v_votes, 1), 0);
end $$;
revoke all on function public.toggle_stay_vote(uuid) from public, anon;
grant execute on function public.toggle_stay_vote(uuid) to authenticated;

create or replace function public.get_public_trip(p_token text)
returns jsonb language plpgsql stable security definer set search_path = public as $$
declare t public.trip_trips;
begin
  if p_token is null or length(p_token) < 32 then return null; end if;
  select * into t from public.trip_trips where share_token = p_token;
  if not found then return null; end if;
  return jsonb_build_object(
    'trip', jsonb_build_object('name', t.name, 'destination', t.destination, 'start_date', t.start_date, 'end_date', t.end_date, 'cover_icon', t.cover_icon),
    'items', coalesce((select jsonb_agg(x order by x->>'day_date', x->>'time_start') from (
        select jsonb_build_object('day_date', i.day_date, 'time_start', i.time_start, 'time_end', i.time_end,
              'activity', i.activity, 'location', i.location, 'kind', i.kind, 'done', i.done) x
          from public.trip_itinerary i where i.trip_id = t.id and not i.is_idea
        union all
        select jsonb_build_object('day_date', s.check_in, 'time_start', s.check_in_time, 'time_end', '',
              'activity', 'เช็กอิน ' || s.name, 'location', coalesce(nullif(s.location, ''), s.name), 'kind', 'stay', 'done', false)
          from public.trip_stays s where s.trip_id = t.id and s.status <> 'option' and s.check_in is not null
        union all
        select jsonb_build_object('day_date', s.check_in + s.nights, 'time_start', s.check_out_time, 'time_end', '',
              'activity', 'เช็กเอาต์ ' || s.name, 'location', coalesce(nullif(s.location, ''), s.name), 'kind', 'stay', 'done', false)
          from public.trip_stays s where s.trip_id = t.id and s.status <> 'option' and s.check_in is not null
      ) q), '[]'::jsonb));
end $$;
grant execute on function public.get_public_trip(text) to anon, authenticated;

create or replace function public.admin_export_all()
returns jsonb language plpgsql stable security definer set search_path = public as $$
begin
  if not public.is_admin() then raise exception 'not_admin'; end if;
  return jsonb_build_object(
    'exported_at', now(),
    'profiles', (select coalesce(jsonb_agg(jsonb_build_object('id', id, 'username', username, 'display_name', display_name, 'role', role, 'is_active', is_active, 'created_at', created_at)), '[]') from public.profiles),
    'trips', (select coalesce(jsonb_agg(to_jsonb(t) - 'share_token'), '[]') from public.trip_trips t),
    'memberships', (select coalesce(jsonb_agg(to_jsonb(x)), '[]') from public.trip_memberships x),
    'members', (select coalesce(jsonb_agg(to_jsonb(x)), '[]') from public.trip_members x),
    'categories', (select coalesce(jsonb_agg(to_jsonb(x)), '[]') from public.trip_categories x),
    'itinerary', (select coalesce(jsonb_agg(to_jsonb(x)), '[]') from public.trip_itinerary x),
    'stays', (select coalesce(jsonb_agg(to_jsonb(x)), '[]') from public.trip_stays x),
    'expenses', (select coalesce(jsonb_agg(to_jsonb(x)), '[]') from public.trip_expenses x),
    'settlements', (select coalesce(jsonb_agg(to_jsonb(x)), '[]') from public.trip_settlements x),
    'checklist', (select coalesce(jsonb_agg(to_jsonb(x)), '[]') from public.trip_checklist x),
    'logs', (select coalesce(jsonb_agg(to_jsonb(x)), '[]') from public.trip_logs x)
  );
end $$;;
