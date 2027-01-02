-- migration 20261218161432 checklist_share_duplicate_backup_keepalive (ดึงจากฐานข้อมูลจริง supabase_migrations.schema_migrations)
create table if not exists public.trip_checklist (
  id uuid primary key default gen_random_uuid(),
  trip_id uuid not null references public.trip_trips(id) on delete cascade,
  title text not null check (length(btrim(title)) between 1 and 200),
  assignee uuid references public.trip_members(id) on delete set null,
  done boolean not null default false,
  created_by uuid default auth.uid(),
  created_at timestamptz not null default now()
);
create index if not exists trip_checklist_trip_idx on public.trip_checklist(trip_id);
alter table public.trip_checklist enable row level security;
drop policy if exists trip_checklist_select on public.trip_checklist;
drop policy if exists trip_checklist_insert on public.trip_checklist;
drop policy if exists trip_checklist_update on public.trip_checklist;
drop policy if exists trip_checklist_delete on public.trip_checklist;
create policy trip_checklist_select on public.trip_checklist for select to authenticated using (public.is_trip_member(trip_id));
create policy trip_checklist_insert on public.trip_checklist for insert to authenticated with check (public.can_write_trip(trip_id) and created_by = auth.uid());
create policy trip_checklist_update on public.trip_checklist for update to authenticated using (public.can_write_trip(trip_id)) with check (public.can_write_trip(trip_id));
create policy trip_checklist_delete on public.trip_checklist for delete to authenticated using (public.can_write_trip(trip_id) and (public.is_trip_owner(trip_id) or created_by = auth.uid()));
grant select, insert, update, delete on public.trip_checklist to authenticated;
revoke all on public.trip_checklist from anon;

alter table public.trip_trips add column if not exists share_token text unique;

create or replace function public.set_trip_share(p_trip_id uuid, p_enabled boolean)
returns text language plpgsql security definer set search_path = public as $$
declare v text;
begin
  if auth.uid() is null then raise exception 'not_authenticated'; end if;
  if not public.is_trip_owner(p_trip_id) then raise exception 'not_owner'; end if;
  if p_enabled then
    select share_token into v from public.trip_trips where id = p_trip_id;
    if v is null then
      v := replace(gen_random_uuid()::text, '-', '') || replace(gen_random_uuid()::text, '-', '');
      update public.trip_trips set share_token = v where id = p_trip_id;
      perform public._trip_log(p_trip_id, 'update', 'trip', 'เปิดลิงก์ให้คนนอกดูตารางเที่ยว');
    end if;
    return v;
  else
    update public.trip_trips set share_token = null where id = p_trip_id;
    perform public._trip_log(p_trip_id, 'update', 'trip', 'ปิดลิงก์ให้คนนอกดูตารางเที่ยว');
    return null;
  end if;
end $$;

create or replace function public.get_public_trip(p_token text)
returns jsonb language plpgsql stable security definer set search_path = public as $$
declare t public.trip_trips;
begin
  if p_token is null or length(p_token) < 32 then return null; end if;
  select * into t from public.trip_trips where share_token = p_token;
  if not found then return null; end if;
  return jsonb_build_object(
    'trip', jsonb_build_object('name', t.name, 'destination', t.destination, 'start_date', t.start_date, 'end_date', t.end_date, 'cover_icon', t.cover_icon),
    'items', coalesce((select jsonb_agg(jsonb_build_object('day_date', i.day_date, 'time_start', i.time_start, 'time_end', i.time_end,
              'activity', i.activity, 'location', i.location, 'kind', i.kind, 'done', i.done) order by i.day_date, i.time_start)
            from public.trip_itinerary i where i.trip_id = t.id and not i.is_idea), '[]'::jsonb));
end $$;

create or replace function public.duplicate_trip(p_src uuid, p_name text, p_start date)
returns uuid language plpgsql security definer set search_path = public as $$
declare s public.trip_trips; v_new uuid; v_code text; v_off int := 0; v_name text; v_actor text;
begin
  if auth.uid() is null then raise exception 'not_authenticated'; end if;
  if not public.is_trip_member(p_src) then raise exception 'not_member'; end if;
  select * into s from public.trip_trips where id = p_src;
  if not found then raise exception 'trip_not_found'; end if;
  v_name := nullif(btrim(coalesce(p_name, '')), '');
  if v_name is null then raise exception 'name_required'; end if;
  if p_start is not null and s.start_date is not null then v_off := p_start - s.start_date; end if;
  loop
    v_code := upper(substr(md5(random()::text || clock_timestamp()::text), 1, 6));
    exit when not exists (select 1 from public.trip_trips where code = v_code);
  end loop;
  insert into public.trip_trips(code, name, destination, start_date, end_date, base_currency, cover_icon, status, notes, created_by, split_enabled)
  values (v_code, v_name, s.destination, coalesce(p_start, s.start_date),
          case when s.end_date is null then null else s.end_date + v_off end,
          s.base_currency, s.cover_icon, 'active', s.notes, auth.uid(), s.split_enabled)
  returning id into v_new;
  perform public._link_member(v_new, auth.uid());
  update public.trip_members set role = 'หัวหน้าทริป' where trip_id = v_new and user_id = auth.uid();
  insert into public.trip_categories(trip_id, name, icon, color) select v_new, name, icon, color from public.trip_categories where trip_id = p_src;
  select coalesce(nullif(display_name, ''), username::text) into v_actor from public.profiles where id = auth.uid();
  insert into public.trip_itinerary(trip_id, day_date, time_start, time_end, location, activity, notes, kind, link_url, is_idea, done, booking_ref, attachments, updated_by, created_by)
    select v_new, day_date + v_off, time_start, time_end, location, activity, notes, kind, link_url, is_idea, false, '', '[]'::jsonb, coalesce(v_actor, ''), auth.uid()
    from public.trip_itinerary where trip_id = p_src;
  insert into public.trip_checklist(trip_id, title, created_by) select v_new, title, auth.uid() from public.trip_checklist where trip_id = p_src;
  perform public._trip_log(v_new, 'create', 'trip', 'สร้างทริปจากแม่แบบ "' || s.name || '"');
  return v_new;
end $$;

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
    'expenses', (select coalesce(jsonb_agg(to_jsonb(x)), '[]') from public.trip_expenses x),
    'settlements', (select coalesce(jsonb_agg(to_jsonb(x)), '[]') from public.trip_settlements x),
    'checklist', (select coalesce(jsonb_agg(to_jsonb(x)), '[]') from public.trip_checklist x),
    'logs', (select coalesce(jsonb_agg(to_jsonb(x)), '[]') from public.trip_logs x)
  );
end $$;

create or replace function public.keepalive_ping()
returns timestamptz language sql stable set search_path = public as $$ select now() $$;

revoke all on function public.set_trip_share(uuid, boolean) from public, anon;
revoke all on function public.duplicate_trip(uuid, text, date) from public, anon;
revoke all on function public.admin_export_all() from public, anon;
grant execute on function public.set_trip_share(uuid, boolean) to authenticated;
grant execute on function public.duplicate_trip(uuid, text, date) to authenticated;
grant execute on function public.admin_export_all() to authenticated;
grant execute on function public.get_public_trip(text) to anon, authenticated;
grant execute on function public.keepalive_ping() to anon, authenticated;;
