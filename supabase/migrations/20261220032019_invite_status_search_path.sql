-- migration 20261220032019 invite_status_search_path (ดึงจากฐานข้อมูลจริง supabase_migrations.schema_migrations)
alter function public._invite_status(public.trip_invites) set search_path = public;;
