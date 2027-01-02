-- migration 20261219011404 disable_join_by_code (ดึงจากฐานข้อมูลจริง supabase_migrations.schema_migrations)
revoke all on function public.join_trip_by_code(text) from public, anon, authenticated;;
