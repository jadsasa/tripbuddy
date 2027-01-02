-- migration 20261226152208 grant_new_update_columns (ดึงจากฐานข้อมูลจริง supabase_migrations.schema_migrations)
grant update (kind, done, link_url, booking_ref, attachments, is_idea) on public.trip_itinerary to authenticated;
grant update (is_treat) on public.trip_expenses to authenticated;;
