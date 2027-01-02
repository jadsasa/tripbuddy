// TripBuddy — แสดงผลหน้า: แถบบน, สลับแท็บ, จุดลงทะเบียนการวาดหน้า (TB), หารเงิน, ประวัติ
'use strict';
// ===================== แสดงผลหน้า: แถบบน, สลับแท็บ, หารเงิน, ประวัติ =====================
  // ---------- Rendering ----------
  function renderTopBar() {
    const trip = currentTrip();
    if (!trip) {
      $('#current-trip-icon').innerHTML = window.iconHtml('plane');
      $('#current-trip-name').textContent = 'ยังไม่มีทริป';
      $('#current-trip-code').textContent = 'NEW';
      $('#current-trip-status').textContent = 'สร้างทริปแรก';
    } else {
      $('#current-trip-icon').innerHTML = window.iconHtml(trip.cover_icon || 'plane');
      $('#current-trip-name').textContent = trip.name;
      $('#current-trip-code').textContent = trip.code;
      const st = $('#current-trip-status');
      st.textContent = trip.status === 'archived' ? 'ประวัติย้อนหลัง' : 'กำลังใช้งาน';
      st.className = `tag ${trip.status === 'archived' ? 'tag-archived' : 'tag-active'}`;
    }

  }

  // แถบล่างมือถือ: เมนู "เพิ่มเติม"
  const MORE_TABS = ['split', 'members', 'history'];
  function openMoreSheet() {
    const items = [
      ['split', 'split', 'ใครต้องโอนใคร'], ['members', 'users', 'สมาชิกในทริป'], ['history', 'history', 'ประวัติการทำรายการ']
    ];
    const trip = currentTrip();
    const splitOff = !!trip && trip.split_enabled === false;
    const owner = splitOff && isTripOwner(trip);
    openModal('เมนูเพิ่มเติม', `
      <div class="more-sheet">
        ${items.map(([tab, ic, label]) => (tab === 'split' && splitOff)
          ? `<button type="button" class="more-item more-off" data-go="split-off">${window.iconHtml(ic)}<span>${label}<small>${owner ? 'ปิดอยู่ • แตะเพื่อเปิด' : 'ปิดอยู่ • หัวหน้าทริปเปิดได้'}</small></span></button>`
          : `<button type="button" class="more-item ${state.activeTab === tab ? 'on' : ''}" data-go="${tab}">${window.iconHtml(ic)}<span>${label}${state.activeTab === tab ? '<small>📍 กำลังดูหน้านี้อยู่</small>' : ''}</span></button>`).join('')}
        <button type="button" class="more-item" data-go="shareapp"><span style="font-size:1.4rem;">💌</span><span>ชวนเพื่อนใช้ TripBuddy</span></button>
        <button type="button" class="more-item" data-go="theme"><span style="font-size:1.4rem;">🎨</span><span>ธีมและหน้าตา</span></button>
        ${window.TBInstall && window.TBInstall.canOffer() ? '<button type="button" class="more-item" data-go="install"><span style="font-size:1.4rem;">📲</span><span>ติดตั้งแอป</span></button>' : ''}
      </div>`);
    $$('#modal-body [data-go]').forEach(b => b.onclick = () => {
      closeModal();
      if (b.dataset.go === 'theme') { if (window.TBThemePanel) window.TBThemePanel.open(); return; }
      if (b.dataset.go === 'shareapp') { setTimeout(() => window.TBShareApp && window.TBShareApp.open(), 30); return; }
      if (b.dataset.go === 'install') { setTimeout(() => window.TBInstall && window.TBInstall.install(), 30); return; }
      if (b.dataset.go === 'split-off') {
        if (!isTripOwner(currentTrip())) return toast('ทริปนี้ปิดระบบหารเงินไว้ ให้หัวหน้าทริปเปิดได้ที่ ⋯ ในหน้าภาพรวม');
        setTimeout(async () => {
          await window.TripApp.toggleSplitMode();
          if (currentTrip() && currentTrip().split_enabled !== false) window.TripApp.setTab('split');
        }, 30);
        return;
      }
      window.TripApp.setTab(b.dataset.go);
      try { window.scrollTo({ top: 0, behavior: 'smooth' }); } catch (_) { window.scrollTo(0, 0); }
    });
  }

  // ---------- จุดลงทะเบียนการวาดหน้า (แทนการซ้อน renderAll ทับกันหลายชั้น) ----------
  // TB.before(fn)        : ทำก่อนวาดทุกครั้ง (เช่น ปรับแท็บที่ใช้ไม่ได้)
  // TB.page(tab, fn)     : ฟังก์ชันวาดเนื้อหาของแท็บนั้น (container) — ใช้แทนตัววาดเดิมในไฟล์นี้
  // TB.after(fn, order)  : ทำหลังวาด เรียงตาม order น้อย→มาก (10 แบนเนอร์, 20 ตกแต่งหน้า, 30 หน้าต่างลอย, 40 การ์ดสรุป)
  const TB = window.TB = window.TB || { _before: [], _pages: {}, _after: [] };
  TB.before = (fn) => { TB._before.push(fn); };
  TB.page = (tab, fn) => { TB._pages[tab] = fn; };
  TB.after = (fn, order = 50) => { TB._after.push({ fn, order, i: TB._after.length }); TB._after.sort((a, b) => a.order - b.order || a.i - b.i); };
  const tbRun = (list, label) => list.forEach(h => { try { (h.fn || h)(); } catch (e) { console.error('[render ' + label + ']', e); } });

  // วาดใหม่แล้วคงตำแหน่งเลื่อนและช่องที่กำลังพิมพ์ไว้ (ข้อมูลอัปเดตเรียลไทม์จะได้ไม่ทำให้หน้ากระโดด/หลุดโฟกัส)
  let tbLastTab = null;
  const cssEsc = (v) => (window.CSS && CSS.escape) ? CSS.escape(v) : String(v).replace(/["\\\]\[#.:]/g, '\\$&');
  function tbCaptureUi() {
    const c = document.getElementById('tab-content');
    const a = document.activeElement;
    const inTab = c && a && a !== document.body && c.contains(a) && /^(INPUT|TEXTAREA|SELECT)$/.test(a.tagName);
    const key = inTab ? (a.id ? '#' + cssEsc(a.id) : a.name ? `${a.tagName.toLowerCase()}[name="${cssEsc(a.name)}"]` : a.getAttribute('data-focus-key') ? `[data-focus-key="${cssEsc(a.getAttribute('data-focus-key'))}"]` : null) : null;
    return { tab: state.activeTab, y: window.scrollY, key, s: key && 'selectionStart' in a ? [a.selectionStart, a.selectionEnd] : null };
  }
  function tbRestoreUi(ui) {
    if (ui.tab !== state.activeTab || ui.tab !== tbLastTab) return;
    if (Math.abs(window.scrollY - ui.y) > 2) window.scrollTo(0, ui.y);
    if (ui.key) {
      const el = document.querySelector('#tab-content ' + ui.key);
      if (el && document.activeElement !== el) { try { el.focus({ preventScroll: true }); if (ui.s && el.setSelectionRange) el.setSelectionRange(ui.s[0], ui.s[1]); } catch (_) {} }
    }
  }
  function renderAll() {
    const ui = tbCaptureUi();
    tbRun(TB._before, 'before');
    renderCore();
    tbRun(TB._after, 'after');
    tbRestoreUi(ui);
    tbLastTab = state.activeTab;
  }

  function renderCore() {
    renderUserBar();
    renderTopBar();
    $$('[data-tab]').forEach(btn => {
      btn.classList.toggle('active', btn.dataset.tab === state.activeTab);
    });

    $$('#mobile-nav [data-more]').forEach(btn => btn.classList.toggle('active', MORE_TABS.includes(state.activeTab)));

    const container = $('#tab-content');
    if (!isLoggedIn()) { if (window.TBTheme) window.TBTheme.setTrip(null, null); renderAuthGate(); return; }
    const trip = currentTrip();
    if (window.TBTheme) window.TBTheme.setTrip(trip ? trip.id : null, trip ? trip.theme_color : null);
    if (!trip) {
      container.innerHTML = `
        <div class="card glass empty-state">
          ${window.iconHtml('plane')}
          <h2 style="margin:8px 0;">ยังไม่มีทริปในบัญชีนี้</h2>
          <p style="margin-bottom:16px;">สร้างทริปแรกของคุณ หรือขอลิงก์เชิญจากหัวหน้าทริปเพื่อเข้าร่วมทริปของเพื่อน</p>
          <div style="display:flex;gap:8px;justify-content:center;flex-wrap:wrap;">
            <button class="btn btn-primary" onclick="window.TripApp.openTripModal()">+ สร้างทริปแรกของคุณ</button>
          </div>
        </div>`;
      return;
    }

    if (TB._pages[state.activeTab]) TB._pages[state.activeTab](container, trip);
    else if (state.activeTab === 'overview') renderOverview(container, trip);
    else if (state.activeTab === 'itinerary') renderItinerary(container);
    else if (state.activeTab === 'expenses') renderExpenses(container);
    else if (state.activeTab === 'split') renderSplit(container);
    else if (state.activeTab === 'members') renderMembers(container);
    else if (state.activeTab === 'history') renderHistory(container);
  }

  function renderSplit(container) {
    const { totalExpense, net, transfers } = computeBalances();

    container.innerHTML = `
      <div class="grid-2" style="margin-bottom:16px;">
        <div class="card glass">
          <div class="section-header">
            <div class="section-title">${window.iconHtml('split')} สรุปยอดแต่ละคน (รวม ${fmtMoney(totalExpense)})</div>
            <button class="btn btn-glass btn-sm" onclick="window.TripApp.exportCsv()">ส่งออก CSV</button>
          </div>
          ${net.length === 0 ? `<div class="empty-state">ยังไม่มีสมาชิกในทริป</div>` : `
            <div class="item-list">
              ${net.map(n => `
                <div class="list-row">
                  <div class="row-left">
                    ${renderAvatar(n.member)}
                    <div>
                      <div style="font-weight:700;">${esc(n.member.name)}</div>
                      <div style="font-size:0.78rem;color:var(--text-muted);">จ่ายไป ${fmtMoney(n.paid)} • ส่วนที่ต้องรับผิดชอบ ${fmtMoney(n.owed)}</div>
                    </div>
                  </div>
                  <div class="row-right">
                    <strong style="color:${n.balance >= 0 ? '#047857' : '#dc2626'};">
                      ${n.balance >= 0 ? '+' : ''}${fmtMoney(n.balance)}
                    </strong>
                  </div>
                </div>
              `).join('')}
            </div>
          `}
        </div>

        <div class="card glass">
          <div class="section-header">
            <div class="section-title">${window.iconHtml('wallet')} ใครต้องโอนใคร (อัตโนมัติ)</div>
          </div>
          ${transfers.length === 0 ? `
            <div class="empty-state">
              ${window.iconHtml('split')}
              <p>เคลียร์ยอดครบถ้วนแล้ว ไม่มีรายการค้างโอน</p>
            </div>
          ` : `
            <div class="item-list">
              ${transfers.map(t => `
                <div class="list-row">
                  <div class="row-left">
                    ${renderAvatar(t.from)}
                    <div>
                      <div style="font-weight:700;">${esc(t.from.name)} ➜ ${esc(t.to.name)}</div>
                      <div style="font-size:0.8rem;color:var(--text-muted);">ต้องโอน ${fmtMoney(t.amount)}</div>
                    </div>
                  </div>
                  <div class="row-right">
                    <button class="btn btn-primary btn-sm" onclick="window.TripApp.settleTransfer('${t.from.id}','${t.to.id}',${t.amount})">จ่ายคืนแล้ว</button>
                  </div>
                </div>
              `).join('')}
            </div>
          `}

          ${state.settlements.length > 0 ? `
            <div style="margin-top:18px;">
              <div style="font-weight:700;font-size:0.9rem;margin-bottom:8px;">ประวัติการโอนคืนในทริปนี้</div>
              <div class="item-list">
                ${state.settlements.map(s => {
                  const f = state.members.find(m => m.id === s.from_member_id);
                  const t = state.members.find(m => m.id === s.to_member_id);
                  return `
                    <div class="list-row" style="padding:10px 12px;">
                      <div class="row-left">
                        <div style="font-size:0.84rem;">
                          <strong>${esc(f?.name || '?')}</strong> โอนให้ <strong>${esc(t?.name || '?')}</strong> • <strong>${fmtMoney(s.amount_base)}</strong>
                          <div style="font-size:0.74rem;color:var(--text-muted);">${fmtDateTime(s.paid_at)}</div>
                        </div>
                      </div>
                      ${canEditRow(s) ? `<button class="btn btn-danger-soft btn-sm" onclick="window.TripApp.deleteSettlement('${s.id}')">ยกเลิก</button>` : ''}
                    </div>`;
                }).join('')}
              </div>
            </div>
          ` : ''}
        </div>
      </div>
    `;
  }

  function renderHistory(container) {
    const filtered = state.logs.filter(l => state.logFilterType === 'all' || l.entity_type === state.logFilterType);
    container.innerHTML = `
      <div class="card glass">
        <div class="section-header">
          <div class="section-title">${window.iconHtml('history')} ประวัติการทำรายการทั้งหมด</div>
          <select class="input" style="max-width:200px;" onchange="window.TripApp.setLogFilter(this.value)">
            <option value="all" ${state.logFilterType === 'all' ? 'selected' : ''}>ทุกประเภท</option>
            <option value="trip" ${state.logFilterType === 'trip' ? 'selected' : ''}>ทริป</option>
            <option value="itinerary" ${state.logFilterType === 'itinerary' ? 'selected' : ''}>ตารางเที่ยว</option>
            <option value="expense" ${state.logFilterType === 'expense' ? 'selected' : ''}>บิล</option>
            <option value="category" ${state.logFilterType === 'category' ? 'selected' : ''}>หมวดหมู่</option>
            <option value="member" ${state.logFilterType === 'member' ? 'selected' : ''}>สมาชิก</option>
            <option value="settlement" ${state.logFilterType === 'settlement' ? 'selected' : ''}>การโอนคืน</option>
          </select>
        </div>
        ${filtered.length === 0 ? `<div class="empty-state">ยังไม่มีประวัติการทำรายการ</div>` : `
          <div class="item-list">
            ${filtered.slice(0, state.logShow).map(l => `
              <div class="list-row">
                <div class="row-left">
                  <span class="tag">${esc(l.action)}</span>
                  <div>
                    <div style="font-weight:600;font-size:0.93rem;">${esc(tbLogText(l))}</div>
                    <div style="font-size:0.78rem;color:var(--text-muted);">โดย <strong>${esc(l.actor_name)}</strong> • ${fmtDateTime(l.created_at)}</div>
                  </div>
                </div>
              </div>
            `).join('')}
          </div>
          ${(filtered.length > state.logShow || state.logsMore) ? `<div style="text-align:center;margin-top:14px;"><button class="btn btn-ghost" id="btn-log-more" onclick="window.TripApp.moreLogs()">ดูเพิ่ม${filtered.length > state.logShow ? ` (${Math.min(20, filtered.length - state.logShow)} รายการ)` : ''}</button></div>` : ''}
        `}
      </div>
    `;
  }
