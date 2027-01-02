-- migration 20261220122820 theme_sync_trip_color (ดึงจากฐานข้อมูลจริง supabase_migrations.schema_migrations)
alter table public.profiles add column if not exists theme jsonb;
alter table public.trip_trips add column if not exists theme_color text;
alter table public.trip_trips drop constraint if exists trip_trips_theme_color_chk;
alter table public.trip_trips add constraint trip_trips_theme_color_chk check (theme_color is null or theme_color ~ '^#[0-9a-fA-F]{6}$');

create or replace function public.save_my_theme(p_theme jsonb) returns void
language plpgsql security definer set search_path = public as $$
begin
  if auth.uid() is null then raise exception 'not_authenticated'; end if;
  if p_theme is not null and (jsonb_typeof(p_theme) <> 'object' or length(p_theme::text) > 2000) then
    raise exception 'invalid_theme';
  end if;
  update public.profiles set theme = p_theme where id = auth.uid();
end $$;
revoke all on function public.save_my_theme(jsonb) from public, anon;
grant execute on function public.save_my_theme(jsonb) to authenticated;;
