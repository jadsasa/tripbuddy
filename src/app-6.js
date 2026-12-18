// TripBuddy part 6/6: เพิ่มสมาชิกโดยเลือกจากผู้ใช้ในระบบเท่านั้น (ไม่ต้องพิมพ์ชื่อ) + เลือกบทบาทจากเมนู
'use strict';

(function () {
  const origOpenMemberModal = openMemberModal;
  const ROLE_PRESETS = ['สมาชิก', 'หัวหน้าทริป', 'คนขับรถ', 'ช่างภาพ', 'คนดูแลเงิน', 'คนจองที่พัก', 'ผู้นำทาง'];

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

  async function addPicked(tripId, ids, role, btn) {
    if (!ids.length) return toast('ยังไม่ได้เลือกผู้ใช้');
    btn.disabled = true;
    const { data, error } = await state.sb.rpc('add_users_to_trip', { p_trip_id: tripId, p_user_ids: ids });
    if (error) { btn.disabled = false; return toast('เพิ่มสมาชิกไม่สำเร็จ: ' + authErrorText(error)); }
    try { await writeLog('create', 'member', `เพิ่มสมาชิกจากผู้ใช้ในระบบ ${data} คน`); } catch (_) { /* ignore */ }
    await loadTripDetails(tripId);
    closeModal();
    toast(`เพิ่มสมาชิก ${data} คนแล้ว`);
  }

  function pickerModal() {
    const trip = currentTrip();
    openModal('เพิ่มสมาชิกในทริป', `
      <div id="pick-users" style="display:flex;flex-direction:column;gap:8px;"></div>
      <div style="display:flex;justify-content:flex-end;gap:8px;margin-top:14px;">
        <button type="button" class="btn btn-glass" onclick="window.TripApp.closeModal()">ปิด</button>
        <button type="button" class="btn btn-primary" id="btn-add-picked" style="display:none;">เพิ่มผู้ใช้ที่เลือก</button>
      </div>`);
    const list = $('#pick-users');
    const note = (t) => { list.innerHTML = `<div class="muted" style="font-size:.9rem;">${t}</div>`; };
    if (!trip) return note('ยังไม่ได้เลือกทริป');
    if (!(isAdmin() || isTripOwner(trip))) return note('เฉพาะเจ้าของทริปหรือผู้ดูแลระบบ (Admin) เท่านั้นที่เพิ่มสมาชิกได้');
    note('กำลังโหลดรายชื่อผู้ใช้...');
    state.sb.rpc('list_addable_users', { p_trip_id: trip.id }).then(({ data, error }) => {
      if (!$('#pick-users')) return; // ปิดหน้าต่างไปแล้ว
      if (error) return note('โหลดรายชื่อไม่สำเร็จ: ' + esc(authErrorText(error)));
      if (!Array.isArray(data) || !data.length) return note('ไม่มีผู้ใช้ที่ยังไม่ได้อยู่ในทริปนี้ (Admin เพิ่มผู้ใช้ใหม่ได้ที่ปุ่ม จัดการผู้ใช้)');
      list.innerHTML = data.map(u => `
        <label style="display:flex;align-items:center;gap:10px;cursor:pointer;padding:6px 4px;">
          <input type="checkbox" class="pick-user" value="${esc(u.id)}" />
          <span>${esc(u.display_name)} <span class="muted" style="font-size:.8rem;">@${esc(u.username)}</span></span>
        </label>`).join('');
      const addBtn = $('#btn-add-picked');
      addBtn.style.display = '';
      addBtn.onclick = () => addPicked(trip.id, $$('.pick-user:checked').map(c => c.value), null, addBtn);
    });
  }

  function openMemberModalWrapped(memberId = null) {
    if (!memberId) return pickerModal();
    origOpenMemberModal(memberId);
    roleDropdown();
  }

  window.openMemberModal = openMemberModalWrapped;
  if (window.TripApp) window.TripApp.openMemberModal = openMemberModalWrapped;
})();
