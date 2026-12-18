alter table public.trip_trips alter column created_by set default auth.uid();
