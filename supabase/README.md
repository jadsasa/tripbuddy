# ฐานข้อมูล (Supabase)

## migrations/
- ไฟล์ `<version>_<name>.sql` ตรงกับรายการใน `supabase_migrations.schema_migrations` ของฐานข้อมูลจริงทุกไฟล์
- `rollback/<version>_<name>_rollback.sql` = SQL ย้อนกลับของ migration นั้น (ตั้งแต่ 23 ธ.ค. 2026 ทุกครั้งต้องมี)
- migration ก่อน 23 ธ.ค. ดึงมาจากฐานข้อมูลจริง ไม่มีไฟล์ย้อนกลับ

## ขั้นตอนทุกครั้งที่แก้ฐานข้อมูล
1. เขียนไฟล์ migration + rollback ใน repo ก่อน
2. ทดสอบในธุรกรรม (DO block ที่จบด้วย `raise exception 'RESULT:...'`) แล้วค่อย apply
3. apply ด้วยชื่อเดียวกับไฟล์ แล้วเปลี่ยนชื่อไฟล์ให้เลขเวอร์ชันตรงกับที่ฐานข้อมูลบันทึก
4. รัน `tests/db/check_column_grants.sql` (ต้องได้ 0 แถว) และ `tests/db/permissions.sql` (ต้องได้ `RESULT:PASS`)
5. รัน `tests/db/list_migrations.sql` เทียบกับรายชื่อไฟล์ใน `supabase/migrations/`
