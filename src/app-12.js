// TripBuddy part 12: ลดความซ้ำซ้อน — แชร์เมนูเดียว, ปิดเข้าร่วมด้วยรหัส, รวมเมนูทริป, ปุ่มเพิ่มรายจ่ายลอย (มือถือ),
// ส่งออกเมนูเดียว, ย้ายประวัติออกจากแถบล่าง, ไอเดียโหวตได้, ประเภท "ที่พัก" ในตารางเที่ยวพาไปเมนูที่พัก, ชื่อผู้บันทึกจากบัญชี
'use strict';

(function () {
  if (state.publicView) return;
  const viewer = () => state.myRole === 'viewer';

  // ลิงก์เก่าแบบ ?trip=CODE ใช้ไม่ได้แล้ว (เข้าทริปได้เฉพาะเจ้าของ/Admin เพิ่มให้)
  try {
    const p = new URLSearchParams(location.search);
    if (p.has('trip')) { p.delete('trip'); history.replaceState({}, '', location.pathname + (p.toString() ? '?' + p : '')); }
  } catch (_) { /* ignore */ }

  const css = document.createElement('style');
  css.textContent = `
    #btn-quick-bill-side, #btn-manage-trips-side, #btn-new-trip-top, .actor-select { display: none !important; }
    #mobile-nav [data-tab="history"] { display: none !important; }
    .tb-fab { display:none; position: fixed; right: 18px; bottom: calc(var(--mobile-nav-height, 74px) + 22px); z-index: 900; width: 58px; height: 58px; border-radius: 50%; border: none; font-size: 1.6rem; color:#fff; cursor:pointer;
      background: linear-gradient(135deg, #ec4899, #f43f5e); box-shadow: 0 10px 26px rgba(236,72,153,.45); }
    @media (max-width: 1024px) { body.has-trip:not(.is-viewer) .tb-fab { display: grid; place-items: center; } }
    .sh-opt { display:flex; gap:12px; align-items:center; width:100%; text-align:left; padding:14px; border-radius:16px; border:1.5px solid rgba(99,102,241,.18); background:#fff; cursor:pointer; font-family:inherit; margin-bottom:10px; color: var(--text-primary); }
    .sh-opt:hover { background:#eef2ff; }
    .sh-opt .e { font-size:1.6rem; }
    .sh-opt .t { font-weight:700; }
    .sh-opt .d { font-size:.82rem; color: var(--text-muted); }
    .idea-vote { white-space: nowrap; }
    .idea-vote.on { background: var(--accent-primary) !important; color:#fff !important; }
  `;
  document.head.appendChild(css);

  // ---------- 3) ชื่อผู้บันทึก = ชื่อบัญชีที่ล็อกอิน ----------
  window.getActor = function () {
    const me = typeof myMember === 'function' ? myMember() : null;
    return me?.name || state.profile?.display_name || state.profile?.username || 'สมาชิก';
  };

  // ---------- 5) จัดการทริปที่เดียว: ไม่มีช่องเข้าร่วมด้วยรหัส ----------
  const prevTripManager = window.openTripManager;
  window.openTripManager = function () {
    prevTripManager();
    const inp = $('#join-code-input');
    if (inp) {
      const row = inp.parentElement;
      row.outerHTML = '<div class="hint" style="flex:1;min-width:200px;align-self:center;">เพื่อนเข้าทริปได้เมื่อเจ้าของทริปหรือ Admin เพิ่มให้ที่หน้าสมาชิก</div>';
    }
    const t = $('#modal-title'); if (t) t.innerHTML = `${window.iconHtml('archive')} ทริปทั้งหมด`;
  };
  window.TripApp.openTripManager = window.openTripManager;
  window.TripApp.joinByCode = () => toast('ปิดการเข้าร่วมด้วยรหัสแล้ว ให้เจ้าของทริปหรือ Admin เพิ่มคุณที่หน้าสมาชิก');

  // ---------- 1) ปุ่มแชร์: เพิ่มสมาชิก / ลิงก์ให้คนนอกดู ----------
  function openShareMenu() {
    if (!isLoggedIn()) return renderAuthGate();
    const trip = currentTrip(); if (!trip) return;
    const manage = isAdmin() || isTripOwner(trip);
    if (!manage) {
      return openModal('แชร์ทริป', '<p>เฉพาะเจ้าของทริปหรือ Admin ที่เพิ่มสมาชิกหรือสร้างลิงก์ให้คนนอกดูได้ ติดต่อเจ้าของทริปครับ</p>');
    }
    openModal('แชร์ทริป', `
      <button type="button" class="sh-opt" id="sh-add"><span class="e">👥</span><span><div class="t">เพิ่มสมาชิกเข้าทริป</div><div class="d">เลือกจากผู้ใช้ในระบบ เข้ามาเพิ่ม/แก้รายการได้ตามสิทธิ์</div></span></button>
      ${isTripOwner(trip) ? `<button type="button" class="sh-opt" id="sh-view"><span class="e">🔗</span><span><div class="t">ลิงก์ให้คนนอกดูตาราง${trip.share_token ? ' (เปิดอยู่)' : ''}</div><div class="d">ครอบครัว/เพื่อนดูตารางเที่ยวได้โดยไม่ต้องล็อกอิน ไม่เห็นรายจ่าย</div></span></button>` : ''}`);
    $('#sh-add').onclick = () => { closeModal(); window.TripApp.setTab('members'); setTimeout(() => window.TripApp.openMemberModal(), 50); };
    if ($('#sh-view')) $('#sh-view').onclick = () => window.TripApp.openShareView();
  }
  window.TripApp.openShareMenu = openShareMenu;

  // ---------- 8) ส่งออกเมนูเดียว ----------
  window.TripApp.openExport = function () {
    openModal('📤 ส่งออก / พิมพ์สรุป', `
      <button type="button" class="sh-opt" onclick="window.TripApp.closeModal();window.TripApp.copyTripSummary()"><span class="e">📋</span><span><div class="t">คัดลอกสรุปทริป</div><div class="d">ข้อความสรุป วางในกลุ่ม LINE ได้</div></span></button>
      <button type="button" class="sh-opt" onclick="window.TripApp.closeModal();window.TripApp.printTripSummary()"><span class="e">🖨️</span><span><div class="t">พิมพ์ / บันทึก PDF</div><div class="d">หน้าสรุปพร้อมพิมพ์</div></span></button>
      <button type="button" class="sh-opt" onclick="window.TripApp.closeModal();window.TripApp.exportCsv()"><span class="e">📊</span><span><div class="t">ส่งออกรายจ่าย CSV (Excel)</div><div class="d">เปิดใน Excel / Google Sheets</div></span></button>`);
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
    label.title = 'ที่พักบันทึกที่เมนู "ที่พัก" ระบบใส่เช็กอิน/เช็กเอาต์ลงตารางให้เอง';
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
  fab.type = 'button'; fab.className = 'tb-fab'; fab.title = 'เพิ่มรายจ่าย / ถ่ายบิล'; fab.textContent = '＋';
  fab.onclick = () => { if (!isLoggedIn()) return renderAuthGate(); window.TripApp.openExpenseModal(); };

  const prevRenderAll = window.renderAll;
  window.renderAll = function () {
    if (state.activeTab === 'history' && !currentTrip()) state.activeTab = 'overview';
    prevRenderAll();
    if (!document.body.contains(fab)) document.body.appendChild(fab);
    document.body.classList.toggle('has-trip', !!(isLoggedIn() && currentTrip()));
    const c = $('#tab-content');
    if (!c) return;
    // หน้าว่าง (ยังไม่มีทริป): ไม่มีการเข้าร่วมด้วยรหัสแล้ว
    c.querySelectorAll('button[onclick*="openTripManager"]').forEach(b => { if (/รหัส/.test(b.textContent)) b.remove(); });
    c.querySelectorAll('p').forEach(p => { if (/เข้าร่วมทริปด้วยรหัส/.test(p.textContent)) p.textContent = 'สร้างทริปใหม่ หรือให้เจ้าของทริป/Admin เพิ่มคุณเข้าทริปที่มีอยู่แล้ว'; });
    if (state.activeTab === 'itinerary') decorateIdeas();
    // หน้าภาพรวม: ปุ่ม "+ เพิ่มสมาชิก" ซ้ำกับแชร์/หน้าสมาชิก
    if (state.activeTab === 'overview') c.querySelectorAll('.ov-hero [onclick*="openMemberModal"]').forEach(b => b.remove());
  };

  // ตั้งปุ่มแชร์ (หลัง app-4 ผูก onclick เดิมแล้ว)
  const wire = () => {
    const b = $('#btn-share-trip');
    if (b) { b.onclick = openShareMenu; b.textContent = 'แชร์'; }
  };
  wire();
  document.addEventListener('DOMContentLoaded', () => setTimeout(wire, 0));
  window.addEventListener('load', wire);

  // ข้อความ error
  const prevErr = window.authErrorText;
  window.authErrorText = function (err) {
    const raw = String(err?.message || err || '');
    if (/join_trip_by_code|permission denied for function join/i.test(raw) || raw.includes('join_by_code_disabled')) return 'ปิดการเข้าร่วมด้วยรหัสแล้ว ให้เจ้าของทริปหรือ Admin เพิ่มคุณที่หน้าสมาชิก';
    return prevErr(err);
  };
})();
