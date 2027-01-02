// TripBuddy — ออฟไลน์ เส้นทางทั้งวัน พยากรณ์อากาศ ของที่ต้องเตรียม ลิงก์แชร์
'use strict';
// ===================== ใช้งานออฟไลน์, เส้นทางทั้งวัน, พยากรณ์อากาศ, เช็กลิสต์ของที่ต้องเตรียม, ลิงก์ให้คนนอกดูตาราง, คัดลอกทริปเป็นแม่แบบ, สำรองข้อมูล (Admin) =====================
(function () {
  const SNAP = (id) => 'tb_snap_' + id;
  const QUEUE = 'tb_offline_queue';
  const LAST = 'tb_snap_last';
  const viewer = TBU.isViewer;
  const { pad, localDate } = TBU;
  const lsGet = (k, d = null) => { try { const v = localStorage.getItem(k); return v ? JSON.parse(v) : d; } catch (_) { return d; } };
  const lsSet = (k, v) => { try { localStorage.setItem(k, JSON.stringify(v)); return true; } catch (_) { return false; } };
  const params = new URLSearchParams(location.search);
  const publicToken = (params.get('view') || '').trim();
  state.checklist = state.checklist || [];
  state.offline = false;
  if (publicToken) state.publicView = true;

  const css = document.createElement('style');
  css.textContent = `
    .off-banner { margin-bottom: 12px; padding: 10px 14px; border-radius: 16px; background: rgba(245,158,11,.15); color:var(--warn-text); font-size:.88rem; border:1px solid rgba(245,158,11,.35); }
    .it-day-head { flex-wrap: wrap; }
    .it-wx { font-size:.8rem; color: var(--text-secondary); background: rgba(var(--surface-rgb),.7); border-radius:999px; padding:3px 10px; }
    .it-route { margin-left:auto; text-decoration:none; }
    .ck-card { margin-top:16px; }
    .amt-hidden { font-size:.78rem; color: var(--text-muted); white-space:nowrap; }
    .amt-note { font-size:.8rem; color: var(--text-muted); margin:-6px 0 12px; }
    .link-btn { border:none; background:none; color: var(--accent-text); font-family:inherit; font-size:inherit; font-weight:700; cursor:pointer; padding:0 2px; text-decoration:underline; }
    .bv-opt { display:flex; gap:10px; align-items:flex-start; padding:10px 0; cursor:pointer; }
    .bv-opt input { margin-top:4px; }
    .bv-people { display:flex; flex-wrap:wrap; gap:8px; margin:0 0 8px 28px; }
    .bv-person { display:inline-flex; align-items:center; gap:6px; padding:6px 10px; border-radius:999px; background: rgba(var(--accent-rgb),.07); font-size:.86rem; cursor:pointer; }
    .ck-compact { display:flex; align-items:center; gap:12px; width:100%; text-align:left; font-family:inherit; color:inherit; cursor:pointer; border:none; }
    .ck-c-ic { font-size:1.6rem; flex-shrink:0; }
    .ck-c-main { flex:1; min-width:0; display:flex; flex-direction:column; gap:4px; }
    .ck-c-title { font-weight:700; font-size:1rem; }
    .ck-c-sub { font-size:.82rem; color: var(--text-muted); overflow:hidden; text-overflow:ellipsis; white-space:nowrap; }
    .ck-c-go { font-size:1.6rem; color: var(--text-muted); flex-shrink:0; }
    .ck-card.ck-compact .ck-bar { display:block; margin:2px 0 0; }
    .ck-full .ck-sug { margin-top:14px; }
    .ck-count { font-size:.85rem; font-weight:700; color: var(--accent-mint); margin-left:6px; }
    .ck-bar { height:6px; border-radius:99px; background: rgba(var(--accent-rgb),.1); overflow:hidden; margin: -4px 0 12px; }
    .ck-bar span { display:block; height:100%; background: linear-gradient(90deg, #10b981, #34d399); border-radius:99px; transition: width .3s; }
    .ck-add { display:flex; gap:8px; margin-bottom:10px; }
    .ck-add .input { flex:1; min-width:0; }
    .ck-add .btn { flex:0 0 auto; white-space:nowrap; }
    .ck-filter { display:flex; gap:6px; margin-bottom:8px; flex-wrap:wrap; }
    .ck-filter button { border:1px solid rgba(var(--accent-rgb),.18); background:transparent; border-radius:999px; padding:4px 12px; font-family:inherit; font-size:.8rem; color: var(--text-secondary); cursor:pointer; }
    .ck-filter button.on { background: var(--accent-primary); border-color: var(--accent-primary); color:#fff; }
    .ck-list { display:grid; grid-template-columns: repeat(auto-fill, minmax(260px, 1fr)); gap: 2px 14px; }
    .ck-row { display:flex; align-items:center; gap:10px; padding:7px 4px; border-bottom:1px solid rgba(var(--accent-rgb),.08); min-width:0; }
    .ck-row.done .ck-title { text-decoration: line-through; opacity:.55; }
    .ck-row.sel { background: rgba(239,68,68,.06); border-radius:10px; }
    .ck-row.locked { opacity:.45; }
    label.ck-row { cursor:pointer; }
    .ck-row input[type=checkbox] { width:19px; height:19px; accent-color:#10b981; flex-shrink:0; }
    .ck-done-btn { flex-shrink:0; border:1.5px solid #10b981; background:transparent; color:#059669; border-radius:999px; padding:4px 10px; font-family:inherit; font-size:.76rem; font-weight:700; cursor:pointer; white-space:nowrap; }
    .ck-done-btn:hover { background: rgba(16,185,129,.1); }
    .ck-undo-btn { flex-shrink:0; border:none; background: rgba(var(--accent-rgb),.06); color: var(--text-muted); border-radius:999px; padding:4px 10px; font-family:inherit; font-size:.74rem; cursor:pointer; white-space:nowrap; }
    .ck-hint { font-size:.8rem; color: var(--text-muted); margin: 0 0 6px; }
    .ck-dup { display:flex; align-items:center; justify-content:space-between; gap:8px; flex-wrap:wrap; padding:8px 12px; margin-bottom:8px; border-radius:12px; background: rgba(245,158,11,.1); font-size:.85rem; }
    .ck-undo { position:fixed; left:50%; transform:translateX(-50%); bottom: calc(96px + env(safe-area-inset-bottom)); z-index:3000; display:flex; align-items:center; gap:12px; max-width:92vw; padding:10px 14px; border-radius:14px; background:#1f2937; color:#fff; font-size:.86rem; box-shadow:0 8px 24px rgba(0,0,0,.25); }
    .ck-undo span { overflow:hidden; text-overflow:ellipsis; white-space:nowrap; }
    .ck-undo button { border:none; background:none; color:#6ee7b7; font-family:inherit; font-weight:700; cursor:pointer; flex-shrink:0; }
    .ck-title { flex:1; min-width:0; font-weight:500; line-height:1.5; }
    .ck-who { border:none; background: rgba(var(--accent-rgb),.08); color: var(--accent-text); border-radius:999px; padding:3px 8px; font-family:inherit; font-size:.76rem; font-weight:600; max-width:110px; cursor:pointer; appearance:none; -webkit-appearance:none; text-overflow:ellipsis; }
    .ck-who.none { background: transparent; color: var(--text-muted); font-weight:400; }
    .ck-who-txt { font-size:.76rem; color: var(--text-muted); white-space:nowrap; }
    .ck-done-toggle { border:none; background:none; font-family:inherit; font-size:.85rem; font-weight:600; color: var(--text-secondary); cursor:pointer; padding:10px 2px 4px; }
    .ck-alldone { text-align:center; color: var(--accent-mint); font-weight:700; padding:8px 0; }
    .ck-editbar { display:flex; gap:8px; flex-wrap:wrap; margin-bottom:10px; }
    .ck-group { margin-top: 12px; }
    .ck-group:first-child { margin-top:0; }
    .ck-gtitle { font-size:.84rem; font-weight:700; color: var(--text-secondary); margin-bottom:6px; }
    .ck-chips { display:flex; flex-wrap:wrap; gap:6px; }
    .ck-sug { margin: 4px 0 12px; padding: 10px 12px; border-radius: 14px; background: rgba(var(--accent-rgb), .05); }
    .ck-sug-head { border:none; background:none; font-family:inherit; font-size:.9rem; font-weight:700; color: var(--text-primary); cursor:pointer; padding:2px 0; display:flex; gap:6px; align-items:baseline; flex-wrap:wrap; }
    .ck-sug-head .hint { font-weight:400; font-size:.78rem; }
    .ck-sug-body { margin-top: 8px; }
    .ck-sug .ck-p { padding:5px 11px; font-size:.82rem; }
    .ck-p { border:1.5px solid rgba(var(--accent-rgb),.2); background:var(--surface-solid); border-radius:999px; padding:6px 12px; font-family:inherit; font-size:.85rem; cursor:pointer; color: var(--text-primary); }
    .ck-p.on { background: var(--accent-primary); color:#fff; border-color: var(--accent-primary); }
    .ck-chip { cursor:pointer; }
    .pv-shell { max-width: 820px; margin: 0 auto; }
    body.public-view .sidebar, body.public-view .topbar, body.public-view .mobile-nav { display:none !important; }
    body.public-view .app-shell { padding-bottom: 24px; }
    .pv-foot { text-align:center; font-size:.8rem; color: var(--text-muted); margin: 18px 0; }
    @media (max-width: 680px) { .ck-who { max-width: 90px; } }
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
          await state.sb.from('trip_logs').insert({ trip_id: p.trip_id, actor_name: p.updated_by || getActor(), action: 'create', entity_type: 'expense', summary: `บันทึกบิล "${p.title}" (${fmtMoney(p.amount_base)}) ตอนออฟไลน์` });
        } catch (_) { left.push(q); }
      }
    } finally {
      lsSet(QUEUE, left);
      syncing = false;
    }
    if (sent) {
      toast(`ส่งบิลที่บันทึกตอนออฟไลน์แล้ว ${sent} รายการ`);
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

  TB.before(() => patchOffline());
  TB.after(function offlineBanner() {
    if (state.publicView) return;
    const c = $('#tab-content');
    const pend = (lsGet(QUEUE, []) || []).length;
    if (c && (state.offline || !navigator.onLine || pend) && isLoggedIn() && !c.querySelector('.off-banner')) {
      const at = state.offlineAt ? fmtDateTime(state.offlineAt) : '';
      c.insertAdjacentHTML('afterbegin', `<div class="off-banner">${state.offline || !navigator.onLine
        ? `📴 ออฟไลน์ — แสดงข้อมูลล่าสุด${at ? ' เมื่อ ' + esc(at) : ''} • บันทึกบิลใหม่ได้ ระบบจะส่งให้เมื่อมีสัญญาณ`
        : '⏳ มีบิลที่บันทึกตอนออฟไลน์กำลังรอส่ง'}${pend ? ` (รอส่ง ${pend} รายการ)` : ''}</div>`);
    }
    if (navigator.onLine && pend && !syncing) setTimeout(syncQueue, 500);
    updateCkFloat();
  }, 10);

  // ระหว่างออฟไลน์ ห้ามแก้รายการที่มีอยู่ (ต้องมีสัญญาณ)
  const prevOpenExpense = window.openExpenseModal;
  window.openExpenseModal = function (expId = null) {
    if (expId && (state.offline || !navigator.onLine)) return toast('แก้ไขรายการเดิมต้องมีสัญญาณอินเทอร์เน็ต');
    if (expId && String(expId).startsWith('pending-')) return toast('รายการนี้ยังรอส่ง แก้ไขได้หลังส่งสำเร็จ');
    return prevOpenExpense(expId);
  };
  // ปิดระบบหารเงิน: บิลของคนอื่นเปิดดูยอด/แก้ไม่ได้
  const prevOpenExpenseHide = window.openExpenseModal;
  window.openExpenseModal = function (expId = null) {
    const e = expId ? (state.expenses || []).find(x => x.id === expId) : null;
    if (e && window.tbAmountHidden(e)) return toast('ทริปนี้ปิดระบบหารเงิน เฉพาะคนที่บันทึกบิลนี้ดูยอดและแก้ไขได้');
    return prevOpenExpenseHide(expId);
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

  // รายการแนะนำ: เฉพาะของที่มักลืม (ไม่ใส่ของที่ทุกคนพกอยู่แล้ว เช่น มือถือ เสื้อยืด)
  const CK_PRESETS = [
    ['👕 เสื้อผ้า', ['เสื้อกันหนาว', 'เสื้อแจ็กเก็ต', 'กางเกงขายาว', 'ถุงเท้า', 'ถุงมือ', 'ชุดนอน', 'รองเท้าผ้าใบ', 'รองเท้าแตะ', 'ร่ม/เสื้อกันฝน', 'แว่นกันแดด']],
    ['🧴 ของใช้', ['แปรงสีฟัน', 'ยาสีฟัน', 'ผ้าเช็ดตัว', 'ครีมกันแดด', 'โลชั่น', 'ยากันยุง', 'ที่โกนหนวด', 'ทิชชู่เปียก']],
    ['💊 ยา', ['ยาประจำตัว', 'ยาสามัญ (พารา/แก้แพ้/ท้องเสีย)', 'ยาแก้เมารถ', 'พลาสเตอร์']],
    ['🪪 เอกสาร/เงิน', ['บัตรประชาชน', 'ใบขับขี่', 'เงินสด', 'ใบจองที่พัก/ตั๋ว']],
    ['🔌 อุปกรณ์', ['ที่ชาร์จ + สาย', 'พาวเวอร์แบงก์', 'ไฟฉาย']],
    ['🚗 รถ/เดินทาง', ['เติมน้ำมัน/เช็กรถ', 'น้ำดื่ม/ขนม', 'หมอนรองคอ']],
    ['⛺ แคมป์ปิ้ง', ['เต็นท์', 'ถุงนอน', 'แผ่นรองนอน', 'ไฟแคมป์', 'เตา + แก๊ส', 'เก้าอี้สนาม', 'กระติกน้ำแข็ง']]
  ];
  state.ckPick = state.ckPick || new Set();
  state.ckSel = state.ckSel || new Set();

  function updateCkFloat() { const f = document.getElementById('ck-float'); if (f) f.remove(); }

  function ckMemberOpts(sel) {
    return `<option value="">ไม่ระบุ</option>` + state.members.filter(m => !m.left_at)
      .map(m => `<option value="${m.id}" ${sel === m.id ? 'selected' : ''}>${esc(m.name)}</option>`).join('');
  }

  function openPresetPicker() {
    const have = new Set((state.checklist || []).map(x => x.title.trim()));
    const n = state.ckPick.size;
    const groups = CK_PRESETS.map(([g, items], gi) => {
      const left = items.filter(t => !have.has(t));
      if (!left.length) return '';
      return `<div class="ck-group"><div class="ck-gtitle">${g}</div>
        <div class="ck-chips">${left.map(t => `<button type="button" class="ck-p ${state.ckPick.has(t) ? 'on' : ''}" data-t="${esc(t)}">${state.ckPick.has(t) ? '✓ ' : ''}${esc(t)}</button>`).join('')}</div></div>`;
    }).join('');
    openModal('📋 เลือกของที่ต้องเตรียม', `
      ${groups || '<div class="ov-empty">เพิ่มรายการแนะนำครบแล้ว</div>'}
      <div class="field" style="margin-top:14px;"><label>ใครรับผิดชอบ</label>
        <select class="input" id="ckp-who">${ckMemberOpts(state.ckWho || '')}</select></div>
      <div style="display:flex;justify-content:flex-end;gap:8px;margin-top:12px;">
        <button type="button" class="btn btn-glass" onclick="window.TripApp.closeModal()">ปิด</button>
        <button type="button" class="btn btn-primary" id="ckp-add" ${n ? '' : 'disabled'}>เพิ่มที่เลือก (${n})</button>
      </div>`);
    $$('#modal-body .ck-p').forEach(b => b.onclick = () => {
      const t = b.dataset.t;
      if (state.ckPick.has(t)) state.ckPick.delete(t); else state.ckPick.add(t);
      b.classList.toggle('on', state.ckPick.has(t));
      b.textContent = (state.ckPick.has(t) ? '✓ ' : '') + t;
      const k = state.ckPick.size, btn = $('#ckp-add');
      btn.disabled = !k; btn.textContent = `เพิ่มที่เลือก (${k})`;
    });
    $('#ckp-who').onchange = (e) => { state.ckWho = e.target.value; };
    $('#ckp-add').onclick = async () => {
      const titles = [...state.ckPick]; if (!titles.length) return;
      const who = $('#ckp-who').value || null;
      const rows = titles.map(t => ({ trip_id: state.currentTripId, title: t, assignee: who }));
      if (await ckWrite(state.sb.from('trip_checklist').insert(rows), `เพิ่ม ${titles.length} รายการแล้ว`)) {
        state.ckPick.clear(); closeModal(); await reloadChecklist();
      }
    };
  }

  function ckSuggestHtml(all) {
    const have = new Set(all.map(x => ckKey(x.title)));
    const open = typeof state.ckSugOpen === 'boolean' ? state.ckSugOpen : true;
    const groups = CK_PRESETS.map(([g, items]) => {
      const left = items.filter(t => !have.has(ckKey(t)));
      return left.length ? `<div class="ck-group"><div class="ck-gtitle">${g}</div><div class="ck-chips">${left.map(t =>
        `<button type="button" class="ck-p" data-ck-add="${esc(t)}" onclick="window.TripApp.ckQuickAdd(this.dataset.ckAdd)">+ ${esc(t)}</button>`).join('')}</div></div>` : '';
    }).join('');
    if (!groups) return '';
    return `<div class="ck-sug">
      <button type="button" class="ck-sug-head" onclick="window.TripApp.ckSugToggle()">${open ? '▾' : '▸'} 📋 รายการแนะนำ <span class="hint">แตะเพื่อเพิ่มลงรายการ</span></button>
      ${open ? `<div class="ck-sug-body">${groups}</div>` : ''}</div>`;
  }

  function billVisNote() {
    const t = currentTrip() || {};
    const owner = isTripOwner(t);
    const n = Array.isArray(t.bill_viewers) ? t.bill_viewers.length : 0;
    const who = t.bill_visibility === 'all' ? 'ทุกคนในทริปเห็นยอดและรูปบิลทั้งหมด'
      : `ยอดและรูปบิลเห็นเฉพาะคนที่บันทึก + หัวหน้าทริป${n ? ` + อีก ${n} คนที่หัวหน้าทริปเลือก` : ''}`;
    return `🔒 ปิดระบบหารเงิน: ${who}${owner ? ` <button type="button" class="link-btn" onclick="window.TripApp.openBillVisibility()">ตั้งค่า</button>` : ''}`;
  }
  window.tbBillVisNote = billVisNote;
  window.TripApp && (window.TripApp.openBillVisibility = function () {
    const t = currentTrip(); if (!t) return;
    if (!isTripOwner(t)) return toast('เฉพาะหัวหน้าทริปตั้งค่านี้ได้');
    const vis = t.bill_visibility === 'all' ? 'all' : 'recorder';
    const sel = new Set(Array.isArray(t.bill_viewers) ? t.bill_viewers : []);
    const ppl = (state.members || []).filter(m => m.user_id && m.user_id !== state.user?.id && state.access?.[m.user_id] !== 'owner');
    openModal('🔒 ใครเห็นยอดบิล', `
      <p class="hint" style="margin:0 0 12px;">ใช้ตอนปิดระบบหารเงิน หัวหน้าทริปเห็นทุกบิลเสมอ และทุกคนเห็นยอดของบิลที่ตัวเองบันทึก</p>
      <label class="bv-opt"><input type="radio" name="bv" value="recorder" ${vis === 'recorder' ? 'checked' : ''}/> <span><b>เฉพาะคนบันทึก + หัวหน้าทริป</b><br><span class="hint">เลือกเพิ่มได้ว่าให้ใครเห็นทุกบิลด้วย</span></span></label>
      <div class="bv-people" id="bv-people">${ppl.length ? ppl.map(m => `<label class="bv-person"><input type="checkbox" value="${esc(m.user_id)}" ${sel.has(m.user_id) ? 'checked' : ''}/> ${esc(m.name)}</label>`).join('') : '<div class="hint">ยังไม่มีสมาชิกคนอื่นที่มีบัญชี</div>'}</div>
      <label class="bv-opt"><input type="radio" name="bv" value="all" ${vis === 'all' ? 'checked' : ''}/> <span><b>ทุกคนในทริป</b><br><span class="hint">ทุกคนเห็นยอดและรูปบิลทั้งหมด</span></span></label>
      <div class="quota-actions"><button type="button" class="btn btn-glass" onclick="window.TripApp.closeModal()">ยกเลิก</button>
      <button type="button" class="btn btn-primary" id="bv-save">บันทึก</button></div>`);
    const sync = () => { const r = document.querySelector('input[name=bv]:checked')?.value; const box = $('#bv-people'); if (box) box.style.opacity = r === 'all' ? '.4' : '1'; box && box.querySelectorAll('input').forEach(i => { i.disabled = r === 'all'; }); };
    document.querySelectorAll('input[name=bv]').forEach(i => i.onchange = sync); sync();
    $('#bv-save').onclick = async () => {
      const v = document.querySelector('input[name=bv]:checked')?.value === 'all' ? 'all' : 'recorder';
      const viewers = v === 'all' ? [] : [...document.querySelectorAll('#bv-people input:checked')].map(i => i.value);
      $('#bv-save').disabled = true;
      const { error } = await state.sb.from('trip_trips').update({ bill_visibility: v, bill_viewers: viewers }).eq('id', t.id);
      if (error) { $('#bv-save').disabled = false; return toast('บันทึกไม่สำเร็จ: ' + authErrorText(error)); }
      t.bill_visibility = v; t.bill_viewers = viewers;
      const names = viewers.map(id => (ppl.find(m => m.user_id === id) || {}).name).filter(Boolean);
      await writeLog('update', 'trip', v === 'all' ? 'ตั้งค่า: ทุกคนเห็นยอดบิล' : `ตั้งค่า: ยอดบิลเห็นเฉพาะคนบันทึก + หัวหน้าทริป${names.length ? ' + ' + names.join(', ') : ''}`);
      closeModal(); renderAll(); toast('บันทึกการตั้งค่าแล้ว');
    };
  });

  function ckKey(t) { return String(t || '').trim().replace(/\s+/g, ' ').toLowerCase(); }

  function checklistHtml() {
    const all = state.checklist || [];
    const done = all.filter(x => x.done).length;
    const canWrite = !viewer() && !state.offline;
    const me = (state.members || []).find(m => m.user_id && state.user && m.user_id === state.user.id);
    const f = state.ckFilter || 'all';
    let list = all;
    if (f === 'mine' && me) list = all.filter(x => x.assignee === me.id);
    if (f === 'none') list = all.filter(x => !x.assignee);
    const todo = list.filter(x => !x.done), got = list.filter(x => x.done);
    const editing = canWrite && state.ckEdit;
    const nameOf = (id) => state.members.find(m => m.id === id)?.name || '';
    const row = (x) => {
      const delOk = canWrite && canEditRow(x);
      const sel = state.ckSel.has(x.id);
      if (editing) {
        return `<label class="ck-row ${delOk ? '' : 'locked'} ${sel ? 'sel' : ''}">
          <input type="checkbox" ${sel ? 'checked' : ''} ${delOk ? '' : 'disabled'} onchange="window.TripApp.ckSelect('${x.id}', this.checked)" />
          <span class="ck-title">${esc(x.title)}</span><span class="ck-who-txt">${esc(nameOf(x.assignee))}</span></label>`;
      }
      return `<div class="ck-row ${x.done ? 'done' : ''}">
        <span class="ck-title">${x.done ? '✅ ' : ''}${esc(x.title)}</span>
        ${canWrite ? `<select class="ck-who ${x.assignee ? '' : 'none'}" title="ใครรับผิดชอบ" onchange="window.TripApp.ckAssign('${x.id}', this.value)">${ckMemberOpts(x.assignee)}</select>`
          : (x.assignee ? `<span class="ck-who-txt">${esc(nameOf(x.assignee))}</span>` : '')}
        ${canWrite ? (x.done
          ? `<button type="button" class="ck-undo-btn" title="ย้ายกลับไปยังไม่ได้เตรียม" onclick="window.TripApp.ckToggle('${x.id}', false)">↩ ยังไม่ได้เตรียม</button>`
          : `<button type="button" class="ck-done-btn" title="กดเมื่อจัดของชิ้นนี้แล้ว" onclick="window.TripApp.ckToggle('${x.id}', true)">✓ เตรียมแล้ว</button>`) : ''}
      </div>`;
    };
    const showDone = state.ckShowDone;
    const dupN = all.length - new Set(all.map(x => ckKey(x.title))).size;
    const dupHtml = canWrite && !editing && dupN > 0 ? `<div class="ck-dup">⚠️ มีรายการซ้ำ ${dupN} รายการ
      <button type="button" class="btn btn-glass btn-sm" onclick="window.TripApp.ckMergeDup()">รวมรายการซ้ำ</button></div>` : '';
    const filters = me && all.length ? `<div class="ck-filter">
        ${[['all', 'ทั้งหมด'], ['mine', 'ของฉัน'], ['none', 'ยังไม่มีคนรับ']].map(([k, t]) => `<button type="button" class="${f === k ? 'on' : ''}" onclick="window.TripApp.ckSetFilter('${k}')">${t}</button>`).join('')}
      </div>` : '';
    return `
      <div class="section-header" style="flex-wrap:wrap;gap:8px;">
        <div class="section-title"><span class="ck-count">เตรียมแล้ว ${done}/${all.length}</span></div>
        ${canWrite && all.length ? `<button type="button" class="btn btn-glass btn-sm" onclick="window.TripApp.ckEditToggle()">${editing ? 'เสร็จ' : 'ลบหลายรายการ'}</button>` : ''}
      </div>
      ${all.length ? `<div class="ck-bar"><span style="width:${Math.round(done / all.length * 100)}%"></span></div>` : ''}
      ${editing ? `<div class="ck-editbar">
          <button type="button" class="btn btn-glass btn-sm" onclick="window.TripApp.ckSelectDone()">เลือกที่เตรียมแล้ว</button>
          <button type="button" class="btn btn-glass btn-sm" onclick="window.TripApp.ckSelectAll()">เลือกทั้งหมด</button>
          <button type="button" class="btn btn-danger-soft btn-sm" ${state.ckSel.size ? '' : 'disabled'} onclick="window.TripApp.ckDeleteSelected()">ลบที่เลือก (${state.ckSel.size})</button>
        </div>`
      : canWrite ? `<form class="ck-add" id="ck-add" onsubmit="event.preventDefault();window.TripApp.ckAdd();">
          <input class="input" id="ck-title" maxlength="200" placeholder="+ เพิ่มของ เช่น ขาตั้งกล้อง" />
        </form>` : ''}
      ${filters}
      ${dupHtml}
      ${!editing && canWrite && todo.length ? '<div class="ck-hint">จัดของชิ้นไหนใส่กระเป๋าแล้ว กด <b>✓ เตรียมแล้ว</b> รายการจะย้ายไปอยู่ด้านล่าง</div>' : ''}
      ${all.length === 0 ? '<div class="ov-empty">ยังไม่มีของในรายการ แตะของจาก "รายการแนะนำ" ด้านล่าง หรือพิมพ์เพิ่มเอง</div>'
        : list.length === 0 ? '<div class="ov-empty">ไม่มีรายการในหมวดนี้</div>'
        : `<div class="ck-list">${(editing ? list : todo).map(row).join('')}</div>
          ${!editing && got.length ? `<button type="button" class="ck-done-toggle" onclick="window.TripApp.ckToggleDone()">${showDone ? '▾' : '▸'} เตรียมแล้ว ${got.length} รายการ</button>
            ${showDone ? `<div class="ck-list">${got.map(row).join('')}</div>` : ''}` : ''}
          ${!editing && !todo.length && got.length ? '<div class="ck-alldone">✅ เตรียมครบแล้ว</div>' : ''}`}
      ${!editing && canWrite ? ckSuggestHtml(all) : ''}`;
  }

  // การ์ดย่อในหน้าตาราง: กดเข้าไปถึงเห็นรายการและรายการแนะนำ
  function checklistCardHtml() {
    const all = state.checklist || [];
    const done = all.filter(x => x.done).length;
    const todo = all.filter(x => !x.done);
    const preview = todo.slice(0, 4).map(x => esc(x.title)).join(' • ');
    return `<button type="button" class="card glass ck-card ck-compact" id="ck-card" onclick="window.TripApp.openChecklist()">
      <span class="ck-c-ic">🎒</span>
      <span class="ck-c-main">
        <span class="ck-c-title">ของที่ต้องเตรียม ${all.length ? `<span class="ck-count">${done}/${all.length}</span>` : ''}</span>
        <span class="ck-c-sub">${!all.length ? 'แตะเพื่อเลือกของที่ต้องเตรียมจากรายการแนะนำ'
          : !todo.length ? '✅ เตรียมครบแล้ว'
          : `ยังไม่ได้เตรียม: ${preview}${todo.length > 4 ? ` และอีก ${todo.length - 4}` : ''}`}</span>
        ${all.length ? `<span class="ck-bar"><span style="width:${Math.round(done / all.length * 100)}%"></span></span>` : ''}
      </span>
      <span class="ck-c-go">›</span>
    </button>`;
  }
  function refreshCkModal() {
    const el = document.getElementById('ck-full');
    if (!el) return;
    const keepFocus = document.activeElement && document.activeElement.id === 'ck-title';
    const typed = keepFocus ? document.activeElement.value : '';
    el.innerHTML = checklistHtml();
    if (keepFocus) { const i = document.getElementById('ck-title'); if (i) { i.value = typed; i.focus(); } }
  }
  TB.after(() => refreshCkModal(), 30);

  const prevRenderItinerary = window.renderItinerary;
  window.renderItinerary = function (container) {
    prevRenderItinerary(container);
    decorateDays();
    const main = container.querySelector('.it-main');
    if (main) main.insertAdjacentHTML('afterend', checklistCardHtml());
    fillWeather(currentTrip());
  };

  function ckUndoBar(text, undo) {
    let bar = document.getElementById('ck-undo');
    if (bar) bar.remove();
    bar = document.createElement('div');
    bar.id = 'ck-undo'; bar.className = 'ck-undo';
    bar.innerHTML = `<span></span><button type="button">ยกเลิก</button>`;
    bar.firstChild.textContent = text;
    bar.querySelector('button').onclick = () => { bar.remove(); undo(); };
    document.body.appendChild(bar);
    clearTimeout(ckUndoBar._t);
    ckUndoBar._t = setTimeout(() => bar.remove(), 5000);
  }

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
        `<button type="button" class="tb-menu-item" onclick="window.TripApp.openDuplicateTrip()">📋 ใช้ทริปนี้เป็นแม่แบบ</button>`);
    }
    // ปุ่มติดตั้งย้ายไปอยู่แถบบน (tb-theme.js: #btn-install-top)
    const row = container.querySelector('.ov-hero-row');
    const list = state.checklist || [];
    if (row && list.length) {
      row.insertAdjacentHTML('beforeend', `<button type="button" class="ov-phase soon ck-chip" style="border:none;" onclick="window.TripApp.openChecklist()">🎒 เตรียมของ ${list.filter(x => x.done).length}/${list.length}</button>`);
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
    ckOpenPresets() { openPresetPicker(); },
    ckSetFilter(k) { state.ckFilter = k; renderAll(); },
    ckToggleDone() { state.ckShowDone = !state.ckShowDone; renderAll(); },
    openChecklist() {
      openModal('🎒 ของที่ต้องเตรียม', `<div id="ck-full" class="ck-full"></div>`, true);
      refreshCkModal();
    },
    ckSugToggle() { const cur = typeof state.ckSugOpen === 'boolean' ? state.ckSugOpen : true; state.ckSugOpen = !cur; renderAll(); },
    async ckQuickAdd(t) {
      t = String(t || '').trim(); if (!t || state.offline) return;
      if ((state.checklist || []).some(x => ckKey(x.title) === ckKey(t))) return;
      const key = 'q:' + ckKey(t); state._ckBusy = state._ckBusy || new Set();
      if (state._ckBusy.has(key)) return; state._ckBusy.add(key);
      const me = (state.members || []).find(m => m.user_id && state.user && m.user_id === state.user.id);
      const who = state.ckFilter === 'mine' && me ? me.id : null;
      try {
        if (await ckWrite(state.sb.from('trip_checklist').insert({ trip_id: state.currentTripId, title: t, assignee: who }))) await reloadChecklist();
      } finally { state._ckBusy.delete(key); }
    },
    ckEditToggle() { state.ckEdit = !state.ckEdit; state.ckSel.clear(); renderAll(); },
    ckSelect(id, on) { if (on) state.ckSel.add(id); else state.ckSel.delete(id); renderAll(); },
    ckSelectDone() { (state.checklist || []).filter(x => x.done && canEditRow(x)).forEach(x => state.ckSel.add(x.id)); renderAll(); },
    ckSelectAll() { (state.checklist || []).filter(x => canEditRow(x)).forEach(x => state.ckSel.add(x.id)); renderAll(); },
    async ckDeleteSelected() {
      const ids = [...state.ckSel]; if (!ids.length) return;
      if (!confirm(`ลบ ${ids.length} รายการ?`)) return;
      if (await ckWrite(state.sb.from('trip_checklist').delete().in('id', ids), `ลบ ${ids.length} รายการแล้ว`)) {
        state.ckSel.clear(); state.ckEdit = false; await reloadChecklist();
      }
    },
    async ckAdd() {
      const t = ($('#ck-title')?.value || '').trim();
      if (!t) return toast('พิมพ์ชื่อของที่ต้องเตรียมก่อน');
      if ((state.checklist || []).some(x => ckKey(x.title) === ckKey(t))) return toast(`มี "${t}" ในรายการแล้ว`);
      if (state._ckAdding) return;
      state._ckAdding = true; setTimeout(() => { state._ckAdding = false; }, 1500);
      const me = (state.members || []).find(m => m.user_id && state.user && m.user_id === state.user.id);
      const who = state.ckFilter === 'mine' && me ? me.id : null;
      if (await ckWrite(state.sb.from('trip_checklist').insert({ trip_id: state.currentTripId, title: t, assignee: who }))) await reloadChecklist();
    },
    async ckToggle(id, done, silent) {
      const x = (state.checklist || []).find(i => i.id === id);
      if (x) x.done = done;
      if (!(await ckWrite(state.sb.from('trip_checklist').update({ done }).eq('id', id)))) return reloadChecklist();
      saveSnapshot();
      renderAll();
      if (!silent && x) ckUndoBar(done ? `✅ "${x.title}" ย้ายไปที่ "เตรียมแล้ว"` : `↩ "${x.title}" กลับไปที่ยังไม่ได้เตรียม`, () => window.TripApp.ckToggle(id, !done, true));
    },
    async ckMergeDup() {
      const groups = {};
      (state.checklist || []).forEach(x => { (groups[ckKey(x.title)] = groups[ckKey(x.title)] || []).push(x); });
      const del = [], upd = [];
      Object.values(groups).filter(g => g.length > 1).forEach(g => {
        // เก็บรายการที่เตรียมแล้ว/มีคนรับไว้ก่อน
        g.sort((a, b) => (b.done - a.done) || ((b.assignee ? 1 : 0) - (a.assignee ? 1 : 0)) || String(a.created_at).localeCompare(String(b.created_at)));
        const keep = g[0];
        const who = keep.assignee || (g.find(x => x.assignee) || {}).assignee || null;
        if (who && !keep.assignee) upd.push([keep.id, who]);
        g.slice(1).filter(x => canEditRow(x)).forEach(x => del.push(x.id));
      });
      if (!del.length) return toast('ลบรายการซ้ำไม่ได้ (เป็นของคนอื่น)');
      if (!confirm(`รวมรายการซ้ำ: ลบรายการที่ซ้ำ ${del.length} รายการ (เก็บไว้ชื่อละ 1 รายการ)?`)) return;
      for (const [id, who] of upd) await state.sb.from('trip_checklist').update({ assignee: who }).eq('id', id);
      if (await ckWrite(state.sb.from('trip_checklist').delete().in('id', del), `รวมรายการซ้ำแล้ว (ลบ ${del.length} รายการ)`)) await reloadChecklist();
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
          <p style="margin-bottom:10px;">ใครมีลิงก์นี้ดู <strong>ตารางเที่ยว</strong> ได้โดยไม่ต้องล็อกอิน (ดูอย่างเดียว ไม่เห็นบิล เลขจอง ไฟล์แนบ และไอเดีย)</p>
          <input class="input" readonly id="sv-url" value="${esc(shareUrl(tok))}" onclick="this.select()" />
          <div style="display:flex;gap:8px;justify-content:space-between;margin-top:12px;flex-wrap:wrap;">
            <button class="btn btn-danger-soft" id="sv-off">ปิดลิงก์</button>
            <button class="btn btn-primary" id="sv-copy">คัดลอกลิงก์</button>
          </div>` : `
          <p style="margin-bottom:12px;">สร้างลิงก์ให้ครอบครัวหรือเพื่อนที่ไม่ได้ไปด้วย ดูได้ว่าวันไหนอยู่ที่ไหน (ดูอย่างเดียว ไม่เห็นบิล เลขจอง ไฟล์แนบ) ปิดลิงก์ได้ทุกเมื่อ</p>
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
            <div class="hint">คัดลอกตารางเที่ยว ไอเดีย หมวดหมู่ และเช็กลิสต์ โดยเลื่อนวันตามวันเริ่มใหม่ • ไม่คัดลอกบิล สมาชิก เลขจอง และไฟล์แนบ (เพิ่มสมาชิกทีหลังได้)</div></div>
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
        if (error) {
          $('#dup-go').disabled = false;
          if (String(error.message || '').includes('trip_limit') && window.tbTripQuotaNotice) { closeModal(); return window.tbTripQuotaNotice('full'); }
          return toast('สร้างไม่สำเร็จ: ' + authErrorText(error));
        }
        closeModal();
        await loadTrips();
        await switchTrip(data);
        toast('สร้างทริปใหม่จากแม่แบบแล้ว');
        setTimeout(() => window.tbTripQuotaCheck && window.tbTripQuotaCheck(true), 900);
      };
    }
  });

  // =====================================================================
  // 10) สำรองข้อมูล (Admin)
  // =====================================================================
  const prevRefreshUserAdmin = window.refreshUserAdmin;
  window.refreshUserAdmin = async function () {
    await prevRefreshUserAdmin();
    const body = $('#user-admin-body');
    if (body && !$('#admin-extra-bar')) body.insertAdjacentHTML('afterbegin', '<div id="admin-extra-bar" style="display:flex;gap:8px;flex-wrap:wrap;margin-bottom:14px;"></div>');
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
