# TripBuddy
แอปวางแผนทริปและหารค่าใช้จ่าย (Vanilla JS + Supabase) — ล็อกอินด้วย Local User ที่ Admin สร้างให้

- ซอร์สหน้าเว็บอยู่ใน `src/` (Output Directory ของ Vercel = `src`, ตั้งไว้ใน `vercel.json`)
- ฐานข้อมูล: Supabase project `syomlmvoeykomfawgwjh` — ไฟล์ migration อยู่ใน `supabase/migrations/`
- หลัง deploy รัน `./smoke-test.sh https://tripbuddy-jjm17.vercel.app`
- เชื่อม GitHub ↔ Vercel: `git init && git add . && git commit` แล้ว push ไป repo ของคุณ จากนั้น Vercel → Project → Settings → Git → Connect

## โครงสร้างไฟล์ (src/)
โหลดตามลำดับโดย `app.js` (ไฟล์ทั้งหมดแชร์ตัวแปรระดับบนสุดร่วมกัน ลำดับสำคัญ):
1. `tb-util.js` ฟังก์ชันกลาง (`TBU`: วันที่ตามเวลาเครื่อง, เวลา, สิทธิ์ดูอย่างเดียว) — ห้ามใช้ `toISOString().slice(0,10)` หาวันที่
2. `tb-theme-boot.js` ธีม (โหลดใน `<head>`)
3. `tb-core.js` สถานะ, Supabase, ล็อกอิน, โหลดข้อมูลทริป (`tbFetchExpenses`/`tbFetchLogs` อ่านผ่านฟังก์ชันฐานข้อมูล), คำนวณยอด
4. `tb-render.js` แถบบน, `renderAll` + จุดลงทะเบียนการวาดหน้า `TB`, หน้า หารเงิน/ประวัติ
5. `tb-forms.js` ฟอร์มทริป/บิล/หมวด/สมาชิก/สรุป
6. `tb-api.js` `window.TripApp` + ผูกปุ่ม + เริ่มแอป
7. `tb-account.js` บัญชี/สิทธิ์ · `tb-overview.js` ภาพรวม · `tb-itinerary.js` ตาราง+บิล · `tb-extras.js` ออฟไลน์/อากาศ/ของที่ต้องเตรียม · `tb-stays.js` ที่พัก · `tb-theme.js` แผงธีม · `tb-summary.js` การ์ดสรุป

### การวาดหน้า: ใช้ `TB` แทนการห่อ `renderAll` ซ้อนกัน
- `TB.page('stays', (container, trip) => …)` วาดเนื้อหาแท็บ
- `TB.before(fn)` ก่อนวาด · `TB.after(fn, order)` หลังวาด — order: 10 แบนเนอร์, 20 ตกแต่งหน้า, 30 หน้าต่างลอย, 40 การ์ดสรุป
- `renderAll` คงตำแหน่งเลื่อนและช่องที่กำลังพิมพ์ไว้ (ช่อง input ต้องมี `id` หรือ `name`)

### เลขเวอร์ชันไฟล์
Vercel รัน `node scripts/stamp-version.js` ตอน build → `?v=` และชื่อแคช SW = 8 ตัวแรกของ commit SHA อัตโนมัติ (ไม่ต้องแก้มือ)

### ทดสอบ
- `node test.js` (jsdom + mock) — ต้องไม่มี `EXC`
- ฐานข้อมูลจริง (ยกเลิกเองทุกครั้ง): `tests/db/permissions.sql`, `tests/db/bill_amounts.sql` ต้องได้ `RESULT:PASS`; `tests/db/check_column_grants.sql` ต้องได้ 0 แถว
- ขั้นตอนแก้ฐานข้อมูล: `supabase/README.md`

## หมายเหตุเดิม
- `src/app.js` = loader โหลด `app-1..4.js` ตามลำดับ + ลงทะเบียน PWA (`manifest.webmanifest`, `sw.js`)
- ฟีเจอร์: รูปบิล private (signed URL), หารไม่เท่ากัน, ดึงเรทอัตโนมัติ (frankfurter.dev), พิมพ์/PDF และคัดลอกสรุป, ปุ่มจ่ายคืนมี confirm
- ออฟไลน์รองรับเฉพาะ shell ของแอป (ยังแก้ข้อมูลตอนออฟไลน์ไม่ได้)
- ทดสอบ: `npm i jsdom && node test.js` (mock Supabase) และ `./smoke-test.sh <url>` หลัง deploy
