const { JSDOM } = require('jsdom');
const fs = require('fs');
const html = fs.readFileSync('index.html','utf8').replace(/<script[^>]*src="https:[^>]*><\/script>/g,'').replace(/<script src="\.\/(icons|app)\.js"><\/script>/g,'');
const sleep = ms => new Promise(r => setTimeout(r, ms));

async function scenario(name, cfg, fn) {
  const dom = new JSDOM(html, { url: 'https://x.test/', runScripts: 'dangerously', pretendToBeVisual: true });
  const w = dom.window;
  const calls = { rpc: [], ops: [] };
  w.confirm = () => true; w.prompt = () => 'newname';
  w.URL.createObjectURL = () => 'blob:x'; w.URL.revokeObjectURL = () => {};
  let blobs = []; const OB = w.Blob; w.Blob = function (parts, o) { blobs.push(parts.join('')); return new OB(parts, o); };
  const tables = cfg.tables || {};
  function builder(table) {
    const st = { table, op: 'select', filters: {} };
    const b = {};
    ['select','eq','order','limit','in','neq'].forEach(m => b[m] = (...a) => { if (m==='select' && st.op!=='select') st.ret=true; if (m==='eq') st.filters[a[0]]=a[1]; return b; });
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
      onAuthStateChange: () => ({ data: { subscription: { unsubscribe(){} } } }),
      signInWithPassword: async () => ({ error: null }),
      signOut: async () => { session = null; return {}; }
    },
    rpc: async (n, a) => { calls.rpc.push([n, a]); const r = cfg.rpc?.[n]; return r ? (typeof r==='function'? r(a): r) : { data: null, error: null }; },
    from: builder, channel: () => ({ on(){return this;}, subscribe(cb){ cb&&cb('SUBSCRIBED'); return this; } }), removeChannel(){},
    storage: { from: () => ({ upload: async(p)=>{ calls.uploads=(calls.uploads||[]).concat(p); return {error:null}; }, createSignedUrls: async(paths)=>{ calls.signed=(calls.signed||[]).concat(paths); return {data:paths.map(p=>({path:p,signedUrl:'https://signed.test/'+p+'?t=1'})),error:null}; }, createSignedUrl: async(p)=>({data:{signedUrl:'https://signed.test/'+p+'?t=2'}}) }) }
  };
  w.fetch = cfg.fetch || (async()=>({ok:false}));
  w.supabase = { createClient: () => client };
  w.eval(fs.readFileSync('icons.js','utf8'));
  for (const f of ['app-1.js','app-2.js','app-3.js','app-4.js']) { const s = w.document.createElement('script'); s.textContent = fs.readFileSync(f,'utf8'); w.document.head.appendChild(s); }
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
    return { deleteBtns: del, memberDeleteBtns: memDel, actorDisabled: actor.disabled, actorValue: actor.value, pwBtn: !!w.document.querySelector('#btn-change-password'), adminBtnHidden: w.document.querySelector('#btn-admin-users').style.display, tagMine: w.document.body.textContent.includes('บัญชีของฉัน'), exportBtn: t.includes('ส่งออก CSV') };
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
    const csv = blobs.find(b=>b.includes('รายจ่าย'))||''; return { startsBOM: csv.charCodeAt(0)===0xFEFF, lines: csv.split('\r\n').length, hasExpense: csv.includes('ของเจ้าของ'), hasTransfer: csv.includes('ต้องโอน') };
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
    return { toast: [...w.document.querySelectorAll('.toast')].map(x=>x.textContent), loginShown: w.document.body.textContent.includes('เข้าสู่ระบบ TripBuddy') };
  });

  const expPriv = [{ ...expenses[1], bill_image_url:'sb:T1/bills/a.jpg' }, expenses[0]];
  const privCfg = { ...base('member'), tables: { ...base('member').tables, trip_expenses: expPriv } };
  await scenario('private bill image -> signed url', privCfg, async (w, calls) => {
    w.TripApp.setTab('expenses'); await sleep(200);
    const im = w.document.querySelector('img.bill-thumb');
    return { src: im && im.getAttribute('src'), signedCalls: calls.signed };
  });
  await scenario('split shares + amount', base('member'), async (w, calls) => {
    const out = {};
    for (const mode of ['shares','amount','amount-bad']) {
      w.TripApp.openExpenseModal(); await sleep(20);
      const f = w.document.querySelector('#expense-form');
      f.elements.title.value='t'; f.elements.amount.value='100';
      const sel = w.document.querySelector('#split-mode'); sel.value = mode.startsWith('amount')?'amount':'shares'; sel.dispatchEvent(new w.Event('change'));
      const ins = w.document.querySelectorAll('#split-custom input');
      if (mode==='shares') { ins[0].value='2'; ins[1].value='1'; }
      else if (mode==='amount') { ins[0].value='70'; ins[1].value='30'; }
      else { ins[0].value='70'; ins[1].value='20'; }
      const before = calls.ops.length;
      f.dispatchEvent(new w.Event('submit', {cancelable:true})); await sleep(80);
      const op = calls.ops.slice(before).find(o=>o.table==='trip_expenses');
      out[mode] = op ? { type: op.payload.split_type, amts: op.payload.split_amounts } : 'blocked:' + [...w.document.querySelectorAll('.toast')].map(x=>x.textContent).slice(-1);
      w.TripApp.closeModal();
    }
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
})();
