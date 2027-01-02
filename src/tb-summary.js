// TripBuddy — การ์ดสรุปด้านบนหน้า ตาราง / ที่พัก / บิล (ย่อ-ขยายได้ พร้อมกราฟ)
// เคารพสิทธิ์ดูยอด: ปิดระบบหาร + ไม่ได้สิทธิ์เห็นบิลทั้งหมด → นับจำนวนบิลแทนยอดเงิน และเห็นยอดเฉพาะที่ตัวเองบันทึก
'use strict';
(function () {
  const viewer = TBU.isViewer;
  const PAL = ['#5b5ef0', '#f59e0b', '#14b8a6', '#ec4899', '#8b5cf6', '#22c55e', '#0ea5e9', '#f97316'];
  const { pad, addDays: addD, nowHM, TH_M } = TBU;
  const today = () => TBU.localDate();
  const shortD = TBU.shortTH;
  const hm = TBU.hm;
  const money = (n) => fmtMoney(Math.round(Number(n) || 0));
  const kShort = (n) => n >= 1000 ? (n / 1000).toFixed(n >= 10000 ? 0 : 1) + 'k' : String(Math.round(n));

  const isOpen = (k) => { try { return localStorage.getItem('tb_sum_' + k) !== '0'; } catch (e) { return true; } };

  function donut(segs, top, bot, size = 112, w = 16) {
    const r = (size - w) / 2, c = 2 * Math.PI * r;
    let off = 0;
    const arcs = segs.filter(s => s.v > 0).map(s => {
      const L = c * s.v;
      const el = `<circle cx="${size / 2}" cy="${size / 2}" r="${r.toFixed(1)}" fill="none" stroke="${s.c}" stroke-width="${w}" stroke-dasharray="${L.toFixed(2)} ${(c - L).toFixed(2)}" stroke-dashoffset="${(-off).toFixed(2)}" transform="rotate(-90 ${size / 2} ${size / 2})"></circle>`;
      off += L; return el;
    }).join('');
    return `<div class="sm-donut" style="width:${size}px;height:${size}px;"><svg width="${size}" height="${size}" viewBox="0 0 ${size} ${size}" aria-hidden="true"><circle cx="${size / 2}" cy="${size / 2}" r="${r.toFixed(1)}" fill="none" stroke="rgba(var(--accent-rgb),.10)" stroke-width="${w}"></circle>${arcs}</svg><div class="sm-donut-c"><b>${top}</b><span>${bot}</span></div></div>`;
  }
  const legend = (rows) => `<div class="sm-legend">${rows.map(r => `<div><i style="background:${r.c}"></i><span>${esc(r.n)}</span><b>${r.v}</b></div>`).join('')}</div>`;

  function card(key, title, line, body) {
    const open = isOpen(key);
    return `<section class="card glass sm-card ${open ? 'open' : ''}" data-sum="${key}" aria-label="สรุป">
      <div class="sm-head"><span class="sm-title">${title}</span>
        <button type="button" class="sm-toggle" aria-expanded="${open}" onclick="window.TripApp.toggleSummary('${key}')">${open ? 'ย่อ' : 'ขยาย'}</button></div>
      <div class="sm-line">${line}</div>
      <div class="sm-body">${body}</div>
    </section>`;
  }

  // ---------- ตาราง ----------
  function itinSummary(trip) {
    const plans = state.itinerary.filter(i => !i.is_idea && !i._stay && i.day_date);
    const ideas = state.itinerary.filter(i => i.is_idea).length;
    if (!plans.length && !ideas) return '';
    const t = today();
    const s = trip.start_date, e = trip.end_date;
    const lastPlan = plans.map(p => p.day_date).sort().pop();
    const mode = s && t < s ? 'before' : (e || lastPlan) && t > (e || lastPlan) ? 'after' : 'during';
    const byTime = (a, b) => `${a.day_date} ${a.time_start || '99'}`.localeCompare(`${b.day_date} ${b.time_start || '99'}`);
    const ideaBtn = ideas ? `<button type="button" class="sm-pill" onclick="document.getElementById('it-ideas')?.scrollIntoView({behavior:'smooth'})">💡 ${ideas} ไอเดียยังไม่ลงตาราง</button>` : '';
    const vis = (x) => !window.tbAmountHidden(x);
    const canMoney = !window.tbSplitOff() || window.tbCanSeeAllBills();
    const sumSpent = (f) => state.expenses.filter(x => f(x) && vis(x)).reduce((a, x) => a + Number(x.amount_base || 0), 0);

    // ---- ทริปจบแล้ว: สรุปทั้งทริป (ไม่มีปุ่มนำทาง) ----
    if (mode === 'after') {
      const done = plans.filter(p => p.done).length;
      const days = [...new Set(plans.map(p => p.day_date))].sort();
      const nDays = s && e ? TBU.daysBetween(s, e) + 1 : days.length;
      const dots = days.map(d => { const l = plans.filter(p => p.day_date === d); const ok = l.every(p => p.done);
        return `<div class="sm-dot ${ok ? 'done' : 'part'}" title="${esc(shortD(d))}: ทำแล้ว ${l.filter(p => p.done).length}/${l.length}"><i></i><span>${esc(shortD(d))}</span></div>`; }).join('');
      const nights = state.stays.filter(x => x.status !== 'option' && x.check_in).reduce((a, x) => a + (x.nights || 1), 0);
      const body = `
        <div class="sm-row">
          ${donut([{ v: plans.length ? done / plans.length : 0, c: '#22c55e' }], `${done}/${plans.length}`, 'ทำแล้ว', 92, 13)}
          <div class="sm-next">
            <span class="sm-muted">${s && e ? `${esc(shortD(s))} – ${esc(shortD(e))}` : ''}</span>
            <strong>ทริปจบแล้ว • ${nDays} วัน</strong>
            <span class="sm-muted">ทำไป ${done} จาก ${plans.length} กิจกรรม${plans.length - done ? ` • ไม่ได้ทำ ${plans.length - done}` : ''}</span>
          </div>
        </div>
        ${days.length ? `<div class="sm-dots">${dots}</div>` : ''}
        <div class="sm-foot"><span>${nights ? `🛏️ พักทั้งหมด ${nights} คืน` : ''}</span><span>${canMoney ? `ใช้ไปทั้งทริป ${money(sumSpent(() => true))}` : ''}</span></div>
        ${ideaBtn}`;
      return card('itinerary', 'สรุปทั้งทริป', `ทริปจบแล้ว • ทำไป ${done}/${plans.length} กิจกรรม`, body);
    }

    // ---- ระหว่างเที่ยว (วันนี้) / ก่อนเที่ยว (วันแรก) ----
    const day = mode === 'during' ? (plans.some(p => p.day_date === t) || !lastPlan ? t : (plans.map(p => p.day_date).sort().find(d => d >= t) || t)) : s;
    const list = plans.filter(p => p.day_date === day).sort(byTime);
    const done = list.filter(p => p.done).length;
    const now = nowHM();
    let next = mode === 'during' && day === t ? (list.find(p => !p.done && (!p.time_end || hm(p.time_end) > now)) || list.find(p => !p.done)) : list.find(p => !p.done);
    let nextLabel = mode === 'during' ? (day === t ? 'ถัดไป' : shortD(day)) : `วันแรก • อีก ${TBU.daysBetween(t, s)} วัน`;
    if (!next && mode === 'during') {   // วันนี้ทำครบแล้ว → กิจกรรมแรกของวันถัดไป
      const later = plans.filter(p => p.day_date > day && !p.done).sort(byTime)[0];
      if (later) { next = later; nextLabel = later.day_date === addD(day, 1) ? 'พรุ่งนี้' : shortD(later.day_date); }
    }
    let when = '';
    if (next && mode === 'during' && next.day_date === t && next.time_start) {
      const [h, m] = hm(next.time_start).split(':').map(Number), [nh, nm] = now.split(':').map(Number);
      const diff = h * 60 + m - (nh * 60 + nm);
      when = diff > 0 ? (diff >= 60 ? `อีก ${Math.floor(diff / 60)} ชม.${diff % 60 ? ' ' + (diff % 60) + ' นาที' : ''}` : `อีก ${diff} นาที`) : diff > -30 ? 'ตอนนี้' : 'เลยเวลาแล้ว';
    }
    const dayWord = mode === 'during' && day === t ? 'วันนี้' : mode === 'before' ? 'วันแรก' : shortD(day);
    const stay = state.stays.find(x => x.status !== 'option' && x.check_in && x.check_in <= day && addD(x.check_in, x.nights || 1) > day);
    const nightWord = mode === 'during' && day === t ? 'คืนนี้' : 'คืนแรก';
    const loc = next && (next.location || next.activity);
    const nav = mode === 'during' && loc ? `https://www.google.com/maps/dir/?api=1&destination=${encodeURIComponent(loc)}` : '';
    const dots = list.map(p => `<div class="sm-dot ${p.done ? 'done' : ''} ${next && !p.done && p.id === next.id ? 'cur' : ''}" title="${esc(p.activity || '')}"><i></i><span>${esc(hm(p.time_start) || '•')}</span></div>`).join('');
    const allDone = list.length && done === list.length;
    const line = next ? `${nextLabel} ${esc(hm(next.time_start))} ${esc(next.activity || '')} • ${dayWord}ทำแล้ว ${done}/${list.length}` : (allDone ? `${dayWord}ทำครบ ${list.length} กิจกรรมแล้ว` : `${dayWord}ยังไม่มีกิจกรรม`);
    const body = `
      <div class="sm-row">
        ${donut([{ v: list.length ? done / list.length : 0, c: '#22c55e' }], `${done}/${list.length}`, `${dayWord}ทำแล้ว`, 92, 13)}
        <div class="sm-next">
          ${allDone ? `<span class="sm-muted">${dayWord}ทำครบทุกกิจกรรมแล้ว 🎉</span>` : ''}
          ${next ? `<span class="sm-muted">${nextLabel}${when ? ' • ' + when : ''}</span>
          <strong>${esc(hm(next.time_start))} ${esc(next.activity || '')}</strong>
          ${next.location && !/^https?:/i.test(next.location) ? `<span class="sm-muted">📍 ${esc(next.location)}</span>` : ''}
          ${nav ? `<a class="btn btn-primary btn-sm" href="${esc(nav)}" target="_blank" rel="noopener">🧭 นำทาง</a>` : ''}`
          : `<strong>${allDone ? 'ไม่มีกิจกรรมที่เหลือ' : 'ยังไม่มีกิจกรรม'}</strong>`}
        </div>
      </div>
      ${list.length ? `<div class="sm-dots">${dots}</div>` : ''}
      <div class="sm-foot">
        <span>${stay ? `🛏️ ${nightWord}พัก ${esc(stay.name)}` : (e && day < e ? `🛏️ ${nightWord}ยังไม่มีที่พัก` : '')}</span>
        <span>${canMoney && mode === 'during' ? `ใช้ไป${day === t ? 'วันนี้' : ''} ${money(sumSpent(x => x.expense_date === day))}` : ''}</span>
      </div>
      ${ideaBtn}`;
    return card('itinerary', mode === 'during' && day === t ? 'วันนี้' : mode === 'before' ? 'ก่อนเที่ยว' : 'สรุปตาราง', line, body);
  }

  // ---------- ที่พัก ----------
  function staySummary(trip) {
    if (!trip.start_date || !trip.end_date || trip.end_date <= trip.start_date) return '';
    const nights = []; for (let d = trip.start_date; d < trip.end_date; d = addD(d, 1)) nights.push(d);
    const list = state.stays.filter(s => s.status !== 'option' && s.check_in).sort((a, b) => a.check_in.localeCompare(b.check_in));
    const cover = {};
    list.forEach(s => { for (let i = 0; i < (s.nights || 1); i++) { const d = addD(s.check_in, i); if (!cover[d] || cover[d].status === 'searching') cover[d] = s; } });
    const ok = nights.filter(d => cover[d] && cover[d].status !== 'searching');
    const gaps = nights.filter(d => !cover[d] || cover[d].status === 'searching');
    const priced = list.filter(s => s.price != null);
    const total = priced.reduce((a, s) => a + Number(s.price || 0), 0);
    const unpaid = list.filter(s => s.status === 'booked').length;
    const t = today();
    const cells = nights.map(d => {
      const s = cover[d]; const good = s && s.status !== 'searching';
      return `<button type="button" class="sm-night ${good ? 'ok' : 'gap'} ${d === t ? 'now' : ''}" title="${esc(shortD(d))}${s ? ' • ' + esc(s.name) : ' • ยังไม่มีที่พัก'}" onclick="${s ? `window.TripApp.openStay('${s.id}')` : `window.TripApp.openStayModal(null,null,'${d}')`}"><i>${good ? '✓' : '!'}</i><span>${esc(shortD(d))}</span></button>`;
    }).join('');
    const segs = priced.map((s, i) => ({ v: total ? Number(s.price) / total : 0, c: PAL[i % PAL.length] }));
    const leg = [...priced.map((s, i) => ({ n: s.name, v: money(s.price), c: PAL[i % PAL.length] })), ...list.filter(s => s.price == null).map(s => ({ n: s.name, v: 'ยังไม่ใส่', c: 'rgba(var(--accent-rgb),.18)' }))];
    const line = `จองแล้ว ${ok.length}/${nights.length} คืน${gaps.length ? ` • ขาด ${gaps.map(shortD).slice(0, 2).join(', ')}${gaps.length > 2 ? '…' : ''}` : ''}${priced.length ? ` • ${money(total)}` : ''}`;
    const canWrite = !viewer() && !state.offline;
    const body = `
      <div class="sm-nights" style="grid-template-columns:repeat(${Math.min(nights.length, 7)},minmax(0,1fr));">${cells}</div>
      ${list.length ? `<div class="sm-row">${donut(segs, priced.length ? kShort(total) : '–', 'ค่าที่พัก', 104, 15)}${legend(leg.slice(0, 6))}</div>` : ''}
      <div class="sm-foot"><span>${unpaid ? `ยังไม่จ่าย ${unpaid} แห่ง` : list.length ? 'จ่ายครบแล้ว' : ''}</span><span>${priced.length < list.length ? `${list.length - priced.length} แห่งยังไม่ใส่ราคา` : ''}</span></div>
      ${gaps.length && canWrite ? `<button type="button" class="sm-pill warn" onclick="window.TripApp.openStayModal(null,null,'${gaps[0]}')">คืน ${esc(shortD(gaps[0]))} ยังไม่มีที่พัก • เพิ่มที่พัก</button>` : ''}`;
    return card('stays', 'ที่พักทั้งทริป', line, body);
  }

  // ---------- บิล ----------
  function billSummary(trip) {
    const all = state.expenses;
    if (!all.length) return '';
    const canMoney = !window.tbSplitOff() || window.tbCanSeeAllBills();
    const catOf = (id) => state.categories.find(c => c.id === id);
    const mine = all.filter(e => state.user && e.created_by === state.user.id);
    const noImg = all.filter(e => !e.bill_image_url && !window.tbAmountHidden(e)).length;
    const groups = {};
    all.forEach(e => { const k = e.category_id || '_'; (groups[k] = groups[k] || { n: catOf(e.category_id)?.name || 'อื่น ๆ', col: catOf(e.category_id)?.color, amt: 0, cnt: 0 }); groups[k].amt += Number(e.amount_base || 0); groups[k].cnt++; });
    const gl = Object.values(groups).sort((a, b) => canMoney ? b.amt - a.amt : b.cnt - a.cnt).map((g, i) => ({ ...g, c: PAL[i % PAL.length] }));
    if (!canMoney) {
      const myAmt = mine.reduce((a, e) => a + Number(e.amount_base || 0), 0);
      const body = `
        <div class="sm-row">${donut(gl.map(g => ({ v: g.cnt / all.length, c: g.c })), String(all.length), 'บิล')}${legend(gl.slice(0, 6).map(g => ({ n: g.n, v: g.cnt + ' ใบ', c: g.c })))}</div>
        <div class="sm-box"><span>ยอดที่ฉันบันทึก (${mine.length} ใบ)</span><b>${money(myAmt)}</b></div>
        <div class="sm-muted">ปิดระบบหารอยู่ • นับเป็นจำนวนบิล ไม่แสดงยอดรวมของทุกคน</div>`;
      return card('expenses', 'บิลทั้งทริป', `${all.length} บิล • ฉันบันทึก ${mine.length} ใบ`, body);
    }
    const total = all.reduce((a, e) => a + Number(e.amount_base || 0), 0);
    const byDay = {}; all.forEach(e => { if (e.expense_date) byDay[e.expense_date] = (byDay[e.expense_date] || 0) + Number(e.amount_base || 0); });
    let days = Object.keys(byDay).sort();
    if (trip.start_date && trip.end_date) { days = []; for (let d = trip.start_date; d <= trip.end_date; d = addD(d, 1)) days.push(d); Object.keys(byDay).forEach(d => { if (!days.includes(d)) days.push(d); }); days.sort(); }
    days = days.slice(-10);
    const mx = Math.max(1, ...days.map(d => byDay[d] || 0));
    const t = today();
    const bars = days.map(d => `<div class="sm-bar ${d === t ? 'now' : ''}"><span>${byDay[d] ? kShort(byDay[d]) : ''}</span><i style="height:${Math.max(byDay[d] ? 4 : 0, Math.round(56 * (byDay[d] || 0) / mx))}px"></i><em>${esc(shortD(d).split(' ')[0])}</em></div>`).join('');
    const payers = {}; all.forEach(e => { if (e.paid_by) payers[e.paid_by] = (payers[e.paid_by] || 0) + Number(e.amount_base || 0); });
    const pl = Object.entries(payers).map(([id, v]) => ({ m: state.members.find(m => m.id === id), v })).filter(x => x.m).sort((a, b) => b.v - a.v);
    const pm = Math.max(1, ...pl.map(x => x.v));
    const me = state.members.find(m => state.user && m.user_id === state.user.id);
    const myPaid = me ? (payers[me.id] || 0) : 0;
    const splitOn = !window.tbSplitOff();
    const body = `
      <div class="sm-row">${donut(gl.map(g => ({ v: total ? g.amt / total : 0, c: g.c })), kShort(total), '฿ ทั้งทริป')}${legend(gl.slice(0, 6).map(g => ({ n: g.n, v: money(g.amt), c: g.c })))}</div>
      ${days.length > 1 ? `<div class="sm-sub">ใช้ต่อวัน</div><div class="sm-bars">${bars}</div>` : ''}
      ${pl.length ? `<div class="sm-sub">ใครจ่ายไปเท่าไร</div><div class="sm-payers">${pl.map((x, i) => `<div><span>${esc(x.m.name)}</span><div class="sm-track"><i style="width:${Math.round(100 * x.v / pm)}%;background:${x.m.color || PAL[i % PAL.length]}"></i></div><b>${money(x.v)}</b></div>`).join('')}</div>` : ''}
      <div class="sm-foot"><span class="${noImg ? 'warn' : ''}">${noImg ? `ไม่มีรูปใบเสร็จ ${noImg} ใบ` : 'มีรูปใบเสร็จครบ'}</span>${splitOn ? `<a href="#" onclick="event.preventDefault();window.TripApp.setTab('split')">ใครต้องโอนใคร ›</a>` : ''}</div>`;
    return card('expenses', 'ใช้จ่ายทั้งทริป', `${money(total)} • ${all.length} บิล${me ? ` • ฉันจ่าย ${money(myPaid)}` : ''}`, body);
  }

  function inject() {
    if (!isLoggedIn()) return;
    const trip = currentTrip(); if (!trip) return;
    const tab = state.activeTab;
    if (!['itinerary', 'stays', 'expenses'].includes(tab)) return;
    const c = document.getElementById('tab-content'); if (!c) return;
    c.querySelectorAll('.sm-card').forEach(x => x.remove());
    let html = '';
    try { html = tab === 'itinerary' ? itinSummary(trip) : tab === 'stays' ? staySummary(trip) : billSummary(trip); }
    catch (e) { console.warn('summary', e); return; }
    if (!html) return;
    const banner = [...c.children].filter(x => x.matches('.off-banner, .viewer-banner')).pop();
    if (banner) banner.insertAdjacentHTML('afterend', html); else c.insertAdjacentHTML('afterbegin', html);
  }

  TB.after(inject, 40);
  window.tbSummaryInject = inject;
  // หน้าตาราง/บิลบางครั้งวาดใหม่เฉพาะหน้า (ค้นหา กรองหมวด) ไม่ผ่าน renderAll
  ['renderItinerary', 'renderExpenses'].forEach(fn => {
    const prev = window[fn]; if (typeof prev !== 'function') return;
    window[fn] = function () { const r = prev.apply(this, arguments); inject(); return r; };
  });

  window.TripApp = window.TripApp || {};
  window.TripApp.toggleSummary = function (key) {
    const open = !isOpen(key);
    try { localStorage.setItem('tb_sum_' + key, open ? '1' : '0'); } catch (e) {}
    document.querySelectorAll(`.sm-card[data-sum="${key}"]`).forEach(el => {
      el.classList.toggle('open', open);
      const b = el.querySelector('.sm-toggle'); if (b) { b.textContent = open ? 'ย่อ' : 'ขยาย'; b.setAttribute('aria-expanded', String(open)); }
    });
  };
})();
