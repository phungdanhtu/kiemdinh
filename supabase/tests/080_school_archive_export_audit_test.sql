begin;
\ir _bootstrap.pgtap

create extension if not exists pgtap with schema extensions;
set local search_path = public, extensions;
select no_plan();

insert into public.co_so_giao_duc(id, ten, ma_truong, loai_hinh, cap_hoc, trang_thai, tinh_thanh)
values
  ('80000000-0000-0000-0000-000000000101', 'Truong 080 A', 'T80-A', 'pho_thong', array['thcs']::public.cap_hoc[], 'active', 'Hà Nội'),
  ('80000000-0000-0000-0000-000000000102', 'Truong 080 B', 'T80-B', 'pho_thong', array['thcs']::public.cap_hoc[], 'active', 'Hà Nội');

insert into public.nam_hoc(id, co_so_id, ten, ngay_bat_dau, ngay_ket_thuc, trang_thai)
values
  ('80000000-0000-0000-0000-000000000111', '80000000-0000-0000-0000-000000000101', '2097-2098', '2097-08-01', '2098-07-31', 'dang_hoat_dong'),
  ('80000000-0000-0000-0000-000000000112', '80000000-0000-0000-0000-000000000102', '2097-2098', '2097-08-01', '2098-07-31', 'dang_hoat_dong');

insert into auth.users(id, email, aud, role, email_confirmed_at, raw_user_meta_data, created_at, updated_at)
values
  ('80000000-0000-0000-0000-000000000201', 'principal-080@test.local', 'authenticated', 'authenticated', now(), '{}'::jsonb, now(), now()),
  ('80000000-0000-0000-0000-000000000202', 'teacher-080@test.local', 'authenticated', 'authenticated', now(), '{}'::jsonb, now(), now());

insert into public.nguoi_dung(id, auth_user_id, co_so_id, ho_ten, email)
values
  ('80000000-0000-0000-0000-000000000301', '80000000-0000-0000-0000-000000000201', '80000000-0000-0000-0000-000000000101', 'Hieu truong 080', 'principal-080@test.local'),
  ('80000000-0000-0000-0000-000000000302', '80000000-0000-0000-0000-000000000202', '80000000-0000-0000-0000-000000000101', 'Giao vien 080', 'teacher-080@test.local');

insert into public.nguoi_dung_vai_tro(nguoi_dung_id, vai_tro_id, co_so_id)
select '80000000-0000-0000-0000-000000000301'::uuid, id, '80000000-0000-0000-0000-000000000101'::uuid from public.vai_tro where ma = 'PRINCIPAL'
union all
select '80000000-0000-0000-0000-000000000302'::uuid, id, '80000000-0000-0000-0000-000000000101'::uuid from public.vai_tro where ma = 'TEACHER';

set local role authenticated;
select set_config('request.jwt.claim.role', 'authenticated', true);
select set_config('request.jwt.claim.sub', '80000000-0000-0000-0000-000000000202', true);

select throws_ok(
  $$ select public.fn_ghi_nhat_ky_xuat_luu_tru('80000000-0000-0000-0000-000000000111', 'thcs') $$,
  '42501',
  'Bạn không có quyền xuất gói lưu trữ.',
  'Giao vien khong xuat duoc goi luu tru'
);

select set_config('request.jwt.claim.sub', '80000000-0000-0000-0000-000000000201', true);

select throws_ok(
  $$ select public.fn_ghi_nhat_ky_xuat_luu_tru('80000000-0000-0000-0000-000000000112', 'thcs') $$,
  'P0002',
  'Không tìm thấy năm học của đơn vị.',
  'Khong xuat duoc nam hoc cua truong khac'
);

select lives_ok(
  $$ select public.fn_ghi_nhat_ky_xuat_luu_tru('80000000-0000-0000-0000-000000000111', 'thcs') $$,
  'Hieu truong ghi nhat ky xuat goi luu tru'
);

set local role postgres;

select is(
  (
    select count(*) from public.nhat_ky_truy_cap log
    where log.hanh_dong = 'SCHOOL_ARCHIVE_EXPORTED'
      and log.co_so_id = '80000000-0000-0000-0000-000000000101'
      and log.nguoi_dung_id = '80000000-0000-0000-0000-000000000301'
      and log.du_lieu_moi ->> 'cap_hoc' = 'thcs'
  ),
  1::bigint,
  'Nhat ky ghi dung nguoi xuat, truong va cap hoc'
);

select * from finish();
rollback;
