// เรียก Supabase วันละครั้ง (Vercel Cron) เพื่อกันโปรเจกต์แพ็กเกจฟรีถูกหยุดเมื่อไม่มีการใช้งาน
// เรียกแค่ฟังก์ชัน keepalive_ping() ที่คืนเวลาปัจจุบัน ไม่อ่าน/เขียนข้อมูลผู้ใช้
const SUPABASE_URL = 'https://syomlmvoeykomfawgwjh.supabase.co';
const SUPABASE_KEY = 'sb_publishable_dKJFBmU4nal9KTvsKe8fEw_MWbfpQOx'; // คีย์ฝั่ง client ที่เปิดเผยได้ (เหมือนในหน้าเว็บ)

module.exports = async (req, res) => {
  try {
    const r = await fetch(`${SUPABASE_URL}/rest/v1/rpc/keepalive_ping`, {
      method: 'POST',
      headers: { apikey: SUPABASE_KEY, 'Content-Type': 'application/json' },
      body: '{}'
    });
    res.setHeader('Cache-Control', 'no-store');
    res.status(r.ok ? 200 : 502).json({ ok: r.ok, status: r.status, at: new Date().toISOString() });
  } catch (e) {
    res.status(502).json({ ok: false });
  }
};
