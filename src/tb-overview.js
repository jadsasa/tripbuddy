// TripBuddy — แถบบนแบบเมนูผู้ใช้ดรอปดาวน์ + หน้าภาพรวมทริป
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
