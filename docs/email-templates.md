# TripBuddy — Supabase Email Templates (กันระบบสแกนลิงก์ Hotmail/Outlook)

วางที่ Supabase → Authentication → Emails → Templates **หลังโค้ดใหม่ขึ้นเว็บแล้วเท่านั้น**
ลิงก์จะเปิดหน้าในแอปที่มีปุ่ม "ยืนยัน" แอปเรียก verifyOtp(token_hash) เมื่อกดปุ่มเท่านั้น

## Confirm signup
Subject: ยืนยันอีเมลสำหรับ TripBuddy
```html
<h2>ยินดีต้อนรับสู่ TripBuddy</h2>
<p>กดปุ่มด้านล่าง แล้วกด "ยืนยันอีเมล" ในหน้าที่เปิดขึ้น เพื่อเริ่มใช้งาน</p>
<p><a href="{{ .SiteURL }}/?tb_verify={{ .TokenHash }}&type=signup" style="display:inline-block;padding:12px 22px;background:#0d9488;color:#fff;border-radius:10px;text-decoration:none;font-weight:bold;">ไปหน้ายืนยันอีเมล</a></p>
<p style="color:#666;font-size:13px;">ถ้าคุณไม่ได้สมัคร TripBuddy ไม่ต้องทำอะไร</p>
```

## Reset Password
Subject: ตั้งรหัสผ่านใหม่ TripBuddy
```html
<h2>ตั้งรหัสผ่านใหม่</h2>
<p>กดปุ่มด้านล่าง แล้วกด "ตั้งรหัสผ่านใหม่" ในหน้าที่เปิดขึ้น</p>
<p><a href="{{ .SiteURL }}/?tb_verify={{ .TokenHash }}&type=recovery" style="display:inline-block;padding:12px 22px;background:#0d9488;color:#fff;border-radius:10px;text-decoration:none;font-weight:bold;">ตั้งรหัสผ่านใหม่</a></p>
<p style="color:#666;font-size:13px;">ถ้าคุณไม่ได้ขอตั้งรหัสผ่านใหม่ ไม่ต้องทำอะไร รหัสผ่านเดิมยังใช้ได้</p>
```

## Change Email Address
Subject: ยืนยันอีเมลใหม่ TripBuddy
```html
<h2>ยืนยันอีเมลใหม่</h2>
<p>มีคำขอเปลี่ยนอีเมลบัญชี TripBuddy จาก {{ .Email }} เป็น {{ .NewEmail }}</p>
<p><a href="{{ .SiteURL }}/?tb_verify={{ .TokenHash }}&type=email_change" style="display:inline-block;padding:12px 22px;background:#0d9488;color:#fff;border-radius:10px;text-decoration:none;font-weight:bold;">ไปหน้ายืนยันอีเมลใหม่</a></p>
<p style="color:#666;font-size:13px;">ถ้าคุณไม่ได้ขอเปลี่ยนอีเมล ไม่ต้องกด และเปลี่ยนรหัสผ่านทันที</p>
```
