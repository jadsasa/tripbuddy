// TripBuddy part 2/4
'use strict';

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

    const sel = $('#active-actor-select');
    if (state.members.length === 0) {
      sel.innerHTML = '<option value="สมาชิก">สมาชิก</option>';
    } else {
      sel.innerHTML = state.members.map(m => `<option value="${esc(m.name)}" ${m.name === state.actorName ? 'selected' : ''}>${esc(m.name)}</option>`).join('');
    }
    const linked = !!myMember();
    sel.disabled = linked;
    sel.title = linked ? 'ระบบบันทึกในชื่อบัญชีที่ล็อกอินอยู่โดยอัตโนมัติ' : 'เลือกชื่อของคุณเพื่อบันทึกว่าใครเป็นคนอัปเดต';
  }

  function renderAll() {
    renderUserBar();
    renderTopBar();
    $$('[data-tab]').forEach(btn => {
      btn.classList.toggle('active', btn.dataset.tab === state.activeTab);
    });

    const container = $('#tab-content');
    if (!isLoggedIn()) { renderAuthGate(); return; }
    const trip = currentTrip();
    if (!trip) {
      container.innerHTML = `
        <div class="card glass empty-state">
          ${window.iconHtml('plane')}
          <h2 style="margin:8px 0;">ยังไม่มีทริปในบัญชีนี้</h2>
          <p style="margin-bottom:16px;">สร้างทริปใหม่ หรือเข้าร่วมทริปด้วยรหัส/ลิงก์ที่เพื่อนแชร์ให้ (ต้องล็อกอินแล้ว)</p>
          <div style="display:flex;gap:8px;justify-content:center;flex-wrap:wrap;">
            <button class="btn btn-primary" onclick="window.TripApp.openTripModal()">+ สร้างทริปแรกของคุณ</button>
            <button class="btn btn-glass" onclick="window.TripApp.openTripManager()">เข้าร่วมด้วยรหัสทริป</button>
          </div>
        </div>`;
      return;
    }

    if (state.activeTab === 'overview') renderOverview(container, trip);
    else if (state.activeTab === 'itinerary') renderItinerary(container);
    else if (state.activeTab === 'expenses') renderExpenses(container);
    else if (state.activeTab === 'split') renderSplit(container);
    else if (state.activeTab === 'members') renderMembers(container);
    else if (state.activeTab === 'history') renderHistory(container);
  }

  function renderOverview(container, trip) {
    const { totalExpense, transfers } = computeBalances();
    const perPerson = state.members.length ? totalExpense / state.members.length : 0;

    // Category breakdown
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

    container.innerHTML = `
      <div class="grid-kpi" style="margin-bottom:16px;">
        <div class="card glass kpi-card">
          <div class="kpi-icon">${window.iconHtml('wallet')}</div>
          <div>
            <div class="kpi-label">ยอดใช้จ่ายรวม</div>
            <div class="kpi-value">${fmtMoney(totalExpense)}</div>
          </div>
        </div>
        <div class="card glass kpi-card">
          <div class="kpi-icon">${window.iconHtml('split')}</div>
          <div>
            <div class="kpi-label">เฉลี่ยต่อคน (${state.members.length} คน)</div>
            <div class="kpi-value">${fmtMoney(perPerson)}</div>
          </div>
        </div>
        <div class="card glass kpi-card">
          <div class="kpi-icon">${window.iconHtml('calendar')}</div>
          <div>
            <div class="kpi-label">กิจกรรมในตาราง</div>
            <div class="kpi-value">${state.itinerary.length} รายการ</div>
          </div>
        </div>
        <div class="card glass kpi-card">
          <div class="kpi-icon">${window.iconHtml('camera')}</div>
          <div>
            <div class="kpi-label">บิล &amp; รายจ่าย</div>
            <div class="kpi-value">${state.expenses.length} บิล</div>
          </div>
        </div>
      </div>

      <div class="grid-2" style="margin-bottom:16px;">
        <div class="card glass">
          <div class="section-header">
            <div class="section-title">${window.iconHtml('plane')} ข้อมูลทริป</div>
            <div style="display:flex;gap:6px;">
              ${isTripOwner(trip) ? `<button class="btn btn-glass btn-sm" onclick="window.TripApp.openTripModal('${trip.id}')">แก้ไขทริป</button>
              <button class="btn btn-glass btn-sm" onclick="window.TripApp.toggleArchive('${trip.id}')">${trip.status === 'archived' ? 'กู้คืนทริป' : 'เก็บเข้าประวัติ'}</button>` : ''}
              <button class="btn btn-glass btn-sm" onclick="window.TripApp.exportCsv()">ส่งออก CSV</button>
              <button class="btn btn-glass btn-sm" onclick="window.TripApp.printTripSummary()">พิมพ์ / PDF</button>
              <button class="btn btn-glass btn-sm" onclick="window.TripApp.copyTripSummary()">คัดลอกสรุป</button>
            </div>
          </div>
          <div style="display:flex;flex-direction:column;gap:8px;font-size:0.92rem;">
            <div><strong>ปลายทาง:</strong> ${esc(trip.destination || '-')}</div>
            <div><strong>วันที่:</strong> ${fmtDate(trip.start_date)} — ${fmtDate(trip.end_date)}</div>
            <div><strong>สกุลเงินหลัก:</strong> ${esc(trip.base_currency)}</div>
            ${trip.notes ? `<div style="color:var(--text-secondary);background:rgba(255,255,255,0.45);padding:10px 12px;border-radius:12px;">${esc(trip.notes)}</div>` : ''}
          </div>
          <div style="margin-top:14px;display:flex;gap:8px;flex-wrap:wrap;">
            <button class="btn btn-primary btn-sm" onclick="window.TripApp.openItineraryModal()">+ เพิ่มกิจกรรม</button>
            <button class="btn btn-pink btn-sm" onclick="window.TripApp.openExpenseModal()">+ แนบรูปบิล/รายจ่าย</button>
            <button class="btn btn-glass btn-sm" onclick="window.TripApp.openMemberModal()">+ เพิ่มสมาชิก</button>
          </div>
        </div>

        <div class="card glass">
          <div class="section-header">
            <div class="section-title">${window.iconHtml('wallet')} สรุปค่าใช้จ่ายตามหมวดหมู่</div>
            <button class="btn btn-glass btn-sm" onclick="window.TripApp.openCategoryManager()">จัดการหมวดหมู่</button>
          </div>
          ${catRows.length === 0 ? `<div class="empty-state" style="padding:16px;">ยังไม่มีรายจ่าย</div>` : catRows.map(r => `
            <div class="bar-row">
              <div class="bar-label-line">
                <span style="display:inline-flex;align-items:center;gap:6px;">
                  <span style="width:20px;height:20px;display:inline-flex;">${window.iconHtml(r.cat.icon)}</span>
                  ${esc(r.cat.name)}
                </span>
                <span>${fmtMoney(r.amt)} (${r.pct}%)</span>
              </div>
              <div class="bar-track">
                <div class="bar-fill" style="width:${r.pct}%;background:${esc(r.cat.color || '#6366f1')};"></div>
              </div>
            </div>
          `).join('')}
        </div>
      </div>

      <div class="grid-2">
        <div class="card glass">
          <div class="section-header">
            <div class="section-title">${window.iconHtml('split')} สรุปยอดที่ต้องเคลียร์</div>
            <button class="btn btn-glass btn-sm" onclick="window.TripApp.setTab('split')">ดูทั้งหมด</button>
          </div>
          ${transfers.length === 0
            ? `<div class="empty-state" style="padding:16px;">ยอดเงินลงตัวแล้ว ไม่มีใครค้างจ่าย</div>`
            : `<div class="item-list">${transfers.slice(0, 4).map(t => `
              <div class="list-row">
                <div class="row-left">
                  ${renderAvatar(t.from)}
                  <div>
                    <div style="font-weight:600;">${esc(t.from.name)} ➜ ${esc(t.to.name)}</div>
                    <div style="font-size:0.8rem;color:var(--text-muted);">โอนคืนส่วนต่าง</div>
                  </div>
                </div>
                <div class="row-right">
                  <strong style="color:var(--accent-primary);">${fmtMoney(t.amount)}</strong>
                </div>
              </div>`).join('')}</div>`}
        </div>

        <div class="card glass">
          <div class="section-header">
            <div class="section-title">${window.iconHtml('history')} อัปเดตล่าสุดแบบ Real-time</div>
            <button class="btn btn-glass btn-sm" onclick="window.TripApp.setTab('history')">ดูประวัติ</button>
          </div>
          ${state.logs.length === 0
            ? `<div class="empty-state" style="padding:16px;">ยังไม่มีประวัติรายการ</div>`
            : `<div class="item-list">${state.logs.slice(0, 4).map(l => `
              <div class="list-row">
                <div class="row-left">
                  <div>
                    <div style="font-size:0.9rem;font-weight:500;">${esc(l.summary)}</div>
                    <div style="font-size:0.76rem;color:var(--text-muted);">โดย ${esc(l.actor_name)} • ${fmtDateTime(l.created_at)}</div>
                  </div>
                </div>
              </div>`).join('')}</div>`}
        </div>
      </div>
    `;
  }

  function renderItinerary(container) {
    // Group by day_date
    const groups = {};
    state.itinerary.forEach(item => {
      const d = item.day_date || 'ไม่ระบุวัน';
      if (!groups[d]) groups[d] = [];
      groups[d].push(item);
    });
    const dates = Object.keys(groups).sort();

    container.innerHTML = `
      <div class="card glass">
        <div class="section-header">
          <div class="section-title">${window.iconHtml('calendar')} ตารางเที่ยว วัน เวลา สถานที่ และกิจกรรม</div>
          <button class="btn btn-primary" onclick="window.TripApp.openItineraryModal()">+ เพิ่มกิจกรรม</button>
        </div>
        ${dates.length === 0 ? `
          <div class="empty-state">
            ${window.iconHtml('calendar')}
            <p>ยังไม่มีตารางกิจกรรม กด "+ เพิ่มกิจกรรม" เพื่อวางแผนวัน เวลา และสถานที่</p>
          </div>
        ` : dates.map(d => `
          <div class="day-group">
            <div class="day-badge">📅 ${fmtDate(d)}</div>
            ${groups[d].map(item => `
              <div class="timeline-card">
                <div class="row-left" style="align-items:flex-start;">
                  <div class="time-pill">${esc(item.time_start || '--:--')}${item.time_end ? ' - ' + esc(item.time_end) : ''}</div>
                  <div style="min-width:0;">
                    <div style="font-weight:700;font-size:1rem;">${esc(item.activity)}</div>
                    <div style="font-size:0.86rem;color:var(--accent-primary);font-weight:500;">📍 ${esc(item.location || 'ไม่ระบุสถานที่')}</div>
                    ${item.notes ? `<div style="font-size:0.82rem;color:var(--text-secondary);margin-top:3px;">${esc(item.notes)}</div>` : ''}
                    <div style="font-size:0.74rem;color:var(--text-muted);margin-top:4px;">อัปเดตโดย ${esc(item.updated_by || 'สมาชิก')}</div>
                  </div>
                </div>
                <div class="row-right">
                  <button class="btn btn-glass btn-sm" onclick="window.TripApp.openItineraryModal('${item.id}')">แก้ไข</button>
                  ${canEditRow(item) ? `<button class="btn btn-danger-soft btn-sm" onclick="window.TripApp.deleteItinerary('${item.id}')">ลบ</button>` : ''}
                </div>
              </div>
            `).join('')}
          </div>
        `).join('')}
      </div>
    `;
  }

  function renderExpenses(container) {
    const filtered = state.expenses.filter(e => {
      const okCat = state.expenseFilterCat === 'all' || e.category_id === state.expenseFilterCat;
      const q = state.expenseSearch.trim().toLowerCase();
      const okQ = !q || e.title.toLowerCase().includes(q) || (e.notes || '').toLowerCase().includes(q);
      return okCat && okQ;
    });

    container.innerHTML = `
      <div class="card glass">
        <div class="section-header">
          <div class="section-title">${window.iconHtml('wallet')} รายจ่าย &amp; แนบรูปบิล</div>
          <div style="display:flex;gap:8px;flex-wrap:wrap;">
            <button class="btn btn-glass btn-sm" onclick="window.TripApp.exportCsv()">ส่งออก CSV (Excel)</button>
            <button class="btn btn-glass btn-sm" onclick="window.TripApp.openCategoryManager()">จัดการหมวดหมู่</button>
            <button class="btn btn-pink" onclick="window.TripApp.openExpenseModal()">+ แนบรูปบิล / เพิ่มรายจ่าย</button>
          </div>
        </div>

        <div style="display:flex;gap:10px;flex-wrap:wrap;margin-bottom:14px;">
          <input class="input" style="max-width:260px;" type="search" placeholder="ค้นหารายการ..." value="${esc(state.expenseSearch)}" oninput="window.TripApp.setExpenseSearch(this.value)" />
          <select class="input" style="max-width:220px;" onchange="window.TripApp.setExpenseCat(this.value)">
            <option value="all" ${state.expenseFilterCat === 'all' ? 'selected' : ''}>ทุกหมวดหมู่</option>
            ${state.categories.map(c => `<option value="${c.id}" ${state.expenseFilterCat === c.id ? 'selected' : ''}>${esc(c.name)}</option>`).join('')}
          </select>
        </div>

        ${filtered.length === 0 ? `
          <div class="empty-state">
            ${window.iconHtml('camera')}
            <p>ยังไม่มีรายการค่าใช้จ่าย กด "+ แนบรูปบิล / เพิ่มรายจ่าย" เพื่อบันทึก</p>
          </div>
        ` : `<div class="item-list">
          ${filtered.map(exp => {
            const cat = state.categories.find(c => c.id === exp.category_id) || { name: 'อื่นๆ', icon: 'other', color: '#94a3b8' };
            const payer = state.members.find(m => m.id === exp.paid_by);
            const splitCount = exp.split_type === 'custom'
              ? Object.keys(exp.split_amounts || {}).length
              : (Array.isArray(exp.split_members) && exp.split_members.length ? exp.split_members.length : state.members.length);
            return `
              <div class="list-row">
                <div class="row-left">
                  <div class="kpi-icon" style="width:44px;height:44px;background:${esc(cat.color)}22;">${window.iconHtml(cat.icon)}</div>
                  <div style="min-width:0;">
                    <div style="font-weight:700;font-size:0.98rem;">${esc(exp.title)}</div>
                    <div style="font-size:0.8rem;color:var(--text-secondary);">
                      <span class="tag">${esc(cat.name)}</span>
                      • จ่ายโดย <strong>${esc(payer?.name || 'ไม่ระบุ')}</strong>
                      • หาร ${splitCount} คน
                      • ${fmtDate(exp.expense_date)}
                    </div>
                    ${exp.notes ? `<div style="font-size:0.78rem;color:var(--text-muted);margin-top:2px;">${esc(exp.notes)}</div>` : ''}
                  </div>
                </div>
                <div class="row-right">
                  ${exp.bill_image_url ? `<img class="bill-thumb" ${imgSrcAttr(exp.bill_image_url)} alt="รูปบิล" onclick="window.TripApp.viewImage('${esc(exp.bill_image_url)}', '${esc(exp.title)}')" title="กดดูรูปบิล" />` : ''}
                  <div style="text-align:right;margin-right:4px;">
                    <div style="font-weight:700;font-size:1.05rem;color:var(--text-primary);">${fmtMoney(exp.amount_base)}</div>
                    ${exp.currency !== (currentTrip()?.base_currency || 'THB') ? `<div style="font-size:0.74rem;color:var(--text-muted);">${fmtMoney(exp.amount, exp.currency)}</div>` : ''}
                  </div>
                  ${canEditRow(exp) ? `<button class="btn btn-glass btn-sm" onclick="window.TripApp.openExpenseModal('${exp.id}')">แก้ไข</button>
                  <button class="btn btn-danger-soft btn-sm" onclick="window.TripApp.deleteExpense('${exp.id}')">ลบ</button>` : ''}
                </div>
              </div>
            `;
          }).join('')}
        </div>`}
      </div>
    `;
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
            <div class="section-title">${window.iconHtml('wallet')} ใครต้องโอนให้ใคร (อัตโนมัติ)</div>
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

  function renderMembers(container) {
    container.innerHTML = `
      <div class="card glass">
        <div class="section-header">
          <div class="section-title">${window.iconHtml('users')} สมาชิกในทริป (${state.members.length} คน)</div>
          <button class="btn btn-primary" onclick="window.TripApp.openMemberModal()">+ เพิ่มสมาชิก</button>
        </div>
        ${state.members.length === 0 ? `
          <div class="empty-state">
            ${window.iconHtml('users')}
            <p>ยังไม่มีสมาชิก กด "+ เพิ่มสมาชิก" เพื่อเพิ่มเพื่อนและใส่รูปโปรไฟล์</p>
          </div>
        ` : `<div class="grid-3">
          ${state.members.map(m => `
            <div class="card glass-soft" style="display:flex;flex-direction:column;gap:12px;">
              <div style="display:flex;align-items:center;gap:12px;">
                ${renderAvatar(m, 'avatar-lg')}
                <div style="min-width:0;">
                  <div style="font-weight:700;font-size:1.05rem;">${esc(m.name)}</div>
                  <div class="tag">${esc(m.role || 'สมาชิก')}</div>
                  ${m.user_id ? `<div class="tag tag-active" style="margin-left:4px;" title="ผูกกับบัญชีผู้ใช้ในระบบ">${m.user_id === state.user?.id ? 'บัญชีของฉัน' : 'มีบัญชี'}</div>` : ''}
                </div>
              </div>
              <div style="display:flex;gap:8px;justify-content:flex-end;">
                ${(canEditRow(m) || m.user_id === state.user?.id) ? `<button class="btn btn-glass btn-sm" onclick="window.TripApp.openMemberModal('${m.id}')">แก้ไข / ใส่รูป</button>` : ''}
                ${canEditRow(m) ? `<button class="btn btn-danger-soft btn-sm" onclick="window.TripApp.deleteMember('${m.id}')">ลบ</button>` : ''}
              </div>
            </div>
          `).join('')}
        </div>`}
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
            <option value="expense" ${state.logFilterType === 'expense' ? 'selected' : ''}>รายจ่าย</option>
            <option value="category" ${state.logFilterType === 'category' ? 'selected' : ''}>หมวดหมู่</option>
            <option value="member" ${state.logFilterType === 'member' ? 'selected' : ''}>สมาชิก</option>
            <option value="settlement" ${state.logFilterType === 'settlement' ? 'selected' : ''}>การโอนคืน</option>
          </select>
        </div>
        ${filtered.length === 0 ? `<div class="empty-state">ยังไม่มีประวัติการทำรายการ</div>` : `
          <div class="item-list">
            ${filtered.map(l => `
              <div class="list-row">
                <div class="row-left">
                  <span class="tag">${esc(l.action)}</span>
                  <div>
                    <div style="font-weight:600;font-size:0.93rem;">${esc(l.summary)}</div>
                    <div style="font-size:0.78rem;color:var(--text-muted);">โดย <strong>${esc(l.actor_name)}</strong> • ${fmtDateTime(l.created_at)}</div>
                  </div>
                </div>
              </div>
            `).join('')}
          </div>
        `}
      </div>
    `;
  }
