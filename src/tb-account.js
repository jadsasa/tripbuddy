// TripBuddy — บัญชีและสมาชิก: บังคับเปลี่ยนรหัสผ่าน, บทบาท, สิทธิ์ 3 ระดับ, ออก/โอนเจ้าของ, แผง Admin
'use strict';

// ===================== บังคับเปลี่ยนรหัสผ่านครั้งแรก (profiles.must_change_password) ทำงานโดยครอบฟังก์ชันเดิมใน part 1-4 (ฟังก์ชันระดับบนสุดเป็น global จึงแทนที่ได้) =====================
(function () {
  const origRunAfterLogin = runAfterLogin;
  const origCloseModal = closeModal;
  const origLogout = logout;
  let checking = false;

  function guardedClose() {
    if (state.forcePw) return; // ปิดไม่ได้จนกว่าจะเปลี่ยนรหัสผ่านสำเร็จ
    return origCloseModal();
  }

  function openForcedPasswordChange() {
    state.forcePw = true;
    openModal('ตั้งรหัสผ่านใหม่ก่อนใช้งาน', `
      <p style="margin:0 0 10px;">ผู้ดูแลระบบตั้งรหัสผ่านชั่วคราวให้คุณ กรุณาตั้งรหัสผ่านใหม่ของคุณเองก่อนเริ่มใช้งาน</p>
      <form id="pw-form" class="form-grid">
        <div class="field form-full"><label>รหัสผ่านชั่วคราว (ที่ได้รับจากผู้ดูแลระบบ) *</label>
          <input class="input" type="password" name="old" required autocomplete="current-password" /></div>
        <div class="field"><label>รหัสผ่านใหม่ (อย่างน้อย 6 ตัว) *</label>
          <input class="input" type="password" name="new1" required minlength="6" autocomplete="new-password" /></div>
        <div class="field"><label>ยืนยันรหัสผ่านใหม่ *</label>
          <input class="input" type="password" name="new2" required minlength="6" autocomplete="new-password" /></div>
        <div class="form-full" style="display:flex;justify-content:flex-end;gap:8px;">
          <button type="button" class="btn btn-glass" id="pw-logout">ออกจากระบบ</button>
          <button type="submit" class="btn btn-primary">บันทึกรหัสผ่านใหม่</button>
        </div>
      </form>`);
    $('#pw-logout').onclick = () => logoutWrapped();
    $('#pw-form').onsubmit = async (e) => {
      e.preventDefault();
      const fd = new FormData(e.target);
      const oldPw = String(fd.get('old'));
      const newPw = String(fd.get('new1'));
      if (newPw !== String(fd.get('new2'))) return toast('รหัสผ่านใหม่และยืนยันไม่ตรงกัน');
      if (newPw.length < 6) return toast(authErrorText('password_too_short'));
      if (newPw === oldPw) return toast('รหัสผ่านใหม่ต้องไม่ซ้ำกับรหัสผ่านชั่วคราว');
      const { error } = await state.sb.rpc('change_my_password', { p_old: oldPw, p_new: newPw });
      if (error) return toast('เปลี่ยนรหัสผ่านไม่สำเร็จ: ' + authErrorText(error));
      state.forcePw = false;
      origCloseModal();
      toast('ตั้งรหัสผ่านใหม่เรียบร้อยแล้ว');
    };
  }

  async function checkMustChange() {
    if (checking || state.forcePw || !isLoggedIn()) return;
    checking = true;
    try {
      const { data, error } = await state.sb.from('profiles')
        .select('must_change_password').eq('id', state.user.id).maybeSingle();
      if (!error && data && data.must_change_password === true) openForcedPasswordChange();
    } finally { checking = false; }
  }

  async function runAfterLoginWrapped() {
    await origRunAfterLogin();
    await checkMustChange();
  }

  async function logoutWrapped() {
    state.forcePw = false;
    origCloseModal();
    return origLogout();
  }

  // แทนที่ฟังก์ชัน global (ทุกจุดที่เรียกด้วยชื่อจะได้ตัวใหม่)
  window.runAfterLogin = runAfterLoginWrapped;
  window.closeModal = guardedClose;
  window.logout = logoutWrapped;
  if (window.TripApp) {
    window.TripApp.closeModal = guardedClose;
    window.TripApp.logout = logoutWrapped;
  }
})();

// ===================== บทบาทสมาชิก (ป้ายแสดงผล): เลือกจากเมนูแทนการพิมพ์ =====================
(function () {
  const origOpenMemberModal = openMemberModal;
  const ROLE_PRESETS = ['สมาชิก', 'คนขับรถ', 'ช่างภาพ', 'คนดูแลเงิน', 'คนจองที่พัก', 'ผู้นำทาง'];

  // ช่อง "บทบาท" ตอนแก้ไขสมาชิก: เปลี่ยนจากพิมพ์เองเป็นเมนูเลือก
  function roleDropdown() {
    const input = $('#member-form input[name="role"]');
    if (!input || $('#role-select')) return;
    const cur = (input.value || 'สมาชิก').trim();
    const roles = ROLE_PRESETS.includes(cur) ? ROLE_PRESETS : [cur, ...ROLE_PRESETS]; // คงบทบาทเดิมที่เคยตั้งไว้
    const sel = document.createElement('select');
    sel.id = 'role-select';
    sel.className = 'input';
    sel.innerHTML = roles.map(r => `<option value="${esc(r)}">${esc(r)}</option>`).join('');
    sel.value = cur;
    input.parentNode.insertBefore(sel, input);
    input.style.display = 'none';
    sel.onchange = () => { input.value = sel.value; };
  }

  function openMemberModalWrapped(memberId = null) {
    if (!memberId) return origOpenMemberModal(memberId); // หน้าต่างเลือกผู้ใช้อยู่ในส่วนจัดการสมาชิก
    origOpenMemberModal(memberId);
    roleDropdown();
  }

  window.openMemberModal = openMemberModalWrapped;
  if (window.TripApp) window.TripApp.openMemberModal = openMemberModalWrapped;
})();

// ===================== จัดการสมาชิกแบบมีบัญชีเท่านั้น, สิทธิ์ 3 ระดับ, ออกจากทริป/โอนเจ้าของ, สร้างผู้ใช้หลายคน, ภาพรวมสมาชิก (Admin) =====================
(function () {
  const ACCESS_LABEL = { owner: '👑 หัวหน้าทริป', member: 'สมาชิก', viewer: 'ผู้ดูอย่างเดียว' };
  const EXTRA_ERRORS = {
    not_owner: 'เฉพาะหัวหน้าทริปหรือผู้ดูแลระบบเท่านั้นที่ทำรายการนี้ได้',
    not_member: 'ผู้ใช้นี้ไม่ได้เป็นสมาชิกของทริป',
    cannot_leave_as_owner: 'หัวหน้าทริปออกจากทริปไม่ได้ ต้องโอนหัวหน้าทริปให้สมาชิกคนอื่นก่อน',
    cannot_change_owner: 'เปลี่ยนสิทธิ์ของหัวหน้าทริปไม่ได้',
    member_not_found: 'ไม่พบสมาชิกคนนี้',
    cannot_remove_owner: 'ไม่สามารถนำหัวหน้าทริปออกได้'
  };

  state.access = state.access || {};

  // ---------- ข้อความ error ภาษาไทยเพิ่มเติม ----------
  const origAuthErrorText = authErrorText;
  window.authErrorText = function (err) {
    const raw = String(err?.message || err || '');
    for (const k of Object.keys(EXTRA_ERRORS)) { if (raw.includes(k)) return EXTRA_ERRORS[k]; }
    return origAuthErrorText(err);
  };

  const isViewer = () => state.myRole === 'viewer';
  const canManage = () => isAdmin() || isTripOwner();
  const money = (n) => { try { return fmtMoney(n); } catch (_) { return String(Math.round(n * 100) / 100); } };

  // ---------- โหลดสิทธิ์ของสมาชิกทุกคนในทริป ----------
  const origLoadTripDetails = loadTripDetails;
  window.loadTripDetails = async function (tripId) {
    await origLoadTripDetails(tripId);
    if (!tripId || !state.sb || state.currentTripId !== tripId) return;
    try {
      const { data } = await state.sb.from('trip_memberships').select('user_id, role').eq('trip_id', tripId);
      const map = {};
      (data || []).forEach(r => { map[r.user_id] = r.role; });
      state.access = map;
      renderAll();
    } catch (_) { /* ใช้ค่าเดิม */ }
  };

  // ---------- โหมดผู้ดูอย่างเดียว ----------
  const style = document.createElement('style');
  style.textContent = `
    body.is-viewer [onclick*="openExpenseModal"],
    body.is-viewer [onclick*="openItineraryModal"],
    body.is-viewer [onclick*="openMemberModal"],
    body.is-viewer [onclick*="openCategoryManager"],
    body.is-viewer [onclick*="settleTransfer"],
    body.is-viewer [onclick*="deleteExpense"],
    body.is-viewer [onclick*="deleteItinerary"] { display: none !important; }
    .member-left { opacity: .55; }
    .member-actions { display:flex; gap:6px; justify-content:flex-end; flex-wrap:wrap; }
    .access-select { max-width: 150px; padding: 4px 8px; font-size: .82rem; }
    .viewer-banner { margin-bottom: 12px; padding: 10px 14px; font-size: .9rem; }
  `;
  document.head.appendChild(style);

  const origRenderAll = renderAll;
  window.renderAll = function () {
    origRenderAll();
    document.body.classList.toggle('is-viewer', isViewer());
    if (isViewer()) {
      const c = $('#tab-content');
      if (c && !c.querySelector('.viewer-banner')) {
        c.insertAdjacentHTML('afterbegin', '<div class="card glass-soft viewer-banner">คุณเป็น <strong>ผู้ดูอย่างเดียว</strong> ในทริปนี้ ดูข้อมูลได้แต่แก้ไขหรือเพิ่มรายการไม่ได้</div>');
      }
    }
  };

  function guard(name) {
    const o = window[name];
    if (typeof o !== 'function') return;
    const g = function (...a) {
      if (isViewer()) return toast('คุณเป็น "ผู้ดูอย่างเดียว" ในทริปนี้ แก้ไขไม่ได้');
      return o.apply(this, a);
    };
    window[name] = g;
    if (window.TripApp && window.TripApp[name]) window.TripApp[name] = g;
  }

  // ---------- ฟอร์มรายจ่าย: ไม่แสดงคนที่ออกจากทริปแล้ว (ยกเว้นที่เกี่ยวข้องกับรายการที่กำลังแก้) ----------
  const origOpenExpenseModal = openExpenseModal;
  window.openExpenseModal = function (expId = null) {
    if (isViewer()) return toast('คุณเป็น "ผู้ดูอย่างเดียว" ในทริปนี้ แก้ไขไม่ได้');
    const exp = expId ? state.expenses.find(x => x.id === expId) : null;
    const keep = new Set();
    if (exp) {
      if (exp.paid_by) keep.add(exp.paid_by);
      (Array.isArray(exp.split_members) ? exp.split_members : []).forEach(id => keep.add(id));
      Object.keys(exp.split_amounts || {}).forEach(id => keep.add(id));
    }
    const all = state.members;
    state.members = all.filter(m => !m.left_at || keep.has(m.id));
    try { origOpenExpenseModal(expId); } finally { state.members = all; }
  };
  if (window.TripApp) window.TripApp.openExpenseModal = window.openExpenseModal;

  // ---------- เพิ่มสมาชิก: เลือกจากผู้ใช้ในระบบ + เลือกสิทธิ์ ----------
  async function addPicked(tripId, ids, access, btn) {
    if (!ids.length) return toast('ยังไม่ได้เลือกผู้ใช้');
    btn.disabled = true;
    const { data, error } = await state.sb.rpc('add_users_to_trip', { p_trip_id: tripId, p_user_ids: ids, p_access: access });
    if (error) { btn.disabled = false; return toast('เพิ่มสมาชิกไม่สำเร็จ: ' + authErrorText(error)); }
    await loadTripDetails(tripId);
    closeModal();
    toast(`เพิ่มสมาชิก ${data} คนแล้ว`);
  }

  function pickerModal() {
    const trip = currentTrip();
    openModal('เพิ่มสมาชิกในทริป', `
      ${canManage() ? `<button type="button" class="sh-opt" id="pick-invite"><span class="e">💌</span><span><div class="t">ส่งลิงก์เชิญเพื่อน</div><div class="d">เพื่อนกดลิงก์แล้วเข้าทริปได้เลย ถ้ายังไม่มีบัญชีก็สมัครต่อได้ทันที</div></span></button>
      <div class="muted" style="font-size:.85rem;margin:4px 0 10px;">หรือเลือกจากคนที่เคยร่วมทริปกับคุณ</div>` : ''}
      <div class="field" id="pick-access-wrap" style="display:none;margin-bottom:10px;">
        <label>สิทธิ์ของผู้ที่เพิ่ม</label>
        <select class="input" id="pick-access">
          <option value="member">สมาชิก (เพิ่ม/แก้ไขรายการได้)</option>
          <option value="viewer">ผู้ดูอย่างเดียว</option>
        </select>
      </div>
      <div id="pick-users" style="display:flex;flex-direction:column;gap:8px;"></div>
      <div style="display:flex;justify-content:flex-end;gap:8px;margin-top:14px;">
        <button type="button" class="btn btn-glass" onclick="window.TripApp.closeModal()">ปิด</button>
        <button type="button" class="btn btn-primary" id="btn-add-picked" style="display:none;">เพิ่มผู้ใช้ที่เลือก</button>
      </div>`);
    if ($('#pick-invite')) $('#pick-invite').onclick = () => window.TripApp.openInviteModal();
    const list = $('#pick-users');
    const note = (t) => { list.innerHTML = `<div class="muted" style="font-size:.9rem;">${t}</div>`; };
    if (!trip) return note('ยังไม่ได้เลือกทริป');
    if (!canManage()) return note('เฉพาะหัวหน้าทริปหรือผู้ดูแลระบบ (Admin) เท่านั้นที่เพิ่มสมาชิกได้');
    note('กำลังโหลดรายชื่อผู้ใช้...');
    state.sb.rpc('list_addable_users', { p_trip_id: trip.id }).then(({ data, error }) => {
      if (!$('#pick-users')) return;
      if (error) return note('โหลดรายชื่อไม่สำเร็จ: ' + esc(authErrorText(error)));
      if (!Array.isArray(data) || !data.length) return note('ยังไม่มีคนที่เคยร่วมทริปให้เลือก ใช้ลิงก์เชิญด้านบนชวนเพื่อนได้เลย');
      list.innerHTML = data.map(u => `
        <label style="display:flex;align-items:center;gap:10px;cursor:pointer;padding:6px 4px;">
          <input type="checkbox" class="pick-user" value="${esc(u.id)}" />
          <span>${esc(u.display_name)} <span class="muted" style="font-size:.8rem;">@${esc(u.username)}</span></span>
        </label>`).join('');
      $('#pick-access-wrap').style.display = '';
      const addBtn = $('#btn-add-picked');
      addBtn.style.display = '';
      addBtn.onclick = () => addPicked(trip.id, $$('.pick-user:checked').map(c => c.value), $('#pick-access').value, addBtn);
    });
  }

  const prevOpenMemberModal = openMemberModal; // ฟอร์มแก้ไขสมาชิก (จาก app-6)
  window.openMemberModal = function (memberId = null) {
    if (isViewer()) return toast('คุณเป็น "ผู้ดูอย่างเดียว" ในทริปนี้ แก้ไขไม่ได้');
    if (!memberId) return pickerModal();
    return prevOpenMemberModal(memberId);
  };
  if (window.TripApp) window.TripApp.openMemberModal = window.openMemberModal;

  // ---------- แท็บสมาชิก ----------
  function accessOf(m) {
    if (!m.user_id) return null;
    return state.access[m.user_id] || (m.user_id === state.user?.id ? state.myRole : null) || 'member';
  }

  function canTransfer() {
    const meId = state.user?.id;
    return !state.offline && (isAdmin() || (meId && state.access[meId] === 'owner'));
  }

  window.renderMembers = function (container) {
    const active = state.members.filter(m => !m.left_at);
    const left = state.members.filter(m => m.left_at);
    const manage = canManage();
    const meId = state.user?.id;

    const card = (m, isLeft) => {
      const acc = accessOf(m);
      const mine = m.user_id && m.user_id === meId;
      const actions = [];
      if (!isLeft) {
        if (!isViewer() && (canEditRow(m) || mine)) actions.push(`<button class="btn btn-glass btn-sm" onclick="window.TripApp.openMemberModal('${m.id}')">แก้ไข / ใส่รูป</button>`);
        if (manage && m.user_id && acc !== 'owner') {
          actions.push(`<select class="input access-select" onchange="window.TripApp.setMemberAccess('${m.user_id}', this.value)">
            <option value="member" ${acc === 'member' ? 'selected' : ''}>สมาชิก</option>
            <option value="viewer" ${acc === 'viewer' ? 'selected' : ''}>ผู้ดูอย่างเดียว</option></select>`);
          if (canTransfer()) actions.push(`<button class="btn btn-glass btn-sm" onclick="window.TripApp.openTransferOwner('${m.user_id}')">👑 โอนหัวหน้าทริป</button>`);
        }
        if (manage && acc !== 'owner') actions.push(`<button class="btn btn-danger-soft btn-sm" onclick="window.TripApp.removeMember('${m.id}')">นำออก</button>`);
        if (mine && acc !== 'owner') actions.push(`<button class="btn btn-danger-soft btn-sm" onclick="window.TripApp.leaveTripNow()">ออกจากทริป</button>`);
      }
      return `
        <div class="card glass-soft ${isLeft ? 'member-left' : ''}" style="display:flex;flex-direction:column;gap:12px;">
          <div style="display:flex;align-items:center;gap:12px;">
            ${renderAvatar(m, 'avatar-lg')}
            <div style="min-width:0;">
              <div style="font-weight:700;font-size:1.05rem;">${esc(m.name)}</div>
              ${isLeft ? '<div class="tag tag-archived">ออกจากทริปแล้ว</div>'
                : acc ? `<div class="tag ${acc === 'viewer' ? '' : 'tag-active'}" title="สิทธิ์การใช้งานในทริป">${ACCESS_LABEL[acc] || acc}${mine ? ' (ฉัน)' : ''}</div>`
                : '<div class="tag">ไม่มีบัญชี</div>'}
              ${m.role && m.role !== 'สมาชิก' ? `<div style="font-size:.76rem;color:var(--text-muted);margin-top:3px;">🏷️ ${esc(m.role)}</div>` : ''}
            </div>
          </div>
          ${actions.length ? `<div class="member-actions">${actions.join('')}</div>` : ''}
        </div>`;
    };

    container.innerHTML = `
      <div class="card glass">
        <div class="section-header">
          <div class="section-title">${window.iconHtml('users')} สมาชิกในทริป (${active.length} คน)</div>
          <div style="display:flex;gap:8px;flex-wrap:wrap;">
            ${canTransfer() ? '<button class="btn btn-glass" onclick="window.TripApp.openTransferOwner()">👑 โอนหัวหน้าทริป</button>' : ''}
            ${manage ? '<button class="btn btn-primary" onclick="window.TripApp.openMemberModal()">+ เพิ่มสมาชิก</button>' : ''}
          </div>
        </div>
        <div class="hint" style="margin-bottom:10px;">สิทธิ์: <strong>หัวหน้าทริป</strong> จัดการได้ทุกอย่าง • <strong>สมาชิก</strong> เพิ่ม/แก้รายการได้ • <strong>ผู้ดูอย่างเดียว</strong> ดูได้อย่างเดียว</div>
        ${active.length === 0 ? `<div class="empty-state">${window.iconHtml('users')}<p>ยังไม่มีสมาชิก</p></div>`
          : `<div class="grid-3">${active.map(m => card(m, false)).join('')}</div>`}
        ${left.length ? `
          <h4 style="margin:18px 0 8px;">ออกจากทริปแล้ว (${left.length}) <span class="muted" style="font-weight:400;font-size:.8rem;">ประวัติรายจ่ายและยอดหารยังคงอยู่</span></h4>
          <div class="grid-3">${left.map(m => card(m, true)).join('')}</div>` : ''}
      </div>`;
  };

  async function reloadAll(tripId) {
    await loadTrips();
    await loadTripDetails(tripId);
  }

  function balanceNote(memberId) {
    try {
      const row = (computeBalances().net || []).find(x => x.member.id === memberId);
      if (row && Math.abs(row.balance) > 0.5) {
        return row.balance > 0
          ? `\n\n⚠ คนนี้ยังมียอดที่ต้องได้รับคืน ${money(row.balance)} — ควรเคลียร์ยอดก่อน`
          : `\n\n⚠ คนนี้ยังค้างชำระ ${money(-row.balance)} — ควรเคลียร์ยอดก่อน`;
      }
    } catch (_) { /* ignore */ }
    return '';
  }

  Object.assign(window.TripApp, {
    async setMemberAccess(userId, access) {
      const trip = currentTrip(); if (!trip) return;
      const { error } = await state.sb.rpc('set_trip_member_access', { p_trip_id: trip.id, p_user_id: userId, p_role: access });
      if (error) { toast('เปลี่ยนสิทธิ์ไม่สำเร็จ: ' + authErrorText(error)); return loadTripDetails(trip.id); }
      await loadTripDetails(trip.id);
      toast('เปลี่ยนสิทธิ์แล้ว');
    },
    async removeMember(memberId) {
      const trip = currentTrip(); const m = state.members.find(x => x.id === memberId);
      if (!trip || !m) return;
      if (!confirm(`นำ "${m.name}" ออกจากทริปใช่หรือไม่?\n\nถ้าคนนี้มีรายจ่ายหรือการโอนเงินในทริป ระบบจะเก็บประวัติไว้ (แสดงเป็น "ออกจากทริปแล้ว") และไม่ลบข้อมูลการเงิน` + balanceNote(memberId))) return;
      const { data, error } = await state.sb.rpc('remove_trip_member', { p_trip_id: trip.id, p_member_id: memberId });
      if (error) return toast('นำออกไม่สำเร็จ: ' + authErrorText(error));
      await reloadAll(trip.id);
      toast(data === 'left' ? 'ให้ออกจากทริปแล้ว (เก็บประวัติรายจ่ายไว้)' : 'ลบสมาชิกออกแล้ว');
    },
    async deleteMember(memberId) { return window.TripApp.removeMember(memberId); },
    async leaveTripNow() {
      const trip = currentTrip(); if (!trip) return;
      const me = myMember();
      if (!confirm(`ออกจากทริป "${trip.name}" ใช่หรือไม่?\n\nคุณจะไม่เห็นทริปนี้อีก ส่วนประวัติรายจ่ายยังคงอยู่` + (me ? balanceNote(me.id) : ''))) return;
      const { error } = await state.sb.rpc('leave_trip', { p_trip_id: trip.id });
      if (error) return toast('ออกจากทริปไม่สำเร็จ: ' + authErrorText(error));
      await loadTrips();
      if (state.trips.length) await switchTrip(state.trips[0].id);
      else { state.currentTripId = null; state.members = []; state.expenses = []; renderAll(); }
      toast('ออกจากทริปแล้ว');
    },
    openTransferOwner(preselect) {
      const trip = currentTrip(); if (!trip || !canTransfer()) return;
      const meId = state.user?.id;
      const iAmOwner = meId && state.access[meId] === 'owner';
      const cands = state.members.filter(m => !m.left_at && m.user_id && state.access[m.user_id] !== 'owner');
      if (!cands.length) return toast('ยังไม่มีสมาชิกที่มีบัญชีให้โอน เพิ่มสมาชิกหรือส่งลิงก์เชิญก่อน');
      let pick = cands.some(m => m.user_id === preselect) ? preselect : null;
      openModal('👑 โอนหัวหน้าทริป', `
        <p style="margin-bottom:10px;">เลือกคนที่จะเป็นหัวหน้าทริปคนใหม่ หัวหน้าทริปจัดการสมาชิก แก้ไข/ลบทริป และสร้างลิงก์เชิญได้ ทริปหนึ่งมีหัวหน้าได้คนเดียว</p>
        <div class="xfer-list">${cands.map(m => `
          <button type="button" class="xfer-item ${pick === m.user_id ? 'on' : ''}" data-uid="${esc(m.user_id)}">
            ${renderAvatar(m, 'avatar-sm')}<span class="xfer-name">${esc(m.name)}</span>
            <span class="muted" style="font-size:.78rem;">${esc(ACCESS_LABEL[state.access[m.user_id]] || '')}</span>
          </button>`).join('')}</div>
        ${iAmOwner ? `<label class="xfer-leave"><input type="checkbox" id="xfer-leave" /> ออกจากทริปหลังโอน</label>
          <div class="hint">ถ้าไม่ติ๊ก คุณจะยังอยู่ในทริปเป็น "สมาชิก"</div>` : ''}
        <div style="display:flex;justify-content:flex-end;gap:8px;margin-top:14px;">
          <button type="button" class="btn btn-glass" onclick="window.TripApp.closeModal()">ยกเลิก</button>
          <button type="button" class="btn btn-primary" id="xfer-go" ${pick ? '' : 'disabled'}>โอนหัวหน้าทริป</button>
        </div>`);
      $$('#modal-body .xfer-item').forEach(b => b.onclick = () => {
        pick = b.dataset.uid;
        $$('#modal-body .xfer-item').forEach(x => x.classList.toggle('on', x === b));
        $('#xfer-go').disabled = false;
      });
      $('#xfer-go').onclick = async () => {
        const m = cands.find(x => x.user_id === pick); if (!m) return;
        const leave = !!$('#xfer-leave')?.checked;
        if (!confirm(`ยืนยันโอนหัวหน้าทริป "${trip.name}" ให้ "${m.name}"?` + (leave ? '\n\nแล้วคุณจะออกจากทริปนี้' : ''))) return;
        $('#xfer-go').disabled = true;
        const { error } = await state.sb.rpc('transfer_trip_ownership', { p_trip_id: trip.id, p_new_owner: pick });
        if (error) { $('#xfer-go').disabled = false; return toast('โอนหัวหน้าทริปไม่สำเร็จ: ' + authErrorText(error)); }
        closeModal();
        if (leave) {
          const r = await state.sb.rpc('leave_trip', { p_trip_id: trip.id });
          if (r.error) toast('โอนแล้ว แต่ออกจากทริปไม่สำเร็จ: ' + authErrorText(r.error));
          await loadTrips();
          if (state.trips.length) await switchTrip(state.trips[0].id);
          else { state.currentTripId = null; state.members = []; state.expenses = []; renderAll(); }
          toast(`โอนหัวหน้าทริปให้ ${m.name} และออกจากทริปแล้ว`);
          return;
        }
        await reloadAll(trip.id);
        toast(`โอนหัวหน้าทริปให้ ${m.name} แล้ว`);
      };
    },
    transferOwner(userId) { return window.TripApp.openTransferOwner(userId); },
    async openDeleteAccount() {
      if (!state.user) return;
      if (state.offline) return toast('ต้องเชื่อมต่ออินเทอร์เน็ตก่อนลบบัญชี');
      const { data: pv, error } = await state.sb.rpc('my_account_deletion_preview');
      if (error) return toast('ตรวจสอบบัญชีไม่สำเร็จ: ' + authErrorText(error));
      const li = (arr) => arr.map(t => `<li>${esc(t.name)}</li>`).join('');
      const blocked = pv.last_admin || (pv.owner_shared || []).length;
      openModal('🗑️ ลบบัญชีของฉัน', blocked ? `
        ${pv.last_admin ? '<div class="del-warn">คุณเป็นผู้ดูแลระบบ (Admin) คนสุดท้าย ลบบัญชีไม่ได้ ต้องตั้ง Admin คนอื่นก่อน</div>' : ''}
        ${(pv.owner_shared || []).length ? `<div class="del-warn">คุณเป็นหัวหน้าทริปที่ยังมีสมาชิกคนอื่นอยู่ ต้อง <b>โอนหัวหน้าทริป</b> ให้คนอื่นก่อน:
          <ul>${li(pv.owner_shared)}</ul>
          <div class="hint">เปิดทริป → สมาชิกในทริป → 👑 โอนหัวหน้าทริป (ติ๊ก "ออกจากทริปหลังโอน" ได้)</div></div>` : ''}
        <div style="display:flex;justify-content:flex-end;margin-top:14px;"><button type="button" class="btn btn-glass" onclick="window.TripApp.closeModal()">ปิด</button></div>`
      : `
        <p>การลบบัญชี <b>ย้อนกลับไม่ได้</b> และจะเกิดสิ่งต่อไปนี้:</p>
        <ul class="del-list">
          <li>ลบชื่อผู้ใช้ รหัสผ่าน และการตั้งค่าของคุณ ล็อกอินไม่ได้อีก</li>
          ${(pv.owner_solo || []).length ? `<li><b>ลบทริปที่มีคุณคนเดียว</b> พร้อมข้อมูลทั้งหมดในทริป:<ul>${li(pv.owner_solo)}</ul></li>` : ''}
          ${(pv.member_of || []).length ? `<li>ออกจากทริป:<ul>${li(pv.member_of)}</ul>
            <span class="hint">ชื่อคุณยังอยู่ในบิลเก่าของทริปเหล่านี้ เพื่อให้เพื่อนคำนวณเงินได้ถูกต้อง</span></li>` : ''}
        </ul>
        <div class="field" style="margin-top:12px;"><label>พิมพ์คำว่า <b>ลบบัญชี</b> เพื่อยืนยัน</label>
          <input class="input" id="del-confirm" autocomplete="off" /></div>
        <div style="display:flex;justify-content:flex-end;gap:8px;margin-top:12px;">
          <button type="button" class="btn btn-glass" onclick="window.TripApp.closeModal()">ยกเลิก</button>
          <button type="button" class="btn btn-danger" id="del-go" disabled>ลบบัญชีถาวร</button>
        </div>`);
      if (blocked) return;
      const inp = $('#del-confirm'), go = $('#del-go');
      inp.oninput = () => { go.disabled = inp.value.trim() !== 'ลบบัญชี'; };
      go.onclick = async () => {
        go.disabled = true;
        const { error: e2 } = await state.sb.rpc('delete_my_account', { p_confirm: inp.value.trim() });
        if (e2) { go.disabled = false; return toast('ลบบัญชีไม่สำเร็จ: ' + authErrorText(e2)); }
        closeModal();
        try { localStorage.removeItem('tripbuddy_trip_id'); localStorage.removeItem('tripbuddy_theme'); localStorage.removeItem('tripbuddy_trip_colors'); } catch (_) { /* ignore */ }
        try { await state.sb.auth.signOut(); } catch (_) { /* บัญชีถูกลบแล้ว */ }
        toast('ลบบัญชีเรียบร้อยแล้ว ขอบคุณที่ใช้ TripBuddy');
        setTimeout(() => location.replace(location.pathname), 1200);
      };
    }
  });

  ['openItineraryModal', 'openCategoryManager'].forEach(guard);
  if (window.TripApp.settleTransfer) {
    const s = window.TripApp.settleTransfer;
    window.TripApp.settleTransfer = function (...a) {
      if (isViewer()) return toast('คุณเป็น "ผู้ดูอย่างเดียว" ในทริปนี้ แก้ไขไม่ได้');
      return s.apply(this, a);
    };
  }

  // ---------- สร้างทริปใหม่: เลือกสมาชิกจากผู้ใช้ในระบบ (ไม่พิมพ์ชื่อ) ----------
  const origOpenTripModal = openTripModal;
  window.openTripModal = function (tripId = null) {
    origOpenTripModal(tripId);
    const t = tripId ? state.trips.find(x => x.id === tripId) : null;
    if (t) return;
    const input = $('#trip-form input[name="initial_members"]');
    const form = $('#trip-form');
    if (!input || !form) return;
    const field = input.closest('.field');
    const ownName = state.profile?.display_name || 'ฉัน';
    field.innerHTML = `
      <label>เพิ่มคนที่เคยร่วมทริป (ไม่บังคับ)</label>
      <input type="hidden" name="initial_members" value="${esc(ownName)}" />
      <div id="trip-pick-list" class="muted" style="font-size:.9rem;max-height:180px;overflow:auto;">กำลังโหลดรายชื่อ...</div>
      <div class="hint">คุณจะเป็นหัวหน้าทริปโดยอัตโนมัติ เพิ่มสมาชิกทีหลังได้ที่แท็บสมาชิก • ชวนเพื่อนใหม่ด้วยลิงก์เชิญได้หลังสร้างทริป</div>`;
    state.sb.rpc('list_pickable_users').then(({ data, error }) => {
      const box = $('#trip-pick-list'); if (!box) return;
      if (error) { box.textContent = 'โหลดรายชื่อไม่สำเร็จ'; return; }
      if (!data || !data.length) { box.textContent = 'ยังไม่มีคนที่เคยร่วมทริป (ชวนเพื่อนด้วยลิงก์เชิญหลังสร้างทริป)'; return; }
      box.className = '';
      box.innerHTML = data.map(u => `
        <label style="display:flex;align-items:center;gap:10px;cursor:pointer;padding:4px 2px;">
          <input type="checkbox" class="trip-pick" value="${esc(u.id)}" />
          <span>${esc(u.display_name)} <span class="muted" style="font-size:.8rem;">@${esc(u.username)}</span></span>
        </label>`).join('');
    });
    const orig = form.onsubmit;
    form.onsubmit = async (e) => {
      const picks = $$('.trip-pick:checked').map(c => c.value);
      const before = state.currentTripId;
      await orig.call(form, e);
      if (picks.length && state.currentTripId && state.currentTripId !== before) {
        const tid = state.currentTripId;
        const { data, error } = await state.sb.rpc('add_users_to_trip', { p_trip_id: tid, p_user_ids: picks, p_access: 'member' });
        if (error) toast('สร้างทริปแล้ว แต่เพิ่มสมาชิกไม่สำเร็จ: ' + authErrorText(error));
        else { await loadTripDetails(tid); toast(`เพิ่มสมาชิก ${data} คนเข้าทริปแล้ว`); }
      }
    };
  };
  if (window.TripApp) window.TripApp.openTripModal = window.openTripModal;

  // ---------- แผง Admin: สร้างผู้ใช้หลายคน + ภาพรวมสมาชิก ----------
  const origRefreshUserAdmin = refreshUserAdmin;
  window.refreshUserAdmin = async function () {
    await origRefreshUserAdmin();
    const body = $('#user-admin-body');
    if (!body || body.querySelector('#admin-extra-bar')) return;
    body.insertAdjacentHTML('afterbegin', `
      <div id="admin-extra-bar" style="display:flex;gap:8px;flex-wrap:wrap;margin-bottom:14px;">
        <button class="btn btn-primary btn-sm" onclick="window.TripApp.adminBulkCreate()">+ สร้างผู้ใช้หลายคน</button>
        <button class="btn btn-glass btn-sm" onclick="window.TripApp.adminMembersOverview()">ภาพรวมสมาชิกในทริป</button>
      </div>`);
  };

  function backBar() {
    return `<div style="margin-bottom:12px;"><button class="btn btn-glass btn-sm" onclick="window.TripApp.openUserAdmin()">← กลับไปรายชื่อผู้ใช้</button></div>`;
  }

  function tempPassword() {
    const chars = 'abcdefghjkmnpqrstuvwxyzABCDEFGHJKLMNPQRSTUVWXYZ23456789';
    const buf = new Uint32Array(10);
    crypto.getRandomValues(buf);
    return Array.from(buf, n => chars[n % chars.length]).join('');
  }

  function parseBulk(text) {
    const seen = new Set();
    return text.split(/\r?\n/).map(l => l.trim()).filter(Boolean).map(line => {
      const i = line.search(/[,\t]/);
      const username = (i < 0 ? line : line.slice(0, i)).trim().toLowerCase();
      const display = i < 0 ? '' : line.slice(i + 1).trim();
      let err = '';
      if (!/^[a-z0-9._-]{3,}$/.test(username)) err = 'ชื่อผู้ใช้ไม่ถูกต้อง';
      else if (seen.has(username)) err = 'ซ้ำในรายการ';
      seen.add(username);
      return { username, display, err };
    });
  }

  function csvQuote(v) { const t = String(v ?? ''); return /[",\n\r]/.test(t) ? '"' + t.replace(/"/g, '""') + '"' : t; }

  Object.assign(window.TripApp, {
    adminBulkCreate() {
      if (!isAdmin()) return toast(authErrorText('not_admin'));
      const body = $('#user-admin-body'); if (!body) return;
      body.innerHTML = `${backBar()}
        <h4 style="margin-bottom:6px;">สร้างผู้ใช้หลายคน</h4>
        <div class="hint" style="margin-bottom:8px;">พิมพ์ 1 บรรทัดต่อ 1 คน รูปแบบ <code>ชื่อผู้ใช้, ชื่อที่แสดง</code> (ชื่อที่แสดงไม่ใส่ก็ได้) ระบบสุ่มรหัสผ่านชั่วคราวให้ และบังคับให้เปลี่ยนรหัสตอนเข้าใช้ครั้งแรก</div>
        <textarea id="bulk-text" class="input" rows="7" placeholder="somchai, สมชาย&#10;mint, มินท์&#10;james"></textarea>
        <div style="display:flex;justify-content:flex-end;margin-top:10px;"><button class="btn btn-primary" id="bulk-run">สร้างผู้ใช้</button></div>
        <div id="bulk-result" style="margin-top:14px;"></div>`;
      $('#bulk-run').onclick = async () => {
        const rows = parseBulk($('#bulk-text').value);
        if (!rows.length) return toast('ยังไม่ได้กรอกรายชื่อ');
        const btn = $('#bulk-run'); btn.disabled = true;
        const out = [];
        for (const r of rows) {
          if (r.err) { out.push({ ...r, status: r.err, pw: '' }); continue; }
          const pw = tempPassword();
          const { error } = await state.sb.rpc('admin_create_local_user', { p_username: r.username, p_password: pw, p_display_name: r.display });
          out.push(error ? { ...r, status: authErrorText(error), pw: '' } : { ...r, status: 'สร้างแล้ว', pw, ok: true });
        }
        const okRows = out.filter(x => x.ok);
        $('#bulk-result').innerHTML = `
          <div style="margin-bottom:8px;">สร้างสำเร็จ <strong>${okRows.length}</strong> จาก ${out.length} คน ${okRows.length ? '— <strong>จดรหัสผ่านไว้ทันที</strong> หน้านี้จะไม่แสดงรหัสอีก' : ''}</div>
          <div style="overflow:auto;"><table style="width:100%;border-collapse:collapse;font-size:.9rem;">
            <tr style="text-align:left;"><th>ชื่อผู้ใช้</th><th>ชื่อที่แสดง</th><th>รหัสผ่านชั่วคราว</th><th>สถานะ</th></tr>
            ${out.map(x => `<tr><td>${esc(x.username)}</td><td>${esc(x.display)}</td><td><code>${esc(x.pw)}</code></td><td>${esc(x.status)}</td></tr>`).join('')}
          </table></div>
          ${okRows.length ? `<div style="display:flex;gap:8px;margin-top:10px;">
            <button class="btn btn-glass btn-sm" id="bulk-copy">คัดลอกรายการ</button>
            <button class="btn btn-glass btn-sm" id="bulk-csv">ดาวน์โหลด CSV</button></div>` : ''}`;
        if (okRows.length) {
          const text = okRows.map(x => `${x.username}\t${x.pw}`).join('\n');
          $('#bulk-copy').onclick = async () => { try { await navigator.clipboard.writeText(text); toast('คัดลอกแล้ว'); } catch (_) { toast('คัดลอกไม่สำเร็จ'); } };
          $('#bulk-csv').onclick = () => {
            const csv = '\ufeff' + ['username,display_name,temp_password', ...okRows.map(x => [x.username, x.display, x.pw].map(csvQuote).join(','))].join('\r\n');
            const a = document.createElement('a');
            a.href = URL.createObjectURL(new Blob([csv], { type: 'text/csv;charset=utf-8' }));
            a.download = 'new-users.csv'; a.click();
            setTimeout(() => URL.revokeObjectURL(a.href), 2000);
          };
        }
        btn.disabled = false;
      };
    },

    async adminMembersOverview() {
      if (!isAdmin()) return toast(authErrorText('not_admin'));
      const body = $('#user-admin-body'); if (!body) return;
      body.innerHTML = `${backBar()}<div class="empty-state" style="padding:16px;">กำลังโหลด...</div>`;
      const { data, error } = await state.sb.rpc('admin_members_overview');
      if (error) { body.innerHTML = `${backBar()}<div class="empty-state">โหลดไม่สำเร็จ: ${esc(authErrorText(error))}</div>`; return; }
      const users = data || [];
      const draw = (onlyNever) => {
        const list = onlyNever ? users.filter(u => !u.last_sign_in_at) : users;
        $('#ov-list').innerHTML = list.length ? list.map(u => {
          const trips = Array.isArray(u.trips) ? u.trips : [];
          return `<div class="list-row"><div class="row-left"><div>
            <div style="font-weight:700;">${esc(u.display_name || u.username)} <span class="muted" style="font-size:.8rem;">@${esc(u.username)}</span>
              ${u.role === 'admin' ? '<span class="tag">Admin</span>' : ''}
              ${u.is_active === false ? '<span class="tag tag-archived">ปิดใช้งาน</span>' : ''}
              ${!u.last_sign_in_at ? '<span class="tag">ยังไม่เคยล็อกอิน</span>' : ''}
              ${u.must_change_password ? '<span class="tag">ยังไม่ได้เปลี่ยนรหัสผ่าน</span>' : ''}</div>
            <div style="font-size:.8rem;color:var(--text-muted);">ล็อกอินล่าสุด: ${u.last_sign_in_at ? fmtDateTime(u.last_sign_in_at) : '-'}</div>
            <div style="font-size:.85rem;margin-top:4px;">${trips.length ? trips.map(t => (state.trips || []).some(x => x.id === t.id) ? `<a href="#" onclick="event.preventDefault();window.TripApp.adminOpenTrip('${esc(t.id)}')">${esc(t.name)}</a> <span class="muted">(${ACCESS_LABEL[t.access] || esc(t.access)})</span>` : `${esc(t.name)} <span class="muted">(${ACCESS_LABEL[t.access] || esc(t.access)})</span>`).join(' • ') : '<span class="muted">ยังไม่อยู่ในทริปใด</span>'}</div>
          </div></div><div class="row-right"><button class="btn btn-glass btn-sm" onclick="window.TripApp.adminManageTrips('${esc(u.id)}')">จัดทริป</button></div></div>`;
        }).join('') : '<div class="empty-state">ไม่มีรายการ</div>';
      };
      body.innerHTML = `${backBar()}
        <h4 style="margin-bottom:6px;">ภาพรวมสมาชิก (${users.length} คน)</h4>
        <label style="display:flex;gap:8px;align-items:center;margin-bottom:10px;"><input type="checkbox" id="ov-never" /> แสดงเฉพาะคนที่ยังไม่เคยล็อกอิน</label>
        <div id="ov-list" class="item-list"></div>
        <div class="hint" style="margin-top:10px;">ประวัติการเพิ่ม/นำสมาชิกออก ดูได้ที่แท็บ "ประวัติ" ของแต่ละทริป</div>`;
      draw(false);
      $('#ov-never').onchange = (e) => draw(e.target.checked);
    }
  });
})();
