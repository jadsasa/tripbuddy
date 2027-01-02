-- bucket trip-assets เป็น private + จำกัดสิทธิ์ตามสมาชิกทริป (โฟลเดอร์แรกของ path = trip_id)
create or replace function public.can_access_asset(p_name text)
returns boolean language plpgsql stable security invoker set search_path = public as $$
declare v_trip uuid;
begin
  begin v_trip := split_part(p_name, '/', 1)::uuid; exception when others then return false; end;
  return public.is_trip_member(v_trip);
end $$;
revoke all on function public.can_access_asset(text) from public, anon;
grant execute on function public.can_access_asset(text) to authenticated;
update storage.buckets set public = false where id = 'trip-assets';
-- policies บน storage.objects: select/insert ต้อง can_access_asset(name); update ต้องเป็น owner; delete เป็น owner หรือเจ้าของทริป
-- (ดูนิยามจริงใน Supabase: ตาราง storage.objects policies ของ trip-assets)
