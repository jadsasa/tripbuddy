// TripBuddy — แผงเลือกธีม (ปุ่มจานสีลอยมุมขวาล่าง → แผงด้านขวา)
// ค่าทั้งหมดอยู่ใน window.TBTheme (tb-theme-boot.js) ซึ่งเก็บลง localStorage และใส่ CSS Variables ให้ทันที
(function () {
  'use strict';
  const T = window.TBTheme;
  if (!T) return;

  const escH = (s) => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const FONT_SIZE_LABEL = ['เล็ก', 'ปกติ', 'ใหญ่', 'ใหญ่มาก'];
  const ICON_SIZE_LABEL = ['เล็ก', 'ปกติ', 'ใหญ่', 'ใหญ่มาก'];
  const RADIUS_LABEL = { sharp: 'เหลี่ยม', normal: 'ปกติ', round: 'มนมาก' };
  const CARD_DESC = { glass: 'กระจกใส', aurora: 'เรืองแสง', clay: 'นูนนุ่ม', classic: 'เรียบทึบ', brutal: 'ขอบหนา' };
  const SAMPLE = 'สวัสดีทริป';

  let fab, panel, overlay, lastFocus = null, previewFontsLoaded = false;

  function loadPreviewFonts() {
    if (previewFontsLoaded) return;
    previewFontsLoaded = true;
    // โหลดเฉพาะตัวอักษรที่ใช้แสดงในปุ่ม (ชื่อฟอนต์ + คำตัวอย่าง) ไฟล์จึงเล็ก
    const fams = T.FONTS.map(f => 'family=' + f.css.split(':')[0]).join('&');
    const text = encodeURIComponent(Array.from(new Set((T.FONTS.map(f => f.id).join('') + SAMPLE).split(''))).join(''));
    const link = document.createElement('link');
    link.rel = 'stylesheet';
    link.href = `https://fonts.googleapis.com/css2?${fams}&text=${text}&display=swap`;
    document.head.appendChild(link);
  }

  function swatch(colors) {
    return `<div class="th-sw">${colors.map(c => `<span style="background:${escH(c)}"></span>`).join('')}</div>`;
  }

  function presetColors(pr) {
    const pal = T.palette({ primary: pr.p, secondary: pr.s, mode: pr.mode }).vars;
    return [pal['--bg-base'], pal['--accent-primary'], pal['--accent-secondary']];
  }

  function render() {
    const st = T.get();
    const sysOn = st.theme === 'system';
    const presets = T.PRESETS.map(pr => `
      <button type="button" class="th-card ${st.theme === pr.id ? 'on' : ''}" data-preset="${pr.id}" title="${escH(pr.name)}">
        ${swatch(presetColors(pr))}<span class="th-name">${escH(pr.name)}${pr.mode === 'dark' ? ' 🌙' : ''}</span>
      </button>`).join('');
    const cards = T.CARDS.map(c => `
      <button type="button" class="th-card ${st.card === c.id ? 'on' : ''}" data-card="${c.id}" title="${escH(c.name)}">
        <div class="th-cardprev ${c.id}-p"><i></i></div><span class="th-name">${escH(c.name)} · ${escH(CARD_DESC[c.id])}</span>
      </button>`).join('');
    const fonts = T.FONTS.map(f => `
      <button type="button" class="th-font ${st.font === f.id ? 'on' : ''}" data-font="${escH(f.id)}" style="font-family:'${escH(f.id)}', 'Prompt', sans-serif" title="${escH(f.id)}">
        <b>${escH(f.id)}</b><small>${SAMPLE}</small>
      </button>`).join('');
    const seg = (key, items, cur) => `<div class="th-seg" data-seg="${key}">${items.map(([v, t]) => `<button type="button" data-v="${v}" class="${String(cur) === String(v) ? 'on' : ''}">${t}</button>`).join('')}</div>`;
    const pal = T.palette(st).vars;
    const ratio = T.contrast(pal['--on-accent'], pal['--accent-primary']).toFixed(1);
    const adjusted = pal['--accent-primary'].toLowerCase() !== st.primary.toLowerCase();

    panel.innerHTML = `
      <div class="th-head"><button type="button" class="th-grip" data-grow aria-label="ขยายหรือย่อแผง"><i></i></button><h3>🎨 ปรับแต่งธีม</h3><span class="th-hbtns"><button type="button" class="th-grow" data-grow aria-label="ขยายหรือย่อแผง">${panel.classList.contains('th-tall') ? '⌄ ย่อ' : '⌃ ขยาย'}</button><button type="button" class="th-close" data-close aria-label="ปิด">✕</button></span></div>

      <div class="th-sec"><h4>ธีมสำเร็จรูป</h4>
        <div class="th-grid">
          <button type="button" class="th-card th-sys ${sysOn ? 'on' : ''}" data-preset="system">
            ${swatch(['#f0f4ff', '#6366f1', '#1f1d3a'])}<span class="th-name">ตามระบบ (สว่าง/มืดอัตโนมัติ)</span>
          </button>
          ${presets}
        </div>
      </div>

      <div class="th-sec"><h4>สไตล์การ์ด</h4><div class="th-grid">${cards}</div></div>

      <div class="th-sec"><h4>กำหนดสีเอง</h4>
        <div class="th-colors">
          <label class="th-color"><input type="color" id="th-primary" value="${escH(st.primary)}" /><span>สีหลัก</span></label>
          <label class="th-color"><input type="color" id="th-secondary" value="${escH(st.secondary)}" /><span>สีรอง</span></label>
        </div>
        ${seg('mode', [['light', '☀️ สว่าง'], ['dark', '🌙 มืด'], ['auto', '🖥️ ตามระบบ']], st.mode)}
        <div class="th-note">ระบบสร้างชุดสีพื้น ตัวอักษร และปุ่มให้อัตโนมัติ และปรับความเข้มให้อ่านง่าย
          (ตัวอักษรบนปุ่ม ${ratio}:1${adjusted ? ' • ปรับสีหลักให้เข้มขึ้นเพื่ออ่านง่าย' : ''})</div>
      </div>

      <div class="th-sec"><h4>ฟอนต์</h4><div class="th-fonts">${fonts}</div></div>

      <div class="th-sec"><h4>ขนาดตัวอักษร</h4>${seg('fontSize', FONT_SIZE_LABEL.map((t, i) => [i, t]), st.fontSize)}</div>
      <div class="th-sec"><h4>ขนาดไอคอน</h4>${seg('iconSize', ICON_SIZE_LABEL.map((t, i) => [i, t]), st.iconSize)}</div>
      <div class="th-sec"><h4>ความโค้งมุม</h4>${seg('radius', Object.keys(RADIUS_LABEL).map(k => [k, RADIUS_LABEL[k]]), st.radius)}</div>

      <div class="th-sec"><h4>สีประจำทริป</h4>${seg('tripColor', [['on', 'ใช้สีของทริป'], ['off', 'ใช้สีธีมเสมอ']], st.tripColor)}
        <div class="th-note">${T.tripAccent() ? `ทริปนี้ตั้งสีไว้ <span class="th-dot" style="background:${escH(T.tripAccent())}"></span> ` : 'ทริปนี้ยังไม่ได้ตั้งสี '}• หัวหน้าทริปตั้งสีได้ที่ "แก้ไขข้อมูลทริป"</div></div>

      <div class="th-sec"><h4>เอฟเฟกต์ (เบลอ/พื้นหลังเคลื่อนไหว)</h4>${seg('fx', [['auto', 'อัตโนมัติ'], ['full', 'เต็ม'], ['lite', 'ลดเอฟเฟกต์']], st.fx)}
        <div class="th-note">"ลดเอฟเฟกต์" ช่วยให้เลื่อนลื่นและประหยัดแบตบนมือถือรุ่นเก่า${st.fx === 'auto' ? (T.isLite() ? ' • ตอนนี้ลดให้อัตโนมัติแล้ว' : ' • ตอนนี้ใช้แบบเต็ม') : ''}</div></div>

      <div class="th-note" style="margin-top:16px;">${loggedIn() ? '☁️ บันทึกไว้ในบัญชี ใช้ได้ทุกเครื่องที่เข้าสู่ระบบ' : 'บันทึกไว้ในเครื่องนี้ (เข้าสู่ระบบเพื่อใช้ได้ทุกเครื่อง)'}</div>
      <button type="button" class="th-reset" data-reset>↺ คืนค่าเริ่มต้นทั้งหมด</button>`;
  }

  function onPanelClick(e) {
    const b = e.target.closest('button');
    if (!b || !panel.contains(b)) return;
    if (b.hasAttribute('data-close')) return close();
    if (b.hasAttribute('data-grow')) { panel.classList.toggle('th-tall'); const g = panel.querySelector('.th-grow'); if (g) g.textContent = panel.classList.contains('th-tall') ? '⌄ ย่อ' : '⌃ ขยาย'; return; }
    if (b.hasAttribute('data-reset')) { T.reset(); render(); return; }
    if (b.dataset.preset) {
      if (b.dataset.preset === 'system') T.set({ theme: 'system', primary: T.DEFAULTS.primary, secondary: T.DEFAULTS.secondary, mode: 'auto' });
      else {
        const pr = T.PRESETS.find(x => x.id === b.dataset.preset);
        if (pr) T.set({ theme: pr.id, primary: pr.p, secondary: pr.s, mode: pr.mode });
      }
      return render();
    }
    if (b.dataset.card) { T.set({ card: b.dataset.card }); return render(); }
    if (b.dataset.font) { T.set({ font: b.dataset.font }); return render(); }
    const segEl = b.closest('[data-seg]');
    if (segEl) {
      const key = segEl.dataset.seg;
      let val = b.dataset.v;
      if (key === 'fontSize' || key === 'iconSize') val = parseInt(val, 10);
      const patch = { [key]: val };
      if (key === 'mode') patch.theme = 'custom';
      T.set(patch);
      render();
    }
  }

  let colorTimer = null;
  function onPanelInput(e) {
    if (e.target.id !== 'th-primary' && e.target.id !== 'th-secondary') return;
    const patch = { theme: 'custom' };
    patch[e.target.id === 'th-primary' ? 'primary' : 'secondary'] = e.target.value;
    T.set(patch);
    clearTimeout(colorTimer);
    colorTimer = setTimeout(() => { if (document.activeElement !== e.target) render(); }, 400);
  }

  function open() {
    loadPreviewFonts();
    lastFocus = document.activeElement;
    render();
    panel.classList.add('open'); overlay.classList.add('open');
    panel.setAttribute('aria-hidden', 'false'); fab.setAttribute('aria-expanded', 'true');
    setTimeout(() => { const c = panel.querySelector('.th-close'); if (c) c.focus(); }, 50);
  }
  function close() {
    if (!panel.classList.contains('open')) return;
    panel.classList.remove('open', 'th-tall'); overlay.classList.remove('open');
    panel.setAttribute('aria-hidden', 'true'); fab.setAttribute('aria-expanded', 'false');
    if (lastFocus && lastFocus.focus) lastFocus.focus();
  }

  // ---------- ซิงก์ธีมกับบัญชี ----------
  const app = () => (typeof state !== 'undefined' ? state : null);
  function loggedIn() { const a = app(); return !!(a && a.sb && a.user); }
  let saveTimer = null;
  function saveRemote() {
    clearTimeout(saveTimer);
    saveTimer = setTimeout(async () => {
      const a = app();
      if (!a || !a.sb || !a.user || a.offline) return;
      try { await a.sb.rpc('save_my_theme', { p_theme: T.get() }); } catch (_) { /* ไม่กระทบการใช้งาน */ }
    }, 800);
  }
  // เรียกจาก tb-core หลังโหลดโปรไฟล์
  function syncFromProfile(profile) {
    if (!profile) return;
    if (profile.theme && typeof profile.theme === 'object') {
      if (JSON.stringify(profile.theme) !== JSON.stringify(T.get())) T.replace(profile.theme);
    } else if (T.hasSaved()) {
      saveRemote();   // ครั้งแรก: ส่งธีมในเครื่องขึ้นบัญชี
    }
  }

  // ---------- ติดตั้งเป็นแอป (มือถือ/คอมพิวเตอร์) ----------
  const ua = navigator.userAgent || '';
  const isStandalone = () => (window.matchMedia && window.matchMedia('(display-mode: standalone)').matches) || window.navigator.standalone === true;
  const isIOS = /iphone|ipad|ipod/i.test(ua) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
  const isAndroid = /android/i.test(ua);
  const isMobile = isIOS || isAndroid;
  const isFirefox = /firefox|fxios/i.test(ua);
  const isSafariMac = !isIOS && /safari/i.test(ua) && !/chrome|chromium|edg/i.test(ua);
  const isEdge = /edg/i.test(ua);

  function installGuide() {
    if (isIOS) return `<ol class="ins-steps">
        <li>เปิดหน้านี้ใน <b>Safari</b> (หรือ Chrome บน iOS 16.4 ขึ้นไป)</li>
        <li>แตะปุ่ม <b>แชร์</b> <span class="ins-key">⬆️</span> ที่แถบล่าง/บน</li>
        <li>เลื่อนลงแล้วเลือก <b>"เพิ่มไปยังหน้าจอโฮม"</b></li>
        <li>แตะ <b>"เพิ่ม"</b> — ไอคอน TripBuddy จะอยู่บนหน้าจอโฮม</li></ol>`;
    if (isAndroid) return `<ol class="ins-steps">
        <li>เปิดหน้านี้ใน <b>Chrome</b></li>
        <li>แตะเมนู <span class="ins-key">⋮</span> มุมขวาบน</li>
        <li>เลือก <b>"ติดตั้งแอป"</b> หรือ <b>"เพิ่มลงในหน้าจอหลัก"</b></li></ol>`;
    if (isFirefox) return `<p>Firefox บนคอมพิวเตอร์ยังติดตั้งเว็บแอปไม่ได้ เปิดหน้านี้ใน <b>Chrome</b> หรือ <b>Microsoft Edge</b> แล้วกด "ติดตั้งแอป" อีกครั้ง</p>`;
    if (isSafariMac) return `<ol class="ins-steps">
        <li>ใน Safari (macOS Sonoma ขึ้นไป) เลือกเมนู <b>ไฟล์ → เพิ่มลงใน Dock</b></li>
        <li>หรือกดปุ่มแชร์ <span class="ins-key">⬆️</span> แล้วเลือก <b>"เพิ่มลงใน Dock"</b></li></ol>`;
    return `<ol class="ins-steps">
        <li>กดไอคอน <b>ติดตั้ง</b> <span class="ins-key">⊕</span> ที่ด้านขวาของช่องที่อยู่เว็บ</li>
        <li>หรือเปิดเมนู <span class="ins-key">⋮</span> → ${isEdge ? '<b>แอป → ติดตั้งไซต์นี้เป็นแอป</b>' : '<b>ส่งแคสต์ บันทึก และแชร์ → ติดตั้งหน้าเว็บเป็นแอป</b> (หรือ "ติดตั้ง TripBuddy")'}</li>
        <li>แอปจะเปิดเป็นหน้าต่างของตัวเอง และมีไอคอนใน Start menu / Dock</li></ol>`;
  }

  async function installApp() {
    if (isStandalone()) { alertModal('ติดตั้งแล้ว', '<p>ตอนนี้คุณกำลังใช้ TripBuddy แบบแอปอยู่แล้ว 🎉</p>'); return; }
    const evt = window.__tbInstallEvt;
    if (evt) {
      try {
        evt.prompt();
        const res = await evt.userChoice;
        window.__tbInstallEvt = null;
        document.documentElement.removeAttribute('data-can-install');
        if (res && res.outcome === 'accepted') toastMsg('กำลังติดตั้ง TripBuddy…');
        return;
      } catch (_) { /* ตกไปแสดงวิธีติดตั้งเอง */ }
    }
    alertModal('📲 ติดตั้ง TripBuddy เป็นแอป', `
      <p style="margin-bottom:10px;">ติดตั้งแล้วเปิดจากไอคอนได้เลย เต็มจอเหมือนแอป ไม่ต้องพิมพ์ที่อยู่เว็บ ${isMobile ? 'และใช้ดูข้อมูลตอนไม่มีเน็ตได้' : 'และเปิดเป็นหน้าต่างแยก'}</p>
      ${installGuide()}`);
  }

  function alertModal(title, html) {
    if (window.TripApp && window.TripApp.openModal) { window.TripApp.openModal(title, html); return; }
    if (typeof openModal === 'function') openModal(title, html);
  }
  function toastMsg(t) { if (typeof toast === 'function') toast(t); }

  function canOfferInstall() { return !isStandalone(); }

  function installBannerHtml() {
    let dismissed = false;
    try { dismissed = !!localStorage.getItem('tripbuddy_install_dismissed') || !!localStorage.getItem('tripbuddy_installed'); } catch (_) { /* ignore */ }
    if (dismissed || isStandalone() || !(isMobile || window.__tbInstallEvt)) return '';
    return `<div class="ins-banner card glass">
      <span class="ins-ic">📲</span>
      <div class="ins-txt"><b>ติดตั้ง TripBuddy ${isMobile ? 'ลงมือถือ' : 'ลงคอมพิวเตอร์'}</b><div class="hint">เปิดจากไอคอนได้ทันที เต็มจอเหมือนแอป</div></div>
      <button type="button" class="btn btn-primary btn-sm" onclick="window.TBInstall.install()">ติดตั้ง</button>
      <button type="button" class="ins-x" title="ไม่ต้องแสดงอีก" onclick="window.TBInstall.dismiss()">✕</button>
    </div>`;
  }
  // ปุ่มติดตั้งเล็ก ๆ ที่แถบบน ข้างปุ่มแชร์ (แทนแถบใหญ่ในหน้าภาพรวม)
  function syncInstallTop() {
    const share = document.getElementById('btn-share-trip');
    if (!share || !share.parentNode) return;
    let b = document.getElementById('btn-install-top');
    let installed = false;
    try { installed = !!localStorage.getItem('tripbuddy_installed'); } catch (_) { /* ignore */ }
    const show = !isStandalone() && !installed && (isMobile || !!window.__tbInstallEvt);
    if (!show) { if (b) b.remove(); return; }
    if (!b) {
      b = document.createElement('button');
      b.type = 'button'; b.id = 'btn-install-top'; b.className = 'btn btn-glass btn-sm';
      b.title = 'ติดตั้ง TripBuddy เป็นแอป';
      b.innerHTML = '📲<span class="ins-top-txt"> ติดตั้งแอป</span>';
      b.onclick = () => installApp();
      share.parentNode.insertBefore(b, share);
    }
  }
  window.addEventListener('beforeinstallprompt', () => setTimeout(syncInstallTop, 0));
  window.addEventListener('appinstalled', () => setTimeout(syncInstallTop, 0));
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', syncInstallTop); else syncInstallTop();

  window.TBInstall = {
    install: installApp, canOffer: canOfferInstall, bannerHtml: installBannerHtml, isStandalone,
    dismiss() { try { localStorage.setItem('tripbuddy_install_dismissed', '1'); } catch (_) { /* ignore */ } document.querySelectorAll('.ins-banner').forEach(el => el.remove()); },
    syncTop: syncInstallTop
  };

  // ---------- ชวนเพื่อนใช้ TripBuddy (ทุกคนกดได้) ----------
  const APP_URL = location.origin + '/';
  const shareText = 'มาวางแผนทริปด้วยกันใน TripBuddy 🧳 สมัครฟรี ใช้ได้ทั้งมือถือและคอม';
  let qrLibPromise = null;
  function loadQrLib() {
    if (window.qrcode) return Promise.resolve(window.qrcode);
    if (!qrLibPromise) qrLibPromise = new Promise((resolve, reject) => {
      const sc = document.createElement('script');
      sc.src = 'https://cdn.jsdelivr.net/npm/qrcode-generator@1.4.4/qrcode.js';
      sc.async = true;
      sc.onload = () => (window.qrcode ? resolve(window.qrcode) : reject(new Error('qr')));
      sc.onerror = () => { qrLibPromise = null; reject(new Error('qr')); };
      document.head.appendChild(sc);
    });
    return qrLibPromise;
  }
  async function renderQr(box, text) {
    try {
      const qr = (await loadQrLib())(0, 'M');
      qr.addData(text); qr.make();
      const n = qr.getModuleCount(), cell = 6, pad = 4 * cell, size = n * cell + pad * 2;
      const c = document.createElement('canvas'); c.width = c.height = size;
      const g = c.getContext('2d'); g.fillStyle = '#fff'; g.fillRect(0, 0, size, size); g.fillStyle = '#111827';
      for (let r = 0; r < n; r++) for (let k = 0; k < n; k++) if (qr.isDark(r, k)) g.fillRect(pad + k * cell, pad + r * cell, cell, cell);
      const url = c.toDataURL('image/png');
      box.innerHTML = `<img src="${url}" alt="QR Code ลิงก์ TripBuddy" class="sa-qr-img" />
        <a class="sa-qr-dl" href="${url}" download="TripBuddy-QR.png">⬇️ บันทึกรูป QR</a>`;
    } catch (_) {
      box.innerHTML = '<div class="hint">โหลด QR Code ไม่ได้ (ไม่มีเน็ต?) ใช้ปุ่มคัดลอกลิงก์แทนได้</div>';
    }
  }
  function shareApp() {
    const msg = shareText + '\n' + APP_URL;
    alertModal('💌 ชวนเพื่อนใช้ TripBuddy', `
      <p style="margin-bottom:12px;">ส่งลิงก์นี้ให้เพื่อน เพื่อนสมัครแล้วสร้างทริปของตัวเองได้ทันที
        <span class="hint">(ลิงก์นี้ไม่ได้พาเข้าทริปของคุณ ถ้าจะชวนเข้าทริปให้หัวหน้าทริปใช้ "ลิงก์เชิญ" ในเมนูแชร์)</span></p>
      <div class="sa-link"><input class="input" id="sa-url" readonly value="${escH(APP_URL)}" onclick="this.select()" /></div>
      <div class="sa-actions">
        ${navigator.share ? '<button type="button" class="btn btn-primary" id="sa-native">📤 แชร์…</button>' : ''}
        <a class="btn ${navigator.share ? 'btn-glass' : 'btn-primary'}" target="_blank" rel="noopener" href="https://line.me/R/msg/text/?${encodeURIComponent(msg)}">💬 ส่งทาง LINE</a>
        <button type="button" class="btn btn-glass" id="sa-copy">📋 คัดลอกข้อความชวน</button>
      </div>
      <div class="sa-qr" id="sa-qr"><div class="hint">กำลังสร้าง QR Code…</div></div>
      <div class="hint" style="text-align:center;">ให้เพื่อนที่อยู่ข้าง ๆ เปิดกล้องมือถือสแกนได้เลย</div>`);
    const nat = document.getElementById('sa-native');
    if (nat) nat.onclick = () => navigator.share({ title: 'TripBuddy', text: shareText, url: APP_URL }).catch(() => {});
    document.getElementById('sa-copy').onclick = async () => {
      try { await navigator.clipboard.writeText(msg); toastMsg('คัดลอกข้อความชวนแล้ว วางในแชทได้เลย'); }
      catch (_) { const i = document.getElementById('sa-url'); if (i) i.select(); toastMsg('กดค้างที่ลิงก์เพื่อคัดลอก'); }
    };
    renderQr(document.getElementById('sa-qr'), APP_URL);
  }
  window.TBShareApp = { open: shareApp, url: APP_URL };

  function addMenuButton() {
    const pill = document.getElementById('user-pill');
    if (!pill || document.getElementById('btn-theme')) return;
    const b = document.createElement('button');
    b.type = 'button'; b.id = 'btn-theme'; b.className = 'btn btn-glass btn-sm';
    b.textContent = '🎨 ธีมและหน้าตา';
    b.onclick = () => setTimeout(open, 30);
    const logout = document.getElementById('btn-logout');
    const sb = document.createElement('button');
    sb.type = 'button'; sb.id = 'btn-share-app'; sb.className = 'btn btn-glass btn-sm';
    sb.textContent = '💌 ชวนเพื่อนใช้ TripBuddy';
    sb.onclick = () => setTimeout(shareApp, 30);
    pill.insertBefore(sb, logout || null);
    pill.insertBefore(b, logout || null);
    if (canOfferInstall() && !document.getElementById('btn-install')) {
      const ib = document.createElement('button');
      ib.type = 'button'; ib.id = 'btn-install'; ib.className = 'btn btn-glass btn-sm';
      ib.textContent = '📲 ติดตั้งแอป';
      ib.onclick = () => setTimeout(installApp, 30);
      pill.insertBefore(ib, logout || null);
    }
  }

  function init() {
    if (document.getElementById('th-fab')) return;
    fab = document.createElement('button');
    fab.type = 'button'; fab.id = 'th-fab'; fab.className = 'th-fab';
    fab.title = 'ปรับแต่งธีม'; fab.setAttribute('aria-label', 'ปรับแต่งธีม'); fab.setAttribute('aria-expanded', 'false');
    fab.textContent = '🎨';
    overlay = document.createElement('div'); overlay.className = 'th-overlay';
    panel = document.createElement('aside');
    panel.className = 'th-panel'; panel.id = 'th-panel';
    panel.setAttribute('role', 'dialog'); panel.setAttribute('aria-label', 'ปรับแต่งธีม'); panel.setAttribute('aria-hidden', 'true');
    document.body.append(fab, overlay, panel);
    fab.onclick = () => (panel.classList.contains('open') ? close() : open());
    overlay.onclick = close;
    panel.addEventListener('click', onPanelClick);
    panel.addEventListener('input', onPanelInput);
    panel.addEventListener('change', (e) => { if (e.target.type === 'color') render(); });
    document.addEventListener('keydown', (e) => { if (e.key === 'Escape') close(); });
    T.onChange((st, src) => {
      if (src === 'user') saveRemote();
      if (src === 'account' && panel.classList.contains('open')) render();
    });
    addMenuButton();
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init);
  else init();
  window.TBThemePanel = { open, close, syncFromProfile, addMenuButton };
})();
