begin;
\ir _bootstrap.pgtap

create extension if not exists pgtap with schema extensions;
set local search_path = public, extensions;
select no_plan();

insert into public.co_so_giao_duc(id, ten, ma_truong, loai_hinh, cap_hoc, trang_thai, tinh_thanh, phuong_xa)
values (
  '84000000-0000-0000-0000-000000000101', 'Truong 084', 'T84-A', 'pho_thong',
  array['thcs']::public.cap_hoc[], 'active', 'Hà Nội', 'Phuong 084'
);

insert into public.nam_hoc(id, co_so_id, ten, ngay_bat_dau, ngay_ket_thuc, trang_thai)
values ('84000000-0000-0000-0000-000000000111', '84000000-0000-0000-0000-000000000101',
        '2026-2027', '2026-09-01', '2027-05-31', 'dang_hoat_dong');

insert into auth.users(id, email, aud, role, email_confirmed_at, raw_user_meta_data, created_at, updated_at)
values
  ('84000000-0000-0000-0000-000000000201', 'principal-084@test.local', 'authenticated', 'authenticated', now(), '{}'::jsonb, now(), now()),
  ('84000000-0000-0000-0000-000000000202', 'so-084@test.local', 'authenticated', 'authenticated', now(), '{}'::jsonb, now(), now()),
  ('84000000-0000-0000-0000-000000000203', 'so-qn-084@test.local', 'authenticated', 'authenticated', now(), '{}'::jsonb, now(), now());

insert into public.nguoi_dung(id, auth_user_id, co_so_id, ho_ten, email)
values ('84000000-0000-0000-0000-000000000301', '84000000-0000-0000-0000-000000000201',
        '84000000-0000-0000-0000-000000000101', 'Hieu truong 084', 'principal-084@test.local');

insert into public.nguoi_dung_vai_tro(nguoi_dung_id, vai_tro_id, co_so_id)
select '84000000-0000-0000-0000-000000000301'::uuid, id, '84000000-0000-0000-0000-000000000101'::uuid
from public.vai_tro where ma = 'PRINCIPAL';

insert into public.tai_khoan_giam_sat(auth_user_id, vai_tro, tinh_thanh)
values
  ('84000000-0000-0000-0000-000000000202', 'PROVINCE_OFFICER', 'Hà Nội'),
  ('84000000-0000-0000-0000-000000000203', 'PROVINCE_OFFICER', 'Quảng Ninh');

select set_config('test.criterion', (
  select criterion.id::text from public.v_tieu_chi_nam_hoc criterion
  where criterion.nam_hoc_id = '84000000-0000-0000-0000-000000000111' order by criterion.ma limit 1
), false);
select set_config('test.criteria_count', (
  select count(*)::text from public.v_tieu_chi_nam_hoc where nam_hoc_id = '84000000-0000-0000-0000-000000000111'
), false);

alter table public.minh_chung disable trigger user;
alter table public.minh_chung enable trigger trg_minh_chung_chuan_hoa_nam_nguon;
alter table public.minh_chung_tieu_chi disable trigger user;

insert into public.minh_chung(id, co_so_id, nam_hoc_id, ma, ten, duong_dan, trang_thai_xac_minh, nam_bat_dau_nguon)
values
  ('84000000-0000-0000-0000-000000000401', '84000000-0000-0000-0000-000000000101', '84000000-0000-0000-0000-000000000111', 'MC.1.1.01', 'Nam nay', 'https://example.test/a', 'da_xac_minh', 2026),
  ('84000000-0000-0000-0000-000000000402', '84000000-0000-0000-0000-000000000101', '84000000-0000-0000-0000-000000000111', 'MC.1.1.02', 'Nam 2024 xac minh', 'https://example.test/b', 'da_xac_minh', 2024),
  ('84000000-0000-0000-0000-000000000403', '84000000-0000-0000-0000-000000000101', '84000000-0000-0000-0000-000000000111', 'MC.1.1.03', 'Nam 2024 cho xac minh', 'https://example.test/c', 'cho_xac_minh', 2024);

insert into public.minh_chung_tieu_chi(minh_chung_id, tieu_chi_id, la_tieu_chi_goc)
select evidence.id, current_setting('test.criterion')::uuid, true
from public.minh_chung evidence
where evidence.id in (
  '84000000-0000-0000-0000-000000000401',
  '84000000-0000-0000-0000-000000000402',
  '84000000-0000-0000-0000-000000000403'
);

set local role authenticated;
select set_config('request.jwt.claim.role', 'authenticated', true);
select set_config('request.jwt.claim.sub', '84000000-0000-0000-0000-000000000201', true);

select is(
  (select count(*) from public.fn_bao_cao_do_phu_minh_chung('84000000-0000-0000-0000-000000000111')),
  (current_setting('test.criteria_count')::bigint * 4),
  'Bao cao do phu co 4 nam hoc cho moi tieu chi'
);

select is(
  (select so_minh_chung::text || '/' || so_hop_le::text
   from public.fn_bao_cao_do_phu_minh_chung('84000000-0000-0000-0000-000000000111')
   where tieu_chi_id = current_setting('test.criterion')::uuid and nam_bat_dau = 2024),
  '2/1',
  'Nam 2024: 2 minh chung, 1 da xac minh con hieu luc'
);

select is(
  (select so_minh_chung::text || '/' || so_hop_le::text
   from public.fn_bao_cao_do_phu_minh_chung('84000000-0000-0000-0000-000000000111')
   where tieu_chi_id = current_setting('test.criterion')::uuid and nam_bat_dau = 2026),
  '1/1',
  'Nam dang danh gia: 1 minh chung hop le'
);

select is(
  (select so_minh_chung::text || '/' || so_hop_le::text
   from public.fn_bao_cao_do_phu_minh_chung('84000000-0000-0000-0000-000000000111')
   where tieu_chi_id = current_setting('test.criterion')::uuid and nam_bat_dau = 2025),
  '0/0',
  'Nam 2025 chua co minh chung'
);

-- Tài khoản giám sát xem độ phủ; tỉnh khác bị từ chối.
select set_config('request.jwt.claim.sub', '84000000-0000-0000-0000-000000000202', true);

select is(
  (select count(*) from public.fn_giam_sat_do_phu_minh_chung(
    '84000000-0000-0000-0000-000000000101', '84000000-0000-0000-0000-000000000111')),
  (current_setting('test.criteria_count')::bigint * 4),
  'So xem duoc do phu minh chung cua truong trong tinh'
);

select is(
  (select count(*) from public.fn_giam_sat_danh_sach_minh_chung(
    '84000000-0000-0000-0000-000000000101', '84000000-0000-0000-0000-000000000111', 25, 0, 2024::smallint)),
  2::bigint,
  'Loc danh sach minh chung giam sat theo nam hoc cua minh chung'
);

select is(
  (select nam_bat_dau_nguon from public.fn_giam_sat_danh_sach_minh_chung(
    '84000000-0000-0000-0000-000000000101', '84000000-0000-0000-0000-000000000111', 25, 0, 2026::smallint)),
  2026::smallint,
  'Danh sach giam sat tra ve nhan nam hoc'
);

select set_config('request.jwt.claim.sub', '84000000-0000-0000-0000-000000000203', true);

select throws_ok(
  $$ select * from public.fn_giam_sat_do_phu_minh_chung(
    '84000000-0000-0000-0000-000000000101', '84000000-0000-0000-0000-000000000111') $$,
  '42501',
  'Bạn không có quyền xem dữ liệu của đơn vị này.',
  'Sở tỉnh khác không xem được độ phủ'
);

select * from finish();
rollback;
