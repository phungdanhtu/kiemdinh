begin;
\ir _bootstrap.pgtap

create extension if not exists pgtap with schema extensions;
set local search_path = public, extensions;
select no_plan();

-- 1. Hàm quy tắc theo năm học đánh giá
select is(public.fn_so_nam_lien_ke_minh_chung(2020), 3, 'Truoc giai doan chuyen tiep: 3 nam lien ke');
select is(public.fn_so_nam_lien_ke_minh_chung(2026), 3, '2026-2027: 3 nam lien ke');
select is(public.fn_so_nam_lien_ke_minh_chung(2027), 3, '2027-2028: 3 nam lien ke');
select is(public.fn_so_nam_lien_ke_minh_chung(2028), 3, '2028-2029: 3 nam lien ke');
select is(public.fn_so_nam_lien_ke_minh_chung(2029), 0, '2029-2030: chi tinh nam hien tai');
select is(public.fn_so_nam_lien_ke_minh_chung(2035), 0, 'Cac nam sau 2029 cung chi tinh nam hien tai');

insert into public.co_so_giao_duc(id, ten, ma_truong, loai_hinh, cap_hoc, trang_thai, tinh_thanh)
values (
  '86000000-0000-0000-0000-000000000101', 'Truong 086', 'T86-A', 'pho_thong',
  array['thcs']::public.cap_hoc[], 'active', 'Hà Nội'
);

insert into public.nam_hoc(id, co_so_id, ten, ngay_bat_dau, ngay_ket_thuc, trang_thai)
values
  ('86000000-0000-0000-0000-000000000110', '86000000-0000-0000-0000-000000000101',
   '2028-2029', '2028-09-01', '2029-05-31', 'luu_tru'),
  ('86000000-0000-0000-0000-000000000111', '86000000-0000-0000-0000-000000000101',
   '2029-2030', '2029-09-01', '2030-05-31', 'dang_hoat_dong');

insert into auth.users(id, email, aud, role, email_confirmed_at, raw_user_meta_data, created_at, updated_at)
values
  ('86000000-0000-0000-0000-000000000201', 'principal-086@test.local', 'authenticated', 'authenticated', now(), '{}'::jsonb, now(), now()),
  ('86000000-0000-0000-0000-000000000202', 'admin-086@test.local', 'authenticated', 'authenticated', now(), '{}'::jsonb, now(), now());

insert into public.nguoi_dung(id, auth_user_id, co_so_id, ho_ten, email)
values
  ('86000000-0000-0000-0000-000000000301', '86000000-0000-0000-0000-000000000201', '86000000-0000-0000-0000-000000000101', 'Hieu truong 086', 'principal-086@test.local'),
  ('86000000-0000-0000-0000-000000000302', '86000000-0000-0000-0000-000000000202', '86000000-0000-0000-0000-000000000101', 'Quan tri 086', 'admin-086@test.local');

insert into public.nguoi_dung_vai_tro(nguoi_dung_id, vai_tro_id, co_so_id)
select '86000000-0000-0000-0000-000000000301'::uuid, id, '86000000-0000-0000-0000-000000000101'::uuid from public.vai_tro where ma = 'PRINCIPAL'
union all
select '86000000-0000-0000-0000-000000000302'::uuid, id, '86000000-0000-0000-0000-000000000101'::uuid from public.vai_tro where ma = 'SYSTEM_ADMIN';

alter table public.minh_chung disable trigger user;
alter table public.minh_chung enable trigger trg_minh_chung_chuan_hoa_nam_nguon;

-- 2. Nhãn năm học trong năm 2029-2030: chỉ nhận năm hiện tại.
insert into public.minh_chung(id, co_so_id, nam_hoc_id, ma, ten, duong_dan, ngay_ban_hanh)
values
  -- Văn bản ban hành lâu năm nhưng còn hiệu lực: gán vào năm hiện tại (cách A).
  ('86000000-0000-0000-0000-000000000401', '86000000-0000-0000-0000-000000000101', '86000000-0000-0000-0000-000000000111',
   'MC.1.1.01', 'Quy che ban hanh 2025', 'https://example.test/a', date '2025-10-01');

select is(
  (select nam_bat_dau_nguon from public.minh_chung where id = '86000000-0000-0000-0000-000000000401'),
  2029::smallint,
  'Van ban ban hanh lau nam duoc gan nhan nam hien tai'
);

select throws_ok(
  $$ insert into public.minh_chung(co_so_id, nam_hoc_id, ma, ten, duong_dan, nam_bat_dau_nguon)
     values ('86000000-0000-0000-0000-000000000101', '86000000-0000-0000-0000-000000000111',
             'MC.1.1.02', 'Nhan nam truoc', 'https://example.test/b', 2028) $$,
  '23514',
  'Từ năm học này minh chứng chỉ được tính theo năm học hiện tại.',
  'Khong nhan nhan nam truoc tu nam hoc 2029-2030'
);

-- Năm học 2028-2029 vẫn còn cửa sổ 3 năm.
select lives_ok(
  $$ insert into public.minh_chung(id, co_so_id, nam_hoc_id, ma, ten, duong_dan, nam_bat_dau_nguon)
     values ('86000000-0000-0000-0000-000000000402', '86000000-0000-0000-0000-000000000101',
             '86000000-0000-0000-0000-000000000110', 'MC.1.1.03', 'Nam 2026 trong cua so 2028-2029',
             'https://example.test/c', 2025) $$,
  'Nam hoc 2028-2029 van nhan nhan 3 nam truoc do'
);

select throws_ok(
  $$ insert into public.minh_chung(co_so_id, nam_hoc_id, ma, ten, duong_dan, nam_bat_dau_nguon)
     values ('86000000-0000-0000-0000-000000000101', '86000000-0000-0000-0000-000000000110',
             'MC.1.1.04', 'Ngoai cua so', 'https://example.test/d', 2024) $$,
  '23514',
  'Năm học của minh chứng chỉ được là năm học đang đánh giá hoặc 3 năm học liền kề trước đó.',
  'Nam hoc 2028-2029 khong nhan nhan qua 3 nam'
);

-- 3. Độ phủ và mang sang trong năm 2029-2030
set local role authenticated;
select set_config('request.jwt.claim.role', 'authenticated', true);
select set_config('request.jwt.claim.sub', '86000000-0000-0000-0000-000000000201', true);

select is(
  (select count(distinct nam_bat_dau) from public.fn_bao_cao_do_phu_minh_chung('86000000-0000-0000-0000-000000000111')),
  1::bigint,
  'Do phu nam 2029-2030 chi co mot cot nam hoc'
);

select is(
  (select count(distinct nam_bat_dau) from public.fn_bao_cao_do_phu_minh_chung('86000000-0000-0000-0000-000000000110')),
  4::bigint,
  'Do phu nam 2028-2029 van co 4 cot nam hoc'
);

select is(
  (select count(*) from public.fn_danh_sach_minh_chung_co_the_mang_sang('86000000-0000-0000-0000-000000000111')),
  0::bigint,
  'Nam 2029-2030 khong co minh chung de mang sang'
);

select throws_ok(
  $$ select public.fn_mang_minh_chung_sang_nam_hoc('86000000-0000-0000-0000-000000000111') $$,
  '22023',
  'Từ năm học này minh chứng chỉ được tính theo năm học hiện tại nên không mang minh chứng sang.',
  'Khong mang minh chung sang tu nam hoc 2029-2030'
);

select is(
  (select so_nam_lien_ke from public.fn_quy_dinh_minh_chung_theo_nam(2029)),
  0,
  'Giao dien doc duoc quy dinh theo nam'
);

-- 4. Quản trị quy định
select throws_ok(
  $$ select * from public.fn_admin_danh_sach_quy_dinh_cua_so_minh_chung() $$,
  '42501',
  'Tai khoan khong co quyen quan tri he thong.',
  'Hieu truong khong xem duoc quy dinh quan tri'
);

select set_config('request.jwt.claim.sub', '86000000-0000-0000-0000-000000000202', true);

select is(
  (select count(*) from public.fn_admin_danh_sach_quy_dinh_cua_so_minh_chung()),
  2::bigint,
  'Quan tri xem duoc 2 quy dinh mac dinh'
);

select throws_ok(
  $$ select public.fn_admin_luu_quy_dinh_cua_so_minh_chung(null, 2030::smallint, null, 1::smallint, 'Trung') $$,
  '23505',
  'Khoảng năm học trùng với một quy định khác.',
  'Khong cho khoang nam hoc trung nhau'
);

select lives_ok(
  $$ select public.fn_admin_luu_quy_dinh_cua_so_minh_chung(
       (select id from public.fn_admin_danh_sach_quy_dinh_cua_so_minh_chung() where tu_nam_bat_dau = 2029),
       2029::smallint, null, 1::smallint, 'Thu doi quy dinh') $$,
  'Quan tri sua duoc quy dinh'
);

select is(public.fn_so_nam_lien_ke_minh_chung(2030), 1, 'Quy dinh sua co hieu luc ngay');

select * from finish();
rollback;
