-- ซ่อนยอดบิลที่ฐานข้อมูล (ไม่ใช่แค่ที่หน้าจอ)
-- เดิม: ทุกคนในทริปอ่านยอดทุกบิลได้ แอปค่อยซ่อนบนหน้าจอ → เปิดเครื่องมือนักพัฒนาก็เห็นยอดได้
-- ใหม่: ห้ามอ่านคอลัมน์ยอด/รูปบิลตรง ๆ ต้องอ่านผ่าน trip_expenses_visible() ซึ่งคืนยอดเป็น null
--       เมื่อทริปปิดระบบหาร และผู้อ่านไม่ได้สิทธิ์เห็นบิลทั้งหมด และไม่ใช่คนบันทึกบิลนั้น
-- ประวัติ (trip_logs.summary) ก็อ่านผ่าน trip_logs_visible() ซึ่งตัดยอดในวงเล็บออกเมื่อปิดระบบหาร

-- 1) ใครเห็นยอดบิลทั้งหมดของทริปนี้ (ตรงกับ tbCanSeeAllBills ในแอป)
create or replace function public.can_see_all_bills(p_trip uuid)
returns boolean language sql stable security definer set search_path = public as $$
  select coalesce((
    select t.split_enabled is distinct from false
        or public.is_trip_owner(t.id)
        or t.bill_visibility = 'all'
        or auth.uid() = any(coalesce(t.bill_viewers, '{}'::uuid[]))
    from public.trip_trips t where t.id = p_trip), false);
$$;
revoke all on function public.can_see_all_bills(uuid) from public, anon;
grant execute on function public.can_see_all_bills(uuid) to authenticated;

-- 2) บิลของทริป (ยอดที่ไม่มีสิทธิ์เห็น = null, amount_hidden = true)
create or replace function public.trip_expenses_visible(p_trip uuid)
returns setof jsonb language plpgsql stable security definer set search_path = public as $$
declare see_all boolean;
begin
  if auth.uid() is null or not public.is_trip_member(p_trip) then return; end if;
  see_all := public.can_see_all_bills(p_trip);
  return query
    select case when see_all or e.created_by = auth.uid()
                then to_jsonb(e) || '{"amount_hidden":false}'::jsonb
                else to_jsonb(e) || jsonb_build_object('amount', null, 'amount_base', null, 'exchange_rate', null,
                                                      'split_amounts', null, 'bill_image_url', null, 'amount_hidden', true) end
    from public.trip_expenses e
    where e.trip_id = p_trip
    order by e.expense_date desc nulls last, e.created_at desc;
end $$;
revoke all on function public.trip_expenses_visible(uuid) from public, anon;
grant execute on function public.trip_expenses_visible(uuid) to authenticated;

-- 3) ประวัติของทริป (ปิดระบบหาร → ตัด "(... ตัวเลข ...)" ท้ายข้อความของบิลออก เหมือนที่แอปทำ)
create or replace function public.trip_logs_visible(p_trip uuid, p_before timestamptz default null, p_limit int default 100)
returns setof jsonb language plpgsql stable security definer set search_path = public as $$
declare off boolean;
begin
  if auth.uid() is null or not public.is_trip_member(p_trip) then return; end if;
  select t.split_enabled = false into off from public.trip_trips t where t.id = p_trip;
  return query
    select case when coalesce(off, false) and l.entity_type = 'expense'
                then to_jsonb(l) || jsonb_build_object('summary', regexp_replace(coalesce(l.summary, ''), '\s*\([^()]*\d[^()]*\)\s*$', ''))
                else to_jsonb(l) end
    from public.trip_logs l
    where l.trip_id = p_trip and (p_before is null or l.created_at < p_before)
    order by l.created_at desc
    limit least(greatest(coalesce(p_limit, 100), 1), 500);
end $$;
revoke all on function public.trip_logs_visible(uuid, timestamptz, int) from public, anon;
grant execute on function public.trip_logs_visible(uuid, timestamptz, int) to authenticated;

-- 4) ปิดการอ่านคอลัมน์ยอด/รูปบิล และข้อความประวัติแบบตรง
revoke select on public.trip_expenses from anon, authenticated;
grant select (id, trip_id, title, currency, category_id, paid_by, split_type, split_members, expense_date, notes,
              updated_by, created_at, updated_at, created_by, is_treat) on public.trip_expenses to authenticated;
revoke select on public.trip_logs from anon, authenticated;
grant select (id, trip_id, actor_name, action, entity_type, created_at) on public.trip_logs to authenticated;

-- 5) สุขอนามัยสิทธิ์: TRUNCATE ข้าม RLS ได้ ไม่มีเหตุให้ผู้ใช้ทั่วไปมี
revoke truncate on all tables in schema public from anon, authenticated;
