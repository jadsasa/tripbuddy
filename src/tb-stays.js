// TripBuddy — ที่พัก + เมนูแชร์/ส่งออก/โหวตไอเดีย/ปุ่มลอย
'use strict';

// ===================== เมนู "ที่พัก" — รายการที่พัก, เตือนคืนที่ยังไม่มีที่พัก, ฟอร์มแบบแตะเลือก, จัดห้องนอน, ตัวเลือกที่สนใจ + โหวต, บันทึกเป็นรายจ่าย, เช็กอิน/เช็กเอาต์ในตารางเที่ยว, ดูได้ตอนออฟไลน์ =====================
(function () {
  if (state.publicView) return;
  const KINDS = {
    hotel: ['🏨', 'โรงแรม'], resort: ['🏡', 'รีสอร์ต'], homestay: ['🏠', 'โฮมสเตย์'],
    camp: ['⛺', 'ลานกางเต็นท์'], friend: ['👪', 'บ้านเพื่อน/ญาติ'], other: ['🛏️', 'อื่นๆ']
  };
  const STATUS = {
    searching: ['🔍', 'กำลังหา', '#64748b'], booked: ['📝', 'จองแล้ว', '#6366f1'],
    paid: ['✅', 'จ่ายครบ', '#059669'], pay_onsite: ['💰', 'จ่ายหน้างาน', '#d97706']
  };
  const VIA = ['Agoda', 'Booking', 'Traveloka', 'Trip.com', 'Airbnb', 'โทรตรง', 'LINE/Facebook', 'Walk-in'];
  const AMEN = { parking: '🅿️ ที่จอดรถ', breakfast: '☕ อาหารเช้า', wifi: '📶 Wi-Fi', hotwater: '🚿 น้ำอุ่น', aircon: '❄️ แอร์', blanket: '🛌 ผ้าห่มหนา', pets: '🐶 พาสัตว์ได้' };
  const IN_TIMES = ['12:00', '13:00', '14:00', '15:00'];
  const OUT_TIMES = ['10:00', '11:00', '12:00'];
  const viewer = () => state.myRole === 'viewer';
  const pad = (n) => String(n).padStart(2, '0');
  const iso = (d) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
  const addDays = (s, n) => { const d = new Date(s + 'T00:00:00'); d.setDate(d.getDate() + n); return iso(d); };
  const short = (s) => { try { return new Date(s + 'T00:00:00').toLocaleDateString('th-TH', { day: 'numeric', month: 'short' }); } catch (_) { return s; } };
  const safeUrl = (u) => (/^https?:\/\//i.test(u || '') ? u : '');
  const lsGet = (k) => { try { const v = localStorage.getItem(k); return v ? JSON.parse(v) : null; } catch (_) { return null; } };
  const lsSet = (k, v) => { try { localStorage.setItem(k, JSON.stringify(v)); } catch (_) { /* ignore */ } };
  const mapsDir = (q) => 'https://www.google.com/maps/dir/?api=1&destination=' + encodeURIComponent(q);
  state.stays = state.stays || [];

  const css = document.createElement('style');
  css.textContent = `
    .st-gap { margin-bottom: 14px; padding: 10px 14px; border-radius: 14px; background: rgba(245,158,11,.14); color:var(--warn-text); font-size:.9rem; }
    .st-gap.ok { background: rgba(16,185,129,.12); color:var(--ok-text); }
    .st-card { padding: 14px 16px; border-radius: 18px; background: rgba(var(--surface-rgb),.66); border:1px solid var(--glass-border); margin-bottom: 10px; border-left: 4px solid var(--sc, #6366f1); }
    .st-top { display:flex; justify-content:space-between; gap:10px; align-items:flex-start; }
    .st-name { font-weight:800; font-size:1.05rem; }
    .st-when { font-size:.85rem; color: var(--text-secondary); margin-top:2px; }
    .st-status { border:none; border-radius:999px; padding:4px 10px; font-family:inherit; font-size:.78rem; font-weight:700; cursor:pointer; color:#fff; background: var(--sc, #6366f1); white-space:nowrap; }
    .st-status[disabled] { cursor: default; }
    .st-chips { display:flex; flex-wrap:wrap; gap:6px; margin-top:8px; }
    .st-chip { font-size:.76rem; padding:3px 9px; border-radius:999px; background: rgba(var(--accent-rgb),.08); color: var(--text-primary); border:none; font-family:inherit; text-decoration:none; cursor:default; }
    button.st-chip, a.st-chip { cursor:pointer; background:var(--surface-solid); border:1px solid rgba(var(--accent-rgb),.2); }
    .st-rooms { font-size:.82rem; color: var(--text-secondary); margin-top:6px; }
    .st-actions { display:flex; flex-wrap:wrap; gap:6px; margin-top:10px; }
    .st-actions .btn { text-decoration:none; }
    .st-opt { border-left-style: dashed; }
    .st-vote.on { background: var(--accent-primary) !important; color:#fff !important; }
    .pick { display:flex; flex-wrap:wrap; gap:6px; }
    .pick button { border:1.5px solid rgba(var(--accent-rgb),.2); background:var(--surface-solid); border-radius:999px; padding:7px 12px; font-family:inherit; font-size:.86rem; cursor:pointer; color: var(--text-primary); }
    .pick button.on { background: var(--accent-primary); border-color: var(--accent-primary); color:#fff; font-weight:700; }
    .st-room { padding:8px 10px; border-radius:12px; background: rgba(var(--accent-rgb),.06); margin-bottom:6px; }
    .st-room-head { display:flex; justify-content:space-between; align-items:center; font-weight:700; font-size:.86rem; margin-bottom:6px; }
    .st-more summary { cursor:pointer; font-weight:700; font-size:.9rem; padding: 6px 0; }
    @media (max-width: 1024px) { .mobile-nav { padding: 6px 4px !important; } .mobile-nav-btn { flex: 1 1 0; min-width: 0; padding: 6px 2px !important; font-size: .62rem !important; white-space: nowrap; } .mobile-nav-btn svg { width: 20px !important; height: 20px !important; } }
    .ss-wrap { display:flex; flex-direction:column; gap:6px; margin: 0 0 10px; }
    .ss-row { display:flex; align-items:center; gap:10px; padding:8px 12px; border-radius:14px; background: rgba(var(--accent-rgb),.07); border:1px dashed rgba(var(--accent-rgb),.28); cursor:pointer; min-width:0; }
    .ss-row:hover { background: rgba(var(--accent-rgb),.11); }
    .ss-row.night { padding:5px 12px; background:transparent; border-style:dotted; }
    .ss-row.gap { background: rgba(245,158,11,.10); border-color: rgba(245,158,11,.45); cursor:default; }
    .ss-ic { font-size:1.15rem; flex-shrink:0; }
    .ss-main { flex:1; min-width:0; }
    .ss-t { font-weight:700; font-size:.9rem; line-height:1.5; white-space:nowrap; overflow:hidden; text-overflow:ellipsis; }
    .ss-s { font-size:.8rem; color: var(--text-secondary); line-height:1.55; }
    .ss-s b { font-weight:600; color: var(--text-primary); }
    .ss-nav { flex-shrink:0; width:32px; height:32px; display:grid; place-items:center; border-radius:50%; background: var(--surface-solid); text-decoration:none; font-size:1rem; box-shadow: var(--glass-shadow-sm); }
    .ss-ref { flex-shrink:0; font-family:inherit; font-size:.74rem; padding:3px 9px; border-radius:999px; border:1px solid rgba(var(--accent-rgb),.2); background: var(--surface-solid); color: var(--text-primary); cursor:pointer; white-space:nowrap; }
    .st-card.st-flash { box-shadow: 0 0 0 3px var(--accent-primary); transition: box-shadow .3s; }
    @media (max-width: 600px) { .ss-ref { display:none; } .ss-row { padding:7px 10px; gap:8px; } }
    .st-sum { font-size:.86rem; color: var(--text-secondary); padding: 8px 12px; border-radius: 12px; background: rgba(var(--accent-rgb),.07); }
  `;
  document.head.appendChild(css);

  // ---------- โหลดข้อมูล + ใส่เช็กอิน/เช็กเอาต์ลงตารางเที่ยว ----------
  const booked = () => state.stays.filter(s => s.status !== 'option');
  // ที่พักไม่ใส่เป็นกิจกรรมในตารางแล้ว แต่แสดงเป็นแถบใต้หัววันแทน (tbStayStrip)
  function injectStays() {
    state.itinerary = (state.itinerary || []).filter(i => !i._stay);
  }

  const stayOut = (s) => addDays(s.check_in, s.nights || 1);
  // วันที่ควรมีแถบที่พัก (เข้า/ออก/พักต่อ)
  window.tbStayDays = function () {
    const set = new Set();
    booked().filter(s => s.check_in).forEach(s => { for (let i = 0; i <= (s.nights || 1); i++) set.add(addDays(s.check_in, i)); });
    return [...set];
  };
  // แถบที่พักของวัน d — ย้ายที่พักรวมเป็นแถวเดียว, พักต่อเป็นบรรทัดเล็ก
  window.tbStayStrip = function (d, opts) {
    const compact = opts && opts.compact;
    const list = booked().filter(s => s.check_in);
    if (!list.length) return '';
    const ins = list.filter(s => s.check_in === d);
    const outs = list.filter(s => stayOut(s) === d);
    const stay = list.filter(s => s.check_in < d && stayOut(s) > d);
    const nav = (s) => `<a class="ss-nav" href="${esc(mapsDir(s.location || s.name))}" target="_blank" rel="noopener" title="นำทางไปที่พัก" onclick="event.stopPropagation()">🧭</a>`;
    const ref = (s) => (!compact && s.booking_ref ? `<button type="button" class="ss-ref" data-ref="${esc(s.booking_ref)}" onclick="event.stopPropagation();window.TripApp.copyText(this.dataset.ref)" title="กดเพื่อคัดลอกเลขจอง">🎫 ${esc(s.booking_ref)}</button>` : '');
    const go = (s) => `onclick="window.TripApp.openStay('${esc(s.id)}')"`;
    const rows = [];
    const pairN = Math.min(outs.length, ins.length);
    for (let i = 0; i < pairN; i++) {
      const o = outs[i], n = ins[i];
      rows.push(`<div class="ss-row move" ${go(n)}>
        <span class="ss-ic">🔁</span>
        <div class="ss-main"><div class="ss-t">ย้ายที่พัก</div>
          <div class="ss-s">ออก <b>${esc(o.name)}</b> ก่อน ${esc(o.check_out_time || '12:00')} → เข้า <b>${esc(n.name)}</b> ตั้งแต่ ${esc(n.check_in_time || '14:00')}${(n.nights || 1) > 1 ? ` • ${n.nights} คืน` : ''}</div></div>
        ${ref(n)}${nav(n)}</div>`);
    }
    ins.slice(pairN).forEach(n => rows.push(`<div class="ss-row in" ${go(n)}>
        <span class="ss-ic">🏨</span>
        <div class="ss-main"><div class="ss-t">คืนนี้พักที่ ${esc(n.name)}</div>
          <div class="ss-s">เช็กอินตั้งแต่ ${esc(n.check_in_time || '14:00')} • ${n.nights || 1} คืน</div></div>
        ${ref(n)}${nav(n)}</div>`));
    outs.slice(pairN).forEach(o => rows.push(`<div class="ss-row out" ${go(o)}>
        <span class="ss-ic">🧳</span>
        <div class="ss-main"><div class="ss-t">เช็กเอาต์ ${esc(o.name)}</div>
          <div class="ss-s">ออกก่อน ${esc(o.check_out_time || '12:00')}</div></div>${nav(o)}</div>`));
    if (!compact) stay.forEach(s => {
      const k = Math.round((new Date(d + 'T00:00:00') - new Date(s.check_in + 'T00:00:00')) / 86400000) + 1;
      rows.push(`<div class="ss-row night" ${go(s)}><span class="ss-ic">🌙</span>
        <div class="ss-main"><div class="ss-s">พักที่ <b>${esc(s.name)}</b> (คืนที่ ${k}/${s.nights || 1})</div></div>${nav(s)}</div>`);
    });
    // คืนนี้ยังไม่มีที่พัก (เฉพาะคืนในช่วงทริป)
    const trip = currentTrip();
    if (!compact && trip?.end_date && d < trip.end_date && d >= (trip.start_date || d) && !coveredNights().has(d)) {
      rows.push(`<div class="ss-row gap"><span class="ss-ic">⚠️</span><div class="ss-main"><div class="ss-s">คืนนี้ยังไม่มีที่พัก</div></div>
        ${!viewer() && !state.offline ? `<button type="button" class="ss-ref" onclick="window.TripApp.setTab('stays');setTimeout(()=>window.TripApp.openStayModal(null,null,'${esc(d)}'),50)">+ เพิ่ม</button>` : ''}</div>`);
    }
    return rows.length ? `<div class="ss-wrap">${rows.join('')}</div>` : '';
  };

  const prevLoad = window.loadTripDetails;
  window.loadTripDetails = async function (tripId) {
    await prevLoad(tripId);
    if (!tripId || state.currentTripId !== tripId) return;
    const key = 'tb_stays_' + tripId;
    if (!state.offline && navigator.onLine) {
      try {
        const { data, error } = await state.sb.from('trip_stays').select('*').eq('trip_id', tripId).order('check_in', { ascending: true, nullsFirst: false }).order('created_at');
        if (!error) { state.stays = data || []; lsSet(key, state.stays); }
      } catch (_) { state.stays = lsGet(key) || []; }
    } else {
      state.stays = lsGet(key) || [];
    }
    injectStays();
    renderAll();
  };

  async function reloadStays() {
    const { data } = await state.sb.from('trip_stays').select('*').eq('trip_id', state.currentTripId).order('check_in', { ascending: true, nullsFirst: false }).order('created_at');
    state.stays = data || [];
    lsSet('tb_stays_' + state.currentTripId, state.stays);
    injectStays();
    renderAll();
  }

  // ---------- คืนที่ยังไม่มีที่พัก ----------
  function nightsOfTrip(trip) {
    if (!trip?.start_date || !trip?.end_date || trip.end_date <= trip.start_date) return [];
    const out = [];
    for (let d = trip.start_date; d < trip.end_date; d = addDays(d, 1)) out.push(d);
    return out;
  }
  function coveredNights() {
    const set = new Set();
    booked().filter(s => s.check_in && s.status !== 'searching').forEach(s => { for (let i = 0; i < (s.nights || 1); i++) set.add(addDays(s.check_in, i)); });
    return set;
  }
  function firstGap(trip) { const c = coveredNights(); return nightsOfTrip(trip).find(d => !c.has(d)) || trip?.start_date || iso(new Date()); }

  // ---------- หน้าเมนูที่พัก ----------
  function stayCard(s, opt) {
    const k = KINDS[s.kind] || KINDS.other;
    const st = STATUS[s.status] || STATUS.booked;
    const canWrite = !viewer() && !state.offline;
    const trip = currentTrip();
    const n = s.nights || 1;
    let nightNo = '';
    if (trip?.start_date && s.check_in) {
      const a = Math.round((new Date(s.check_in + 'T00:00:00') - new Date(trip.start_date + 'T00:00:00')) / 86400000) + 1;
      if (a > 0) nightNo = n > 1 ? `คืนที่ ${a}–${a + n - 1} • ` : `คืนที่ ${a} • `;
    }
    const when = s.check_in ? `${nightNo}${short(s.check_in)} → ${short(addDays(s.check_in, n))} (${n} คืน) • เข้า ${esc(s.check_in_time || '14:00')} ออก ${esc(s.check_out_time || '12:00')}` : 'ยังไม่ได้เลือกวัน';
    const rooms = (Array.isArray(s.rooms) ? s.rooms : []).filter(r => (r.members || []).length);
    const roomTxt = rooms.map(r => `${esc(r.name || 'ห้อง')}${r.price != null && r.price !== '' ? ` (${fmtMoney(r.price)}/คืน)` : ''}: ${(r.members || []).map(id => esc(state.members.find(m => m.id === id)?.name || '?')).join(', ')}`).join(' • ');
    const votes = Array.isArray(s.votes) ? s.votes : [];
    const myVote = state.user && votes.includes(state.user.id);
    const link = safeUrl(s.link_url);
    const loc = s.location || s.name;
    const atts = Array.isArray(s.attachments) ? s.attachments : [];
    return `<div class="st-card ${opt ? 'st-opt' : ''}" data-stay="${esc(s.id)}" style="--sc:${opt ? '#a78bfa' : st[2]}">
      <div class="st-top">
        <div style="min-width:0;">
          <div class="st-name">${k[0]} ${esc(s.name)}</div>
          <div class="st-when">${when}</div>
        </div>
        ${opt ? `<span class="st-chip">👍 ${votes.length}</span>`
          : `<button type="button" class="st-status" ${canWrite ? '' : 'disabled'} onclick="window.TripApp.stayCycle('${s.id}')" title="แตะเพื่อเปลี่ยนสถานะ">${st[0]} ${st[1]}</button>`}
      </div>
      <div class="st-chips">
        <span class="st-chip">${k[1]}</span>
        ${s.booked_via ? `<span class="st-chip">จองผ่าน ${esc(s.booked_via)}</span>` : ''}
        ${s.price != null ? `<span class="st-chip">💵 ${fmtMoney(s.price)}${roomPriced(s) ? ` (${rooms.length} ห้อง${n > 1 ? ` × ${n} คืน` : ''})` : n > 1 ? ` (คืนละ ${fmtMoney(s.price / n)})` : ''}</span>` : ''}
        ${s.booking_ref ? `<button type="button" class="st-chip" data-ref="${esc(s.booking_ref)}" onclick="window.TripApp.copyText(this.dataset.ref)">🎫 ${esc(s.booking_ref)}</button>` : ''}
        ${(Array.isArray(s.amenities) ? s.amenities : []).map(a => AMEN[a] ? `<span class="st-chip">${AMEN[a]}</span>` : '').join('')}
        ${atts.map((a, i) => `<button type="button" class="st-chip" data-att="${esc(a.v)}" onclick="window.TripApp.openAttachment(this.dataset.att)">${a.type === 'pdf' ? '📄' : '🖼️'} ${esc(a.name || 'ใบจอง ' + (i + 1))}</button>`).join('')}
      </div>
      ${roomTxt ? `<div class="st-rooms">🛏️ ${roomTxt}</div>` : ''}
      ${s.notes ? `<div class="st-rooms">📝 ${esc(s.notes)}</div>` : ''}
      <div class="st-actions">
        ${s.phone ? `<a class="btn btn-glass btn-sm" href="tel:${esc(s.phone.replace(/[^0-9+]/g, ''))}">📞 โทร</a>` : ''}
        ${s.line_id ? `<a class="btn btn-glass btn-sm" href="https://line.me/R/ti/p/${esc(encodeURIComponent(s.line_id.startsWith('@') ? s.line_id : '~' + s.line_id))}" target="_blank" rel="noopener">💬 LINE</a>` : ''}
        <a class="btn btn-glass btn-sm" href="${esc(mapsDir(loc))}" target="_blank" rel="noopener">🧭 นำทาง</a>
        ${link ? `<a class="btn btn-glass btn-sm" href="${esc(link)}" target="_blank" rel="noopener">🔗 ลิงก์</a>` : ''}
        ${opt ? `<button class="btn btn-glass btn-sm st-vote ${myVote ? 'on' : ''}" onclick="window.TripApp.stayVote('${s.id}')">👍 ${myVote ? 'โหวตแล้ว' : 'โหวต'}</button>` : ''}
        ${canWrite ? (opt ? `<button class="btn btn-primary btn-sm" onclick="window.TripApp.openStayModal('${s.id}', 'book')">✅ จองที่นี่</button>`
          : (s.price != null ? `<button class="btn btn-pink btn-sm" onclick="window.TripApp.stayToExpense('${s.id}')">💵 บันทึกเป็นบิล</button>` : '')) : ''}
        ${canWrite ? `<button class="btn btn-glass btn-sm" onclick="window.TripApp.openStayModal('${s.id}')">แก้ไข</button>` : ''}
        ${canWrite && canEditRow(s) ? `<button class="btn btn-danger-soft btn-sm" onclick="window.TripApp.stayDelete('${s.id}')">ลบ</button>` : ''}
      </div>
    </div>`;
  }

  // มีราคาแยกรายห้อง (ต่อคืน) อย่างน้อย 1 ห้อง → ราคารวม = ผลรวมราคาห้อง × จำนวนคืน
  function roomPriced(s) { return Array.isArray(s.rooms) && s.rooms.some(r => r && r.price != null && r.price !== ''); }

  function renderStays(container) {
    const trip = currentTrip();
    const canWrite = !viewer() && !state.offline;
    const list = booked().slice().sort((a, b) => String(a.check_in || '9').localeCompare(String(b.check_in || '9')));
    const opts = state.stays.filter(s => s.status === 'option').sort((a, b) => (b.votes || []).length - (a.votes || []).length);
    const nights = nightsOfTrip(trip);
    const cov = coveredNights();
    const gaps = nights.filter(d => !cov.has(d));
    const total = list.reduce((s, x) => s + Number(x.price || 0), 0);
    container.innerHTML = `
      <div class="card glass">
        <div class="section-header">
          <div class="section-title">${window.iconHtml('hotel')} ที่พัก</div>
          ${canWrite ? `<div style="display:flex;gap:8px;flex-wrap:wrap;">
            <button class="btn btn-glass btn-sm" onclick="window.TripApp.openStayModal(null, 'option')">💡 ตัวเลือกที่สนใจ</button>
            <button class="btn btn-primary btn-sm" onclick="window.TripApp.openStayModal()">+ เพิ่มที่พัก</button></div>` : ''}
        </div>
        ${nights.length ? (gaps.length
          ? `<div class="st-gap">⚠️ ยังไม่มีที่พัก ${gaps.length} คืน: ${gaps.map(short).join(', ')}${canWrite ? ` — <a href="#" onclick="event.preventDefault();window.TripApp.openStayModal(null, null, '${gaps[0]}')">เพิ่มสำหรับคืน ${short(gaps[0])}</a>` : ''}</div>`
          : `<div class="st-gap ok">✅ มีที่พักครบทั้ง ${nights.length} คืนแล้ว${total ? ` • รวม ${fmtMoney(total)}` : ''}</div>`) : ''}
        ${list.length === 0 ? `<div class="empty-state">${window.iconHtml('hotel')}<p>ยังไม่มีที่พัก กด "+ เพิ่มที่พัก" หรือเก็บที่ที่สนใจไว้เป็นตัวเลือกให้ทุกคนโหวตก่อน</p></div>` : list.map(s => stayCard(s, false)).join('')}
      </div>
      <div class="card glass" style="margin-top:16px;">
        <div class="section-header"><div class="section-title">💡 ตัวเลือกที่สนใจ (${opts.length})</div></div>
        ${opts.length === 0 ? '<div class="ov-empty">เก็บที่พักที่ยังลังเลไว้ตรงนี้ ให้สมาชิกกด 👍 โหวต แล้วค่อยกด "จองที่นี่"</div>' : opts.map(s => stayCard(s, true)).join('')}
      </div>`;
  }

  const prevRenderAll = window.renderAll;
  window.renderAll = function () {
    prevRenderAll();
    if (state.activeTab === 'stays' && isLoggedIn() && currentTrip()) {
      const c = $('#tab-content');
      const banner = c.querySelector('.off-banner, .viewer-banner');
      renderStays(c);
      if (banner) c.prepend(banner);
    }
  };

  // ---------- ฟอร์มที่พัก (แตะเลือกเป็นหลัก) ----------
  function chips(name, items, cur, multi) {
    return `<div class="pick" data-pick="${name}" data-multi="${multi ? 1 : 0}">${items.map(([v, label]) =>
      `<button type="button" data-v="${esc(v)}" class="${(multi ? (cur || []).includes(v) : cur === v) ? 'on' : ''}">${label}</button>`).join('')}</div>`;
  }
  function bindPick(root, onChange) {
    root.querySelectorAll('.pick').forEach(p => {
      p.querySelectorAll('button').forEach(b => {
        b.onclick = () => {
          if (p.dataset.multi === '1') b.classList.toggle('on');
          else { p.querySelectorAll('button').forEach(x => x.classList.toggle('on', x === b && !(x.classList.contains('on') && p.dataset.allowNone === '1'))); }
          if (onChange) onChange(p.dataset.pick, b.dataset.v);
        };
      });
    });
  }
  const picked = (name) => { const b = $(`.pick[data-pick="${name}"] button.on`); return b ? b.dataset.v : null; };
  const pickedAll = (name) => $$(`.pick[data-pick="${name}"] button.on`).map(b => b.dataset.v);

  async function uploadFile(file) {
    const isPdf = file.type === 'application/pdf' || /\.pdf$/i.test(file.name);
    if (isPdf) {
      if (file.size > 5 * 1024 * 1024) { toast('ไฟล์ PDF ต้องไม่เกิน 5 MB'); return null; }
      const path = `${state.currentTripId}/stays/${Date.now()}-${Math.random().toString(36).slice(2, 8)}.pdf`;
      const { error } = await state.sb.storage.from('trip-assets').upload(path, file, { contentType: 'application/pdf', upsert: false });
      if (error) { toast('อัปโหลดไม่สำเร็จ: ' + authErrorText(error)); return null; }
      return { v: 'sb:' + path, name: file.name.slice(0, 60), type: 'pdf' };
    }
    if (!/^image\//.test(file.type)) { toast('แนบได้เฉพาะรูปภาพหรือ PDF'); return null; }
    const v = await uploadImageAsset(file, 'stays');
    return v && v.startsWith('sb:') ? { v, name: file.name.slice(0, 60), type: 'image' } : null;
  }

  function openStayModal(id = null, mode = null, presetDate = null) {
    if (viewer()) return toast('คุณเป็น "ผู้ดูอย่างเดียว" ในทริปนี้ แก้ไขไม่ได้');
    if (state.offline || !navigator.onLine) return toast('เพิ่ม/แก้ไขที่พักต้องมีสัญญาณอินเทอร์เน็ต');
    const trip = currentTrip();
    if (!trip) return;
    const s = id ? state.stays.find(x => x.id === id) : null;
    const isOpt = mode === 'option' || (s && s.status === 'option' && mode !== 'book');
    const active = state.members.filter(m => !m.left_at);
    let rooms = s && Array.isArray(s.rooms) && s.rooms.length ? JSON.parse(JSON.stringify(s.rooms)) : [];
    let atts = s && Array.isArray(s.attachments) ? [...s.attachments] : [];
    const tripNights = nightsOfTrip(trip);
    const startDate = s?.check_in || presetDate || firstGap(trip);
    const dayChoices = tripNights.length ? tripNights : [startDate];
    const n0 = s?.nights || 1;
    const status0 = mode === 'book' ? 'booked' : (s?.status && s.status !== 'option' ? s.status : 'booked');

    openModal(s ? (mode === 'book' ? '✅ จองที่พักนี้' : 'แก้ไขที่พัก') : (isOpt ? '💡 เพิ่มตัวเลือกที่สนใจ' : '🏨 เพิ่มที่พัก'), `
      <form id="st-form" class="form-grid">
        <div class="field form-full"><label>ประเภท</label>${chips('kind', Object.entries(KINDS).filter(([k]) => k !== 'other').map(([k, v]) => [k, `${v[0]} ${v[1]}`]), s?.kind || 'hotel')}</div>
        <div class="field form-full"><label>ชื่อที่พัก *</label><input class="input" name="name" required maxlength="200" value="${esc(s?.name || '')}" placeholder="เช่น Villa Mahaphrom, ลานกางเต็นท์ดอยเสมอดาว" /></div>
        ${isOpt ? '' : `<div class="field form-full"><label>สถานะ</label>${chips('status', Object.entries(STATUS).map(([k, v]) => [k, `${v[0]} ${v[1]}`]), status0)}</div>`}
        <div class="field form-full"><label>เช็กอินคืนไหน</label>
          ${chips('day', dayChoices.map(d => [d, short(d)]), dayChoices.includes(startDate) ? startDate : null)}
          <input class="input" type="date" name="check_in" value="${esc(startDate)}" style="margin-top:6px;max-width:200px;" />
        </div>
        <div class="field form-full"><label>กี่คืน</label>
          ${chips('nights', [1, 2, 3, 4, 5, 6, 7].map(n => [String(n), `${n} คืน`]), String(n0 <= 7 ? n0 : ''))}
          <div class="st-sum" id="st-sum" style="margin-top:8px;"></div>
        </div>
        <div class="field"><label>เวลาเช็กอิน</label>${chips('tin', IN_TIMES.map(t => [t, t]), s?.check_in_time || '14:00')}</div>
        <div class="field"><label>เวลาเช็กเอาต์</label>${chips('tout', OUT_TIMES.map(t => [t, t]), s?.check_out_time || '12:00')}</div>
        <div class="field form-full"><label>จองผ่าน</label>${chips('via', VIA.map(v => [v, v]), s?.booked_via || '')}</div>
        <div class="field form-full"><label>มีอะไรบ้าง (แตะได้หลายอย่าง)</label>${chips('amen', Object.entries(AMEN), s?.amenities || [], true)}</div>
        ${isOpt ? '' : `<div class="field form-full"><label>ใครนอนห้องไหน</label>
          <div id="st-rooms"></div>
          <div style="display:flex;gap:6px;flex-wrap:wrap;margin-top:6px;">
            <button type="button" class="btn btn-glass btn-sm" id="st-room-add">+ เพิ่มห้อง</button>
            <button type="button" class="btn btn-glass btn-sm" id="st-room-all">ทุกคนห้องเดียว</button>
          </div></div>`}
        <div class="field"><label id="st-price-lbl">ราคารวมทั้งหมด (บาท)</label><input class="input" name="price" type="number" inputmode="decimal" min="0" step="0.01" value="${s?.price ?? ''}" placeholder="ไม่ใส่ก็ได้" /><div class="hint" id="st-price-hint" style="margin-top:4px;"></div></div>
        <div class="field"><label>เลขการจอง</label><input class="input" name="booking_ref" value="${esc(s?.booking_ref || '')}" placeholder="ไม่ใส่ก็ได้" /></div>
        <details class="st-more form-full" ${s && (s.phone || s.line_id || s.link_url || s.location || s.notes || atts.length) ? 'open' : ''}>
          <summary>➕ ข้อมูลติดต่อ ลิงก์ ใบจอง (ไม่ใส่ก็ได้)</summary>
          <div class="form-grid" style="margin-top:6px;">
            <div class="field"><label>เบอร์โทร</label><input class="input" name="phone" type="tel" inputmode="tel" value="${esc(s?.phone || '')}" /></div>
            <div class="field"><label>LINE ID</label><input class="input" name="line_id" value="${esc(s?.line_id || '')}" placeholder="เช่น @hotelnan" /></div>
            <div class="field form-full"><label>สถานที่สำหรับนำทาง (ถ้าต่างจากชื่อ)</label><input class="input" name="location" value="${esc(s?.location || '')}" /></div>
            <div class="field form-full"><label>ลิงก์ (หน้าจอง/รีวิว)</label><input class="input" name="link_url" type="url" value="${esc(s?.link_url || '')}" placeholder="https://..." /></div>
            <div class="field form-full"><label>ใบจอง (รูป/PDF)</label>
              <div style="display:flex;gap:6px;flex-wrap:wrap;"><button type="button" class="btn btn-glass btn-sm" id="st-cam">📷 ถ่ายรูป</button><button type="button" class="btn btn-glass btn-sm" id="st-gal">📎 เลือกไฟล์</button></div>
              <input type="file" id="st-file" accept="image/*,application/pdf" multiple style="display:none;" />
              <div class="att-list" id="st-atts" style="display:flex;gap:6px;flex-wrap:wrap;margin-top:6px;"></div></div>
            <div class="field form-full"><label>โน้ต</label><input class="input" name="notes" value="${esc(s?.notes || '')}" placeholder="เช่น ขึ้นเขา 2 ชม. ไม่มีเน็ต" /></div>
          </div>
        </details>
        <div class="form-full" style="display:flex;justify-content:flex-end;gap:8px;margin-top:8px;">
          <button type="button" class="btn btn-glass" onclick="window.TripApp.closeModal()">ยกเลิก</button>
          <button type="submit" class="btn btn-primary" id="st-save">${mode === 'book' ? 'ยืนยันจอง' : s ? 'บันทึก' : 'เพิ่ม'}</button>
        </div>
      </form>`, true);

    const form = $('#st-form');
    const dateInput = form.elements.check_in;
    let nights = n0;
    const recalcPrice = () => {
      const inp = form.elements.price; if (!inp) return;
      const priced = rooms.filter(r => r.price != null && r.price !== '');
      if (!priced.length) {
        inp.readOnly = false; $('#st-price-lbl').textContent = 'ราคารวมทั้งหมด (บาท)';
        $('#st-price-hint').textContent = rooms.length ? 'หรือใส่ราคาต่อคืนในแต่ละห้องด้านบน แอปจะรวมให้' : '';
        return;
      }
      const perNight = priced.reduce((a, r) => a + Number(r.price || 0), 0);
      const tot = Math.round(perNight * nights * 100) / 100;
      inp.value = tot; inp.readOnly = true;
      $('#st-price-lbl').textContent = 'ราคารวม (คำนวณจากห้อง)';
      $('#st-price-hint').textContent = `${priced.map(r => fmtMoney(r.price)).join(' + ')} = ${fmtMoney(perNight)}/คืน × ${nights} คืน`
        + (priced.length < rooms.length ? ` • ${rooms.length - priced.length} ห้องยังไม่ใส่ราคา` : '');
    };
    const sum = () => {
      const d = dateInput.value;
      $('#st-sum').textContent = d ? `เข้า ${short(d)} → ออก ${short(addDays(d, nights))} • ${nights} คืน` : 'เลือกวันเช็กอินก่อน';
      recalcPrice();
    };
    bindPick(form, (name, v) => {
      if (name === 'day') { dateInput.value = v; sum(); }
      if (name === 'nights') { nights = Number(v); sum(); }
    });
    dateInput.onchange = () => { $$('.pick[data-pick="day"] button').forEach(b => b.classList.toggle('on', b.dataset.v === dateInput.value)); sum(); };
    sum();

    const drawRooms = () => {
      const box = $('#st-rooms'); if (!box) return;
      box.innerHTML = rooms.length ? rooms.map((r, i) => `<div class="st-room">
          <div class="st-room-head"><span>🛏️ ${esc(r.name || 'ห้อง ' + (i + 1))}</span><button type="button" class="btn btn-danger-soft btn-sm" data-rm="${i}">ลบห้อง</button></div>
          <div class="st-room-price"><span>💵 ราคาต่อคืน</span><input class="input" type="number" inputmode="decimal" min="0" step="0.01" data-rprice="${i}" value="${r.price ?? ''}" placeholder="บาท (ไม่ใส่ก็ได้)" /></div>
          <div class="pick">${active.map(m => `<button type="button" class="${(r.members || []).includes(m.id) ? 'on' : ''}" data-room="${i}" data-mid="${m.id}">${esc(m.name)}</button>`).join('')}</div>
        </div>`).join('') : '<div class="hint">ยังไม่ได้จัดห้อง (ไม่จัดก็ได้)</div>';
      box.querySelectorAll('[data-rm]').forEach(b => { b.onclick = () => { rooms.splice(Number(b.dataset.rm), 1); drawRooms(); }; });
      box.querySelectorAll('[data-rprice]').forEach(inp => {
        inp.oninput = () => { const v = inp.value.trim(); const r = rooms[Number(inp.dataset.rprice)]; if (v === '') delete r.price; else r.price = Math.max(0, Number(v)); recalcPrice(); };
      });
      recalcPrice();
      box.querySelectorAll('[data-room]').forEach(b => {
        b.onclick = () => {
          const r = rooms[Number(b.dataset.room)];
          const mid = b.dataset.mid;
          rooms.forEach(x => { x.members = (x.members || []).filter(id => id !== mid); }); // คนหนึ่งอยู่ได้ห้องเดียว
          if (!b.classList.contains('on')) r.members.push(mid);
          drawRooms();
        };
      });
    };
    if ($('#st-room-add')) {
      $('#st-room-add').onclick = () => { rooms.push({ name: 'ห้อง ' + (rooms.length + 1), members: [] }); drawRooms(); };
      $('#st-room-all').onclick = () => { const p0 = rooms[0]?.price; rooms = [{ name: 'ห้อง 1', members: active.map(m => m.id), ...(p0 != null ? { price: p0 } : {}) }]; drawRooms(); };
      drawRooms();
    }

    const drawAtts = () => {
      $('#st-atts').innerHTML = atts.map((a, i) => `<span class="it-chip">${a.type === 'pdf' ? '📄' : '🖼️'} ${esc(a.name)} <button type="button" data-rmf="${i}" style="border:none;background:none;color:var(--bad-text);font-weight:700;cursor:pointer;">✕</button></span>`).join('');
      $$('#st-atts [data-rmf]').forEach(b => { b.onclick = () => { atts.splice(Number(b.dataset.rmf), 1); drawAtts(); }; });
    };
    drawAtts();
    const fileIn = $('#st-file');
    $('#st-cam').onclick = () => { fileIn.setAttribute('capture', 'environment'); fileIn.click(); };
    $('#st-gal').onclick = () => { fileIn.removeAttribute('capture'); fileIn.click(); };
    fileIn.onchange = async () => {
      const files = [...fileIn.files]; fileIn.value = '';
      for (const f of files) {
        if (atts.length >= 10) { toast('แนบได้สูงสุด 10 ไฟล์'); break; }
        toast('กำลังอัปโหลด ' + f.name + '...');
        const a = await uploadFile(f);
        if (a) { atts.push(a); drawAtts(); }
      }
    };

    form.onsubmit = async (e) => {
      e.preventDefault();
      const f = form.elements;
      const name = f.name.value.trim();
      if (!name) return toast('ใส่ชื่อที่พักก่อน');
      const link = f.link_url.value.trim();
      if (link && !safeUrl(link)) return toast('ลิงก์ต้องขึ้นต้นด้วย http:// หรือ https://');
      const priceRaw = f.price.value.trim();
      const payload = {
        trip_id: trip.id,
        name,
        kind: picked('kind') || 'hotel',
        status: isOpt ? 'option' : (picked('status') || 'booked'),
        check_in: dateInput.value || null,
        nights,
        check_in_time: picked('tin') || '14:00',
        check_out_time: picked('tout') || '12:00',
        booked_via: picked('via') || '',
        amenities: pickedAll('amen'),
        rooms: isOpt ? (s?.rooms || []) : rooms.filter(r => (r.members || []).length || (r.price != null && r.price !== '') || rooms.length === 1),
        price: priceRaw === '' ? null : Math.max(0, Number(priceRaw)),
        booking_ref: f.booking_ref.value.trim(),
        phone: f.phone.value.trim(),
        line_id: f.line_id.value.trim(),
        location: f.location.value.trim(),
        link_url: link,
        attachments: atts,
        notes: f.notes.value.trim(),
        updated_by: getActor(),
        updated_at: new Date().toISOString()
      };
      $('#st-save').disabled = true;
      let error;
      if (s) ({ error } = await state.sb.from('trip_stays').update(payload).eq('id', s.id).select('id'));
      else ({ error } = await state.sb.from('trip_stays').insert(payload));
      if (error) { $('#st-save').disabled = false; return toast('บันทึกไม่สำเร็จ: ' + authErrorText(error)); }
      await writeLog(s ? 'update' : 'create', 'trip', `${mode === 'book' ? 'จองที่พัก' : s ? 'แก้ไขที่พัก' : isOpt ? 'เพิ่มตัวเลือกที่พัก' : 'เพิ่มที่พัก'} "${name}"${payload.check_in && !isOpt ? ` (${short(payload.check_in)}, ${nights} คืน)` : ''}`);
      closeModal();
      await reloadStays();
      toast(mode === 'book' ? 'ย้ายไปเป็นที่พักที่จองแล้ว' : 'บันทึกที่พักแล้ว');
    };
  }

  Object.assign(window.TripApp, {
    openStayModal,
    openStay(id) {
      window.TripApp.setTab('stays');
      setTimeout(() => {
        const el = document.querySelector(`.st-card[data-stay="${id}"]`);
        if (el) { el.scrollIntoView({ behavior: 'smooth', block: 'center' }); el.classList.add('st-flash'); setTimeout(() => el.classList.remove('st-flash'), 1600); }
      }, 80);
    },
    async stayCycle(id) {
      const s = state.stays.find(x => x.id === id); if (!s || viewer()) return;
      const order = ['searching', 'booked', 'paid', 'pay_onsite'];
      const next = order[(order.indexOf(s.status) + 1) % order.length];
      const prev = s.status; s.status = next; renderAll();
      const { error } = await state.sb.from('trip_stays').update({ status: next, updated_at: new Date().toISOString() }).eq('id', id);
      if (error) { s.status = prev; renderAll(); return toast('บันทึกไม่สำเร็จ: ' + authErrorText(error)); }
      lsSet('tb_stays_' + state.currentTripId, state.stays);
      toast(`สถานะ: ${STATUS[next][0]} ${STATUS[next][1]}`);
    },
    async stayVote(id) {
      const { error } = await state.sb.rpc('toggle_stay_vote', { p_stay_id: id });
      if (error) return toast('โหวตไม่สำเร็จ: ' + authErrorText(error));
      await reloadStays();
    },
    async stayDelete(id) {
      const s = state.stays.find(x => x.id === id); if (!s) return;
      if (!confirm(`ลบที่พัก "${s.name}"?`)) return;
      const { error } = await state.sb.from('trip_stays').delete().eq('id', id);
      if (error) return toast('ลบไม่สำเร็จ: ' + authErrorText(error));
      await writeLog('delete', 'trip', `ลบที่พัก "${s.name}"`);
      await reloadStays();
    },
    stayToExpense(id) {
      const s = state.stays.find(x => x.id === id); if (!s) return;
      window.TripApp.openExpenseModal();
      const form = $('#expense-form'); if (!form) return;
      form.elements.title.value = `ที่พัก ${s.name}${s.nights > 1 ? ` (${s.nights} คืน)` : ''}`;
      form.elements.amount.value = s.price;
      form.elements.amount.dispatchEvent(new Event('input', { bubbles: true }));
      if (s.check_in && form.elements.expense_date) form.elements.expense_date.value = s.check_in;
      const cat = state.categories.find(c => /ที่พัก/.test(c.name));
      if (cat && form.elements.category_id) form.elements.category_id.value = cat.id;
      if (s.booking_ref && form.elements.notes) form.elements.notes.value = 'เลขจอง ' + s.booking_ref;
    }
  });
})();

// ===================== ลดความซ้ำซ้อน — แชร์เมนูเดียว, ปิดเข้าร่วมด้วยรหัส, รวมเมนูทริป, ปุ่มเพิ่มรายจ่ายลอย (มือถือ), ส่งออกเมนูเดียว, ย้ายประวัติออกจากแถบล่าง, ไอเดียโหวตได้, ประเภท "ที่พัก" ในตารางเที่ยวพาไปเมนูที่พัก, ชื่อผู้บันทึกจากบัญชี =====================
(function () {
  if (state.publicView) return;
  const viewer = () => state.myRole === 'viewer';

  // ลิงก์เก่าแบบ ?trip=CODE ไม่ทำงานแล้ว: ลบออกจากแถบที่อยู่
  try { const p = new URLSearchParams(location.search); if (p.has('trip')) { p.delete('trip'); history.replaceState({}, '', location.pathname + (p.toString() ? '?' + p : '')); } } catch (_) { /* ignore */ }

  const css = document.createElement('style');
  css.textContent = `
    .tb-fab { display:none; position: fixed; right: 18px; bottom: calc(var(--mobile-nav-height, 74px) + 22px); z-index: 900; width: 58px; height: 58px; border-radius: 50%; border: none; font-size: 1.6rem; color:#fff; cursor:pointer;
      background: linear-gradient(135deg, var(--accent-secondary), var(--accent2-end)); box-shadow: 0 10px 26px rgba(var(--accent2-rgb),.45); }
    @media (max-width: 1024px) { body.has-trip:not(.is-viewer) .tb-fab { display: grid; place-items: center; } }
    .sh-opt { display:flex; gap:12px; align-items:center; width:100%; text-align:left; padding:14px; border-radius:16px; border:1.5px solid rgba(var(--accent-rgb),.18); background:var(--surface-solid); cursor:pointer; font-family:inherit; margin-bottom:10px; color: var(--text-primary); }
    .sh-opt:hover { background:var(--surface-tint); }
    .sh-opt .e { font-size:1.6rem; }
    .sh-opt .t { font-weight:700; }
    .sh-opt .d { font-size:.82rem; color: var(--text-muted); }
    .inv-box { margin-top:12px; padding:12px; border-radius:16px; background:rgba(var(--accent-rgb),.06); }
    .inv-actions { display:flex; flex-wrap:wrap; gap:8px; margin-top:10px; }
    .inv-actions .btn { text-decoration:none; }
    .inv-row { display:flex; justify-content:space-between; align-items:center; gap:10px; padding:10px 0; border-bottom:1px solid rgba(var(--accent-rgb),.1); }
    .idea-vote { white-space: nowrap; }
    .idea-vote.on { background: var(--accent-primary) !important; color:#fff !important; }
  `;
  document.head.appendChild(css);


  // ---------- 1) ปุ่มแชร์: เพิ่มสมาชิก / ลิงก์ให้คนนอกดู ----------
  function openShareMenu() {
    if (!isLoggedIn()) return renderAuthGate();
    const trip = currentTrip(); if (!trip) return;
    const manage = isTripOwner(trip);
    if (!manage) {
      return openModal('แชร์ทริป', '<p>เฉพาะหัวหน้าทริปที่เพิ่มสมาชิกหรือสร้างลิงก์ให้คนนอกดูได้ ติดต่อหัวหน้าทริปครับ</p>');
    }
    openModal('แชร์ทริป', `
      <button type="button" class="sh-opt" id="sh-invite"><span class="e">💌</span><span><div class="t">ลิงก์เชิญเพื่อนเข้าทริป</div><div class="d">ส่งทาง LINE ได้ เพื่อนกดแล้วเข้าทริปทันที ยังไม่มีบัญชีก็สมัครต่อได้เลย</div></span></button>
      <button type="button" class="sh-opt" id="sh-add"><span class="e">👥</span><span><div class="t">เพิ่มคนที่เคยร่วมทริป</div><div class="d">เลือกจากรายชื่อ เข้ามาเพิ่ม/แก้รายการได้ตามสิทธิ์</div></span></button>
      ${isTripOwner(trip) ? `<button type="button" class="sh-opt" id="sh-view"><span class="e">🔗</span><span><div class="t">ลิงก์ให้คนนอกดูตาราง${trip.share_token ? ' (เปิดอยู่)' : ''}</div><div class="d">ครอบครัว/เพื่อนดูตารางเที่ยวได้โดยไม่ต้องล็อกอิน ไม่เห็นบิล</div></span></button>` : ''}`);
    $('#sh-invite').onclick = () => openInviteModal();
    $('#sh-add').onclick = () => { closeModal(); window.TripApp.setTab('members'); setTimeout(() => window.TripApp.openMemberModal(), 50); };
    if ($('#sh-view')) $('#sh-view').onclick = () => window.TripApp.openShareView();
  }
  window.TripApp.openShareMenu = openShareMenu;

  // ---------- ลิงก์เชิญเข้าทริป ----------
  const inviteUrl = (tok) => location.origin + location.pathname + '?invite=' + tok;
  const INV_ACCESS = { member: 'สมาชิก (เพิ่ม/แก้รายการได้)', viewer: 'ดูอย่างเดียว' };

  function fmtExpire(ts) {
    try { return new Date(ts).toLocaleDateString('th-TH', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' }); } catch (_) { return ''; }
  }

  function openInviteModal() {
    const trip = currentTrip(); if (!trip) return;
    if (!isTripOwner(trip)) return toast('เฉพาะหัวหน้าทริปเท่านั้นที่สร้างลิงก์เชิญได้');
    const o = state.inviteOpt = state.inviteOpt || { access: 'member', days: 7 };
    openModal('💌 ลิงก์เชิญเพื่อนเข้าทริป', `
      <div class="field"><label>คนที่กดลิงก์จะได้สิทธิ์</label>
        <div class="sp-seg" id="inv-access">
          <button type="button" data-v="member" class="${o.access === 'member' ? 'on' : ''}">✏️ สมาชิก</button>
          <button type="button" data-v="viewer" class="${o.access === 'viewer' ? 'on' : ''}">👀 ดูอย่างเดียว</button>
        </div></div>
      <div class="field"><label>ลิงก์ใช้ได้นาน</label>
        <div class="sp-seg" id="inv-days">
          ${[1, 7, 30].map(d => `<button type="button" data-v="${d}" class="${o.days === d ? 'on' : ''}">${d} วัน</button>`).join('')}
        </div></div>
      <button type="button" class="btn btn-primary" id="inv-create" style="width:100%;">สร้างลิงก์เชิญ</button>
      <div id="inv-result"></div>
      <h4 style="margin:18px 0 8px;">ลิงก์ที่ยังใช้ได้</h4>
      <div id="inv-list" class="muted" style="font-size:.9rem;">กำลังโหลด...</div>`);
    $$('#inv-access button').forEach(b => b.onclick = () => { o.access = b.dataset.v; $$('#inv-access button').forEach(x => x.classList.toggle('on', x === b)); });
    $$('#inv-days button').forEach(b => b.onclick = () => { o.days = Number(b.dataset.v); $$('#inv-days button').forEach(x => x.classList.toggle('on', x === b)); });
    $('#inv-create').onclick = async () => {
      const btn = $('#inv-create'); btn.disabled = true;
      const { data, error } = await state.sb.rpc('create_trip_invite', { p_trip_id: trip.id, p_access: o.access, p_days: o.days, p_max_uses: null });
      btn.disabled = false;
      if (error) return toast('สร้างลิงก์ไม่สำเร็จ: ' + authErrorText(error));
      showInviteResult(trip, data);
      loadInviteList(trip);
    };
    loadInviteList(trip);
  }

  function inviteMessage(trip, url) {
    return `ชวนเข้าทริป "${trip.name}" บน TripBuddy 🧳\nกดลิงก์นี้เพื่อเข้าร่วม (ยังไม่มีบัญชีก็สมัครได้เลย)\n${url}`;
  }

  function showInviteResult(trip, inv) {
    const box = $('#inv-result'); if (!box || !inv) return;
    const url = inviteUrl(inv.token);
    box.innerHTML = `
      <div class="inv-box">
        <input class="input" id="inv-url" readonly value="${esc(url)}" onclick="this.select()" />
        <div class="hint">${esc(INV_ACCESS[inv.access] || '')} • หมดอายุ ${esc(fmtExpire(inv.expires_at))}</div>
        <div class="inv-actions">
          <button type="button" class="btn btn-primary btn-sm" id="inv-copy">📋 คัดลอกลิงก์</button>
          <a class="btn btn-glass btn-sm" target="_blank" rel="noopener" href="https://line.me/R/msg/text/?${encodeURIComponent(inviteMessage(trip, url))}">💬 ส่งทาง LINE</a>
          ${navigator.share ? '<button type="button" class="btn btn-glass btn-sm" id="inv-share">📤 แชร์</button>' : ''}
        </div>
      </div>`;
    $('#inv-copy').onclick = async () => {
      try { await navigator.clipboard.writeText(inviteMessage(trip, url)); toast('คัดลอกข้อความเชิญแล้ว วางในแชทได้เลย'); }
      catch (_) { $('#inv-url').select(); toast('กดค้างที่ลิงก์เพื่อคัดลอก'); }
    };
    if ($('#inv-share')) $('#inv-share').onclick = () => navigator.share({ title: 'ชวนเข้าทริป ' + trip.name, text: inviteMessage(trip, url).replace(url, '').trim(), url }).catch(() => {});
  }

  async function loadInviteList(trip) {
    const box = $('#inv-list'); if (!box) return;
    const { data, error } = await state.sb.from('trip_invites')
      .select('id, token, access, expires_at, uses, max_uses, revoked_at, created_at')
      .eq('trip_id', trip.id).is('revoked_at', null).gt('expires_at', new Date().toISOString())
      .order('created_at', { ascending: false });
    if (!$('#inv-list')) return;
    if (error) { box.textContent = 'โหลดลิงก์ไม่สำเร็จ'; return; }
    if (!data || !data.length) { box.textContent = 'ยังไม่มีลิงก์ที่ใช้ได้'; return; }
    box.className = '';
    box.innerHTML = data.map(v => `
      <div class="inv-row">
        <div><div style="font-weight:600;">${esc(INV_ACCESS[v.access] || v.access)}</div>
          <div class="hint">ใช้ไป ${v.uses} ครั้ง • หมดอายุ ${esc(fmtExpire(v.expires_at))}</div></div>
        <div style="display:flex;gap:6px;">
          <button type="button" class="btn btn-glass btn-sm" data-show="${esc(v.id)}">แสดง</button>
          <button type="button" class="btn btn-danger-soft btn-sm" data-revoke="${esc(v.id)}">ยกเลิก</button>
        </div>
      </div>`).join('');
    $$('#inv-list [data-show]').forEach(b => b.onclick = () => showInviteResult(trip, data.find(x => x.id === b.dataset.show)));
    $$('#inv-list [data-revoke]').forEach(b => b.onclick = async () => {
      if (!confirm('ยกเลิกลิงก์นี้? คนที่ยังไม่ได้กดจะเข้าทริปด้วยลิงก์นี้ไม่ได้อีก')) return;
      const { error: e2 } = await state.sb.rpc('revoke_trip_invite', { p_invite_id: b.dataset.revoke });
      if (e2) return toast('ยกเลิกไม่สำเร็จ: ' + authErrorText(e2));
      toast('ยกเลิกลิงก์แล้ว');
      const r = $('#inv-result'); if (r) r.innerHTML = '';
      loadInviteList(trip);
    });
  }
  window.TripApp.openInviteModal = openInviteModal;

  // ---------- 8) ส่งออกเมนูเดียว ----------
  window.TripApp.openExport = function () {
    openModal('📤 ส่งออก / พิมพ์สรุป', `
      <button type="button" class="sh-opt" onclick="window.TripApp.closeModal();window.TripApp.copyTripSummary()"><span class="e">📋</span><span><div class="t">คัดลอกสรุปทริป</div><div class="d">ข้อความสรุป วางในกลุ่ม LINE ได้</div></span></button>
      <button type="button" class="sh-opt" onclick="window.TripApp.closeModal();window.TripApp.printTripSummary()"><span class="e">🖨️</span><span><div class="t">พิมพ์ / บันทึก PDF</div><div class="d">หน้าสรุปพร้อมพิมพ์</div></span></button>
      <button type="button" class="sh-opt" onclick="window.TripApp.closeModal();window.TripApp.exportCsv()"><span class="e">📊</span><span><div class="t">ส่งออกบิล CSV (Excel)</div><div class="d">เปิดใน Excel / Google Sheets</div></span></button>`);
  };

  // ---------- 6) Admin: กดชื่อทริปในภาพรวมสมาชิก ----------
  window.TripApp.adminOpenTrip = async function (tripId) {
    closeModal();
    await switchTrip(tripId);
    window.TripApp.setTab('members');
  };
  const prevRefreshUserAdmin = window.refreshUserAdmin;
  window.refreshUserAdmin = async function () {
    await prevRefreshUserAdmin();
    $$('#user-admin-body [onclick*="adminManageTrips"]').forEach(b => {
      if (!b.closest('#ov-list')) b.remove(); // จัดทริปย้ายไปอยู่ในหน้า "ภาพรวมสมาชิกในทริป"
    });
  };

  // ---------- 2) ประเภท "ที่พัก" ในฟอร์มตารางเที่ยว → เมนูที่พัก ----------
  const prevItModal = window.openItineraryModal;
  function itModal(itemId = null, asIdea = false) {
    prevItModal(itemId, asIdea);
    if (itemId) return;
    const r = $('#it9-form input[name="kind"][value="stay"]');
    if (!r) return;
    const label = r.closest('label');
    label.addEventListener('click', (e) => {
      e.preventDefault();
      const d = $('#it9-form input[name="day_date"]')?.value || null;
      closeModal();
      window.TripApp.setTab('stays');
      setTimeout(() => window.TripApp.openStayModal(null, null, d), 50);
    }, true);
    const span = label.querySelector('span'); if (span) span.innerHTML = '🏨 ที่พัก →';
    label.title = 'ที่พักบันทึกที่เมนู "ที่พัก" แล้วจะแสดงเป็นแถบใต้หัววันในตารางเที่ยว';
  }
  window.openItineraryModal = itModal;
  window.TripApp.openItineraryModal = itModal;

  // ---------- 10) โหวตไอเดีย ----------
  window.TripApp.ideaVote = async function (id) {
    const { error } = await state.sb.rpc('toggle_idea_vote', { p_item_id: id });
    if (error) return toast('โหวตไม่สำเร็จ: ' + authErrorText(error));
    await loadTripDetails(state.currentTripId);
  };
  function decorateIdeas() {
    $$('#it-ideas .it-idea[data-id]').forEach(row => {
      if (row.querySelector('.idea-vote')) return;
      const i = state.itinerary.find(x => x.id === row.dataset.id); if (!i) return;
      const votes = Array.isArray(i.votes) ? i.votes : [];
      const mine = state.user && votes.includes(state.user.id);
      const btn = `<button type="button" class="btn btn-glass btn-sm idea-vote ${mine ? 'on' : ''}" ${state.offline ? 'disabled' : ''} onclick="window.TripApp.ideaVote('${i.id}')" title="${mine ? 'ยกเลิกโหวต' : 'โหวต'}">👍 ${votes.length}</button>`;
      let actions = row.lastElementChild;
      if (!actions || actions === row.firstElementChild) {
        row.insertAdjacentHTML('beforeend', `<div style="display:flex;gap:6px;flex-shrink:0;">${btn}</div>`);
      } else actions.insertAdjacentHTML('afterbegin', btn);
    });
  }

  // ---------- 4) ปุ่มเพิ่มรายจ่ายลอยบนมือถือ + ส่วนที่ซ้ำในหน้าต่าง ๆ ----------
  const fab = document.createElement('button');
  fab.type = 'button'; fab.className = 'tb-fab'; fab.textContent = '＋';
  // ปุ่ม ＋ ทำงานตามหน้าที่เปิดอยู่
  const FAB_ACT = {
    itinerary: ['เพิ่มกิจกรรม', () => window.TripApp.openItineraryModal()],
    expenses: ['เพิ่มบิล', () => window.TripApp.openExpenseModal()],
    stays: ['เพิ่มที่พัก', () => window.TripApp.openStayModal()]
  };
  function openAddChooser() {
    const items = [
      ['📅', 'กิจกรรม', 'เพิ่มลงตารางเที่ยว', () => window.TripApp.openItineraryModal()],
      ['🧾', 'ถ่าย / เพิ่มบิล', 'เก็บรูปบิลและค่าใช้จ่าย', () => window.TripApp.openExpenseModal()],
      ['🎒', 'ของที่ต้องเตรียม', 'เลือกจากรายการแนะนำ', () => window.TripApp.openChecklist()],
      ['🛏️', 'ที่พัก', 'จองแล้วหรือตัวเลือกที่สนใจ', () => { window.TripApp.setTab('stays'); setTimeout(() => window.TripApp.openStayModal(), 50); }]
    ];
    openModal('เพิ่มอะไรดี', `<div class="more-sheet">${items.map((it, i) =>
      `<button type="button" class="more-item" data-add="${i}"><span style="font-size:1.3rem;">${it[0]}</span><span>${it[1]}<small>${it[2]}</small></span></button>`).join('')}</div>`);
    document.querySelectorAll('#modal-body [data-add]').forEach(b => b.onclick = () => { closeModal(); setTimeout(items[+b.dataset.add][3], 30); });
  }
  fab.onclick = () => {
    if (!isLoggedIn()) return renderAuthGate();
    const act = FAB_ACT[state.activeTab];
    if (act) act[1](); else openAddChooser();
  };

  const prevRenderAll = window.renderAll;
  window.renderAll = function () {
    if (state.activeTab === 'history' && !currentTrip()) state.activeTab = 'overview';
    prevRenderAll();
    if (!document.body.contains(fab)) document.body.appendChild(fab);
    const act = FAB_ACT[state.activeTab];
    fab.title = act ? act[0] : 'เพิ่ม…'; fab.setAttribute('aria-label', fab.title);
    document.body.classList.toggle('has-trip', !!(isLoggedIn() && currentTrip()));
    const c = $('#tab-content');
    if (!c) return;
    if (state.activeTab === 'itinerary') decorateIdeas();
    // หน้าภาพรวม: ปุ่ม "+ เพิ่มสมาชิก" ซ้ำกับแชร์/หน้าสมาชิก
    if (state.activeTab === 'overview') c.querySelectorAll('.ov-hero [onclick*="openMemberModal"]').forEach(b => b.remove());
  };

  // ข้อความ error
  const prevErr = window.authErrorText;
  window.authErrorText = function (err) {
    const raw = String(err?.message || err || '');
    if (/join_trip_by_code|permission denied for function join/i.test(raw) || raw.includes('join_by_code_disabled')) return 'ปิดการเข้าร่วมด้วยรหัสแล้ว ขอลิงก์เชิญจากหัวหน้าทริป';
    return prevErr(err);
  };

  // ---------- โควตาทริป: 20 → กดขยายเองเป็น 40 → เกิน 40 ส่งคำขอในระบบให้ผู้ดูแลระบบอนุมัติ ----------
  async function myQuota() {
    try {
      const { data, error } = await state.sb.rpc('get_my_trip_quota');
      if (!error && data) return data;
    } catch (_) { /* ignore */ }
    return { quota: 20, count: state.trips.filter(t => t.created_by === state.user?.id).length, pending: false, self_max: 40 };
  }
  function contactHtml() {
    const c = String(state.adminContact || '').trim();
    return c ? `<div class="quota-contact">📞 ติดต่อผู้ดูแลระบบ: <strong>${esc(c)}</strong></div>` : '';
  }
  window.tbTripQuotaNotice = async function (kind, q) {
    q = q || await myQuota();
    const full = kind === 'full';
    const canExpand = q.quota < (q.self_max || 40);
    const head = full
      ? `<p style="margin:0 0 10px;">บัญชีของคุณสร้างทริปครบ <strong>${q.count}/${q.quota} ทริป</strong> แล้ว</p>`
      : `<p style="margin:0 0 10px;">ทริปนี้เป็น<strong>ทริปที่ ${q.count}</strong> ครบจำนวนที่สร้างได้ (${q.quota} ทริป) แล้ว</p>`;
    let action;
    if (canExpand) {
      action = `<p style="margin:0 0 12px;">กดขยายเพื่อสร้างได้อีก <strong>20 ทริป</strong> (รวมเป็น ${q.self_max || 40} ทริป) ได้ทันที</p>
        <div class="quota-actions"><button type="button" class="btn btn-glass" onclick="window.TripApp.closeModal()">ไว้ทีหลัง</button>
        <button type="button" class="btn btn-primary" id="quota-expand">➕ ขยายเพิ่มอีก 20 ทริป</button></div>`;
    } else if (q.pending) {
      action = `<div class="quota-contact">⏳ ส่งคำขอเพิ่มทริปไว้แล้ว รอผู้ดูแลระบบอนุมัติ</div>
        <div class="quota-actions"><button type="button" class="btn btn-primary" onclick="window.TripApp.closeModal()">เข้าใจแล้ว</button></div>`;
    } else {
      action = `<p style="margin:0 0 12px;">ขยายเองครบแล้ว ถ้าต้องการสร้างเพิ่ม กดส่งคำขอถึงผู้ดูแลระบบ (อนุมัติครั้งละ 20 ทริป) หรือลบทริปเก่าที่ไม่ใช้แล้ว</p>
        <div class="field" style="margin-bottom:4px;"><label>เหตุผล (ไม่บังคับ)</label>
          <input class="input" id="quota-note" maxlength="300" placeholder="เช่น ใช้วางแผนทริปให้ลูกค้า" /></div>
        <div class="quota-actions"><button type="button" class="btn btn-glass" onclick="window.TripApp.closeModal()">ไว้ทีหลัง</button>
        <button type="button" class="btn btn-primary" id="quota-request">📨 ส่งคำขอเพิ่มทริป</button></div>`;
    }
    openModal(full ? '⛔ สร้างทริปครบจำนวนแล้ว' : '🎉 สร้างทริปสำเร็จ', head + action);
    const ex = $('#quota-expand');
    if (ex) ex.onclick = async () => {
      ex.disabled = true;
      const { error } = await state.sb.rpc('expand_my_trip_quota');
      if (error) { ex.disabled = false; return toast('ขยายไม่สำเร็จ: ' + authErrorText(error)); }
      closeModal();
      toast('ขยายแล้ว สร้างทริปได้ถึง 40 ทริป 🎉');
    };
    const rq = $('#quota-request');
    if (rq) rq.onclick = async () => {
      rq.disabled = true;
      const note = String($('#quota-note')?.value || '').trim();
      const { error } = await state.sb.rpc('request_trip_quota', { p_note: note });
      if (error && !String(error.message || '').includes('quota_request_pending')) { rq.disabled = false; return toast('ส่งคำขอไม่สำเร็จ: ' + authErrorText(error)); }
      openModal('📨 ส่งคำขอแล้ว', `<p>ส่งคำขอเพิ่มทริปถึงผู้ดูแลระบบแล้ว เมื่ออนุมัติแล้วจะสร้างทริปเพิ่มได้อีก 20 ทริปทันที</p>
        <div class="quota-actions"><button type="button" class="btn btn-primary" onclick="window.TripApp.closeModal()">เข้าใจแล้ว</button></div>`);
    };
  };
  window.tbTripQuotaCheck = async function (justCreated) {
    const q = await myQuota();
    if (justCreated && q.count >= q.quota) window.tbTripQuotaNotice('last', q);
    return q;
  };
  const prevOpenTrip = window.openTripModal;
  const openTripGuarded = async function (tripId = null) {
    if (!tripId && state.user && !state.offline) {
      const q = await myQuota();
      if (q.count >= q.quota) return window.tbTripQuotaNotice('full', q);
    }
    return prevOpenTrip(tripId);
  };
  window.openTripModal = openTripGuarded;
  if (window.TripApp) window.TripApp.openTripModal = openTripGuarded;

  // ผู้ดูแลระบบ: คำขอเพิ่มทริป (ในหน้าตั้งค่าระบบ)
  const prevRefreshAdmin2 = window.refreshUserAdmin;
  window.refreshUserAdmin = async function () {
    await prevRefreshAdmin2();
    const body = $('#user-admin-body');
    if (!body || $('#quota-req-box')) return;
    const { data, error } = await state.sb.rpc('admin_list_quota_requests');
    if (error) return;
    const rows = data || [];
    const box = document.createElement('div');
    box.id = 'quota-req-box';
    box.className = 'auth-admin-signup';
    box.style.flexDirection = 'column'; box.style.alignItems = 'stretch';
    box.innerHTML = `<div style="font-weight:700;">คำขอเพิ่มจำนวนทริป (${rows.length})</div>
      ${rows.length ? rows.map(r => `<div class="acc-row"><div><div class="acc-v">${esc(r.display_name)} <span class="hint">@${esc(r.username)}</span></div>
        <div class="hint">สร้างแล้ว ${r.trip_count}/${r.quota_at} ทริป • ${fmtDateTime(r.created_at)}</div>${r.note ? `<div class="hint">เหตุผล: ${esc(r.note)}</div>` : ''}</div>
        <div style="display:flex;gap:6px;"><button type="button" class="btn btn-glass btn-sm" data-qr="${esc(r.id)}" data-ok="0">ปฏิเสธ</button>
        <button type="button" class="btn btn-primary btn-sm" data-qr="${esc(r.id)}" data-ok="1">อนุมัติ +20</button></div></div>`).join('') : '<div class="hint">ยังไม่มีคำขอ</div>'}`;
    const anchor = $('#admin-contact-form');
    if (anchor) anchor.insertAdjacentElement('afterend', box); else body.appendChild(box);
    box.querySelectorAll('[data-qr]').forEach(b => b.onclick = async () => {
      b.disabled = true;
      const { error: e2 } = await state.sb.rpc('admin_decide_quota_request', { p_id: b.dataset.qr, p_approve: b.dataset.ok === '1' });
      if (e2) { b.disabled = false; return toast('บันทึกไม่สำเร็จ: ' + authErrorText(e2)); }
      toast(b.dataset.ok === '1' ? 'อนุมัติแล้ว (+20 ทริป)' : 'ปฏิเสธคำขอแล้ว');
      box.remove(); window.refreshUserAdmin();
    });
  };
  // ผู้ดูแลระบบ: แจ้งจำนวนคำขอที่รออนุมัติ ที่ปุ่ม "ตั้งค่าระบบ"
  let quotaBadgeUser = null;
  async function syncQuotaBadge() {
    if (!state.sb || !state.user || !isAdmin()) return;
    const btn = $('#btn-admin-users'); if (!btn) return;
    const { data, error } = await state.sb.rpc('admin_list_quota_requests');
    if (error) return;
    const n = (data || []).length;
    btn.textContent = '⚙️ ตั้งค่าระบบ' + (n ? ` (${n})` : '');
    if (n && quotaBadgeUser !== state.user.id) toast(`มีคำขอเพิ่มทริปรออนุมัติ ${n} รายการ (ดูที่ ⚙️ ตั้งค่าระบบ)`);
    quotaBadgeUser = state.user.id;
  }
  setInterval(() => { if (state.user && isAdmin() && quotaBadgeUser !== state.user.id) syncQuotaBadge(); }, 3000);
  const prevRefreshAdmin3 = window.refreshUserAdmin;
  window.refreshUserAdmin = async function () { await prevRefreshAdmin3(); syncQuotaBadge(); };
})();
