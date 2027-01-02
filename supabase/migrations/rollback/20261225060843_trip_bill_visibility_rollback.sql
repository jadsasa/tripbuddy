alter table public.trip_trips drop constraint if exists trip_trips_bill_visibility_chk;
alter table public.trip_trips drop column if exists bill_viewers;
alter table public.trip_trips drop column if exists bill_visibility;
