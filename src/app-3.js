// TripBuddy part 3/4
'use strict';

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

    openModal(`${window.iconHtml('archive')} จัดการทริป &amp; ประวัติย้อนหลัง`, `
      <div style="display:flex;gap:8px;margin-bottom:16px;flex-wrap:wrap;">
        <button class="btn btn-primary" onclick="window.TripApp.openTripModal()">+ สร้างทริปใหม่</button>
        <div style="display:flex;gap:6px;flex:1;min-width:200px;">
          <input class="input" id="join-code-input" placeholder="กรอกรหัสทริปเพื่อเข้าร่วม (เช่น CNX2026)" />
          <button class="btn btn-glass" onclick="window.TripApp.joinByCode()">เข้าร่วม</button>
        </div>
      </div>
      <h4 style="margin-bottom:8px;">ทริปที่กำลังใช้งาน (${active.length})</h4>
      ${renderTripList(active)}
      <h4 style="margin:16px 0 8px;">ประวัติทริปย้อนหลัง (${archived.length})</h4>
      ${renderTripList(archived)}
    `, true);
  }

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
          <label>บันทึกเพิ่มเติม</label>
          <textarea class="input" name="notes" rows="2" placeholder="รายละเอียดทริป...">${esc(t?.notes || '')}</textarea>
        </div>
        ${isNew ? `
          <div class="field form-full">
            <label>เพิ่มสมาชิกเริ่มต้น (คั่นด้วยเครื่องหมายจุลภาค , )</label>
            <input class="input" name="initial_members" placeholder="เช่น มินท์, เจมส์, พลอย" value="${esc(state.profile?.display_name || 'ฉัน')}" />
            <div class="hint">ชื่อแรกจะผูกกับบัญชีของคุณ (เพื่อนที่มีบัญชีให้ Admin เพิ่มเข้าทริป หรือใช้รหัสทริปเข้าร่วม ระบบจะสร้างสมาชิกให้เอง)</div>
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
        notes: fd.get('notes').trim(),
        updated_at: new Date().toISOString()
      };

      if (isNew) {
        payload.code = genCode();
        payload.status = 'active';
        const { data: created, error } = await state.sb.from('trip_trips').insert(payload).select().single();
        if (error) return toast('สร้างทริปไม่สำเร็จ: ' + authErrorText(error));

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
          role: idx === 0 ? 'หัวหน้าทริป' : 'สมาชิก',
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

  function openItineraryModal(itemId = null) {
    const item = itemId ? state.itinerary.find(x => x.id === itemId) : null;
    const trip = currentTrip();
    const defaultDate = item?.day_date || trip?.start_date || new Date().toISOString().slice(0, 10);

    openModal(item ? 'แก้ไขกิจกรรมในตาราง' : 'เพิ่มวัน เวลา สถานที่ และกิจกรรม', `
      <form id="itinerary-form" class="form-grid">
        <div class="field">
          <label>วันที่ *</label>
          <input class="input" type="date" name="day_date" required value="${esc(defaultDate)}" />
        </div>
        <div class="field">
          <label>เวลาเริ่ม - สิ้นสุด</label>
          <div style="display:flex;gap:6px;">
            <input class="input" type="time" name="time_start" value="${esc(item?.time_start || '09:00')}" />
            <input class="input" type="time" name="time_end" value="${esc(item?.time_end || '')}" />
          </div>
        </div>
        <div class="field form-full">
          <label>กิจกรรม *</label>
          <input class="input" name="activity" required value="${esc(item?.activity || '')}" placeholder="เช่น ชมวิวดอยสุเทพ, ทานข้าวซอย" />
        </div>
        <div class="field form-full">
          <label>สถานที่</label>
          <input class="input" name="location" value="${esc(item?.location || '')}" placeholder="เช่น วัดพระธาตุดอยสุเทพ จ.เชียงใหม่" />
        </div>
        <div class="field form-full">
          <label>โน้ตเพิ่มเติม</label>
          <textarea class="input" name="notes" rows="2" placeholder="รายละเอียดเพิ่มเติม...">${esc(item?.notes || '')}</textarea>
        </div>
        <div class="form-full" style="display:flex;justify-content:flex-end;gap:8px;margin-top:8px;">
          <button type="button" class="btn btn-glass" onclick="window.TripApp.closeModal()">ยกเลิก</button>
          <button type="submit" class="btn btn-primary">${item ? 'บันทึกการแก้ไข' : 'เพิ่มกิจกรรม'}</button>
        </div>
      </form>
    `);

    $('#itinerary-form').onsubmit = async (e) => {
      e.preventDefault();
      const fd = new FormData(e.target);
      const payload = {
        trip_id: trip.id,
        day_date: fd.get('day_date'),
        time_start: fd.get('time_start') || '',
        time_end: fd.get('time_end') || '',
        location: fd.get('location').trim(),
        activity: fd.get('activity').trim(),
        notes: fd.get('notes').trim(),
        updated_by: getActor(),
        updated_at: new Date().toISOString()
      };
      if (item) {
        const { data: upd, error } = await state.sb.from('trip_itinerary').update(payload).eq('id', item.id).select('id');
        if (error || !upd?.length) return toast('แก้ไขไม่สำเร็จ: ' + authErrorText(error || 'row-level security'));
        await writeLog('update', 'itinerary', `แก้ไขกิจกรรม "${payload.activity}"`);
      } else {
        const { error } = await state.sb.from('trip_itinerary').insert(payload);
        if (error) return toast('เพิ่มไม่สำเร็จ: ' + authErrorText(error));
        await writeLog('create', 'itinerary', `เพิ่มกิจกรรม "${payload.activity}" (${fmtDate(payload.day_date)})`);
      }
      await loadTripDetails(trip.id);
      closeModal();
      toast('บันทึกตารางเที่ยวแล้ว');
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

    openModal(exp ? 'แก้ไขรายจ่าย &amp; รูปบิล' : 'แนบรูปบิล / บันทึกค่าใช้จ่าย', `
      <form id="expense-form" class="form-grid">
        <div class="field form-full">
          <label>แนบไฟล์รูปบิล (บันทึกรูปแทนการสแกน)</label>
          <div style="display:flex;align-items:center;gap:10px;flex-wrap:wrap;">
            <input type="file" id="bill-file-input" accept="image/*" class="input" style="flex:1;" />
            ${billUrl ? `<button type="button" class="btn btn-danger-soft btn-sm" id="btn-remove-bill">ลบรูปบิล</button>` : ''}
          </div>
          <div id="bill-preview-wrap" style="margin-top:8px;${billUrl ? '' : 'display:none;'}">
            <img id="bill-preview-img" ${imgSrcAttr(billUrl)} style="max-height:160px;border-radius:14px;border:2px solid #fff;box-shadow:0 4px 12px rgba(0,0,0,0.1);" />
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
          <button type="submit" class="btn btn-pink" id="btn-save-exp">${exp ? 'บันทึกการแก้ไข' : 'บันทึกรายจ่าย'}</button>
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
        if (error || !upd?.length) return toast('แก้ไขรายจ่ายไม่สำเร็จ: ' + authErrorText(error || 'row-level security'));
        await writeLog('update', 'expense', `แก้ไขรายจ่าย "${payload.title}" (${fmtMoney(amountBase)})`);
      } else {
        const { error } = await state.sb.from('trip_expenses').insert(payload);
        if (error) return toast('บันทึกรายจ่ายไม่สำเร็จ: ' + authErrorText(error));
        await writeLog('create', 'expense', `บันทึกรายจ่าย "${payload.title}" (${fmtMoney(amountBase)})`);
      }
      await loadTripDetails(trip.id);
      closeModal();
      toast('บันทึกรายจ่ายเรียบร้อย');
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
          <input class="input" name="role" value="${esc(m?.role || 'สมาชิก')}" placeholder="เช่น หัวหน้าทริป, คนขับรถ" />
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
    lines.push(`ยอดรวม ${fmtMoney(totalExpense)} | สมาชิก ${state.members.length} คน`);
    lines.push('');
    lines.push('ยอดแต่ละคน (จ่ายไป / ต้องรับผิดชอบ / คงเหลือ)');
    net.forEach(n => lines.push(`- ${n.member.name}: ${fmtMoney(n.paid)} / ${fmtMoney(n.owed)} / ${n.balance >= 0 ? '+' : ''}${fmtMoney(n.balance)}`));
    lines.push('');
    if (transfers.length) {
      lines.push('ใครต้องโอนให้ใคร');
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
    const html = `<!DOCTYPE html><html lang="th"><head><meta charset="utf-8"><title>สรุปทริป ${esc(trip.name)}</title>
<style>
body{font-family:'Sarabun','Noto Sans Thai',Tahoma,sans-serif;color:#1e293b;margin:24px;font-size:13px}
h1{font-size:22px;margin:0 0 4px}h2{font-size:15px;margin:20px 0 6px;border-bottom:2px solid #6366f1;padding-bottom:3px}
table{border-collapse:collapse;width:100%}th,td{border:1px solid #cbd5e1;padding:5px 7px;text-align:left}th{background:#eef2ff}
td.n,th.n{text-align:right}.muted{color:#64748b}.pos{color:#047857}.neg{color:#dc2626}
@media print{body{margin:10mm}}
</style></head><body>
<h1>${esc(trip.name)} <span class="muted" style="font-size:13px">(${esc(trip.code)})</span></h1>
<div class="muted">${esc(trip.destination || '')} ${trip.start_date ? '• ' + fmtDate(trip.start_date) + ' - ' + fmtDate(trip.end_date) : ''}</div>
<div style="margin-top:6px"><strong>ยอดรวม ${esc(fmtMoney(totalExpense))}</strong> • สมาชิก ${state.members.length} คน • ${rows.length} รายการ</div>
<h2>สรุปยอดแต่ละคน</h2>
<table><tr><th>สมาชิก</th><th class="n">จ่ายไป</th><th class="n">ต้องรับผิดชอบ</th><th class="n">คงเหลือ</th></tr>
${net.map(n => `<tr><td>${esc(n.member.name)}</td><td class="n">${esc(fmtMoney(n.paid))}</td><td class="n">${esc(fmtMoney(n.owed))}</td><td class="n ${n.balance >= 0 ? 'pos' : 'neg'}">${n.balance >= 0 ? '+' : ''}${esc(fmtMoney(n.balance))}</td></tr>`).join('')}
</table>
<h2>ใครต้องโอนให้ใคร</h2>
${transfers.length ? `<table><tr><th>จาก</th><th>ถึง</th><th class="n">จำนวน</th></tr>${transfers.map(t => `<tr><td>${esc(t.from.name)}</td><td>${esc(t.to.name)}</td><td class="n">${esc(fmtMoney(t.amount))}</td></tr>`).join('')}</table>` : '<div class="muted">เคลียร์ยอดครบแล้ว</div>'}
<h2>รายการค่าใช้จ่าย</h2>
<table><tr><th>วันที่</th><th>รายการ</th><th>หมวด</th><th>จ่ายโดย</th><th class="n">จำนวน (${esc(trip.base_currency)})</th></tr>
${rows.map(e => `<tr><td>${esc(fmtDate(e.expense_date))}</td><td>${esc(e.title)}</td><td>${esc(catName(e.category_id))}</td><td>${esc(memName(e.paid_by))}</td><td class="n">${esc(fmtMoney(e.amount_base))}</td></tr>`).join('')}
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
