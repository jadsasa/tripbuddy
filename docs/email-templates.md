# TripBuddy — Supabase Email Templates

ไฟล์ HTML เต็มอยู่ใน `docs/email/` (signup.html, recovery.html, email_change.html) วางที่ Supabase → Authentication → Emails → Templates
ลิงก์เปิดหน้าในแอปที่มีปุ่มยืนยัน (กันระบบสแกนลิงก์ Hotmail/Outlook)

## Confirm signup
Subject: ยืนยันอีเมล TripBuddy
Body: docs/email/signup.html

## Reset Password
Subject: ตั้งรหัสผ่านใหม่ TripBuddy
Body: docs/email/recovery.html

## Change Email Address
Subject: ยืนยันการเปลี่ยนอีเมล TripBuddy
Body: docs/email/email_change.html
