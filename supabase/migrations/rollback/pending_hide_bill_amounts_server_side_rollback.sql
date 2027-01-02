-- ย้อนกลับ: ให้อ่านยอดบิลและประวัติตรงได้เหมือนเดิม (แอปเวอร์ชันเก่าใช้ select('*'))
grant select on public.trip_expenses to anon, authenticated;
grant select on public.trip_logs to anon, authenticated;
drop function if exists public.trip_logs_visible(uuid, timestamptz, int);
drop function if exists public.trip_expenses_visible(uuid);
drop function if exists public.can_see_all_bills(uuid);
-- TRUNCATE ไม่คืนให้ (ถ้าจำเป็นจริง: grant truncate on all tables in schema public to anon, authenticated;)
