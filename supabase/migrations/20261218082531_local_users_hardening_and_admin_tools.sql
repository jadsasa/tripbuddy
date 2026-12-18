-- 1) ปิดช่องโหว่: ห้าม user เพิ่มตัวเองเข้าทริปโดยตรง (เข้าได้เฉพาะผ่าน trigger เจ้าของทริป หรือ join_trip_by_code)
drop policy if exists trip_memberships_insert on public.trip_memberships;

-- 2) admin: รีเซ็ตรหัสผ่านของ Local User
create or replace function public.admin_reset_local_user_password(p_user_id uuid, p_password text)
returns jsonb
language plpgsql
security definer
set search_path to 'public', 'auth', 'extensions'
as $$
begin
  if auth.uid() is null then raise exception 'not_authenticated'; end if;
  if not public.is_admin() then raise exception 'not_admin'; end if;
  if p_password is null or length(p_password) < 6 then raise exception 'password_too_short'; end if;
  if not exists (select 1 from public.profiles where id = p_user_id) then raise exception 'user_not_found'; end if;
  update auth.users
     set encrypted_password = extensions.crypt(p_password, extensions.gen_salt('bf')),
         updated_at = now()
   where id = p_user_id;
  -- บังคับออกจากระบบทุกอุปกรณ์
  delete from auth.sessions where user_id = p_user_id;
  return jsonb_build_object('id', p_user_id, 'ok', true);
end;
$$;

-- 3) admin: ลบ Local User (ลบตัวเองไม่ได้)
create or replace function public.admin_delete_local_user(p_user_id uuid)
returns jsonb
language plpgsql
security definer
set search_path to 'public', 'auth', 'extensions'
as $$
begin
  if auth.uid() is null then raise exception 'not_authenticated'; end if;
  if not public.is_admin() then raise exception 'not_admin'; end if;
  if p_user_id = auth.uid() then raise exception 'cannot_delete_self'; end if;
  if not exists (select 1 from public.profiles where id = p_user_id) then raise exception 'user_not_found'; end if;
  delete from public.trip_memberships where user_id = p_user_id;
  update public.trip_trips set created_by = null where created_by = p_user_id;
  delete from public.profiles where id = p_user_id;
  delete from auth.users where id = p_user_id;
  return jsonb_build_object('id', p_user_id, 'deleted', true);
end;
$$;

-- 4) ปรับสิทธิ์การเรียกฟังก์ชัน: anon เรียกได้เฉพาะ has_admin + bootstrap_first_admin (หน้าตั้งค่าครั้งแรก)
revoke execute on function public.admin_create_local_user(text, text, text) from public, anon;
revoke execute on function public.list_local_users() from public, anon;
revoke execute on function public.is_admin() from public, anon;
revoke execute on function public.join_trip_by_code(text) from public, anon;
revoke execute on function public.admin_reset_local_user_password(uuid, text) from public, anon;
revoke execute on function public.admin_delete_local_user(uuid) from public, anon;

grant execute on function public.admin_create_local_user(text, text, text) to authenticated;
grant execute on function public.list_local_users() to authenticated;
grant execute on function public.is_admin() to authenticated;
grant execute on function public.join_trip_by_code(text) to authenticated;
grant execute on function public.admin_reset_local_user_password(uuid, text) to authenticated;
grant execute on function public.admin_delete_local_user(uuid) to authenticated;
grant execute on function public.has_admin() to anon, authenticated;
grant execute on function public.bootstrap_first_admin(text, text, text) to anon, authenticated;
