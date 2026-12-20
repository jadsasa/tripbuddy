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
      <div class="th-head"><h3>🎨 ปรับแต่งธีม</h3><button type="button" class="th-close" data-close aria-label="ปิด">✕</button></div>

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
    panel.classList.remove('open'); overlay.classList.remove('open');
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

  function addMenuButton() {
    const pill = document.getElementById('user-pill');
    if (!pill || document.getElementById('btn-theme')) return;
    const b = document.createElement('button');
    b.type = 'button'; b.id = 'btn-theme'; b.className = 'btn btn-glass btn-sm';
    b.textContent = '🎨 ธีมและหน้าตา';
    b.onclick = () => setTimeout(open, 30);
    const logout = document.getElementById('btn-logout');
    pill.insertBefore(b, logout || null);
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
