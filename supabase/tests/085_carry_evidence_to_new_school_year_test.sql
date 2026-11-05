begin;
\ir _bootstrap.pgtap

create extension if not exists pgtap with schema extensions;
set local search_path = public, extensions;
select no_plan();

insert into public.co_so_giao_duc(id, ten, ma_truong, loai_hinh, cap_hoc, trang_thai, tinh_thanh)
values (
  '85000000-0000-0000-0000-000000000101', 'Truong 085', 'T85-A', 'pho_thong',
  array['thcs']::public.cap_hoc[], 'active', 'Hà Nội'
);

insert into public.nam_hoc(id, co_so_id, ten, ngay_bat_dau, ngay_ket_thuc, trang_thai)
values
  ('85000000-0000-0000-0000-000000000110', '85000000-0000-0000-0000-000000000101',
   '2027-2028', '2027-09-01', '2028-05-31', 'luu_tru'),
  ('85000000-0000-0000-0000-000000000111', '85000000-0000-0000-0000-000000000101',
   '2028-2029', '2028-09-01', '2029-05-31', 'dang_hoat_dong');

insert into auth.users(id, email, aud, role, email_confirmed_at, raw_user_meta_data, created_at, updated_at)
values
  ('85000000-0000-0000-0000-000000000201', 'principal-085@test.local', 'authenticated', 'authenticated', now(), '{}'::jsonb, now(), now()),
  ('85000000-0000-0000-0000-000000000202', 'teacher-085@test.local', 'authenticated', 'authenticated', now(), '{}'::jsonb, now(), now());

insert into public.nguoi_dung(id, auth_user_id, co_so_id, ho_ten, email)
values
  ('85000000-0000-0000-0000-000000000301', '85000000-0000-0000-0000-000000000201', '85000000-0000-0000-0000-000000000101', 'Hieu truong 085', 'principal-085@test.local'),
  ('85000000-0000-0000-0000-000000000302', '85000000-0000-0000-0000-000000000202', '85000000-0000-0000-0000-000000000101', 'Giao vien 085', 'teacher-085@test.local');

insert into public.nguoi_dung_vai_tro(nguoi_dung_id, vai_tro_id, co_so_id)
select '85000000-0000-0000-0000-000000000301'::uuid, id, '85000000-0000-0000-0000-000000000101'::uuid from public.vai_tro where ma = 'PRINCIPAL'
union all
select '85000000-0000-0000-0000-000000000302'::uuid, id, '85000000-0000-0000-0000-000000000101'::uuid from public.vai_tro where ma = 'TEACHER';

select set_config('test.criterion', (
  select criterion.id::text from public.v_tieu_chi_nam_hoc criterion
  where criterion.nam_hoc_id = '85000000-0000-0000-0000-000000000110' order by criterion.ma limit 1
), false);

alter table public.minh_chung disable trigger user;
alter table public.minh_chung enable trigger trg_minh_chung_chuan_hoa_nam_nguon;
alter table public.minh_chung_tieu_chi disable trigger user;
alter table public.tu_danh_gia disable trigger user;
alter table public.tu_danh_gia_minh_chung disable trigger user;

-- Minh chứng ở năm học 2025-2026.
insert into public.minh_chung(
  id, co_so_id, nam_hoc_id, ma, ten, storage_path, hash_tep, kich_thuoc, loai_tep,
  trang_thai_xac_minh, nam_bat_dau_nguon
) values
  ('85000000-0000-0000-0000-000000000401', '85000000-0000-0000-0000-000000000101', '85000000-0000-0000-0000-000000000110',
   'MC.1.1.01', 'Bien ban 2025', '85000000-0000-0000-0000-000000000101/85000000-0000-0000-0000-000000000110/a.pdf',
   repeat('a', 64), 100, 'application/pdf', 'da_xac_minh', 2027),
  ('85000000-0000-0000-0000-000000000402', '85000000-0000-0000-0000-000000000101', '85000000-0000-0000-0000-000000000110',
   'MC.1.1.02', 'Ke hoach 2023', '85000000-0000-0000-0000-000000000101/85000000-0000-0000-0000-000000000110/b.pdf',
   repeat('b', 64), 100, 'application/pdf', 'cho_xac_minh', 2025),
  ('85000000-0000-0000-0000-000000000403', '85000000-0000-0000-0000-000000000101', '85000000-0000-0000-0000-000000000110',
   'MC.1.1.03', 'Van ban 2022', '85000000-0000-0000-0000-000000000101/85000000-0000-0000-0000-000000000110/c.pdf',
   repeat('c', 64), 100, 'application/pdf', 'da_xac_minh', 2024),
  ('85000000-0000-0000-0000-000000000404', '85000000-0000-0000-0000-000000000101', '85000000-0000-0000-0000-000000000110',
   'MC.1.1.04', 'Bi tu choi', '85000000-0000-0000-0000-000000000101/85000000-0000-0000-0000-000000000110/d.pdf',
   repeat('d', 64), 100, 'application/pdf', 'tu_choi', 2027);

insert into public.minh_chung_tieu_chi(minh_chung_id, tieu_chi_id, la_tieu_chi_goc)
select evidence.id, current_setting('test.criterion')::uuid, true
from public.minh_chung evidence where evidence.nam_hoc_id = '85000000-0000-0000-0000-000000000110';

-- Bản tự đánh giá năm cũ có gắn minh chứng, và bản kế thừa ở năm mới.
insert into public.tu_danh_gia(id, co_so_id, nam_hoc_id, tieu_chi_id, cap_hoc, trang_thai)
values
  ('85000000-0000-0000-0000-000000000501', '85000000-0000-0000-0000-000000000101', '85000000-0000-0000-0000-000000000110',
   current_setting('test.criterion')::uuid, 'thcs', 'da_duyet');

insert into public.tu_danh_gia(id, co_so_id, nam_hoc_id, tieu_chi_id, cap_hoc, trang_thai, ke_thua_tu_id)
values
  ('85000000-0000-0000-0000-000000000502', '85000000-0000-0000-0000-000000000101', '85000000-0000-0000-0000-000000000111',
   current_setting('test.criterion')::uuid, 'thcs', 'ke_thua_cho_cap_nhat', '85000000-0000-0000-0000-000000000501');

insert into public.tu_danh_gia_minh_chung(co_so_id, nam_hoc_id, tu_danh_gia_id, minh_chung_id)
values ('85000000-0000-0000-0000-000000000101', '85000000-0000-0000-0000-000000000110',
        '85000000-0000-0000-0000-000000000501', '85000000-0000-0000-0000-000000000401');

set local role authenticated;
select set_config('request.jwt.claim.role', 'authenticated', true);
select set_config('request.jwt.claim.sub', '85000000-0000-0000-0000-000000000202', true);

select throws_ok(
  $$ select * from public.fn_danh_sach_minh_chung_co_the_mang_sang('85000000-0000-0000-0000-000000000111') $$,
  '42501',
  'Chỉ nhóm quản lý được mang minh chứng sang năm học mới.',
  'Giao vien khong xem duoc danh sach mang sang'
);

select throws_ok(
  $$ select public.fn_mang_minh_chung_sang_nam_hoc('85000000-0000-0000-0000-000000000111') $$,
  '42501',
  'Chỉ nhóm quản lý được mang minh chứng sang năm học mới.',
  'Giao vien khong mang duoc minh chung'
);

select set_config('request.jwt.claim.sub', '85000000-0000-0000-0000-000000000201', true);

select is(
  (select count(*) from public.fn_danh_sach_minh_chung_co_the_mang_sang('85000000-0000-0000-0000-000000000111')),
  2::bigint,
  'Chi liet ke minh chung trong cua so 3 nam, loai tu choi va ngoai cua so'
);

select is(
  (public.fn_mang_minh_chung_sang_nam_hoc('85000000-0000-0000-0000-000000000111') ->> 'mang_sang')::integer,
  2,
  'Mang sang 2 minh chung'
);

set local role postgres;

select is(
  (select count(*) from public.minh_chung where nam_hoc_id = '85000000-0000-0000-0000-000000000111'
     and nguon_minh_chung_id is not null),
  2::bigint,
  'Nam moi co 2 ban ghi mang sang'
);

select is(
  (select concat_ws('|', carried.storage_path = source.storage_path, carried.hash_tep = source.hash_tep,
                    carried.trang_thai_xac_minh, carried.nam_bat_dau_nguon, carried.ma = source.ma)
   from public.minh_chung carried join public.minh_chung source on source.id = carried.nguon_minh_chung_id
   where source.id = '85000000-0000-0000-0000-000000000401'),
  't|t|da_xac_minh|2027|t',
  'Ban mang sang dung cung tep, giu trang thai xac minh, nhan nam hoc va giu nguyen ma (migration 090)'
);

select is(
  (select carried.trang_thai_xac_minh::text from public.minh_chung carried
   where carried.nguon_minh_chung_id = '85000000-0000-0000-0000-000000000402'),
  'cho_xac_minh',
  'Minh chung chua xac minh van chua xac minh sau khi mang sang'
);

select is(
  (select count(*) from public.minh_chung_tieu_chi link
   join public.minh_chung carried on carried.id = link.minh_chung_id
   where carried.nam_hoc_id = '85000000-0000-0000-0000-000000000111'
     and link.la_tieu_chi_goc),
  2::bigint,
  'Moi ban mang sang co dung mot tieu chi goc'
);

select is(
  (select count(*) from public.tu_danh_gia_minh_chung link
   join public.minh_chung carried on carried.id = link.minh_chung_id
   where link.tu_danh_gia_id = '85000000-0000-0000-0000-000000000502'
     and carried.nguon_minh_chung_id = '85000000-0000-0000-0000-000000000401'),
  1::bigint,
  'Minh chung mang sang duoc gan lai vao ban tu danh gia ke thua'
);

select is(
  (select count(*) from public.minh_chung where id in (
    '85000000-0000-0000-0000-000000000403', '85000000-0000-0000-0000-000000000404')
    and nam_hoc_id = '85000000-0000-0000-0000-000000000110'),
  2::bigint,
  'Minh chung goc o nam cu van nguyen ven'
);

-- Chạy lại không tạo trùng.
set local role authenticated;
select set_config('request.jwt.claim.sub', '85000000-0000-0000-0000-000000000201', true);

select is(
  public.fn_mang_minh_chung_sang_nam_hoc('85000000-0000-0000-0000-000000000111') ->> 'mang_sang',
  '0',
  'Chay lai khong mang trung'
);

select is(
  (public.fn_mang_minh_chung_sang_nam_hoc('85000000-0000-0000-0000-000000000111') ->> 'da_co')::integer,
  2,
  'Chay lai bao 2 minh chung da co'
);

select * from finish();
rollback;
