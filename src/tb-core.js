// TripBuddy — แกนหลัก: สถานะ, Supabase, ล็อกอิน, ข้อมูลทริป, หน้าหลัก, ฟอร์มหลัก, TripApp API
'use strict';

// ===================== สถานะ, Supabase, ล็อกอิน/Local User, โหลดข้อมูลทริป, คำนวณยอด, แผง Admin =====================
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
    logFilterType: 'all',
    logShow: 20,
    logsMore: false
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
    const sym = CURRENCIES[cur] || cur;
    const val = Number(num || 0);
    return `${val.toLocaleString('th-TH', { minimumFractionDigits: val % 1 === 0 ? 0 : 2, maximumFractionDigits: 2 })} ${sym}`;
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
    const me = myMember();
    return me?.name || state.profile?.display_name || state.profile?.username || 'สมาชิก';
  }

  function isTripOwner(trip = currentTrip()) {
    if (!trip || !state.user) return false;
    return trip.created_by === state.user.id || (trip.id === state.currentTripId && state.myRole === 'owner');
  }
  // ปิดระบบหารเงิน: ยอดของบิลเห็นเฉพาะคนที่บันทึก (ซ่อนที่หน้าจอ/ส่งออก)
  function tbSplitOff(trip = currentTrip()) { return !!trip && trip.split_enabled === false; }
  // หัวหน้าทริปเห็นทุกบิล และตั้งได้ว่าใครเห็นบ้าง (trip.bill_visibility / trip.bill_viewers)
  function tbCanSeeAllBills(trip = currentTrip()) {
    if (!trip || !tbSplitOff(trip)) return true;
    if (isTripOwner(trip)) return true;
    if (trip.bill_visibility === 'all') return true;
    return !!state.user && Array.isArray(trip.bill_viewers) && trip.bill_viewers.includes(state.user.id);
  }
  function tbAmountHidden(e) {
    if (!tbSplitOff() || tbCanSeeAllBills()) return false;
    return !(state.user && e && e.created_by === state.user.id);
  }
  window.tbCanSeeAllBills = tbCanSeeAllBills;
  function tbLogText(l) {
    const t = String((l && l.summary) || '');
    if (!tbSplitOff() || !l || l.entity_type !== 'expense') return t;
    return t.replace(/\s*\([^()]*\d[^()]*\)\s*$/, '');
  }
  window.tbSplitOff = tbSplitOff; window.tbAmountHidden = tbAmountHidden; window.tbLogText = tbLogText;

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
      'Invalid login credentials': 'ชื่อผู้ใช้/อีเมล หรือรหัสผ่านไม่ถูกต้อง',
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
      signup_disabled: 'ขณะนี้ปิดรับสมัครสมาชิกชั่วคราว',
      'Signups not allowed': 'ขณะนี้ปิดรับสมัครสมาชิกชั่วคราว',
      'Email signups are disabled': 'ขณะนี้ปิดรับสมัครสมาชิกชั่วคราว',
      login_locked: 'ใส่รหัสผ่านผิดหลายครั้ง กรุณารอ 15 นาทีแล้วลองใหม่',
      'Email link is invalid or has expired': 'ลิงก์หมดอายุหรือถูกใช้ไปแล้ว กรุณาขอลิงก์ใหม่',
      'Token has expired or is invalid': 'ลิงก์หมดอายุหรือถูกใช้ไปแล้ว กรุณาขอลิงก์ใหม่',
      'same as the old': 'อีเมลใหม่ต้องไม่ซ้ำกับอีเมลเดิม',
      'already been registered': 'อีเมลนี้มีบัญชีอื่นใช้อยู่แล้ว',
      signup_rate_limited: 'มีผู้สมัครจำนวนมาก กรุณาลองใหม่ภายหลัง',
      'Database error saving new user': 'สมัครไม่สำเร็จ ชื่อผู้ใช้อาจถูกใช้แล้ว หรือระบบปิดรับสมัครชั่วคราว',
      'Email not confirmed': 'ยังไม่ได้ยืนยันอีเมล กรุณากดลิงก์ในอีเมลที่ส่งไป (ดูในโฟลเดอร์สแปมด้วย)',
      'User already registered': 'อีเมลนี้สมัครไว้แล้ว ลองเข้าสู่ระบบหรือกดลืมรหัสผ่าน',
      'Unable to validate email': 'รูปแบบอีเมลไม่ถูกต้อง',
      'invalid format': 'รูปแบบอีเมลไม่ถูกต้อง',
      'Password should be': 'รหัสผ่านต้องมีอย่างน้อย 6 ตัวอักษร',
      last_admin: 'คุณเป็นผู้ดูแลระบบคนสุดท้าย ต้องตั้งผู้ดูแลระบบคนอื่นก่อน',
      owner_of_shared_trips: 'ต้องโอนหัวหน้าทริปที่ยังมีสมาชิกคนอื่นก่อน',
      confirm_required: 'พิมพ์คำยืนยันให้ถูกต้อง',
      trip_limit: 'สร้างทริปครบจำนวนที่กำหนดแล้ว กด "สร้างทริป" อีกครั้งเพื่อขยายหรือขอเพิ่ม',
      quota_self_max: 'ขยายเองครบแล้ว ส่งคำขอถึงผู้ดูแลระบบแทน',
      quota_not_full: 'ยังสร้างทริปไม่ครบจำนวน',
      quota_expand_first: 'กดขยายเพิ่มอีก 20 ทริปก่อน',
      quota_request_pending: 'ส่งคำขอไว้แล้ว รอผู้ดูแลระบบอนุมัติ',
      request_not_found: 'ไม่พบคำขอนี้ หรือจัดการไปแล้ว',
      invite_not_found: 'ไม่พบลิงก์เชิญนี้',
      invite_expired: 'ลิงก์เชิญหมดอายุแล้ว ขอลิงก์ใหม่จากหัวหน้าทริป',
      invite_revoked: 'ลิงก์เชิญถูกยกเลิกแล้ว ขอลิงก์ใหม่จากหัวหน้าทริป',
      invite_used_up: 'ลิงก์เชิญถูกใช้ครบจำนวนแล้ว ขอลิงก์ใหม่จากหัวหน้าทริป',
      too_many_invites: 'มีลิงก์เชิญที่ยังใช้ได้มากเกินไป กรุณายกเลิกลิงก์เก่าก่อน',
      user_inactive: 'บัญชีนี้ถูกปิดใช้งาน',
      name_required: 'กรุณากรอกชื่อ',
      cannot_remove_owner: 'ไม่สามารถนำหัวหน้าทริปออกได้',
      'User is banned': 'บัญชีนี้ถูกปิดใช้งาน กรุณาติดต่อผู้ดูแลระบบ',
      'row-level security': 'คุณไม่มีสิทธิ์ทำรายการนี้ (แก้ไข/ลบได้เฉพาะรายการของตัวเองหรือหัวหน้าทริป)',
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
          <h2 style="margin:8px 0;">ตั้งค่าครั้งแรก: สร้างผู้ดูแลระบบ</h2>
          <p style="margin-bottom:16px;">ยังไม่มีผู้ดูแลระบบ กรุณาสร้างบัญชีผู้ดูแลระบบคนแรก</p>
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

    await renderLoginSignup(container);
  }

  // ---------- เข้าสู่ระบบ / สมัครสมาชิก / ลืมรหัสผ่าน / ลิงก์เชิญ ----------
  const INVITE_KEY = 'tripbuddy_invite';

  function pendingInvite() {
    try {
      const p = new URLSearchParams(location.search);
      const t = (p.get('invite') || '').trim().toLowerCase();
      if (/^[a-f0-9]{16,64}$/.test(t)) localStorage.setItem(INVITE_KEY, JSON.stringify({ t, at: Date.now() }));
      const raw = JSON.parse(localStorage.getItem(INVITE_KEY) || 'null');
      if (!raw || !raw.t) return '';
      if (Date.now() - (raw.at || 0) > 2 * 24 * 3600 * 1000) { localStorage.removeItem(INVITE_KEY); return ''; }
      return raw.t;
    } catch (_) { return ''; }
  }

  function clearInvite() {
    try {
      localStorage.removeItem(INVITE_KEY);
      const p = new URLSearchParams(location.search);
      if (p.has('invite')) { p.delete('invite'); history.replaceState({}, '', location.pathname + (p.toString() ? '?' + p : '') + location.hash); }
    } catch (_) { /* ignore */ }
  }

  function appBaseUrl() { return location.origin + location.pathname; }

  function inviteStatusText(st) {
    return { expired: 'หมดอายุแล้ว', revoked: 'ถูกยกเลิกแล้ว', used_up: 'ถูกใช้ครบจำนวนแล้ว' }[st] || 'ใช้ไม่ได้';
  }

  async function renderLoginSignup(container, mode) {
    container = container || $('#tab-content');
    if (!container || isLoggedIn()) return;
    mode = mode || state.authMode || 'login';
    const inv = pendingInvite();
    let inviteHtml = '';
    if (inv) {
      const { data } = await state.sb.rpc('get_trip_invite', { p_token: inv });
      if (isLoggedIn()) return;
      if (data && data.status === 'ok') {
        inviteHtml = `<div class="auth-invite">💌 <strong>${esc(data.inviter || 'เพื่อน')}</strong> ชวนคุณเข้าทริป <strong>${esc(data.trip_name || '')}</strong>
          <div class="hint">เข้าสู่ระบบ หรือสมัครสมาชิกก่อน แล้วระบบจะพาเข้าทริปให้อัตโนมัติ</div></div>`;
        if (!state.authMode) mode = 'signup';
      } else {
        state.inviteBad = `ลิงก์เชิญนี้${inviteStatusText(data && data.status)} กรุณาขอลิงก์ใหม่จากหัวหน้าทริป`;
        clearInvite();
      }
    }
    if (!inviteHtml && state.inviteBad) inviteHtml = `<div class="auth-invite bad">${esc(state.inviteBad)}</div>`;
    let signupOn = true;
    try { const { data } = await state.sb.rpc('get_signup_settings'); if (data && data.signup_enabled === false) signupOn = false; } catch (_) { /* ignore */ }
    if (isLoggedIn()) return;
    if (!signupOn && mode === 'signup') mode = 'login';
    state.authMode = mode;

    const tabs = (mode === 'login' || mode === 'signup') && signupOn ? `
      <div class="sp-seg auth-tabs">
        <button type="button" data-mode="login" class="${mode === 'login' ? 'on' : ''}">เข้าสู่ระบบ</button>
        <button type="button" data-mode="signup" class="${mode === 'signup' ? 'on' : ''}">สมัครสมาชิก</button>
      </div>` : '';

    let body = '';
    if (mode === 'login') {
      body = `
        <form id="login-form" class="form-grid" style="text-align:left;">
          <div class="field form-full">
            <label>ชื่อผู้ใช้ หรือ อีเมล</label>
            <input class="input" id="auth-username" name="username" required autocomplete="username" autocapitalize="none" spellcheck="false" />
          </div>
          <div class="field form-full">
            <label>รหัสผ่าน</label>
            <input class="input" id="auth-password" name="password" type="password" required autocomplete="current-password" />
          </div>
          <div class="form-full auth-row">
            <button type="button" class="auth-link" data-mode="forgot">ลืมรหัสผ่าน?</button>
            <button type="submit" class="btn btn-primary" id="btn-login">เข้าสู่ระบบ</button>
          </div>
          ${signupOn ? '' : '<p class="hint form-full">ขณะนี้ปิดรับสมัครสมาชิกชั่วคราว</p>'}
        </form>`;
    } else if (mode === 'signup') {
      body = `
        <form id="signup-form" class="form-grid" style="text-align:left;">
          <div class="field form-full">
            <label>ชื่อที่แสดงในทริป *</label>
            <input class="input" name="display_name" required maxlength="60" autocomplete="nickname" placeholder="เช่น เจษ" />
          </div>
          <div class="field">
            <label>ชื่อผู้ใช้ (a-z 0-9 . _ - 3–32 ตัว) *</label>
            <input class="input" name="username" required minlength="3" maxlength="32" autocomplete="username" autocapitalize="none" spellcheck="false" />
          </div>
          <div class="field">
            <label>อีเมล *</label>
            <input class="input" name="email" type="email" required autocomplete="email" autocapitalize="none" spellcheck="false" />
          </div>
          <div class="field">
            <label>รหัสผ่าน (อย่างน้อย 6 ตัว) *</label>
            <input class="input" name="password" type="password" required minlength="6" autocomplete="new-password" />
          </div>
          <div class="field">
            <label>ยืนยันรหัสผ่าน *</label>
            <input class="input" name="password2" type="password" required minlength="6" autocomplete="new-password" />
          </div>
          <p class="hint form-full">ระบบจะส่งลิงก์ยืนยันไปที่อีเมล เข้าสู่ระบบได้ทั้งชื่อผู้ใช้และอีเมล ลืมรหัสผ่านก็ตั้งใหม่เองได้ทางอีเมล</p>
          <div class="form-full" style="display:flex;justify-content:flex-end;">
            <button type="submit" class="btn btn-primary" id="btn-signup">สมัครสมาชิก</button>
          </div>
        </form>`;
    } else if (mode === 'forgot') {
      body = `
        <h3 style="margin:0 0 8px;">ลืมรหัสผ่าน</h3>
        <form id="forgot-form" class="form-grid" style="text-align:left;">
          <div class="field form-full">
            <label>อีเมลที่ใช้สมัคร</label>
            <input class="input" name="email" type="email" required autocomplete="email" autocapitalize="none" spellcheck="false" />
          </div>
          <p class="hint form-full">บัญชีเก่าที่ยังไม่มีอีเมล: เข้าสู่ระบบแล้วเพิ่มอีเมลที่เมนู "✉️ อีเมลของฉัน" ก่อน จึงจะใช้ลืมรหัสผ่านได้</p>
          <div class="form-full auth-row">
            <button type="button" class="auth-link" data-mode="login">← กลับไปเข้าสู่ระบบ</button>
            <button type="submit" class="btn btn-primary" id="btn-forgot">ส่งลิงก์ตั้งรหัสใหม่</button>
          </div>
        </form>`;
    } else if (mode === 'sent') {
      body = `
        <div style="font-size:2.4rem;">📬</div>
        <h3 style="margin:6px 0;">${esc(state.authSentTitle || 'ตรวจสอบอีเมลของคุณ')}</h3>
        <p>${esc(state.authSentText || '')}</p>
        <p class="hint">ไม่เห็นอีเมล? ดูในโฟลเดอร์สแปม/โปรโมชัน หรือรอสักครู่แล้วลองใหม่</p>
        <div class="auth-row" style="justify-content:center;margin-top:12px;">
          <button type="button" class="btn btn-glass" data-mode="login">กลับไปเข้าสู่ระบบ</button>
        </div>`;
    }

    container.innerHTML = `
      <div class="card glass empty-state auth-card" style="max-width:560px;margin:40px auto;">
        ${window.iconHtml('plane')}
        <h2 style="margin:8px 0 4px;">TripBuddy</h2>
        <p style="margin-bottom:14px;">วางแผนทริปกับเพื่อน ตารางเที่ยว ที่พัก และเก็บบิลไว้ในที่เดียว</p>
        ${inviteHtml}
        ${tabs}
        ${body}
      </div>`;

    $$('#tab-content [data-mode]').forEach(b => { b.onclick = () => { state.authMode = b.dataset.mode; renderLoginSignup(container); }; });

    const lf = $('#login-form');
    if (lf) lf.onsubmit = async (e) => {
      e.preventDefault();
      const fd = new FormData(e.target);
      const btn = $('#btn-login'); if (btn) btn.disabled = true;
      try { await signInLocal(fd.get('username'), fd.get('password')); } finally { if (btn) btn.disabled = false; }
    };
    const sf = $('#signup-form');
    if (sf) sf.onsubmit = async (e) => {
      e.preventDefault();
      const btn = $('#btn-signup'); if (btn) btn.disabled = true;
      try { await submitSignup(new FormData(e.target)); } finally { if (btn) btn.disabled = false; }
    };
    const ff = $('#forgot-form');
    if (ff) ff.onsubmit = async (e) => {
      e.preventDefault();
      const btn = $('#btn-forgot'); if (btn) btn.disabled = true;
      try { await submitForgot(String(new FormData(e.target).get('email') || '')); } finally { if (btn) btn.disabled = false; }
    };
  }

  async function submitSignup(fd) {
    const display = String(fd.get('display_name') || '').trim();
    const pw = String(fd.get('password') || '');
    const uname = String(fd.get('username') || '').trim().toLowerCase();
    if (!display) return toast('กรุณากรอกชื่อที่แสดง');
    if (uname.length < 3) return toast(authErrorText('username_too_short'));
    if (!/^[a-z0-9._-]{3,32}$/.test(uname)) return toast(authErrorText('username_invalid'));
    if (pw.length < 6) return toast(authErrorText('password_too_short'));
    if (pw !== String(fd.get('password2') || '')) return toast('รหัสผ่านและยืนยันรหัสผ่านไม่ตรงกัน');
    const email = String(fd.get('email') || '').trim().toLowerCase();
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return toast('รูปแบบอีเมลไม่ถูกต้อง');
    if (email.endsWith('@' + LOCAL_EMAIL_DOMAIN)) return toast('ใช้อีเมลนี้สมัครไม่ได้');
    const { data: free, error: avErr } = await state.sb.rpc('username_available', { p_username: uname });
    if (avErr) return toast('สมัครไม่สำเร็จ: ' + authErrorText(avErr));
    if (!free) return toast(authErrorText('username_exists'));
    const inv = pendingInvite();
    const meta = { display_name: display, username: uname };
    if (inv) meta.invite_token = inv; // เก็บลิงก์เชิญไว้กับบัญชี ยืนยันอีเมลจากเครื่องไหนก็เข้าทริปถูก
    const { data, error } = await state.sb.auth.signUp({
      email, password: pw,
      options: { data: meta, emailRedirectTo: appBaseUrl() }
    });
    if (error) return toast('สมัครไม่สำเร็จ: ' + authErrorText(error));
    if (data && data.user && Array.isArray(data.user.identities) && data.user.identities.length === 0) {
      return toast(authErrorText('User already registered'));
    }
    if (data && data.session) { state.authMode = null; toast('สมัครสมาชิกสำเร็จ'); await runAfterLogin(); return; }
    state.authSentTitle = 'ยืนยันอีเมลเพื่อเริ่มใช้งาน';
    state.authSentText = `ส่งลิงก์ยืนยันไปที่ ${email} แล้ว เปิดอีเมลแล้วกด "ยืนยันอีเมล" ระบบจะพาเข้าสู่ระบบให้`;
    state.authMode = 'sent';
    renderLoginSignup();
  }

  async function submitForgot(email) {
    email = String(email || '').trim().toLowerCase();
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return toast('รูปแบบอีเมลไม่ถูกต้อง');
    if (email.endsWith('@' + LOCAL_EMAIL_DOMAIN)) return toast('บัญชีนี้ยังไม่มีอีเมลจริง เข้าสู่ระบบแล้วเพิ่มอีเมลก่อน');
    const { error } = await state.sb.auth.resetPasswordForEmail(email, { redirectTo: appBaseUrl() });
    if (error) return toast('ส่งอีเมลไม่สำเร็จ: ' + authErrorText(error));
    state.authSentTitle = 'ส่งลิงก์ตั้งรหัสผ่านใหม่แล้ว';
    state.authSentText = `ถ้ามีบัญชีที่ใช้อีเมล ${email} ระบบได้ส่งลิงก์ตั้งรหัสผ่านใหม่ไปแล้ว กดลิงก์ในอีเมลเพื่อตั้งรหัสใหม่`;
    state.authMode = 'sent';
    renderLoginSignup();
  }

  function openRecoveryPassword() {
    openModal('ตั้งรหัสผ่านใหม่', `
      <form id="recover-form" class="form-grid">
        <div class="field"><label>รหัสผ่านใหม่ (อย่างน้อย 6 ตัว) *</label>
          <input class="input" type="password" name="new1" required minlength="6" autocomplete="new-password" /></div>
        <div class="field"><label>ยืนยันรหัสผ่านใหม่ *</label>
          <input class="input" type="password" name="new2" required minlength="6" autocomplete="new-password" /></div>
        <div class="form-full" style="display:flex;justify-content:flex-end;">
          <button type="submit" class="btn btn-primary">บันทึกรหัสผ่านใหม่</button>
        </div>
      </form>`);
    $('#recover-form').onsubmit = async (e) => {
      e.preventDefault();
      const fd = new FormData(e.target);
      const p1 = String(fd.get('new1') || '');
      if (p1.length < 6) return toast(authErrorText('password_too_short'));
      if (p1 !== String(fd.get('new2') || '')) return toast('รหัสผ่านใหม่และยืนยันไม่ตรงกัน');
      const { error } = await state.sb.auth.updateUser({ password: p1 });
      if (error) return toast('ตั้งรหัสผ่านไม่สำเร็จ: ' + authErrorText(error));
      closeModal();
      toast('ตั้งรหัสผ่านใหม่เรียบร้อยแล้ว');
    };
  }

  async function acceptPendingInvite() {
    if (!isLoggedIn()) return;
    const metaInv = String(state.user?.user_metadata?.invite_token || '').toLowerCase();
    const inv = pendingInvite() || (/^[a-f0-9]{16,64}$/.test(metaInv) ? metaInv : '');
    if (metaInv) { try { await state.sb.auth.updateUser({ data: { invite_token: null } }); } catch (_) { /* ignore */ } }
    if (!inv) return;
    const { data, error } = await state.sb.rpc('accept_trip_invite', { p_token: inv });
    clearInvite();
    if (error) { toast('เข้าร่วมทริปไม่สำเร็จ: ' + authErrorText(error)); return; }
    if (data && data.trip_id) {
      state.currentTripId = data.trip_id;
      try { localStorage.setItem('tripbuddy_trip_id', data.trip_id); } catch (_) { /* ignore */ }
      toast(data.status === 'joined' ? 'เข้าร่วมทริปเรียบร้อยแล้ว 🎉' : 'คุณเป็นสมาชิกทริปนี้อยู่แล้ว');
    }
  }

  function ensureAdminButton() {
    const pill = $('#user-pill');
    if (!pill) return null;
    let btn = $('#btn-admin-users');
    if (!btn) {
      btn = document.createElement('button');
      btn.id = 'btn-admin-users';
      btn.className = 'btn btn-glass btn-sm';
      btn.style.padding = '4px 10px';
      btn.textContent = '⚙️ ตั้งค่าระบบ';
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

  // ---------- อีเมลของฉัน (เพิ่ม/เปลี่ยน) ----------
  function hasRealEmail() {
    const e = String(state.user?.email || '').toLowerCase();
    return !!e && !e.endsWith('@' + LOCAL_EMAIL_DOMAIN);
  }

  function ensureEmailButton() {
    const pill = $('#user-pill');
    if (!pill) return null;
    let btn = $('#btn-my-email');
    if (!btn) {
      btn = document.createElement('button');
      btn.id = 'btn-my-email';
      btn.className = 'btn btn-glass btn-sm';
      btn.style.padding = '4px 10px';
      btn.onclick = () => openMyAccount();
      const pw = $('#btn-change-password');
      pill.insertBefore(btn, pw || $('#btn-logout') || null);
    }
    btn.textContent = hasRealEmail() || !isLoggedIn() ? '👤 บัญชีของฉัน' : '👤 บัญชีของฉัน (เพิ่มอีเมล)';
    return btn;
  }

  function renderEmailNudge() {
    const old = $('#tb-email-nudge'); if (old) old.remove();
  }

  // บัญชีที่ยังไม่มีอีเมล: เด้งหน้าต่างให้เพิ่มอีเมล (ครั้งละ 1 ครั้งต่อการเปิดแอป)
  function maybePromptEmail() {
    if (!isLoggedIn() || hasRealEmail() || state.user?.new_email) return;
    try { if (sessionStorage.getItem('tb_email_prompt_off')) return; } catch (_) { /* ignore */ }
    if ($('#modal-backdrop.open') || $('#th-panel[aria-hidden="false"]')) return;
    openMyEmail(true);
  }

  // ---------- บัญชีของฉัน: อีเมล รหัสผ่าน และลบบัญชี (แยกไว้ด้านล่าง กันกดผิด) ----------
  function openMyAccount() {
    if (!isLoggedIn()) return;
    const uname = state.profile?.username || '';
    const real = hasRealEmail();
    openModal('👤 บัญชีของฉัน', `
      <div class="acc-rows">
        <div class="acc-row"><div><div class="acc-k">ชื่อผู้ใช้</div><div class="acc-v">@${esc(uname)}</div></div></div>
        <div class="acc-row"><div><div class="acc-k">อีเมล</div><div class="acc-v">${real ? esc(state.user.email) : '<span style="color:var(--text-muted);">ยังไม่มี</span>'}</div></div>
          <button type="button" class="btn ${real ? 'btn-glass' : 'btn-primary'} btn-sm" id="acc-email">${real ? 'เปลี่ยนอีเมล' : 'เพิ่มอีเมล'}</button></div>
        <div class="acc-row"><div><div class="acc-k">รหัสผ่าน</div><div class="acc-v">••••••</div></div>
          <button type="button" class="btn btn-glass btn-sm" id="acc-pw">เปลี่ยนรหัสผ่าน</button></div>
      </div>
      <details class="acc-danger">
        <summary>การตั้งค่าขั้นสูง</summary>
        <div class="acc-danger-box">
          <div><div style="font-weight:700;">ลบบัญชีถาวร</div>
            <div class="hint">ลบบัญชีและข้อมูลส่วนตัวทั้งหมด กู้คืนไม่ได้</div></div>
          <button type="button" class="btn btn-danger-soft btn-sm" id="acc-del">ลบบัญชี…</button>
        </div>
      </details>`);
    $('#acc-email').onclick = () => openMyEmail();
    $('#acc-pw').onclick = () => openChangePassword();
    $('#acc-del').onclick = () => { closeModal(); window.TripApp && window.TripApp.openDeleteAccount && window.TripApp.openDeleteAccount(); };
  }

  function openMyEmail(prompt) {
    if (!isLoggedIn()) return;
    const real = hasRealEmail();
    const later = () => { try { sessionStorage.setItem('tb_email_prompt_off', '1'); } catch (_) { /* ignore */ } closeModal(); };
    const pending = state.user?.new_email || '';
    openModal(real ? '✉️ อีเมลของฉัน' : '✉️ เพิ่มอีเมลให้บัญชีของคุณ', `
      ${prompt ? '<p class="form-full" style="margin:0 0 10px;">บัญชีนี้ยังไม่มีอีเมล กรุณาเพิ่มอีเมลไว้ เพื่อใช้ <strong>ลืมรหัสผ่าน</strong> และเข้าสู่ระบบด้วยอีเมลได้เอง</p>' : ''}
      <form id="email-form" class="form-grid">
        <div class="field form-full"><label>อีเมลปัจจุบัน</label>
          <div class="input" style="opacity:.8;">${real ? esc(state.user.email) : 'ยังไม่มี'}</div>
          ${pending ? `<div class="hint">รอยืนยัน: ${esc(pending)} (เปิดอีเมลแล้วกดยืนยัน)</div>` : ''}</div>
        <div class="field form-full"><label>${real ? 'อีเมลใหม่' : 'อีเมล'} *</label>
          <input class="input" type="email" name="email" required autocomplete="email" autocapitalize="none" spellcheck="false" /></div>
        <div class="field form-full"><label>รหัสผ่านปัจจุบัน (เพื่อยืนยันว่าเป็นคุณ) *</label>
          <input class="input" type="password" name="pw" required autocomplete="current-password" /></div>
        <p class="hint form-full">ระบบจะส่งลิงก์ยืนยันไปที่อีเมลใหม่ อีเมลจะเปลี่ยนหลังกดยืนยันแล้วเท่านั้น หลังจากนั้นเข้าสู่ระบบได้ทั้งชื่อผู้ใช้และอีเมล</p>
        <div class="form-full" style="display:flex;justify-content:flex-end;gap:8px;">
          <button type="button" class="btn btn-glass" id="btn-email-later">${prompt ? 'ไว้ทีหลัง' : 'ยกเลิก'}</button>
          <button type="submit" class="btn btn-primary" id="btn-email-save">ส่งลิงก์ยืนยัน</button>
        </div>
      </form>`);
    $('#btn-email-later').onclick = later;
    $('#email-form').onsubmit = async (e) => {
      e.preventDefault();
      const fd = new FormData(e.target);
      const email = String(fd.get('email') || '').trim().toLowerCase();
      if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) || email.endsWith('@' + LOCAL_EMAIL_DOMAIN)) return toast('รูปแบบอีเมลไม่ถูกต้อง');
      if (email === String(state.user.email || '').toLowerCase()) return toast(authErrorText('same as the old'));
      const btn = $('#btn-email-save'); if (btn) btn.disabled = true;
      try {
        const { data: ok, error: vErr } = await state.sb.rpc('verify_my_password', { p_password: String(fd.get('pw') || '') });
        if (vErr) return toast('ไม่สำเร็จ: ' + authErrorText(vErr));
        if (!ok) return toast(authErrorText('wrong_password'));
        const { error } = await state.sb.auth.updateUser({ email }, { emailRedirectTo: appBaseUrl() });
        if (error) return toast('ส่งลิงก์ไม่สำเร็จ: ' + authErrorText(error));
        try { sessionStorage.setItem('tb_email_prompt_off', '1'); } catch (_) { /* ignore */ }
        closeModal();
        openModal('📬 ตรวจสอบอีเมล', `<p>ส่งลิงก์ยืนยันไปที่ <strong>${esc(email)}</strong> แล้ว เปิดอีเมลแล้วกด "ยืนยันอีเมลใหม่"</p>
          <p class="hint">ไม่เห็นอีเมล? ดูในโฟลเดอร์สแปม/อีเมลขยะ</p>`);
      } finally { if (btn) btn.disabled = false; }
    };
  }

  // ---------- หน้ายืนยันจากลิงก์ในอีเมล (กันระบบสแกนลิงก์ของ Hotmail/Outlook กดแทน) ----------
  function verifyParams() {
    try {
      const p = new URLSearchParams(location.search);
      const th = p.get('tb_verify') || '';
      const type = p.get('type') || '';
      if (!/^[A-Za-z0-9_-]{10,200}$/.test(th)) return null;
      if (!['signup', 'email', 'recovery', 'email_change', 'invite', 'magiclink'].includes(type)) return null;
      return { th, type };
    } catch (_) { return null; }
  }
  function clearVerifyParams() {
    try {
      const p = new URLSearchParams(location.search);
      ['tb_verify', 'type'].forEach(k => p.delete(k));
      history.replaceState({}, '', location.pathname + (p.toString() ? '?' + p : '') + location.hash);
    } catch (_) { /* ignore */ }
  }
  function renderVerifyPage(v) {
    const container = $('#tab-content');
    if (!container) return;
    const txt = {
      recovery: ['🔑', 'ตั้งรหัสผ่านใหม่', 'กดปุ่มด้านล่างเพื่อไปตั้งรหัสผ่านใหม่', 'ตั้งรหัสผ่านใหม่'],
      email_change: ['✉️', 'ยืนยันอีเมลใหม่', 'กดปุ่มด้านล่างเพื่อยืนยันว่าอีเมลนี้เป็นของคุณ', 'ยืนยันอีเมลใหม่']
    }[v.type] || ['✅', 'อีกขั้นเดียว ยังไม่เสร็จ', 'กดปุ่ม "ยืนยันอีเมล" ด้านล่าง แล้วระบบจะพาเข้าแอปให้เอง', 'ยืนยันอีเมล'];
    container.innerHTML = `
      <div class="card glass empty-state auth-card" style="max-width:520px;margin:40px auto;">
        <div style="font-size:2.4rem;">${txt[0]}</div>
        <h2 style="margin:8px 0 4px;">${txt[1]}</h2>
        <p style="margin-bottom:16px;">${txt[2]}</p>
        <div class="auth-row" style="justify-content:center;gap:8px;">
          <button type="button" class="btn btn-primary" id="btn-verify-go">${txt[3]}</button>
        </div>
        <p class="hint" id="verify-msg" style="margin-top:12px;"></p>
      </div>`;
    $('#btn-verify-go').onclick = async () => {
      const btn = $('#btn-verify-go'); btn.disabled = true;
      $('#verify-msg').textContent = 'กำลังตรวจสอบ...';
      const type = v.type === 'signup' ? 'email' : v.type;
      if (v.type === 'recovery') state._recoveryPending = true;
      const { error } = await state.sb.auth.verifyOtp({ token_hash: v.th, type });
      clearVerifyParams();
      state._verifyOpen = false;
      if (error) {
        state._recoveryPending = false;
        $('#verify-msg').textContent = authErrorText(error);
        btn.textContent = 'ไปหน้าเข้าสู่ระบบ'; btn.disabled = false;
        btn.onclick = async () => {
          state.authMode = v.type === 'recovery' ? 'forgot' : 'login';
          await refreshSession();
          if (isLoggedIn()) await runAfterLogin(); else renderAuthGate();
        };
        return;
      }
      await refreshSession();
      state.loadedUserId = null;
      if (v.type === 'email_change') toast('เปลี่ยนอีเมลเรียบร้อยแล้ว');
      else if (v.type !== 'recovery') toast('ยืนยันอีเมลเรียบร้อยแล้ว 🎉');
      await runAfterLogin();
      if (v.type === 'recovery') setTimeout(() => { state._recoveryPending = false; openRecoveryPassword(); }, 300);
    };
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
    document.body.classList.toggle('tb-logged-in', isLoggedIn());
    const pill = $('#user-pill');
    const label = $('#user-email-label');
    const logoutBtn = $('#btn-logout');
    if (!pill || !label) return;
    const adminBtn = ensureAdminButton();
    const pwBtn = ensurePasswordButton();
    if (pwBtn) pwBtn.style.display = 'none'; // ย้ายไปอยู่ในหน้า "บัญชีของฉัน"
    const emBtn = ensureEmailButton();
    if (emBtn) emBtn.style.display = isLoggedIn() ? 'inline-flex' : 'none';
    renderEmailNudge();
    if (isLoggedIn()) {
      pill.style.display = 'inline-flex';
      const uname = state.profile?.username || (state.user.email || '').split('@')[0] || state.user.id;
      const display = state.profile?.display_name || uname;
      label.textContent = isAdmin() ? `${display} (ผู้ดูแลระบบ)` : display;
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
      .select('id, username, display_name, role, is_active, theme')
      .eq('id', state.user.id)
      .maybeSingle();
    if (error) return { ok: false, error };
    state.profile = data || null;
    return { ok: true };
  }

  async function signInLocal(username, password) {
    const uname = String(username || '').trim().toLowerCase();
    if (!uname || !password) { toast('กรุณากรอกชื่อผู้ใช้/อีเมล และรหัสผ่าน'); return false; }
    let email = uname;
    if (!uname.includes('@')) {
      // ฐานข้อมูลตรวจรหัสผ่านก่อน แล้วจึงบอกอีเมลของบัญชีนั้น (คนไม่รู้รหัสผ่านจะไม่เห็นอีเมลของใคร)
      const { data: found, error: lkErr } = await state.sb.rpc('login_lookup', { p_username: uname, p_password: String(password) });
      if (lkErr) { toast('เข้าสู่ระบบไม่สำเร็จ: ' + authErrorText(lkErr)); return false; }
      if (!found) { toast('เข้าสู่ระบบไม่สำเร็จ: ' + authErrorText('Invalid login credentials')); return false; }
      email = found;
    }
    const { error } = await state.sb.auth.signInWithPassword({ email, password: String(password) });
    if (error) {
      if (/email not confirmed/i.test(error.message || '') || error.code === 'email_not_confirmed') { openResendConfirm(email); return false; }
      toast('เข้าสู่ระบบไม่สำเร็จ: ' + authErrorText(error)); return false;
    }
    toast('เข้าสู่ระบบสำเร็จ');
    await runAfterLogin();
    return true;
  }

  function openResendConfirm(email) {
    const masked = String(email).replace(/^(.{2}).*(@.*)$/, '$1•••$2');
    openModal('ยังไม่ได้ยืนยันอีเมล', `
      <p style="margin:0 0 10px;">บัญชีนี้ยังไม่ได้ยืนยันอีเมล <b>${esc(masked)}</b></p>
      <p class="hint" style="margin:0 0 14px;">เปิดอีเมลจาก TripBuddy กดลิงก์ แล้ว<b>กดปุ่ม "ยืนยันอีเมล" ในหน้าที่เปิดขึ้นมา</b> (ดูในโฟลเดอร์สแปม/อีเมลขยะด้วย)</p>
      <div class="auth-row" style="gap:8px;flex-wrap:wrap;">
        <button type="button" class="btn btn-primary" id="btn-resend-confirm">📨 ส่งอีเมลยืนยันอีกครั้ง</button>
      </div>
      <p class="hint" id="resend-msg" style="margin-top:10px;"></p>`);
    const btn = $('#btn-resend-confirm');
    if (btn) btn.onclick = async () => {
      btn.disabled = true; $('#resend-msg').textContent = 'กำลังส่ง...';
      const { error } = await state.sb.auth.resend({ type: 'signup', email, options: { emailRedirectTo: location.origin + '/' } });
      if (error) { $('#resend-msg').textContent = 'ส่งไม่สำเร็จ: ' + authErrorText(error); btn.disabled = false; return; }
      $('#resend-msg').textContent = 'ส่งแล้ว ตรวจกล่องอีเมล (ลิงก์ใหม่ใช้แทนลิงก์เดิม)';
      btn.textContent = 'ส่งแล้ว ✓';
    };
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
    state.members = []; state.categories = []; state.itinerary = []; state.expenses = []; state.settlements = []; state.logs = []; state.logShow = 20; state.logsMore = false;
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

    // ต้องมี profile (สร้างอัตโนมัติตอนสมัคร)
    const prof = await loadProfile();
    if (prof.ok && !state.profile) {
      toast('ไม่พบข้อมูลบัญชีนี้ กรุณาติดต่อผู้ดูแลระบบ');
      await logout();
      return;
    }
    if (state.profile && window.TBThemePanel) window.TBThemePanel.syncFromProfile(state.profile);
    if (state.profile && state.profile.is_active === false) {
      toast(authErrorText('user_inactive'));
      await logout();
      return;
    }
    renderUserBar();

    try { const { data: st } = await state.sb.rpc('get_signup_settings'); state.adminContact = (st && st.admin_contact) || ''; } catch (_) { /* ignore */ }
    await acceptPendingInvite();
    // ทางลัดจากไอคอนแอป (manifest shortcuts): ?tab=... / ?action=expense
    try {
      const qp = new URLSearchParams(location.search);
      const tab = qp.get('tab'), action = qp.get('action');
      if (tab || action || qp.get('source')) {
        ['tab', 'action', 'source'].forEach(k => qp.delete(k));
        history.replaceState({}, '', location.pathname + (qp.toString() ? '?' + qp : '') + location.hash);
      }
      if (tab && ['overview', 'itinerary', 'stays', 'expenses', 'split', 'members', 'history'].includes(tab)) state.activeTab = tab;
      if (action === 'expense') state._pendingAction = 'expense';
    } catch (_) { /* ignore */ }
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
    setTimeout(maybePromptEmail, 900);
    if (state._pendingAction === 'expense') {
      state._pendingAction = null;
      if (state.currentTripId && state.myRole !== 'viewer') setTimeout(() => openExpenseModal(), 200);
    }
  }

  // ---------- Admin: จัดการ Local User ----------
  async function openUserAdmin() {
    if (!isAdmin()) return toast(authErrorText('not_admin'));
    openModal(
      `⚙️ ตั้งค่าระบบ`,
      `<div id="user-admin-body" class="empty-state" style="padding:16px;">กำลังโหลด...</div>`,
      true
    );
    await refreshUserAdmin();
  }

  // หน้าตั้งค่าระบบ: ผู้ดูแลระบบไม่จัดการบัญชีของคนอื่น (ไม่มีรายชื่อผู้ใช้/ปิดเปิดการสมัคร)
  async function refreshUserAdmin() {
    const body = $('#user-admin-body');
    if (!body) return;
    body.className = '';
    body.style.padding = '';
    body.innerHTML = '';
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
    rows.push(['บิล']);
    rows.push(['วันที่', 'รายการ', 'หมวดหมู่', 'ผู้จ่าย', 'จำนวน', 'สกุลเงิน', 'อัตราแลกเปลี่ยน', 'ยอด(สกุลเงินหลัก)', 'หารระหว่าง', 'หมายเหตุ']);
    const off = tbSplitOff(trip);
    state.expenses.forEach(e => {
      const split = (Array.isArray(e.split_members) && e.split_members.length ? e.split_members : state.members.map(m => m.id)).map(memName).join(' / ');
      const hide = tbAmountHidden(e);
      rows.push([e.expense_date, e.title, catName(e.category_id), memName(e.paid_by), hide ? '' : e.amount, e.currency, hide ? '' : e.exchange_rate, hide ? 'ซ่อน (เห็นเฉพาะคนบันทึก)' : e.amount_base, off ? '' : split, e.notes || '']);
    });
    if (off) {
      const mine = state.expenses.filter(e => !tbAmountHidden(e)).reduce((s, e) => s + Number(e.amount_base || 0), 0);
      rows.push([]);
      rows.push(['ยอดที่ฉันบันทึก', mine]);
      rows.push(['ทริปนี้ปิดระบบหารเงิน: ยอดของบิลเห็นเฉพาะคนที่บันทึก']);
    }
    const { totalExpense, net, transfers } = computeBalances();
    if (off) return downloadCsv(trip, rows);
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
    downloadCsv(trip, rows);
  }
  function downloadCsv(trip, rows) {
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
        if (event === 'PASSWORD_RECOVERY' && state.user && !state._recoveryPending) setTimeout(openRecoveryPassword, 600);
        if (state.user) {
          // SIGNED_IN ยังถูกยิงซ้ำเมื่อกลับมาที่แท็บ จึงโหลดใหม่เฉพาะเมื่อเป็นผู้ใช้คนใหม่
          if (event === 'SIGNED_IN' && state.loadedUserId !== state.user.id && !state._verifyOpen) {
            await runAfterLogin();
          }
        } else {
          state.loadedUserId = null;
          state.profile = null;
          // หน้ายืนยันอีเมลเปิดอยู่ (ยังไม่ล็อกอิน) ห้ามทับด้วยหน้าเข้าสู่ระบบ ไม่งั้นผู้ใช้ไม่เห็นปุ่มยืนยัน
          if (state._verifyOpen) return;
          renderTopBar();
          renderAuthGate();
        }
      }, 0);
    });

    const vp = verifyParams();
    if (vp) {
      // ต้องให้ผู้ใช้กดปุ่มก่อน ระบบสแกนลิงก์ในอีเมลจะไม่ทำให้ลิงก์ถูกใช้ไป
      await refreshSession();
      setLiveStatus(false, 'ยืนยันอีเมล');
      renderTopBar();
      state._verifyOpen = true;
      renderVerifyPage(vp);
      return;
    }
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
    state.logsMore = state.logs.length >= 100;
    state.myRole = roleRes?.data?.role || null;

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

  function renderAll() {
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

    if (state.activeTab === 'overview') renderOverview(container, trip);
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

// ===================== หน้าต่างฟอร์ม: ทริป, รายจ่าย, หมวดหมู่, สมาชิก, สรุป/พิมพ์ =====================
  // ---------- Modals & CRUD Actions ----------
  function openTripManager() {
    const active = state.trips.filter(t => t.status === 'active');
    const archived = state.trips.filter(t => t.status === 'archived');

    const renderTripList = (list) => list.length === 0
      ? `<div style="color:var(--text-muted);font-size:0.86rem;padding:8px 0;">ไม่มีรายการ</div>`
      : list.map(t => `
        <div class="list-row" style="margin-bottom:8px;">
          <div class="row-left" style="cursor:pointer;" onclick="window.TripApp.switchTrip('${t.id}')">
            <div style="width:36px;height:36px;flex-shrink:0;">${window.iconHtml(t.cover_icon || 'plane')}</div>
            <div>
              <div style="font-weight:700;">${esc(t.name)} <span class="trip-code-badge">${esc(t.code)}</span></div>
              <div style="font-size:0.78rem;color:var(--text-muted);">${esc(t.destination || '-')} • ${fmtDate(t.start_date)}</div>
            </div>
          </div>
          <div class="row-right">
            <button class="btn btn-glass btn-sm" onclick="window.TripApp.switchTrip('${t.id}')">เปิดดู</button>
            ${isTripOwner(t) ? `<button class="btn btn-glass btn-sm" onclick="window.TripApp.openTripModal('${t.id}')">แก้ไข</button>
            <button class="btn btn-glass btn-sm" onclick="window.TripApp.toggleArchive('${t.id}')">${t.status === 'archived' ? 'กู้คืน' : 'เก็บประวัติ'}</button>
            <button class="btn btn-danger-soft btn-sm" onclick="window.TripApp.deleteTrip('${t.id}')">ลบ</button>` : ''}
          </div>
        </div>
      `).join('');

    openModal(`${window.iconHtml('archive')} ทริปทั้งหมด`, `
      <div style="display:flex;gap:8px;margin-bottom:16px;flex-wrap:wrap;">
        <button class="btn btn-primary" onclick="window.TripApp.openTripModal()">+ สร้างทริปใหม่</button>
        <div class="hint" style="flex:1;min-width:200px;align-self:center;">เพื่อนเข้าทริปได้ผ่านลิงก์เชิญจากหัวหน้าทริป</div>
      </div>
      <h4 style="margin-bottom:8px;">ทริปที่กำลังใช้งาน (${active.length})</h4>
      ${renderTripList(active)}
      <h4 style="margin:16px 0 8px;">ประวัติทริปย้อนหลัง (${archived.length})</h4>
      ${renderTripList(archived)}
    `, true);
  }

  const TRIP_COLORS = ['#6366f1', '#0284c7', '#0d9488', '#15803d', '#ca8a04', '#ea580c', '#dc2626', '#db2777', '#7c3aed', '#334155'];

  function openTripModal(tripId = null) {
    const t = tripId ? state.trips.find(x => x.id === tripId) : null;
    const isNew = !t;
    let selectedIcon = t?.cover_icon || 'plane';

    openModal(isNew ? 'สร้างทริปใหม่ &amp; เพิ่มสมาชิก' : 'แก้ไขข้อมูลทริป', `
      <form id="trip-form" class="form-grid">
        <div class="field form-full">
          <label>ชื่อทริป *</label>
          <input class="input" name="name" required value="${esc(t?.name || '')}" placeholder="เช่น ทริปญี่ปุ่น โอซาก้า 2027" />
        </div>
        <div class="field">
          <label>สถานที่ / ปลายทาง</label>
          <input class="input" name="destination" value="${esc(t?.destination || '')}" placeholder="เช่น โอซาก้า, ญี่ปุ่น" />
        </div>
        <div class="field">
          <label>สกุลเงินหลัก</label>
          <select class="input" name="base_currency">
            ${Object.keys(CURRENCIES).map(c => `<option value="${c}" ${(t?.base_currency || 'THB') === c ? 'selected' : ''}>${c} (${CURRENCIES[c]})</option>`).join('')}
          </select>
        </div>
        <div class="field">
          <label>วันเริ่มต้น</label>
          <input class="input" type="date" name="start_date" value="${esc(t?.start_date || '')}" />
        </div>
        <div class="field">
          <label>วันสิ้นสุด</label>
          <input class="input" type="date" name="end_date" value="${esc(t?.end_date || '')}" />
        </div>
        <div class="field form-full">
          <label>ไอคอนการ์ตูนประจำทริป</label>
          <div class="icon-picker" id="trip-icon-picker">
            ${COVER_ICONS.map(ic => `<button type="button" class="icon-choice ${ic === selectedIcon ? 'selected' : ''}" data-pick="${ic}">${window.iconHtml(ic)}</button>`).join('')}
          </div>
        </div>
        <div class="field form-full">
          <label>สีประจำทริป <span class="hint">(ทุกคนในทริปเห็นแอปเป็นสีนี้)</span></label>
          <div class="trip-colors" id="trip-color-picker">
            <button type="button" class="trip-color none ${!t?.theme_color ? 'on' : ''}" data-color="" title="ไม่ตั้งสี (ใช้ธีมของแต่ละคน)">–</button>
            ${TRIP_COLORS.map(c => `<button type="button" class="trip-color ${(t?.theme_color || '').toLowerCase() === c ? 'on' : ''}" data-color="${c}" style="background:${c}" title="${c}"></button>`).join('')}
          </div>
        </div>
        <div class="field form-full">
          <label>บันทึกเพิ่มเติม</label>
          <textarea class="input" name="notes" rows="2" placeholder="รายละเอียดทริป...">${esc(t?.notes || '')}</textarea>
        </div>
        ${isNew ? `
          <div class="field form-full">
            <label>เพิ่มสมาชิกเริ่มต้น (คั่นด้วยเครื่องหมายจุลภาค , )</label>
            <input class="input" name="initial_members" placeholder="เช่น มินท์, เจมส์, พลอย" value="${esc(state.profile?.display_name || 'ฉัน')}" />
            <div class="hint">ชื่อแรกจะผูกกับบัญชีของคุณ (ชวนเพื่อนเข้าทริปด้วยลิงก์เชิญ ระบบจะสร้างสมาชิกให้เอง)</div>
          </div>
        ` : ''}
        <div class="form-full" style="display:flex;justify-content:flex-end;gap:8px;margin-top:8px;">
          <button type="button" class="btn btn-glass" onclick="window.TripApp.closeModal()">ยกเลิก</button>
          <button type="submit" class="btn btn-primary">${isNew ? 'สร้างทริปเลย' : 'บันทึกการแก้ไข'}</button>
        </div>
      </form>
    `);

    $$('#trip-icon-picker .icon-choice').forEach(btn => {
      btn.onclick = () => {
        selectedIcon = btn.dataset.pick;
        $$('#trip-icon-picker .icon-choice').forEach(b => b.classList.toggle('selected', b === btn));
      };
    });

    let selectedColor = t?.theme_color || '';
    $$('#trip-color-picker .trip-color').forEach(btn => {
      btn.onclick = () => {
        selectedColor = btn.dataset.color;
        $$('#trip-color-picker .trip-color').forEach(b => b.classList.toggle('on', b === btn));
      };
    });

    $('#trip-form').onsubmit = async (e) => {
      e.preventDefault();
      const fd = new FormData(e.target);
      const payload = {
        name: fd.get('name').trim(),
        destination: fd.get('destination').trim(),
        base_currency: fd.get('base_currency'),
        start_date: fd.get('start_date') || null,
        end_date: fd.get('end_date') || null,
        cover_icon: selectedIcon,
        theme_color: selectedColor || null,
        notes: fd.get('notes').trim(),
        updated_at: new Date().toISOString()
      };

      if (isNew) {
        payload.code = genCode();
        payload.status = 'active';
        const { data: created, error } = await state.sb.from('trip_trips').insert(payload).select().single();
        if (error) {
          if (String(error.message || '').includes('trip_limit') && window.tbTripQuotaNotice) { closeModal(); return window.tbTripQuotaNotice('full'); }
          return toast('สร้างทริปไม่สำเร็จ: ' + authErrorText(error));
        }
        setTimeout(() => window.tbTripQuotaCheck && window.tbTripQuotaCheck(true), 900);

        // Seed default categories
        const defaultCats = [
          { trip_id: created.id, name: 'อาหาร & เครื่องดื่ม', icon: 'food', color: '#f59e0b' },
          { trip_id: created.id, name: 'เดินทาง', icon: 'car', color: '#3b82f6' },
          { trip_id: created.id, name: 'ที่พัก', icon: 'hotel', color: '#8b5cf6' },
          { trip_id: created.id, name: 'กิจกรรม & ตั๋ว', icon: 'ticket', color: '#10b981' },
          { trip_id: created.id, name: 'ช้อปปิ้ง', icon: 'shopping', color: '#ec4899' }
        ];
        await state.sb.from('trip_categories').insert(defaultCats);

        // Seed initial members
        const rawMembers = (fd.get('initial_members') || state.profile?.display_name || 'ฉัน').split(',').map(s => s.trim()).filter(Boolean);
        const memRows = (rawMembers.length ? rawMembers : [state.profile?.display_name || 'ฉัน']).map((name, idx) => ({
          trip_id: created.id,
          user_id: idx === 0 ? state.user.id : null,
          name,
          role: 'สมาชิก',
          avatar_icon: AVATAR_ICONS[idx % AVATAR_ICONS.length],
          color: PALETTE[idx % PALETTE.length]
        }));
        const { error: memErr } = await state.sb.from('trip_members').insert(memRows);
        if (memErr) { toast('สร้างสมาชิกไม่สำเร็จ: ' + authErrorText(memErr)); }

        await state.sb.from('trip_logs').insert({
          trip_id: created.id,
          actor_name: memRows[0].name,
          action: 'create',
          entity_type: 'trip',
          summary: `สร้างทริปใหม่ "${created.name}" (${created.code})`
        });

        await loadTrips();
        await switchTrip(created.id);
        closeModal();
        toast(`สร้างทริป "${created.name}" เรียบร้อย!`);
      } else {
        const { data: upd, error } = await state.sb.from('trip_trips').update(payload).eq('id', t.id).select('id');
        if (error || !upd?.length) return toast('อัปเดตทริปไม่สำเร็จ: ' + authErrorText(error || 'row-level security'));
        await writeLog('update', 'trip', `แก้ไขข้อมูลทริป "${payload.name}"`);
        await loadTrips();
        await loadTripDetails(t.id);
        closeModal();
        toast('บันทึกข้อมูลทริปแล้ว');
      }
    };
  }

  function openExpenseModal(expId = null) {
    const exp = expId ? state.expenses.find(x => x.id === expId) : null;
    const trip = currentTrip();
    const baseCur = trip?.base_currency || 'THB';
    const defaultSplit = exp && Array.isArray(exp.split_members) && exp.split_members.length
      ? exp.split_members
      : state.members.map(m => m.id);
    let billUrl = exp?.bill_image_url || '';
    const splitMode0 = exp && exp.split_type === 'custom' ? 'amount' : 'equal';
    const customVals = (exp && exp.split_type === 'custom' && exp.split_amounts) ? exp.split_amounts : {};

    openModal(exp ? 'แก้ไขบิล' : 'ถ่าย / เพิ่มบิล', `
      <form id="expense-form" class="form-grid">
        <div class="field form-full">
          <label>แนบไฟล์รูปบิล (บันทึกรูปแทนการสแกน)</label>
          <div style="display:flex;align-items:center;gap:10px;flex-wrap:wrap;">
            <input type="file" id="bill-file-input" accept="image/*" class="input" style="flex:1;" />
            ${billUrl ? `<button type="button" class="btn btn-danger-soft btn-sm" id="btn-remove-bill">ลบรูปบิล</button>` : ''}
          </div>
          <div id="bill-preview-wrap" style="margin-top:8px;${billUrl ? '' : 'display:none;'}">
            <img id="bill-preview-img" ${imgSrcAttr(billUrl)} style="max-height:160px;border-radius:14px;border:2px solid var(--surface-solid);box-shadow:0 4px 12px rgba(0,0,0,0.1);" />
          </div>
        </div>

        <div class="field form-full">
          <label>ชื่อรายการ *</label>
          <input class="input" name="title" required value="${esc(exp?.title || '')}" placeholder="เช่น ค่าอาหารเย็น, ค่ารถไฟฟ้า" />
        </div>
        <div class="field">
          <label>จำนวนเงิน *</label>
          <input class="input" type="number" step="0.01" min="0" name="amount" required value="${esc(exp?.amount || '')}" placeholder="0.00" />
        </div>
        <div class="field">
          <label>สกุลเงิน &amp; เรทเป็น ${esc(baseCur)}</label>
          <div style="display:flex;gap:6px;">
            <select class="input" name="currency" id="exp-currency">
              ${Object.keys(CURRENCIES).map(c => `<option value="${c}" ${(exp?.currency || baseCur) === c ? 'selected' : ''}>${c}</option>`).join('')}
            </select>
            <input class="input" type="number" step="0.0001" min="0.0001" name="exchange_rate" id="exp-rate" value="${esc(exp?.exchange_rate || 1)}" title="อัตราแลกเปลี่ยน" />
            <button type="button" class="btn btn-glass btn-sm" id="btn-fetch-rate" title="ดึงอัตราแลกเปลี่ยนล่าสุดตามวันที่จ่าย">ดึงเรท</button>
          </div>
        </div>
        <div class="field">
          <label>หมวดหมู่</label>
          <select class="input" name="category_id">
            ${state.categories.map(c => `<option value="${c.id}" ${exp?.category_id === c.id ? 'selected' : ''}>${esc(c.name)}</option>`).join('')}
          </select>
        </div>
        <div class="field">
          <label>วันที่จ่าย</label>
          <input class="input" type="date" name="expense_date" value="${esc(exp?.expense_date || new Date().toISOString().slice(0, 10))}" />
        </div>
        <div class="field form-full">
          <label>คนจ่ายเงิน</label>
          <select class="input" name="paid_by">
            ${state.members.map(m => `<option value="${m.id}" ${(exp?.paid_by || state.members[0]?.id) === m.id ? 'selected' : ''}>${esc(m.name)}</option>`).join('')}
          </select>
        </div>
        <div class="field form-full">
          <label>คนที่ร่วมหาร (ติ๊กเลือกสมาชิกที่หาร)</label>
          <div class="member-check-grid" id="split-member-checks">
            ${state.members.map(m => {
              const checked = defaultSplit.includes(m.id);
              return `<label class="member-chip ${checked ? 'checked' : ''}">
                <input type="checkbox" value="${m.id}" ${checked ? 'checked' : ''} style="display:none;" />
                <span>${esc(m.name)}</span>
              </label>`;
            }).join('')}
          </div>
        </div>
        <div class="field form-full">
          <label>วิธีหาร</label>
          <select class="input" name="split_mode" id="split-mode">
            <option value="equal" ${splitMode0 === 'equal' ? 'selected' : ''}>หารเท่ากัน (เลือกคนที่ร่วมหารด้านบน)</option>
            <option value="shares" ${splitMode0 === 'shares' ? 'selected' : ''}>หารตามสัดส่วน (ใส่จำนวนส่วนของแต่ละคน)</option>
            <option value="amount" ${splitMode0 === 'amount' ? 'selected' : ''}>ระบุยอดเอง (ยอดรวมต้องเท่ากับยอดบิล)</option>
          </select>
          <div id="split-custom" style="display:${splitMode0 === 'equal' ? 'none' : 'block'};margin-top:8px;">
            <div class="hint" id="split-custom-hint"></div>
            <div style="display:flex;flex-direction:column;gap:6px;margin-top:6px;">
              ${state.members.map(m => `<label style="display:flex;align-items:center;gap:8px;">
                <span style="flex:1;">${esc(m.name)}</span>
                <input class="input" type="number" step="0.01" min="0" style="max-width:140px;" data-mid="${m.id}" value="${esc(customVals[m.id] ?? '')}" placeholder="0" />
              </label>`).join('')}
            </div>
          </div>
        </div>
        <div class="field form-full">
          <label>หมายเหตุ</label>
          <input class="input" name="notes" value="${esc(exp?.notes || '')}" placeholder="รายละเอียดเพิ่มเติม..." />
        </div>
        <div class="form-full" style="display:flex;justify-content:flex-end;gap:8px;margin-top:8px;">
          <button type="button" class="btn btn-glass" onclick="window.TripApp.closeModal()">ยกเลิก</button>
          <button type="submit" class="btn btn-pink" id="btn-save-exp">${exp ? 'บันทึกการแก้ไข' : 'บันทึกบิล'}</button>
        </div>
      </form>
    `);

    $$('#split-member-checks input[type="checkbox"]').forEach(cb => {
      cb.onchange = () => cb.closest('.member-chip').classList.toggle('checked', cb.checked);
    });

    const splitModeSel = $('#split-mode');
    const syncSplitMode = () => {
      const mode = splitModeSel.value;
      $('#split-member-checks').closest('.field').style.display = mode === 'equal' ? '' : 'none';
      $('#split-custom').style.display = mode === 'equal' ? 'none' : 'block';
      $('#split-custom-hint').textContent = mode === 'shares'
        ? 'ใส่จำนวนส่วน เช่น ผู้ใหญ่ 2 เด็ก 1 (เว้นว่างหรือ 0 = ไม่ร่วมหาร)'
        : `ใส่ยอดของแต่ละคนเป็นสกุล ${baseCur} (เว้นว่างหรือ 0 = ไม่ร่วมหาร)`;
    };
    splitModeSel.onchange = syncSplitMode;
    syncSplitMode();

    const rateInput = $('#exp-rate');
    const curSel = $('#exp-currency');
    const dateInput = $('#expense-form input[name="expense_date"]');
    const syncRate = async (announce) => {
      const cur = curSel.value;
      if (cur === baseCur) { rateInput.value = 1; return; }
      const r = await fetchExchangeRate(cur, baseCur, dateInput.value);
      if (r) { rateInput.value = r; if (announce) toast(`อัตรา 1 ${cur} = ${r} ${baseCur}`); }
      else toast('ดึงอัตราแลกเปลี่ยนไม่ได้ กรุณากรอกเรทเอง');
    };
    curSel.onchange = () => syncRate(true);
    $('#btn-fetch-rate').onclick = () => syncRate(true);

    const fileInput = $('#bill-file-input');
    fileInput.onchange = async () => {
      const f = fileInput.files[0];
      if (!f) return;
      toast('กำลังบีบอัดและอัปโหลดรูปบิล...');
      billUrl = await uploadImageAsset(f, 'bills');
      setImgSrc($('#bill-preview-img'), billUrl);
      $('#bill-preview-wrap').style.display = 'block';
      toast('แนบรูปบิลพร้อมบันทึกแล้ว');
    };

    const rmBtn = $('#btn-remove-bill');
    if (rmBtn) {
      rmBtn.onclick = () => {
        billUrl = '';
        $('#bill-preview-wrap').style.display = 'none';
        rmBtn.style.display = 'none';
      };
    }

    $('#expense-form').onsubmit = async (e) => {
      e.preventDefault();
      const fd = new FormData(e.target);
      const amount = Number(fd.get('amount') || 0);
      const cur = fd.get('currency') || baseCur;
      const rate = cur === baseCur ? 1 : Number(fd.get('exchange_rate') || 1);
      const amountBase = Math.round(amount * rate * 100) / 100;
      const splitMembers = $$('#split-member-checks input:checked').map(cb => cb.value);

      const mode = fd.get('split_mode') || 'equal';
      let splitType = 'equal';
      let splitAmounts = {};
      if (mode !== 'equal') {
        const vals = state.members
          .map(m => ({ id: m.id, v: Number($(`#split-custom input[data-mid="${m.id}"]`).value || 0) }))
          .filter(x => x.v > 0);
        if (!vals.length) return toast('กรุณาใส่ค่าให้คนที่ร่วมหารอย่างน้อย 1 คน');
        if (mode === 'amount') {
          const sum = vals.reduce((s, x) => s + x.v, 0);
          if (Math.abs(sum - amountBase) > 0.01) return toast(`ยอดที่ระบุรวม ${fmtMoney(sum)} ไม่เท่ากับยอดบิล ${fmtMoney(amountBase)}`);
          vals.forEach(x => { splitAmounts[x.id] = Math.round(x.v * 100) / 100; });
        } else {
          const totalW = vals.reduce((s, x) => s + x.v, 0);
          let acc = 0;
          vals.forEach((x, i) => {
            const share = i === vals.length - 1
              ? Math.round((amountBase - acc) * 100) / 100
              : Math.round((amountBase * x.v / totalW) * 100) / 100;
            splitAmounts[x.id] = share;
            acc += share;
          });
        }
        splitType = 'custom';
      }

      const payload = {
        trip_id: trip.id,
        title: fd.get('title').trim(),
        amount,
        currency: cur,
        exchange_rate: rate,
        amount_base: amountBase,
        category_id: fd.get('category_id') || null,
        paid_by: fd.get('paid_by') || null,
        split_type: splitType,
        split_amounts: splitAmounts,
        split_members: splitType === 'custom' ? Object.keys(splitAmounts) : (splitMembers.length ? splitMembers : state.members.map(m => m.id)),
        expense_date: fd.get('expense_date'),
        bill_image_url: billUrl,
        notes: fd.get('notes').trim(),
        updated_by: getActor(),
        updated_at: new Date().toISOString()
      };

      if (exp) {
        const { data: upd, error } = await state.sb.from('trip_expenses').update(payload).eq('id', exp.id).select('id');
        if (error || !upd?.length) return toast('แก้ไขบิลไม่สำเร็จ: ' + authErrorText(error || 'row-level security'));
        await writeLog('update', 'expense', tbSplitOff() ? `แก้ไขบิล "${payload.title}"` : `แก้ไขบิล "${payload.title}" (${fmtMoney(amountBase)})`);
      } else {
        const { error } = await state.sb.from('trip_expenses').insert(payload);
        if (error) return toast('บันทึกบิลไม่สำเร็จ: ' + authErrorText(error));
        await writeLog('create', 'expense', tbSplitOff() ? `บันทึกบิล "${payload.title}"` : `บันทึกบิล "${payload.title}" (${fmtMoney(amountBase)})`);
      }
      await loadTripDetails(trip.id);
      closeModal();
      toast('บันทึกบิลเรียบร้อย');
    };
  }

  function openCategoryManager() {
    let selectedIcon = 'food';
    let selectedColor = PALETTE[0];
    let editingId = null;

    const renderBody = () => `
      <div class="item-list" style="margin-bottom:16px;">
        ${state.categories.map(c => `
          <div class="list-row">
            <div class="row-left">
              <div class="kpi-icon" style="width:38px;height:38px;background:${esc(c.color)}22;">${window.iconHtml(c.icon)}</div>
              <strong>${esc(c.name)}</strong>
            </div>
            <div class="row-right">
              <button class="btn btn-glass btn-sm" onclick="window.TripApp.editCategory('${c.id}')">แก้ไข</button>
              <button class="btn btn-danger-soft btn-sm" onclick="window.TripApp.deleteCategory('${c.id}')">ลบ</button>
            </div>
          </div>
        `).join('')}
      </div>
      <form id="cat-form" class="form-grid" style="border-top:1px solid var(--glass-border);padding-top:14px;">
        <div class="field form-full">
          <label id="cat-form-label">เพิ่มหมวดหมู่ใหม่</label>
          <input class="input" name="name" id="cat-name-input" required placeholder="เช่น ของฝาก, คาเฟ่, ค่าจอดรถ" />
        </div>
        <div class="field form-full">
          <label>เลือกไอคอนการ์ตูน</label>
          <div class="icon-picker" id="cat-icon-picker">
            ${CATEGORY_ICONS.map(ic => `<button type="button" class="icon-choice ${ic === selectedIcon ? 'selected' : ''}" data-pick="${ic}">${window.iconHtml(ic)}</button>`).join('')}
          </div>
        </div>
        <div class="form-full" style="display:flex;justify-content:flex-end;gap:8px;">
          <button type="submit" class="btn btn-primary">บันทึกหมวดหมู่</button>
        </div>
      </form>
    `;

    openModal('จัดการหมวดหมู่ค่าใช้จ่าย', renderBody());

    const bindCatForm = () => {
      $$('#cat-icon-picker .icon-choice').forEach(btn => {
        btn.onclick = () => {
          selectedIcon = btn.dataset.pick;
          $$('#cat-icon-picker .icon-choice').forEach(b => b.classList.toggle('selected', b === btn));
        };
      });
      $('#cat-form').onsubmit = async (e) => {
        e.preventDefault();
        const name = $('#cat-name-input').value.trim();
        const trip = currentTrip();
        if (editingId) {
          await state.sb.from('trip_categories').update({ name, icon: selectedIcon, color: selectedColor }).eq('id', editingId);
          await writeLog('update', 'category', `แก้ไขหมวดหมู่ "${name}"`);
        } else {
          await state.sb.from('trip_categories').insert({ trip_id: trip.id, name, icon: selectedIcon, color: selectedColor });
          await writeLog('create', 'category', `เพิ่มหมวดหมู่ "${name}"`);
        }
        await loadTripDetails(trip.id);
        openCategoryManager();
        toast('บันทึกหมวดหมู่แล้ว');
      };
    };
    bindCatForm();

    window.TripApp.editCategory = (cid) => {
      const c = state.categories.find(x => x.id === cid);
      if (!c) return;
      editingId = cid;
      selectedIcon = c.icon;
      selectedColor = c.color;
      $('#cat-form-label').textContent = `แก้ไขหมวดหมู่: ${c.name}`;
      $('#cat-name-input').value = c.name;
      $$('#cat-icon-picker .icon-choice').forEach(b => b.classList.toggle('selected', b.dataset.pick === selectedIcon));
    };
  }

  function openMemberModal(memberId = null) {
    const m = memberId ? state.members.find(x => x.id === memberId) : null;
    let selectedIcon = m?.avatar_icon || AVATAR_ICONS[state.members.length % AVATAR_ICONS.length];
    let avatarUrl = m?.avatar_url || '';

    openModal(m ? 'แก้ไขข้อมูลสมาชิก' : 'เพิ่มสมาชิกใหม่ในทริป', `
      <form id="member-form" class="form-grid">
        <div class="field form-full">
          <label>อัปโหลด / ถ่ายรูปสมาชิก (ถ้าไม่ใส่จะใช้ไอคอนการ์ตูน)</label>
          <div style="display:flex;align-items:center;gap:12px;flex-wrap:wrap;">
            <div id="member-avatar-preview">${renderAvatar({ ...m, avatar_url: avatarUrl, avatar_icon: selectedIcon }, 'avatar-lg')}</div>
            <input type="file" id="member-file-input" accept="image/*" class="input" style="flex:1;" />
            ${avatarUrl ? `<button type="button" class="btn btn-danger-soft btn-sm" id="btn-clear-avatar">ลบรูป</button>` : ''}
          </div>
        </div>
        <div class="field">
          <label>ชื่อสมาชิก *</label>
          <input class="input" name="name" required value="${esc(m?.name || '')}" placeholder="เช่น มินท์" />
        </div>
        <div class="field">
          <label>บทบาทในทริป</label>
          <input class="input" name="role" value="${esc(m?.role || 'สมาชิก')}" placeholder="เช่น คนขับรถ, ช่างภาพ" />
        </div>
        <div class="field form-full">
          <label>เลือกไอคอนการ์ตูนสำรอง</label>
          <div class="icon-picker" id="member-icon-picker">
            ${AVATAR_ICONS.map(ic => `<button type="button" class="icon-choice ${ic === selectedIcon ? 'selected' : ''}" data-pick="${ic}">${window.iconHtml(ic)}</button>`).join('')}
          </div>
        </div>
        <div class="form-full" style="display:flex;justify-content:flex-end;gap:8px;margin-top:8px;">
          <button type="button" class="btn btn-glass" onclick="window.TripApp.closeModal()">ยกเลิก</button>
          <button type="submit" class="btn btn-primary">${m ? 'บันทึกการแก้ไข' : 'เพิ่มสมาชิก'}</button>
        </div>
      </form>
    `);

    $$('#member-icon-picker .icon-choice').forEach(btn => {
      btn.onclick = () => {
        selectedIcon = btn.dataset.pick;
        $$('#member-icon-picker .icon-choice').forEach(b => b.classList.toggle('selected', b === btn));
        if (!avatarUrl) $('#member-avatar-preview').innerHTML = renderAvatar({ avatar_icon: selectedIcon }, 'avatar-lg');
      };
    });

    $('#member-file-input').onchange = async (e) => {
      const f = e.target.files[0];
      if (!f) return;
      toast('กำลังอัปโหลดรูปโปรไฟล์...');
      avatarUrl = await uploadImageAsset(f, 'avatars');
      $('#member-avatar-preview').innerHTML = renderAvatar({ avatar_url: avatarUrl }, 'avatar-lg');
      toast('อัปโหลดรูปสำเร็จ');
    };

    const clearBtn = $('#btn-clear-avatar');
    if (clearBtn) {
      clearBtn.onclick = () => {
        avatarUrl = '';
        $('#member-avatar-preview').innerHTML = renderAvatar({ avatar_icon: selectedIcon }, 'avatar-lg');
        clearBtn.style.display = 'none';
      };
    }

    $('#member-form').onsubmit = async (e) => {
      e.preventDefault();
      const fd = new FormData(e.target);
      const trip = currentTrip();
      const payload = {
        trip_id: trip.id,
        name: fd.get('name').trim(),
        role: fd.get('role').trim() || 'สมาชิก',
        avatar_icon: selectedIcon,
        avatar_url: avatarUrl,
        color: m?.color || PALETTE[state.members.length % PALETTE.length]
      };
      if (m) {
        const { data: upd, error } = await state.sb.from('trip_members').update(payload).eq('id', m.id).select('id');
        if (error || !upd?.length) return toast('แก้ไขสมาชิกไม่สำเร็จ: ' + authErrorText(error || 'row-level security'));
        await writeLog('update', 'member', `แก้ไขข้อมูลสมาชิก "${payload.name}"`);
      } else {
        const { error } = await state.sb.from('trip_members').insert(payload);
        if (error) return toast('เพิ่มสมาชิกไม่สำเร็จ: ' + authErrorText(error));
        await writeLog('create', 'member', `เพิ่มสมาชิกใหม่ "${payload.name}"`);
      }
      await loadTripDetails(trip.id);
      closeModal();
      toast('บันทึกสมาชิกแล้ว');
    };
  }

  async function switchTrip(tripId) {
    closeModal();
    await loadTripDetails(tripId);
    subscribeRealtime(tripId);
  }

  // ---------- Trip summary (พิมพ์/บันทึกเป็น PDF + คัดลอกข้อความส่งเข้ากลุ่ม) ----------
  function buildSummaryText() {
    const trip = currentTrip();
    if (!trip) return '';
    const { totalExpense, net, transfers } = computeBalances();
    const lines = [];
    lines.push(`สรุปทริป "${trip.name}" (${trip.code})`);
    if (trip.destination) lines.push(`ปลายทาง: ${trip.destination}`);
    if (trip.start_date) lines.push(`วันที่: ${fmtDate(trip.start_date)} - ${fmtDate(trip.end_date)}`);
    if (tbSplitOff(trip)) {
      lines.push(`สมาชิก ${state.members.length} คน • เก็บบิลไว้ ${state.expenses.length} ใบ`);
      return lines.join('\n');
    }
    lines.push(`ยอดรวม ${fmtMoney(totalExpense)} | สมาชิก ${state.members.length} คน`);
    lines.push('');
    lines.push('ยอดแต่ละคน (จ่ายไป / ต้องรับผิดชอบ / คงเหลือ)');
    net.forEach(n => lines.push(`- ${n.member.name}: ${fmtMoney(n.paid)} / ${fmtMoney(n.owed)} / ${n.balance >= 0 ? '+' : ''}${fmtMoney(n.balance)}`));
    lines.push('');
    if (transfers.length) {
      lines.push('ใครต้องโอนใคร');
      transfers.forEach(t => lines.push(`- ${t.from.name} -> ${t.to.name}: ${fmtMoney(t.amount)}`));
    } else {
      lines.push('เคลียร์ยอดครบแล้ว ไม่มีรายการค้างโอน');
    }
    return lines.join('\n');
  }

  async function copyTripSummary() {
    const text = buildSummaryText();
    if (!text) return toast('ยังไม่มีทริปให้สรุป');
    try {
      await navigator.clipboard.writeText(text);
      toast('คัดลอกสรุปแล้ว นำไปวางในกลุ่มแชทได้เลย');
    } catch (e) {
      openModal('สรุปทริป (คัดลอกข้อความนี้)', `<textarea class="input" rows="14" readonly onclick="this.select()">${esc(text)}</textarea>`);
    }
  }

  function printTripSummary() {
    const trip = currentTrip();
    if (!trip) return toast('ยังไม่มีทริปให้สรุป');
    const { totalExpense, net, transfers } = computeBalances();
    const catName = id => (state.categories.find(c => c.id === id) || { name: 'อื่นๆ' }).name;
    const memName = id => (state.members.find(m => m.id === id) || { name: '-' }).name;
    const rows = state.expenses.slice().sort((a, b) => String(a.expense_date).localeCompare(String(b.expense_date)));
    const off = tbSplitOff(trip);
    const amt = e => tbAmountHidden(e) ? '<span class="muted">ซ่อน</span>' : esc(fmtMoney(e.amount_base));
    const mine = rows.filter(e => !tbAmountHidden(e)).reduce((s, e) => s + Number(e.amount_base || 0), 0);
    const html = `<!DOCTYPE html><html lang="th"><head><meta charset="utf-8"><title>สรุปทริป ${esc(trip.name)}</title>
<style>
body{font-family:'Sarabun','Noto Sans Thai',Tahoma,sans-serif;color:var(--text-primary);margin:24px;font-size:13px}
h1{font-size:22px;margin:0 0 4px}h2{font-size:15px;margin:20px 0 6px;border-bottom:2px solid #6366f1;padding-bottom:3px}
table{border-collapse:collapse;width:100%}th,td{border:1px solid #cbd5e1;padding:5px 7px;text-align:left}th{background:var(--surface-tint)}
td.n,th.n{text-align:right}.muted{color:var(--text-muted)}.pos{color:var(--ok-text)}.neg{color:var(--bad-text)}
@media print{body{margin:10mm}}
</style></head><body>
<h1>${esc(trip.name)} <span class="muted" style="font-size:13px">(${esc(trip.code)})</span></h1>
<div class="muted">${esc(trip.destination || '')} ${trip.start_date ? '• ' + fmtDate(trip.start_date) + ' - ' + fmtDate(trip.end_date) : ''}</div>
${off ? `<div style="margin-top:6px">สมาชิก ${state.members.length} คน • ${rows.length} รายการ • ยอดที่ฉันบันทึก <strong>${esc(fmtMoney(mine))}</strong></div>
<div class="muted">ทริปนี้ปิดระบบหารเงิน ยอดของบิลเห็นเฉพาะคนที่บันทึก</div>` : `<div style="margin-top:6px"><strong>ยอดรวม ${esc(fmtMoney(totalExpense))}</strong> • สมาชิก ${state.members.length} คน • ${rows.length} รายการ</div>
<h2>สรุปยอดแต่ละคน</h2>
<table><tr><th>สมาชิก</th><th class="n">จ่ายไป</th><th class="n">ต้องรับผิดชอบ</th><th class="n">คงเหลือ</th></tr>
${net.map(n => `<tr><td>${esc(n.member.name)}</td><td class="n">${esc(fmtMoney(n.paid))}</td><td class="n">${esc(fmtMoney(n.owed))}</td><td class="n ${n.balance >= 0 ? 'pos' : 'neg'}">${n.balance >= 0 ? '+' : ''}${esc(fmtMoney(n.balance))}</td></tr>`).join('')}
</table>
<h2>ใครต้องโอนใคร</h2>
${transfers.length ? `<table><tr><th>จาก</th><th>ถึง</th><th class="n">จำนวน</th></tr>${transfers.map(t => `<tr><td>${esc(t.from.name)}</td><td>${esc(t.to.name)}</td><td class="n">${esc(fmtMoney(t.amount))}</td></tr>`).join('')}</table>` : '<div class="muted">เคลียร์ยอดครบแล้ว</div>'}`}
<h2>รายการบิล</h2>
<table><tr><th>วันที่</th><th>รายการ</th><th>หมวด</th><th>จ่ายโดย</th><th class="n">จำนวน (${esc(trip.base_currency)})</th></tr>
${rows.map(e => `<tr><td>${esc(fmtDate(e.expense_date))}</td><td>${esc(e.title)}</td><td>${esc(catName(e.category_id))}</td><td>${esc(memName(e.paid_by))}</td><td class="n">${amt(e)}</td></tr>`).join('')}
</table>
<div class="muted" style="margin-top:14px">สร้างจาก TripBuddy • ${esc(new Date().toLocaleString('th-TH'))}</div>
<script>window.onload=function(){setTimeout(function(){window.print()},300)}<\/script>
</body></html>`;
    const w = window.open('', '_blank');
    if (!w) return toast('เบราว์เซอร์บล็อกหน้าต่างใหม่ กรุณาอนุญาต pop-up แล้วลองอีกครั้ง');
    w.document.open();
    w.document.write(html);
    w.document.close();
  }

// ===================== TripApp API + ผูกปุ่ม =====================
  // ---------- Global Public API ----------
  window.TripApp = {
    closeModal,
    openTripModal,
    openTripManager,
    openExpenseModal,
    openCategoryManager,
    openMemberModal,
    openUserAdmin,
    openChangePassword, openMyAccount, openMyEmail,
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
      state.logShow = 20;
      renderHistory($('#tab-content'));
    },
    async moreLogs() {
      const f = l => state.logFilterType === 'all' || l.entity_type === state.logFilterType;
      if (state.logs.filter(f).length <= state.logShow && state.logsMore && state.sb && state.currentTripId) {
        const btn = document.getElementById('btn-log-more'); if (btn) { btn.disabled = true; btn.textContent = 'กำลังโหลด...'; }
        const last = state.logs[state.logs.length - 1];
        const { data, error } = await state.sb.from('trip_logs').select('*').eq('trip_id', state.currentTripId)
          .lt('created_at', last.created_at).order('created_at', { ascending: false }).limit(100);
        if (!error) { const seen = new Set(state.logs.map(x => x.id)); (data || []).forEach(x => { if (!seen.has(x.id)) state.logs.push(x); }); state.logsMore = (data || []).length >= 100; }
        else toast('โหลดประวัติไม่สำเร็จ', 'error');
      }
      state.logShow += 20;
      renderHistory($('#tab-content'));
    },
    async viewImage(url, title) {
      const src = await signedUrlFor(url);
      openModal(`รูปบิล: ${esc(title)}`, `<div style="text-align:center;"><img src="${esc(src)}" style="max-width:100%;max-height:72vh;border-radius:16px;" /></div>`, true);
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
      if (!confirm('ต้องการลบบิลนี้ใช่หรือไม่?')) return;
      const exp = state.expenses.find(x => x.id === id);
      if (noRows(await state.sb.from('trip_expenses').delete().eq('id', id).select('id'))) return;
      await writeLog('delete', 'expense', `ลบบิล "${exp?.title || ''}"`);
      await loadTripDetails(state.currentTripId);
      toast('ลบบิลแล้ว');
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
      if (!confirm(next === 'admin' ? `ตั้ง "${u.display_name || u.username}" เป็นผู้ดูแลระบบ?` : `ลดสิทธิ์ "${u.display_name || u.username}" เป็นผู้ใช้ทั่วไป?`)) return;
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
    $$('#mobile-nav [data-more]').forEach(btn => { btn.onclick = openMoreSheet; });

    $('#modal-close').onclick = closeModal;
    $('#modal-backdrop').onclick = (e) => { if (e.target === $('#modal-backdrop')) closeModal(); };
    $('#btn-open-trip-manager').onclick = () => { if (!isLoggedIn()) return renderAuthGate(); openTripManager(); };

    const logoutBtn = $('#btn-logout');
    if (logoutBtn) logoutBtn.onclick = logout;
    $('#btn-share-trip').onclick = () => window.TripApp.openShareMenu();

    initSupabase();
  });
