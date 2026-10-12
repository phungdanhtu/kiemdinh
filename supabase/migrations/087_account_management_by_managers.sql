begin;

-- Quản lý tài khoản người dùng bởi Quản trị hệ thống và nhóm quản lý của trường.
-- Ứng dụng không giữ khóa service-role, nên việc đặt mật khẩu và đổi email của người khác được làm
-- ngay trong CSDL bằng các hàm SECURITY DEFINER có kiểm tra phạm vi và ghi nhật ký.

alter table public.nguoi_dung
  add column if not exists chuc_vu varchar(150);

-- Kiểm tra người đang đăng nhập có được quản lý tài khoản của người dùng đích hay không.
-- Trả về co_so_id của người đích. Quản trị hệ thống: mọi trường, trừ Quản trị hệ thống khác.
-- Hiệu trưởng/Chủ tịch/Phó Chủ tịch: chỉ người cùng trường; Chủ tịch/Phó Chủ tịch không quản lý được
-- Hiệu trưởng hay người giữ chức Chủ tịch/Phó Chủ tịch; không ai quản lý được Quản trị hệ thống.
create or replace function public.fn_kiem_tra_quyen_quan_ly_tai_khoan(p_nguoi_dung_id uuid)
returns uuid
language plpgsql
stable
security definer
set search_path = pg_catalog, public
as $$
declare
  v_target public.nguoi_dung%rowtype;
  v_actor_school uuid := public.fn_current_co_so_id();
  v_is_admin boolean := public.fn_has_role('SYSTEM_ADMIN');
  v_is_principal boolean := public.fn_has_role('PRINCIPAL');
  v_target_codes text[];
begin
  if auth.uid() is null then
    raise exception using errcode = '42501', message = 'Bạn cần đăng nhập để quản lý tài khoản.';
  end if;

  select app_user.* into v_target
  from public.nguoi_dung app_user
  where app_user.id = p_nguoi_dung_id;

  if v_target.id is null then
    raise exception using errcode = 'P0002', message = 'Không tìm thấy người dùng.';
  end if;

  select coalesce(array_agg(distinct role.ma::text), '{}'::text[])
  into v_target_codes
  from public.nguoi_dung_vai_tro user_role
  join public.vai_tro role on role.id = user_role.vai_tro_id
  where user_role.nguoi_dung_id = v_target.id
    and user_role.co_so_id = v_target.co_so_id;

  if 'SYSTEM_ADMIN' = any(v_target_codes) then
    raise exception using errcode = '42501', message = 'Không quản lý tài khoản Quản trị hệ thống tại đây.';
  end if;

  if v_is_admin then
    return v_target.co_so_id;
  end if;

  if v_actor_school is null or v_actor_school <> v_target.co_so_id
    or not public.fn_can_manage_users(v_target.co_so_id) then
    raise exception using errcode = '42501', message = 'Bạn không có quyền quản lý tài khoản này.';
  end if;

  if 'PRINCIPAL' = any(v_target_codes) then
    raise exception using errcode = '42501', message = 'Chỉ Quản trị hệ thống quản lý tài khoản Hiệu trưởng.';
  end if;

  if not v_is_principal and (
    'SELF_ASSESSMENT_CHAIR' = any(v_target_codes) or 'SELF_ASSESSMENT_VICE_CHAIR' = any(v_target_codes)
  ) then
    raise exception using errcode = '42501', message = 'Chỉ Hiệu trưởng quản lý tài khoản Chủ tịch/Phó Chủ tịch Hội đồng.';
  end if;

  return v_target.co_so_id;
end;
$$;

revoke all on function public.fn_kiem_tra_quyen_quan_ly_tai_khoan(uuid) from public, anon;
grant execute on function public.fn_kiem_tra_quyen_quan_ly_tai_khoan(uuid) to authenticated;

-- Quyền thao tác của người đang đăng nhập với một tài khoản, để giao diện ẩn/hiện nút.
create or replace function public.fn_quyen_quan_ly_tai_khoan(p_nguoi_dung_id uuid)
returns boolean
language plpgsql
stable
security definer
set search_path = pg_catalog, public
as $$
begin
  perform public.fn_kiem_tra_quyen_quan_ly_tai_khoan(p_nguoi_dung_id);
  return p_nguoi_dung_id is distinct from public.fn_current_nguoi_dung_id();
exception when insufficient_privilege or no_data_found then
  return false;
end;
$$;

revoke all on function public.fn_quyen_quan_ly_tai_khoan(uuid) from public, anon;
grant execute on function public.fn_quyen_quan_ly_tai_khoan(uuid) to authenticated;

create or replace function public.fn_cap_nhat_ho_so_nguoi_dung(
  p_nguoi_dung_id uuid,
  p_ho_ten text,
  p_dien_thoai text,
  p_chuc_vu text
)
returns void
language plpgsql
security definer
set search_path = pg_catalog, public
as $$
declare
  v_co_so_id uuid := public.fn_kiem_tra_quyen_quan_ly_tai_khoan(p_nguoi_dung_id);
  v_actor uuid := public.fn_current_nguoi_dung_id();
  v_ho_ten text := btrim(coalesce(p_ho_ten, ''));
  v_dien_thoai text := nullif(btrim(coalesce(p_dien_thoai, '')), '');
  v_chuc_vu text := nullif(btrim(coalesce(p_chuc_vu, '')), '');
begin
  if char_length(v_ho_ten) < 2 or char_length(v_ho_ten) > 255 then
    raise exception using errcode = '22023', message = 'Họ tên cần có từ 2 đến 255 ký tự.';
  end if;
  if v_dien_thoai is not null and char_length(v_dien_thoai) > 30 then
    raise exception using errcode = '22023', message = 'Số điện thoại không được quá 30 ký tự.';
  end if;
  if v_chuc_vu is not null and char_length(v_chuc_vu) > 150 then
    raise exception using errcode = '22023', message = 'Chức vụ không được quá 150 ký tự.';
  end if;

  update public.nguoi_dung
  set ho_ten = v_ho_ten, dien_thoai = v_dien_thoai, chuc_vu = v_chuc_vu, updated_at = now()
  where id = p_nguoi_dung_id;

  -- Chỉ ghi sự kiện, không ghi giá trị, vì số điện thoại là dữ liệu cá nhân.
  insert into public.nhat_ky_truy_cap(co_so_id, nguoi_dung_id, hanh_dong, doi_tuong, doi_tuong_id)
  values (v_co_so_id, v_actor, 'USER_PROFILE_UPDATED_BY_MANAGER', 'nguoi_dung', p_nguoi_dung_id);
end;
$$;

revoke all on function public.fn_cap_nhat_ho_so_nguoi_dung(uuid, text, text, text) from public, anon;
grant execute on function public.fn_cap_nhat_ho_so_nguoi_dung(uuid, text, text, text) to authenticated;

-- Buộc đăng xuất mọi phiên của tài khoản (refresh token đi theo phiên).
create or replace function public.fn_thu_hoi_phien_dang_nhap(p_auth_user_id uuid)
returns void
language sql
security definer
set search_path = pg_catalog, public
as $$
  delete from auth.sessions where user_id = p_auth_user_id
$$;

revoke all on function public.fn_thu_hoi_phien_dang_nhap(uuid) from public, anon, authenticated;

create or replace function public.fn_doi_email_nguoi_dung(
  p_nguoi_dung_id uuid,
  p_email_moi text
)
returns void
language plpgsql
security definer
set search_path = pg_catalog, public
as $$
declare
  v_co_so_id uuid := public.fn_kiem_tra_quyen_quan_ly_tai_khoan(p_nguoi_dung_id);
  v_actor uuid := public.fn_current_nguoi_dung_id();
  v_email text := lower(btrim(coalesce(p_email_moi, '')));
  v_auth_user_id uuid;
  v_old_email text;
begin
  if p_nguoi_dung_id = v_actor then
    raise exception using errcode = '42501', message = 'Hãy đổi email của chính mình tại trang Tài khoản cá nhân.';
  end if;

  if v_email !~ '^[^@\s]+@[^@\s]+\.[^@\s]+$' or char_length(v_email) > 255 then
    raise exception using errcode = '22023', message = 'Email không hợp lệ.';
  end if;

  select app_user.auth_user_id, app_user.email
  into v_auth_user_id, v_old_email
  from public.nguoi_dung app_user
  where app_user.id = p_nguoi_dung_id
  for update;

  if lower(coalesce(v_old_email, '')) = v_email then
    raise exception using errcode = '22023', message = 'Email mới trùng với email hiện tại.';
  end if;

  if exists (select 1 from auth.users u where lower(u.email) = v_email and u.id <> v_auth_user_id)
    or exists (select 1 from public.nguoi_dung n where lower(n.email) = v_email and n.id <> p_nguoi_dung_id) then
    raise exception using errcode = '23505', message = 'Email này đã được dùng cho tài khoản khác.';
  end if;

  update auth.users
  set email = v_email,
      email_confirmed_at = coalesce(email_confirmed_at, now()),
      email_change = '',
      email_change_token_new = '',
      email_change_token_current = '',
      updated_at = now()
  where id = v_auth_user_id;

  update auth.identities
  set identity_data = jsonb_set(coalesce(identity_data, '{}'::jsonb), '{email}', to_jsonb(v_email)),
      updated_at = now()
  where user_id = v_auth_user_id and provider = 'email';

  update public.nguoi_dung set email = v_email, updated_at = now() where id = p_nguoi_dung_id;

  perform public.fn_thu_hoi_phien_dang_nhap(v_auth_user_id);

  insert into public.nhat_ky_truy_cap(co_so_id, nguoi_dung_id, hanh_dong, doi_tuong, doi_tuong_id, du_lieu_cu, du_lieu_moi)
  values (v_co_so_id, v_actor, 'USER_EMAIL_CHANGED_BY_MANAGER', 'nguoi_dung', p_nguoi_dung_id,
          jsonb_build_object('email', v_old_email), jsonb_build_object('email', v_email));
end;
$$;

revoke all on function public.fn_doi_email_nguoi_dung(uuid, text) from public, anon;
grant execute on function public.fn_doi_email_nguoi_dung(uuid, text) to authenticated;

create or replace function public.fn_dat_mat_khau_nguoi_dung(
  p_nguoi_dung_id uuid,
  p_mat_khau text
)
returns void
language plpgsql
security definer
set search_path = pg_catalog, public
as $$
declare
  v_co_so_id uuid := public.fn_kiem_tra_quyen_quan_ly_tai_khoan(p_nguoi_dung_id);
  v_actor uuid := public.fn_current_nguoi_dung_id();
  v_auth_user_id uuid;
begin
  if p_nguoi_dung_id = v_actor then
    raise exception using errcode = '42501', message = 'Hãy đổi mật khẩu của chính mình tại trang Tài khoản cá nhân.';
  end if;

  if p_mat_khau is null or char_length(p_mat_khau) < 8 then
    raise exception using errcode = '22023', message = 'Mật khẩu cần tối thiểu 8 ký tự.';
  end if;
  if char_length(p_mat_khau) > 72 then
    raise exception using errcode = '22023', message = 'Mật khẩu không được quá 72 ký tự.';
  end if;

  select app_user.auth_user_id into v_auth_user_id
  from public.nguoi_dung app_user where app_user.id = p_nguoi_dung_id;

  update auth.users
  set encrypted_password = extensions.crypt(p_mat_khau, extensions.gen_salt('bf', 10)),
      recovery_token = '',
      updated_at = now()
  where id = v_auth_user_id;

  perform public.fn_thu_hoi_phien_dang_nhap(v_auth_user_id);

  -- Tuyệt đối không ghi mật khẩu vào nhật ký.
  insert into public.nhat_ky_truy_cap(co_so_id, nguoi_dung_id, hanh_dong, doi_tuong, doi_tuong_id)
  values (v_co_so_id, v_actor, 'USER_PASSWORD_RESET_BY_MANAGER', 'nguoi_dung', p_nguoi_dung_id);
end;
$$;

revoke all on function public.fn_dat_mat_khau_nguoi_dung(uuid, text) from public, anon;
grant execute on function public.fn_dat_mat_khau_nguoi_dung(uuid, text) to authenticated;

-- Quản trị hệ thống cập nhật vai trò cấp đơn vị của người dùng ở bất kỳ trường nào.
-- Quyền Hiệu trưởng vẫn đặt qua fn_admin_cap_nhat_nguoi_tham_gia.
create or replace function public.fn_admin_cap_nhat_vai_tro_nguoi_dung(
  p_nguoi_dung_id uuid,
  p_vai_tro_mas text[]
)
returns void
language plpgsql
security definer
set search_path = pg_catalog, public
as $$
declare
  v_actor uuid := public.fn_require_system_admin();
  v_co_so_id uuid := public.fn_kiem_tra_quyen_quan_ly_tai_khoan(p_nguoi_dung_id);
  v_role text;
begin
  if p_vai_tro_mas is null then
    raise exception using errcode = '22023', message = 'Danh sách vai trò chưa đầy đủ.';
  end if;

  foreach v_role in array p_vai_tro_mas loop
    if not public.fn_allowed_assignable_role(v_role) then
      raise exception using errcode = '22023', message = 'Vai trò ' || v_role || ' không được gán từ màn hình này.';
    end if;
  end loop;

  delete from public.nguoi_dung_vai_tro user_role
  using public.vai_tro role
  where user_role.vai_tro_id = role.id
    and user_role.nguoi_dung_id = p_nguoi_dung_id
    and user_role.co_so_id = v_co_so_id
    and public.fn_allowed_assignable_role(role.ma);

  insert into public.nguoi_dung_vai_tro(nguoi_dung_id, vai_tro_id, co_so_id, created_by)
  select p_nguoi_dung_id, role.id, v_co_so_id, v_actor
  from public.vai_tro role
  where role.ma = any(p_vai_tro_mas)
  on conflict (nguoi_dung_id, vai_tro_id, co_so_id) do nothing;

  insert into public.nhat_ky_truy_cap(co_so_id, nguoi_dung_id, hanh_dong, doi_tuong, doi_tuong_id, du_lieu_moi)
  values (v_co_so_id, v_actor, 'USER_ROLES_UPDATED', 'nguoi_dung', p_nguoi_dung_id,
          jsonb_build_object('vai_tro_mas', p_vai_tro_mas, 'boi', 'SYSTEM_ADMIN'));
end;
$$;

revoke all on function public.fn_admin_cap_nhat_vai_tro_nguoi_dung(uuid, text[]) from public, anon;
grant execute on function public.fn_admin_cap_nhat_vai_tro_nguoi_dung(uuid, text[]) to authenticated;

-- fn_admin_danh_sach_tai_khoan và fn_danh_sach_thanh_vien cần trả thêm dien_thoai/chuc_vu nên được
-- bổ sung ở hàm đọc riêng, tránh đổi chữ ký hàm đang dùng.
create or replace function public.fn_ho_so_nguoi_dung_quan_ly(p_nguoi_dung_id uuid)
returns table (nguoi_dung_id uuid, ho_ten text, email text, dien_thoai text, chuc_vu text, trang_thai text)
language plpgsql
stable
security definer
set search_path = pg_catalog, public
as $$
begin
  perform public.fn_kiem_tra_quyen_quan_ly_tai_khoan(p_nguoi_dung_id);
  return query
  select n.id, n.ho_ten::text, n.email::text, n.dien_thoai::text, n.chuc_vu::text, n.trang_thai::text
  from public.nguoi_dung n where n.id = p_nguoi_dung_id;
end;
$$;

revoke all on function public.fn_ho_so_nguoi_dung_quan_ly(uuid) from public, anon;
grant execute on function public.fn_ho_so_nguoi_dung_quan_ly(uuid) to authenticated;

commit;
