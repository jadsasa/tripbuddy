// TripBuddy part 5/5: บังคับเปลี่ยนรหัสผ่านครั้งแรก (profiles.must_change_password)
// ทำงานโดยครอบฟังก์ชันเดิมใน part 1-4 (ฟังก์ชันระดับบนสุดเป็น global จึงแทนที่ได้)
'use strict';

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
