// TripBuddy part 1/4
'use strict';

  const SUPABASE_URL = 'https://syomlmvoeykomfawgwjh.supabase.co';
  const SUPABASE_KEY = 'sb_publishable_dKJFBmU4nal9KTvsKe8fEw_MWbfpQOx';

  // Local User: ผู้ใช้ล็อกอินด้วย username + password (admin เป็นคนสร้างให้)
  // ภายในระบบแปลง username เป็นอีเมลภายใน <username>@local.tripbuddy.app
  const LOCAL_EMAIL_DOMAIN = 'local.tripbuddy.app';

  const COVER_ICONS = ['plane', 'mountain', 'beach', 'city', 'camping'];
  const AVATAR_ICONS = ['cat', 'bear', 'bunny', 'fox', 'panda', 'duck', 'frog'];
  const CATEGORY_ICONS = ['food', 'car', 'hotel', 'ticket', 'shopping', 'coffee', 'gift', 'other'];
  const PALETTE = ['#6366f1', '#ec4899', '#10b981', '#f59e0b', '#0ea5e9', '#8b5cf6', '#f43f5e', '#14b8a6'];
  const CURRENCIES = { THB: '฿', JPY: '¥', USD: '$', EUR: '€', KRW: '₩', SGD: 'S$' };

  const state = {
    sb: null,
    session: null,
    user: null,
    profile: null,
    loadedUserId: null,
    authReady: false,
    online: false,
    activeTab: 'overview',
    trips: [],
    currentTripId: localStorage.getItem('tripbuddy_trip_id') || null,
    actorName: localStorage.getItem('tripbuddy_actor') || '',
    members: [],
    categories: [],
    itinerary: [],
    expenses: [],
    settlements: [],
    logs: [],
    myRole: null,
    realtimeChannel: null,
    expenseFilterCat: 'all',
    expenseSearch: '',
    logFilterType: 'all'
  };

  // ---------- Helpers ----------
  const $ = (sel, root = document) => root.querySelector(sel);
  const $$ = (sel, root = document) => Array.from(root.querySelectorAll(sel));

  function esc(str) {
    return String(str ?? '')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;');
  }

  function fmtMoney(num, currency = null) {
    const cur = currency || currentTrip()?.base_currency || 'THB';
    const sym = CURRENCIES[cur] || cur + ' ';
    const val = Number(num || 0);
    return `${sym}${val.toLocaleString('th-TH', { minimumFractionDigits: val % 1 === 0 ? 0 : 2, maximumFractionDigits: 2 })}`;
  }

  function fmtDate(d) {
    if (!d) return '-';
    const dt = new Date(d + (d.length === 10 ? 'T00:00:00' : ''));
    if (isNaN(dt)) return d;
    return dt.toLocaleDateString('th-TH', { day: 'numeric', month: 'short', year: 'numeric' });
  }

  function fmtDateTime(ts) {
    if (!ts) return '-';
    const dt = new Date(ts);
    return dt.toLocaleString('th-TH', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' });
  }

  function toast(msg) {
    const box = $('#toast-container');
    const el = document.createElement('div');
    el.className = 'toast';
    el.textContent = msg;
    box.appendChild(el);
    setTimeout(() => el.remove(), 3200);
  }

  function currentTrip() {
    return state.trips.find(t => t.id === state.currentTripId) || state.trips[0] || null;
  }

  function getActor() {
    return state.actorName || state.members[0]?.name || 'สมาชิก';
  }

  function isTripOwner(trip = currentTrip()) {
    if (!trip || !state.user) return false;
    return trip.created_by === state.user.id || (trip.id === state.currentTripId && state.myRole === 'owner');
  }
  function canEditRow(row) {
    return !!row && !!state.user && (isTripOwner() || row.created_by === state.user.id);
  }
  function myMember() {
    return state.user ? (state.members.find(m => m.user_id && m.user_id === state.user.id) || null) : null;
  }
  function noRows(res) {
    if (res.error) { toast('ทำรายการไม่สำเร็จ: ' + authErrorText(res.error)); return true; }
    if (!res.data || !res.data.length) { toast(authErrorText('row-level security')); return true; }
    return false;
  }

  function genCode() {
    const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
    let out = '';
    for (let i = 0; i < 6; i++) out += chars[Math.floor(Math.random() * chars.length)];
    return out;
  }

  function hydrateIcons() {
    $('#brand-logo-icon').innerHTML = window.iconHtml('plane');
    $$('[data-icon]').forEach(el => {
      el.innerHTML = window.iconHtml(el.dataset.icon);
    });
  }

  // ---------- Private images (Supabase Storage signed URLs) ----------
  // ค่าที่เก็บใน DB: 'sb:<tripId>/<folder>/<file>' = ไฟล์ใน bucket private, อื่นๆ = URL/DataURL เดิม
  const BLANK_IMG = 'data:image/gif;base64,R0lGODlhAQABAAAAACH5BAEKAAEALAAAAAABAAEAAAICTAEAOw==';
  const signedCache = new Map();

  function isPrivateImg(v) { return typeof v === 'string' && v.startsWith('sb:'); }

  function imgSrcAttr(v) {
    if (isPrivateImg(v)) {
      const path = v.slice(3);
      const hit = signedCache.get(path);
      const src = hit && hit.exp > Date.now() ? hit.url : BLANK_IMG;
      return `src="${esc(src)}" data-sp="${esc(path)}"`;
    }
    return `src="${esc(v || '')}"`;
  }

  async function hydrateSignedImages() {
    if (!state.sb) return;
    const imgs = $$('img[data-sp]');
    const need = new Set();
    imgs.forEach(im => {
      const hit = signedCache.get(im.dataset.sp);
      if (!hit || hit.exp <= Date.now()) need.add(im.dataset.sp);
    });
    if (need.size) {
      const { data, error } = await state.sb.storage.from('trip-assets').createSignedUrls([...need], 3600);
      if (!error && Array.isArray(data)) {
        data.forEach(d => {
          if (d.signedUrl && d.path) signedCache.set(d.path, { url: d.signedUrl, exp: Date.now() + 50 * 60 * 1000 });
        });
      }
    }
    imgs.forEach(im => {
      const hit = signedCache.get(im.dataset.sp);
      if (hit && im.getAttribute('src') !== hit.url) im.src = hit.url;
    });
  }

  async function signedUrlFor(v) {
    if (!isPrivateImg(v)) return v;
    const path = v.slice(3);
    let hit = signedCache.get(path);
    if (!hit || hit.exp <= Date.now()) {
      const { data } = await state.sb.storage.from('trip-assets').createSignedUrl(path, 3600);
      if (data?.signedUrl) { hit = { url: data.signedUrl, exp: Date.now() + 50 * 60 * 1000 }; signedCache.set(path, hit); }
    }
    return hit ? hit.url : BLANK_IMG;
  }

  function setImgSrc(el, v) {
    if (!el) return;
    if (isPrivateImg(v)) { el.dataset.sp = v.slice(3); el.src = BLANK_IMG; hydrateSignedImages(); }
    else { delete el.dataset.sp; el.src = v || ''; }
  }

  let hydrateTimer = null;
  function watchPrivateImages() {
    if (typeof MutationObserver === 'undefined') return;
    new MutationObserver(() => {
      clearTimeout(hydrateTimer);
      hydrateTimer = setTimeout(hydrateSignedImages, 30);
    }).observe(document.body, { childList: true, subtree: true });
  }

  function renderAvatar(member, sizeClass = '') {
    if (!member) return `<div class="avatar ${sizeClass}">${window.iconHtml('bear')}</div>`;
    if (member.avatar_url) {
      return `<img class="avatar ${sizeClass}" ${imgSrcAttr(member.avatar_url)} alt="${esc(member.name)}" />`;
    }
    return `<div class="avatar ${sizeClass}" style="border-color:${esc(member.color || '#fff')}">${window.iconHtml(member.avatar_icon || 'bear')}</div>`;
  }

  // Client-side image compression -> Blob/DataURL
  function compressImage(file, maxSize = 900, quality = 0.78) {
    return new Promise((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = () => {
        const img = new Image();
        img.onload = () => {
          let { width, height } = img;
          if (width > maxSize || height > maxSize) {
            if (width > height) {
              height = Math.round((height * maxSize) / width);
              width = maxSize;
            } else {
              width = Math.round((width * maxSize) / height);
              height = maxSize;
            }
          }
          const canvas = document.createElement('canvas');
          canvas.width = width;
          canvas.height = height;
          const ctx = canvas.getContext('2d');
          ctx.drawImage(img, 0, 0, width, height);
          canvas.toBlob(blob => {
            resolve({ blob, dataUrl: canvas.toDataURL('image/jpeg', quality) });
          }, 'image/jpeg', quality);
        };
        img.onerror = reject;
        img.src = reader.result;
      };
      reader.onerror = reject;
      reader.readAsDataURL(file);
    });
  }

  // ดึงอัตราแลกเปลี่ยนอัตโนมัติ (Frankfurter / ข้อมูล ECB) คืนค่า null ถ้าไม่พบ
  async function fetchExchangeRate(from, to, date) {
    if (from === to) return 1;
    const today = new Date().toISOString().slice(0, 10);
    const day = date && date <= today ? date : 'latest';
    const ctrl = typeof AbortController !== 'undefined' ? new AbortController() : null;
    const timer = ctrl ? setTimeout(() => ctrl.abort(), 7000) : null;
    try {
      const res = await fetch(`https://api.frankfurter.dev/v1/${day}?base=${encodeURIComponent(from)}&symbols=${encodeURIComponent(to)}`, ctrl ? { signal: ctrl.signal } : undefined);
      if (!res.ok) return null;
      const json = await res.json();
      const r = Number(json?.rates?.[to]);
      return r > 0 ? Math.round(r * 10000) / 10000 : null;
    } catch (e) {
      return null;
    } finally {
      if (timer) clearTimeout(timer);
    }
  }

  async function uploadImageAsset(file, folder = 'bills') {
    const { blob, dataUrl } = await compressImage(file, folder === 'avatars' ? 360 : 1000, 0.78);
    if (state.sb && blob && state.currentTripId) {
      const path = `${state.currentTripId}/${folder}/${Date.now()}-${Math.random().toString(36).slice(2, 8)}.jpg`;
      const { error } = await state.sb.storage.from('trip-assets').upload(path, blob, {
        contentType: 'image/jpeg',
        upsert: false
      });
      if (!error) return 'sb:' + path;
      toast('อัปโหลดรูปไม่สำเร็จ: ' + authErrorText(error));
    }
    return dataUrl; // Fallback if storage unavailable
  }

  // ---------- Modal System ----------
  function openModal(title, bodyHtml, wide = false) {
    $('#modal-title').innerHTML = title;
    $('#modal-body').innerHTML = bodyHtml;
    $('#modal-box').classList.toggle('modal-lg', wide);
    $('#modal-backdrop').classList.add('open');
  }

  function closeModal() {
    $('#modal-backdrop').classList.remove('open');
    $('#modal-body').innerHTML = '';
  }

  // ---------- Auth: Local User (username + password) ----------
  function isLoggedIn() {
    return !!(state.session && state.user);
  }

  function isAdmin() {
    return state.profile?.role === 'admin';
  }

  function usernameToEmail(username) {
    return `${String(username || '').trim().toLowerCase()}@${LOCAL_EMAIL_DOMAIN}`;
  }

  function authErrorText(err) {
    const raw = String(err?.message || err || '');
    const map = {
      'Invalid login credentials': 'ชื่อผู้ใช้หรือรหัสผ่านไม่ถูกต้อง',
      username_exists: 'ชื่อผู้ใช้นี้ถูกใช้แล้ว',
      username_too_short: 'ชื่อผู้ใช้ต้องมีอย่างน้อย 3 ตัวอักษร',
      username_invalid: 'ชื่อผู้ใช้ใช้ได้เฉพาะ a-z, 0-9, จุด (.), ขีดล่าง (_) และขีดกลาง (-)',
      password_too_short: 'รหัสผ่านต้องมีอย่างน้อย 6 ตัวอักษร',
      not_admin: 'เฉพาะผู้ดูแลระบบเท่านั้น',
      not_authenticated: 'กรุณาเข้าสู่ระบบก่อน',
      admin_already_exists: 'มีผู้ดูแลระบบอยู่แล้ว กรุณาเข้าสู่ระบบ',
      cannot_delete_self: 'ลบบัญชีของตัวเองไม่ได้',
      user_not_found: 'ไม่พบผู้ใช้นี้',
      trip_not_found: 'ไม่พบทริปที่มีรหัสนี้',
      wrong_password: 'รหัสผ่านเดิมไม่ถูกต้อง',
      cannot_change_self: 'ไม่สามารถเปลี่ยนสิทธิ์/สถานะของบัญชีตัวเองได้',
      invalid_role: 'บทบาทไม่ถูกต้อง',
      signup_disabled: 'ระบบปิดการสมัครเอง ต้องให้ผู้ดูแลระบบสร้างบัญชีให้',
      user_inactive: 'บัญชีนี้ถูกปิดใช้งาน',
      name_required: 'กรุณากรอกชื่อ',
      cannot_remove_owner: 'ไม่สามารถนำเจ้าของทริปออกได้',
      'User is banned': 'บัญชีนี้ถูกปิดใช้งาน กรุณาติดต่อผู้ดูแลระบบ',
      'row-level security': 'คุณไม่มีสิทธิ์ทำรายการนี้ (แก้ไข/ลบได้เฉพาะรายการของตัวเองหรือเจ้าของทริป)',
      'permission denied': 'คุณไม่มีสิทธิ์ทำรายการนี้',
      'Failed to fetch': 'เชื่อมต่อเซิร์ฟเวอร์ไม่ได้ กรุณาตรวจสอบอินเทอร์เน็ต',
      'duplicate key': 'ข้อมูลซ้ำกับที่มีอยู่แล้ว',
      'Too many requests': 'ลองบ่อยเกินไป กรุณารอสักครู่แล้วลองใหม่',
      'rate limit': 'ลองบ่อยเกินไป กรุณารอสักครู่แล้วลองใหม่'
    };
    for (const key of Object.keys(map)) {
      if (raw.includes(key)) return map[key];
    }
    return raw;
  }

  async function renderAuthGate() {
    const container = $('#tab-content');
    if (!container) return;
    const params = new URLSearchParams(location.search);
    const tripCode = (params.get('trip') || '').trim();

    if (!state.sb) {
      container.innerHTML = `
        <div class="card glass empty-state" style="max-width:560px;margin:40px auto;">
          ${window.iconHtml('plane')}
          <h2 style="margin:8px 0;">เชื่อมต่อระบบไม่ได้</h2>
          <p>โหลดไลบรารีไม่สำเร็จ กรุณารีเฟรชหน้าเว็บ</p>
        </div>`;
      return;
    }

    container.innerHTML = `
      <div class="card glass empty-state" style="max-width:560px;margin:40px auto;">
        ${window.iconHtml('plane')}
        <p style="margin-top:8px;">กำลังตรวจสอบระบบ...</p>
      </div>`;

    // ถ้ายังไม่มีผู้ดูแลระบบเลย ให้สร้างผู้ดูแลระบบคนแรก
    let adminExists = true;
    const { data, error } = await state.sb.rpc('has_admin');
    if (!error && typeof data === 'boolean') adminExists = data;
    if (isLoggedIn()) return; // ล็อกอินสำเร็จระหว่างรอ

    if (!adminExists) {
      container.innerHTML = `
        <div class="card glass empty-state" style="max-width:560px;margin:40px auto;">
          ${window.iconHtml('plane')}
          <h2 style="margin:8px 0;">ตั้งค่าครั้งแรก: สร้างผู้ดูแลระบบ (Admin)</h2>
          <p style="margin-bottom:16px;">ยังไม่มีผู้ดูแลระบบ กรุณาสร้างบัญชี Admin คนแรก จากนั้น Admin จะเป็นผู้เพิ่มผู้ใช้คนอื่นในระบบ</p>
          <form id="setup-form" class="form-grid" style="text-align:left;">
            <div class="field form-full">
              <label>ชื่อผู้ใช้ (a-z 0-9 . _ - อย่างน้อย 3 ตัว) *</label>
              <input class="input" name="username" required minlength="3" autocomplete="username" autocapitalize="none" spellcheck="false" />
            </div>
            <div class="field form-full">
              <label>ชื่อที่แสดง</label>
              <input class="input" name="display_name" autocomplete="name" />
            </div>
            <div class="field">
              <label>รหัสผ่าน (อย่างน้อย 6 ตัว) *</label>
              <input class="input" type="password" name="password" required minlength="6" autocomplete="new-password" />
            </div>
            <div class="field">
              <label>ยืนยันรหัสผ่าน *</label>
              <input class="input" type="password" name="password2" required minlength="6" autocomplete="new-password" />
            </div>
            <div class="form-full" style="display:flex;justify-content:flex-end;">
              <button type="submit" class="btn btn-primary">สร้างผู้ดูแลระบบ</button>
            </div>
          </form>
        </div>`;
      $('#setup-form').onsubmit = async (e) => {
        e.preventDefault();
        const fd = new FormData(e.target);
        await bootstrapAdmin(fd.get('username'), fd.get('display_name'), fd.get('password'), fd.get('password2'));
      };
      return;
    }

    container.innerHTML = `
      <div class="card glass empty-state" style="max-width:560px;margin:40px auto;">
        ${window.iconHtml('plane')}
        <h2 style="margin:8px 0;">เข้าสู่ระบบ TripBuddy</h2>
        <p style="margin-bottom:16px;">ล็อกอินด้วยชื่อผู้ใช้และรหัสผ่านที่ผู้ดูแลระบบสร้างให้ (เฉพาะสมาชิกทริปเท่านั้นที่เข้าถึงข้อมูลได้)</p>
        <form id="login-form" class="form-grid" style="text-align:left;">
          <div class="field form-full">
            <label>ชื่อผู้ใช้</label>
            <input class="input" id="auth-username" name="username" required autocomplete="username" autocapitalize="none" spellcheck="false" />
          </div>
          <div class="field form-full">
            <label>รหัสผ่าน</label>
            <input class="input" id="auth-password" name="password" type="password" required autocomplete="current-password" />
          </div>
          <div class="form-full" style="display:flex;justify-content:flex-end;">
            <button type="submit" class="btn btn-primary" id="btn-login">เข้าสู่ระบบ</button>
          </div>
          <p class="hint form-full" style="margin-top:4px;">ยังไม่มีบัญชี? ติดต่อผู้ดูแลระบบ (Admin) เพื่อขอสร้างบัญชีให้</p>
          ${tripCode ? `<p class="hint form-full">หลังล็อกอิน ระบบจะพาเข้าร่วมทริปจากลิงก์ที่เปิดอยู่ (รหัส: <strong>${esc(tripCode.toUpperCase())}</strong>)</p>` : ''}
        </form>
      </div>`;
    $('#login-form').onsubmit = async (e) => {
      e.preventDefault();
      const fd = new FormData(e.target);
      const btn = $('#btn-login');
      if (btn) btn.disabled = true;
      try {
        await signInLocal(fd.get('username'), fd.get('password'));
      } finally {
        if (btn) btn.disabled = false;
      }
    };
  }

  function ensureAdminButton() {
    const pill = $('#user-pill');
    if (!pill) return null;
    let btn = $('#btn-admin-users');
    if (!btn) {
      btn = document.createElement('button');
      btn.id = 'btn-admin-users';
      btn.className = 'btn btn-primary btn-sm';
      btn.style.padding = '4px 10px';
      btn.textContent = 'จัดการผู้ใช้';
      btn.onclick = () => openUserAdmin();
      const logout = $('#btn-logout');
      if (logout) pill.insertBefore(btn, logout);
      else pill.appendChild(btn);
    }
    return btn;
  }

  function ensurePasswordButton() {
    const pill = $('#user-pill');
    if (!pill) return null;
    let btn = $('#btn-change-password');
    if (!btn) {
      btn = document.createElement('button');
      btn.id = 'btn-change-password';
      btn.className = 'btn btn-glass btn-sm';
      btn.style.padding = '4px 10px';
      btn.textContent = 'เปลี่ยนรหัสผ่าน';
      btn.onclick = () => openChangePassword();
      const logout = $('#btn-logout');
      if (logout) pill.insertBefore(btn, logout);
      else pill.appendChild(btn);
    }
    return btn;
  }

  function openChangePassword() {
    if (!isLoggedIn()) return;
    openModal('เปลี่ยนรหัสผ่านของฉัน', `
      <form id="pw-form" class="form-grid">
        <div class="field form-full"><label>รหัสผ่านเดิม *</label>
          <input class="input" type="password" name="old" required autocomplete="current-password" /></div>
        <div class="field"><label>รหัสผ่านใหม่ (อย่างน้อย 6 ตัว) *</label>
          <input class="input" type="password" name="new1" required minlength="6" autocomplete="new-password" /></div>
        <div class="field"><label>ยืนยันรหัสผ่านใหม่ *</label>
          <input class="input" type="password" name="new2" required minlength="6" autocomplete="new-password" /></div>
        <div class="form-full" style="display:flex;justify-content:flex-end;gap:8px;">
          <button type="button" class="btn btn-glass" onclick="window.TripApp.closeModal()">ยกเลิก</button>
          <button type="submit" class="btn btn-primary">บันทึกรหัสผ่านใหม่</button>
        </div>
      </form>`);
    $('#pw-form').onsubmit = async (e) => {
      e.preventDefault();
      const fd = new FormData(e.target);
      if (fd.get('new1') !== fd.get('new2')) return toast('รหัสผ่านใหม่และยืนยันไม่ตรงกัน');
      if (String(fd.get('new1')).length < 6) return toast(authErrorText('password_too_short'));
      const { error } = await state.sb.rpc('change_my_password', { p_old: String(fd.get('old')), p_new: String(fd.get('new1')) });
      if (error) return toast('เปลี่ยนรหัสผ่านไม่สำเร็จ: ' + authErrorText(error));
      closeModal();
      toast('เปลี่ยนรหัสผ่านเรียบร้อยแล้ว');
    };
  }

  function renderUserBar() {
    const pill = $('#user-pill');
    const label = $('#user-email-label');
    const logoutBtn = $('#btn-logout');
    if (!pill || !label) return;
    const adminBtn = ensureAdminButton();
    const pwBtn = ensurePasswordButton();
    if (pwBtn) pwBtn.style.display = isLoggedIn() ? 'inline-flex' : 'none';
    if (isLoggedIn()) {
      pill.style.display = 'inline-flex';
      const uname = state.profile?.username || (state.user.email || '').split('@')[0] || state.user.id;
      const display = state.profile?.display_name || uname;
      label.textContent = isAdmin() ? `${display} (Admin)` : display;
      label.title = `@${uname}`;
      if (logoutBtn) logoutBtn.style.display = 'inline-flex';
      if (adminBtn) adminBtn.style.display = isAdmin() ? 'inline-flex' : 'none';
    } else {
      pill.style.display = 'none';
      label.textContent = '';
      if (logoutBtn) logoutBtn.style.display = 'none';
      if (adminBtn) adminBtn.style.display = 'none';
    }
  }

  async function refreshSession() {
    if (!state.sb) return;
    const { data } = await state.sb.auth.getSession();
    state.session = data?.session || null;
    state.user = state.session?.user || null;
    state.authReady = true;
    renderUserBar();
  }

  async function loadProfile() {
    state.profile = null;
    if (!state.sb || !state.user) return { ok: false };
    const { data, error } = await state.sb
      .from('profiles')
      .select('id, username, display_name, role, is_active')
      .eq('id', state.user.id)
      .maybeSingle();
    if (error) return { ok: false, error };
    state.profile = data || null;
    return { ok: true };
  }

  async function signInLocal(username, password) {
    const uname = String(username || '').trim().toLowerCase();
    if (!uname || !password) { toast('กรุณากรอกชื่อผู้ใช้และรหัสผ่าน'); return false; }
    const { error } = await state.sb.auth.signInWithPassword({
      email: usernameToEmail(uname),
      password: String(password)
    });
    if (error) { toast('เข้าสู่ระบบไม่สำเร็จ: ' + authErrorText(error)); return false; }
    toast('เข้าสู่ระบบสำเร็จ');
    await runAfterLogin();
    return true;
  }

  async function bootstrapAdmin(username, displayName, password, password2) {
    const uname = String(username || '').trim().toLowerCase();
    if (uname.length < 3) return toast(authErrorText('username_too_short'));
    if (!/^[a-z0-9._-]+$/.test(uname)) return toast(authErrorText('username_invalid'));
    if (!password || String(password).length < 6) return toast(authErrorText('password_too_short'));
    if (password !== password2) return toast('รหัสผ่านและยืนยันรหัสผ่านไม่ตรงกัน');
    const { error } = await state.sb.rpc('bootstrap_first_admin', {
      p_username: uname,
      p_password: String(password),
      p_display_name: String(displayName || '').trim()
    });
    if (error) {
      toast('สร้างผู้ดูแลระบบไม่สำเร็จ: ' + authErrorText(error));
      if (String(error.message || '').includes('admin_already_exists')) await renderAuthGate();
      return;
    }
    toast('สร้างผู้ดูแลระบบแล้ว กำลังเข้าสู่ระบบ...');
    await signInLocal(uname, password);
  }

  async function logout() {
    await state.sb.auth.signOut();
    if (state.realtimeChannel) {
      try { state.sb.removeChannel(state.realtimeChannel); } catch (_) { /* ignore */ }
      state.realtimeChannel = null;
    }
    state.session = null;
    state.user = null;
    state.profile = null;
    state.loadedUserId = null;
    state.trips = [];
    state.members = []; state.categories = []; state.itinerary = []; state.expenses = []; state.settlements = []; state.logs = [];
    state.currentTripId = null;
    localStorage.removeItem('tripbuddy_trip_id');
    closeModal();
    renderUserBar();
    renderTopBar();
    renderAuthGate();
  }

  async function runAfterLogin() {
    if (state.__afterLoginRunning) return;
    state.__afterLoginRunning = true;
    try { await afterLogin(); } finally { state.__afterLoginRunning = false; }
  }

  async function afterLogin() {
    await refreshSession();
    renderUserBar();
    if (!isLoggedIn()) { renderAuthGate(); return; }

    // ต้องเป็น Local User ที่ผู้ดูแลระบบสร้างให้ (มี profile) เท่านั้น
    const prof = await loadProfile();
    if (prof.ok && !state.profile) {
      toast('บัญชีนี้ไม่ได้ถูกสร้างโดยผู้ดูแลระบบ จึงเข้าใช้งานไม่ได้');
      await logout();
      return;
    }
    if (state.profile && state.profile.is_active === false) {
      toast(authErrorText('user_inactive'));
      await logout();
      return;
    }
    renderUserBar();

    const params = new URLSearchParams(location.search);
    const codeParam = (params.get('trip') || '').trim().toUpperCase();
    if (codeParam) {
      const { data, error } = await state.sb.rpc('join_trip_by_code', { p_code: codeParam });
      if (!error && data && data.id) {
        state.currentTripId = data.id;
        localStorage.setItem('tripbuddy_trip_id', data.id);
        const clean = `${location.origin}${location.pathname}`;
        history.replaceState({}, '', clean);
      } else if (error) {
        toast('เข้าร่วมทริปด้วยลิงก์ไม่สำเร็จ: ' + authErrorText(error));
      }
    }

    await loadTrips();
    if (!state.currentTripId || !state.trips.some(t => t.id === state.currentTripId)) {
      const active = state.trips.find(t => t.status === 'active') || state.trips[0];
      state.currentTripId = active ? active.id : null;
    }
    if (state.currentTripId) {
      await loadTripDetails(state.currentTripId);
      subscribeRealtime(state.currentTripId);
    } else {
      renderAll();
    }
    state.loadedUserId = state.user.id;
  }

  // ---------- Admin: จัดการ Local User ----------
  async function openUserAdmin() {
    if (!isAdmin()) return toast(authErrorText('not_admin'));
    openModal(
      `${window.iconHtml('users')} จัดการผู้ใช้ (Local User)`,
      `<div id="user-admin-body" class="empty-state" style="padding:16px;">กำลังโหลด...</div>`,
      true
    );
    await refreshUserAdmin();
  }

  async function refreshUserAdmin() {
    const body = $('#user-admin-body');
    if (!body) return;
    const { data, error } = await state.sb.rpc('list_local_users');
    if (error) {
      body.innerHTML = `<div class="empty-state">โหลดรายชื่อผู้ใช้ไม่สำเร็จ: ${esc(authErrorText(error))}</div>`;
      return;
    }
    const users = data || [];
    body.className = '';
    body.style.padding = '';
    body.innerHTML = `
      <form id="admin-create-form" class="form-grid" style="margin-bottom:18px;">
        <div class="field">
          <label>ชื่อผู้ใช้ (a-z 0-9 . _ -) *</label>
          <input class="input" name="username" required minlength="3" autocomplete="off" autocapitalize="none" spellcheck="false" placeholder="เช่น somchai" />
        </div>
        <div class="field">
          <label>ชื่อที่แสดง</label>
          <input class="input" name="display_name" autocomplete="off" placeholder="เช่น สมชาย" />
        </div>
        <div class="field form-full">
          <label>รหัสผ่านเริ่มต้น (อย่างน้อย 6 ตัว) *</label>
          <input class="input" name="password" type="text" required minlength="6" autocomplete="new-password" placeholder="แจ้งรหัสนี้ให้ผู้ใช้" />
        </div>
        <div class="form-full" style="display:flex;justify-content:flex-end;">
          <button type="submit" class="btn btn-primary">+ เพิ่มผู้ใช้</button>
        </div>
      </form>
      <h4 style="margin-bottom:8px;">ผู้ใช้ทั้งหมด (${users.length})</h4>
      <div class="item-list">
        ${users.map(u => `
          <div class="list-row">
            <div class="row-left">
              <div>
                <div style="font-weight:700;">${esc(u.display_name || u.username)} <span class="tag">${u.role === 'admin' ? 'Admin' : 'ผู้ใช้'}</span>${u.is_active === false ? ' <span class="tag tag-archived">ปิดใช้งาน</span>' : ''}</div>
                <div style="font-size:0.78rem;color:var(--text-muted);">@${esc(u.username)} • ${u.trip_count || 0} ทริป • สร้างเมื่อ ${fmtDateTime(u.created_at)}</div>
              </div>
            </div>
            <div class="row-right" style="flex-wrap:wrap;justify-content:flex-end;">
              <button class="btn btn-glass btn-sm" onclick="window.TripApp.adminManageTrips('${esc(u.id)}')">ทริป</button>
              <button class="btn btn-glass btn-sm" onclick="window.TripApp.adminRename('${esc(u.id)}')">เปลี่ยนชื่อ</button>
              <button class="btn btn-glass btn-sm" onclick="window.TripApp.adminResetPassword('${esc(u.id)}')">รีเซ็ตรหัสผ่าน</button>
              ${u.id === state.user?.id ? '' : `
                <button class="btn btn-glass btn-sm" onclick="window.TripApp.adminToggleRole('${esc(u.id)}')">${u.role === 'admin' ? 'ลดเป็นผู้ใช้' : 'ตั้งเป็น Admin'}</button>
                <button class="btn btn-glass btn-sm" onclick="window.TripApp.adminToggleActive('${esc(u.id)}')">${u.is_active === false ? 'เปิดใช้งาน' : 'ปิดใช้งาน'}</button>
                <button class="btn btn-danger-soft btn-sm" onclick="window.TripApp.adminDeleteUser('${esc(u.id)}')">ลบ</button>`}
            </div>
          </div>
        `).join('')}
      </div>
    `;
    state.adminUsers = users;

    $('#admin-create-form').onsubmit = async (e) => {
      e.preventDefault();
      const fd = new FormData(e.target);
      const { data: created, error: cErr } = await state.sb.rpc('admin_create_local_user', {
        p_username: String(fd.get('username') || '').trim(),
        p_password: String(fd.get('password') || ''),
        p_display_name: String(fd.get('display_name') || '').trim()
      });
      if (cErr) return toast('เพิ่มผู้ใช้ไม่สำเร็จ: ' + authErrorText(cErr));
      toast(`เพิ่มผู้ใช้ "${created?.username || ''}" แล้ว`);
      await refreshUserAdmin();
    };
  }

  // ---------- Export CSV (เปิดใน Excel ได้ ภาษาไทยไม่เพี้ยน) ----------
  function csvCell(v) {
    const t = String(v ?? '');
    return /[",\n\r]/.test(t) ? '"' + t.replace(/"/g, '""') + '"' : t;
  }
  function exportCsv() {
    const trip = currentTrip();
    if (!trip) return toast('ยังไม่มีทริปให้ส่งออก');
    const memName = (id) => state.members.find(m => m.id === id)?.name || '';
    const catName = (id) => state.categories.find(c => c.id === id)?.name || '';
    const rows = [];
    rows.push(['ทริป', trip.name, 'รหัส', trip.code, 'สกุลเงินหลัก', trip.base_currency]);
    rows.push([]);
    rows.push(['รายจ่าย']);
    rows.push(['วันที่', 'รายการ', 'หมวดหมู่', 'ผู้จ่าย', 'จำนวน', 'สกุลเงิน', 'อัตราแลกเปลี่ยน', 'ยอด(สกุลเงินหลัก)', 'หารระหว่าง', 'หมายเหตุ']);
    state.expenses.forEach(e => {
      const split = (Array.isArray(e.split_members) && e.split_members.length ? e.split_members : state.members.map(m => m.id)).map(memName).join(' / ');
      rows.push([e.expense_date, e.title, catName(e.category_id), memName(e.paid_by), e.amount, e.currency, e.exchange_rate, e.amount_base, split, e.notes || '']);
    });
    const { totalExpense, net, transfers } = computeBalances();
    rows.push([]);
    rows.push(['สรุปยอดแต่ละคน', 'รวมทั้งหมด', totalExpense]);
    rows.push(['สมาชิก', 'จ่ายไป', 'ส่วนที่ต้องรับผิดชอบ', 'คงเหลือ (+ได้คืน / - ต้องจ่าย)']);
    net.forEach(n => rows.push([n.member.name, n.paid.toFixed(2), n.owed.toFixed(2), n.balance.toFixed(2)]));
    rows.push([]);
    rows.push(['ต้องโอนเพื่อเคลียร์ยอด']);
    rows.push(['จาก', 'ไปยัง', 'จำนวน']);
    transfers.forEach(t => rows.push([t.from.name, t.to.name, t.amount]));
    rows.push([]);
    rows.push(['การจ่ายคืนที่บันทึกแล้ว']);
    rows.push(['วันที่', 'จาก', 'ไปยัง', 'จำนวน', 'หมายเหตุ']);
    state.settlements.forEach(s => rows.push([s.paid_at ? String(s.paid_at).slice(0, 10) : '', memName(s.from_member_id), memName(s.to_member_id), s.amount_base, s.note || '']));
    const csv = '\uFEFF' + rows.map(r => r.map(csvCell).join(',')).join('\r\n');
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8' });
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = `tripbuddy-${String(trip.code || 'trip').replace(/[^A-Za-z0-9_-]/g, '')}-${new Date().toISOString().slice(0, 10)}.csv`;
    document.body.appendChild(a);
    a.click();
    setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 500);
    toast('ส่งออกไฟล์ CSV แล้ว');
  }

  // ---------- Admin: จัดการทริปของผู้ใช้ ----------
  async function renderAdminTrips(userId) {
    const u = (state.adminUsers || []).find(x => x.id === userId);
    const { data, error } = await state.sb.rpc('admin_user_trips', { p_user_id: userId });
    if (error) return toast('โหลดรายการทริปไม่สำเร็จ: ' + authErrorText(error));
    const trips = data || [];
    openModal(`${window.iconHtml('archive')} ทริปของ ${esc(u?.display_name || u?.username || '')}`, `
      <div style="margin-bottom:12px;"><button class="btn btn-glass btn-sm" onclick="window.TripApp.openUserAdmin()">← กลับไปรายชื่อผู้ใช้</button></div>
      ${trips.length === 0 ? '<div class="empty-state">ยังไม่มีทริปในระบบ</div>' : `<div class="item-list">${trips.map(t => `
        <div class="list-row">
          <div class="row-left"><div>
            <div style="font-weight:700;">${esc(t.name)} <span class="trip-code-badge">${esc(t.code)}</span></div>
            <div style="font-size:0.78rem;color:var(--text-muted);">${t.status === 'archived' ? 'ประวัติย้อนหลัง' : 'กำลังใช้งาน'}</div>
          </div></div>
          <div class="row-right">
            ${t.is_member
              ? `<span class="tag tag-active">เป็นสมาชิกแล้ว</span><button class="btn btn-danger-soft btn-sm" onclick="window.TripApp.adminToggleTrip('${esc(userId)}','${esc(t.id)}',false)">นำออก</button>`
              : `<button class="btn btn-primary btn-sm" onclick="window.TripApp.adminToggleTrip('${esc(userId)}','${esc(t.id)}',true)">+ เพิ่มเข้าทริป</button>`}
          </div>
        </div>`).join('')}</div>`}
    `, true);
  }

  // ---------- Supabase Init & Real-time Sync ----------
  async function initSupabase() {
    if (!window.supabase) {
      setLiveStatus(false, 'Offline');
      renderAuthGate();
      return;
    }
    state.sb = window.supabase.createClient(SUPABASE_URL, SUPABASE_KEY);

    // หมายเหตุ: ห้าม await เรียก supabase ภายใน callback นี้โดยตรง (เสี่ยง deadlock) จึงเลื่อนด้วย setTimeout
    state.sb.auth.onAuthStateChange((event, session) => {
      state.session = session;
      state.user = session?.user || null;
      setTimeout(async () => {
        renderUserBar();
        if (state.user) {
          // SIGNED_IN ยังถูกยิงซ้ำเมื่อกลับมาที่แท็บ จึงโหลดใหม่เฉพาะเมื่อเป็นผู้ใช้คนใหม่
          if (event === 'SIGNED_IN' && state.loadedUserId !== state.user.id) {
            await runAfterLogin();
          }
        } else {
          state.loadedUserId = null;
          state.profile = null;
          renderTopBar();
          renderAuthGate();
        }
      }, 0);
    });

    await refreshSession();
    if (!isLoggedIn()) {
      setLiveStatus(false, 'ต้องล็อกอิน');
      renderTopBar();
      renderAuthGate();
      return;
    }
    await runAfterLogin();
  }

  function setLiveStatus(isOnline, label) {
    state.online = isOnline;
    const pill = $('#live-status-pill');
    pill.classList.toggle('offline', !isOnline);
    $('#live-status-text').textContent = label || (isOnline ? 'Live Online' : 'Offline');
  }

  async function loadTrips() {
    if (!state.sb || !isLoggedIn()) { state.trips = []; return; }
    const { data, error } = await state.sb
      .from('trip_trips')
      .select('*')
      .order('status', { ascending: true })
      .order('created_at', { ascending: false });
    if (error) {
      setLiveStatus(false, 'เชื่อมต่อไม่ได้');
      toast('โหลดรายการทริปไม่สำเร็จ: ' + authErrorText(error));
      return;
    }
    state.trips = data || [];
    setLiveStatus(true, 'Live Online');
  }

  async function loadTripDetails(tripId) {
    if (!tripId || !state.sb) return;
    localStorage.setItem('tripbuddy_trip_id', tripId);
    state.currentTripId = tripId;

    const [mRes, cRes, iRes, eRes, sRes, lRes, roleRes] = await Promise.all([
      state.sb.from('trip_members').select('*').eq('trip_id', tripId).order('created_at'),
      state.sb.from('trip_categories').select('*').eq('trip_id', tripId).order('created_at'),
      state.sb.from('trip_itinerary').select('*').eq('trip_id', tripId).order('day_date').order('time_start'),
      state.sb.from('trip_expenses').select('*').eq('trip_id', tripId).order('expense_date', { ascending: false }).order('created_at', { ascending: false }),
      state.sb.from('trip_settlements').select('*').eq('trip_id', tripId).order('paid_at', { ascending: false }),
      state.sb.from('trip_logs').select('*').eq('trip_id', tripId).order('created_at', { ascending: false }).limit(100),
      state.user ? state.sb.from('trip_memberships').select('role').eq('trip_id', tripId).eq('user_id', state.user.id).maybeSingle() : Promise.resolve({ data: null })
    ]);

    state.members = mRes.data || [];
    state.categories = cRes.data || [];
    state.itinerary = iRes.data || [];
    state.expenses = eRes.data || [];
    state.settlements = sRes.data || [];
    state.logs = lRes.data || [];
    state.myRole = roleRes?.data?.role || null;

    const meMember = myMember();
    if (meMember) {
      state.actorName = meMember.name;
      localStorage.setItem('tripbuddy_actor', state.actorName);
    } else if (!state.actorName || !state.members.some(m => m.name === state.actorName)) {
      state.actorName = state.members[0]?.name || '';
      localStorage.setItem('tripbuddy_actor', state.actorName);
    }

    renderAll();
  }

  let reloadTimer = null;
  function scheduleReload(tripId) {
    clearTimeout(reloadTimer);
    reloadTimer = setTimeout(() => {
      if (state.currentTripId === tripId) loadTripDetails(tripId);
    }, 180);
  }

  function subscribeRealtime(tripId) {
    if (!state.sb) return;
    if (state.realtimeChannel) {
      state.sb.removeChannel(state.realtimeChannel);
    }

    const ch = state.sb.channel(`trip-live-${tripId}`);
    const tables = ['trip_members', 'trip_categories', 'trip_itinerary', 'trip_expenses', 'trip_settlements', 'trip_logs'];
    tables.forEach(tbl => {
      ch.on('postgres_changes', { event: '*', schema: 'public', table: tbl, filter: `trip_id=eq.${tripId}` }, () => {
        scheduleReload(tripId);
      });
    });
    ch.on('postgres_changes', { event: '*', schema: 'public', table: 'trip_trips' }, async () => {
      await loadTrips();
      if (state.currentTripId) scheduleReload(state.currentTripId);
      else renderAll();
    });

    ch.subscribe(status => {
      if (status === 'SUBSCRIBED') setLiveStatus(true, 'Live Online');
      else if (status === 'CHANNEL_ERROR' || status === 'TIMED_OUT') setLiveStatus(false, 'กำลังเชื่อมใหม่...');
    });
    state.realtimeChannel = ch;
  }

  async function writeLog(action, entityType, summary) {
    const trip = currentTrip();
    if (!trip || !state.sb) return;
    await state.sb.from('trip_logs').insert({
      trip_id: trip.id,
      actor_name: getActor(),
      action,
      entity_type: entityType,
      summary
    });
  }

  // ---------- Expense & Debt Calculation ----------
  function computeBalances() {
    const paid = {};
    const owed = {};
    state.members.forEach(m => { paid[m.id] = 0; owed[m.id] = 0; });

    let totalExpense = 0;
    state.expenses.forEach(exp => {
      const amt = Number(exp.amount_base || 0);
      totalExpense += amt;
      if (exp.paid_by && paid[exp.paid_by] !== undefined) {
        paid[exp.paid_by] += amt;
      }
      if (exp.split_type === 'custom' && exp.split_amounts && Object.keys(exp.split_amounts).length) {
        Object.entries(exp.split_amounts).forEach(([mid, share]) => {
          if (owed[mid] !== undefined) owed[mid] += Number(share || 0);
        });
      } else {
        const list = (Array.isArray(exp.split_members) && exp.split_members.length)
          ? exp.split_members.filter(id => owed[id] !== undefined)
          : state.members.map(m => m.id);
        if (list.length > 0) {
          const each = amt / list.length;
          list.forEach(id => { owed[id] += each; });
        }
      }
    });

    // Apply recorded settlements
    state.settlements.forEach(s => {
      const amt = Number(s.amount_base || 0);
      if (paid[s.from_member_id] !== undefined) paid[s.from_member_id] += amt;
      if (paid[s.to_member_id] !== undefined) paid[s.to_member_id] -= amt;
    });

    const net = state.members.map(m => ({
      member: m,
      paid: paid[m.id] || 0,
      owed: owed[m.id] || 0,
      balance: (paid[m.id] || 0) - (owed[m.id] || 0)
    }));

    // Greedy minimum-transfer debt simplification
    const debtors = net.filter(x => x.balance < -0.01).map(x => ({ ...x, rem: -x.balance })).sort((a, b) => b.rem - a.rem);
    const creditors = net.filter(x => x.balance > 0.01).map(x => ({ ...x, rem: x.balance })).sort((a, b) => b.rem - a.rem);
    const transfers = [];

    let i = 0, j = 0;
    while (i < debtors.length && j < creditors.length) {
      const amt = Math.min(debtors[i].rem, creditors[j].rem);
      if (amt > 0.5) {
        transfers.push({
          from: debtors[i].member,
          to: creditors[j].member,
          amount: Math.round(amt * 100) / 100
        });
      }
      debtors[i].rem -= amt;
      creditors[j].rem -= amt;
      if (debtors[i].rem < 0.01) i++;
      if (creditors[j].rem < 0.01) j++;
    }

    return { totalExpense, net, transfers };
  }
