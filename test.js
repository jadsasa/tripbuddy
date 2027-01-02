const { JSDOM } = require('jsdom');
const fs = require('fs');
const html = fs.readFileSync('index.html','utf8').replace(/<script[^>]*src="https:[^>]*><\/script>/g,'').replace(/<script src="\.\/(icons|app)\.js"><\/script>/g,'');
const sleep = ms => new Promise(r => setTimeout(r, ms));

async function scenario(name, cfg, fn) {
  const dom = new JSDOM(html, { url: cfg.url || 'https://x.test/', runScripts: 'dangerously', pretendToBeVisual: true });
  const w = dom.window;
  const calls = { rpc: [], ops: [] };
  w.confirm = () => true; w.prompt = () => 'newname';
  w.URL.createObjectURL = () => 'blob:x'; w.URL.revokeObjectURL = () => {};
  let blobs = []; const OB = w.Blob; w.Blob = function (parts, o) { blobs.push(parts.join('')); return new OB(parts, o); };
  const tables = cfg.tables || {};
  function builder(table) {
    const st = { table, op: 'select', filters: {} };
    const b = {};
    ['select','eq','order','limit','in','neq','is','gt'].forEach(m => b[m] = (...a) => { if (m==='select' && st.op!=='select') st.ret=true; if (m==='eq') st.filters[a[0]]=a[1]; return b; });
    b.insert = (p) => { st.op='insert'; st.payload=p; calls.ops.push(st); return b; };
    b.update = (p) => { st.op='update'; st.payload=p; calls.ops.push(st); return b; };
    b.delete = () => { st.op='delete'; calls.ops.push(st); return b; };
    const result = () => {
      if (st.op==='select') { let rows = (tables[table]||[]); for (const [k,v] of Object.entries(st.filters)) if (k!=='trip_id') rows = rows.filter(r=>r[k]===v); return { data: rows, error: null }; }
      if (cfg.denyMutations) return { data: st.ret ? [] : null, error: null };
      if (st.op==='insert' && table==='trip_trips') return { data: [{ id:'T9', name:'x', code:'AB12CD' }], error: null };
      return { data: st.ret ? [{ id:'ok' }] : null, error: null };
    };
    b.maybeSingle = async () => { const r = result(); return { data: (r.data&&r.data[0])||null, error: r.error }; };
    b.single = async () => { const r = result(); return { data: Array.isArray(r.data)?r.data[0]:r.data, error: r.error }; };
    b.then = (res, rej) => Promise.resolve(result()).then(res, rej);
    return b;
  }
  let session = cfg.user ? { user: cfg.user } : null;
  const client = {
    auth: {
      getSession: async () => ({ data: { session } }),
      onAuthStateChange: (cb) => { setTimeout(() => cb('INITIAL_SESSION', session), 30); return { data: { subscription: { unsubscribe(){} } } }; },
      signInWithPassword: async (a) => { calls.signin = (calls.signin||[]).concat([a]); if (cfg.notConfirmed) return { error: { message: 'Email not confirmed', code: 'email_not_confirmed' } }; return { error: null }; },
      resend: async (a) => { calls.resend = a; return { error: null }; },
      signUp: async (a) => { calls.signup = a; return cfg.signUpResult || { data: { user: { identities: [{}] }, session: null }, error: null }; },
      resetPasswordForEmail: async (e, o) => { calls.reset = [e, o]; return { error: null }; },
      updateUser: async (a, o) => { calls.updated = (calls.updated||[]).concat([[a, o]]); return { error: null }; },
      verifyOtp: async (a) => { calls.verify = a; if (cfg.verifyOk === false) return { error: { message: 'Email link is invalid or has expired' } }; session = { user: cfg.verifyUser || { id: 'U1', email: 'a@b.co' } }; return { data: { session }, error: null }; },
      signOut: async () => { session = null; return {}; }
    },
    rpc: async (n, a) => { calls.rpc.push([n, a]); const r = cfg.rpc?.[n]; return r ? (typeof r==='function'? r(a): r) : { data: null, error: null }; },
    from: builder, channel: () => ({ on(){return this;}, subscribe(cb){ cb&&cb('SUBSCRIBED'); return this; } }), removeChannel(){},
    storage: { from: () => ({ upload: async(p)=>{ calls.uploads=(calls.uploads||[]).concat(p); return {error:null}; }, createSignedUrls: async(paths)=>{ calls.signed=(calls.signed||[]).concat(paths); return {data:paths.map(p=>({path:p,signedUrl:'https://signed.test/'+p+'?t=1'})),error:null}; }, createSignedUrl: async(p)=>({data:{signedUrl:'https://signed.test/'+p+'?t=2'}}) }) }
  };
  w.fetch = cfg.fetch || (async()=>({ok:false}));
  w.supabase = { createClient: () => client };
  w.eval(fs.readFileSync('icons.js','utf8'));
  for (const f of ['tb-util.js','tb-theme-boot.js','tb-core.js','tb-render.js','tb-forms.js','tb-api.js','tb-account.js','tb-overview.js','tb-itinerary.js','tb-extras.js','tb-stays.js','tb-theme.js','tb-summary.js']) { const s = w.document.createElement('script'); s.textContent = fs.readFileSync(f,'utf8'); w.document.head.appendChild(s); }
  w.document.dispatchEvent(new w.Event('DOMContentLoaded'));
  await sleep(250);
  let out;
  try { out = await fn(w, calls, blobs); } catch (e) { out = 'EXC ' + e.stack; }
  console.log(`[${name}]`, out); w.close();
}

const me = { id: 'U1', email: 'a@local.tripbuddy.app' };
const trip = { id: 'T1', code: 'ABC123', name: 'ทริป', status: 'active', base_currency: 'THB', created_by: 'U-OWNER' };
const members = [
  { id:'M1', trip_id:'T1', name:'Owner', user_id:'U-OWNER', created_by:'U-OWNER' },
  { id:'M2', trip_id:'T1', name:'Me', user_id:'U1', created_by:'U1' }
];
const expenses = [
  { id:'E1', trip_id:'T1', title:'ของเจ้าของ', amount:100, amount_base:100, currency:'THB', exchange_rate:1, created_by:'U-OWNER', paid_by:'M1', split_members:['M1','M2'], expense_date:'2026-12-01' },
  { id:'E2', trip_id:'T1', title:'ของฉัน', amount:50, amount_base:50, currency:'THB', exchange_rate:1, created_by:'U1', paid_by:'M2', split_members:['M1','M2'], expense_date:'2026-12-02' }
];
const base = (role) => ({ user: me, tables: { profiles:[{ id:'U1', username:'a', display_name:'Aม', role, is_active:true }], trip_trips:[trip], trip_members:members, trip_expenses:expenses, trip_memberships:[{trip_id:'T1',user_id:'U1',role:'member'}] }, rpc: { has_admin:{data:true,error:null}, list_local_users:{ data:[{id:'U1',username:'a',display_name:'Aม',role,is_active:true,trip_count:1,created_at:new Date().toISOString()},{id:'U2',username:'b',display_name:'B',role:'member',is_active:false,trip_count:0,created_at:new Date().toISOString()}], error:null }, admin_user_trips:{data:[{id:'T1',name:'ทริป',code:'ABC123',status:'active',is_member:false}],error:null} } });

(async () => {
  await scenario('member: UI permissions', base('member'), async (w) => {
    w.TripApp.setTab('expenses'); await sleep(50);
    const t = w.document.body.textContent;
    const del = [...w.document.querySelectorAll('[onclick*="deleteExpense"]')].map(b=>b.getAttribute('onclick'));
    w.TripApp.setTab('members'); await sleep(50);
    const memDel = [...w.document.querySelectorAll('[onclick*="deleteMember"]')].length;
    const actor = w.document.querySelector('#active-actor-select');
    return { deleteBtns: del, memberDeleteBtns: memDel, noActorBox: !actor, actorValue: w.eval('getActor()'), pwBtn: !!w.document.querySelector('#btn-change-password'), adminBtnHidden: w.document.querySelector('#btn-admin-users').style.display, tagMine: w.document.body.textContent.includes('บัญชีของฉัน'), exportBtn: t.includes('ส่งออก CSV') };
  });
  await scenario('owner: sees all buttons', { ...base('member'), tables: { ...base('member').tables, trip_trips:[{...trip, created_by:'U1'}] } }, async (w) => {
    w.TripApp.setTab('expenses'); await sleep(50);
    return { deleteBtns: w.document.querySelectorAll('[onclick*="deleteExpense"]').length };
  });
  await scenario('member: delete denied -> toast', { ...base('member'), denyMutations: true }, async (w, calls) => {
    await w.TripApp.deleteExpense('E1'); await sleep(50);
    return [...w.document.querySelectorAll('.toast')].map(x=>x.textContent).slice(-1);
  });
  await scenario('export csv', base('member'), async (w, calls, blobs) => {
    w.TripApp.exportCsv(); await sleep(50);
    const csv = blobs.find(b=>b.includes('บิล'))||''; return { startsBOM: csv.charCodeAt(0)===0xFEFF, lines: csv.split('\r\n').length, hasExpense: csv.includes('ของเจ้าของ'), hasTransfer: csv.includes('ต้องโอน') };
  });
  await scenario('change password', base('member'), async (w, calls) => {
    w.TripApp.openChangePassword(); await sleep(20);
    const f = w.document.querySelector('#pw-form'); f.elements.old.value='oldpass'; f.elements.new1.value='newpass1'; f.elements.new2.value='newpass1';
    f.dispatchEvent(new w.Event('submit', {cancelable:true})); await sleep(50);
    return calls.rpc.filter(c=>c[0]==='change_my_password');
  });
  await scenario('admin panel', base('admin'), async (w, calls) => {
    await w.TripApp.openUserAdmin(); await sleep(50);
    const body = w.document.querySelector('#user-admin-body').textContent;
    await w.TripApp.adminToggleRole('U2'); await w.TripApp.adminToggleActive('U2');
    await w.TripApp.adminManageTrips('U2'); await sleep(50);
    await w.TripApp.adminToggleTrip('U2','T1',true); await sleep(50);
    return { hasInactiveTag: body.includes('ปิดใช้งาน'), hasRoleBtn: body.includes('ตั้งเป็น Admin'), rpcs: calls.rpc.map(c=>c[0]+JSON.stringify(c[1]||{})).filter(x=>/admin_/.test(x)) };
  });
  await scenario('create trip links me', { ...base('member'), tables: { ...base('member').tables, trip_trips: [] } }, async (w, calls) => {
    w.TripApp.openTripModal(); await sleep(20);
    const f = w.document.querySelector('#trip-form'); f.elements.name.value='ทริปใหม่';
    const defMembers = f.elements.initial_members.value; f.elements.initial_members.value = 'Aม, เพื่อน';
    f.dispatchEvent(new w.Event('submit', {cancelable:true})); await sleep(150);
    const mem = calls.ops.find(o=>o.table==='trip_members'&&o.op==='insert');
    return { defMembers, payload: mem && mem.payload.map(p=>({name:p.name,user_id:p.user_id})) };
  });
  await scenario('inactive user rejected', { ...base('member'), tables: { ...base('member').tables, profiles:[{ id:'U1', username:'a', display_name:'A', role:'member', is_active:false }] } }, async (w) => {
    return { toast: [...w.document.querySelectorAll('.toast')].map(x=>x.textContent), loginShown: !!w.document.querySelector('#login-form') };
  });

  const expPriv = [{ ...expenses[1], bill_image_url:'sb:T1/bills/a.jpg' }, expenses[0]];
  const privCfg = { ...base('member'), tables: { ...base('member').tables, trip_expenses: expPriv } };
  await scenario('private bill image -> signed url', privCfg, async (w, calls) => {
    w.TripApp.setTab('expenses'); await sleep(200);
    const im = w.document.querySelector('img.bill-thumb');
    return { src: im && im.getAttribute('src'), signedCalls: calls.signed };
  });
  await scenario('split new UI', base('member'), async (w, calls) => {
    const out = {}; const d = w.document;
    const run = async (name, setup) => {
      w.TripApp.openExpenseModal(); await sleep(20);
      const f = d.querySelector('#expense-form'); f.elements.title.value='t'; f.elements.amount.value='100'; f.elements.amount.dispatchEvent(new w.Event('input'));
      await setup(f);
      const before = calls.ops.length;
      f.dispatchEvent(new w.Event('submit', {cancelable:true})); await sleep(80);
      const op = calls.ops.slice(before).find(o=>o.table==='trip_expenses');
      out[name] = op ? { type: op.payload.split_type, members: op.payload.split_members, amts: op.payload.split_amounts, treat: op.payload.is_treat } : 'blocked:' + [...d.querySelectorAll('.toast')].map(x=>x.textContent).slice(-1);
      w.TripApp.closeModal();
    };
    await run('equal-one', async () => { const cb = d.querySelector('#sp-list input[data-mid="M1"]'); cb.checked=false; cb.dispatchEvent(new w.Event('change')); out.eqFoot = d.querySelector('#sp-foot').textContent.replace(/\s+/g,' ').trim(); });
    await run('equal-none', async () => { d.querySelectorAll('#sp-list input[type=checkbox]').forEach(cb=>{cb.checked=false; cb.dispatchEvent(new w.Event('change'));}); });
    await run('amount', async () => { d.querySelector('.sp-seg [data-m="amount"]').click(); await sleep(5); out.prefill = [...d.querySelectorAll('.sp-amt')].map(i=>i.value); const i=d.querySelectorAll('.sp-amt'); i[0].value='70'; i[0].dispatchEvent(new w.Event('input')); i[1].value='30'; i[1].dispatchEvent(new w.Event('input')); out.amtFoot = d.querySelector('#sp-foot').textContent.replace(/\s+/g,' ').trim(); });
    await run('amount-fill', async () => { d.querySelector('.sp-seg [data-m="amount"]').click(); await sleep(5); const i=d.querySelectorAll('.sp-amt'); i[0].value='60'; i[0].dispatchEvent(new w.Event('input')); i[1].value=''; i[1].dispatchEvent(new w.Event('input')); d.querySelector('#sp-fill').click(); });
    await run('amount-bad', async () => { d.querySelector('.sp-seg [data-m="amount"]').click(); await sleep(5); const i=d.querySelectorAll('.sp-amt'); i[0].value='70'; i[0].dispatchEvent(new w.Event('input')); i[1].value='20'; i[1].dispatchEvent(new w.Event('input')); });
    await run('host', async () => { d.querySelector('.sp-seg [data-m="host"]').click(); out.hostList = d.querySelectorAll('#sp-list .sp-row').length; });
    return out;
  });
  await scenario('exchange rate fetch', { ...base('member'), fetch: async (u)=>({ ok:true, json: async()=>({ rates:{ THB: 0.2234 } }), _u:u }) }, async (w, calls) => {
    w.TripApp.openExpenseModal(); await sleep(20);
    const sel = w.document.querySelector('#exp-currency'); sel.value='JPY'; sel.dispatchEvent(new w.Event('change')); await sleep(80);
    return { rate: w.document.querySelector('#exp-rate').value };
  });
  await scenario('settle confirm + error', { ...base('member'), tables: { ...base('member').tables } }, async (w, calls) => {
    let asked = 0; w.confirm = () => { asked++; return false; };
    await w.TripApp.settleTransfer('M1','M2',50); const noIns = !calls.ops.some(o=>o.table==='trip_settlements');
    w.confirm = () => true; await w.TripApp.settleTransfer('M1','M2',50); await sleep(50);
    return { asked, noInsertWhenDeclined: noIns, inserted: calls.ops.some(o=>o.table==='trip_settlements'&&o.op==='insert') };
  });
  await scenario('summary text + print', base('member'), async (w, calls) => {
    let html=''; w.open = () => ({ document:{ open(){}, write(h){html=h;}, close(){} } });
    w.TripApp.printTripSummary(); 
    let copied=''; Object.defineProperty(w.navigator,'clipboard',{value:{writeText:async(t)=>{copied=t;}}});
    await w.TripApp.copyTripSummary(); await sleep(30);
    return { printHasTable: html.includes('<table>') && html.includes('ของเจ้าของ'), copiedHead: copied.split('\n')[0], copiedHasTransfer: copied.includes('->') };
  });

  const ownerCfg = (extra={}) => { const b = base('member'); return { ...b, tables: { ...b.tables, trip_trips:[{...trip, created_by:'U1'}], trip_memberships:[{trip_id:'T1',user_id:'U1',role:'owner'},{trip_id:'T1',user_id:'U-OWNER',role:'member'},{trip_id:'T1',user_id:'U3',role:'viewer'}], ...(extra.tables||{}) }, rpc: { ...b.rpc, list_pickable_users:{data:[{id:'U5',username:'p',display_name:'พี'}],error:null}, add_users_to_trip:{data:1,error:null}, remove_trip_member:{data:'left',error:null}, ...(extra.rpc||{}) } }; };
  await scenario('v7 owner members tab', ownerCfg({ tables:{ trip_members:[...members, {id:'M3',trip_id:'T1',name:'Gone',user_id:'U3',left_at:'2026-12-10'}] } }), async (w, calls) => {
    w.TripApp.setTab('members'); await sleep(80);
    const d = w.document;
    const r = { removeBtns: d.querySelectorAll('[onclick*="removeMember"]').length, accessSelects: d.querySelectorAll('.access-select').length, transferBtns: d.querySelectorAll('[onclick*="openTransferOwner(\'"]').length, addBtn: !!d.querySelector('[onclick*="openMemberModal()"]'), leftSection: d.body.textContent.includes('ออกจากทริปแล้ว (1)'), leaveBtn: d.querySelectorAll('[onclick*="leaveTripNow"]').length };
    await w.TripApp.removeMember('M1'); await sleep(40);
    r.removeRpc = calls.rpc.filter(c=>c[0]==='remove_trip_member').length;
    return r;
  });
  await scenario('v7 member sees leave, no manage', base('member'), async (w) => {
    w.TripApp.setTab('members'); await sleep(80);
    const d = w.document;
    return { leaveBtn: d.querySelectorAll('[onclick*="leaveTripNow"]').length, removeBtns: d.querySelectorAll('[onclick*="removeMember"]').length, addBtn: !!d.querySelector('[onclick*="openMemberModal()"]') };
  });
  await scenario('v7 viewer read-only', { ...base('member'), tables: { ...base('member').tables, trip_memberships:[{trip_id:'T1',user_id:'U1',role:'viewer'}] } }, async (w) => {
    await sleep(50); const d = w.document;
    w.TripApp.openExpenseModal(); await sleep(20);
    return { bodyClass: d.body.classList.contains('is-viewer'), banner: !!d.querySelector('.viewer-banner'), modalOpen: d.querySelector('#modal-backdrop').classList.contains('open'), toast: [...d.querySelectorAll('.toast')].map(x=>x.textContent).slice(-1) };
  });
  await scenario('v7 expense modal hides left members', ownerCfg({ tables:{ trip_members:[...members, {id:'M3',trip_id:'T1',name:'Gone',user_id:null,left_at:'2026-12-10'}] } }), async (w) => {
    w.TripApp.openExpenseModal(); await sleep(30);
    const txt = w.document.querySelector('#modal-body').textContent;
    const stateKeep = w.eval('state.members.length');
    w.TripApp.closeModal();
    return { hasGone: txt.includes('Gone'), hasOwner: txt.includes('Owner'), stateMembersRestored: stateKeep };
  });
  await scenario('v7 new trip uses picker', ownerCfg(), async (w, calls) => {
    w.TripApp.openTripModal(); await sleep(60);
    const d = w.document;
    const r = { picks: d.querySelectorAll('.trip-pick').length, hiddenType: d.querySelector('input[name="initial_members"]').type };
    d.querySelector('.trip-pick').checked = true;
    d.querySelector('#trip-form input[name="name"]').value = 'ทริปใหม่';
    d.querySelector('#trip-form').dispatchEvent(new w.Event('submit', {cancelable:true})); await sleep(150);
    r.addCall = calls.rpc.filter(c=>c[0]==='add_users_to_trip').map(c=>[c[1].p_user_ids, c[1].p_access]);
    r.guestInserts = calls.ops.filter(o=>o.table==='trip_members'&&o.op==='insert').map(o=>o.payload.length);
    return r;
  });
  await scenario('v7 admin bulk removed', base('admin'), async (w) => {
    w.TripApp.openUserAdmin(); await sleep(120);
    return { bulkBtn: !!w.document.querySelector('[onclick*="adminBulkCreate"]'), overviewBtn: !!w.document.querySelector('[onclick*="adminMembersOverview"]') };
  });

  const today = (()=>{const d=new Date();return d.getFullYear()+'-'+String(d.getMonth()+1).padStart(2,'0')+'-'+String(d.getDate()).padStart(2,'0');})();
  const itin = [
    { id:'I1', trip_id:'T1', day_date: today, time_start:'00:00', time_end:'23:59', activity:'ทำอยู่', location:'วัดภูมินทร์ น่าน', kind:'sight', created_by:'U1', booking_ref:'BK9', link_url:'https://x.test/a', attachments:[{v:'sb:T1/itinerary/a.pdf',name:'ตั๋ว.pdf',type:'pdf'}] },
    { id:'I2', trip_id:'T1', day_date: today, time_start:'23:59', activity:'ทีหลัง', location:'', kind:'food', created_by:'U1' },
    { id:'I3', trip_id:'T1', day_date: today, time_start:'08:00', activity:'ไอเดียร้าน', location:'ร้านข้าวซอย', kind:'food', is_idea:true, created_by:'U1' },
    { id:'I4', trip_id:'T1', day_date: today, time_start:'09:00', activity:'evil', link_url:'javascript:alert(1)', kind:'other', created_by:'U1' }
  ];
  const v9 = (extra={}) => { const b = base('member'); return { ...b, tables: { ...b.tables, trip_trips:[{...trip, created_by:'U1', ...(extra.trip||{})}], trip_itinerary: itin, trip_expenses: extra.expenses || expenses } }; };

  await scenario('v9 itinerary render', v9(), async (w) => {
    w.TripApp.setTab('itinerary'); await sleep(60);
    const d = w.document, c = d.querySelector('#tab-content');
    return { cards: c.querySelectorAll('.it-card').length, ideas: c.querySelectorAll('.it-idea').length, maps: [...c.querySelectorAll('a[href*="google.com/maps"]')].length, refChip: c.textContent.includes('BK9'), att: c.querySelectorAll('[data-att]').length, evilLink: c.innerHTML.includes('javascript:alert'), todayBadge: !!c.querySelector('.it-day-badge.today') };
  });
  await scenario('v9 overview now/next + kpi', v9(), async (w) => {
    w.TripApp.setTab('overview'); await sleep(60);
    const c = w.document.querySelector('#tab-content');
    return { now: c.querySelector('.nn-tag.now')?.parentElement.textContent.trim(), next: c.querySelector('.nn-tag.next')?.parentElement.textContent.trim(), avg: c.textContent.includes('เฉลี่ยต่อคน'), ideasKpi: c.textContent.includes('ไอเดียรอจัด'), balances: c.textContent.includes('ยอดที่ต้องเคลียร์') };
  });
  await scenario('v9 itinerary modal save', v9(), async (w, calls) => {
    const d = w.document; const r = {};
    w.TripApp.openItineraryModal(); await sleep(20);
    let f = d.querySelector('#it9-form');
    f.elements.activity.value='กินข้าว'; f.querySelector('input[value="food"]').checked = true; f.elements.location.value='น่าน'; f.elements.link_url.value='ftp://bad';
    f.dispatchEvent(new w.Event('submit',{cancelable:true})); await sleep(40);
    r.badLinkBlocked = !calls.ops.some(o=>o.table==='trip_itinerary');
    f.elements.link_url.value='https://ok.test'; f.elements.booking_ref.value='R1';
    f.dispatchEvent(new w.Event('submit',{cancelable:true})); await sleep(80);
    const op = calls.ops.find(o=>o.table==='trip_itinerary'&&o.op==='insert'); r.insert = op && { kind: op.payload.kind, link: op.payload.link_url, ref: op.payload.booking_ref, idea: op.payload.is_idea, atts: op.payload.attachments };
    w.TripApp.openItineraryModal(null, true); await sleep(20);
    f = d.querySelector('#it9-form'); f.elements.activity.value='ไอเดีย';
    r.whenHidden = d.querySelector('.it9-when').style.display;
    f.dispatchEvent(new w.Event('submit',{cancelable:true})); await sleep(80);
    const op2 = calls.ops.filter(o=>o.table==='trip_itinerary'&&o.op==='insert')[1]; r.idea = op2 && { idea: op2.payload.is_idea, ts: op2.payload.time_start };
    await w.TripApp.toggleDone('I2'); await sleep(30);
    r.doneUpd = calls.ops.filter(o=>o.table==='trip_itinerary'&&o.op==='update').map(o=>o.payload);
    await w.TripApp.duplicateItinerary('I1'); await sleep(30);
    const dup = calls.ops.filter(o=>o.table==='trip_itinerary'&&o.op==='insert').slice(-1)[0].payload; r.dup = { ref: dup.booking_ref, atts: dup.attachments.length, act: dup.activity };
    w.TripApp.scheduleIdea('I3'); await sleep(20);
    d.querySelector('#mv-form').dispatchEvent(new w.Event('submit',{cancelable:true})); await sleep(60);
    r.sched = calls.ops.filter(o=>o.table==='trip_itinerary'&&o.op==='update').slice(-1)[0].payload.is_idea;
    return r;
  });
  await scenario('v9 treat expense', v9(), async (w, calls) => {
    const d = w.document;
    w.TripApp.openExpenseModal(); await sleep(20);
    const f = d.querySelector('#expense-form'); f.elements.title.value='เลี้ยงข้าว'; f.elements.amount.value='500';
    d.querySelector('.sp-seg [data-m="host"]').click();
    const hidden = d.querySelector('#split-member-checks').closest('.field').style.display;
    f.dispatchEvent(new w.Event('submit',{cancelable:true})); await sleep(80);
    const op = calls.ops.find(o=>o.table==='trip_expenses'&&o.op==='insert');
    return { splitHidden: hidden, isTreat: op?.payload.is_treat, title: op?.payload.title };
  });
  await scenario('v9 balances skip treat', v9({ expenses: [ ...expenses.map(e=>({...e, is_treat: e.id==='E1'})) ] }), async (w) => {
    const r = w.eval('computeBalances()');
    return { total: r.totalExpense, transfers: r.transfers.map(t=>t.from.name+'->'+t.to.name+':'+Math.round(t.amount)) };
  });
  await scenario('v9 split disabled trip', v9({ trip: { split_enabled: false } }), async (w, calls) => {
    const d = w.document; await sleep(40);
    w.TripApp.setTab('overview'); await sleep(40);
    const r = { noSplitClass: d.body.classList.contains('no-split'), balances: d.querySelector('#tab-content').textContent.includes('ยอดที่ต้องเคลียร์') };
    w.TripApp.setTab('split'); await sleep(20); r.tabAfterSplit = w.eval('state.activeTab');
    w.TripApp.openExpenseModal(); await sleep(20);
    const f = d.querySelector('#expense-form'); r.treatBox = !!d.querySelector('#exp-treat'); r.splitHidden = d.querySelector('#split-member-checks').closest('.field').style.display;
    f.elements.title.value='x'; f.elements.amount.value='10'; f.dispatchEvent(new w.Event('submit',{cancelable:true})); await sleep(80);
    r.isTreat = calls.ops.find(o=>o.table==='trip_expenses'&&o.op==='insert')?.payload.is_treat;
    w.TripApp.setTab('expenses'); await sleep(30); r.listTag = d.querySelector('#tab-content').textContent.includes('บันทึกอย่างเดียว');
    return r;
  });
  await scenario('v9 trip modal split toggle', v9(), async (w, calls) => {
    const d = w.document;
    w.TripApp.openTripModal('T1'); await sleep(20);
    d.querySelector('#trip-split-on').checked = false;
    d.querySelector('#trip-form').dispatchEvent(new w.Event('submit',{cancelable:true})); await sleep(80);
    return calls.ops.filter(o=>o.table==='trip_trips'&&o.op==='update').map(o=>o.payload.split_enabled);
  });

  await scenario('v9 startup watchdog', v9(), async (w) => {
    w.document.querySelector('#tab-content').innerHTML = '';
    await sleep(5600);
    return { refilled: w.document.querySelector('#tab-content').textContent.length > 20 };
  });

  const v10 = (extra={}) => { const c = v9(extra); c.tables.trip_checklist = [{id:'C1',trip_id:'T1',title:'เต็นท์',assignee:'M1',done:false,created_by:'U1'},{id:'C2',trip_id:'T1',title:'ที่ชาร์จ',done:true,created_by:'U2'}]; c.rpc = { ...c.rpc, set_trip_share:{data:'a'.repeat(64),error:null}, duplicate_trip:{data:'T9',error:null}, admin_export_all:{data:{trips:[1]},error:null}, get_public_trip:{data:{trip:{name:'ทริปน่าน',destination:'น่าน',start_date:'2026-12-27',end_date:'2026-12-29'},items:[{day_date:'2026-12-27',time_start:'08:00',activity:'วัดภูมินทร์',location:'วัดภูมินทร์',kind:'sight'},{day_date:'2026-12-27',time_start:'12:00',activity:'ข้าวซอย',location:'ร้านข้าวซอย',kind:'food'}]},error:null} }; Object.assign(c, extra.cfg||{}); return c; };
  await scenario('v10 itinerary: route, checklist', v10(), async (w, calls) => {
    w.TripApp.setTab('itinerary'); await sleep(80);
    const d = w.document, r = {};
    r.route = [...d.querySelectorAll('.it-route')].map(a=>decodeURIComponent(a.href).replace(/.*destination=/,''));
    r.wxSlots = d.querySelectorAll('.it-wx[data-day]').length;
    r.ckCard = d.querySelector('#ck-card .ck-c-title')?.textContent; w.TripApp.openChecklist(); await sleep(20);
    r.ckRows = d.querySelectorAll('#ck-full .ck-row').length; r.ckHead = d.querySelector('#ck-full .section-title').textContent;
    d.querySelector('#ck-title').value = 'ถุงนอน';
    await w.TripApp.ckAdd(); await sleep(40);
    r.ins = calls.ops.filter(o=>o.table==='trip_checklist'&&o.op==='insert').map(o=>o.payload);
    await w.TripApp.ckToggle('C1', true); await sleep(30);
    r.upd = calls.ops.filter(o=>o.table==='trip_checklist'&&o.op==='update').map(o=>o.payload);
    w.TripApp.setTab('overview'); await sleep(40);
    r.chip = d.querySelector('.ck-chip')?.textContent;
    r.menu = [...d.querySelectorAll('#ov-menu .tb-menu-item')].map(b=>b.textContent.trim()).slice(0,3);
    return r;
  });
  await scenario('v10 share + duplicate', v10(), async (w, calls) => {
    const d = w.document, r = {};
    w.TripApp.openShareView(); await sleep(20);
    r.hasCreate = !!d.querySelector('#sv-on'); d.querySelector('#sv-on').click(); await sleep(60);
    r.url = d.querySelector('#sv-url')?.value;
    w.TripApp.openDuplicateTrip(); await sleep(20);
    d.querySelector('#dup-form').elements.start.value='2027-03-01';
    d.querySelector('#dup-form').dispatchEvent(new w.Event('submit',{cancelable:true})); await sleep(80);
    r.rpcs = calls.rpc.filter(c=>['set_trip_share','duplicate_trip'].includes(c[0])).map(c=>c[0]+JSON.stringify(c[1]));
    return r;
  });
  await scenario('v10 admin backup', { ...v10(), ...{ } , tables: { ...v10().tables, profiles:[{ id:'U1', username:'a', display_name:'Aม', role:'admin', is_active:true }] } }, async (w, calls, blobs) => {
    await w.TripApp.openUserAdmin(); await sleep(60);
    const btn = !!w.document.querySelector('#btn-backup');
    await w.TripApp.adminBackup(); await sleep(20);
    return { btn, file: blobs.some(b=>b.includes('"trips"')) };
  });
  await scenario('v10 offline queue', v10(), async (w, calls) => {
    const d = w.document, r = {};
    Object.defineProperty(w.navigator, 'onLine', { configurable:true, get: () => false });
    w.dispatchEvent(new w.Event('offline')); await sleep(20);
    r.banner = d.querySelector('.off-banner')?.textContent.slice(0,40);
    w.TripApp.openExpenseModal(); await sleep(20);
    const f = d.querySelector('#expense-form'); f.elements.title.value='ข้าวป่า'; f.elements.amount.value='300'; f.elements.amount.dispatchEvent(new w.Event('input'));
    f.dispatchEvent(new w.Event('submit',{cancelable:true})); await sleep(120);
    r.serverInserts = calls.ops.filter(o=>o.table==='trip_expenses'&&o.op==='insert').length;
    r.queue = JSON.parse(w.localStorage.getItem('tb_offline_queue')||'[]').map(q=>q.payload.title);
    w.TripApp.setTab('expenses'); await sleep(30);
    r.pendingTag = d.querySelector('#tab-content').textContent.includes('รอส่ง');
    r.editPendingBlocked = (w.TripApp.openExpenseModal('pending-x'), [...d.querySelectorAll('.toast')].map(x=>x.textContent).slice(-1)[0]);
    Object.defineProperty(w.navigator, 'onLine', { configurable:true, get: () => true });
    w.dispatchEvent(new w.Event('online')); await sleep(200);
    r.afterSync = { inserts: calls.ops.filter(o=>o.table==='trip_expenses'&&o.op==='insert').map(o=>o.payload.title), queue: JSON.parse(w.localStorage.getItem('tb_offline_queue')||'[]').length };
    return r;
  });
  await scenario('v10 offline startup from snapshot', v10(), async (w) => {
    // บันทึก snapshot จากการโหลดปกติ แล้วจำลองเปิดใหม่ตอนออฟไลน์
    const snap = w.localStorage.getItem('tb_snap_T1');
    return { saved: !!snap, items: snap ? JSON.parse(snap).itinerary.length : 0, checklist: snap ? JSON.parse(snap).checklist.length : 0 };
  });
  await scenario('v10 public view', v10({ cfg: { url: 'https://x.test/?view=' + 'a'.repeat(64), user: null } }), async (w, calls) => {
    await sleep(100);
    const d = w.document;
    return { bodyClass: d.body.classList.contains('public-view'), title: d.querySelector('.ov-hero-title')?.textContent, cards: d.querySelectorAll('.it-card').length, route: !!d.querySelector('.it-route'), rpc: calls.rpc.map(c=>c[0]), noExpense: !d.querySelector('#tab-content').textContent.includes('รายจ่าย') };
  });

  await scenario('v10 offline restore path', v10(), async (w) => {
    Object.defineProperty(w.navigator, 'onLine', { configurable:true, get: () => false });
    w.eval("state.trips=[]; state.members=[]; state.itinerary=[]; state.profile=null; state.session=null;");
    await w.eval('refreshSession()'); await w.eval('loadProfile()'); await w.eval('loadTrips()'); await w.eval("loadTripDetails('T1')"); await sleep(30);
    return { session: w.eval('!!state.session && !!state.session.offline'), trips: w.eval('state.trips.length'), members: w.eval('state.members.length'), plans: w.eval('state.itinerary.length'), profile: w.eval('state.profile && state.profile.username'), content: w.document.querySelector('#tab-content').textContent.includes('ออฟไลน์') };
  });

  await scenario('v10 checklist presets', v10(), async (w, calls) => {
    w.TripApp.setTab('itinerary'); await sleep(60);
    const d = w.document, r = {};
    r.inlinePresetsOnPage = d.querySelectorAll('#tab-content .ck-p').length; w.TripApp.openChecklist(); await sleep(20);
    r.doneToggle = d.querySelector('.ck-done-toggle')?.textContent; r.visibleRows = d.querySelectorAll('#ck-full .ck-row').length;
    w.TripApp.ckOpenPresets(); await sleep(20);
    r.groups = d.querySelectorAll('#modal-body .ck-group').length; r.chips = d.querySelectorAll('#modal-body .ck-p').length;
    r.hasTentChip = [...d.querySelectorAll('#modal-body .ck-p')].some(b=>b.dataset.t==='เต็นท์');
    d.querySelector('#modal-body .ck-p[data-t="ถุงนอน"]').click(); d.querySelector('#modal-body .ck-p[data-t="พาวเวอร์แบงก์"]').click();
    r.btn = d.querySelector('#ckp-add').textContent;
    d.querySelector('#ckp-who').value = 'M2';
    d.querySelector('#ckp-add').click(); await sleep(60);
    const op = calls.ops.find(o=>o.table==='trip_checklist'&&o.op==='insert'); r.inserted = op && op.payload.length; r.who = op && op.payload[0].assignee;
    w.TripApp.openChecklist(); await sleep(20); w.TripApp.ckEditToggle(); await sleep(20); w.TripApp.ckSelectDone(); await sleep(20);
    r.delBtn = d.querySelector('.ck-editbar .btn-danger-soft').textContent;
    await w.TripApp.ckDeleteSelected(); await sleep(40);
    r.del = calls.ops.filter(o=>o.table==='trip_checklist'&&o.op==='delete').length;
    return r;
  });

  const v11 = () => { const c = v10(); c.tables.trip_trips = [{...trip, created_by:'U1', start_date:'2026-12-27', end_date:'2027-01-01'}]; c.tables.trip_stays = [
    {id:'S1',trip_id:'T1',name:'Villa Mahaphrom',kind:'hotel',status:'paid',check_in:'2026-12-27',nights:2,check_in_time:'14:00',check_out_time:'12:00',price:2400,booking_ref:'AG1',phone:'081-234-5678',line_id:'@villa',amenities:['parking','breakfast'],rooms:[{name:'ห้อง 1',members:['M1','M2']}],attachments:[],votes:[],created_by:'U1'},
    {id:'S2',trip_id:'T1',name:'Phukananan',kind:'resort',status:'option',check_in:'2026-12-29',nights:1,votes:['U2','U1'],amenities:[],rooms:[],attachments:[],created_by:'U2'}];
    c.tables.trip_categories = [{id:'K1',trip_id:'T1',name:'ที่พัก'}]; c.rpc = { ...c.rpc, toggle_stay_vote:{data:1,error:null} }; return c; };
  await scenario('v11 stays page', v11(), async (w, calls) => {
    const d = w.document, r = {};
    r.nav = [...d.querySelectorAll('[data-tab="stays"]')].length;
    w.TripApp.setTab('stays'); await sleep(60);
    const c = d.querySelector('#tab-content');
    r.gap = c.querySelector('.st-gap')?.textContent.trim().slice(0,60);
    r.cards = c.querySelectorAll('.st-card').length; r.optCards = c.querySelectorAll('.st-opt').length;
    r.tel = c.querySelector('a[href^="tel:"]')?.getAttribute('href'); r.line = c.querySelector('a[href*="line.me"]')?.getAttribute('href');
    r.rooms = c.querySelector('.st-rooms')?.textContent.trim();
    r.injected = w.eval('state.itinerary.filter(i=>i._stay).map(i=>i.day_date+" "+i.activity)');
    await w.TripApp.stayCycle('S1'); await sleep(30);
    r.cycle = calls.ops.filter(o=>o.table==='trip_stays'&&o.op==='update').map(o=>o.payload.status);
    await w.TripApp.stayVote('S2'); await sleep(30); r.vote = calls.rpc.filter(x=>x[0]==='toggle_stay_vote').length;
    w.TripApp.stayToExpense('S1'); await sleep(30);
    const f = d.querySelector('#expense-form'); r.exp = { title: f.elements.title.value, amount: f.elements.amount.value, cat: f.elements.category_id.value, date: f.elements.expense_date.value };
    w.TripApp.closeModal();
    w.TripApp.setTab('itinerary'); await sleep(40);
    r.itStayBtns = d.querySelectorAll('#tab-content [onclick*="openStay("]').length;
    return r;
  });
  await scenario('v11 stay modal', v11(), async (w, calls) => {
    const d = w.document, r = {};
    w.TripApp.setTab('stays'); await sleep(40);
    w.TripApp.openStayModal(); await sleep(20);
    const f = d.querySelector('#st-form');
    r.defaultDate = f.elements.check_in.value;
    f.elements.name.value = 'Doi Samer Dao';
    d.querySelector('.pick[data-pick="kind"] [data-v="camp"]').click();
    d.querySelector('.pick[data-pick="nights"] [data-v="2"]').click();
    d.querySelector('.pick[data-pick="via"] [data-v="Walk-in"]').click();
    d.querySelector('.pick[data-pick="amen"] [data-v="parking"]').click(); d.querySelector('.pick[data-pick="amen"] [data-v="blanket"]').click();
    d.querySelector('#st-room-all').click();
    r.sum = d.querySelector('#st-sum').textContent;
    f.dispatchEvent(new w.Event('submit',{cancelable:true})); await sleep(80);
    const op = calls.ops.find(o=>o.table==='trip_stays'&&o.op==='insert'); r.payload = op && { kind: op.payload.kind, status: op.payload.status, check_in: op.payload.check_in, nights: op.payload.nights, via: op.payload.booked_via, amen: op.payload.amenities, rooms: op.payload.rooms.map(x=>x.members.length) };
    w.TripApp.openStayModal('S2', 'book'); await sleep(20);
    d.querySelector('#st-form').dispatchEvent(new w.Event('submit',{cancelable:true})); await sleep(80);
    const up = calls.ops.filter(o=>o.table==='trip_stays'&&o.op==='update').slice(-1)[0]; r.book = up && up.payload.status;
    return r;
  });

  await scenario('v12 dedupe', v11(), async (w, calls) => {
    const d = w.document, r = {};
    await sleep(40);
    r.actor = w.eval('getActor()');
    r.fab = !!d.querySelector('.tb-fab'); r.hasTripClass = d.body.classList.contains('has-trip');
    d.querySelector('#btn-share-trip').click(); await sleep(20);
    r.share = [...d.querySelectorAll('.sh-opt .t')].map(x=>x.textContent); r.shareTitle = d.querySelector('#modal-title').textContent; r.btnText = d.querySelector('#btn-share-trip').textContent;
    w.TripApp.closeModal();
    w.TripApp.openTripManager(); await sleep(20);
    r.joinInput = !!d.querySelector('#join-code-input');
    w.TripApp.closeModal();
    w.TripApp.setTab('overview'); await sleep(30);
    r.menu = [...d.querySelectorAll('#ov-menu .tb-menu-item')].map(b=>b.textContent.trim());
    r.ovCatBtn = !!d.querySelector('#tab-content [onclick*="openCategoryManager"]');
    w.TripApp.openExport(); await sleep(10); r.exportOpts = d.querySelectorAll('.sh-opt').length; w.TripApp.closeModal();
    w.TripApp.setTab('expenses'); await sleep(30); r.expCsv = !!d.querySelector('#tab-content [onclick*="exportCsv"]');
    w.TripApp.setTab('itinerary'); await sleep(40);
    r.voteBtns = d.querySelectorAll('.idea-vote').length;
    await w.TripApp.ideaVote('I3'); r.voteRpc = calls.rpc.filter(c=>c[0]==='toggle_idea_vote').length;
    w.TripApp.openItineraryModal(); await sleep(20);
    d.querySelector('#it9-form input[name="kind"][value="stay"]').closest('label').click(); await sleep(80);
    r.afterStayClick = { tab: w.eval('state.activeTab'), stayForm: !!d.querySelector('#st-form') };
    return r;
  });

  // ===== สมัครสมาชิก / ลิงก์เชิญ =====
  const anon = (extra = {}) => ({ user: null, tables: {}, rpc: { has_admin:{data:true,error:null}, get_signup_settings:{data:{signup_enabled:true},error:null}, ...extra.rpc }, url: extra.url, signUpResult: extra.signUpResult });
  const q = (w, s) => w.document.querySelector(s);
  const fill = (w, form, vals) => { for (const [k, v] of Object.entries(vals)) q(w, `${form} [name="${k}"]`).value = v; };
  const submit = async (w, form) => { q(w, form).dispatchEvent(new w.Event('submit', { cancelable: true })); await sleep(60); };

  await scenario('S1 gate + email signup', anon({ rpc: { username_available: { data: true, error: null } } }), async (w, calls) => {
    const r = {};
    r.tabs = [...w.document.querySelectorAll('.auth-tabs button')].map(b => b.textContent);
    r.loginLabel = q(w, '#login-form label').textContent;
    q(w, '.auth-tabs [data-mode="signup"]').click(); await sleep(60);
    r.methods = [...w.document.querySelectorAll('.auth-method button')].map(b => b.textContent);
    fill(w, '#signup-form', { display_name: 'เจษ', username: 'Jad_1', email: 'Jad@Example.com', password: 'secret1', password2: 'secret1' });
    await submit(w, '#signup-form');
    r.signup = calls.signup && { email: calls.signup.email, meta: calls.signup.options.data, redirect: calls.signup.options.emailRedirectTo };
    r.sent = /ยืนยันอีเมล/.test(w.document.querySelector('#tab-content').textContent);
    return r;
  });

  await scenario('S2 username taken + username login', anon({ rpc: { username_available: { data: false, error: null }, login_lookup: (a) => ({ data: a.p_password === 'right1' ? 'real@mail.com' : null, error: null }) } }), async (w, calls) => {
    const r = { selfSignupInCode: /self_signup_local/.test(w.document.documentElement.outerHTML) };
    q(w, '.auth-tabs [data-mode="signup"]').click(); await sleep(60);
    r.noMethodTabs = !q(w, '.auth-method');
    fill(w, '#signup-form', { display_name: 'นิว', username: 'jad', email: 'n@x.co', password: 'secret1', password2: 'secret1' });
    await submit(w, '#signup-form');
    r.blocked = !calls.signup;
    q(w, '.auth-tabs [data-mode="login"]').click(); await sleep(60);
    fill(w, '#login-form', { username: 'Jad', password: 'wrong' }); await submit(w, '#login-form');
    r.wrongNoSignin = !calls.signin;
    fill(w, '#login-form', { username: 'Jad', password: 'right1' }); await submit(w, '#login-form');
    r.lookup = calls.rpc.filter(c => c[0] === 'login_lookup').map(c => c[1].p_username);
    r.signinEmail = calls.signin && calls.signin[0].email;
    return r;
  });

  await scenario('P1 verify page (scanner-safe)', anon({ url: 'https://x.test/?tb_verify=pkce_abcdef0123456789&type=signup' }), async (w, calls) => {
    const r = { page: q(w, '#btn-verify-go')?.textContent, noAutoVerify: !calls.verify };
    q(w, '#btn-verify-go').click(); await sleep(200);
    r.verify = calls.verify; r.urlClean = !w.location.search.includes('tb_verify');
    return r;
  });

  await scenario('P2 verify recovery', { ...anon({ url: 'https://x.test/?tb_verify=pkce_abcdef0123456789&type=recovery' }), verifyUser: { id: 'U1', email: 'a@b.co' }, tables: { profiles: [{ id: 'U1', username: 'a', display_name: 'A', role: 'member', is_active: true }] } }, async (w, calls) => {
    q(w, '#btn-verify-go').click(); await sleep(700);
    return { type: calls.verify && calls.verify.type, recoverModal: !!q(w, '#recover-form') };
  });

  await scenario('P3 verify expired', { ...anon({ url: 'https://x.test/?tb_verify=pkce_abcdef0123456789&type=email_change' }), verifyOk: false }, async (w, calls) => {
    q(w, '#btn-verify-go').click(); await sleep(150);
    return { msg: q(w, '#verify-msg')?.textContent, btn: q(w, '#btn-verify-go')?.textContent };
  });

  await scenario('P4 popup add email (local account)', { ...base('member'), rpc: { ...base('member').rpc, verify_my_password: (a) => ({ data: a.p_password === 'pw1', error: null }) } }, async (w, calls) => {
    await sleep(1000);
    const r = { popup: !!q(w, '#email-form') && /ยังไม่มีอีเมล/.test(q(w, '#modal-body').textContent), later: q(w, '#btn-email-later')?.textContent, menuBtn: q(w, '#btn-my-email')?.textContent, banner: !!q(w, '#tb-email-nudge') };
    fill(w, '#email-form', { email: 'New@Mail.com', pw: 'bad' }); await submit(w, '#email-form');
    r.badNoUpdate = !calls.updated;
    fill(w, '#email-form', { email: 'New@Mail.com', pw: 'pw1' }); await submit(w, '#email-form');
    r.updated = calls.updated && calls.updated[0];
    r.snoozed = w.sessionStorage.getItem('tb_email_prompt_off');
    return r;
  });

  await scenario('P4b popup later', base('member'), async (w) => {
    await sleep(1000);
    q(w, '#btn-email-later').click(); await sleep(30);
    return { closed: !q(w, '#modal-backdrop').classList.contains('open'), snoozed: w.sessionStorage.getItem('tb_email_prompt_off') };
  });

  await scenario('P5 real-email account: no nudge', { ...base('member'), user: { id: 'U1', email: 'a@real.com' } }, async (w) => {
    await sleep(1000); return { popup: !!q(w, '#email-form'), menuBtn: q(w, '#btn-my-email')?.textContent };
  });

  await scenario('P6 invite from account metadata', { ...base('member'), user: { id: 'U1', email: 'a@real.com', user_metadata: { invite_token: 'abcdef0123456789abcdef01' } }, rpc: { ...base('member').rpc, accept_trip_invite: { data: { status: 'joined', trip_id: 'T1' }, error: null } } }, async (w, calls) => {
    return { accepted: calls.rpc.find(c => c[0] === 'accept_trip_invite')?.[1], cleared: calls.updated && calls.updated[0][0] };
  });

  await scenario('P7 admin settings panel (minimal)', { ...base('admin'), rpc: { ...base('admin').rpc, admin_list_quota_requests: { data: [], error: null } } }, async (w, calls) => {
    const d = w.document; const r = { label: d.querySelector('#user-email-label')?.textContent, btn: d.querySelector('#btn-admin-users')?.textContent };
    d.querySelector('#btn-admin-users').click(); await sleep(200);
    const t = d.querySelector('#user-admin-body')?.textContent || '';
    r.noSignupToggle = !d.querySelector('#btn-toggle-signup'); r.noContact = !d.querySelector('#admin-contact-form');
    r.noUserList = !/ผู้ใช้ทั้งหมด/.test(t) && !d.querySelector('[onclick*="adminResetPassword"]');
    r.noListRpc = !calls.rpc.some(c => c[0] === 'list_local_users');
    r.backup = !!d.querySelector('#btn-backup'); r.quotaBox = !!d.querySelector('#quota-req-box');
    return r;
  });
  await scenario('S3 login email + mismatch + forgot', anon(), async (w, calls) => {
    fill(w, '#login-form', { username: 'Jad@Example.com', password: 'x' });
    await submit(w, '#login-form');
    const r = { loginEmail: calls.signin && calls.signin[0].email };
    q(w, '[data-mode="forgot"]').click(); await sleep(60);
    fill(w, '#forgot-form', { email: 'jad@example.com' });
    await submit(w, '#forgot-form');
    r.reset = calls.reset && calls.reset[0]; r.redirect = calls.reset && calls.reset[1].redirectTo;
    return r;
  });

  await scenario('S4 invite banner (logged out)', anon({ url: 'https://x.test/?invite=abcdef0123456789abcdef01', rpc: { username_available: { data: true, error: null }, get_trip_invite: { data: { status: 'ok', trip_name: 'น่าน', inviter: 'Bumbim', access: 'member' }, error: null } } }), async (w, calls) => {
    const t = q(w, '.auth-invite')?.textContent || '';
    const r = { banner: /Bumbim/.test(t) && /น่าน/.test(t), defaultMode: q(w, '.auth-tabs .on')?.textContent };
    fill(w, '#signup-form', { display_name: 'A', username: 'aaa', email: 'a@b.co', password: 'secret1', password2: 'secret1' });
    await submit(w, '#signup-form');
    r.redirect = calls.signup && calls.signup.options.emailRedirectTo; r.invMeta = calls.signup && calls.signup.options.data.invite_token;
    return r;
  });

  await scenario('S5 invite expired banner', anon({ url: 'https://x.test/?invite=abcdef0123456789abcdef01', rpc: { get_trip_invite: { data: { status: 'expired' }, error: null } } }), async (w) => {
    return { bad: q(w, '.auth-invite.bad')?.textContent.includes('หมดอายุ'), stored: w.localStorage.getItem('tripbuddy_invite') };
  });

  await scenario('S6 invite accepted when logged in', { ...base('member'), url: 'https://x.test/?invite=abcdef0123456789abcdef01', rpc: { ...base('member').rpc, accept_trip_invite: { data: { status: 'joined', trip_id: 'T1' }, error: null } } }, async (w, calls) => {
    await sleep(100);
    return { accepted: calls.rpc.filter(c => c[0] === 'accept_trip_invite').map(c => c[1].p_token), url: w.location.search, stored: w.localStorage.getItem('tripbuddy_invite'), trip: w.eval('state.currentTripId') };
  });

  await scenario('S7 owner creates invite', ownerCfg({ rpc: { create_trip_invite: { data: { id: 'I1', token: 'feedface00112233', access: 'viewer', expires_at: '2026-12-27T00:00:00Z' }, error: null } } }), async (w, calls) => {
    const d = w.document;
    d.querySelector('#btn-share-trip').click(); await sleep(20);
    const opts = [...d.querySelectorAll('.sh-opt .t')].map(x => x.textContent);
    d.querySelector('#sh-invite').click(); await sleep(30);
    d.querySelector('#inv-access [data-v="viewer"]').click();
    d.querySelector('#inv-days [data-v="30"]').click();
    d.querySelector('#inv-create').click(); await sleep(60);
    return { opts, rpc: calls.rpc.find(c => c[0] === 'create_trip_invite')?.[1], url: d.querySelector('#inv-url')?.value, line: !!d.querySelector('.inv-actions a[href*="line.me"]') };
  });

  await scenario('S8 signup disabled', anon({ rpc: { get_signup_settings: { data: { signup_enabled: false }, error: null } } }), async (w) => {
    return { tabs: w.document.querySelectorAll('.auth-tabs').length, hint: /ปิดรับสมัคร/.test(q(w, '#login-form').textContent) };
  });

  await scenario('T1 theme panel', base('member'), async (w) => {
    const d = w.document, r = {};
    r.fab = !!d.querySelector('#th-fab');
    d.querySelector('#th-fab').click(); await sleep(20);
    r.open = d.querySelector('#th-panel').classList.contains('open');
    r.presets = d.querySelectorAll('[data-preset]').length; r.cards = d.querySelectorAll('[data-card]').length; r.fonts = d.querySelectorAll('[data-font]').length;
    r.namesOk = w.TBTheme.PRESETS.every(p => p.name.length <= 10);
    d.querySelector('[data-preset="night"]').click(); await sleep(10);
    r.mode = d.documentElement.getAttribute('data-tb-mode'); r.accent = d.documentElement.style.getPropertyValue('--accent-primary');
    d.querySelector('[data-card="brutal"]').click(); d.querySelector('[data-font="Kanit"]').click();
    d.querySelector('[data-seg="fontSize"] [data-v="3"]').click(); d.querySelector('[data-seg="radius"] [data-v="sharp"]').click();
    r.saved = JSON.parse(w.localStorage.getItem('tripbuddy_theme'));
    r.html = { card: d.documentElement.getAttribute('data-tb-card'), fs: d.documentElement.style.fontSize, rad: d.documentElement.style.getPropertyValue('--radius-lg'), font: !!d.getElementById('tb-font-link') };
    const pi = d.querySelector('#th-primary'); pi.value = '#facc15'; pi.dispatchEvent(new w.Event('input', { bubbles: true }));
    r.yellow = { on: d.documentElement.style.getPropertyValue('--on-accent'), theme: w.TBTheme.get().theme };
    d.dispatchEvent(new w.KeyboardEvent('keydown', { key: 'Escape' })); await sleep(10);
    r.closedEsc = !d.querySelector('#th-panel').classList.contains('open');
    d.querySelector('#th-fab').click(); d.querySelector('[data-reset]').click();
    r.afterReset = { saved: w.localStorage.getItem('tripbuddy_theme'), mode: d.documentElement.getAttribute('data-tb-mode'), card: d.documentElement.getAttribute('data-tb-card') };
    d.querySelector('.th-overlay').click(); r.closedOverlay = !d.querySelector('#th-panel').classList.contains('open');
    return r;
  });

  await scenario('T2 theme sync, menu, more, trip color', { ...base('member'), rpc: { ...base('member').rpc, save_my_theme: { data: null, error: null } } }, async (w, calls) => {
    const d = w.document, r = {};
    r.loggedClass = d.body.classList.contains('tb-logged-in');
    r.menuBtn = d.querySelector('#user-pill #btn-theme')?.textContent;
    r.mobileNav = [...d.querySelectorAll('#mobile-nav .mobile-nav-btn')].map(b => b.textContent.trim());
    d.querySelector('#mobile-nav [data-more]').click(); await sleep(20);
    r.more = [...d.querySelectorAll('#modal-body .more-item')].map(b => b.textContent.trim());
    d.querySelector('#modal-body [data-go="members"]').click(); await sleep(30);
    r.tabAfter = w.eval('state.activeTab'); r.moreActive = d.querySelector('#mobile-nav [data-more]').classList.contains('active');
    // ผู้ใช้เปลี่ยนธีม → บันทึกขึ้นบัญชี
    w.TBTheme.set({ card: 'clay' }); await sleep(900);
    r.saved = calls.rpc.filter(c => c[0] === 'save_my_theme').map(c => c[1].p_theme.card);
    // ค่าจากบัญชี → ใช้ แต่ไม่ส่งกลับ
    const n0 = calls.rpc.filter(c => c[0] === 'save_my_theme').length;
    w.TBThemePanel.syncFromProfile({ theme: { card: 'brutal', mode: 'dark', primary: '#22d3ee', secondary: '#e879f9' } }); await sleep(900);
    r.fromAccount = { card: d.documentElement.getAttribute('data-tb-card'), mode: d.documentElement.getAttribute('data-tb-mode'), resent: calls.rpc.filter(c => c[0] === 'save_my_theme').length - n0 };
    // สีประจำทริป
    w.eval("state.trips[0].theme_color = '#dc2626'"); w.TripApp.setTab('overview'); await sleep(20);
    r.tripAccent = w.TBTheme.tripAccent(); r.cached = JSON.parse(w.localStorage.getItem('tripbuddy_trip_colors') || '{}');
    w.TBTheme.set({ tripColor: 'off' }); r.offAccent = d.documentElement.style.getPropertyValue('--accent-primary');
    w.TBTheme.set({ fx: 'lite' }); r.lite = d.documentElement.hasAttribute('data-tb-lite');
    return r;
  });

  await scenario('T3 trip form color', base('owner'), async (w, calls) => {
    const d = w.document;
    w.TripApp.openTripModal ? w.TripApp.openTripModal('T1') : w.eval("openTripModal('T1')"); await sleep(20);
    const n = d.querySelectorAll('#trip-color-picker .trip-color').length;
    d.querySelector('#trip-color-picker [data-color="#0d9488"]').click();
    d.querySelector('#trip-form').dispatchEvent(new w.Event('submit', { cancelable: true })); await sleep(60);
    const up = calls.ops.find(o => o.table === 'trip_trips' && o.op === 'update');
    return { swatches: n, color: up && up.payload.theme_color };
  });

  await scenario('X1 transfer trip leader', ownerCfg({ rpc: { transfer_trip_ownership: { data: null, error: null }, leave_trip: { data: null, error: null } } }), async (w, calls) => {
    w.TripApp.setTab('members'); await sleep(80);
    const d = w.document, r = {};
    r.headerBtn = !!d.querySelector('[onclick="window.TripApp.openTransferOwner()"]');
    r.ownerTag = [...d.querySelectorAll('.tag')].map(t => t.textContent).find(t => t.includes('หัวหน้า'));
    w.TripApp.openTransferOwner(); await sleep(20);
    r.cands = [...d.querySelectorAll('.xfer-item .xfer-name')].map(x => x.textContent);
    r.goDisabled = d.querySelector('#xfer-go').disabled;
    d.querySelector('.xfer-item').click(); d.querySelector('#xfer-leave').checked = true;
    w.confirm = () => true;
    d.querySelector('#xfer-go').click(); await sleep(80);
    r.rpc = calls.rpc.filter(c => ['transfer_trip_ownership', 'leave_trip'].includes(c[0])).map(c => c[0]);
    return r;
  });

  await scenario('Y1 stay strips in itinerary', (() => { const c = v11(); c.tables.trip_stays = [...c.tables.trip_stays,
      {id:'S3',trip_id:'T1',name:'Moncham',kind:'resort',status:'booked',check_in:'2026-12-29',nights:3,check_in_time:'15:00',check_out_time:'11:00',booking_ref:'BK9',amenities:[],rooms:[],attachments:[],votes:[],created_by:'U1'}]; return c; })(), async (w) => {
    w.TripApp.setTab('itinerary'); await sleep(80);
    const d = w.document;
    const days = [...d.querySelectorAll('.it-day')].map(el => ({ day: el.dataset.day, strip: [...el.querySelectorAll('.ss-row')].map(r => r.className.replace('ss-row ', '') + ':' + r.textContent.replace(/\s+/g, ' ').trim().slice(0, 70)), cards: el.querySelectorAll('.it-card').length }));
    const stayCards = d.querySelectorAll('.it-card .it-kind').length && [...d.querySelectorAll('.it-title')].filter(t => /เช็ก/.test(t.textContent)).length;
    return { days, stayCards, injected: w.eval('state.itinerary.filter(i=>i._stay).length') };
  });

  await scenario('Z1 install app + shortcuts', { ...base('member'), url: 'https://x.test/?tab=itinerary&source=app' }, async (w, calls) => {
    const d = w.document, r = {};
    await sleep(60);
    r.tabFromShortcut = w.eval('state.activeTab'); r.urlCleaned = w.location.search;
    r.menuInstall = d.querySelector('#user-pill #btn-install')?.textContent;
    r.topNoEvt = !!d.querySelector('#btn-install-top');
    let prompted = 0;
    w.__tbInstallEvt = { prompt() { prompted++; }, userChoice: Promise.resolve({ outcome: 'accepted' }) };
    w.dispatchEvent(new w.Event('beforeinstallprompt')); w.__tbInstallEvt = { prompt() { prompted++; }, userChoice: Promise.resolve({ outcome: 'accepted' }) }; await sleep(20);
    w.TBInstall.syncTop(); w.TripApp.setTab('overview'); await sleep(30);
    r.topWithEvt = d.querySelector('#btn-install-top')?.textContent; r.noBanner = !d.querySelector('.ins-banner');
    r.beforeShare = d.querySelector('#btn-install-top')?.nextElementSibling?.id;
    d.querySelector('#btn-install-top').click(); await sleep(30);
    r.prompted = prompted; r.evtCleared = w.__tbInstallEvt === null;
    w.TBInstall.install(); await sleep(20);
    r.guideTitle = d.querySelector('#modal-title')?.textContent; r.guideSteps = d.querySelectorAll('.ins-steps li').length;
    d.querySelector('#mobile-nav [data-more]').click(); await sleep(20);
    r.moreInstall = !!d.querySelector('#modal-body [data-go="install"]');
    return r;
  });

  await scenario('Z2 shortcut add expense', { ...base('member'), url: 'https://x.test/?action=expense' }, async (w) => {
    await sleep(400);
    return { modal: w.document.querySelector('#modal-title')?.textContent, url: w.location.search };
  });

  await scenario('Z3 share app', base('viewer'), async (w) => {
    const d = w.document, r = {};
    r.menu = d.querySelector('#user-pill #btn-share-app')?.textContent;
    d.querySelector('#mobile-nav [data-more]').click(); await sleep(20);
    r.more = !!d.querySelector('#modal-body [data-go="shareapp"]');
    d.querySelector('#modal-body [data-go="shareapp"]').click(); await sleep(80);
    r.title = d.querySelector('#modal-title')?.textContent; r.url = d.querySelector('#sa-url')?.value;
    r.line = decodeURIComponent((d.querySelector('.sa-actions a[href*="line.me"]')?.href || '').split('/?')[1] || '').includes('tripbuddy') || d.querySelector('.sa-actions a[href*="line.me"]')?.href.includes(encodeURIComponent(w.location.origin));
    r.copyBtn = !!d.querySelector('#sa-copy'); r.qrBox = !!d.querySelector('#sa-qr');
    return r;
  });

  await scenario('D1 delete my account', { ...base('member'), rpc: { ...base('member').rpc,
      my_account_deletion_preview: { data: { last_admin: false, owner_shared: [], owner_solo: [{ id: 'T9', name: 'ทริปเดี่ยว' }], member_of: [{ id: 'T1', name: 'ทริปเพื่อน' }] }, error: null },
      delete_my_account: { data: { deleted_trips: 1, left_trips: 1 }, error: null } } }, async (w, calls) => {
    const d = w.document, r = {};
    await sleep(1000); w.TripApp.closeModal();
    r.notInMenu = !d.querySelector('#user-pill #btn-delete-account');
    r.menuAcc = d.querySelector('#btn-my-email')?.textContent;
    d.querySelector('#btn-my-email').click(); await sleep(30);
    r.accRows = [...d.querySelectorAll('.acc-k')].map(x => x.textContent);
    r.dangerClosed = !d.querySelector('details.acc-danger').open;
    d.querySelector('#acc-del').click(); await sleep(60);
    r.lists = d.querySelector('.del-list')?.textContent.replace(/\s+/g, ' ').trim().slice(0, 140);
    r.disabled0 = d.querySelector('#del-go').disabled;
    const inp = d.querySelector('#del-confirm'); inp.value = 'ลบบัญชี'; inp.dispatchEvent(new w.Event('input'));
    r.disabled1 = d.querySelector('#del-go').disabled;
    d.querySelector('#del-go').click(); await sleep(60);
    r.rpc = calls.rpc.find(c => c[0] === 'delete_my_account')?.[1];
    return r;
  });
  const qcfg = (q, extra = {}) => { const b = base('admin'); return { ...b, rpc: { ...b.rpc, get_signup_settings: { data: { signup_enabled: true, admin_contact: 'LINE: @jad' }, error: null }, get_my_trip_quota: { data: q, error: null }, expand_my_trip_quota: { data: 40, error: null }, request_trip_quota: { data: 'R1', error: null }, ...extra } }; };
  await scenario('Q1 20th trip -> expand', qcfg({ quota: 20, count: 20, pending: false, self_max: 40 }), async (w, calls) => {
    const d = w.document; await sleep(1000); w.TripApp.closeModal();
    await w.tbTripQuotaCheck(true); await sleep(20);
    const r = { title: d.querySelector('#modal-title').textContent, text: d.querySelector('#modal-body p').textContent, btn: d.querySelector('#quota-expand')?.textContent };
    d.querySelector('#quota-expand').click(); await sleep(30);
    r.expanded = calls.rpc.some(c => c[0] === 'expand_my_trip_quota'); r.closed = !d.querySelector('#modal-backdrop').classList.contains('open');
    return r;
  });
  await scenario('Q2 40 full -> request email', qcfg({ quota: 40, count: 40, pending: false, self_max: 40 }), async (w, calls) => {
    const d = w.document; await sleep(1000); w.TripApp.closeModal();
    await w.TripApp.openTripModal(); await sleep(30);
    const r = { title: d.querySelector('#modal-title').textContent, noForm: !d.querySelector('#trip-form'), noExpand: !d.querySelector('#quota-expand'), btn: d.querySelector('#quota-request')?.textContent };
    d.querySelector('#quota-note').value = 'ทริปลูกค้า';
    d.querySelector('#quota-request').click(); await sleep(40);
    r.requested = calls.rpc.find(c => c[0] === 'request_trip_quota')?.[1];
    r.after = d.querySelector('#modal-title').textContent;
    r.noMailto = !d.querySelector('a[href^="mailto:"]');
    return r;
  });
  await scenario('Q3 pending + admin list', qcfg({ quota: 40, count: 40, pending: true, self_max: 40 }, { admin_list_quota_requests: { data: [{ id: 'R1', username: 'bumbim', display_name: 'บุ๋มบิ๋ม', quota_at: 40, trip_count: 40, note: '', created_at: '2026-12-23T15:00:00Z' }], error: null }, admin_decide_quota_request: { data: null, error: null } }), async (w, calls) => {
    const d = w.document; await sleep(1000); w.TripApp.closeModal();
    await w.TripApp.openTripModal(); await sleep(30);
    const r = { pendingMsg: /รอผู้ดูแลระบบอนุมัติ/.test(d.querySelector('#modal-body').textContent), badge: d.querySelector('#btn-admin-users').textContent };
    w.TripApp.closeModal(); w.TripApp.openUserAdmin(); await sleep(200);
    r.box = d.querySelector('#quota-req-box')?.textContent.replace(/\s+/g, ' ').slice(0, 90);
    d.querySelector('[data-qr="R1"][data-ok="1"]').click(); await sleep(40);
    r.decide = calls.rpc.find(c => c[0] === 'admin_decide_quota_request')?.[1];
    return r;
  });

  await scenario('CK2 done button, undo, dedupe', (() => { const c = v10(); c.tables.trip_checklist = [{id:'C1',trip_id:'T1',title:'ถุงเท้า',done:false,created_by:'U1',created_at:'1'},{id:'C2',trip_id:'T1',title:'ถุงเท้า',done:true,assignee:'M1',created_by:'U1',created_at:'2'},{id:'C3',trip_id:'T1',title:'ยากันยุง',done:false,created_by:'U1',created_at:'3'}]; return c; })(), async (w, calls) => {
    const d = w.document; w.TripApp.setTab('itinerary'); await sleep(60); w.TripApp.openChecklist(); await sleep(30);
    const r = { noCheckbox: !d.querySelector('#ck-full .ck-row input[type=checkbox]'), btns: [...d.querySelectorAll('#ck-full .ck-done-btn')].map(b => b.textContent), hint: !!d.querySelector('.ck-hint'), dup: d.querySelector('.ck-dup')?.textContent.replace(/\s+/g,' ').trim() };
    d.querySelector('#ck-full .ck-done-btn').click(); await sleep(40);
    r.undoBar = d.querySelector('#ck-undo span')?.textContent;
    d.querySelector('#ck-undo button').click(); await sleep(40);
    r.upd = calls.ops.filter(o=>o.table==='trip_checklist'&&o.op==='update').map(o=>o.payload.done);
    d.querySelector('#ck-title').value = ' ยากันยุง '; await w.TripApp.ckAdd(); await sleep(30);
    r.dupBlocked = !calls.ops.some(o=>o.table==='trip_checklist'&&o.op==='insert');
    await w.TripApp.ckMergeDup(); await sleep(40);
    const del = calls.ops.find(o=>o.table==='trip_checklist'&&o.op==='delete'); r.merged = !!del;
    return r;
  });

  await scenario('CK3 inline suggestions', (() => { const c = v10(); c.tables.trip_checklist = []; return c; })(), async (w, calls) => {
    const d = w.document; w.TripApp.setTab('itinerary'); await sleep(60);
    const pre = { compact: !!d.querySelector('#ck-card.ck-compact'), noSugOnPage: !d.querySelector('#tab-content .ck-sug'), sub: d.querySelector('.ck-c-sub')?.textContent };
    d.querySelector('#ck-card').click(); await sleep(40);
    const r = { ...pre, modal: d.querySelector('#modal-title').textContent, sugOpen: !!d.querySelector('.ck-sug-body'), chips: d.querySelectorAll('.ck-sug [data-ck-add]').length, noModalBtn: !d.querySelector('[onclick*="ckOpenPresets"]') };
    d.querySelector('.ck-sug [data-ck-add="ถุงมือ"]').click(); await sleep(40);
    r.ins = calls.ops.filter(o=>o.table==='trip_checklist'&&o.op==='insert').map(o=>o.payload.title);
    d.querySelector('.ck-sug-head').click(); await sleep(30);
    r.collapsed = !d.querySelector('.ck-sug-body');
    return r;
  });

  await scenario('SP1 more sheet split off (owner)', (() => { const b = base('member'); return { ...b, tables: { ...b.tables, trip_trips: [{ ...trip, created_by: 'U1', split_enabled: false }], trip_memberships: [{ trip_id: 'T1', user_id: 'U1', role: 'owner' }] } }; })(), async (w, calls) => {
    const d = w.document; await sleep(1000); w.TripApp.closeModal();
    d.querySelector('#mobile-nav [data-more]').click(); await sleep(30);
    const r = { item: d.querySelector('#modal-body [data-go="split-off"]')?.textContent.trim() };
    w.eval("state.trips[0].split_enabled = false");
    d.querySelector('#modal-body [data-go="split-off"]').click(); await sleep(200);
    r.upd = calls.ops.filter(o => o.table === 'trip_trips' && o.op === 'update').map(o => o.payload);
    return r;
  });
  await scenario('SP2 more sheet split off (member)', (() => { const b = base('member'); return { ...b, tables: { ...b.tables, trip_trips: [{ ...trip, split_enabled: false }] } }; })(), async (w, calls) => {
    const d = w.document; await sleep(1000); w.TripApp.closeModal();
    d.querySelector('#mobile-nav [data-more]').click(); await sleep(30);
    const r = { item: d.querySelector('#modal-body [data-go="split-off"]')?.textContent.trim() };
    d.querySelector('#modal-body [data-go="split-off"]').click(); await sleep(60);
    r.noUpdate = !calls.ops.some(o => o.table === 'trip_trips' && o.op === 'update'); r.tab = w.eval('state.activeTab');
    return r;
  });

  const offCfg = (split) => { const b = base('member'); return { ...b, tables: { ...b.tables, trip_trips: [{ ...trip, split_enabled: split }],
    trip_expenses: [{ id: 'E1', trip_id: 'T1', title: 'ข้าวเย็น', amount: 500, amount_base: 500, currency: 'THB', exchange_rate: 1, paid_by: 'M1', created_by: 'U1', expense_date: '2026-12-27', bill_image_url: 'trip-assets/T1/a.jpg' },
                    { id: 'E2', trip_id: 'T1', title: 'ค่าน้ำมัน', amount: 1200, amount_base: 1200, currency: 'THB', exchange_rate: 1, paid_by: 'M2', created_by: 'U2', expense_date: '2026-12-27', bill_image_url: 'trip-assets/T1/b.jpg' }],
    trip_logs: [{ id: 'L1', trip_id: 'T1', action: 'create', entity_type: 'expense', summary: 'บันทึกรายจ่าย "ค่าน้ำมัน" (1,200 ฿)', actor_name: 'B', created_at: '2026-12-27T10:00:00Z' }] } }; };
  await scenario('H1 split off: hide others amounts', offCfg(false), async (w, calls) => {
    const d = w.document; await sleep(1000); w.TripApp.closeModal(); w.TripApp.setTab('overview'); await sleep(40);
    const ov = d.getElementById('tab-content').textContent;
    const r = { ovNoTotal: !/ใช้จ่ายรวม/.test(ov), ovNoCat: !/ตามหมวดหมู่/.test(ov), ovStays: /ที่พัก/.test(ov), ovNoBillBtn: !d.querySelector('.ov-hero [onclick*="openExpenseModal"]'), feedNoAmt: !/1,200/.test(ov) };
    w.TripApp.setTab('expenses'); await sleep(40);
    const ex = d.getElementById('tab-content');
    r.hiddenRows = ex.querySelectorAll('.amt-hidden').length; r.mineShown = /500/.test(ex.textContent); r.otherNotShown = !/1,200/.test(ex.textContent);
    r.thumbs = ex.querySelectorAll('.bill-thumb').length; r.total = (ex.textContent.match(/ยอดที่ฉันบันทึก\s*[\d,]+/) || [''])[0];
    await w.TripApp.openExpenseModal('E2'); await sleep(20); r.noModal = !d.querySelector('#expense-form');
    r.summary = w.eval('buildSummaryText()').includes('฿') ? 'HAS_MONEY' : 'ok';
    return r;
  });
  await scenario('H2 split on: unchanged', offCfg(true), async (w) => {
    const d = w.document; await sleep(1000); w.TripApp.closeModal(); w.TripApp.setTab('expenses'); await sleep(40);
    const ex = d.getElementById('tab-content');
    return { hidden: ex.querySelectorAll('.amt-hidden').length, both: /500/.test(ex.textContent) && /1,200/.test(ex.textContent) };
  });
  await scenario('H3 leader sees all + settings', (() => { const c = offCfg(false); c.tables.trip_trips = [{ ...trip, split_enabled: false, created_by: 'U1' }]; c.tables.trip_memberships = [{ trip_id: 'T1', user_id: 'U1', role: 'owner' }]; return c; })(), async (w, calls) => {
    const d = w.document; await sleep(1000); w.TripApp.closeModal(); w.TripApp.setTab('expenses'); await sleep(40);
    const ex = d.getElementById('tab-content');
    const r = { hidden: ex.querySelectorAll('.amt-hidden').length, both: /1,200/.test(ex.textContent), thumbs: ex.querySelectorAll('.bill-thumb').length, note: ex.querySelector('.amt-note')?.textContent.trim().slice(0, 60) };
    w.TripApp.openBillVisibility(); await sleep(30);
    r.people = [...d.querySelectorAll('#bv-people input')].map(i => i.value);
    const cb = d.querySelector('#bv-people input'); if (cb) cb.checked = true;
    d.querySelector('#bv-save').click(); await sleep(60);
    r.upd = calls.ops.filter(o => o.table === 'trip_trips' && o.op === 'update').map(o => o.payload);
    return r;
  });
  await scenario('H4 viewer chosen by leader sees all', (() => { const c = offCfg(false); c.tables.trip_trips = [{ ...trip, split_enabled: false, bill_viewers: ['U1'] }]; return c; })(), async (w) => {
    const d = w.document; await sleep(1000); w.TripApp.closeModal(); w.TripApp.setTab('expenses'); await sleep(40);
    const ex = d.getElementById('tab-content');
    return { hidden: ex.querySelectorAll('.amt-hidden').length, both: /1,200/.test(ex.textContent), note: ex.querySelector('.amt-note')?.textContent.trim().slice(0, 70) };
  });

  await scenario('F1 fab context', base('member'), async (w) => {
    const d = w.document; await sleep(1000); w.TripApp.closeModal(); const fab = d.querySelector('.tb-fab'); const r = {};
    for (const t of ['overview', 'itinerary', 'expenses', 'stays', 'members']) { w.TripApp.setTab(t); await sleep(30); r[t] = fab.title; }
    w.TripApp.setTab('overview'); await sleep(20); fab.click(); await sleep(30);
    r.chooser = [...d.querySelectorAll('#modal-body [data-add]')].map(b => b.textContent.trim().slice(0, 12));
    d.querySelector('#modal-body [data-add="2"]').click(); await sleep(80); r.openedCk = !!d.querySelector('#ck-full');
    return r;
  });

  await scenario('D2 delete blocked (owner shared)', { ...base('owner'), rpc: { ...base('owner').rpc,
      my_account_deletion_preview: { data: { last_admin: false, owner_shared: [{ id: 'T1', name: 'ทริปน่าน' }], owner_solo: [], member_of: [] }, error: null } } }, async (w) => {
    await w.TripApp.openDeleteAccount(); await sleep(20);
    const d = w.document;
    return { warn: d.querySelector('.del-warn')?.textContent.includes('ทริปน่าน'), noGo: !d.querySelector('#del-go') };
  });
  await scenario('LG1 history 20 + more', (() => { const b = base('member'); const logs = Array.from({ length: 45 }, (_, i) => ({ id: 'LG' + i, trip_id: 'T1', action: 'update', entity_type: i % 3 ? 'trip' : 'expense', summary: 'ทดสอบ ' + i, actor_name: 'B', created_at: new Date(Date.UTC(2026, 11, 25, 12, 0, 0) - i * 60000).toISOString() })); return { ...b, tables: { ...b.tables, trip_logs: logs } }; })(), async (w) => {
    const d = w.document; await sleep(1000); w.TripApp.closeModal(); w.TripApp.setTab('history'); await sleep(40);
    const rows = () => d.querySelectorAll('#tab-content .list-row').length;
    const btn = () => d.getElementById('btn-log-more');
    const r = { a: rows(), btnA: btn()?.textContent.trim() };
    await w.TripApp.moreLogs(); await sleep(20); r.b = rows(); r.btnB = btn()?.textContent.trim();
    await w.TripApp.moreLogs(); await sleep(20); r.c = rows(); r.btnC = !!btn();
    w.TripApp.setLogFilter('expense'); await sleep(20); r.f = rows(); r.btnF = !!btn();
    return r;
  });
  await scenario('P8 login unconfirmed -> resend', { ...anon({ rpc: { login_lookup: { data: 'zoom@hot.co', error: null } } }), notConfirmed: true }, async (w, calls) => {
    const d = w.document; await sleep(300);
    const f = d.querySelector('form#login-form') || d.querySelector('#tab-content form');
    f.querySelector('[name=username]').value = 'tin-tin18'; f.querySelector('[name=password]').value = 'secret1';
    f.dispatchEvent(new w.Event('submit', { cancelable: true, bubbles: true })); await sleep(200);
    const r = { modal: d.querySelector('#modal-title')?.textContent, masked: d.querySelector('#modal-body')?.textContent.includes('zo•••@hot.co') };
    q(w, '#btn-resend-confirm').click(); await sleep(100);
    r.resend = calls.resend; r.msg = q(w, '#resend-msg')?.textContent;
    return r;
  });
  await scenario('RP1 per-room price', v11(), async (w, calls) => {
    const d = w.document; await sleep(600); w.TripApp.closeModal(); w.TripApp.setTab('stays'); await sleep(60);
    w.TripApp.openStayModal('S1'); await sleep(60);
    const r = { before: d.querySelector('#st-form [name=price]').value };
    q(w, '#st-room-add').click(); await sleep(20);
    const ins = d.querySelectorAll('[data-rprice]'); r.inputs = ins.length;
    ins[0].value = '1290'; ins[0].dispatchEvent(new w.Event('input')); ins[1].value = '990'; ins[1].dispatchEvent(new w.Event('input'));
    r.total = d.querySelector('#st-form [name=price]').value; r.ro = d.querySelector('#st-form [name=price]').readOnly; r.hint = d.querySelector('#st-price-hint').textContent;
    d.querySelector('#st-form').dispatchEvent(new w.Event('submit', { cancelable: true })); await sleep(100);
    const up = calls.ops.filter(o => o.table === 'trip_stays' && o.op === 'update').slice(-1)[0];
    r.saved = up && { price: up.payload.price, rooms: up.payload.rooms.map(x => x.price) };
    await sleep(100); r.chip = [...d.querySelectorAll('#tab-content .st-card')][0]?.querySelector('.st-chips')?.textContent.replace(/\s+/g, ' ').slice(0, 80);
    return r;
  });
  await scenario('SM1 summary cards', v11(), async (w, calls) => {
    const d = w.document; await sleep(600); w.TripApp.closeModal(); const r = {};
    for (const t of ['itinerary', 'stays', 'expenses']) { w.TripApp.setTab(t); await sleep(40); const c = d.querySelector('#tab-content .sm-card'); r[t] = c ? c.querySelector('.sm-line').textContent.trim().slice(0, 70) : null; }
    w.TripApp.setExpenseSearch && w.TripApp.setExpenseSearch('x'); await sleep(40); r.afterSearch = !!d.querySelector('#tab-content .sm-card');
    w.TripApp.toggleSummary('expenses'); r.closed = !d.querySelector('.sm-card').classList.contains('open');
    return r;
  });
  await scenario('SM2 summary split off, not owner', (() => { const c = v11(); c.tables.trip_trips = [{ ...c.tables.trip_trips[0], created_by: 'U9', split_enabled: false }]; return c; })(), async (w) => {
    const d = w.document; await sleep(600); w.TripApp.closeModal(); w.TripApp.setTab('expenses'); await sleep(40);
    const c = d.querySelector('#tab-content .sm-card'); return { line: c && c.querySelector('.sm-line').textContent.trim(), hasBaht: c ? /ใช้จ่ายทั้งทริป/.test(c.textContent) : null, box: c && c.querySelector('.sm-box')?.textContent.trim() };
  });
  await scenario('FC1 renderAll keeps focus + scroll', v11(), async (w) => {
    const d = w.document; await sleep(600); w.TripApp.closeModal(); w.TripApp.setTab('expenses'); await sleep(40);
    const inp = d.getElementById('exp-search'); inp.focus(); inp.value = 'ab'; inp.setSelectionRange(2, 2);
    w.renderAll(); await sleep(20);
    const a = d.activeElement; return { sameField: a && a.id === 'exp-search', caret: a && a.selectionStart };
  });
  await scenario('AH1 server-hidden amounts via rpc', (() => { const c = v11(); const ex = c.tables.trip_expenses; c.rpc = { ...(c.rpc || {}), trip_expenses_visible: { data: ex.map((e, i) => i === 0 ? { ...e, amount: null, amount_base: null, bill_image_url: null, amount_hidden: true } : { ...e, amount_hidden: false }), error: null }, trip_logs_visible: { data: [], error: null } }; return c; })(), async (w, calls) => {
    const d = w.document; await sleep(600); w.TripApp.closeModal(); w.TripApp.setTab('expenses'); await sleep(40);
    const txt = d.getElementById('tab-content').textContent;
    return { usedRpc: calls.rpc.some(x => x[0] === 'trip_expenses_visible'), hiddenShown: /ซ่อน/.test(txt), nan: /NaN/.test(txt) };
  });
})();
