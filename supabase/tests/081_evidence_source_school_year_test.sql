begin;
\ir _bootstrap.pgtap

create extension if not exists pgtap with schema extensions;
set local search_path = public, extensions;
select no_plan();

insert into public.co_so_giao_duc(id, ten, ma_truong, loai_hinh, cap_hoc, trang_thai, tinh_thanh)
values (
  '81000000-0000-0000-0000-000000000101', 'Truong 081', 'T81-A', 'pho_thong',
  array['thcs']::public.cap_hoc[], 'active', 'Hà Nội'
);

insert into public.nam_hoc(id, co_so_id, ten, ngay_bat_dau, ngay_ket_thuc, trang_thai)
values ('81000000-0000-0000-0000-000000000111', '81000000-0000-0000-0000-000000000101',
        '2026-2027', '2026-09-01', '2027-05-31', 'dang_hoat_dong');

insert into auth.users(id, email, aud, role, email_confirmed_at, raw_user_meta_data, created_at, updated_at)
values
  ('81000000-0000-0000-0000-000000000201', 'principal-081@test.local', 'authenticated', 'authenticated', now(), '{}'::jsonb, now(), now()),
  ('81000000-0000-0000-0000-000000000202', 'teacher-081@test.local', 'authenticated', 'authenticated', now(), '{}'::jsonb, now(), now()),
  ('81000000-0000-0000-0000-000000000203', 'other-081@test.local', 'authenticated', 'authenticated', now(), '{}'::jsonb, now(), now());

insert into public.nguoi_dung(id, auth_user_id, co_so_id, ho_ten, email)
values
  ('81000000-0000-0000-0000-000000000301', '81000000-0000-0000-0000-000000000201', '81000000-0000-0000-0000-000000000101', 'Hieu truong 081', 'principal-081@test.local'),
  ('81000000-0000-0000-0000-000000000302', '81000000-0000-0000-0000-000000000202', '81000000-0000-0000-0000-000000000101', 'Giao vien 081', 'teacher-081@test.local'),
  ('81000000-0000-0000-0000-000000000303', '81000000-0000-0000-0000-000000000203', '81000000-0000-0000-0000-000000000101', 'Nguoi khac 081', 'other-081@test.local');

insert into public.nguoi_dung_vai_tro(nguoi_dung_id, vai_tro_id, co_so_id)
select '81000000-0000-0000-0000-000000000301'::uuid, id, '81000000-0000-0000-0000-000000000101'::uuid from public.vai_tro where ma = 'PRINCIPAL'
union all
select '81000000-0000-0000-0000-000000000302'::uuid, id, '81000000-0000-0000-0000-000000000101'::uuid from public.vai_tro where ma = 'TEACHER'
union all
select '81000000-0000-0000-0000-000000000303'::uuid, id, '81000000-0000-0000-0000-000000000101'::uuid from public.vai_tro where ma = 'TEACHER';

-- Giá trị mặc định theo ngày ban hành (năm học bắt đầu từ tháng 8).
alter table public.minh_chung disable trigger user;
alter table public.minh_chung enable trigger trg_minh_chung_chuan_hoa_nam_nguon;

insert into public.minh_chung(id, co_so_id, nam_hoc_id, ma, ten, duong_dan, nguoi_tai_len, ngay_ban_hanh)
values
  ('81000000-0000-0000-0000-000000000401', '81000000-0000-0000-0000-000000000101', '81000000-0000-0000-0000-000000000111', 'MC.1.1.01', 'Khong ngay', 'https://example.test/a', '81000000-0000-0000-0000-000000000302', null),
  ('81000000-0000-0000-0000-000000000402', '81000000-0000-0000-0000-000000000101', '81000000-0000-0000-0000-000000000111', 'MC.1.1.02', 'Thang 10 nam 2024', 'https://example.test/b', '81000000-0000-0000-0000-000000000302', '2024-10-05'),
  ('81000000-0000-0000-0000-000000000403', '81000000-0000-0000-0000-000000000101', '81000000-0000-0000-0000-000000000111', 'MC.1.1.03', 'Thang 3 nam 2025', 'https://example.test/c', '81000000-0000-0000-0000-000000000302', '2025-03-01'),
  ('81000000-0000-0000-0000-000000000404', '81000000-0000-0000-0000-000000000101', '81000000-0000-0000-0000-000000000111', 'MC.1.1.04', 'Van ban cu 2019', 'https://example.test/d', '81000000-0000-0000-0000-000000000302', '2019-06-01'),
  ('81000000-0000-0000-0000-000000000405', '81000000-0000-0000-0000-000000000101', '81000000-0000-0000-0000-000000000111', 'MC.1.1.05', 'Van ban nguoi khac', 'https://example.test/e', '81000000-0000-0000-0000-000000000303', null);

select is((select nam_bat_dau_nguon from public.minh_chung where id = '81000000-0000-0000-0000-000000000401'), 2026::smallint, 'Khong co ngay ban hanh: lay nam hoc dang danh gia');
select is((select nam_bat_dau_nguon from public.minh_chung where id = '81000000-0000-0000-0000-000000000402'), 2024::smallint, 'Ban hanh thang 10/2024 thuoc nam hoc 2024-2025');
select is((select nam_bat_dau_nguon from public.minh_chung where id = '81000000-0000-0000-0000-000000000403'), 2024::smallint, 'Ban hanh thang 3/2025 van thuoc nam hoc 2024-2025');
select is((select nam_bat_dau_nguon from public.minh_chung where id = '81000000-0000-0000-0000-000000000404'), 2026::smallint, 'Van ban ngoai cua so 3 nam duoc gan vao nam hoc dang danh gia');

select throws_ok(
  $$ update public.minh_chung set nam_bat_dau_nguon = 2022 where id = '81000000-0000-0000-0000-000000000401' $$,
  '23514',
  'Năm học của minh chứng chỉ được là năm học đang đánh giá hoặc 3 năm học liền kề trước đó.',
  'Khong nhan nam hoc xa hon 3 nam'
);

select throws_ok(
  $$ update public.minh_chung set nam_bat_dau_nguon = 2027 where id = '81000000-0000-0000-0000-000000000401' $$,
  '23514',
  'Năm học của minh chứng chỉ được là năm học đang đánh giá hoặc 3 năm học liền kề trước đó.',
  'Khong nhan nam hoc tuong lai'
);

select lives_ok(
  $$ update public.minh_chung set nam_bat_dau_nguon = 2023 where id = '81000000-0000-0000-0000-000000000401' $$,
  'Nhan nam hoc 2023-2024 (3 nam truoc)'
);

-- Hàm đổi năm học của minh chứng: người tải lên hoặc quản lý.
set local role authenticated;
select set_config('request.jwt.claim.role', 'authenticated', true);
select set_config('request.jwt.claim.sub', '81000000-0000-0000-0000-000000000202', true);

select lives_ok(
  $$ select public.fn_dat_nam_hoc_nguon_minh_chung('81000000-0000-0000-0000-000000000402', 2025::smallint) $$,
  'Nguoi tai len doi duoc nam hoc cua minh chung cua minh'
);

select throws_ok(
  $$ select public.fn_dat_nam_hoc_nguon_minh_chung('81000000-0000-0000-0000-000000000405', 2025::smallint) $$,
  '42501',
  'Bạn không có quyền đổi năm học của minh chứng này.',
  'Giao vien khong doi duoc nam hoc cua minh chung nguoi khac'
);

select set_config('request.jwt.claim.sub', '81000000-0000-0000-0000-000000000201', true);

select lives_ok(
  $$ select public.fn_dat_nam_hoc_nguon_minh_chung('81000000-0000-0000-0000-000000000405', 2025::smallint) $$,
  'Hieu truong doi duoc nam hoc cua moi minh chung trong don vi'
);

select throws_ok(
  $$ select public.fn_dat_nam_hoc_nguon_minh_chung('81000000-0000-0000-0000-000000000405', 2021::smallint) $$,
  '23514',
  'Năm học của minh chứng chỉ được là năm học đang đánh giá hoặc 3 năm học liền kề trước đó.',
  'Ham doi nam hoc cung ap dung gioi han 3 nam'
);

select * from finish();
rollback;
