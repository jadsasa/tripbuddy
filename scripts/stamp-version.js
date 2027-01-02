// ใส่เลขเวอร์ชันไฟล์ (?v=) และชื่อแคช Service Worker ให้อัตโนมัติตอน Vercel build
// ใช้ 8 ตัวแรกของ commit SHA → ทุก deploy ได้เลขใหม่เสมอ ไม่ต้องแก้มือ
// ใน repo ยังเก็บค่าเดิมไว้ (ใช้ตอนทดสอบในเครื่อง); ไฟล์ที่ขึ้นเว็บจะถูกแทนตอน build เท่านั้น
'use strict';
const fs = require('fs');
const path = require('path');

const sha = (process.env.VERCEL_GIT_COMMIT_SHA || process.argv[2] || '').slice(0, 8);
if (!/^[0-9a-f]{8}$/.test(sha)) {
  console.log('[stamp-version] ไม่มี commit SHA — ข้าม (ใช้เลขเวอร์ชันเดิมใน repo)');
  process.exit(0);
}
const dir = path.join(__dirname, '..', 'src');
const rules = [
  ['index.html', /\?v=[0-9A-Za-z]+/g, '?v=' + sha],
  ['app.js', /\?v=[0-9A-Za-z]+/g, '?v=' + sha],
  ['sw.js', /tripbuddy-shell-[0-9A-Za-z-]+/g, 'tripbuddy-shell-' + sha],
];
let n = 0;
for (const [file, re, to] of rules) {
  const p = path.join(dir, file);
  const before = fs.readFileSync(p, 'utf8');
  const hits = (before.match(re) || []).length;
  if (!hits) { console.error(`[stamp-version] ไม่เจอจุดใส่เวอร์ชันใน ${file}`); process.exit(1); }
  fs.writeFileSync(p, before.replace(re, to));
  n += hits;
}
console.log(`[stamp-version] ใส่เวอร์ชัน ${sha} แล้ว ${n} จุด`);
