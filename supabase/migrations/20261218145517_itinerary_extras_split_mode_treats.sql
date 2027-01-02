-- migration 20261218145517 itinerary_extras_split_mode_treats (ดึงจากฐานข้อมูลจริง supabase_migrations.schema_migrations)
alter table public.trip_itinerary
  add column if not exists kind text not null default 'other',
  add column if not exists done boolean not null default false,
  add column if not exists link_url text not null default '',
  add column if not exists booking_ref text not null default '',
  add column if not exists attachments jsonb not null default '[]'::jsonb,
  add column if not exists is_idea boolean not null default false;
alter table public.trip_itinerary drop constraint if exists trip_itinerary_kind_check;
alter table public.trip_itinerary add constraint trip_itinerary_kind_check check (kind in ('travel','stay','food','sight','shop','activity','other'));
alter table public.trip_itinerary drop constraint if exists trip_itinerary_link_check;
alter table public.trip_itinerary add constraint trip_itinerary_link_check check (link_url = '' or link_url ~* '^https?://');
alter table public.trip_itinerary drop constraint if exists trip_itinerary_attach_check;
alter table public.trip_itinerary add constraint trip_itinerary_attach_check check (jsonb_typeof(attachments) = 'array' and jsonb_array_length(attachments) <= 10);

alter table public.trip_trips add column if not exists split_enabled boolean not null default true;
alter table public.trip_expenses add column if not exists is_treat boolean not null default false;

update storage.buckets set allowed_mime_types = array['image/jpeg','image/png','image/webp','application/pdf'] where id = 'trip-assets';;
