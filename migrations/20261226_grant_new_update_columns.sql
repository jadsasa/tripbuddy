-- คอลัมน์ที่เพิ่มทีหลัง 18 ธ.ค. ยังไม่ได้สิทธิ์ UPDATE (ทำให้ติ๊ก "ทำแล้ว", ย้ายเป็นไอเดีย, แก้ประเภท/ลิงก์/ไฟล์แนบ, แก้บิลเจ้าภาพ ไม่ได้)
-- RLS ยังคุมเหมือนเดิม (can_write_trip); created_by / id / created_at / votes ยังแก้ตรงไม่ได้
grant update (kind, done, link_url, booking_ref, attachments, is_idea) on public.trip_itinerary to authenticated;
grant update (is_treat) on public.trip_expenses to authenticated;
