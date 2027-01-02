-- migration 20261225060843 trip_bill_visibility (ดึงจากฐานข้อมูลจริง supabase_migrations.schema_migrations)
alter table public.trip_trips add column if not exists bill_visibility text not null default 'recorder';
alter table public.trip_trips add column if not exists bill_viewers uuid[] not null default '{}';
alter table public.trip_trips drop constraint if exists trip_trips_bill_visibility_chk;
alter table public.trip_trips add constraint trip_trips_bill_visibility_chk check (bill_visibility in ('recorder','all') and coalesce(array_length(bill_viewers,1),0) <= 100);;
