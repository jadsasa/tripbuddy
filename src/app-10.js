// TripBuddy part 10: ใช้งานออฟไลน์, เส้นทางทั้งวัน, พยากรณ์อากาศ, เช็กลิสต์ของที่ต้องเตรียม,
// ลิงก์ให้คนนอกดูตาราง, คัดลอกทริปเป็นแม่แบบ, สำรองข้อมูล (Admin)
'use strict';

(function () {
  const SNAP = (id) => 'tb_snap_' + id;
  const QUEUE = 'tb_offline_queue';
  const LAST = 'tb_snap_last';
  const viewer = () => state.myRole === 'viewer';
  const pad = (n) => String(n).padStart(2, '0');
  const localDate = (d = new Date()) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
  const lsGet = (k, d = null) => { try { const v = localStorage.getItem(k); return v ? JSON.parse(v) : d; } catch (_) { return d; } };
  const lsSet = (k, v) => { try { localStorage.setItem(k, JSON.stringify(v)); return true; } catch (_) { return false; } };
  const params = new URLSearchParams(location.search);
  const publicToken = (params.get('view') || '').trim();
  state.checklist = state.checklist || [];
  state.offline = false;
  if (publicToken) state.publicView = true;

  const css = document.createElement('style');
  css.textContent = `
    .off-banner { margin-bottom: 12px; padding: 10px 14px; border-radius: 16px; background: rgba(245,158,11,.15); color:#92400e; font-size:.88rem; border:1px solid rgba(245,158,11,.35); }
    .it-day-head { flex-wrap: wrap; }
    .it-wx { font-size:.8rem; color: var(--text-secondary); background: rgba(255,255,255,.7); border-radius:999px; padding:3px 10px; }
    .it-route { margin-left:auto; text-decoration:none; }
    .ck-card { margin-top:16px; }
    .ck-add { display:flex; gap:8px; flex-wrap:wrap; margin-bottom:10px; }
    .ck-add .input { flex:1; min-width:160px; }
    .ck-add select { max-width:170px; flex:0 0 auto; }
    .ck-presets { margin: 4px 0 12px; padding: 10px 12px; border-radius: 14px; background: rgba(99,102,241,.06); }
    .ck-presets summary { cursor:pointer; font-weight:700; font-size:.92rem; }
    .ck-group { margin-top: 10px; }
    .ck-gtitle { font-size:.84rem; font-weight:700; color: var(--text-secondary); margin-bottom:6px; display:flex; align-items:center; gap:8px; }
    .ck-all { border:none; background:none; color: var(--accent-primary); font-family:inherit; font-size:.78rem; cursor:pointer; padding:0; text-decoration: underline; }
    .ck-chips { display:flex; flex-wrap:wrap; gap:6px; }
    .ck-p { border:1.5px solid rgba(99,102,241,.2); background:#fff; border-radius:999px; padding:6px 12px; font-family:inherit; font-size:.85rem; cursor:pointer; color: var(--text-primary); }
    .ck-p.on { background: var(--accent-primary); color:#fff; border-color: var(--accent-primary); }
    .ck-pickbar { position: sticky; bottom: 12px; z-index: 3; display:flex; gap:8px; align-items:center; flex-wrap:wrap; margin-top:12px; padding:8px 10px; border-radius:14px; background: rgba(255,255,255,.96); box-shadow: 0 6px 20px rgba(31,38,135,.15); }
    .ck-pickbar.float { position: fixed; left: 50%; transform: translateX(-50%); bottom: 24px; z-index: 950; margin:0; width: max-content; max-width: calc(100vw - 32px); }
    @media (max-width: 1024px) { .ck-pickbar.float { bottom: 96px; } }
    .ck-row { display:flex; align-items:center; gap:10px; padding:8px 10px; border-radius:12px; background:rgba(255,255,255,.55); margin-bottom:6px; }
    .ck-row.done .ck-title { text-decoration: line-through; opacity:.6; }
    .ck-row input[type=checkbox] { width:20px; height:20px; accent-color:#10b981; flex-shrink:0; }
    .ck-title { flex:1; min-width:0; font-weight:600; }
    .ck-row select { max-width:150px; padding:5px 8px; font-size:.82rem; }
    .ck-chip { cursor:pointer; }
    .pv-shell { max-width: 820px; margin: 0 auto; }
    body.public-view .sidebar, body.public-view .topbar, body.public-view .mobile-nav { display:none !important; }
    body.public-view .app-shell { padding-bottom: 24px; }
    .pv-foot { text-align:center; font-size:.8rem; color: var(--text-muted); margin: 18px 0; }
    @media (max-width: 680px) { .ck-add select, .ck-row select { max-width: 120px; } }
  `;
  document.head.appendChild(css);

  // =====================================================================
  // 1) ออฟไลน์: เก็บข้อมูลล่าสุดไว้ในเครื่อง + คิวรายจ่ายที่บันทึกตอนไม่มีสัญญาณ
  // =====================================================================
  function saveSnapshot() {
    const id = state.currentTripId;
    if (!id || !state.user) return;
    const snap = {
      at: new Date().toISOString(),
      user: { id: state.user.id, email: state.user.email },
      profile: state.profile, trips: state.trips, myRole: state.myRole, access: state.access,
      members: state.members, categories: state.categories, itinerary: state.itinerary,
      expenses: (state.expenses || []).filter(e => !e._pending), settlements: state.settlements,
      logs: (state.logs || []).slice(0, 30), checklist: state.checklist
    };
    if (lsSet(SNAP(id), snap)) lsSet(LAST, id);
  }
  function snapshotFor(id) { return lsGet(SNAP(id || lsGet(LAST))); }

  function pendingFor(tripId) {
    return (lsGet(QUEUE, []) || []).filter(q => q.payload.trip_id === tripId)
      .map(q => ({ ...q.payload, id: q.tmp, _pending: true, created_at: q.at }));
  }

  function restoreSnapshot(tripId) {
    const s = snapshotFor(tripId);
    if (!s) return false;
    state.offline = true;
    state.offlineAt = s.at;
    if (s.trips && (!state.trips || !state.trips.length)) state.trips = s.trips;
    if (!state.profile && s.profile) state.profile = s.profile;
    state.members = s.members || [];
    state.categories = s.categories || [];
    state.itinerary = s.itinerary || [];
    state.expenses = [...pendingFor(tripId), ...(s.expenses || [])];
    state.settlements = s.settlements || [];
    state.logs = s.logs || [];
    state.checklist = s.checklist || [];
    state.myRole = s.myRole || state.myRole;
    state.access = s.access || state.access || {};
    return true;
  }

  async function reachable() {
    if (!navigator.onLine) return false;
    try {
      const { error } = await state.sb.from('trip_trips').select('id').limit(1);
      return !error || !/fetch|network|Failed/i.test(String(error.message || ''));
    } catch (_) { return false; }
  }

  // ตอนเปิดแอปแบบไม่มีเน็ตและโทเคนหมดอายุ: ใช้ผู้ใช้จากข้อมูลที่เก็บไว้ (อ่านอย่างเดียว + บันทึกรายจ่ายรอส่ง)
  const origRefreshSession = refreshSession;
  window.refreshSession = async function () {
    await origRefreshSession();
    if (!state.session && !navigator.onLine) {
      const s = snapshotFor();
      if (s && s.user) { state.user = s.user; state.session = { offline: true, user: s.user }; state.offline = true; }
    }
  };

  const origLoadProfile = loadProfile;
  window.loadProfile = async function () {
    if (!navigator.onLine) {
      const s = snapshotFor();
      if (s && s.profile) { state.profile = s.profile; return { ok: false }; }
    }
    return origLoadProfile();
  };

  const origLoadTrips = loadTrips;
  window.loadTrips = async function () {
    if (!navigator.onLine) {
      const s = snapshotFor();
      if (s && s.trips) { state.trips = s.trips; state.offline = true; return; }
    }
    await origLoadTrips();
    if ((!state.trips || !state.trips.length) && !(await reachable())) {
      const s = snapshotFor();
      if (s && s.trips) { state.trips = s.trips; state.offline = true; }
    }
  };

  const prevLoadTripDetails = window.loadTripDetails;
  window.loadTripDetails = async function (tripId) {
    if (!tripId) return prevLoadTripDetails(tripId);
    if (!navigator.onLine && restoreSnapshot(tripId)) {
      state.currentTripId = tripId;
      renderAll();
      return;
    }
    await prevLoadTripDetails(tripId);
    if (state.currentTripId !== tripId) return;
    // ข้อมูลว่างผิดปกติ อาจเป็นเพราะเน็ตหลุด
    if (!state.members.length && snapshotFor(tripId) && !(await reachable())) {
      restoreSnapshot(tripId);
      renderAll();
      return;
    }
    state.offline = false;
    try {
      const { data, error } = await state.sb.from('trip_checklist').select('*').eq('trip_id', tripId).order('created_at');
      if (!error) state.checklist = data || [];
    } catch (_) { /* ignore */ }
    const pend = pendingFor(tripId);
    if (pend.length) state.expenses = [...pend, ...state.expenses];
    saveSnapshot();
    renderAll();
  };

  // ระหว่างออฟไลน์: เก็บรายจ่ายใหม่ไว้ในคิว, ไม่ส่งประวัติ
  function patchOffline() {
    if (!state.sb || state.sb.__tbOffline) return;
    const of = state.sb.from.bind(state.sb);
    state.sb.from = (t) => {
      const q = of(t);
      if (t === 'trip_expenses' || t === 'trip_logs') {
        const oi = q.insert;
        q.insert = function (p, ...r) {
          if (navigator.onLine && !state.offline) return oi.call(this, p, ...r);
          if (t === 'trip_expenses') {
            const list = lsGet(QUEUE, []) || [];
            (Array.isArray(p) ? p : [p]).forEach(x => list.push({ tmp: 'pending-' + Date.now() + '-' + Math.random().toString(36).slice(2, 6), at: new Date().toISOString(), payload: x }));
            if (!lsSet(QUEUE, list)) toast('พื้นที่ในเครื่องเต็ม บันทึกไม่สำเร็จ (ลองลบรูปบิลออก)');
            else toast('📴 ไม่มีสัญญาณ: บันทึกไว้ในเครื่องแล้ว จะส่งให้อัตโนมัติเมื่อมีสัญญาณ');
          }
          const fake = { then: (res, rej) => Promise.resolve({ data: null, error: null }).then(res, rej), select: () => fake };
          return fake;
        };
      }
      return q;
    };
    state.sb.__tbOffline = true;
  }

  async function dataUrlToBlob(u) { const r = await fetch(u); return r.blob(); }

  let syncing = false;
  async function syncQueue() {
    if (syncing || !navigator.onLine || !state.sb || !state.session || state.session.offline) return;
    const list = lsGet(QUEUE, []) || [];
    if (!list.length) return;
    syncing = true;
    const left = [];
    let sent = 0;
    try {
      for (const q of list) {
        const p = { ...q.payload };
        try {
          if (typeof p.bill_image_url === 'string' && p.bill_image_url.startsWith('data:')) {
            const blob = await dataUrlToBlob(p.bill_image_url);
            const path = `${p.trip_id}/bills/${Date.now()}-${Math.random().toString(36).slice(2, 8)}.jpg`;
            const { error: upErr } = await state.sb.storage.from('trip-assets').upload(path, blob, { contentType: 'image/jpeg', upsert: false });
            if (!upErr) p.bill_image_url = 'sb:' + path;
          }
          const { error } = await state.sb.from('trip_expenses').insert(p);
          if (error) { left.push(q); continue; }
          sent++;
          await state.sb.from('trip_logs').insert({ trip_id: p.trip_id, actor_name: p.updated_by || getActor(), action: 'create', entity_type: 'expense', summary: `บันทึกรายจ่าย "${p.title}" (${fmtMoney(p.amount_base)}) ตอนออฟไลน์` });
        } catch (_) { left.push(q); }
      }
    } finally {
      lsSet(QUEUE, left);
      syncing = false;
    }
    if (sent) {
      toast(`ส่งรายจ่ายที่บันทึกตอนออฟไลน์แล้ว ${sent} รายการ`);
      if (state.currentTripId) await loadTripDetails(state.currentTripId);
    }
  }

  window.addEventListener('online', async () => {
    if (state.session && state.session.offline) {
      await origRefreshSession();
      if (!state.session) { const s = snapshotFor(); if (s) { state.user = s.user; state.session = { offline: true, user: s.user }; } }
    }
    state.offline = false;
    await syncQueue();
    if (state.currentTripId && state.session && !state.session.offline) loadTripDetails(state.currentTripId);
  });
  window.addEventListener('offline', () => { state.offline = true; renderAll(); });

  const prevRenderAll = window.renderAll;
  window.renderAll = function () {
    patchOffline();
    prevRenderAll();
    if (state.publicView) return;
    const c = $('#tab-content');
    const pend = (lsGet(QUEUE, []) || []).length;
    if (c && (state.offline || !navigator.onLine || pend) && isLoggedIn() && !c.querySelector('.off-banner')) {
      const at = state.offlineAt ? fmtDateTime(state.offlineAt) : '';
      c.insertAdjacentHTML('afterbegin', `<div class="off-banner">${state.offline || !navigator.onLine
        ? `📴 ออฟไลน์ — แสดงข้อมูลล่าสุด${at ? ' เมื่อ ' + esc(at) : ''} • บันทึกรายจ่ายใหม่ได้ ระบบจะส่งให้เมื่อมีสัญญาณ`
        : '⏳ มีรายจ่ายที่บันทึกตอนออฟไลน์กำลังรอส่ง'}${pend ? ` (รอส่ง ${pend} รายการ)` : ''}</div>`);
    }
    if (navigator.onLine && pend && !syncing) setTimeout(syncQueue, 500);
    updateCkFloat();
  };

  // ระหว่างออฟไลน์ ห้ามแก้รายการที่มีอยู่ (ต้องมีสัญญาณ)
  const prevOpenExpense = window.openExpenseModal;
  window.openExpenseModal = function (expId = null) {
    if (expId && (state.offline || !navigator.onLine)) return toast('แก้ไขรายการเดิมต้องมีสัญญาณอินเทอร์เน็ต');
    if (expId && String(expId).startsWith('pending-')) return toast('รายการนี้ยังรอส่ง แก้ไขได้หลังส่งสำเร็จ');
    return prevOpenExpense(expId);
  };
  window.TripApp.openExpenseModal = window.openExpenseModal;

  // =====================================================================
  // 3) พยากรณ์อากาศ (Open-Meteo, ไม่ต้องใช้คีย์)
  // =====================================================================
  const WX = {
    0: ['☀️', 'แดดจัด'], 1: ['🌤️', 'แดดเป็นส่วนใหญ่'], 2: ['⛅', 'มีเมฆบางส่วน'], 3: ['☁️', 'เมฆมาก'],
    45: ['🌫️', 'หมอก'], 48: ['🌫️', 'หมอกน้ำค้างแข็ง'], 51: ['🌦️', 'ฝนปรอย'], 53: ['🌦️', 'ฝนปรอย'], 55: ['🌦️', 'ฝนปรอย'],
    61: ['🌧️', 'ฝนเล็กน้อย'], 63: ['🌧️', 'ฝนปานกลาง'], 65: ['🌧️', 'ฝนหนัก'], 80: ['🌦️', 'ฝนเป็นช่วง'], 81: ['🌧️', 'ฝนเป็นช่วง'], 82: ['⛈️', 'ฝนหนักเป็นช่วง'],
    95: ['⛈️', 'พายุฝนฟ้าคะนอง'], 96: ['⛈️', 'พายุฝน'], 99: ['⛈️', 'พายุฝน']
  };
  const wxOf = (c) => WX[c] || (c >= 71 && c <= 77 ? ['❄️', 'หิมะ'] : ['🌡️', '']);
  const wxMem = {};

  async function geocode(dest) {
    const parts = String(dest || '').split(/[,/|]/).map(s => s.trim()).filter(Boolean).reverse();
    for (const name of parts) {
      for (const lang of ['th', 'en']) {
        try {
          const r = await fetch(`https://geocoding-api.open-meteo.com/v1/search?name=${encodeURIComponent(name)}&count=1&language=${lang}&format=json`);
          if (!r.ok) continue;
          const j = await r.json();
          const g = j && j.results && j.results[0];
          if (g) return { lat: g.latitude, lon: g.longitude, name: g.name };
        } catch (_) { /* ignore */ }
      }
    }
    return null;
  }

  async function forecastFor(trip) {
    if (!trip || !trip.destination) return null;
    const key = 'tb_wx_' + trip.id + '_' + trip.destination;
    if (wxMem[key]) return wxMem[key];
    const cached = lsGet(key);
    if (cached && Date.now() - cached.t < 3 * 3600 * 1000) return (wxMem[key] = cached.d);
    if (!navigator.onLine) return cached ? cached.d : null;
    const p = (async () => {
      const g = await geocode(trip.destination);
      if (!g) return null;
      try {
        const r = await fetch(`https://api.open-meteo.com/v1/forecast?latitude=${g.lat}&longitude=${g.lon}&daily=weather_code,temperature_2m_max,temperature_2m_min,precipitation_probability_max&timezone=Asia%2FBangkok&forecast_days=16`);
        if (!r.ok) return null;
        const j = await r.json();
        const out = { place: g.name, days: {} };
        (j.daily?.time || []).forEach((d, i) => {
          out.days[d] = { c: j.daily.weather_code[i], hi: j.daily.temperature_2m_max[i], lo: j.daily.temperature_2m_min[i], p: j.daily.precipitation_probability_max?.[i] };
        });
        lsSet(key, { t: Date.now(), d: out });
        return out;
      } catch (_) { return null; }
    })();
    wxMem[key] = p;
    const res = await p;
    wxMem[key] = res;
    return res;
  }

  function wxText(w) {
    const [e, t] = wxOf(w.c);
    return `${e} ${Math.round(w.lo)}–${Math.round(w.hi)}°C${w.p != null ? ` • ฝน ${w.p}%` : ''}`;
  }

  async function fillWeather(trip) {
    const spans = $$('.it-wx[data-day]');
    if (!spans.length || !trip) return;
    const f = await forecastFor(trip);
    if (!f) return;
    $$('.it-wx[data-day]').forEach(s => {
      const w = f.days[s.dataset.day];
      if (w) { s.textContent = wxText(w); s.title = `${wxOf(w.c)[1]} (${f.place})`; s.style.display = ''; }
    });
  }

  // =====================================================================
  // 2) เส้นทางทั้งวัน + 3) อากาศ + 4) เช็กลิสต์ ในหน้าตารางเที่ยว
  // =====================================================================
  function dayRouteUrl(locs) {
    const stops = locs.slice(0, 10);
    const dest = stops[stops.length - 1];
    const wps = stops.slice(0, -1);
    return 'https://www.google.com/maps/dir/?api=1&travelmode=driving&destination=' + encodeURIComponent(dest)
      + (wps.length ? '&waypoints=' + encodeURIComponent(wps.join('|')) : '');
  }

  function decorateDays() {
    const plans = state.itinerary.filter(i => !i.is_idea).sort((a, b) => `${a.day_date} ${a.time_start || '99'}`.localeCompare(`${b.day_date} ${b.time_start || '99'}`));
    $$('.it-day').forEach(dayEl => {
      const badge = dayEl.querySelector('.it-day-badge');
      const head = dayEl.querySelector('.it-day-head');
      if (!badge || !head || head.querySelector('.it-wx')) return;
      const day = dayEl.dataset.day;
      if (!day) return;
      head.insertAdjacentHTML('beforeend', `<span class="it-wx" data-day="${esc(day)}" style="display:none;"></span>`);
      const locs = plans.filter(p => p.day_date === day && p.location).map(p => p.location);
      if (locs.length >= 2) head.insertAdjacentHTML('beforeend', `<a class="btn btn-glass btn-sm it-route" href="${esc(dayRouteUrl(locs))}" target="_blank" rel="noopener" title="เปิดเส้นทางผ่านทุกจุดของวันนี้ใน Google Maps">🗺️ เส้นทางทั้งวัน (${Math.min(locs.length, 10)} จุด)</a>`);
    });
  }

  const CK_PRESETS = [
    ['👕 เสื้อผ้า', ['เสื้อกันหนาว', 'เสื้อแจ็กเก็ต', 'หมวกไหมพรม', 'ถุงมือ', 'ผ้าพันคอ', 'ถุงเท้า', 'ชุดนอน', 'กางเกงขายาว', 'เสื้อยืด', 'ชุดชั้นใน', 'รองเท้าผ้าใบ', 'รองเท้าแตะ', 'เสื้อกันฝน', 'ร่ม', 'แว่นกันแดด', 'หมวกกันแดด']],
    ['🧴 ของใช้ส่วนตัว', ['แปรงสีฟัน', 'ยาสีฟัน', 'สบู่/ครีมอาบน้ำ', 'แชมพู', 'ผ้าเช็ดตัว', 'โลชั่น', 'ลิปมัน', 'ครีมกันแดด', 'ทิชชู่เปียก', 'ทิชชู่', 'ยากันยุง', 'ที่โกนหนวด', 'หวี', 'เจลล้างมือ']],
    ['💊 ยา/สุขภาพ', ['ยาประจำตัว', 'ยาพารา', 'ยาแก้แพ้', 'ยาแก้เมารถ', 'ยาแก้ท้องเสีย', 'ยาธาตุน้ำขาว', 'พลาสเตอร์', 'ยาดม/ยาหม่อง', 'หน้ากากอนามัย']],
    ['🪪 เอกสาร/เงิน', ['บัตรประชาชน', 'ใบขับขี่', 'เงินสด', 'บัตร ATM/เครดิต', 'ตั๋ว/ใบจองที่พัก', 'ประกันรถ/พ.ร.บ.']],
    ['🔌 อุปกรณ์', ['มือถือ', 'ที่ชาร์จมือถือ', 'พาวเวอร์แบงก์', 'ที่ชาร์จในรถ', 'สายชาร์จสำรอง', 'หูฟัง', 'กล้อง', 'แบตกล้องสำรอง', 'ไฟฉาย', 'ปลั๊กพ่วง']],
    ['⛺ แคมป์ปิ้ง', ['เต็นท์', 'ถุงนอน', 'แผ่นรองนอน', 'หมอนเป่าลม', 'ผ้าห่ม', 'เก้าอี้สนาม', 'โต๊ะพับ', 'ไฟแคมป์', 'เตาแก๊สพกพา', 'แก๊สกระป๋อง', 'หม้อ/กระทะ', 'ช้อนส้อม/แก้ว', 'กระติกน้ำแข็ง', 'ถุงขยะ', 'ไฟแช็ก', 'มีดพับ']],
    ['🚗 เดินทาง', ['เติมน้ำมันรถ', 'เช็กลมยาง', 'น้ำดื่ม', 'ขนม', 'ถุงพลาสติก', 'หมอนรองคอ', 'กระเป๋าเป้', 'กระเป๋าเดินทาง']]
  ];
  state.ckPick = state.ckPick || new Set();

  function presetsHtml(list) {
    const have = new Set(list.map(x => x.title.trim()));
    const n = state.ckPick.size;
    const open = state.ckPresetsOpen !== undefined ? state.ckPresetsOpen : list.length === 0;
    return `<details class="ck-presets" ${open ? 'open' : ''} ontoggle="window.TripApp.ckPresetsToggle(this.open)">
      <summary>📋 เลือกจากรายการแนะนำ <span class="hint">(แตะเพื่อเลือกหลายอย่าง แล้วกดเพิ่มทีเดียว)</span></summary>
      ${CK_PRESETS.map(([g, items], gi) => {
        const left = items.filter(t => !have.has(t));
        if (!left.length) return '';
        return `<div class="ck-group"><div class="ck-gtitle">${g} <button type="button" class="ck-all" onclick="window.TripApp.ckPickGroup(${gi})">เลือกทั้งหมวด</button></div>
          <div class="ck-chips">${left.map(t => `<button type="button" class="ck-p ${state.ckPick.has(t) ? 'on' : ''}" data-t="${esc(t)}" onclick="window.TripApp.ckPickToggle(this.dataset.t)">${state.ckPick.has(t) ? '✓ ' : ''}${esc(t)}</button>`).join('')}</div></div>`;
      }).join('')}
      <div class="ck-pickbar"><button type="button" class="btn btn-primary btn-sm" ${n ? '' : 'disabled'} onclick="window.TripApp.ckAddPicked()">+ เพิ่มที่เลือก (${n})</button>
        ${n ? '<button type="button" class="btn btn-glass btn-sm" onclick="window.TripApp.ckPickClear()">ล้างที่เลือก</button>' : ''}
        <span class="hint">ผู้รับผิดชอบตามช่องด้านบน</span></div>
    </details>`;
  }

  function updateCkFloat() {
    let f = document.getElementById('ck-float');
    const n = state.ckPick.size;
    if (!n || state.activeTab !== 'itinerary' || !document.getElementById('ck-card')) { if (f) f.style.display = 'none'; return; }
    if (!f) { f = document.createElement('div'); f.id = 'ck-float'; f.className = 'ck-pickbar float'; document.body.appendChild(f); }
    f.style.display = 'flex';
    f.innerHTML = `<button type="button" class="btn btn-primary btn-sm" onclick="window.TripApp.ckAddPicked()">+ เพิ่มที่เลือก (${n})</button>
      <button type="button" class="btn btn-glass btn-sm" onclick="window.TripApp.ckPickClear()">ล้าง</button>`;
  }

  function checklistHtml() {
    const list = state.checklist || [];
    const done = list.filter(x => x.done).length;
    const canWrite = !viewer() && !state.offline;
    const members = state.members.filter(m => !m.left_at);
    const opts = (sel) => `<option value="">ไม่ระบุคน</option>` + members.map(m => `<option value="${m.id}" ${sel === m.id ? 'selected' : ''}>${esc(m.name)}</option>`).join('');
    return `<div class="card glass ck-card" id="ck-card">
      <div class="section-header"><div class="section-title">🎒 ของที่ต้องเตรียม (${done}/${list.length})</div></div>
      ${canWrite ? `<form class="ck-add" id="ck-add" onsubmit="event.preventDefault();window.TripApp.ckAdd();">
        <input class="input" id="ck-title" maxlength="200" placeholder="พิมพ์เองถ้าไม่มีในรายการด้านล่าง" />
        <select class="input" id="ck-who" onchange="state.ckWho=this.value">${opts(state.ckWho || '')}</select>
        <button type="submit" class="btn btn-primary btn-sm">+ เพิ่ม</button></form>
        ${presetsHtml(list)}` : ''}
      ${list.length === 0 ? '<div class="ov-empty">ยังไม่มีรายการ เพิ่มของที่ต้องเตรียมและเลือกได้ว่าใครรับผิดชอบ</div>'
        : list.map(x => `<div class="ck-row ${x.done ? 'done' : ''}">
          <input type="checkbox" ${x.done ? 'checked' : ''} ${canWrite ? '' : 'disabled'} onchange="window.TripApp.ckToggle('${x.id}', this.checked)" />
          <span class="ck-title">${esc(x.title)}</span>
          ${canWrite ? `<select class="input" onchange="window.TripApp.ckAssign('${x.id}', this.value)">${opts(x.assignee)}</select>`
            : `<span class="hint">${esc(state.members.find(m => m.id === x.assignee)?.name || '')}</span>`}
          ${canWrite && canEditRow(x) ? `<button type="button" class="btn btn-danger-soft btn-sm" onclick="window.TripApp.ckDelete('${x.id}')">ลบ</button>` : ''}
        </div>`).join('')}
    </div>`;
  }

  const prevRenderItinerary = window.renderItinerary;
  window.renderItinerary = function (container) {
    prevRenderItinerary(container);
    decorateDays();
    const main = container.querySelector('.it-main');
    if (main) main.insertAdjacentHTML('afterend', checklistHtml());
    fillWeather(currentTrip());
  };

  async function ckWrite(promise, okMsg) {
    const { error } = await promise;
    if (error) { toast('บันทึกไม่สำเร็จ: ' + authErrorText(error)); return false; }
    if (okMsg) toast(okMsg);
    return true;
  }
  async function reloadChecklist() {
    const { data } = await state.sb.from('trip_checklist').select('*').eq('trip_id', state.currentTripId).order('created_at');
    state.checklist = data || [];
    saveSnapshot();
    renderAll();
  }

  // =====================================================================
  // 6) ลิงก์ให้คนนอกดูตาราง, 8) คัดลอกทริปเป็นแม่แบบ — เมนู ⋯ ในหน้าภาพรวม
  // =====================================================================
  const prevRenderOverview = window.renderOverview;
  window.renderOverview = function (container, trip) {
    prevRenderOverview(container, trip);
    const menu = $('#ov-menu');
    if (menu && !state.offline) {
      const owner = isTripOwner(trip);
      menu.insertAdjacentHTML('afterbegin',
        (owner ? `<button type="button" class="tb-menu-item" onclick="window.TripApp.openShareView()">🔗 ลิงก์ให้คนนอกดูตาราง${trip.share_token ? ' (เปิดอยู่)' : ''}</button>` : '') +
        `<button type="button" class="tb-menu-item" onclick="window.TripApp.openDuplicateTrip()">📋 ใช้ทริปนี้เป็นแม่แบบ</button>`);
    }
    const row = container.querySelector('.ov-hero-row');
    const list = state.checklist || [];
    if (row && list.length) {
      row.insertAdjacentHTML('beforeend', `<button type="button" class="ov-phase soon ck-chip" style="border:none;" onclick="window.TripApp.setTab('itinerary');setTimeout(()=>{const e=document.getElementById('ck-card');if(e&&e.scrollIntoView)e.scrollIntoView({behavior:'smooth'})},60)">🎒 เตรียมของ ${list.filter(x => x.done).length}/${list.length}</button>`);
    }
    // อากาศวันนี้/วันแรกในการ์ด "วันนี้ / ถัดไป"
    const nn = container.querySelector('.nn-card .section-title');
    if (nn) {
      nn.insertAdjacentHTML('beforeend', ` <span class="it-wx" data-day="${esc(localDate() >= (trip.start_date || '') ? localDate() : trip.start_date || localDate())}" style="display:none;"></span>`);
      fillWeather(trip);
    }
  };

  const shareUrl = (tok) => `${location.origin}${location.pathname}?view=${tok}`;

  Object.assign(window.TripApp, {
    ckPresetsToggle(open) { state.ckPresetsOpen = open; },
    ckPickToggle(t) { if (state.ckPick.has(t)) state.ckPick.delete(t); else state.ckPick.add(t); renderAll(); },
    ckPickGroup(gi) {
      const have = new Set((state.checklist || []).map(x => x.title.trim()));
      const items = CK_PRESETS[gi][1].filter(t => !have.has(t));
      const all = items.every(t => state.ckPick.has(t));
      items.forEach(t => { if (all) state.ckPick.delete(t); else state.ckPick.add(t); });
      renderAll();
    },
    ckPickClear() { state.ckPick.clear(); renderAll(); },
    async ckAddPicked() {
      const titles = [...state.ckPick];
      if (!titles.length) return;
      const who = $('#ck-who')?.value || null;
      const rows = titles.map(t => ({ trip_id: state.currentTripId, title: t, assignee: who }));
      if (await ckWrite(state.sb.from('trip_checklist').insert(rows), `เพิ่ม ${titles.length} รายการแล้ว`)) { state.ckPick.clear(); state.ckPresetsOpen = true; await reloadChecklist(); }
    },
    async ckAdd() {
      const t = ($('#ck-title')?.value || '').trim();
      if (!t) return toast('พิมพ์ชื่อของที่ต้องเตรียมก่อน');
      const who = $('#ck-who')?.value || null;
      if (await ckWrite(state.sb.from('trip_checklist').insert({ trip_id: state.currentTripId, title: t, assignee: who }))) await reloadChecklist();
    },
    async ckToggle(id, done) {
      const x = (state.checklist || []).find(i => i.id === id);
      if (x) x.done = done;
      if (!(await ckWrite(state.sb.from('trip_checklist').update({ done }).eq('id', id)))) return reloadChecklist();
      saveSnapshot();
      renderAll();
    },
    async ckAssign(id, who) {
      if (await ckWrite(state.sb.from('trip_checklist').update({ assignee: who || null }).eq('id', id))) await reloadChecklist();
    },
    async ckDelete(id) {
      if (!confirm('ลบรายการนี้?')) return;
      if (await ckWrite(state.sb.from('trip_checklist').delete().eq('id', id))) await reloadChecklist();
    },

    openShareView() {
      const trip = currentTrip();
      if (!trip) return;
      const draw = (tok) => {
        openModal('🔗 ลิงก์ให้คนนอกดูตารางเที่ยว', tok ? `
          <p style="margin-bottom:10px;">ใครมีลิงก์นี้ดู <strong>ตารางเที่ยว</strong> ได้โดยไม่ต้องล็อกอิน (ดูอย่างเดียว ไม่เห็นรายจ่าย เลขจอง ไฟล์แนบ และไอเดีย)</p>
          <input class="input" readonly id="sv-url" value="${esc(shareUrl(tok))}" onclick="this.select()" />
          <div style="display:flex;gap:8px;justify-content:space-between;margin-top:12px;flex-wrap:wrap;">
            <button class="btn btn-danger-soft" id="sv-off">ปิดลิงก์</button>
            <button class="btn btn-primary" id="sv-copy">คัดลอกลิงก์</button>
          </div>` : `
          <p style="margin-bottom:12px;">สร้างลิงก์ให้ครอบครัวหรือเพื่อนที่ไม่ได้ไปด้วย ดูได้ว่าวันไหนอยู่ที่ไหน (ดูอย่างเดียว ไม่เห็นรายจ่าย เลขจอง ไฟล์แนบ) ปิดลิงก์ได้ทุกเมื่อ</p>
          <div style="display:flex;justify-content:flex-end;"><button class="btn btn-primary" id="sv-on">สร้างลิงก์</button></div>`);
        if ($('#sv-copy')) $('#sv-copy').onclick = async () => { try { await navigator.clipboard.writeText($('#sv-url').value); toast('คัดลอกลิงก์แล้ว'); } catch (_) { $('#sv-url').select(); } };
        if ($('#sv-on')) $('#sv-on').onclick = () => setShare(true);
        if ($('#sv-off')) $('#sv-off').onclick = () => { if (confirm('ปิดลิงก์นี้? คนที่มีลิงก์เดิมจะเปิดไม่ได้อีก')) setShare(false); };
      };
      const setShare = async (on) => {
        const { data, error } = await state.sb.rpc('set_trip_share', { p_trip_id: trip.id, p_enabled: on });
        if (error) return toast('ทำรายการไม่สำเร็จ: ' + authErrorText(error));
        trip.share_token = data || null;
        await loadTrips();
        draw(data || null);
        toast(on ? 'สร้างลิงก์แล้ว' : 'ปิดลิงก์แล้ว');
      };
      draw(trip.share_token || null);
    },

    openDuplicateTrip() {
      const trip = currentTrip();
      if (!trip) return;
      openModal('📋 ใช้ทริปนี้เป็นแม่แบบ', `
        <form id="dup-form" class="form-grid">
          <div class="field form-full"><label>ชื่อทริปใหม่ *</label><input class="input" name="name" required value="${esc(trip.name + ' (ใหม่)')}" /></div>
          <div class="field form-full"><label>วันเริ่มทริปใหม่</label><input class="input" type="date" name="start" value="" />
            <div class="hint">คัดลอกตารางเที่ยว ไอเดีย หมวดหมู่ และเช็กลิสต์ โดยเลื่อนวันตามวันเริ่มใหม่ • ไม่คัดลอกรายจ่าย สมาชิก เลขจอง และไฟล์แนบ (เพิ่มสมาชิกทีหลังได้)</div></div>
          <div class="form-full" style="display:flex;justify-content:flex-end;gap:8px;">
            <button type="button" class="btn btn-glass" onclick="window.TripApp.closeModal()">ยกเลิก</button>
            <button type="submit" class="btn btn-primary" id="dup-go">สร้างทริปใหม่</button>
          </div>
        </form>`);
      $('#dup-form').onsubmit = async (e) => {
        e.preventDefault();
        const f = e.target.elements;
        $('#dup-go').disabled = true;
        const { data, error } = await state.sb.rpc('duplicate_trip', { p_src: trip.id, p_name: f.name.value.trim(), p_start: f.start.value || null });
        if (error) { $('#dup-go').disabled = false; return toast('สร้างไม่สำเร็จ: ' + authErrorText(error)); }
        closeModal();
        await loadTrips();
        await switchTrip(data);
        toast('สร้างทริปใหม่จากแม่แบบแล้ว');
      };
    }
  });

  // =====================================================================
  // 10) สำรองข้อมูล (Admin)
  // =====================================================================
  const prevRefreshUserAdmin = window.refreshUserAdmin;
  window.refreshUserAdmin = async function () {
    await prevRefreshUserAdmin();
    const bar = $('#admin-extra-bar');
    if (bar && !$('#btn-backup')) {
      bar.insertAdjacentHTML('beforeend', '<button class="btn btn-glass btn-sm" id="btn-backup" onclick="window.TripApp.adminBackup()">⬇️ สำรองข้อมูลทั้งหมด</button>');
    }
  };
  window.TripApp.adminBackup = async function () {
    if (!isAdmin()) return toast(authErrorText('not_admin'));
    const btn = $('#btn-backup'); if (btn) btn.disabled = true;
    const { data, error } = await state.sb.rpc('admin_export_all');
    if (btn) btn.disabled = false;
    if (error) return toast('สำรองข้อมูลไม่สำเร็จ: ' + authErrorText(error));
    const a = document.createElement('a');
    a.href = URL.createObjectURL(new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' }));
    a.download = `tripbuddy-backup-${localDate()}.json`;
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 3000);
    toast('ดาวน์โหลดไฟล์สำรองแล้ว (ไม่รวมรหัสผ่านและไฟล์รูป)');
  };

  // =====================================================================
  // 6) หน้าสำหรับคนนอก (?view=TOKEN) ไม่ต้องล็อกอิน
  // =====================================================================
  if (publicToken) {
    document.body.classList.add('public-view');
    window.initSupabase = async function () {
      const c = $('#tab-content');
      c.innerHTML = '<div class="card glass empty-state" style="max-width:520px;margin:40px auto;">กำลังโหลดตารางเที่ยว...</div>';
      try {
        state.sb = window.supabase.createClient(SUPABASE_URL, SUPABASE_KEY, { auth: { persistSession: false, autoRefreshToken: false } });
        const { data, error } = await state.sb.rpc('get_public_trip', { p_token: publicToken });
        if (error || !data) {
          c.innerHTML = '<div class="card glass empty-state" style="max-width:520px;margin:40px auto;">ลิงก์นี้ไม่ถูกต้องหรือถูกปิดแล้ว</div>';
          return;
        }
        renderPublic(data);
      } catch (_) {
        c.innerHTML = '<div class="card glass empty-state" style="max-width:520px;margin:40px auto;">โหลดไม่สำเร็จ กรุณาลองใหม่</div>';
      }
    };
  }

  function renderPublic(d) {
    const t = d.trip || {};
    const items = d.items || [];
    const KIND = { travel: '🚗', stay: '🏨', food: '🍜', sight: '📸', shop: '🛍️', activity: '🎯', other: '📌' };
    const groups = {};
    items.forEach(i => { (groups[i.day_date] = groups[i.day_date] || []).push(i); });
    const days = Object.keys(groups).sort();
    const start = t.start_date ? new Date(t.start_date + 'T00:00:00') : null;
    const today = localDate();
    document.title = `${t.name || 'ทริป'} — ตารางเที่ยว`;
    $('#tab-content').innerHTML = `<div class="pv-shell">
      <div class="card glass ov-hero" style="grid-template-columns:1fr;">
        <div class="ov-hero-main">
          <div class="ov-hero-icon">${window.iconHtml(t.cover_icon || 'plane')}</div>
          <div class="ov-hero-text">
            <div class="ov-hero-title">${esc(t.name || '')}</div>
            <div class="ov-hero-meta">${t.destination ? `<span>📍 ${esc(t.destination)}</span>` : ''}<span>🗓 ${t.start_date ? esc(fmtDate(t.start_date)) : ''}${t.end_date && t.end_date !== t.start_date ? ' — ' + esc(fmtDate(t.end_date)) : ''}</span></div>
            <div class="hint">ตารางเที่ยวแบบดูอย่างเดียว</div>
          </div>
        </div>
      </div>
      <div class="card glass">
        ${days.length === 0 ? '<div class="ov-empty">ยังไม่มีกิจกรรมในตาราง</div>' : days.map(day => {
          const n = start ? Math.round((new Date(day + 'T00:00:00') - start) / 86400000) + 1 : null;
          const locs = groups[day].filter(i => i.location).map(i => i.location);
          return `<div class="it-day"><div class="it-day-head">
              <span class="it-day-badge ${day === today ? 'today' : ''}">${day === today ? 'วันนี้ • ' : ''}${n && n > 0 ? 'วันที่ ' + n + ' • ' : ''}${esc(fmtDate(day))}</span>
              <span class="it-wx" data-day="${esc(day)}" style="display:none;"></span>
              ${locs.length >= 2 ? `<a class="btn btn-glass btn-sm it-route" href="${esc(dayRouteUrl(locs))}" target="_blank" rel="noopener">🗺️ เส้นทางทั้งวัน</a>` : ''}
            </div>
            ${groups[day].map(i => `<div class="it-card ${i.done ? 'done' : ''}" style="grid-template-columns:auto 1fr;">
              <div class="it-time">${esc(i.time_start || '--:--')}${i.time_end ? '<br><span style="font-weight:500;color:var(--text-muted);">ถึง ' + esc(i.time_end) + '</span>' : ''}</div>
              <div><div class="it-title">${KIND[i.kind] || '📌'} ${esc(i.activity)}</div>
                ${i.location ? `<div class="it-loc">📍 <a href="${esc('https://www.google.com/maps/search/?api=1&query=' + encodeURIComponent(i.location))}" target="_blank" rel="noopener">${esc(i.location)}</a></div>` : ''}</div>
            </div>`).join('')}</div>`;
        }).join('')}
      </div>
      <div class="pv-foot">TripBuddy • ข้อมูลอัปเดตตามที่ผู้จัดทริปแก้ไข</div>
    </div>`;
    fillWeather({ id: 'pub', destination: t.destination });
  }
})();
