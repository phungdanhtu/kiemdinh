begin;
\ir _bootstrap.pgtap

create extension if not exists pgtap with schema extensions;
set local search_path = public, extensions;
select no_plan();

-- Trường: S1 (Hà Nội, Phường A), S2 (Hà Nội, Phường B), S3 (Quảng Ninh, Phường C).
insert into public.co_so_giao_duc(id, ten, ma_truong, loai_hinh, cap_hoc, trang_thai, tinh_thanh, phuong_xa)
values
  ('79000000-0000-0000-0000-000000000101', 'Truong 079 A', 'T79-A', 'pho_thong', array['thcs']::public.cap_hoc[], 'active', 'Hà Nội', 'Phuong 079 A'),
  ('79000000-0000-0000-0000-000000000102', 'Truong 079 B', 'T79-B', 'pho_thong', array['thcs']::public.cap_hoc[], 'active', 'Hà Nội', 'Phuong 079 B'),
  ('79000000-0000-0000-0000-000000000103', 'Truong 079 C', 'T79-C', 'pho_thong', array['thcs']::public.cap_hoc[], 'active', 'Quảng Ninh', 'Phuong 079 C');

select is(
  (select count(*) from public.co_so_giao_duc where id::text like '79000000%' and xa_phuong_id is not null),
  3::bigint,
  'Trigger tao danh muc xa/phuong tu cot chu va gan khoa cho 3 truong'
);

select is(
  (select ward.tinh_thanh from public.danh_muc_xa_phuong ward join public.co_so_giao_duc s on s.xa_phuong_id = ward.id where s.id = '79000000-0000-0000-0000-000000000103'),
  'Quảng Ninh',
  'Xa/phuong gan dung tinh cua truong'
);

select set_config('test.ward_a', (select xa_phuong_id::text from public.co_so_giao_duc where id = '79000000-0000-0000-0000-000000000101'), false);
select set_config('test.ward_qn', (select xa_phuong_id::text from public.co_so_giao_duc where id = '79000000-0000-0000-0000-000000000103'), false);

insert into public.nam_hoc(id, co_so_id, ten, ngay_bat_dau, ngay_ket_thuc, trang_thai)
values
  ('79000000-0000-0000-0000-000000000111', '79000000-0000-0000-0000-000000000101', '2097-2098', '2097-08-01', '2098-07-31', 'dang_hoat_dong'),
  ('79000000-0000-0000-0000-000000000112', '79000000-0000-0000-0000-000000000102', '2097-2098', '2097-08-01', '2098-07-31', 'dang_hoat_dong');

insert into auth.users(id, email, aud, role, email_confirmed_at, raw_user_meta_data, created_at, updated_at)
values
  ('79000000-0000-0000-0000-000000000201', 'admin-079@test.local', 'authenticated', 'authenticated', now(), '{}'::jsonb, now(), now()),
  ('79000000-0000-0000-0000-000000000202', 'so-079@test.local', 'authenticated', 'authenticated', now(), jsonb_build_object('ho_ten', 'Chuyen vien So 079'), now(), now()),
  ('79000000-0000-0000-0000-000000000203', 'xa-079@test.local', 'authenticated', 'authenticated', now(), jsonb_build_object('ho_ten', 'Can bo xa 079'), now(), now()),
  ('79000000-0000-0000-0000-000000000204', 'teacher-079@test.local', 'authenticated', 'authenticated', now(), '{}'::jsonb, now(), now()),
  ('79000000-0000-0000-0000-000000000205', 'unverified-079@test.local', 'authenticated', 'authenticated', null, '{}'::jsonb, now(), now()),
  ('79000000-0000-0000-0000-000000000206', 'hieutruong-079@test.local', 'authenticated', 'authenticated', now(), jsonb_build_object('ho_ten', 'Hieu truong moi 079'), now(), now()),
  ('79000000-0000-0000-0000-000000000207', 'so-qn-079@test.local', 'authenticated', 'authenticated', now(), '{}'::jsonb, now(), now());

insert into public.nguoi_dung(id, auth_user_id, co_so_id, ho_ten, email)
values
  ('79000000-0000-0000-0000-000000000301', '79000000-0000-0000-0000-000000000201', '79000000-0000-0000-0000-000000000101', 'Admin 079', 'admin-079@test.local'),
  ('79000000-0000-0000-0000-000000000304', '79000000-0000-0000-0000-000000000204', '79000000-0000-0000-0000-000000000101', 'Giao vien 079', 'teacher-079@test.local');

insert into public.nguoi_dung_vai_tro(nguoi_dung_id, vai_tro_id, co_so_id)
select '79000000-0000-0000-0000-000000000301'::uuid, id, '79000000-0000-0000-0000-000000000101'::uuid from public.vai_tro where ma = 'SYSTEM_ADMIN'
union all
select '79000000-0000-0000-0000-000000000304'::uuid, id, '79000000-0000-0000-0000-000000000101'::uuid from public.vai_tro where ma = 'TEACHER';

-- Dữ liệu của S1 và S2: minh chứng, báo cáo (một đã phê duyệt, một nháp), tự đánh giá.
alter table public.minh_chung disable trigger user;
insert into public.minh_chung(id, co_so_id, nam_hoc_id, ma, ten, storage_path)
values
  ('79000000-0000-0000-0000-000000000401', '79000000-0000-0000-0000-000000000101', '79000000-0000-0000-0000-000000000111', 'MC.1.1.01', 'Minh chung S1', '79000000-0000-0000-0000-000000000101/79000000-0000-0000-0000-000000000111/file1.pdf'),
  ('79000000-0000-0000-0000-000000000402', '79000000-0000-0000-0000-000000000102', '79000000-0000-0000-0000-000000000112', 'MC.1.1.01', 'Minh chung S2', '79000000-0000-0000-0000-000000000102/79000000-0000-0000-0000-000000000112/file2.pdf');
alter table public.minh_chung enable trigger user;

alter table public.bao_cao disable trigger user;
insert into public.bao_cao(
  id, co_so_id, nam_hoc_id, cap_hoc, loai_bao_cao, version, trang_thai,
  storage_path, ten_tep_goc, mime_type, kich_thuoc, sha256, nguoi_tao
)
values
  (
    '79000000-0000-0000-0000-000000000501', '79000000-0000-0000-0000-000000000101', '79000000-0000-0000-0000-000000000111',
    'thcs', 'mau_1_tu_danh_gia', 1, 'nhap',
    '79000000-0000-0000-0000-000000000101/79000000-0000-0000-0000-000000000111/draft.docx',
    'draft.docx', 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
    10, repeat('a', 64), '79000000-0000-0000-0000-000000000301'
  ),
  (
    '79000000-0000-0000-0000-000000000502', '79000000-0000-0000-0000-000000000101', '79000000-0000-0000-0000-000000000111',
    'thcs', 'mau_1_tu_danh_gia', 2, 'da_phe_duyet',
    '79000000-0000-0000-0000-000000000101/79000000-0000-0000-0000-000000000111/approved.docx',
    'approved.docx', 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
    10, repeat('b', 64), '79000000-0000-0000-0000-000000000301'
  );
alter table public.bao_cao enable trigger user;

alter table public.tu_danh_gia disable trigger user;
insert into public.tu_danh_gia(id, co_so_id, nam_hoc_id, tieu_chi_id, cap_hoc, mo_ta_muc_1, trang_thai)
select '79000000-0000-0000-0000-000000000601', '79000000-0000-0000-0000-000000000101', '79000000-0000-0000-0000-000000000111',
       criterion.id, 'thcs', 'Mo ta hien trang', 'nhap'
from public.tieu_chi criterion
limit 1;
alter table public.tu_danh_gia enable trigger user;

-- 1. Chỉ Quản trị hệ thống cấp tài khoản giám sát ----------------------------------------

set local role authenticated;
select set_config('request.jwt.claim.role', 'authenticated', true);
select set_config('request.jwt.claim.sub', '79000000-0000-0000-0000-000000000204', true);

select throws_ok(
  $$ select public.fn_admin_cap_tai_khoan_giam_sat('79000000-0000-0000-0000-000000000202', 'PROVINCE_OFFICER', 'Hà Nội', null, null) $$,
  '42501',
  'Tai khoan khong co quyen quan tri he thong.',
  'Giao vien khong cap duoc quyen giam sat'
);

select set_config('request.jwt.claim.sub', '79000000-0000-0000-0000-000000000201', true);

select throws_ok(
  $$ select public.fn_admin_cap_tai_khoan_giam_sat('79000000-0000-0000-0000-000000000205', 'PROVINCE_OFFICER', 'Hà Nội', null, null) $$,
  '42501',
  'Tài khoản phải xác thực email trước khi được cấp quyền giám sát.',
  'Khong cap quyen cho tai khoan chua xac thuc email'
);

select throws_ok(
  $$ select public.fn_admin_cap_tai_khoan_giam_sat('79000000-0000-0000-0000-000000000204', 'PROVINCE_OFFICER', 'Hà Nội', null, null) $$,
  '23505',
  null,
  'Khong cap quyen giam sat cho tai khoan da thuoc truong'
);

select throws_ok(
  $$ select public.fn_admin_cap_tai_khoan_giam_sat('79000000-0000-0000-0000-000000000203', 'COMMUNE_OFFICER', 'Hà Nội', null, null) $$,
  '22023',
  'Tài khoản xã/phường phải gắn với đúng một xã/phường.',
  'Tai khoan xa bat buoc gan mot xa/phuong'
);

select throws_ok(
  format($$ select public.fn_admin_cap_tai_khoan_giam_sat('79000000-0000-0000-0000-000000000202', 'PROVINCE_OFFICER', 'Hà Nội', %L, null) $$,
    current_setting('test.ward_a')),
  '22023',
  'Tài khoản Sở không gắn với một xã/phường.',
  'Tai khoan So khong gan xa/phuong'
);

select throws_ok(
  format($$ select public.fn_admin_cap_tai_khoan_giam_sat('79000000-0000-0000-0000-000000000203', 'COMMUNE_OFFICER', 'Quảng Ninh', %L, null) $$,
    current_setting('test.ward_a')),
  '23503',
  null,
  'Xa/phuong phai thuoc dung tinh cua tai khoan'
);

select lives_ok(
  $$ select public.fn_admin_cap_tai_khoan_giam_sat('79000000-0000-0000-0000-000000000202', 'PROVINCE_OFFICER', 'Hà Nội', null, null) $$,
  'Admin cap quyen cho tai khoan So Ha Noi'
);

select lives_ok(
  format($$ select public.fn_admin_cap_tai_khoan_giam_sat('79000000-0000-0000-0000-000000000203', 'COMMUNE_OFFICER', 'Hà Nội', %L, null) $$,
    current_setting('test.ward_a')),
  'Admin cap quyen cho can bo Phuong 079 A'
);

select lives_ok(
  $$ select public.fn_admin_cap_tai_khoan_giam_sat('79000000-0000-0000-0000-000000000207', 'PROVINCE_OFFICER', 'Quảng Ninh', null, null) $$,
  'Admin cap quyen cho tai khoan So Quang Ninh'
);

-- 2. Phạm vi xem ------------------------------------------------------------------------

select set_config('request.jwt.claim.sub', '79000000-0000-0000-0000-000000000202', true);

select is(
  array(select co_so_id from public.fn_giam_sat_danh_sach_co_so() order by ten),
  array['79000000-0000-0000-0000-000000000101'::uuid, '79000000-0000-0000-0000-000000000102'::uuid],
  'So Ha Noi thay dung 2 truong Ha Noi'
);

select is(public.fn_giam_sat_co_the_xem_co_so('79000000-0000-0000-0000-000000000103'), false, 'So Ha Noi khong thay truong Quang Ninh');

select set_config('request.jwt.claim.sub', '79000000-0000-0000-0000-000000000203', true);

select is(
  array(select co_so_id from public.fn_giam_sat_danh_sach_co_so()),
  array['79000000-0000-0000-0000-000000000101'::uuid],
  'Can bo Phuong A chi thay truong trong Phuong A'
);

select is(public.fn_giam_sat_co_the_xem_co_so('79000000-0000-0000-0000-000000000102'), false, 'Can bo Phuong A khong thay truong Phuong B');

select set_config('request.jwt.claim.sub', '79000000-0000-0000-0000-000000000204', true);

select throws_ok(
  $$ select * from public.fn_giam_sat_danh_sach_co_so() $$,
  '42501',
  'Bạn cần đăng nhập bằng tài khoản giám sát.',
  'Giao vien khong dung duoc ham giam sat'
);

select is(public.fn_giam_sat_co_the_xem_co_so('79000000-0000-0000-0000-000000000101'), false, 'Nguoi dung truong khong co quyen giam sat');

-- 3. Chỉ xem: không có đường ghi ----------------------------------------------------------

select set_config('request.jwt.claim.sub', '79000000-0000-0000-0000-000000000202', true);

select is((select count(*) from public.minh_chung), 0::bigint, 'So khong doc truc tiep bang minh chung (chi qua ham giam sat)');
select is((select count(*) from public.tu_danh_gia), 0::bigint, 'So khong doc truc tiep bang tu danh gia');

select throws_ok(
  $$ insert into public.minh_chung(co_so_id, nam_hoc_id, ma, ten) values ('79000000-0000-0000-0000-000000000101', '79000000-0000-0000-0000-000000000111', 'MC.9.9.99', 'Chen trai phep') $$,
  '42501',
  null,
  'So khong the them minh chung'
);

select throws_ok(
  $$ update public.tu_danh_gia set mo_ta_muc_1 = 'Sua trai phep' $$,
  '42501',
  null,
  'So khong sua duoc tu danh gia'
);

select throws_ok(
  $$ delete from public.bao_cao $$,
  '42501',
  null,
  'So khong xoa duoc bao cao'
);

select throws_ok(
  $$ select public.fn_cap_nhat_trang_thai_tu_danh_gia('79000000-0000-0000-0000-000000000601', 'da_duyet') $$,
  null,
  null,
  'So khong phe duyet duoc tu danh gia'
);

-- 4. Đọc qua hàm giám sát -----------------------------------------------------------------

select is(
  (select count(*) from public.fn_giam_sat_tu_danh_gia('79000000-0000-0000-0000-000000000101', '79000000-0000-0000-0000-000000000111')),
  1::bigint,
  'So xem duoc noi dung tu danh gia cua truong trong tinh'
);

select throws_ok(
  $$ select * from public.fn_giam_sat_tu_danh_gia('79000000-0000-0000-0000-000000000103', '79000000-0000-0000-0000-000000000111') $$,
  '42501',
  'Bạn không có quyền xem dữ liệu của đơn vị này.',
  'So khong xem duoc truong ngoai tinh'
);

select is(
  (select count(*) from public.fn_giam_sat_danh_sach_bao_cao('79000000-0000-0000-0000-000000000101', '79000000-0000-0000-0000-000000000111')),
  1::bigint,
  'Chi bao cao da phe duyet duoc liet ke'
);

select is(
  (select storage_path from public.fn_giam_sat_mo_minh_chung('79000000-0000-0000-0000-000000000401')),
  '79000000-0000-0000-0000-000000000101/79000000-0000-0000-0000-000000000111/file1.pdf',
  'So mo duoc minh chung trong tinh'
);

select is(public.fn_giam_sat_co_the_doc_tep_minh_chung('79000000-0000-0000-0000-000000000101/79000000-0000-0000-0000-000000000111/file1.pdf'), true, 'Storage cho phep So doc tep minh chung');
select is(public.fn_giam_sat_co_the_doc_tep_bao_cao('79000000-0000-0000-0000-000000000101/79000000-0000-0000-0000-000000000111/approved.docx'), true, 'Storage cho phep So doc bao cao da phe duyet');
select is(public.fn_giam_sat_co_the_doc_tep_bao_cao('79000000-0000-0000-0000-000000000101/79000000-0000-0000-0000-000000000111/draft.docx'), false, 'Storage khong cho doc ban nhap bao cao');

select set_config('request.jwt.claim.sub', '79000000-0000-0000-0000-000000000203', true);

select is(
  (select storage_path from public.fn_giam_sat_mo_minh_chung('79000000-0000-0000-0000-000000000401')),
  '79000000-0000-0000-0000-000000000101/79000000-0000-0000-0000-000000000111/file1.pdf',
  'Can bo xa xem duoc minh chung trong xa'
);

select throws_ok(
  $$ select * from public.fn_giam_sat_mo_minh_chung('79000000-0000-0000-0000-000000000402') $$,
  '42501',
  'Bạn không có quyền xem dữ liệu của đơn vị này.',
  'Can bo xa khong xem duoc minh chung cua xa khac'
);

select is(public.fn_giam_sat_co_the_doc_tep_minh_chung('79000000-0000-0000-0000-000000000102/79000000-0000-0000-0000-000000000112/file2.pdf'), false, 'Storage chan can bo xa doc tep xa khac');

select throws_ok(
  $$ select public.fn_giam_sat_tao_co_so_va_moi_hieu_truong('Truong cap xa', 'T79-X', 'pho_thong', array['thcs']::public.cap_hoc[], null, '2097-2098', '2097-08-01', '2098-07-31', 'x@test.local', null) $$,
  '42501',
  'Chỉ tài khoản Sở GDĐT được tạo trường.',
  'Can bo xa khong tao duoc truong'
);

-- 5. Nhật ký truy cập ---------------------------------------------------------------------

set local role postgres;

select ok(
  exists (
    select 1 from public.nhat_ky_truy_cap log
    where log.hanh_dong = 'SUPERVISION_EVIDENCE_OPENED'
      and log.doi_tuong_id = '79000000-0000-0000-0000-000000000401'
      and log.nguoi_dung_id is null
      and log.du_lieu_moi ->> 'tai_khoan_giam_sat' = '79000000-0000-0000-0000-000000000202'
  ),
  'Luot mo minh chung cua So duoc ghi nhat ky kem tai khoan giam sat'
);

-- 6. Sở tạo trường và mời Hiệu trưởng đầu tiên ----------------------------------------------

set local role authenticated;
select set_config('request.jwt.claim.sub', '79000000-0000-0000-0000-000000000202', true);

select throws_ok(
  $$ select public.fn_giam_sat_tao_co_so_va_moi_hieu_truong('Truong moi', 'T79-N', 'pho_thong', array['thpt']::public.cap_hoc[], null, '2097-2098', '2097-08-01', '2098-07-31', 'teacher-079@test.local', null) $$,
  '23505',
  'Email này đã thuộc một đơn vị trong hệ thống.',
  'Khong moi email da thuoc truong khac lam Hieu truong'
);

select throws_ok(
  format($$ select public.fn_giam_sat_tao_co_so_va_moi_hieu_truong('Truong moi', 'T79-N', 'pho_thong', array['thpt']::public.cap_hoc[], %L, '2097-2098', '2097-08-01', '2098-07-31', 'hieutruong-079@test.local', null) $$,
    current_setting('test.ward_qn')),
  '22023',
  'Xã/phường không thuộc tỉnh của tài khoản Sở.',
  'Khong tao truong o xa thuoc tinh khac'
);

select lives_ok(
  $$ select public.fn_giam_sat_tao_co_so_va_moi_hieu_truong('Truong moi 079', 'T79-N', 'pho_thong', array['thpt']::public.cap_hoc[], null, '2097-2098', '2097-08-01', '2098-07-31', 'hieutruong-079@test.local', 'Hieu truong moi') $$,
  'So tao truong moi va moi Hieu truong'
);

set local role postgres;

select is(
  (select tinh_thanh from public.co_so_giao_duc where ma_truong = 'T79-N'),
  'Hà Nội',
  'Truong do So tao mang dung tinh cua So'
);

select is(
  (
    select concat_ws('|', invite.email, role.ma, (invite.nguoi_moi_id is null)::text, invite.nguoi_moi_auth_user_id::text)
    from public.loi_moi_thanh_vien invite
    join public.vai_tro role on role.id = invite.vai_tro_id
    join public.co_so_giao_duc school on school.id = invite.co_so_id
    where school.ma_truong = 'T79-N'
  ),
  'hieutruong-079@test.local|PRINCIPAL|true|79000000-0000-0000-0000-000000000202',
  'Loi moi Hieu truong ghi nhan tai khoan So la nguoi moi'
);

-- Hiệu trưởng nhận lời mời bằng đúng email.
set local role postgres;
select set_config('test.new_school', (select id::text from public.co_so_giao_duc where ma_truong = 'T79-N'), false);
select set_config('test.new_invite', (select invite.id::text from public.loi_moi_thanh_vien invite where invite.co_so_id = current_setting('test.new_school')::uuid), false);

set local role authenticated;
select set_config('request.jwt.claim.sub', '79000000-0000-0000-0000-000000000206', true);

select lives_ok(
  $$ select public.fn_chap_nhan_loi_moi(current_setting('test.new_invite')::uuid) $$,
  'Hieu truong chap nhan loi moi do So gui'
);

select ok(
  public.fn_has_role('PRINCIPAL', current_setting('test.new_school')::uuid),
  'Nguoi chap nhan co vai tro Hieu truong cua truong moi'
);

select set_config('request.jwt.claim.sub', '79000000-0000-0000-0000-000000000202', true);

select throws_ok(
  $$ select public.fn_giam_sat_moi_hieu_truong(current_setting('test.new_school')::uuid, 'khac-079@test.local', null) $$,
  '23505',
  'Trường đã có Hiệu trưởng. Việc thay Hiệu trưởng do Quản trị hệ thống thực hiện.',
  'So khong thay duoc Hieu truong dang co'
);

-- 7. Loại trừ lẫn nhau, thu hồi và hết hạn ---------------------------------------------------

set local role postgres;

select throws_ok(
  $$ insert into public.nguoi_dung(auth_user_id, co_so_id, ho_ten, email) values ('79000000-0000-0000-0000-000000000202', '79000000-0000-0000-0000-000000000101', 'Trung vai tro', 'so-079@test.local') $$,
  '23505',
  'Tài khoản giám sát không thể tham gia một trường.',
  'Tai khoan giam sat khong the dong thoi la nguoi dung truong'
);

set local role authenticated;
select set_config('request.jwt.claim.sub', '79000000-0000-0000-0000-000000000201', true);

select lives_ok(
  $$ select public.fn_admin_thu_hoi_tai_khoan_giam_sat('79000000-0000-0000-0000-000000000203') $$,
  'Admin thu hoi quyen can bo xa'
);

select set_config('request.jwt.claim.sub', '79000000-0000-0000-0000-000000000203', true);

select is(public.fn_giam_sat_co_the_xem_co_so('79000000-0000-0000-0000-000000000101'), false, 'Quyen da thu hoi khong con hieu luc');

set local role postgres;
update public.tai_khoan_giam_sat set valid_until = current_date - 1 where auth_user_id = '79000000-0000-0000-0000-000000000202';
set local role authenticated;
select set_config('request.jwt.claim.sub', '79000000-0000-0000-0000-000000000202', true);

select is(public.fn_giam_sat_co_the_xem_co_so('79000000-0000-0000-0000-000000000101'), false, 'Quyen het han khong con hieu luc');

select is(
  (select count(*) from public.fn_giam_sat_hien_tai()),
  0::bigint,
  'Ho so giam sat het han khong duoc tra ve'
);

select * from finish();
rollback;
