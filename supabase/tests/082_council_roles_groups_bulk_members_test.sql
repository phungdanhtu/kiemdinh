begin;
\ir _bootstrap.pgtap

create extension if not exists pgtap with schema extensions;
set local search_path = public, extensions;
select no_plan();

insert into public.co_so_giao_duc(id, ten, ma_truong, loai_hinh, cap_hoc, trang_thai, tinh_thanh, cho_phep_tu_dang_ky)
values (
  '82000000-0000-0000-0000-000000000101', 'Truong 082', 'T82-A', 'pho_thong',
  array['thcs']::public.cap_hoc[], 'active', 'Hà Nội', true
);

insert into public.nam_hoc(id, co_so_id, ten, ngay_bat_dau, ngay_ket_thuc, trang_thai)
values ('82000000-0000-0000-0000-000000000111', '82000000-0000-0000-0000-000000000101',
        '2097-2098', '2097-08-01', '2098-07-31', 'dang_hoat_dong');

insert into auth.users(id, email, aud, role, email_confirmed_at, raw_user_meta_data, created_at, updated_at)
values
  ('82000000-0000-0000-0000-000000000201', 'principal-082@test.local', 'authenticated', 'authenticated', now(), '{}'::jsonb, now(), now()),
  ('82000000-0000-0000-0000-000000000202', 'chair-082@test.local', 'authenticated', 'authenticated', now(), '{}'::jsonb, now(), now()),
  ('82000000-0000-0000-0000-000000000203', 'teacher1-082@test.local', 'authenticated', 'authenticated', now(), '{}'::jsonb, now(), now()),
  ('82000000-0000-0000-0000-000000000204', 'teacher2-082@test.local', 'authenticated', 'authenticated', now(), '{}'::jsonb, now(), now()),
  ('82000000-0000-0000-0000-000000000205', 'moi-082@test.local', 'authenticated', 'authenticated', now(), jsonb_build_object('ho_ten', 'Nguoi duoc moi 082'), now(), now()),
  ('82000000-0000-0000-0000-000000000206', 'tudangky-082@test.local', 'authenticated', 'authenticated', now(), jsonb_build_object('ho_ten', 'Nguoi tu dang ky 082'), now(), now());

insert into public.nguoi_dung(id, auth_user_id, co_so_id, ho_ten, email)
values
  ('82000000-0000-0000-0000-000000000301', '82000000-0000-0000-0000-000000000201', '82000000-0000-0000-0000-000000000101', 'Hieu truong 082', 'principal-082@test.local'),
  ('82000000-0000-0000-0000-000000000302', '82000000-0000-0000-0000-000000000202', '82000000-0000-0000-0000-000000000101', 'Chu tich 082', 'chair-082@test.local'),
  ('82000000-0000-0000-0000-000000000303', '82000000-0000-0000-0000-000000000203', '82000000-0000-0000-0000-000000000101', 'Giao vien 1', 'teacher1-082@test.local'),
  ('82000000-0000-0000-0000-000000000304', '82000000-0000-0000-0000-000000000204', '82000000-0000-0000-0000-000000000101', 'Giao vien 2', 'teacher2-082@test.local');

insert into public.nguoi_dung_vai_tro(nguoi_dung_id, vai_tro_id, co_so_id)
select a.nguoi_dung_id::uuid, r.id, '82000000-0000-0000-0000-000000000101'::uuid
from (values
  ('82000000-0000-0000-0000-000000000301', 'PRINCIPAL'),
  ('82000000-0000-0000-0000-000000000302', 'TEACHER'),
  ('82000000-0000-0000-0000-000000000303', 'TEACHER'),
  ('82000000-0000-0000-0000-000000000304', 'TEACHER')
) as a(nguoi_dung_id, role_code)
join public.vai_tro r on r.ma = a.role_code;

select set_config('test.std1', (
  select standard.id::text from public.tieu_chuan standard
  join public.nam_hoc school_year on school_year.bo_tieu_chuan_id = standard.bo_id
  where school_year.id = '82000000-0000-0000-0000-000000000111' and standard.so_thu_tu = 1
), false);
select set_config('test.std2', (
  select standard.id::text from public.tieu_chuan standard
  join public.nam_hoc school_year on school_year.bo_tieu_chuan_id = standard.bo_id
  where school_year.id = '82000000-0000-0000-0000-000000000111' and standard.so_thu_tu = 2
), false);
select set_config('test.std1_criteria', (
  select count(*)::text from public.tieu_chi where tieu_chuan_id = current_setting('test.std1')::uuid
), false);

select ok(current_setting('test.std1') <> '', 'Nam hoc co bo tieu chuan voi Tieu chuan 1');

create function pg_temp.has_system_role(p_user uuid, p_role text) returns boolean
language sql as $$
  select exists (
    select 1 from public.nguoi_dung_vai_tro assigned
    join public.vai_tro r on r.id = assigned.vai_tro_id
    where assigned.nguoi_dung_id = p_user and r.ma = p_role
  )
$$;

-- 1. Hiệu trưởng chỉ định Chủ tịch hội đồng -------------------------------------------------
set local role authenticated;
select set_config('request.jwt.claim.role', 'authenticated', true);
select set_config('request.jwt.claim.sub', '82000000-0000-0000-0000-000000000201', true);

select lives_ok(
  $$ select public.fn_luu_thanh_vien_hoi_dong(
    '82000000-0000-0000-0000-000000000111', '82000000-0000-0000-0000-000000000302',
    'chu_tich', 'lanh_dao', null, 'Pho Hieu truong', 1) $$,
  'Hieu truong chi dinh Chu tich hoi dong'
);

set local role postgres;
select ok(pg_temp.has_system_role('82000000-0000-0000-0000-000000000302', 'SELF_ASSESSMENT_CHAIR'),
  'Chi dinh Chu tich cap vai tro he thong Chu tich');

-- 2. Chủ tịch quản lý các thành viên khác --------------------------------------------------
set local role authenticated;
select set_config('request.jwt.claim.sub', '82000000-0000-0000-0000-000000000202', true);

select lives_ok(
  $$ select public.fn_luu_thanh_vien_hoi_dong(
    '82000000-0000-0000-0000-000000000111', '82000000-0000-0000-0000-000000000303',
    'thu_ky_tong_hop', 'to_van_phong', null, 'To van phong', 2) $$,
  'Chu tich chi dinh Thu ky tong hop'
);

select lives_ok(
  format($$ select public.fn_luu_thanh_vien_hoi_dong(
    '82000000-0000-0000-0000-000000000111', '82000000-0000-0000-0000-000000000304',
    'nhom_truong', 'to_chuyen_mon', %L, 'To truong chuyen mon', 3) $$, current_setting('test.std1')),
  'Chu tich chi dinh Nhom truong Tieu chuan 1'
);

select throws_ok(
  $$ select public.fn_luu_thanh_vien_hoi_dong(
    '82000000-0000-0000-0000-000000000111', '82000000-0000-0000-0000-000000000304',
    'pho_chu_tich', 'lanh_dao', null, null, 4) $$,
  '22023',
  'Chỉ Hiệu trưởng hoặc Quản trị hệ thống được chỉ định Chủ tịch/Phó Chủ tịch hội đồng.',
  'Chu tich khong chi dinh duoc Pho Chu tich'
);

select throws_ok(
  $$ insert into public.thanh_vien_hoi_dong(hoi_dong_id, co_so_id, nam_hoc_id, nguoi_dung_id, vai_tro_hoi_dong)
     select council.id, council.co_so_id, council.nam_hoc_id, '82000000-0000-0000-0000-000000000301', 'pho_chu_tich'
     from public.hoi_dong_tu_danh_gia council where council.co_so_id = '82000000-0000-0000-0000-000000000101' $$,
  '42501',
  'Chỉ Hiệu trưởng hoặc Quản trị hệ thống được chỉ định hoặc thay đổi Chủ tịch/Phó Chủ tịch hội đồng.',
  'Ghi truc tiep Pho Chu tich bi chan voi nguoi khong phai Hieu truong'
);

set local role postgres;
select ok(pg_temp.has_system_role('82000000-0000-0000-0000-000000000303', 'SECRETARY'), 'Thu ky tong hop duoc cap vai tro Thu ky');
select ok(pg_temp.has_system_role('82000000-0000-0000-0000-000000000304', 'MEMBER'), 'Nhom truong duoc cap vai tro Uy vien');
select is(
  (select count(*) from public.phan_cong_tieu_chi
   where nguoi_dung_id = '82000000-0000-0000-0000-000000000304'
     and vai_tro_phan_cong = 'nhom_truong'),
  current_setting('test.std1_criteria')::bigint,
  'Nhom truong duoc phan cong toan bo tieu chi cua Tieu chuan 1'
);

-- 3. Ràng buộc chức danh --------------------------------------------------------------------
set local role authenticated;
select set_config('request.jwt.claim.sub', '82000000-0000-0000-0000-000000000202', true);

select throws_ok(
  format($$ select public.fn_luu_thanh_vien_hoi_dong(
    '82000000-0000-0000-0000-000000000111', '82000000-0000-0000-0000-000000000303',
    'nhom_truong', 'giao_vien', %L, null, 5) $$, current_setting('test.std1')),
  '23505',
  'Chức danh này đã có người đảm nhiệm. Hãy chuyển người đó sang chức danh khác trước.',
  'Moi Tieu chuan chi co mot Nhom truong'
);

select throws_ok(
  $$ select public.fn_luu_thanh_vien_hoi_dong(
    '82000000-0000-0000-0000-000000000111', '82000000-0000-0000-0000-000000000303',
    'nhom_pho', 'giao_vien', null, null, 5) $$,
  '22023',
  'Nhóm trưởng, nhóm phó và thư ký nhóm phải gắn với một Tiêu chuẩn.',
  'Chuc danh nhom bat buoc co Tieu chuan'
);

-- Chủ tịch đổi Thư ký tổng hợp thành Ủy viên: vai trò Thư ký được thu hồi.
select lives_ok(
  $$ select public.fn_luu_thanh_vien_hoi_dong(
    '82000000-0000-0000-0000-000000000111', '82000000-0000-0000-0000-000000000303',
    'uy_vien', 'giao_vien', null, null, 2) $$,
  'Chu tich chuyen Thu ky tong hop thanh Uy vien'
);

set local role postgres;
select ok(not pg_temp.has_system_role('82000000-0000-0000-0000-000000000303', 'SECRETARY'), 'Vai tro Thu ky do hoi dong cap duoc thu hoi');
select ok(pg_temp.has_system_role('82000000-0000-0000-0000-000000000303', 'MEMBER'), 'Uy vien duoc cap vai tro Uy vien');
select ok(pg_temp.has_system_role('82000000-0000-0000-0000-000000000303', 'TEACHER'), 'Vai tro Giao vien goc duoc giu nguyen');

-- Giáo viên thường không quản lý hội đồng.
set local role authenticated;
select set_config('request.jwt.claim.sub', '82000000-0000-0000-0000-000000000204', true);

select throws_ok(
  $$ select public.fn_go_thanh_vien_hoi_dong('82000000-0000-0000-0000-000000000999') $$,
  '42501',
  'Bạn không có quyền quản lý thành viên hội đồng.',
  'Thanh vien thuong khong go duoc thanh vien'
);

-- 4. Chủ tịch không gỡ được Chủ tịch/Phó Chủ tịch, nhưng gỡ được Nhóm trưởng ----------------------
select set_config('request.jwt.claim.sub', '82000000-0000-0000-0000-000000000202', true);

select throws_ok(
  $$ select public.fn_go_thanh_vien_hoi_dong((
    select member.id from public.thanh_vien_hoi_dong member where member.vai_tro_hoi_dong = 'chu_tich'
      and member.co_so_id = '82000000-0000-0000-0000-000000000101')) $$,
  '42501',
  'Chỉ Hiệu trưởng hoặc Quản trị hệ thống được gỡ Chủ tịch/Phó Chủ tịch.',
  'Chu tich khong tu go minh'
);

select lives_ok(
  $$ select public.fn_go_thanh_vien_hoi_dong((
    select member.id from public.thanh_vien_hoi_dong member where member.vai_tro_hoi_dong = 'nhom_truong'
      and member.co_so_id = '82000000-0000-0000-0000-000000000101')) $$,
  'Chu tich go Nhom truong'
);

set local role postgres;
select ok(not pg_temp.has_system_role('82000000-0000-0000-0000-000000000304', 'MEMBER'), 'Go thanh vien thu hoi vai tro Uy vien do hoi dong cap');
select is(
  (select count(*) from public.phan_cong_tieu_chi where nguoi_dung_id = '82000000-0000-0000-0000-000000000304'),
  0::bigint,
  'Go thanh vien xoa phan cong tieu chi theo nhom'
);

-- 5. Nhập hàng loạt: xem trước, lỗi, rồi ghi ----------------------------------------------------
set local role authenticated;
select set_config('request.jwt.claim.sub', '82000000-0000-0000-0000-000000000202', true);

select is(
  (public.fn_nhap_thanh_vien_hang_loat(
    '82000000-0000-0000-0000-000000000111',
    jsonb_build_array(
      jsonb_build_object('stt', 1, 'ho_ten', 'Sai email', 'email', 'khong-hop-le', 'chuc_danh', 'uy_vien'),
      jsonb_build_object('stt', 2, 'ho_ten', 'Chu tich moi', 'email', 'ct-082@test.local', 'chuc_danh', 'chu_tich'),
      jsonb_build_object('stt', 3, 'ho_ten', 'Thieu nhom', 'email', 'nhom-082@test.local', 'chuc_danh', 'nhom_pho'),
      jsonb_build_object('stt', 4, 'ho_ten', 'Giao vien 1', 'email', 'teacher1-082@test.local', 'chuc_danh', 'uy_vien')
    ),
    false
  ) ->> 'so_loi')::integer,
  3,
  'Xem truoc bao dung 3 dong loi'
);

select is(
  (select count(*) from public.loi_moi_thanh_vien where co_so_id = '82000000-0000-0000-0000-000000000101' and email like '%-082@test.local'),
  0::bigint,
  'Xem truoc khong ghi du lieu'
);

select is(
  (public.fn_nhap_thanh_vien_hang_loat(
    '82000000-0000-0000-0000-000000000111',
    jsonb_build_array(
      jsonb_build_object('stt', 1, 'ho_ten', 'Chu tich moi', 'email', 'ct-082@test.local', 'chuc_danh', 'chu_tich')
    ),
    true
  ) -> 'dong' -> 0 ->> 'thong_bao'),
  'Chỉ Hiệu trưởng hoặc Quản trị hệ thống được chỉ định Chủ tịch/Phó Chủ tịch hội đồng.',
  'Chu tich khong nhap duoc dong Chu tich'
);

select is(
  (public.fn_nhap_thanh_vien_hang_loat(
    '82000000-0000-0000-0000-000000000111',
    jsonb_build_array(
      jsonb_build_object('stt', 1, 'ho_ten', 'Nguoi duoc moi 082', 'email', 'moi-082@test.local',
        'chuc_danh', 'nhom_pho', 'thanh_phan', 'to_chuyen_mon', 'tieu_chuan', 2, 'chuc_vu', 'To pho'),
      jsonb_build_object('stt', 2, 'ho_ten', 'Nguoi tu dang ky 082', 'email', 'tudangky-082@test.local',
        'chuc_danh', 'thu_ky_nhom', 'thanh_phan', 'giao_vien', 'tieu_chuan', 1),
      jsonb_build_object('stt', 3, 'ho_ten', 'Giao vien 2', 'email', 'teacher2-082@test.local',
        'chuc_danh', 'uy_vien', 'thanh_phan', 'giao_vien')
    ),
    true
  ) ->> 'da_ghi')::boolean::text,
  'true',
  'Nhap hang loat ghi khi khong co loi'
);

set local role postgres;

select is(
  (select count(*) from public.loi_moi_thanh_vien where co_so_id = '82000000-0000-0000-0000-000000000101'
     and trang_thai = 'cho_phan_hoi' and email in ('moi-082@test.local', 'tudangky-082@test.local')),
  2::bigint,
  'Hai tai khoan moi nhan duoc loi moi mang chi dinh hoi dong'
);

select ok(
  exists (select 1 from public.thanh_vien_hoi_dong member
          where member.nguoi_dung_id = '82000000-0000-0000-0000-000000000304'
            and member.vai_tro_hoi_dong = 'uy_vien' and member.thanh_phan_dai_dien = 'giao_vien'),
  'Nguoi da co tai khoan duoc them thang vao hoi dong'
);

-- Người được mời đăng nhập và chấp nhận lời mời.
select set_config('test.invite_moi', (select invite.id::text from public.loi_moi_thanh_vien invite where invite.email = 'moi-082@test.local'), false);

set local role authenticated;
select set_config('request.jwt.claim.role', 'authenticated', true);
select set_config('request.jwt.claim.sub', '82000000-0000-0000-0000-000000000205', true);

select lives_ok(
  $$ select public.fn_chap_nhan_loi_moi(current_setting('test.invite_moi')::uuid) $$,
  'Nguoi duoc moi chap nhan loi moi'
);

-- Người được mời tự đăng ký vào trường: lời mời được áp dụng ngay.
select set_config('request.jwt.claim.sub', '82000000-0000-0000-0000-000000000206', true);

select lives_ok(
  $$ select public.fn_tu_dang_ky_vao_co_so('82000000-0000-0000-0000-000000000101') $$,
  'Nguoi duoc moi tu dang ky vao truong'
);

set local role postgres;

select is(
  (select member.vai_tro_hoi_dong || '|' || coalesce(member.thanh_phan_dai_dien, '')
   from public.thanh_vien_hoi_dong member
   join public.nguoi_dung app_user on app_user.id = member.nguoi_dung_id
   where app_user.email = 'moi-082@test.local'),
  'nhom_pho|to_chuyen_mon',
  'Loi moi duoc chap nhan tao dung chi dinh hoi dong'
);

select ok(
  pg_temp.has_system_role((select id from public.nguoi_dung where email = 'moi-082@test.local'), 'MEMBER'),
  'Nguoi duoc moi co vai tro Uy vien'
);

select is(
  (select count(*) from public.phan_cong_tieu_chi assignment
   join public.nguoi_dung app_user on app_user.id = assignment.nguoi_dung_id
   where app_user.email = 'moi-082@test.local' and assignment.vai_tro_phan_cong = 'nhom_pho'),
  (select count(*) from public.tieu_chi where tieu_chuan_id = current_setting('test.std2')::uuid),
  'Nhom pho duoc phan cong toan bo tieu chi cua Tieu chuan 2'
);

select is(
  (select member.vai_tro_hoi_dong
   from public.thanh_vien_hoi_dong member
   join public.nguoi_dung app_user on app_user.id = member.nguoi_dung_id
   where app_user.email = 'tudangky-082@test.local'),
  'thu_ky_nhom',
  'Tu dang ky ap dung loi moi dang cho cung truong'
);

select ok(
  (select count(*) from public.loi_moi_thanh_vien where co_so_id = '82000000-0000-0000-0000-000000000101'
     and trang_thai = 'cho_phan_hoi') = 0,
  'Khong con loi moi nao dang cho'
);

select * from finish();
rollback;
