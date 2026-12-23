// TripBuddy — ธีม: อ่านค่าจาก localStorage แล้วใส่ CSS Variables ก่อนหน้าเว็บแสดงผล (กันจอกระพริบ)
// โหลดแบบ sync ใน <head> ต่อจาก styles.css; แผงเลือกธีมอยู่ใน tb-theme.js
(function () {
  'use strict';
  var KEY = 'tripbuddy_theme';

  var FONTS = [
    { id: 'Prompt', css: 'Prompt:wght@400;500;600;700' },
    { id: 'Kanit', css: 'Kanit:wght@400;500;600;700' },
    { id: 'Sarabun', css: 'Sarabun:wght@400;500;600;700' },
    { id: 'Mitr', css: 'Mitr:wght@400;500;600;700' },
    { id: 'Noto Sans Thai', css: 'Noto+Sans+Thai:wght@400;500;600;700' },
    { id: 'IBM Plex Sans Thai', css: 'IBM+Plex+Sans+Thai:wght@400;500;600;700' },
    { id: 'Anuphan', css: 'Anuphan:wght@400;500;600;700' },
    { id: 'Bai Jamjuree', css: 'Bai+Jamjuree:wght@400;500;600;700' },
    { id: 'Chakra Petch', css: 'Chakra+Petch:wght@400;500;600;700' },
    { id: 'K2D', css: 'K2D:wght@400;500;600;700' },
    { id: 'Krub', css: 'Krub:wght@400;500;600;700' },
    { id: 'Niramit', css: 'Niramit:wght@400;500;600;700' },
    { id: 'Mali', css: 'Mali:wght@400;500;600;700' },
    { id: 'Itim', css: 'Itim' },
    { id: 'Pridi', css: 'Pridi:wght@400;500;600;700' },
    { id: 'Trirong', css: 'Trirong:wght@400;500;600;700' },
    { id: 'Chonburi', css: 'Chonburi' }
  ];

  // ธีมสำเร็จรูป 16 แบบ (ชื่อไม่เกิน 10 ตัวอักษร)
  var PRESETS = [
    { id: 'default', name: 'ม่วงชมพู', p: '#6366f1', s: '#ec4899', mode: 'light' },
    { id: 'ocean', name: 'ทะเล', p: '#0284c7', s: '#14b8a6', mode: 'light' },
    { id: 'forest', name: 'ป่าสน', p: '#15803d', s: '#ca8a04', mode: 'light' },
    { id: 'sunset', name: 'อาทิตย์ตก', p: '#ea580c', s: '#db2777', mode: 'light' },
    { id: 'sakura', name: 'ซากุระ', p: '#db2777', s: '#a855f7', mode: 'light' },
    { id: 'mint', name: 'มินต์', p: '#0d9488', s: '#6366f1', mode: 'light' },
    { id: 'lavender', name: 'ลาเวนเดอร์', p: '#7c3aed', s: '#0ea5e9', mode: 'light' },
    { id: 'brick', name: 'ส้มอิฐ', p: '#c2410c', s: '#0f766e', mode: 'light' },
    { id: 'coffee', name: 'กาแฟ', p: '#92400e', s: '#be123c', mode: 'light' },
    { id: 'mono', name: 'ขาวดำ', p: '#334155', s: '#64748b', mode: 'light' },
    { id: 'night', name: 'กลางคืน', p: '#818cf8', s: '#f472b6', mode: 'dark' },
    { id: 'cyber', name: 'ไซเบอร์', p: '#22d3ee', s: '#e879f9', mode: 'dark' },
    { id: 'rainforest', name: 'ป่าฝน', p: '#4ade80', s: '#facc15', mode: 'dark' },
    { id: 'wine', name: 'ไวน์', p: '#fb7185', s: '#fbbf24', mode: 'dark' },
    { id: 'deepsea', name: 'ใต้ทะเล', p: '#38bdf8', s: '#2dd4bf', mode: 'dark' },
    { id: 'ink', name: 'หมึกดำ', p: '#e2e8f0', s: '#94a3b8', mode: 'dark' }
  ];

  var CARDS = [
    { id: 'glass', name: 'Glass' },
    { id: 'aurora', name: 'Aurora' },
    { id: 'clay', name: 'Clay' },
    { id: 'classic', name: 'Classic' },
    { id: 'brutal', name: 'Brutal' }
  ];

  var FONT_SIZES = [15, 16, 17, 18];       // px ของ html (rem)
  var ICON_SIZES = [0.85, 1, 1.15, 1.3];
  var RADII = { sharp: 0.45, normal: 1, round: 1.4 };

  var DEFAULTS = {
    theme: 'default', primary: '#6366f1', secondary: '#ec4899', mode: 'light',
    card: 'glass', font: 'Prompt', fontSize: 1, iconSize: 1, radius: 'normal',
    fx: 'auto', tripColor: 'on'
  };
  var TRIP_KEY = 'tripbuddy_trip_colors';
  var tripAccent = null;   // สีประจำทริปที่เปิดอยู่ (ไม่บันทึกเป็นธีมของผู้ใช้)

  // ---------- สี ----------
  function clamp(x, a, b) { return Math.min(b, Math.max(a, x)); }
  function hexToRgb(h) {
    h = String(h || '').replace('#', '');
    if (h.length === 3) h = h.replace(/./g, '$&$&');
    var n = parseInt(h, 16);
    if (!/^[0-9a-f]{6}$/i.test(h) || isNaN(n)) return [99, 102, 241];
    return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
  }
  function rgbToHex(c) { return '#' + c.map(function (v) { return ('0' + Math.round(clamp(v, 0, 255)).toString(16)).slice(-2); }).join(''); }
  function rgbToHsl(c) {
    var r = c[0] / 255, g = c[1] / 255, b = c[2] / 255;
    var max = Math.max(r, g, b), min = Math.min(r, g, b), h = 0, s = 0, l = (max + min) / 2;
    if (max !== min) {
      var d = max - min;
      s = l > 0.5 ? d / (2 - max - min) : d / (max + min);
      h = max === r ? (g - b) / d + (g < b ? 6 : 0) : max === g ? (b - r) / d + 2 : (r - g) / d + 4;
      h *= 60;
    }
    return [h, s * 100, l * 100];
  }
  function hslToRgb(h, s, l) {
    h = ((h % 360) + 360) % 360; s = clamp(s, 0, 100) / 100; l = clamp(l, 0, 100) / 100;
    var k = function (n) { return (n + h / 30) % 12; };
    var a = s * Math.min(l, 1 - l);
    var f = function (n) { return l - a * Math.max(-1, Math.min(k(n) - 3, Math.min(9 - k(n), 1))); };
    return [f(0) * 255, f(8) * 255, f(4) * 255];
  }
  function hsl(h, s, l) { return rgbToHex(hslToRgb(h, s, l)); }
  function mix(a, b, t) { var x = hexToRgb(a), y = hexToRgb(b); return rgbToHex([0, 1, 2].map(function (i) { return x[i] + (y[i] - x[i]) * t; })); }
  function lum(hex) {
    return hexToRgb(hex).map(function (v) { v /= 255; return v <= 0.03928 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4); })
      .reduce(function (acc, v, i) { return acc + v * [0.2126, 0.7152, 0.0722][i]; }, 0);
  }
  function contrast(a, b) { var x = lum(a), y = lum(b); return (Math.max(x, y) + 0.05) / (Math.min(x, y) + 0.05); }
  // เลื่อนความสว่างของสีจนอ่านบนพื้น bg ได้ตามค่า target (ทิศทางตามพื้นสว่าง/มืด)
  function ensureContrast(hex, bg, target) {
    var c = rgbToHsl(hexToRgb(hex)), dark = lum(bg) > 0.4, out = hex;
    for (var i = 0; i < 40 && contrast(out, bg) < target; i++) {
      c[2] += dark ? -2.5 : 2.5;
      if (c[2] <= 2 || c[2] >= 98) { out = dark ? '#000000' : '#ffffff'; break; }
      out = hsl(c[0], c[1], c[2]);
    }
    return out;
  }
  function rgbStr(hex) { return hexToRgb(hex).join(', '); }

  function palette(st) {
    var mode = st.mode === 'auto'
      ? (window.matchMedia && window.matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light')
      : (st.mode === 'dark' ? 'dark' : 'light');
    var p = st.primary, s = st.secondary;
    var ph = rgbToHsl(hexToRgb(p)), sh = rgbToHsl(hexToRgb(s));
    var dark = mode === 'dark';
    var v = {};
    var surface = dark ? hsl(ph[0], Math.min(ph[1], 30), 15) : '#ffffff';
    var bg = dark ? hsl(ph[0], Math.min(ph[1], 35), 7) : mix(p, '#ffffff', 0.93);
    v['--surface-solid'] = dark ? hsl(ph[0], Math.min(ph[1], 28), 17) : '#ffffff';
    v['--surface-rgb'] = rgbStr(surface);
    v['--surface-tint'] = dark ? hsl(ph[0], Math.min(ph[1], 35), 23) : mix(p, '#ffffff', 0.88);
    v['--bg-base'] = bg;
    v['--shadow-rgb'] = dark ? '0, 0, 0' : rgbStr(hsl(ph[0], 60, 30));
    // ข้อความ: ไล่จากโทนสีหลัก แล้วบังคับ contrast
    var ref = dark ? v['--surface-solid'] : '#ffffff';
    v['--text-primary'] = ensureContrast(dark ? hsl(ph[0], 25, 94) : hsl(ph[0], 50, 18), ref, 12);
    v['--text-secondary'] = ensureContrast(dark ? hsl(ph[0], 15, 80) : hsl(ph[0], 20, 34), ref, 7);
    v['--text-muted'] = ensureContrast(dark ? hsl(ph[0], 10, 66) : hsl(ph[0], 12, 47), ref, 4.6);
    // สีหลักบนปุ่ม: ให้ตัวอักษรบนปุ่มอ่านง่าย
    var btn = p, onAccent = '#ffffff';
    if (contrast('#ffffff', btn) < 3.2) {
      if (contrast('#111827', btn) >= 6) onAccent = '#111827';
      else btn = ensureContrast(btn, '#ffffff', 3.2);
    }
    var btn2 = s;
    if (onAccent === '#ffffff' && contrast('#ffffff', btn2) < 3.2) btn2 = ensureContrast(btn2, '#ffffff', 3.2);
    if (onAccent !== '#ffffff' && contrast('#111827', btn2) < 4.5) btn2 = ensureContrast(btn2, '#111827', 4.5);
    v['--accent-primary'] = btn;
    v['--accent-secondary'] = btn2;
    v['--on-accent'] = onAccent;
    v['--accent-rgb'] = rgbStr(btn);
    v['--accent2-rgb'] = rgbStr(btn2);
    v['--accent-mid'] = mix(btn, btn2, 0.5);
    v['--accent2-end'] = hsl(sh[0] + 18, sh[1], clamp(sh[2], 35, 60));
    // สีหลักที่ใช้เป็นตัวอักษร/ลิงก์บนพื้นการ์ด
    v['--accent-text'] = ensureContrast(p, ref, 4.6);
    v['--accent2-text'] = ensureContrast(s, ref, 4.6);
    // วงกลมพื้นหลัง
    var orb = function (h, sat, lt) { return dark ? hsl(h, Math.min(sat, 70), 26) : hsl(h, Math.min(sat, 90), lt); };
    v['--orb1a'] = orb(ph[0], ph[1], 80); v['--orb1b'] = orb(ph[0] + 25, ph[1], 84);
    v['--orb2a'] = orb(sh[0], sh[1], 86); v['--orb2b'] = orb(sh[0] + 35, sh[1], 86);
    v['--orb3a'] = orb(ph[0] - 70, 70, 86); v['--orb3b'] = orb(ph[0] - 40, 70, 88);
    if (!dark && p.toLowerCase() === '#6366f1' && s.toLowerCase() === '#ec4899') {
      // ธีมเริ่มต้น: คงสีพื้นหลังแบบเดิมของแอป
      v['--orb1a'] = '#a5b4fc'; v['--orb1b'] = '#c4b5fd'; v['--orb2a'] = '#fbcfe8'; v['--orb2b'] = '#fed7aa';
      v['--orb3a'] = '#99f6e4'; v['--orb3b'] = '#bae6fd'; v['--bg-base'] = '#f0f4ff';
      v['--text-primary'] = '#1e1b4b'; v['--text-secondary'] = '#4c4a6e'; v['--text-muted'] = '#767396';
    }
    v['--ok-text'] = dark ? '#34d399' : '#047857';
    v['--warn-text'] = dark ? '#fbbf24' : '#92400e';
    v['--bad-text'] = dark ? '#f87171' : '#dc2626';
    v['--accent-mint'] = dark ? '#34d399' : '#10b981';
    v['--glass-bg'] = 'rgba(' + v['--surface-rgb'] + ', ' + (dark ? 0.55 : 0.42) + ')';
    v['--glass-bg-strong'] = 'rgba(' + v['--surface-rgb'] + ', ' + (dark ? 0.8 : 0.68) + ')';
    v['--glass-border'] = dark ? 'rgba(255, 255, 255, 0.09)' : 'rgba(255, 255, 255, 0.65)';
    v['--glass-border-subtle'] = dark ? 'rgba(255, 255, 255, 0.06)' : 'rgba(255, 255, 255, 0.35)';
    v['--glass-shadow'] = dark ? '0 12px 40px rgba(0, 0, 0, 0.45)' : '0 12px 40px rgba(' + v['--shadow-rgb'] + ', 0.12)';
    v['--glass-shadow-sm'] = dark ? '0 4px 16px rgba(0, 0, 0, 0.35)' : '0 4px 16px rgba(' + v['--shadow-rgb'] + ', 0.08)';
    return { mode: mode, vars: v };
  }

  function load(src) {
    var st = src || {};
    if (!src) { try { st = JSON.parse(localStorage.getItem(KEY) || '{}') || {}; } catch (e) { st = {}; } }
    var out = {};
    for (var k in DEFAULTS) out[k] = st[k] !== undefined ? st[k] : DEFAULTS[k];
    if (!/^#[0-9a-f]{6}$/i.test(out.primary)) out.primary = DEFAULTS.primary;
    if (!/^#[0-9a-f]{6}$/i.test(out.secondary)) out.secondary = DEFAULTS.secondary;
    if (['light', 'dark', 'auto'].indexOf(out.mode) < 0) out.mode = 'light';
    if (!CARDS.some(function (c) { return c.id === out.card; })) out.card = 'glass';
    if (!FONTS.some(function (f) { return f.id === out.font; })) out.font = 'Prompt';
    out.fontSize = clamp(parseInt(out.fontSize, 10) || 0, 0, 3);
    out.iconSize = clamp(parseInt(out.iconSize, 10) || 0, 0, 3);
    if (!RADII[out.radius]) out.radius = 'normal';
    if (['auto', 'full', 'lite'].indexOf(out.fx) < 0) out.fx = 'auto';
    if (out.tripColor !== 'off') out.tripColor = 'on';
    return out;
  }

  function fontHref(id) {
    var f = FONTS.filter(function (x) { return x.id === id; })[0];
    return f ? 'https://fonts.googleapis.com/css2?family=' + f.css + '&display=swap' : '';
  }

  function liteOn(st) {
    if (st.fx === 'lite') return true;
    if (st.fx === 'full') return false;
    try {
      if (window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches) return true;
      if (navigator.deviceMemory && navigator.deviceMemory <= 2) return true;
    } catch (e) { /* ignore */ }
    return false;
  }

  function effective(st) {
    if (st.tripColor === 'on' && tripAccent && /^#[0-9a-f]{6}$/i.test(tripAccent)) {
      var e = {}; for (var k in st) e[k] = st[k];
      e.primary = tripAccent;
      return e;
    }
    return st;
  }

  function apply(st) {
    var root = document.documentElement, pal = palette(effective(st)), v = pal.vars;
    for (var k in v) root.style.setProperty(k, v[k]);
    var r = RADII[st.radius] || 1;
    root.style.setProperty('--radius-xl', Math.round(28 * r) + 'px');
    root.style.setProperty('--radius-lg', Math.round(22 * r) + 'px');
    root.style.setProperty('--radius-md', Math.round(16 * r) + 'px');
    root.style.setProperty('--radius-sm', Math.round(12 * r) + 'px');
    root.style.setProperty('--radius-scale', String(r));
    root.style.setProperty('--icon-scale', String(ICON_SIZES[st.iconSize]));
    root.style.fontSize = FONT_SIZES[st.fontSize] + 'px';
    root.style.setProperty('--font-sans', "'" + st.font + "', 'Prompt', 'Noto Sans Thai', -apple-system, 'Segoe UI', sans-serif");
    root.setAttribute('data-tb-mode', pal.mode);
    root.setAttribute('data-tb-card', st.card);
    root.setAttribute('data-tb-radius', st.radius);
    if (liteOn(st)) root.setAttribute('data-tb-lite', ''); else root.removeAttribute('data-tb-lite');
    root.style.colorScheme = pal.mode;
    if (st.font !== 'Prompt') {
      var link = document.getElementById('tb-font-link');
      var href = fontHref(st.font);
      if (!link) {
        link = document.createElement('link'); link.id = 'tb-font-link'; link.rel = 'stylesheet';
        (document.head || document.documentElement).appendChild(link);
      }
      if (link.getAttribute('href') !== href) link.setAttribute('href', href);
    }
    var meta = document.querySelector('meta[name="theme-color"]');
    if (meta) meta.setAttribute('content', v['--accent-primary']);
    return pal;
  }

  function tripColors() { try { return JSON.parse(localStorage.getItem(TRIP_KEY) || '{}') || {}; } catch (e) { return {}; } }
  try { tripAccent = tripColors()[localStorage.getItem('tripbuddy_trip_id') || ''] || null; } catch (e) { tripAccent = null; }

  var state = load();
  apply(state);

  var listeners = [];
  if (window.matchMedia) {
    var mq = window.matchMedia('(prefers-color-scheme: dark)');
    var onSys = function () { if (state.mode === 'auto') { apply(state); listeners.forEach(function (fn) { fn(state, 'system'); }); } };
    if (mq.addEventListener) mq.addEventListener('change', onSys); else if (mq.addListener) mq.addListener(onSys);
    var rm = window.matchMedia('(prefers-reduced-motion: reduce)');
    var onRm = function () { if (state.fx === 'auto') apply(state); };
    if (rm.addEventListener) rm.addEventListener('change', onRm); else if (rm.addListener) rm.addListener(onRm);
  }

  // เก็บคำขอติดตั้งแอป (Chrome/Edge) ไว้ให้ปุ่ม "ติดตั้งแอป" ใช้ภายหลัง
  window.addEventListener('beforeinstallprompt', function (e) { e.preventDefault(); window.__tbInstallEvt = e; document.documentElement.setAttribute('data-can-install', ''); });
  window.addEventListener('appinstalled', function () { window.__tbInstallEvt = null; document.documentElement.removeAttribute('data-can-install'); try { localStorage.setItem('tripbuddy_installed', '1'); } catch (e) { /* ignore */ } });

  window.TBTheme = {
    KEY: KEY, FONTS: FONTS, PRESETS: PRESETS, CARDS: CARDS, DEFAULTS: DEFAULTS,
    FONT_SIZES: FONT_SIZES, ICON_SIZES: ICON_SIZES, RADII: RADII,
    get: function () { return JSON.parse(JSON.stringify(state)); },
    // ผู้ใช้เปลี่ยนค่าเอง → บันทึกในเครื่อง และแจ้งให้ซิงก์ขึ้นบัญชี
    set: function (patch) {
      for (var k in patch) state[k] = patch[k];
      try { localStorage.setItem(KEY, JSON.stringify(state)); } catch (e) { /* ignore */ }
      var pal = apply(state);
      listeners.forEach(function (fn) { fn(state, 'user'); });
      return pal;
    },
    // ค่าจากบัญชี (ตอนล็อกอิน) → ใช้และเก็บในเครื่อง แต่ไม่ส่งกลับขึ้นบัญชี
    replace: function (obj) {
      if (!obj || typeof obj !== 'object') return;
      state = load(obj);
      try { localStorage.setItem(KEY, JSON.stringify(state)); } catch (e) { /* ignore */ }
      if (state.font === 'Prompt') { var l0 = document.getElementById('tb-font-link'); if (l0) l0.remove(); }
      apply(state);
      listeners.forEach(function (fn) { fn(state, 'account'); });
    },
    reset: function () {
      try { localStorage.removeItem(KEY); } catch (e) { /* ignore */ }
      state = load({}); apply(state);
      var l = document.getElementById('tb-font-link'); if (l) l.remove();
      listeners.forEach(function (fn) { fn(state, 'user'); });
    },
    hasSaved: function () { try { return !!localStorage.getItem(KEY); } catch (e) { return false; } },
    // สีประจำทริป: เรียกเมื่อเปลี่ยนทริป (จำไว้ในเครื่องเพื่อใช้ก่อน render ครั้งหน้า)
    setTrip: function (tripId, color) {
      color = /^#[0-9a-f]{6}$/i.test(color || '') ? color : null;
      if (tripId) {
        var m = tripColors();
        if ((m[tripId] || null) !== color) {
          if (color) m[tripId] = color; else delete m[tripId];
          try { localStorage.setItem(TRIP_KEY, JSON.stringify(m)); } catch (e) { /* ignore */ }
        }
      }
      var next = tripId ? color : null;
      if (next === tripAccent) return;
      tripAccent = next;
      apply(state);
    },
    tripAccent: function () { return tripAccent; },
    isLite: function () { return liteOn(state); },
    palette: palette, contrast: contrast, fontHref: fontHref,
    onChange: function (fn) { listeners.push(fn); }
  };
})();
