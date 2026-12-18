// TripBuddy part 4/4
'use strict';

  // ---------- Global Public API ----------
  window.TripApp = {
    closeModal,
    openTripModal,
    openTripManager,
    openItineraryModal,
    openExpenseModal,
    openCategoryManager,
    openMemberModal,
    openUserAdmin,
    openChangePassword,
    exportCsv,
    printTripSummary,
    copyTripSummary,
    switchTrip,

    setTab(tab) {
      state.activeTab = tab;
      renderAll();
    },
    setExpenseSearch(v) {
      state.expenseSearch = v;
      renderExpenses($('#tab-content'));
    },
    setExpenseCat(v) {
      state.expenseFilterCat = v;
      renderExpenses($('#tab-content'));
    },
    setLogFilter(v) {
      state.logFilterType = v;
      renderHistory($('#tab-content'));
    },
    async viewImage(url, title) {
      const src = await signedUrlFor(url);
      openModal(`รูปบิล: ${esc(title)}`, `<div style="text-align:center;"><img src="${esc(src)}" style="max-width:100%;max-height:72vh;border-radius:16px;" /></div>`, true);
    },
    async joinByCode() {
      const code = ($('#join-code-input')?.value || '').trim().toUpperCase();
      if (!code) return toast('กรุณากรอกรหัสทริป');
      if (!isLoggedIn()) return toast('กรุณาเข้าสู่ระบบก่อนเข้าร่วมทริป');
      const { data, error } = await state.sb.rpc('join_trip_by_code', { p_code: code });
      if (error || !data) return toast('เข้าร่วมทริปไม่สำเร็จ: ' + (error ? authErrorText(error) : ('ไม่พบทริปที่มีรหัส ' + code)));
      await loadTrips();
      await switchTrip(data.id);
      toast(`เข้าร่วมทริป "${data.name}" แล้ว`);
    },
    async toggleArchive(tripId) {
      const t = state.trips.find(x => x.id === tripId);
      if (!t) return;
      const next = t.status === 'archived' ? 'active' : 'archived';
      if (noRows(await state.sb.from('trip_trips').update({ status: next }).eq('id', tripId).select('id'))) return;
      await writeLog('update', 'trip', next === 'archived' ? `เก็บทริป "${t.name}" เข้าประวัติย้อนหลัง` : `กู้คืนทริป "${t.name}"`);
      await loadTrips();
      await loadTripDetails(tripId);
      toast(next === 'archived' ? 'เก็บเข้าประวัติทริปย้อนหลังแล้ว' : 'กู้คืนทริปกลับมาใช้งานแล้ว');
    },
    async deleteTrip(tripId) {
      if (!confirm('ยืนยันลบทริปนี้และข้อมูลทั้งหมดในทริป?')) return;
      if (noRows(await state.sb.from('trip_trips').delete().eq('id', tripId).select('id'))) return;
      await loadTrips();
      const next = state.trips[0]?.id || null;
      state.currentTripId = next;
      if (next) await switchTrip(next);
      else { closeModal(); renderAll(); }
      toast('ลบทริปแล้ว');
    },
    async deleteItinerary(id) {
      if (!confirm('ต้องการลบกิจกรรมนี้ใช่หรือไม่?')) return;
      const item = state.itinerary.find(x => x.id === id);
      if (noRows(await state.sb.from('trip_itinerary').delete().eq('id', id).select('id'))) return;
      await writeLog('delete', 'itinerary', `ลบกิจกรรม "${item?.activity || ''}"`);
      await loadTripDetails(state.currentTripId);
      toast('ลบกิจกรรมแล้ว');
    },
    async deleteExpense(id) {
      if (!confirm('ต้องการลบรายจ่ายนี้ใช่หรือไม่?')) return;
      const exp = state.expenses.find(x => x.id === id);
      if (noRows(await state.sb.from('trip_expenses').delete().eq('id', id).select('id'))) return;
      await writeLog('delete', 'expense', `ลบรายจ่าย "${exp?.title || ''}"`);
      await loadTripDetails(state.currentTripId);
      toast('ลบรายจ่ายแล้ว');
    },
    async deleteCategory(id) {
      if (!confirm('ต้องการลบหมวดหมู่นี้ใช่หรือไม่?')) return;
      const c = state.categories.find(x => x.id === id);
      if (noRows(await state.sb.from('trip_categories').delete().eq('id', id).select('id'))) return;
      await writeLog('delete', 'category', `ลบหมวดหมู่ "${c?.name || ''}"`);
      await loadTripDetails(state.currentTripId);
      openCategoryManager();
      toast('ลบหมวดหมู่แล้ว');
    },
    async deleteMember(id) {
      if (!confirm('ต้องการลบสมาชิกคนนี้ออกจากทริปใช่หรือไม่?')) return;
      const m = state.members.find(x => x.id === id);
      if (noRows(await state.sb.from('trip_members').delete().eq('id', id).select('id'))) return;
      await writeLog('delete', 'member', `ลบสมาชิก "${m?.name || ''}"`);
      await loadTripDetails(state.currentTripId);
      toast('ลบสมาชิกแล้ว');
    },
    async settleTransfer(fromId, toId, amount) {
      if (state.settling) return;
      const f = state.members.find(m => m.id === fromId);
      const t = state.members.find(m => m.id === toId);
      if (!f || !t || !(Number(amount) > 0)) return toast('ข้อมูลการโอนไม่ถูกต้อง กรุณารีเฟรชแล้วลองใหม่');
      if (!confirm(`ยืนยันบันทึกว่า "${f.name}" โอนคืนให้ "${t.name}" จำนวน ${fmtMoney(amount)} แล้ว?`)) return;
      state.settling = true;
      try {
        const { error } = await state.sb.from('trip_settlements').insert({
          trip_id: state.currentTripId,
          from_member_id: fromId,
          to_member_id: toId,
          amount_base: amount,
          updated_by: getActor()
        });
        if (error) return toast('บันทึกการจ่ายคืนไม่สำเร็จ: ' + authErrorText(error));
        await writeLog('settle', 'settlement', `${f.name} จ่ายคืนให้ ${t.name} จำนวน ${fmtMoney(amount)}`);
        await loadTripDetails(state.currentTripId);
        toast('บันทึกการจ่ายคืนเรียบร้อย');
      } finally {
        state.settling = false;
      }
    },
    async deleteSettlement(id) {
      if (noRows(await state.sb.from('trip_settlements').delete().eq('id', id).select('id'))) return;
      await writeLog('delete', 'settlement', 'ยกเลิกรายการบันทึกการจ่ายคืน');
      await loadTripDetails(state.currentTripId);
      toast('ยกเลิกรายการแล้ว');
    },

    // ----- Admin: จัดการ Local User -----
    async adminResetPassword(userId) {
      if (!isAdmin()) return toast(authErrorText('not_admin'));
      const u = (state.adminUsers || []).find(x => x.id === userId);
      const pw = prompt(`ตั้งรหัสผ่านใหม่ให้ "${u?.display_name || u?.username || ''}" (อย่างน้อย 6 ตัวอักษร)`);
      if (pw === null) return;
      if (pw.length < 6) return toast(authErrorText('password_too_short'));
      const { error } = await state.sb.rpc('admin_reset_local_user_password', { p_user_id: userId, p_password: pw });
      if (error) return toast('รีเซ็ตรหัสผ่านไม่สำเร็จ: ' + authErrorText(error));
      toast('รีเซ็ตรหัสผ่านแล้ว (ผู้ใช้จะถูกออกจากระบบทุกอุปกรณ์)');
    },
    async adminToggleRole(userId) {
      if (!isAdmin()) return toast(authErrorText('not_admin'));
      const u = (state.adminUsers || []).find(x => x.id === userId);
      if (!u) return;
      const next = u.role === 'admin' ? 'member' : 'admin';
      if (!confirm(next === 'admin' ? `ตั้ง "${u.display_name || u.username}" เป็นผู้ดูแลระบบ (Admin)?` : `ลดสิทธิ์ "${u.display_name || u.username}" เป็นผู้ใช้ทั่วไป?`)) return;
      const { error } = await state.sb.rpc('admin_set_user_role', { p_user_id: userId, p_role: next });
      if (error) return toast('เปลี่ยนบทบาทไม่สำเร็จ: ' + authErrorText(error));
      toast('เปลี่ยนบทบาทแล้ว');
      await refreshUserAdmin();
    },
    async adminToggleActive(userId) {
      if (!isAdmin()) return toast(authErrorText('not_admin'));
      const u = (state.adminUsers || []).find(x => x.id === userId);
      if (!u) return;
      const next = u.is_active === false;
      if (!confirm(next ? `เปิดใช้งานบัญชี "${u.display_name || u.username}"?` : `ปิดใช้งานบัญชี "${u.display_name || u.username}"? (ผู้ใช้จะถูกออกจากระบบและเข้าใช้งานไม่ได้ ข้อมูลยังอยู่)`)) return;
      const { error } = await state.sb.rpc('admin_set_user_active', { p_user_id: userId, p_active: next });
      if (error) return toast('เปลี่ยนสถานะไม่สำเร็จ: ' + authErrorText(error));
      toast(next ? 'เปิดใช้งานบัญชีแล้ว' : 'ปิดใช้งานบัญชีแล้ว');
      await refreshUserAdmin();
    },
    async adminRename(userId) {
      if (!isAdmin()) return toast(authErrorText('not_admin'));
      const u = (state.adminUsers || []).find(x => x.id === userId);
      const name = prompt('ชื่อที่แสดงใหม่', u?.display_name || u?.username || '');
      if (name === null) return;
      const { error } = await state.sb.rpc('admin_update_user_display_name', { p_user_id: userId, p_display_name: name });
      if (error) return toast('เปลี่ยนชื่อไม่สำเร็จ: ' + authErrorText(error));
      toast('เปลี่ยนชื่อแล้ว');
      await refreshUserAdmin();
    },
    async adminManageTrips(userId) {
      if (!isAdmin()) return toast(authErrorText('not_admin'));
      await renderAdminTrips(userId);
    },
    async adminToggleTrip(userId, tripId, add) {
      if (!isAdmin()) return toast(authErrorText('not_admin'));
      const { error } = await state.sb.rpc(add ? 'admin_add_user_to_trip' : 'admin_remove_user_from_trip', { p_trip_id: tripId, p_user_id: userId });
      if (error) return toast('ทำรายการไม่สำเร็จ: ' + authErrorText(error));
      toast(add ? 'เพิ่มผู้ใช้เข้าทริปแล้ว' : 'นำผู้ใช้ออกจากทริปแล้ว');
      await renderAdminTrips(userId);
    },
    async adminDeleteUser(userId) {
      if (!isAdmin()) return toast(authErrorText('not_admin'));
      const u = (state.adminUsers || []).find(x => x.id === userId);
      if (!confirm(`ยืนยันลบผู้ใช้ "${u?.display_name || u?.username || ''}" ?`)) return;
      const { error } = await state.sb.rpc('admin_delete_local_user', { p_user_id: userId });
      if (error) return toast('ลบผู้ใช้ไม่สำเร็จ: ' + authErrorText(error));
      toast('ลบผู้ใช้แล้ว');
      await refreshUserAdmin();
    }
  };

  // ---------- Event Wiring ----------
  document.addEventListener('DOMContentLoaded', () => {
    hydrateIcons();
    watchPrivateImages();

    $$('#desktop-nav [data-tab], #mobile-nav [data-tab]').forEach(btn => {
      btn.onclick = () => window.TripApp.setTab(btn.dataset.tab);
    });

    $('#modal-close').onclick = closeModal;
    $('#modal-backdrop').onclick = (e) => { if (e.target === $('#modal-backdrop')) closeModal(); };
    $('#btn-open-trip-manager').onclick = () => { if (!isLoggedIn()) return renderAuthGate(); openTripManager(); };
    $('#btn-manage-trips-side').onclick = () => { if (!isLoggedIn()) return renderAuthGate(); openTripManager(); };
    $('#btn-new-trip-top').onclick = () => { if (!isLoggedIn()) return renderAuthGate(); openTripModal(); };
    $('#btn-quick-bill-side').onclick = () => { if (!isLoggedIn()) return renderAuthGate(); openExpenseModal(); };

    const logoutBtn = $('#btn-logout');
    if (logoutBtn) logoutBtn.onclick = logout;

    $('#active-actor-select').onchange = (e) => {
      state.actorName = e.target.value;
      localStorage.setItem('tripbuddy_actor', state.actorName);
      toast(`ตั้งค่าบันทึกในชื่อ "${state.actorName}"`);
    };

    $('#btn-share-trip').onclick = async () => {
      if (!isLoggedIn()) return renderAuthGate();
      const trip = currentTrip();
      if (!trip) return;
      const url = `${location.origin}${location.pathname}?trip=${trip.code}`;
      const text = `เข้าร่วมทริป "${trip.name}" ด้วยรหัส: ${trip.code}\n${url}`;
      try {
        await navigator.clipboard.writeText(text);
        toast(`คัดลอกรหัสทริป (${trip.code}) และลิงก์แล้ว! (หรือให้ Admin เพิ่มเพื่อนเข้าทริปให้ในเมนู จัดการผู้ใช้ → ทริป)`);
      } catch {
        openModal('แชร์ทริปให้เพื่อนเข้าร่วมทริป', `
          <p style="margin-bottom:10px;">แชร์รหัสทริปหรือลิงก์นี้ให้เพื่อน (เพื่อนต้องมีบัญชีที่ Admin สร้างให้ และล็อกอินก่อน แล้วเปิดลิงก์/กรอกรหัสเพื่อเข้าร่วมทริป):</p>
          <div style="font-size:1.6rem;font-weight:700;text-align:center;padding:12px;border-radius:16px;background:rgba(99,102,241,0.12);color:var(--accent-primary);letter-spacing:0.1em;margin-bottom:12px;">${esc(trip.code)}</div>
          <input class="input" readonly value="${esc(url)}" onclick="this.select()" />
        `);
      }
    };
    initSupabase();
  });
