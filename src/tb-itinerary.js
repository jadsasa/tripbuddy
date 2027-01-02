// TripBuddy — ตารางเที่ยว (ประเภท แผนที่ ลิงก์/เลขจอง/ไฟล์แนบ ติ๊กทำแล้ว ไอเดีย)
'use strict';
// ===================== ตารางเที่ยวแบบใหม่ (ประเภท, แผนที่, ลิงก์/เลขจอง/ไฟล์แนบ, ติ๊กทำแล้ว, ย้ายวัน, คัดลอก, ไอเดีย, ตอนนี้/ถัดไป) + โหมดไม่หารเงินระดับทริป + บิล "เจ้าภาพ / จ่ายเอง ไม่หาร" =====================
(function () {
  const KINDS = {
    travel: { e: '🚗', n: 'เดินทาง', c: '#3b82f6' },
    stay: { e: '🏨', n: 'ที่พัก', c: '#8b5cf6' },
    food: { e: '🍜', n: 'กิน', c: '#f59e0b' },
    sight: { e: '📸', n: 'เที่ยวชม', c: '#10b981' },
    shop: { e: '🛍️', n: 'ช้อป', c: '#ec4899' },
    activity: { e: '🎯', n: 'กิจกรรม', c: '#06b6d4' },
    other: { e: '📌', n: 'อื่นๆ', c: '#94a3b8' }
  };
  const kindOf = (k) => KINDS[k] || KINDS.other;
  const viewer = TBU.isViewer;
  const splitOn = (trip = currentTrip()) => !trip || trip.split_enabled !== false;
  const { pad, localDate } = TBU;
  const nowHM = () => { const d = new Date(); return `${pad(d.getHours())}:${pad(d.getMinutes())}`; };
  const mapsSearch = (q) => 'https://www.google.com/maps/search/?api=1&query=' + encodeURIComponent(q);
  const mapsDir = (q) => 'https://www.google.com/maps/dir/?api=1&destination=' + encodeURIComponent(q);
  const safeUrl = (u) => (/^https?:\/\//i.test(u || '') ? u : '');
  const sortKey = (i) => `${i.day_date || ''} ${i.time_start || '99:99'}`;

  // ---------- เพิ่มฟิลด์ลงคำสั่งบันทึกเดิม (insert/update) ชั่วคราว ----------
  function patchFrom() {
    if (!state.sb || state.sb.__tbPatched) return;
    const of = state.sb.from.bind(state.sb);
    state.sb.from = (t) => {
      const q = of(t);
      const ex = state._extra && state._extra[t];
      if (ex) {
        const oi = q.insert, ou = q.update;
        q.insert = function (p, ...r) { return oi.call(this, Array.isArray(p) ? p.map(x => ({ ...x, ...ex })) : { ...p, ...ex }, ...r); };
        q.update = function (p, ...r) { return ou.call(this, { ...p, ...ex }, ...r); };
      }
      return q;
    };
    state.sb.__tbPatched = true;
  }
  async function withExtra(table, extra, fn) {
    patchFrom();
    state._extra = { ...(state._extra || {}), [table]: extra };
    try { return await fn(); } finally { if (state._extra) delete state._extra[table]; }
  }

  // ---------- สไตล์ ----------
  const css = document.createElement('style');
  css.textContent = `
    .it-head-actions { display:flex; gap:8px; flex-wrap:wrap; }
    .it-day { margin-bottom: 18px; }
    .it-day-head { display:flex; align-items:center; gap:10px; margin: 6px 0 10px; }
    .it-day-badge { font-weight:700; padding:5px 12px; border-radius:999px; background:rgba(var(--accent-rgb),.12); color: var(--accent-text); font-size:.86rem; }
    .it-day-badge.today { background: var(--accent-primary); color:#fff; }
    .it-day-count { font-size:.8rem; color:var(--text-muted); }
    .it-card { display:grid; grid-template-columns: auto 1fr auto; gap: 12px; align-items:flex-start; padding: 12px 14px; border-radius: 18px; background: rgba(var(--surface-rgb),.62); border: 1px solid var(--glass-border); margin-bottom: 8px; border-left: 4px solid var(--k, #94a3b8); }
    .it-card.done { opacity:.6; }
    .it-card.done .it-title { text-decoration: line-through; }
    .it-time { font-size:.8rem; font-weight:700; color: var(--text-secondary); min-width: 54px; padding-top: 2px; }
    .it-kind { display:inline-flex; align-items:center; gap:4px; font-size:.72rem; font-weight:700; padding:2px 8px; border-radius:999px; background: color-mix(in srgb, var(--k) 15%, white); color: var(--k); margin-bottom: 3px; }
    .it-title { font-weight:700; font-size:1rem; }
    .it-loc { display:flex; gap:8px; align-items:center; flex-wrap:wrap; font-size:.85rem; margin-top:3px; }
    .it-loc a { color: var(--accent-text); font-weight:600; text-decoration:none; }
    .it-loc a:hover { text-decoration: underline; }
    .it-chips { display:flex; gap:6px; flex-wrap:wrap; margin-top:6px; }
    .it-chip { display:inline-flex; align-items:center; gap:4px; font-size:.76rem; padding:3px 9px; border-radius:999px; background: rgba(var(--surface-rgb),.85); border:1px solid rgba(var(--accent-rgb),.18); color: var(--text-primary); cursor:pointer; text-decoration:none; font-family:inherit; }
    .it-chip:hover { background:var(--surface-tint); }
    .it-notes { font-size:.82rem; color: var(--text-secondary); margin-top:5px; white-space: pre-wrap; }
    .it-right { display:flex; gap:6px; align-items:center; }
    .it-check { width: 30px; height: 30px; border-radius: 10px; border: 2px solid rgba(var(--accent-rgb),.35); background:var(--surface-solid); cursor:pointer; display:grid; place-items:center; font-size: .95rem; color:#fff; }
    .it-check.on { background:#10b981; border-color:#10b981; }
    .it-ideas { margin-top: 16px; }
    .it-idea { display:flex; justify-content:space-between; gap:10px; align-items:center; padding:10px 12px; border-radius:14px; background: rgba(var(--surface-rgb),.55); border:1px dashed rgba(var(--accent-rgb),.3); margin-bottom:8px; }
    .kind-pick { display:flex; flex-wrap:wrap; gap:6px; }
    .kind-pick label { cursor:pointer; }
    .kind-pick input { display:none; }
    .kind-pick span { display:inline-flex; gap:4px; align-items:center; padding:6px 11px; border-radius:999px; border:1.5px solid rgba(var(--accent-rgb),.18); background:var(--surface-solid); font-size:.84rem; }
    .kind-pick input:checked + span { border-color: var(--accent-primary); background:var(--surface-tint); font-weight:700; }
    .att-list { display:flex; flex-wrap:wrap; gap:6px; margin-top:6px; }
    .it-empty-day { font-size:.84rem; color: var(--text-muted); padding: 2px 4px 6px; }
    .it-empty-day a { color: var(--accent-text); font-weight:600; text-decoration:none; }
    @media (max-width: 600px) {
      .it-card { grid-template-columns: 44px 1fr auto; gap: 8px; padding: 9px 10px; border-radius: 14px; margin-bottom: 6px; }
      .it-time { min-width: 0; font-size: .78rem; }
      .it-kind { font-size: .68rem; padding: 1px 6px; margin-bottom: 1px; }
      .it-title { font-size: .95rem; line-height: 1.45; }
      .it-loc { font-size: .8rem; gap: 6px; margin-top: 2px; }
      .it-loc a.it-nav-txt { font-size: 0; }
      .it-loc a.it-nav-txt::before { content: '🧭'; font-size: .95rem; }
      .it-loc a:first-child { overflow: hidden; text-overflow: ellipsis; white-space: nowrap; max-width: 100%; }
      .it-chips { margin-top: 4px; }
      .it-check { width: 26px; height: 26px; border-radius: 8px; }
    }
    .nn-card { margin-bottom:16px; }
    .nn-row { display:grid; grid-template-columns: 56px 1fr auto; gap:10px; align-items:center; padding:9px 10px; border-radius:14px; }
    .nn-row.now { background: rgba(16,185,129,.12); }
    .nn-row.next { background: rgba(var(--accent-rgb),.08); }
    .nn-row.done { opacity:.5; }
    .nn-row.done .nn-title { text-decoration: line-through; }
    .nn-tag { font-size:.68rem; font-weight:800; padding:2px 7px; border-radius:999px; margin-right:6px; }
    .nn-tag.now { background:#10b981; color:#fff; }
    .nn-tag.next { background: var(--accent-primary); color:#fff; }
    .nn-time { font-weight:700; font-size:.82rem; color: var(--text-secondary); }
    .nn-title { font-weight:600; }
    .nn-sub { font-size:.78rem; color: var(--text-muted); }
    .treat-tag { display:inline-flex; gap:3px; align-items:center; font-size:.72rem; font-weight:700; padding:2px 8px; border-radius:999px; background: rgba(var(--accent2-rgb),.12); color:var(--accent2-text); }
    .treat-box { display:flex; gap:10px; align-items:center; padding:10px 12px; border-radius:14px; background: rgba(var(--accent2-rgb),.07); border:1px dashed rgba(var(--accent2-rgb),.35); cursor:pointer; }
    body.no-split [data-tab="split"] { display:none !important; }
    .it9-when input { min-width: 0; }
    .sp-seg { display:flex; gap:4px; padding:4px; border-radius:14px; background:rgba(var(--accent-rgb),.08); margin-bottom:10px; }
    .sp-seg button { flex:1; border:none; background:transparent; padding:9px 6px; border-radius:11px; font-family:inherit; font-size:.86rem; font-weight:600; color:var(--text-secondary); cursor:pointer; }
    .sp-seg button.on { background:var(--surface-solid); color: var(--accent-text); box-shadow:0 2px 8px rgba(var(--shadow-rgb),.12); }
    .sp-list { display:flex; flex-direction:column; gap:6px; }
    .sp-row { display:flex; align-items:center; justify-content:space-between; gap:10px; padding:6px 8px 6px 10px; border-radius:12px; border:1.5px solid rgba(var(--accent-rgb),.12); background:rgba(var(--surface-rgb),.55); }
    .sp-row.on { border-color: rgba(var(--accent-rgb),.4); background:var(--surface-solid); }
    .sp-who { display:flex; align-items:center; gap:8px; cursor:pointer; font-weight:600; flex:1; min-width:0; }
    .sp-who input { width:18px; height:18px; accent-color: var(--accent-primary); }
    .sp-amt { max-width:130px; text-align:right; padding:7px 10px !important; }
    .sp-share { font-weight:700; color: var(--accent-text); padding-right:6px; }
    .sp-foot { margin-top:8px; display:flex; flex-direction:column; gap:6px; align-items:flex-start; }
    .sp-note { font-size:.86rem; padding:8px 12px; border-radius:12px; background:rgba(var(--accent-rgb),.07); width:100%; box-sizing:border-box; }
    .sp-note.ok { background:rgba(16,185,129,.12); color:var(--ok-text); }
    .sp-note.warn { background:rgba(245,158,11,.14); color:var(--warn-text); }
    .bill-pick { display:flex; gap:8px; align-items:center; flex-wrap:wrap; flex:1; }
    .it-main { position: relative; z-index: 5; }
    .nn-row a.btn, .it-chip { text-decoration: none; }
    .it-card .tb-menu { min-width: 190px; }
    @media (max-width: 680px) {
      .it-idea { flex-direction: column; align-items: stretch; }
      .it-idea > div:last-child { justify-content: flex-end; }
      .it-card { grid-template-columns: 46px 1fr auto; gap: 8px; padding: 9px 10px; border-radius: 14px; margin-bottom: 6px; }
      .it-time { min-width: 0; font-size: .78rem; padding-top: 1px; }
      .it-time span { font-size: .7rem; }
      .it-right { flex-direction: column; gap: 4px; }
    }
  `;
  document.head.appendChild(css);

  // ---------- ตอนนี้ / ถัดไป (ใช้ในหน้าภาพรวม) ----------
  window.tbNowNextHtml = function (trip) {
    const items = state.itinerary.filter(i => !i.is_idea && !i._stay).sort((a, b) => sortKey(a).localeCompare(sortKey(b)));
    const today = localDate();
    const stayToday = typeof window.tbStayStrip === 'function' ? window.tbStayStrip(today, { compact: true }) : '';
    if (!items.length && !stayToday) return '';
    const todays = items.filter(i => i.day_date === today);
    const row = (i, tag, showDate) => {
      const k = kindOf(i.kind);
      return `<div class="nn-row ${tag || ''} ${i.done ? 'done' : ''}">
        <div class="nn-time">${esc(i.time_start || '--:--')}</div>
        <div style="min-width:0;">
          <div class="nn-title">${tag === 'now' ? '<span class="nn-tag now">ตอนนี้</span>' : tag === 'next' ? '<span class="nn-tag next">ถัดไป</span>' : ''}${k.e} ${esc(i.activity)}</div>
          <div class="nn-sub">${showDate ? esc(fmtDate(i.day_date)) + ' • ' : ''}${esc(i.location || '')}</div>
        </div>
        ${i.location ? `<a class="btn btn-glass btn-sm" href="${esc(mapsDir(i.location))}" target="_blank" rel="noopener">นำทาง</a>` : '<span></span>'}
      </div>`;
    };
    let title, body;
    if (todays.length) {
      const t = nowHM();
      const open = todays.filter(i => !i.done);
      const cur = [...open].reverse().find(i => i.time_start && i.time_start <= t && (!i.time_end || i.time_end > t));
      const nxt = open.find(i => i !== cur && (!i.time_start || i.time_start > t));
      title = `วันนี้ (${todays.length} กิจกรรม)`;
      body = stayToday + todays.map(i => row(i, i === cur ? 'now' : i === nxt ? 'next' : '', false)).join('');
    } else if (stayToday) {
      title = 'วันนี้'; body = stayToday;
    } else {
      const up = items.filter(i => i.day_date > today && !i.done).slice(0, 3);
      if (!up.length) return '';
      title = 'กิจกรรมถัดไป';
      body = up.map((i, n) => row(i, n === 0 ? 'next' : '', true)).join('');
    }
    return `<div class="card glass nn-card">
      <div class="section-header">
        <div class="section-title">${window.iconHtml('calendar')} ${title}</div>
        <button class="btn btn-glass btn-sm" onclick="window.TripApp.setTab('itinerary')">ดูตารางเที่ยว</button>
      </div>${body}</div>`;
  };

  // ---------- หน้าตารางเที่ยว ----------
  function attChips(list) {
    return (Array.isArray(list) ? list : []).map((a, n) => `<button type="button" class="it-chip" data-att="${esc(a.v)}" onclick="window.TripApp.openAttachment(this.dataset.att)">${a.type === 'pdf' ? '📄' : '🖼️'} ${esc(a.name || 'ไฟล์ ' + (n + 1))}</button>`).join('');
  }

  function itemCard(i) {
    const k = kindOf(i.kind);
    const canWrite = !viewer();
    const link = safeUrl(i.link_url);
    return `<div class="it-card ${i.done ? 'done' : ''}" style="--k:${k.c}">
      <div class="it-time">${esc(i.time_start || '--:--')}${i.time_end ? '<br><span style="font-weight:500;color:var(--text-muted);">ถึง ' + esc(i.time_end) + '</span>' : ''}</div>
      <div style="min-width:0;">
        <span class="it-kind">${k.e} ${k.n}</span>
        <div class="it-title">${esc(i.activity)}</div>
        ${i.location ? `<div class="it-loc">📍 <a href="${esc(mapsSearch(i.location))}" target="_blank" rel="noopener" title="เปิดใน Google Maps">${esc(i.location)}</a>
          <a class="it-nav-txt" href="${esc(mapsDir(i.location))}" target="_blank" rel="noopener">🧭 นำทาง</a></div>` : ''}
        ${(i.booking_ref || link || (i.attachments || []).length) ? `<div class="it-chips">
          ${i.booking_ref ? `<button type="button" class="it-chip" data-ref="${esc(i.booking_ref)}" onclick="window.TripApp.copyText(this.dataset.ref)" title="กดเพื่อคัดลอก">🎫 ${esc(i.booking_ref)}</button>` : ''}
          ${link ? `<a class="it-chip" href="${esc(link)}" target="_blank" rel="noopener">🔗 เปิดลิงก์</a>` : ''}
          ${attChips(i.attachments)}
        </div>` : ''}
        ${i.notes ? `<div class="it-notes">${esc(i.notes)}</div>` : ''}
      </div>
      <div class="it-right">
        ${i._stay ? `<button type="button" class="btn btn-glass btn-sm" onclick="window.TripApp.openStay('${i._stay}')">🏨 ดูที่พัก</button>` : canWrite ? `<button type="button" class="it-check ${i.done ? 'on' : ''}" title="${i.done ? 'ยกเลิกทำแล้ว' : 'ทำแล้ว'}" onclick="window.TripApp.toggleDone('${i.id}')">${i.done ? '✓' : ''}</button>
        <div class="tb-dd">
          <button type="button" class="btn btn-glass btn-sm ov-more-btn" data-menu-toggle onclick="window.TripApp.itMenu('${i.id}')" title="ตัวเลือก">⋯</button>
          <div class="tb-menu" id="itm-${i.id}">
            <button type="button" class="tb-menu-item" onclick="window.TripApp.openItineraryModal('${i.id}')">แก้ไข</button>
            <button type="button" class="tb-menu-item" onclick="window.TripApp.moveItinerary('${i.id}')">ย้ายวัน / เวลา</button>
            <button type="button" class="tb-menu-item" onclick="window.TripApp.duplicateItinerary('${i.id}')">คัดลอกกิจกรรม</button>
            <button type="button" class="tb-menu-item" onclick="window.TripApp.toIdea('${i.id}')">ย้ายไปเป็นไอเดีย</button>
            ${canEditRow(i) ? `<button type="button" class="tb-menu-item danger" onclick="window.TripApp.deleteItinerary('${i.id}')">ลบ</button>` : ''}
          </div>
        </div>` : ''}
      </div>
    </div>`;
  }

  window.renderItinerary = function (container) {
    const trip = currentTrip();
    const plans = state.itinerary.filter(i => !i.is_idea && !i._stay).sort((a, b) => sortKey(a).localeCompare(sortKey(b)));
    const ideas = state.itinerary.filter(i => i.is_idea).sort((a, b) => (b.votes || []).length - (a.votes || []).length);
    const groups = {};
    plans.forEach(i => { (groups[i.day_date] = groups[i.day_date] || []).push(i); });
    const stayDays = typeof window.tbStayDays === 'function' ? window.tbStayDays() : [];
    const dates = [...new Set([...Object.keys(groups), ...stayDays])].filter(Boolean).sort();
    stayDays.forEach(d => { groups[d] = groups[d] || []; });
    const today = localDate();
    const start = trip?.start_date ? new Date(trip.start_date + 'T00:00:00') : null;
    const dayNo = (d) => start ? Math.round((new Date(d + 'T00:00:00') - start) / 86400000) + 1 : null;
    const canWrite = !viewer();

    container.innerHTML = `
      <div class="card glass it-main">
        <div class="section-header">
          <div class="section-title">${window.iconHtml('calendar')} ตารางเที่ยว</div>
          ${canWrite ? `<div class="it-head-actions">
            <button class="btn btn-glass btn-sm" onclick="window.TripApp.openItineraryModal(null, true)">💡 เพิ่มไอเดีย</button>
            <button class="btn btn-primary btn-sm" onclick="window.TripApp.openItineraryModal()">+ เพิ่มกิจกรรม</button>
          </div>` : ''}
        </div>
        ${dates.length === 0 ? `<div class="empty-state">${window.iconHtml('calendar')}<p>ยังไม่มีกิจกรรมในตาราง กด "+ เพิ่มกิจกรรม" หรือเก็บที่อยากไปไว้เป็น "ไอเดีย" ก่อนก็ได้</p></div>`
          : dates.map(d => {
            const n = dayNo(d);
            const doneN = groups[d].filter(i => i.done).length;
            return `<div class="it-day" data-day="${esc(d)}">
              <div class="it-day-head">
                <span class="it-day-badge ${d === today ? 'today' : ''}">${d === today ? 'วันนี้ • ' : ''}${n && n > 0 ? 'วันที่ ' + n + ' • ' : ''}${esc(fmtDate(d))}</span>
                ${groups[d].length ? `<span class="it-day-count">${groups[d].length} กิจกรรม${doneN ? ` • ทำแล้ว ${doneN}` : ''}</span>` : ''}
              </div>
              ${typeof window.tbStayStrip === 'function' ? window.tbStayStrip(d) : ''}
              ${groups[d].length ? groups[d].map(itemCard).join('') : `<div class="it-empty-day">ยังไม่มีกิจกรรม${canWrite ? ` • <a href="#" onclick="event.preventDefault();state._itDefaultDate='${esc(d)}';window.TripApp.openItineraryModal();">+ เพิ่ม</a>` : ''}</div>`}
            </div>`;
          }).join('')}
      </div>

      <div class="card glass it-ideas" id="it-ideas">
        <div class="section-header">
          <div class="section-title">💡 ไอเดียรอจัดลงวัน (${ideas.length})</div>
        </div>
        ${ideas.length === 0 ? '<div class="ov-empty">ยังไม่มีไอเดีย สมาชิกทุกคนเสนอที่อยากไป/อยากกินได้ แล้วค่อยจัดลงวันทีหลัง</div>'
          : ideas.map(i => {
            const k = kindOf(i.kind);
            return `<div class="it-idea" data-id="${esc(i.id)}">
              <div style="min-width:0;">
                <div style="font-weight:700;">${k.e} ${esc(i.activity)}</div>
                <div style="font-size:.8rem;color:var(--text-muted);">${i.location ? `📍 <a href="${esc(mapsSearch(i.location))}" target="_blank" rel="noopener" style="color: var(--accent-text);">${esc(i.location)}</a> • ` : ''}เสนอโดย ${esc(i.updated_by || 'สมาชิก')}</div>
              </div>
              ${canWrite ? `<div style="display:flex;gap:6px;flex-shrink:0;">
                <button class="btn btn-primary btn-sm" onclick="window.TripApp.scheduleIdea('${i.id}')">จัดลงวัน</button>
                <button class="btn btn-glass btn-sm" onclick="window.TripApp.openItineraryModal('${i.id}')">แก้ไข</button>
                ${canEditRow(i) ? `<button class="btn btn-danger-soft btn-sm" onclick="window.TripApp.deleteItinerary('${i.id}')">ลบ</button>` : ''}
              </div>` : ''}
            </div>`;
          }).join('')}
      </div>`;
  };

  // ---------- ฟอร์มกิจกรรม ----------
  async function uploadAttachment(file) {
    const isPdf = file.type === 'application/pdf' || /\.pdf$/i.test(file.name);
    if (isPdf) {
      if (file.size > 5 * 1024 * 1024) { toast('ไฟล์ PDF ต้องไม่เกิน 5 MB'); return null; }
      const path = `${state.currentTripId}/itinerary/${Date.now()}-${Math.random().toString(36).slice(2, 8)}.pdf`;
      const { error } = await state.sb.storage.from('trip-assets').upload(path, file, { contentType: 'application/pdf', upsert: false });
      if (error) { toast('อัปโหลดไฟล์ไม่สำเร็จ: ' + authErrorText(error)); return null; }
      return { v: 'sb:' + path, name: file.name.slice(0, 60), type: 'pdf' };
    }
    if (!/^image\//.test(file.type)) { toast('แนบได้เฉพาะรูปภาพหรือ PDF'); return null; }
    const v = await uploadImageAsset(file, 'itinerary');
    if (!v || !v.startsWith('sb:')) return null;
    return { v, name: file.name.slice(0, 60), type: 'image' };
  }

  function openItineraryModalV9(itemId = null, asIdea = false) {
    if (viewer()) return toast('คุณเป็น "ผู้ดูอย่างเดียว" ในทริปนี้ แก้ไขไม่ได้');
    const trip = currentTrip();
    if (!trip) return;
    const item = itemId ? state.itinerary.find(x => x.id === itemId) : null;
    const idea = item ? !!item.is_idea : !!asIdea;
    const defDate = item?.day_date || state._itDefaultDate || trip.start_date || localDate();
    let atts = Array.isArray(item?.attachments) ? [...item.attachments] : [];
    const kind = item?.kind || 'sight';

    openModal(item ? (idea ? 'แก้ไขไอเดีย' : 'แก้ไขกิจกรรม') : (idea ? 'เพิ่มไอเดียที่อยากไป' : 'เพิ่มกิจกรรมในตาราง'), `
      <form id="it9-form" class="form-grid">
        <div class="field form-full">
          <label>ประเภท</label>
          <div class="kind-pick">${Object.entries(KINDS).map(([key, k]) => `<label><input type="radio" name="kind" value="${key}" ${key === kind ? 'checked' : ''}/><span>${k.e} ${k.n}</span></label>`).join('')}</div>
        </div>
        <div class="field form-full">
          <label>ชื่อกิจกรรม / สถานที่ที่จะไป *</label>
          <input class="input" name="activity" required value="${esc(item?.activity || '')}" placeholder="เช่น ไหว้พระวัดภูมินทร์, ข้าวซอยร้านดัง" />
        </div>
        <div class="field form-full">
          <label style="display:flex;gap:8px;align-items:center;cursor:pointer;"><input type="checkbox" name="is_idea" ${idea ? 'checked' : ''}/> เก็บเป็นไอเดีย (ยังไม่กำหนดวัน)</label>
        </div>
        <div class="field it9-when">
          <label>วันที่ *</label>
          <input class="input" type="date" name="day_date" value="${esc(defDate)}" />
        </div>
        <div class="field it9-when">
          <label>เวลาเริ่ม - สิ้นสุด</label>
          <div style="display:flex;gap:6px;">
            <input class="input" type="time" name="time_start" value="${esc(item?.time_start || (item ? '' : '09:00'))}" />
            <input class="input" type="time" name="time_end" value="${esc(item?.time_end || '')}" />
          </div>
        </div>
        <div class="field form-full">
          <label>สถานที่ (ใช้เปิด Google Maps)</label>
          <input class="input" name="location" value="${esc(item?.location || '')}" placeholder="เช่น วัดภูมินทร์ น่าน" />
        </div>
        <div class="field">
          <label>เลขการจอง / ตั๋ว</label>
          <input class="input" name="booking_ref" value="${esc(item?.booking_ref || '')}" placeholder="เช่น ABC123" />
        </div>
        <div class="field">
          <label>ลิงก์ (เว็บจอง, รีวิว ฯลฯ)</label>
          <input class="input" name="link_url" type="url" value="${esc(item?.link_url || '')}" placeholder="https://..." />
        </div>
        <div class="field form-full">
          <label>ไฟล์แนบ (รูปตั๋ว, ใบจอง PDF • สูงสุด 10 ไฟล์)</label>
          <input class="input" type="file" id="it9-files" accept="image/*,application/pdf" multiple />
          <div class="att-list" id="it9-atts"></div>
        </div>
        <div class="field form-full">
          <label>โน้ต</label>
          <textarea class="input" name="notes" rows="2" placeholder="รายละเอียดเพิ่มเติม...">${esc(item?.notes || '')}</textarea>
        </div>
        <div class="form-full" style="display:flex;justify-content:flex-end;gap:8px;margin-top:8px;">
          <button type="button" class="btn btn-glass" onclick="window.TripApp.closeModal()">ยกเลิก</button>
          <button type="submit" class="btn btn-primary" id="it9-save">${item ? 'บันทึก' : 'เพิ่ม'}</button>
        </div>
      </form>`);

    const form = $('#it9-form');
    const syncWhen = () => { const on = form.elements.is_idea.checked; $$('.it9-when').forEach(el => { el.style.display = on ? 'none' : ''; }); };
    form.elements.is_idea.onchange = syncWhen; syncWhen();
    linkTimeInputs(form.elements.time_start, form.elements.time_end);
    const drawAtts = () => {
      $('#it9-atts').innerHTML = atts.map((a, n) => `<span class="it-chip">${a.type === 'pdf' ? '📄' : '🖼️'} ${esc(a.name)} <button type="button" data-rm="${n}" style="border:none;background:none;cursor:pointer;color:var(--bad-text);font-weight:700;">✕</button></span>`).join('');
      $$('#it9-atts [data-rm]').forEach(b => { b.onclick = () => { atts.splice(Number(b.dataset.rm), 1); drawAtts(); }; });
    };
    drawAtts();
    $('#it9-files').onchange = async (e) => {
      const files = [...e.target.files];
      e.target.value = '';
      for (const f of files) {
        if (atts.length >= 10) { toast('แนบได้สูงสุด 10 ไฟล์'); break; }
        toast('กำลังอัปโหลด ' + f.name + '...');
        const a = await uploadAttachment(f);
        if (a) { atts.push(a); drawAtts(); }
      }
    };

    form.onsubmit = async (e) => {
      e.preventDefault();
      const fd = new FormData(form);
      const isIdea = !!fd.get('is_idea');
      const link = String(fd.get('link_url') || '').trim();
      if (link && !safeUrl(link)) return toast('ลิงก์ต้องขึ้นต้นด้วย http:// หรือ https://');
      const date = isIdea ? (item?.day_date || trip.start_date || localDate()) : fd.get('day_date');
      if (!date) return toast('กรุณาเลือกวันที่');
      const tErr = isIdea ? '' : timeRangeError(fd.get('time_start'), fd.get('time_end'));
      if (tErr) return toast(tErr);
      const payload = {
        trip_id: trip.id,
        kind: fd.get('kind') || 'other',
        activity: String(fd.get('activity') || '').trim(),
        is_idea: isIdea,
        day_date: date,
        time_start: isIdea ? '' : (fd.get('time_start') || ''),
        time_end: isIdea ? '' : (fd.get('time_end') || ''),
        location: String(fd.get('location') || '').trim(),
        booking_ref: String(fd.get('booking_ref') || '').trim(),
        link_url: link,
        attachments: atts,
        notes: String(fd.get('notes') || '').trim(),
        updated_by: getActor(),
        updated_at: new Date().toISOString()
      };
      const btn = $('#it9-save'); btn.disabled = true;
      if (item) {
        const { data, error } = await state.sb.from('trip_itinerary').update(payload).eq('id', item.id).select('id');
        if (error || !data?.length) { btn.disabled = false; return toast('แก้ไขไม่สำเร็จ: ' + authErrorText(error || 'row-level security')); }
        await writeLog('update', 'itinerary', `แก้ไข${isIdea ? 'ไอเดีย' : 'กิจกรรม'} "${payload.activity}"`);
      } else {
        const { error } = await state.sb.from('trip_itinerary').insert(payload);
        if (error) { btn.disabled = false; return toast('เพิ่มไม่สำเร็จ: ' + authErrorText(error)); }
        await writeLog('create', 'itinerary', isIdea ? `เสนอไอเดีย "${payload.activity}"` : `เพิ่มกิจกรรม "${payload.activity}" (${fmtDate(payload.day_date)})`);
      }
      state._itDefaultDate = isIdea ? state._itDefaultDate : payload.day_date;
      await loadTripDetails(trip.id);
      closeModal();
      toast(isIdea ? 'บันทึกไอเดียแล้ว' : 'บันทึกตารางเที่ยวแล้ว');
    };
  }

  // คู่เวลาเริ่ม-สิ้นสุด: เลื่อนเวลาสิ้นสุดตามเวลาเริ่ม และกันไม่ให้สิ้นสุดก่อนเริ่ม
  const toMin = (t) => { const m = /^(\d{1,2}):(\d{2})/.exec(t || ''); return m ? Number(m[1]) * 60 + Number(m[2]) : null; };
  const fromMin = (n) => { n = Math.max(0, Math.min(23 * 60 + 59, n)); return String(Math.floor(n / 60)).padStart(2, '0') + ':' + String(n % 60).padStart(2, '0'); };
  function timeRangeError(start, end) {
    const a = toMin(start), b = toMin(end);
    return (a != null && b != null && b <= a) ? 'เวลาสิ้นสุดต้องหลังเวลาเริ่ม' : '';
  }
  function linkTimeInputs(startEl, endEl) {
    if (!startEl || !endEl) return;
    let prev = toMin(startEl.value);
    const syncMin = () => { endEl.min = startEl.value || ''; };
    startEl.addEventListener('change', () => {
      const now = toMin(startEl.value), end = toMin(endEl.value);
      if (now != null && end != null) {
        const dur = (prev != null && end > prev) ? end - prev : 30;
        if (end <= now || prev != null) endEl.value = fromMin(now + dur);
      }
      prev = now; syncMin();
    });
    syncMin();
  }

  function openMoveModal(id, asSchedule) {
    const i = state.itinerary.find(x => x.id === id);
    const trip = currentTrip();
    if (!i || !trip) return;
    openModal(asSchedule ? `จัด "${esc(i.activity)}" ลงวัน` : `ย้าย "${esc(i.activity)}"`, `
      <form id="mv-form" class="form-grid">
        <div class="field"><label>วันที่</label><input class="input" type="date" name="d" required value="${esc(asSchedule ? (state._itDefaultDate || trip.start_date || localDate()) : i.day_date)}" /></div>
        <div class="field"><label>เวลาเริ่ม - สิ้นสุด</label><div style="display:flex;gap:6px;">
          <input class="input" type="time" name="s" value="${esc(i.time_start || (asSchedule ? '09:00' : ''))}" />
          <input class="input" type="time" name="e" value="${esc(i.time_end || '')}" /></div></div>
        <div class="form-full" style="display:flex;justify-content:flex-end;gap:8px;">
          <button type="button" class="btn btn-glass" onclick="window.TripApp.closeModal()">ยกเลิก</button>
          <button type="submit" class="btn btn-primary">บันทึก</button>
        </div>
      </form>`);
    linkTimeInputs($('#mv-form').elements.s, $('#mv-form').elements.e);
    $('#mv-form').onsubmit = async (e) => {
      e.preventDefault();
      const f = e.target.elements;
      const tErr = timeRangeError(f.s.value, f.e.value);
      if (tErr) return toast(tErr);
      const upd = { day_date: f.d.value, time_start: f.s.value || '', time_end: f.e.value || '', is_idea: false, updated_by: getActor(), updated_at: new Date().toISOString() };
      const { data, error } = await state.sb.from('trip_itinerary').update(upd).eq('id', id).select('id');
      if (error || !data?.length) return toast('บันทึกไม่สำเร็จ: ' + authErrorText(error || 'row-level security'));
      await writeLog('update', 'itinerary', `${asSchedule ? 'จัดไอเดียลงวัน' : 'ย้ายกิจกรรม'} "${i.activity}" → ${fmtDate(upd.day_date)}`);
      state._itDefaultDate = upd.day_date;
      await loadTripDetails(state.currentTripId);
      closeModal();
      toast('บันทึกแล้ว');
    };
  }

  window.openItineraryModal = openItineraryModalV9;

  Object.assign(window.TripApp, {
    openItineraryModal: openItineraryModalV9,
    itMenu(id) {
      const m = $('#itm-' + id);
      if (!m) return;
      const open = !m.classList.contains('open');
      $$('.tb-menu.open').forEach(x => x.classList.remove('open'));
      m.classList.toggle('open', open);
      if (open && window.tbFitMenu) window.tbFitMenu(m);
    },
    async toggleDone(id) {
      const i = state.itinerary.find(x => x.id === id);
      if (!i || viewer()) return;
      i.done = !i.done; // แสดงผลทันที
      renderAll();
      const { data, error } = await state.sb.from('trip_itinerary').update({ done: i.done }).eq('id', id).select('id');
      if (error || !data?.length) { i.done = !i.done; renderAll(); return toast('บันทึกไม่สำเร็จ: ' + authErrorText(error || 'row-level security')); }
    },
    moveItinerary(id) { openMoveModal(id, false); },
    scheduleIdea(id) { openMoveModal(id, true); },
    async toIdea(id) {
      const i = state.itinerary.find(x => x.id === id);
      if (!i) return;
      const { data, error } = await state.sb.from('trip_itinerary').update({ is_idea: true, done: false, updated_at: new Date().toISOString() }).eq('id', id).select('id');
      if (error || !data?.length) return toast('บันทึกไม่สำเร็จ: ' + authErrorText(error || 'row-level security'));
      await writeLog('update', 'itinerary', `ย้าย "${i.activity}" ไปเป็นไอเดีย`);
      await loadTripDetails(state.currentTripId);
      toast('ย้ายไปเป็นไอเดียแล้ว');
    },
    async duplicateItinerary(id) {
      const i = state.itinerary.find(x => x.id === id);
      if (!i) return;
      const copy = {
        trip_id: i.trip_id, kind: i.kind || 'other', activity: i.activity, is_idea: !!i.is_idea, day_date: i.day_date,
        time_start: i.time_start || '', time_end: i.time_end || '', location: i.location || '', booking_ref: '',
        link_url: i.link_url || '', attachments: [], notes: i.notes || '', done: false, updated_by: getActor()
      };
      const { error } = await state.sb.from('trip_itinerary').insert(copy);
      if (error) return toast('คัดลอกไม่สำเร็จ: ' + authErrorText(error));
      await writeLog('create', 'itinerary', `คัดลอกกิจกรรม "${i.activity}"`);
      await loadTripDetails(state.currentTripId);
      toast('คัดลอกแล้ว (ไม่รวมเลขจองและไฟล์แนบ)');
    },
    async openAttachment(v) {
      const w = window.open('', '_blank');
      const url = await signedUrlFor(v);
      if (w) w.location.href = url; else window.location.href = url;
    },
    async copyText(t) {
      try { await navigator.clipboard.writeText(t); toast('คัดลอก "' + t + '" แล้ว'); } catch (_) { toast(t); }
    },
    showIdeas() {
      window.TripApp.setTab('itinerary');
      setTimeout(() => { const el = $('#it-ideas'); if (el && el.scrollIntoView) el.scrollIntoView({ behavior: 'smooth' }); }, 60);
    }
  });

  // ---------- ยอดหาร: ไม่นับบิลที่มี "เจ้าภาพ" ----------
  const origCompute = computeBalances;
  window.computeBalances = function () {
    const all = state.expenses;
    const total = all.reduce((s, e) => s + Number(e.amount_base || 0), 0);
    state.expenses = all.filter(e => !e.is_treat);
    try {
      const r = origCompute();
      r.totalExpense = total;
      return r;
    } finally { state.expenses = all; }
  };

  // ---------- โหมดเปิด/ปิดการหารระดับทริป ----------
  TB.before(function splitMode() {
    const on = splitOn();
    document.body.classList.toggle('no-split', !on);
    if (!on && state.activeTab === 'split') state.activeTab = 'overview';
  });

  window.TripApp.toggleSplitMode = async function () {
    const trip = currentTrip();
    if (!trip) return;
    const next = trip.split_enabled === false;
    const msg = next
      ? 'เปิดระบบหารเงินในทริปนี้?\n\nบิลที่บันทึกตอนปิดระบบจะยังนับเป็น "จ่ายเอง ไม่หาร" เหมือนเดิม'
      : 'ปิดระบบหารเงินในทริปนี้?\n\nบิลจะเป็นแค่บันทึก ไม่คำนวณว่าใครต้องโอนใคร (เปิดกลับได้ทุกเมื่อ)';
    if (!confirm(msg)) return;
    const { data, error } = await state.sb.from('trip_trips').update({ split_enabled: next }).eq('id', trip.id).select('id');
    if (error || !data?.length) return toast('บันทึกไม่สำเร็จ: ' + authErrorText(error || 'row-level security'));
    await writeLog('update', 'trip', next ? 'เปิดระบบหารเงิน' : 'ปิดระบบหารเงิน (เก็บบิลอย่างเดียว)');
    await loadTrips();
    await loadTripDetails(trip.id);
    toast(next ? 'เปิดระบบหารเงินแล้ว' : 'ปิดระบบหารเงินแล้ว');
  };

  // ตั้งค่าในฟอร์มทริป
  const prevOpenTripModal = window.openTripModal;
  window.openTripModal = function (tripId = null) {
    prevOpenTripModal(tripId);
    const t = tripId ? state.trips.find(x => x.id === tripId) : null;
    const form = $('#trip-form');
    if (!form) return;
    if (t && !isTripOwner(t)) return;
    const box = document.createElement('div');
    box.className = 'field form-full';
    box.innerHTML = `<label style="display:flex;gap:8px;align-items:flex-start;cursor:pointer;font-weight:500;">
      <input type="checkbox" id="trip-split-on" ${t && t.split_enabled === false ? '' : 'checked'} style="margin-top:4px;" />
      <span><strong>ใช้ระบบหารเงินในทริปนี้</strong><br><span class="hint">ถ้าปิด บิลจะเป็นแค่บันทึก ไม่คำนวณว่าใครต้องโอนใคร</span></span></label>`;
    const submitRow = form.querySelector('button[type="submit"]')?.closest('.form-full');
    form.insertBefore(box, submitRow || null);
    const orig = form.onsubmit;
    form.onsubmit = (e) => withExtra('trip_trips', { split_enabled: $('#trip-split-on').checked }, () => orig.call(form, e));
  };
  window.TripApp.openTripModal = window.openTripModal;

  // ---------- ฟอร์มรายจ่าย: ปุ่ม "เจ้าภาพ" และโหมดไม่หาร ----------
  const prevOpenExpenseModal = window.openExpenseModal;
  window.openExpenseModal = function (expId = null) {
    if (viewer()) return toast('คุณเป็น "ผู้ดูอย่างเดียว" ในทริปนี้ แก้ไขไม่ได้');
    prevOpenExpenseModal(expId);
    const form = $('#expense-form');
    if (!form) return;
    const exp = expId ? state.expenses.find(x => x.id === expId) : null;
    const on = splitOn();
    // ปุ่มถ่ายรูปบิลด้วยกล้อง + เลือกรูปจากเครื่อง
    const fileIn = $('#bill-file-input');
    if (fileIn && !$('#bill-cam-btn')) {
      fileIn.style.display = 'none';
      const bar = document.createElement('div');
      bar.className = 'bill-pick';
      bar.innerHTML = `<button type="button" class="btn btn-pink btn-sm" id="bill-cam-btn">📷 ถ่ายรูปบิล</button>
        <button type="button" class="btn btn-glass btn-sm" id="bill-gal-btn">🖼️ เลือกจากเครื่อง</button>
        <span class="hint" id="bill-pick-name"></span>`;
      fileIn.parentNode.insertBefore(bar, fileIn);
      $('#bill-cam-btn').onclick = () => { fileIn.setAttribute('capture', 'environment'); fileIn.click(); };
      $('#bill-gal-btn').onclick = () => { fileIn.removeAttribute('capture'); fileIn.click(); };
      fileIn.addEventListener('change', () => { const f = fileIn.files && fileIn.files[0]; $('#bill-pick-name').textContent = f ? '✓ ' + f.name : ''; });
    }
    const paid = form.querySelector('select[name="paid_by"]');
    const me = myMember();
    if (!exp && paid && me && [...paid.options].some(o => o.value === me.id)) paid.value = me.id;
    const splitFields = [$('#split-member-checks'), $('#split-mode')].map(el => el && el.closest('.field')).filter(Boolean);
    const payerField = paid && paid.closest('.field');

    if (!on) {
      splitFields.forEach(f => { f.style.display = 'none'; });
      if (payerField) { const lb = payerField.querySelector('label'); if (lb) lb.textContent = 'คนจ่าย'; }
      const orig0 = form.onsubmit;
      form.onsubmit = (e) => withExtra('trip_expenses', { is_treat: true }, () => orig0.call(form, e));
      return;
    }

    // ---------- ส่วน "แบ่งจ่ายยังไง" แบบใหม่ (รวมการเลือกคนและยอดไว้ที่เดียว) ----------
    splitFields.forEach(f => { f.style.display = 'none'; });
    const baseCur = currentTrip()?.base_currency || 'THB';
    const ids = $$('#split-member-checks input[type="checkbox"]').map(cb => cb.value);
    const people = ids.map(id => state.members.find(m => m.id === id)).filter(Boolean);
    let mode = exp?.is_treat ? 'host' : (exp && exp.split_type === 'custom' ? 'amount' : 'equal');
    const sel = new Set(exp && exp.split_type === 'custom' ? Object.keys(exp.split_amounts || {})
      : (exp && Array.isArray(exp.split_members) && exp.split_members.length ? exp.split_members : ids));
    const amts = {};
    if (exp && exp.split_type === 'custom') Object.entries(exp.split_amounts || {}).forEach(([k, v]) => { amts[k] = Number(v) || 0; });

    const box = document.createElement('div');
    box.className = 'field form-full';
    box.id = 'sp-box';
    box.innerHTML = `
      <label>แบ่งจ่ายยังไง</label>
      <div class="sp-seg" role="tablist">
        <button type="button" data-m="equal">หารเท่ากัน</button>
        <button type="button" data-m="amount">ระบุยอดเอง</button>
        <button type="button" data-m="host">🎁 เจ้าภาพ</button>
      </div>
      <div class="sp-list" id="sp-list"></div>
      <div class="sp-foot" id="sp-foot"></div>
      <input type="checkbox" id="exp-treat" style="display:none;" />`;
    if (payerField && payerField.nextSibling) form.insertBefore(box, payerField.nextSibling); else form.appendChild(box);

    const r2 = (n) => Math.round(n * 100) / 100;
    const billBase = () => {
      const a = Number(form.elements.amount?.value || 0);
      const cur = $('#exp-currency')?.value || baseCur;
      const rate = cur === baseCur ? 1 : Number($('#exp-rate')?.value || 1);
      return r2(a * rate);
    };
    const payerName = () => state.members.find(m => m.id === paid?.value)?.name || 'คนจ่าย';

    function draw() {
      $$('#sp-box .sp-seg button').forEach(b => b.classList.toggle('on', b.dataset.m === mode));
      $('#exp-treat').checked = mode === 'host';
      if (payerField) { const lb = payerField.querySelector('label'); if (lb) lb.textContent = mode === 'host' ? 'ใครเป็นเจ้าภาพ' : 'ใครจ่าย'; }
      const list = $('#sp-list');
      if (mode === 'host') {
        list.innerHTML = '';
        $('#sp-foot').innerHTML = `<div class="sp-note">🎁 <strong>${esc(payerName())}</strong> เป็นเจ้าภาพบิลนี้ บันทึกไว้ดูย้อนหลัง แต่ไม่นำไปคิดว่าใครต้องโอนใคร</div>`;
        return;
      }
      list.innerHTML = people.map(m => `
        <div class="sp-row ${sel.has(m.id) ? 'on' : ''}">
          <label class="sp-who"><input type="checkbox" data-mid="${m.id}" ${sel.has(m.id) ? 'checked' : ''} /> <span>${esc(m.name)}</span></label>
          ${mode === 'amount'
            ? `<input class="input sp-amt" type="number" inputmode="decimal" step="0.01" min="0" data-mid="${m.id}" value="${amts[m.id] ? amts[m.id] : ''}" placeholder="0" />`
            : `<span class="sp-share" data-mid="${m.id}"></span>`}
        </div>`).join('');
      $$('#sp-list input[type="checkbox"]').forEach(cb => {
        cb.onchange = () => {
          if (cb.checked) sel.add(cb.dataset.mid); else { sel.delete(cb.dataset.mid); delete amts[cb.dataset.mid]; const a = $(`#sp-list .sp-amt[data-mid="${cb.dataset.mid}"]`); if (a) a.value = ''; }
          cb.closest('.sp-row').classList.toggle('on', cb.checked);
          foot();
        };
      });
      $$('#sp-list .sp-amt').forEach(inp => {
        inp.oninput = () => {
          const v = Number(inp.value || 0);
          const id = inp.dataset.mid;
          if (v > 0) { amts[id] = v; sel.add(id); } else delete amts[id];
          const cb = $(`#sp-list input[type="checkbox"][data-mid="${id}"]`);
          if (cb) { cb.checked = sel.has(id); cb.closest('.sp-row').classList.toggle('on', cb.checked); }
          foot();
        };
      });
      foot();
    }

    function foot() {
      const total = billBase();
      const f = $('#sp-foot');
      if (mode === 'equal') {
        const n = sel.size;
        const each = n ? total / n : 0;
        $$('#sp-list .sp-share').forEach(s => { s.textContent = sel.has(s.dataset.mid) ? fmtMoney(each) : '—'; });
        f.innerHTML = n ? `<div class="sp-note">หาร <strong>${n}</strong> คน • คนละ <strong>${fmtMoney(each)}</strong></div>`
          : '<div class="sp-note warn">ติ๊กเลือกคนที่ร่วมหารอย่างน้อย 1 คน</div>';
        return;
      }
      const sum = r2(Object.entries(amts).filter(([k]) => sel.has(k)).reduce((s, [, v]) => s + v, 0));
      const left = r2(total - sum);
      const blanks = [...sel].filter(id => !(amts[id] > 0));
      f.innerHTML = `<div class="sp-note ${Math.abs(left) < 0.01 ? 'ok' : 'warn'}">
          รวม <strong>${fmtMoney(sum)}</strong> จากยอดบิล <strong>${fmtMoney(total)}</strong>
          ${Math.abs(left) < 0.01 ? ' ✓ ครบพอดี' : left > 0 ? ` • ยังขาด <strong>${fmtMoney(left)}</strong>` : ` • เกิน <strong>${fmtMoney(-left)}</strong>`}
        </div>
        ${left > 0.009 && blanks.length ? `<button type="button" class="btn btn-glass btn-sm" id="sp-fill">แบ่งที่เหลือให้คนที่ยังไม่ใส่ยอด (${blanks.length} คน)</button>` : ''}`;
      const fill = $('#sp-fill');
      if (fill) fill.onclick = () => {
        let acc = 0;
        blanks.forEach((id, i) => {
          const v = i === blanks.length - 1 ? r2(left - acc) : r2(left / blanks.length);
          amts[id] = v; acc = r2(acc + v);
          const inp = $(`#sp-list .sp-amt[data-mid="${id}"]`); if (inp) inp.value = v;
        });
        foot();
      };
    }

    $$('#sp-box .sp-seg button').forEach(b => {
      b.onclick = () => {
        const m = b.dataset.m;
        if (m === 'amount' && mode !== 'amount' && !Object.keys(amts).length) {
          // เริ่มจากยอดหารเท่ากันของคนที่ติ๊กไว้ แล้วค่อยแก้
          const n = sel.size, total = billBase();
          if (n && total > 0) { let acc = 0; [...sel].forEach((id, i) => { const v = i === n - 1 ? r2(total - acc) : r2(total / n); amts[id] = v; acc = r2(acc + v); }); }
        }
        mode = m; draw();
      };
    });
    form.elements.amount?.addEventListener('input', foot);
    $('#exp-rate')?.addEventListener('input', foot);
    $('#exp-currency')?.addEventListener('change', () => setTimeout(foot, 50));
    paid?.addEventListener('change', () => { if (mode === 'host') draw(); });
    draw();

    const orig = form.onsubmit;
    form.onsubmit = (e) => {
      // ส่งค่าจากหน้าใหม่กลับไปที่ช่องเดิมที่ระบบใช้บันทึก
      const modeSel = $('#split-mode');
      const origChecks = $$('#split-member-checks input[type="checkbox"]');
      if (mode === 'host') {
        origChecks.forEach(cb => { cb.checked = true; });
        if (modeSel) modeSel.value = 'equal';
      } else if (mode === 'equal') {
        if (!sel.size) { e.preventDefault(); return toast('ติ๊กเลือกคนที่ร่วมหารอย่างน้อย 1 คน'); }
        origChecks.forEach(cb => { cb.checked = sel.has(cb.value); });
        if (modeSel) modeSel.value = 'equal';
      } else {
        if (modeSel) modeSel.value = 'amount';
        $$('#split-custom input[data-mid]').forEach(inp => { const id = inp.dataset.mid; inp.value = sel.has(id) && amts[id] > 0 ? amts[id] : ''; });
      }
      return withExtra('trip_expenses', { is_treat: mode === 'host' }, () => orig.call(form, e));
    };
  };
  window.TripApp.openExpenseModal = window.openExpenseModal;

  // ---------- รายการรายจ่าย ----------
  window.renderExpenses = function (container) {
    const on = splitOn();
    const filtered = state.expenses.filter(e => {
      const okCat = state.expenseFilterCat === 'all' || e.category_id === state.expenseFilterCat;
      const q = (state.expenseSearch || '').trim().toLowerCase();
      const okQ = !q || e.title.toLowerCase().includes(q) || (e.notes || '').toLowerCase().includes(q);
      return okCat && okQ;
    });
    const total = filtered.reduce((s, e) => s + (window.tbAmountHidden(e) ? 0 : Number(e.amount_base || 0)), 0);
    const canWrite = !viewer();
    container.innerHTML = `
      <div class="card glass">
        <div class="section-header">
          <div class="section-title">${window.iconHtml('wallet')} บิล${on ? '' : ' <span class="tag" title="ทริปนี้ปิดระบบหารเงิน">เก็บบิลอย่างเดียว</span>'}</div>
          <div style="display:flex;gap:8px;flex-wrap:wrap;">
            ${canWrite ? `<button class="btn btn-glass btn-sm" onclick="window.TripApp.openCategoryManager()">จัดการหมวดหมู่</button>
            <button class="btn btn-pink btn-sm" onclick="window.TripApp.openExpenseModal()">+ ถ่าย / เพิ่มบิล</button>` : ''}
          </div>
        </div>
        <div style="display:flex;gap:10px;flex-wrap:wrap;margin-bottom:14px;align-items:center;">
          <input class="input" id="exp-search" style="max-width:260px;" type="search" placeholder="ค้นหารายการ..." value="${esc(state.expenseSearch || '')}" oninput="window.TripApp.setExpenseSearch(this.value)" />
          <select class="input" style="max-width:220px;" onchange="window.TripApp.setExpenseCat(this.value)">
            <option value="all" ${state.expenseFilterCat === 'all' ? 'selected' : ''}>ทุกหมวดหมู่</option>
            ${state.categories.map(c => `<option value="${c.id}" ${state.expenseFilterCat === c.id ? 'selected' : ''}>${esc(c.name)}</option>`).join('')}
          </select>
          <span style="margin-left:auto;font-size:.86rem;color:var(--text-secondary);">${filtered.length} รายการ • ${on ? 'รวม' : 'ยอดที่ฉันบันทึก'} <strong>${fmtMoney(total)}</strong></span>
        </div>
        ${on ? '' : `<div class="amt-note">${window.tbBillVisNote ? window.tbBillVisNote() : ''}</div>`}
        ${filtered.length === 0 ? `<div class="empty-state">${window.iconHtml('camera')}<p>ยังไม่มีบิล</p></div>` : `<div class="item-list">
          ${filtered.map(exp => {
            const cat = state.categories.find(c => c.id === exp.category_id) || { name: 'อื่นๆ', icon: 'other', color: '#94a3b8' };
            const hid = window.tbAmountHidden(exp);
            const payer = state.members.find(m => m.id === exp.paid_by);
            const splitCount = exp.split_type === 'custom'
              ? Object.keys(exp.split_amounts || {}).length
              : (Array.isArray(exp.split_members) && exp.split_members.length ? exp.split_members.length : state.members.length);
            const who = !on
              ? (payer ? `• จ่ายโดย ${esc(payer.name)}` : '')
              : exp.is_treat
                ? `• <span class="treat-tag">🎁 ${esc(payer?.name || 'มีคน')} เป็นเจ้าภาพ</span>`
                : `• จ่ายโดย <strong>${esc(payer?.name || 'ไม่ระบุ')}</strong> • หาร ${splitCount} คน`;
            return `
              <div class="list-row">
                <div class="row-left">
                  <div class="kpi-icon" style="width:44px;height:44px;background:${esc(cat.color)}22;">${window.iconHtml(cat.icon)}</div>
                  <div style="min-width:0;">
                    <div style="font-weight:700;font-size:0.98rem;">${esc(exp.title)}${exp._pending ? ' <span class="tag" title="บันทึกตอนไม่มีสัญญาณ รอส่งขึ้นระบบ">⏳ รอส่ง</span>' : ''}</div>
                    <div style="font-size:0.8rem;color:var(--text-secondary);"><span class="tag">${esc(cat.name)}</span> ${who} • ${fmtDate(exp.expense_date)}</div>
                    ${exp.notes ? `<div style="font-size:0.78rem;color:var(--text-muted);margin-top:2px;">${esc(exp.notes)}</div>` : ''}
                  </div>
                </div>
                <div class="row-right">
                  ${exp.bill_image_url && !hid ? `<img class="bill-thumb" ${imgSrcAttr(exp.bill_image_url)} alt="รูปบิล" onclick="window.TripApp.viewImage('${esc(exp.bill_image_url)}', '${esc(exp.title)}')" title="กดดูรูปบิล" />` : ''}
                  <div style="text-align:right;margin-right:4px;">
                    ${hid ? '<div class="amt-hidden" title="เห็นเฉพาะคนที่บันทึก">🔒 ซ่อนยอด</div>' : `<div style="font-weight:700;font-size:1.05rem;color:var(--text-primary);">${fmtMoney(exp.amount_base)}</div>
                    ${exp.currency !== (currentTrip()?.base_currency || 'THB') ? `<div style="font-size:0.74rem;color:var(--text-muted);">${fmtMoney(exp.amount, exp.currency)}</div>` : ''}`}
                  </div>
                  ${canWrite && !exp._pending && canEditRow(exp) && !hid ? `<button class="btn btn-glass btn-sm" onclick="window.TripApp.openExpenseModal('${exp.id}')">แก้ไข</button>
                  <button class="btn btn-danger-soft btn-sm" onclick="window.TripApp.deleteExpense('${exp.id}')">ลบ</button>` : ''}
                </div>
              </div>`;
          }).join('')}
        </div>`}
      </div>`;
  };

  // ---------- กันหน้าว่างตอนเปิดแอป (ถ้าโหลดข้อมูลครั้งแรกไม่สำเร็จ ให้ลองใหม่อัตโนมัติ) ----------
  function startupWatchdog(n) {
    setTimeout(async () => {
      const c = $('#tab-content');
      if (state.publicView || !c || c.innerHTML.trim()) return;
      if (!isLoggedIn()) { try { renderAuthGate(); } catch (_) { /* ignore */ } return; }
      state.__afterLoginRunning = false;
      try { await runAfterLogin(); } catch (_) { /* ignore */ }
      if ($('#tab-content').innerHTML.trim()) return;
      if (n < 2) return startupWatchdog(n + 1);
      c.innerHTML = `<div class="card glass empty-state" style="max-width:520px;margin:40px auto;">
        <p style="margin-bottom:12px;">โหลดข้อมูลไม่สำเร็จ อาจเป็นเพราะอินเทอร์เน็ตไม่เสถียร</p>
        <button class="btn btn-primary" onclick="location.reload()">ลองใหม่</button></div>`;
    }, n === 0 ? 5000 : 4000);
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', () => startupWatchdog(0));
  else startupWatchdog(0);
})();
