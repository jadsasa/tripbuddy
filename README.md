# TripBuddy
แอปวางแผนทริปและหารค่าใช้จ่าย (Vanilla JS + Supabase) — ล็อกอินด้วย Local User ที่ Admin สร้างให้

- ซอร์สหน้าเว็บอยู่ใน `src/` (Output Directory ของ Vercel = `src`, ตั้งไว้ใน `vercel.json`)
- ฐานข้อมูล: Supabase project `syomlmvoeykomfawgwjh` — ไฟล์ migration อยู่ใน `supabase/migrations/`
- หลัง deploy รัน `./smoke-test.sh https://tripbuddy-jjm17.vercel.app`
- เชื่อม GitHub ↔ Vercel: `git init && git add . && git commit` แล้ว push ไป repo ของคุณ จากนั้น Vercel → Project → Settings → Git → Connect

## โครงสร้างล่าสุด
- `src/app.js` = loader โหลด `app-1..4.js` ตามลำดับ + ลงทะเบียน PWA (`manifest.webmanifest`, `sw.js`)
- ฟีเจอร์: รูปบิล private (signed URL), หารไม่เท่ากัน, ดึงเรทอัตโนมัติ (frankfurter.dev), พิมพ์/PDF และคัดลอกสรุป, ปุ่มจ่ายคืนมี confirm
- ออฟไลน์รองรับเฉพาะ shell ของแอป (ยังแก้ข้อมูลตอนออฟไลน์ไม่ได้)
- ทดสอบ: `npm i jsdom && node test.js` (mock Supabase) และ `./smoke-test.sh <url>` หลัง deploy
