// TripBuddy part 6/6: เพิ่มสมาชิกโดยไม่ต้องพิมพ์ชื่อ
//  (ก) เลือกจากผู้ใช้ในระบบ (ผูกบัญชี เห็นทริปได้ทันที)  (ข) เพิ่มด่วนแบบตั้งชื่ออัตโนมัติ "สมาชิก N"
'use strict';

(function () {
  const origOpenMemberModal = openMemberModal;

  const ROLE_PRESETS = ['สมาชิก', 'หัวหน้าทริป', 'คนขับรถ', 'ช่างภาพ', 'คนดูแลเงิน', 'คนจองที่พัก', 'ผู้นำทาง'];

  // เปลี่ยนช่อง "บทบาท" จากพิมพ์เองเป็นเมนูเลือก (ยังเลือก "อื่นๆ" เพื่อพิมพ์เองได้)
  function roleDropdown() {
    const input = $('#member-form input[name="role"]');
    if (!input || $('#role-select')) return;
    const cur = (input.value || 'สมาชิก').trim();
    const isPreset = ROLE_PRESETS.includes(cur);
    const sel = document.createElement('select');
    sel.id = 'role-select';
    sel.className = 'input';
    sel.innerHTML = ROLE_PRESETS.map(r => `<option value="${esc(r)}">${esc(r)}</option>`).join('') +
      '<option value="__custom">อื่นๆ (พิมพ์เอง)</option>';
    sel.value = isPreset ? cur : '__custom';
    input.parentNode.insertBefore(sel, input);
    const sync = () => {
      if (sel.value === '__custom') {
        input.style.display = '';
        input.style.marginTop = '6px';
        if (ROLE_PRESETS.includes(input.value.trim())) input.value = '';
        input.focus();
      } else {
        input.style.display = 'none';
        input.value = sel.value;
      }
    };
    sel.onchange = sync;
    if (isPreset) { input.style.display = 'none'; input.value = cur; }
    else { input.style.marginTop = '6px'; }
  }

  async function addPicked(tripId, ids, btn) {
    if (!ids.length) return toast('ยังไม่ได้เลือกผู้ใช้');
    btn.disabled = true;
    const { data, error } = await state.sb.rpc('add_users_to_trip', { p_trip_id: tripId, p_user_ids: ids });
    if (error) { btn.disabled = false; return toast('เพิ่มสมาชิกไม่สำเร็จ: ' + authErrorText(error)); }
    try { await writeLog('create', 'member', `เพิ่มสมาชิกจากผู้ใช้ในระบบ ${data} คน`); } catch (_) { /* ignore */ }
    await loadTripDetails(tripId);
    closeModal();
    toast(`เพิ่มสมาชิก ${data} คนแล้ว`);
  }

  async function quickAdd(tripId, btn) {
    btn.disabled = true;
    const n = state.members.length;
    const payload = {
      trip_id: tripId,
      name: `สมาชิก ${n + 1}`,
      role: 'สมาชิก',
      avatar_icon: AVATAR_ICONS[n % AVATAR_ICONS.length],
      avatar_url: '',
      color: PALETTE[n % PALETTE.length]
    };
    const { error } = await state.sb.from('trip_members').insert(payload);
    if (error) { btn.disabled = false; return toast('เพิ่มสมาชิกไม่สำเร็จ: ' + authErrorText(error)); }
    try { await writeLog('create', 'member', `เพิ่มสมาชิกใหม่ "${payload.name}"`); } catch (_) { /* ignore */ }
    await loadTripDetails(tripId);
    closeModal();
    toast('เพิ่มสมาชิกแล้ว (แตะที่สมาชิกเพื่อแก้ชื่อภายหลังได้)');
  }

  async function openMemberModalWrapped(memberId = null) {
    origOpenMemberModal(memberId);
    roleDropdown();
    if (memberId) return;
    const trip = currentTrip();
    const form = $('#member-form');
    if (!trip || !form) return;

    const box = document.createElement('div');
    box.className = 'field form-full';
    box.innerHTML = `
      <label>เพิ่มแบบไม่ต้องพิมพ์ชื่อ</label>
      <div id="pick-users" style="display:flex;flex-direction:column;gap:6px;"></div>
      <div style="display:flex;gap:8px;flex-wrap:wrap;margin-top:8px;">
        <button type="button" class="btn btn-primary btn-sm" id="btn-add-picked" style="display:none;">เพิ่มผู้ใช้ที่เลือก</button>
        <button type="button" class="btn btn-glass btn-sm" id="btn-quick-add">เพิ่มด่วน (ตั้งชื่อให้อัตโนมัติ)</button>
      </div>
      <div style="border-top:1px solid rgba(0,0,0,.08);margin:12px 0 0;"></div>
      <div class="muted" style="font-size:.8rem;margin-top:8px;">หรือกรอกชื่อเองด้านล่าง</div>`;
    form.insertBefore(box, form.firstChild);

    $('#btn-quick-add').onclick = (e) => quickAdd(trip.id, e.currentTarget);

    if (!(isAdmin() || isTripOwner(trip))) return;
    const list = $('#pick-users');
    list.innerHTML = '<div class="muted" style="font-size:.85rem;">กำลังโหลดรายชื่อพู้ใช้...</div>';
    const { data, error } = await state.sb.rpc('list_addable_users', { p_trip_id: trip.id });
    if (!$('#pick-users')) return; // ปิดหน้าต่างไปแล้ว
    if (error || !Array.isArray(data) || !data.length) {
      list.innerHTML = `<div class="muted" style="font-size:.85rem;">${error ? 'โหลดรายชื่อไม่สำเร็จ' : 'ไม่มีผู้ใช้ในระบบที่ยังไม่ได้อยู่ในทริปนี้ (Admin เพิ่มผู้ใช้ได้ที่ปุ่ม จัดการผู้ใช้)'}</div>`;
      return;
    }
    list.innerHTML = data.map(u => `
      <label style="display:flex;align-items:center;gap:8px;cursor:pointer;">
        <input type="checkbox" class="pick-user" value="${esc(u.id)}" />
        <span>${esc(u.display_name)} <span class="muted" style="font-size:.8rem;">@${esc(u.username)}</span></span>
      </label>`).join('');
    const addBtn = $('#btn-add-picked');
    addBtn.style.display = '';
    addBtn.onclick = () => addPicked(trip.id, $$('.pick-user:checked').map(c => c.value), addBtn);
  }

  window.openMemberModal = openMemberModalWrapped;
  if (window.TripApp) window.TripApp.openMemberModal = openMemberModalWrapped;
})();
