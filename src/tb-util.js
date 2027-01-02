// TripBuddy — ฟังก์ชันกลางที่ใช้ร่วมกันทุกไฟล์ (วันที่/เวลา/สิทธิ์) — โหลดก่อนไฟล์อื่นทั้งหมด
// วันที่ทั้งหมดเป็น "วันตามเวลาเครื่อง" (ไทย = UTC+7) ห้ามใช้ toISOString().slice(0,10) เพราะเป็นวันตาม UTC
'use strict';
window.TBU = (function () {
  const pad = (n) => String(n).padStart(2, '0');
  const localDate = (d = new Date()) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
  const addDays = (iso, n) => { const d = new Date(iso + 'T00:00:00'); d.setDate(d.getDate() + n); return localDate(d); };
  const daysBetween = (a, b) => Math.round((new Date(b + 'T00:00:00') - new Date(a + 'T00:00:00')) / 86400000);
  const nowHM = (d = new Date()) => `${pad(d.getHours())}:${pad(d.getMinutes())}`;
  const hm = (t) => String(t || '').slice(0, 5);
  const TH_M = ['ม.ค.', 'ก.พ.', 'มี.ค.', 'เม.ย.', 'พ.ค.', 'มิ.ย.', 'ก.ค.', 'ส.ค.', 'ก.ย.', 'ต.ค.', 'พ.ย.', 'ธ.ค.'];
  const shortTH = (iso) => { if (!iso) return ''; const d = new Date(iso + 'T00:00:00'); return isNaN(d) ? String(iso) : `${d.getDate()} ${TH_M[d.getMonth()]}`; };
  // สิทธิ์ในทริปปัจจุบัน (ฐานข้อมูลบังคับสิทธิ์จริง ตัวนี้ใช้ซ่อน/แสดงปุ่มเท่านั้น)
  const isViewer = () => typeof state !== 'undefined' && state.myRole === 'viewer';
  return { pad, localDate, addDays, daysBetween, nowHM, hm, TH_M, shortTH, isViewer };
})();
