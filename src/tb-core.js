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
  // อ่านบิล/ประวัติผ่านฟังก์ชันของฐานข้อมูล ซึ่งคืนยอดเป็น null ให้คนที่ไม่มีสิทธิ์เห็น (ซ่อนที่ฐานข้อมูลจริง)
  // ฐานข้อมูลเวอร์ชันเก่าที่ยังไม่มีฟังก์ชัน → อ่านตารางตรงแบบเดิม
  const rpcRows = (r) => Array.isArray(r.data) ? { data: r.data.map(x => (typeof x === 'string' ? JSON.parse(x) : x)), error: null } : null;
  async function tbFetchExpenses(tripId) {
    const r = await state.sb.rpc('trip_expenses_visible', { p_trip: tripId });
    const ok = !r.error && rpcRows(r); if (ok) return ok;
    return state.sb.from('trip_expenses').select('*').eq('trip_id', tripId).order('expense_date', { ascending: false }).order('created_at', { ascending: false });
  }
  async function tbFetchLogs(tripId, before = null, limit = 100) {
    const r = await state.sb.rpc('trip_logs_visible', { p_trip: tripId, p_before: before, p_limit: limit });
    const ok = !r.error && rpcRows(r); if (ok) return ok;
    let q = state.sb.from('trip_logs').select('*').eq('trip_id', tripId);
    if (before) q = q.lt('created_at', before);
    return q.order('created_at', { ascending: false }).limit(limit);
  }
  window.tbFetchExpenses = tbFetchExpenses; window.tbFetchLogs = tbFetchLogs;
  function tbAmountHidden(e) {
    if (e && e.amount_hidden) return true;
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
    const today = TBU.localDate();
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
    a.download = `tripbuddy-${String(trip.code || 'trip').replace(/[^A-Za-z0-9_-]/g, '')}-${TBU.localDate()}.csv`;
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
      tbFetchExpenses(tripId),
      state.sb.from('trip_settlements').select('*').eq('trip_id', tripId).order('paid_at', { ascending: false }),
      tbFetchLogs(tripId, null, 100),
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
