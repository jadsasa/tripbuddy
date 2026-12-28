// TripBuddy — ทริป: แถบบน/ภาพรวม, ตารางเที่ยว, รายจ่าย/เจ้าภาพ, ออฟไลน์, อากาศ, เช็กลิสต์, ลิงก์แชร์, แม่แบบ, สำรองข้อมูล
'use strict';

// ===================== จัดหน้าแถบด้านบนให้โล่งขึ้น (เมนูผู้ใช้แบบดรอปดาวน์) + ออกแบบหน้าภาพรวมทริปใหม่ =====================
(function () {
  const ICON_CHEVRON = '<svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="m6 9 6 6 6-6"/></svg>';
  const ICON_DOTS = '<svg viewBox="0 0 24 24" width="18" height="18" fill="currentColor"><circle cx="5" cy="12" r="2"/><circle cx="12" cy="12" r="2"/><circle cx="19" cy="12" r="2"/></svg>';

  // ---------- เมนูดรอปดาวน์ทั่วไป ----------
  function closeMenus(except) {
    document.querySelectorAll('.tb-menu.open').forEach(m => { if (m !== except) m.classList.remove('open'); });
  }
  document.addEventListener('click', (e) => {
    if (!e.target.closest('.tb-menu, [data-menu-toggle]')) closeMenus();
  });
  document.addEventListener('keydown', (e) => { if (e.key === 'Escape') closeMenus(); });
  function toggleMenu(menu) {
    if (!menu) return;
    const willOpen = !menu.classList.contains('open');
    closeMenus(menu);
    menu.classList.toggle('open', willOpen);
    if (willOpen) fitMenu(menu);
  }
  // กันเมนูล้นขอบจอ (เช่นปุ่ม ⋯ อยู่ชิดซ้ายบนมือถือ)
  function fitMenu(menu) {
    menu.style.left = ''; menu.style.right = ''; menu.style.maxWidth = '';
    const vw = document.documentElement.clientWidth || window.innerWidth;
    menu.style.maxWidth = (vw - 16) + 'px';
    const r = menu.getBoundingClientRect();
    if (r.left < 8) { menu.style.right = 'auto'; menu.style.left = '0'; }
    const r2 = menu.getBoundingClientRect();
    if (r2.right > vw - 8) { menu.style.left = 'auto'; menu.style.right = '0'; }
    const r3 = menu.getBoundingClientRect();
    if (r3.left < 8) { const host = menu.offsetParent ? menu.offsetParent.getBoundingClientRect() : { left: 0 }; menu.style.right = 'auto'; menu.style.left = (8 - host.left) + 'px'; }
  }
  window.tbFitMenu = fitMenu;

  // ---------- จัดโครงแถบด้านบนใหม่ ----------
  function layoutTopbar() {
    const bar = $('.topbar');
    if (!bar || bar.classList.contains('tb-v8')) return;
    bar.classList.add('tb-v8');

    // ปุ่มทริป: ชื่อบรรทัดเดียว + บรรทัดรองสำหรับรหัส/สถานะ/ออนไลน์
    const tripBtn = $('#btn-open-trip-manager');
    const name = $('#current-trip-name');
    const code = $('#current-trip-code');
    const status = $('#current-trip-status');
    const live = $('#live-status-pill');
    if (tripBtn && name && code) {
      const text = document.createElement('span');
      text.className = 'tb-trip-text';
      const sub = document.createElement('span');
      sub.className = 'tb-trip-sub';
      tripBtn.insertBefore(text, name);
      text.appendChild(name);
      text.appendChild(sub);
      sub.appendChild(code);
      if (status) sub.appendChild(status);
      if (live) sub.appendChild(live);
      const chev = document.createElement('span');
      chev.className = 'tb-chev';
      chev.innerHTML = ICON_CHEVRON;
      tripBtn.appendChild(chev);
    }


    // เมนูผู้ใช้: ปุ่มชื่อ + แผงดรอปดาวน์ (ใช้ #user-pill เดิมเป็นแผง)
    const actions = $('.topbar-actions');
    const pill = $('#user-pill');
    if (actions && pill) {
      const wrap = document.createElement('div');
      wrap.className = 'tb-user';
      wrap.id = 'tb-user';
      wrap.innerHTML = `
        <button type="button" class="tb-user-btn" id="tb-user-btn" data-menu-toggle aria-haspopup="true" title="บัญชีของฉัน">
          <span class="tb-user-avatar" id="tb-user-avatar">?</span>
          <span class="tb-user-name" id="tb-user-name"></span>
          ${ICON_CHEVRON}
        </button>`;
      actions.appendChild(wrap);
      pill.classList.add('tb-menu', 'tb-user-menu');
      pill.removeAttribute('style');
      wrap.appendChild(pill);
      const head = document.createElement('div');
      head.className = 'tb-menu-head';
      head.id = 'tb-menu-head';
      pill.insertBefore(head, pill.firstChild);
      $('#tb-user-btn').onclick = () => toggleMenu(pill);
      pill.addEventListener('click', (e) => { if (e.target.closest('button')) closeMenus(); });
    }

  }

  function syncUserMenu() {
    const wrap = $('#tb-user');
    if (!wrap) return;
    const logged = isLoggedIn();
    wrap.style.display = logged ? '' : 'none';
    if (!logged) return;
    const uname = state.profile?.username || (state.user?.email || '').split('@')[0] || '';
    const display = state.profile?.display_name || uname || 'ผู้ใช้';
    $('#tb-user-avatar').textContent = (display.trim().replace(/^[เแโใไ]/, '')[0] || '?').toUpperCase();
    $('#tb-user-name').textContent = display;
    $('#tb-menu-head').innerHTML = `
      <div class="tb-menu-title">${esc(display)}${isAdmin() ? ' <span class="tag">ผู้ดูแลระบบ</span>' : ''}</div>
      <div class="tb-menu-sub">@${esc(uname)}</div>`;
  }

  layoutTopbar();

  const origRenderUserBar = renderUserBar;
  window.renderUserBar = function () {
    origRenderUserBar();
    syncUserMenu();
  };

  const origRenderTopBar = renderTopBar;
  window.renderTopBar = function () {
    origRenderTopBar();
    const st = $('#current-trip-status');
    const trip = currentTrip();
    // แสดงสถานะเฉพาะตอนเป็นทริปย้อนหลัง (ปกติไม่ต้องบอกว่า "กำลังใช้งาน")
    if (st) st.style.display = trip && trip.status === 'archived' ? '' : 'none';
    const name = $('#current-trip-name');
    if (name && trip) name.title = trip.name;
  };

  // ---------- หน้าภาพรวมทริป ----------
  const DAY = 86400000;
  function toDay(d) { const x = new Date(d + 'T00:00:00'); return isNaN(x) ? null : x; }
  function tripPhase(trip) {
    const s = trip.start_date ? toDay(trip.start_date) : null;
    const e = trip.end_date ? toDay(trip.end_date) : s;
    if (!s) return null;
    const today = new Date(); today.setHours(0, 0, 0, 0);
    const total = Math.round(((e || s) - s) / DAY) + 1;
    if (today < s) {
      const n = Math.round((s - today) / DAY);
      return { cls: 'soon', text: n === 1 ? 'เริ่มพรุ่งนี้' : `อีก ${n} วันเริ่มทริป`, total };
    }
    if (e && today > e) return { cls: 'done', text: 'จบทริปแล้ว', total };
    const k = Math.round((today - s) / DAY) + 1;
    return { cls: 'now', text: `กำลังเที่ยว วันที่ ${k}/${total}`, total };
  }

  function menuItem(label, js, danger) {
    return `<button type="button" class="tb-menu-item${danger ? ' danger' : ''}" onclick="${js}">${label}</button>`;
  }

  window.renderOverview = function (container, trip) {
    const { totalExpense, transfers } = computeBalances();
    const active = state.members.filter(m => !m.left_at);
    const splitOn = trip.split_enabled !== false;
    const plans = state.itinerary.filter(i => !i.is_idea && !i._stay);
    const ideas = state.itinerary.filter(i => i.is_idea).length;
    const nowNext = typeof window.tbNowNextHtml === 'function' ? window.tbNowNextHtml(trip) : '';
    const owner = isTripOwner(trip);
    const phase = tripPhase(trip);

    const catTotals = {};
    state.expenses.forEach(e => {
      const cid = e.category_id || 'uncat';
      catTotals[cid] = (catTotals[cid] || 0) + Number(e.amount_base || 0);
    });
    const catRows = Object.entries(catTotals).map(([cid, amt]) => {
      const cat = state.categories.find(c => c.id === cid) || { name: 'อื่นๆ', icon: 'other', color: '#94a3b8' };
      const pct = totalExpense > 0 ? Math.round((amt / totalExpense) * 100) : 0;
      return { cat, amt, pct };
    }).sort((a, b) => b.amt - a.amt);

    const avatars = active.slice(0, 6).map(m => `<span class="ov-av" title="${esc(m.name)}">${renderAvatar(m)}</span>`).join('');
    const more = active.length > 6 ? `<span class="ov-av-more">+${active.length - 6}</span>` : '';
    const dateText = trip.start_date
      ? `${fmtDate(trip.start_date)}${trip.end_date && trip.end_date !== trip.start_date ? ' — ' + fmtDate(trip.end_date) : ''}${phase ? ` (${phase.total} วัน)` : ''}`
      : 'ยังไม่กำหนดวัน';

    const moreMenu = [
      owner ? menuItem('แก้ไขข้อมูลทริป', `window.TripApp.openTripModal('${trip.id}')`) : '',
      menuItem('📤 ส่งออก / พิมพ์สรุป', 'window.TripApp.openExport()'),
      menuItem('🕘 ประวัติการทำรายการ', "window.TripApp.setTab('history')"),
      owner ? menuItem(splitOn ? 'ปิดระบบหารเงินในทริปนี้' : 'เปิดระบบหารเงินในทริปนี้', 'window.TripApp.toggleSplitMode()') : '',
      owner && !splitOn ? menuItem('🔒 ใครเห็นยอดบิล', 'window.TripApp.openBillVisibility()') : '',
      owner ? menuItem(trip.status === 'archived' ? 'กู้คืนทริป' : 'เก็บเข้าประวัติทริป', `window.TripApp.toggleArchive('${trip.id}')`) : ''
    ].join('');

    container.innerHTML = `
      <div class="card glass ov-hero">
        <div class="ov-hero-main">
          <div class="ov-hero-icon">${window.iconHtml(trip.cover_icon || 'plane')}</div>
          <div class="ov-hero-text">
            <div class="ov-hero-title">${esc(trip.name)}</div>
            <div class="ov-hero-meta">
              ${trip.destination ? `<span>📍 ${esc(trip.destination)}</span>` : ''}
              <span>🗓 ${esc(dateText)}</span>
              <span>💱 ${esc(trip.base_currency || 'THB')}</span>
            </div>
            <div class="ov-hero-row">
              ${phase ? `<span class="ov-phase ${phase.cls}">${phase.text}</span>` : ''}
              ${trip.status === 'archived' ? '<span class="tag tag-archived">ประวัติย้อนหลัง</span>' : ''}
              <button type="button" class="ov-avatars" onclick="window.TripApp.setTab('members')" title="ดูสมาชิก">${avatars}${more}<span class="ov-av-count">${active.length} คน</span></button>
            </div>
          </div>
        </div>
        <div class="ov-hero-actions">
          <button class="btn btn-primary btn-sm" onclick="window.TripApp.openItineraryModal()">+ กิจกรรม</button>
          <div class="tb-dd">
            <button type="button" class="btn btn-glass btn-sm ov-more-btn" data-menu-toggle onclick="window.TripApp.toggleOverviewMenu()" title="ตัวเลือกเพิ่มเติม">${ICON_DOTS}</button>
            <div class="tb-menu ov-menu" id="ov-menu">${moreMenu}</div>
          </div>
        </div>
        ${trip.notes ? `<div class="ov-notes">${esc(trip.notes)}</div>` : ''}
      </div>

      <div class="grid-kpi ov-kpi">
        ${splitOn ? `<div class="card glass kpi-card"><div class="kpi-icon">${window.iconHtml('wallet')}</div><div><div class="kpi-label">ใช้จ่ายรวม</div><div class="kpi-value">${fmtMoney(totalExpense)}</div></div></div>`
          : `<div class="card glass kpi-card" style="cursor:pointer;" onclick="window.TripApp.setTab('stays')"><div class="kpi-icon" style="font-size:1.3rem;">🛏️</div><div><div class="kpi-label">ที่พัก</div><div class="kpi-value">${(state.stays || []).filter(x => x.status !== 'option').length}</div></div></div>`}
        <div class="card glass kpi-card" style="cursor:pointer;" onclick="window.TripApp.setTab('itinerary')"><div class="kpi-icon">${window.iconHtml('calendar')}</div><div><div class="kpi-label">กิจกรรม</div><div class="kpi-value">${plans.length}</div></div></div>
        <div class="card glass kpi-card" style="cursor:pointer;" onclick="window.TripApp.showIdeas()"><div class="kpi-icon" style="font-size:1.3rem;">💡</div><div><div class="kpi-label">ไอเดียรอจัด</div><div class="kpi-value">${ideas}</div></div></div>
        <div class="card glass kpi-card" style="cursor:pointer;" onclick="window.TripApp.setTab('expenses')"><div class="kpi-icon">${window.iconHtml('camera')}</div><div><div class="kpi-label">บิล</div><div class="kpi-value">${state.expenses.length}</div></div></div>
      </div>

      ${nowNext}
      <div class="${splitOn ? 'grid-2' : ''}" style="margin-bottom:16px;">
        ${splitOn ? `<div class="card glass">
          <div class="section-header">
            <div class="section-title">${window.iconHtml('split')} ยอดที่ต้องเคลียร์</div>
            <button class="btn btn-glass btn-sm" onclick="window.TripApp.setTab('split')">ดูทั้งหมด</button>
          </div>
          ${transfers.length === 0
            ? `<div class="ov-empty">✅ ยอดลงตัวแล้ว ไม่มีใครค้างจ่าย</div>`
            : `<div class="item-list">${transfers.slice(0, 4).map(t => `
              <div class="list-row ov-row">
                <div class="row-left">${renderAvatar(t.from)}<div><div style="font-weight:600;">${esc(t.from.name)} ➜ ${esc(t.to.name)}</div></div></div>
                <div class="row-right"><strong style="color: var(--accent-text);">${fmtMoney(t.amount)}</strong></div>
              </div>`).join('')}</div>`}
        </div>` : ''}

        ${splitOn ? `<div class="card glass">
          <div class="section-header">
            <div class="section-title">${window.iconHtml('wallet')} ตามหมวดหมู่</div>
            <button class="btn btn-glass btn-sm" onclick="window.TripApp.setTab('expenses')">ดูบิล</button>
          </div>
          ${catRows.length === 0 ? `<div class="ov-empty">ยังไม่มีบิล ไปที่เมนูบิลเพื่อเริ่มบันทึก</div>` : catRows.map(r => `
            <div class="bar-row">
              <div class="bar-label-line">
                <span style="display:inline-flex;align-items:center;gap:6px;"><span style="width:20px;height:20px;display:inline-flex;">${window.iconHtml(r.cat.icon)}</span>${esc(r.cat.name)}</span>
                <span>${fmtMoney(r.amt)} (${r.pct}%)</span>
              </div>
              <div class="bar-track"><div class="bar-fill" style="width:${r.pct}%;background:${esc(r.cat.color || '#6366f1')};"></div></div>
            </div>`).join('')}
        </div>` : ''}
      </div>

      <div class="card glass">
        <div class="section-header">
          <div class="section-title">${window.iconHtml('history')} อัปเดตล่าสุด</div>
          <button class="btn btn-glass btn-sm" onclick="window.TripApp.setTab('history')">ดูประวัติ</button>
        </div>
        ${state.logs.length === 0
          ? `<div class="ov-empty">ยังไม่มีประวัติรายการ</div>`
          : `<div class="ov-feed">${state.logs.slice(0, 5).map(l => `
            <div class="ov-feed-row">
              <span class="ov-feed-dot"></span>
              <span class="ov-feed-text">${esc(window.tbLogText ? window.tbLogText(l) : l.summary)}</span>
              <span class="ov-feed-meta">${esc(l.actor_name)} • ${fmtDateTime(l.created_at)}</span>
            </div>`).join('')}</div>`}
      </div>
    `;
  };

  if (window.TripApp) {
    window.TripApp.toggleOverviewMenu = () => toggleMenu($('#ov-menu'));
    document.addEventListener('click', (e) => { if (e.target.closest('#ov-menu .tb-menu-item')) closeMenus(); });
  }
})();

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
  const viewer = () => state.myRole === 'viewer';
  const splitOn = (trip = currentTrip()) => !trip || trip.split_enabled !== false;
  const pad = (n) => String(n).padStart(2, '0');
  const localDate = (d = new Date()) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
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
  const origRenderAll2 = renderAll;
  window.renderAll = function () {
    const on = splitOn();
    document.body.classList.toggle('no-split', !on);
    if (!on && state.activeTab === 'split') state.activeTab = 'overview';
    origRenderAll2();
  };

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
          <input class="input" style="max-width:260px;" type="search" placeholder="ค้นหารายการ..." value="${esc(state.expenseSearch || '')}" oninput="window.TripApp.setExpenseSearch(this.value)" />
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

// ===================== ใช้งานออฟไลน์, เส้นทางทั้งวัน, พยากรณ์อากาศ, เช็กลิสต์ของที่ต้องเตรียม, ลิงก์ให้คนนอกดูตาราง, คัดลอกทริปเป็นแม่แบบ, สำรองข้อมูล (Admin) =====================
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
        ? `📴 ออฟไลน์ — แสดงข้อมูลล่าสุด${at ? ' เมื่อ ' + esc(at) : ''} • บันทึกบิลใหม่ได้ ระบบจะส่งให้เมื่อมีสัญญาณ`
        : '⏳ มีบิลที่บันทึกตอนออฟไลน์กำลังรอส่ง'}${pend ? ` (รอส่ง ${pend} รายการ)` : ''}</div>`);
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
  const prevRenderAllCk = window.renderAll;
  window.renderAll = function () { prevRenderAllCk.apply(this, arguments); refreshCkModal(); };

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
