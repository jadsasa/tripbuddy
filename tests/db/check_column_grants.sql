-- เช็กสิทธิ์แก้คอลัมน์: ตารางที่ล็อกสิทธิ์รายคอลัมน์ (ไม่ได้ให้ UPDATE ทั้งตาราง)
-- คอลัมน์ใหม่ที่ลืม grant จะโผล่ในผลลัพธ์ → ต้องเป็น 0 แถว
-- รันทุกครั้งหลังเพิ่มคอลัมน์ (ALTER TABLE ... ADD COLUMN)
-- คอลัมน์ที่ตั้งใจห้ามแก้ตรง (รายการยกเว้นด้านล่าง): id, created_at, created_by, user_id, left_at, votes
select cl.relname as table_name, a.attname as column_name
from pg_class cl
join pg_namespace n on n.oid = cl.relnamespace and n.nspname = 'public'
join pg_attribute a on a.attrelid = cl.oid and a.attnum > 0 and not a.attisdropped
where cl.relkind = 'r'
  and not has_table_privilege('authenticated', cl.oid, 'UPDATE')
  and exists (select 1 from pg_attribute a2 where a2.attrelid = cl.oid and a2.attnum > 0 and not a2.attisdropped
              and has_column_privilege('authenticated', cl.oid, a2.attnum, 'UPDATE'))
  and not has_column_privilege('authenticated', cl.oid, a.attnum, 'UPDATE')
  and a.attname not in ('id', 'created_at', 'created_by', 'user_id', 'left_at', 'votes')
order by 1, 2;
