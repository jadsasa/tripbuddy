-- ทดสอบการซ่อนยอดบิลที่ฐานข้อมูล (รันหลัง migration hide_bill_amounts_server_side) — ยกเลิกทั้งหมดท้ายไฟล์
create or replace function pg_temp.tb_try(q text) returns text language plpgsql as $f$
declare n int; v text;
begin
  execute q into v; get diagnostics n = row_count; return 'ok' || n || coalesce(':' || v, '');
exception when others then return 'err:' || sqlstate;
end $f$;

do $$
declare
  u_owner uuid; u_member uuid; u_viewer uuid; u_out uuid;
  t uuid := gen_random_uuid(); e_m uuid := gen_random_uuid(); e_o uuid := gen_random_uuid(); m_m uuid := gen_random_uuid();
  fails text := ''; total int := 0; r text; chk record;
begin
  select id into u_owner  from auth.users order by created_at offset 0 limit 1;
  select id into u_member from auth.users order by created_at offset 1 limit 1;
  select id into u_viewer from auth.users order by created_at offset 2 limit 1;
  select id into u_out    from auth.users order by created_at offset 3 limit 1;
  insert into public.trip_trips (id, code, name, created_by, split_enabled, bill_visibility) values (t, 'T' || substr(md5(t::text), 1, 7), '__bill_test__', u_owner, false, 'recorder');
  insert into public.trip_memberships (trip_id, user_id, role) values (t, u_owner, 'owner'), (t, u_member, 'member'), (t, u_viewer, 'viewer') on conflict (trip_id, user_id) do update set role = excluded.role;
  insert into public.trip_members (id, trip_id, name, user_id) values (m_m, t, 'M', u_member);
  insert into public.trip_expenses (id, trip_id, title, amount, amount_base, paid_by, created_by, expense_date, bill_image_url) values
    (e_m, t, 'member bill', 100, 100, m_m, u_member, current_date, 'sb:x/m.jpg'), (e_o, t, 'owner bill', 900, 900, m_m, u_owner, current_date, 'sb:x/o.jpg');
  insert into public.trip_logs (trip_id, actor_name, action, entity_type, summary) values (t, 'O', 'create', 'expense', 'เพิ่มบิล owner bill (900 ฿)');
  for chk in select * from (values
    ('member', format('select string_agg(coalesce(x->>''amount'',''null''), '','' order by x->>''title'') from public.trip_expenses_visible(%L) x', t), 'ok1:100,null'),
    ('member', format('select string_agg(coalesce(x->>''bill_image_url'',''null''), '','' order by x->>''title'') from public.trip_expenses_visible(%L) x', t), 'ok1:sb:x/m.jpg,null'),
    ('owner',  format('select string_agg(x->>''amount'', '','' order by x->>''title'') from public.trip_expenses_visible(%L) x', t), 'ok1:100,900'),
    ('viewer', format('select string_agg(coalesce(x->>''amount'',''null''), '','' order by x->>''title'') from public.trip_expenses_visible(%L) x', t), 'ok1:null,null'),
    ('out',    format('select count(*)::text from public.trip_expenses_visible(%L) x', t), 'ok1:0'),
    ('member', format('select amount::text from public.trip_expenses where id=%L', e_o), 'err:42501'),
    ('member', format('select bill_image_url from public.trip_expenses where id=%L', e_o), 'err:42501'),
    ('member', format('select title from public.trip_expenses where id=%L', e_o), 'ok1:owner bill'),
    ('member', format('update public.trip_expenses set title=''m2'', amount=120, amount_base=120 where id=%L returning id::text', e_m), 'ok1:' || e_m),
    ('member', format('insert into public.trip_expenses (trip_id, title, amount, amount_base, paid_by, created_by) values (%L, ''n'', 5, 5, %L, %L) returning ''ins''', t, m_m, u_member), 'ok1:ins'),
    ('member', format('delete from public.trip_expenses where id=%L returning ''del''', e_m), 'ok1:del'),
    ('member', format('select x->>''summary'' from public.trip_logs_visible(%L) x', t), 'ok1:เพิ่มบิล owner bill'),
    ('member', format('select summary from public.trip_logs where trip_id=%L', t), 'err:42501'),
    ('member', format('select action from public.trip_logs where trip_id=%L', t), 'ok1:create'),
    ('member', format('insert into public.trip_logs (trip_id, actor_name, action, entity_type, summary) values (%L, ''M'', ''create'', ''trip'', ''x'') returning ''log''', t), 'ok1:log'),
    ('owner',  format('update public.trip_trips set split_enabled=true where id=%L returning ''on''', t), 'ok1:on'),
    ('viewer', format('select string_agg(x->>''amount'', '','' order by x->>''title'') from public.trip_expenses_visible(%L) x', t), 'ok1:5,900'),
    ('viewer', format('select x->>''summary'' from public.trip_logs_visible(%L) x where x->>''entity_type''=''expense''', t), 'ok1:เพิ่มบิล owner bill (900 ฿)')
  ) v(who, q, expect) loop
    total := total + 1;
    perform set_config('request.jwt.claims', json_build_object('sub', case chk.who when 'owner' then u_owner when 'member' then u_member when 'viewer' then u_viewer else u_out end, 'role', 'authenticated')::text, true);
    set local role authenticated;
    r := pg_temp.tb_try(chk.q);
    reset role;
    if r <> chk.expect then fails := fails || format(E'\n  [%s] %s → %s (ต้องได้ %s)', chk.who, left(chk.q, 80), r, chk.expect); end if;
  end loop;
  if fails = '' then raise exception 'RESULT:PASS %/%', total, total; else raise exception 'RESULT:FAIL %', fails; end if;
end $$;
