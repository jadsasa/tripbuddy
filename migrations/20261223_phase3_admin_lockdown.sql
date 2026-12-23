-- ระยะที่ 3: ผู้ดูแลระบบไม่จัดการบัญชี/ทริปของคนอื่น — ย้อนกลับด้วย 20261223_phase3_admin_lockdown_rollback.sql
revoke execute on function public.list_local_users() from authenticated;
revoke execute on function public.admin_delete_local_user(uuid) from authenticated;
revoke execute on function public.admin_reset_local_user_password(uuid, text) from authenticated;
revoke execute on function public.admin_set_user_active(uuid, boolean) from authenticated;
revoke execute on function public.admin_set_user_role(uuid, text) from authenticated;
revoke execute on function public.admin_update_user_display_name(uuid, text) from authenticated;
revoke execute on function public.admin_user_trips(uuid) from authenticated;
revoke execute on function public.admin_members_overview() from authenticated;
revoke execute on function public.admin_set_signup_enabled(boolean) from authenticated;
revoke execute on function public.admin_set_admin_contact(text) from authenticated;
revoke execute on function public.bootstrap_first_admin(text, text, text) from anon, authenticated;

-- profiles: อ่านได้เฉพาะของตัวเอง, แก้ตรงไม่ได้ (แก้ผ่าน RPC ของตัวเองเท่านั้น)
drop policy if exists profiles_select_own on public.profiles;
create policy profiles_select_own on public.profiles for select to authenticated using (id = auth.uid());
drop policy if exists profiles_update_admin on public.profiles;
