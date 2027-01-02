-- ชุดทดสอบสิทธิ์กับฐานข้อมูลจริง: สร้างทริปทดสอบในธุรกรรม ทดสอบทุกบทบาท แล้วยกเลิกทั้งหมด (ไม่มีข้อมูลค้าง)
-- วิธีรัน: รันทั้งไฟล์ใน SQL editor / MCP execute_sql
--   ผลลัพธ์อยู่ในข้อความ error "RESULT:PASS n/n" หรือ "RESULT:FAIL ..." (ตั้งใจให้ error เพื่อ rollback)
-- บัญชีที่ใช้: ผู้ใช้ 4 คนแรกในระบบ (เจ้าของ / สมาชิก / ดูอย่างเดียว / คนนอก) — ไม่แตะข้อมูลของพวกเขา

create or replace function pg_temp.tb_try(q text) returns text language plpgsql as $f$
declare n int;
begin
  execute q; get diagnostics n = row_count; return 'ok' || n;
exception when others then return 'err:' || sqlstate;
end $f$;

do $$
declare
  u_owner uuid; u_member uuid; u_viewer uuid; u_out uuid;
  t uuid := gen_random_uuid(); it_owner uuid := gen_random_uuid(); it_member uuid := gen_random_uuid();
  ex_member uuid := gen_random_uuid(); m_owner uuid := gen_random_uuid(); m_member uuid := gen_random_uuid();
  fails text := ''; total int := 0; r text;
  chk record;
begin
  select id into u_owner  from auth.users order by created_at offset 0 limit 1;
  select id into u_member from auth.users order by created_at offset 1 limit 1;
  select id into u_viewer from auth.users order by created_at offset 2 limit 1;
  select id into u_out    from auth.users order by created_at offset 3 limit 1;

  -- fixture (ทำในฐานะ postgres)
  insert into public.trip_trips (id, code, name, created_by, start_date, end_date) values (t, 'T' || substr(md5(t::text), 1, 7), '__perm_test__', u_owner, current_date, current_date + 2);
  insert into public.trip_memberships (trip_id, user_id, role) values (t, u_owner, 'owner'), (t, u_member, 'member'), (t, u_viewer, 'viewer')
    on conflict (trip_id, user_id) do update set role = excluded.role;
  insert into public.trip_members (id, trip_id, name, user_id) values (m_owner, t, 'O', u_owner), (m_member, t, 'M', u_member);
  insert into public.trip_itinerary (id, trip_id, day_date, activity, created_by) values (it_owner, t, current_date, 'owner act', u_owner), (it_member, t, current_date, 'member act', u_member);
  insert into public.trip_expenses (id, trip_id, title, amount, amount_base, paid_by, created_by, expense_date) values (ex_member, t, 'member bill', 100, 100, m_member, u_member, current_date);

  -- ตารางกรณีทดสอบ: (ใคร, คำสั่ง, ผลที่ต้องได้)   okN = สำเร็จ N แถว, err = ถูกปฏิเสธ
  for chk in
    select * from (values
      -- อ่าน
      ('owner',  format('select 1 from public.trip_trips where id=%L', t), 'ok1'),
      ('viewer', format('select 1 from public.trip_trips where id=%L', t), 'ok1'),
      ('out',    format('select 1 from public.trip_trips where id=%L', t), 'ok0'),
      ('out',    format('select 1 from public.trip_expenses where trip_id=%L', t), 'ok0'),
      -- ตาราง: ทุกคอลัมน์ที่แอปแก้ต้องแก้ได้
      ('member', format('update public.trip_itinerary set done=true, kind=''food'', link_url=''https://example.com'', booking_ref=''b'', attachments=''[]'', is_idea=false, activity=''a'', notes=''n'', location=''l'' where id=%L', it_owner), 'ok1'),
      ('viewer', format('update public.trip_itinerary set done=true where id=%L', it_owner), 'ok0'),
      ('member', format('update public.trip_itinerary set created_by=%L where id=%L', u_member, it_owner), 'err:42501'),
      ('member', format('delete from public.trip_itinerary where id=%L', it_owner), 'ok0'),
      ('member', format('delete from public.trip_itinerary where id=%L', it_member), 'ok1'),
      ('owner',  format('delete from public.trip_itinerary where id=%L', it_owner), 'ok1'),
      ('viewer', format('insert into public.trip_itinerary (trip_id, day_date, activity, created_by) values (%L, current_date, ''v'', %L)', t, u_viewer), 'err:42501'),
      ('member', format('insert into public.trip_itinerary (trip_id, day_date, activity, created_by) values (%L, current_date, ''m'', %L)', t, u_owner), 'err:42501'),
      -- บิล
      ('member', format('update public.trip_expenses set is_treat=true, title=''t'', amount=120, amount_base=120 where id=%L', ex_member), 'ok1'),
      ('viewer', format('update public.trip_expenses set title=''v'' where id=%L', ex_member), 'ok0'),
      ('member', format('update public.trip_expenses set created_by=%L where id=%L', u_owner, ex_member), 'err:42501'),
      -- ตั้งค่าทริป: หัวหน้าเท่านั้น
      ('owner',  format('update public.trip_trips set split_enabled=false, bill_visibility=''recorder'' where id=%L', t), 'ok1'),
      ('member', format('update public.trip_trips set name=''hack'' where id=%L', t), 'ok0'),
      ('member', format('update public.trip_memberships set role=''owner'' where trip_id=%L and user_id=%L', t, u_member), 'ok0'),
      -- ที่พัก / ของที่ต้องเตรียม
      ('member', format('insert into public.trip_stays (trip_id, name, created_by) values (%L, ''s'', %L)', t, u_member), 'ok1'),
      ('viewer', format('insert into public.trip_checklist (trip_id, title, created_by) values (%L, ''c'', %L)', t, u_viewer), 'err:42501'),
      ('out',    format('insert into public.trip_checklist (trip_id, title, created_by) values (%L, ''c'', %L)', t, u_out), 'err:42501')
    ) v(who, q, expect)
  loop
    total := total + 1;
    perform set_config('request.jwt.claims', json_build_object('sub', case chk.who when 'owner' then u_owner when 'member' then u_member when 'viewer' then u_viewer else u_out end, 'role', 'authenticated')::text, true);
    set local role authenticated;
    r := pg_temp.tb_try(chk.q);
    reset role;
    if r <> chk.expect then fails := fails || format(E'\n  [%s] %s → %s (ต้องได้ %s)', chk.who, left(chk.q, 90), r, chk.expect); end if;
  end loop;

  if fails = '' then raise exception 'RESULT:PASS %/%', total, total;
  else raise exception 'RESULT:FAIL %', fails; end if;
end $$;
