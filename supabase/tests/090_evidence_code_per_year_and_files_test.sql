begin;
\ir _bootstrap.pgtap

create extension if not exists pgtap with schema extensions;
set local search_path = public, extensions;
select no_plan();

insert into public.co_so_giao_duc(id, ten, ma_truong, loai_hinh, cap_hoc, trang_thai, tinh_thanh)
values
  ('90000000-0000-0000-0000-000000000101', 'Truong 090 A', 'T90-A', 'pho_thong', array['thcs']::public.cap_hoc[], 'active', 'Hà Nội'),
  ('90000000-0000-0000-0000-000000000102', 'Truong 090 B', 'T90-B', 'pho_thong', array['thcs']::public.cap_hoc[], 'active', 'Hà Nội');

insert into public.nam_hoc(id, co_so_id, ten, ngay_bat_dau, ngay_ket_thuc, trang_thai)
values
  ('90000000-0000-0000-0000-000000000110', '90000000-0000-0000-0000-000000000101', '2026-2027', '2026-09-01', '2027-05-31', 'luu_tru'),
  ('90000000-0000-0000-0000-000000000111', '90000000-0000-0000-0000-000000000101', '2027-2028', '2027-09-01', '2028-05-31', 'luu_tru'),
  ('90000000-0000-0000-0000-000000000112', '90000000-0000-0000-0000-000000000101', '2028-2029', '2028-09-01', '2029-05-31', 'dang_hoat_dong');

insert into auth.users(id, email, aud, role, email_confirmed_at, raw_user_meta_data, created_at, updated_at)
values
  ('90000000-0000-0000-0000-000000000201', 'principal-090@test.local', 'authenticated', 'authenticated', now(), '{}'::jsonb, now(), now()),
  ('90000000-0000-0000-0000-000000000202', 'other-090@test.local', 'authenticated', 'authenticated', now(), '{}'::jsonb, now(), now());

insert into public.nguoi_dung(id, auth_user_id, co_so_id, ho_ten, email)
values
  ('90000000-0000-0000-0000-000000000301', '90000000-0000-0000-0000-000000000201', '90000000-0000-0000-0000-000000000101', 'Hieu truong 090', 'principal-090@test.local'),
  ('90000000-0000-0000-0000-000000000302', '90000000-0000-0000-0000-000000000202', '90000000-0000-0000-0000-000000000102', 'Truong khac 090', 'other-090@test.local');

insert into public.nguoi_dung_vai_tro(nguoi_dung_id, vai_tro_id, co_so_id)
select '90000000-0000-0000-0000-000000000301'::uuid, id, '90000000-0000-0000-0000-000000000101'::uuid from public.vai_tro where ma = 'PRINCIPAL'
union all
select '90000000-0000-0000-0000-000000000302'::uuid, id, '90000000-0000-0000-0000-000000000102'::uuid from public.vai_tro where ma = 'PRINCIPAL';

select set_config('test.criterion', (
  select criterion.id::text from public.v_tieu_chi_nam_hoc criterion
  where criterion.nam_hoc_id = '90000000-0000-0000-0000-000000000110' order by criterion.ma limit 1
), false);

alter table public.minh_chung_tieu_chi disable trigger user;
alter table public.tu_danh_gia disable trigger user;
alter table public.tu_danh_gia_minh_chung disable trigger user;

-- K-Q2: cùng một mã ở hai năm học. Năm mới hơn đã xác minh, năm cũ chưa xác minh.
insert into public.minh_chung(
  id, co_so_id, nam_hoc_id, ma, ten, storage_path, hash_tep, kich_thuoc, loai_tep,
  trang_thai_xac_minh, nam_bat_dau_nguon
) values
  ('90000000-0000-0000-0000-000000000401', '90000000-0000-0000-0000-000000000101', '90000000-0000-0000-0000-000000000110',
   'MC.1.1.01', 'Ke hoach 2026', '90000000-0000-0000-0000-000000000101/90000000-0000-0000-0000-000000000110/a.pdf',
   repeat('a', 64), 100, 'application/pdf', 'cho_xac_minh', 2026),
  ('90000000-0000-0000-0000-000000000402', '90000000-0000-0000-0000-000000000101', '90000000-0000-0000-0000-000000000111',
   'MC.1.1.01', 'Ke hoach 2027', '90000000-0000-0000-0000-000000000101/90000000-0000-0000-0000-000000000111/b.pdf',
   repeat('b', 64), 100, 'application/pdf', 'da_xac_minh', 2027);

select is(
  (select count(*) from public.minh_chung where co_so_id = '90000000-0000-0000-0000-000000000101' and ma = 'MC.1.1.01'),
  2::bigint,
  'K-Q2: mot ma ton tai duoc o nhieu nam hoc cua cung truong'
);

select throws_ok(
  $$ insert into public.minh_chung(co_so_id, nam_hoc_id, ma, ten, nam_bat_dau_nguon)
     values ('90000000-0000-0000-0000-000000000101', '90000000-0000-0000-0000-000000000110', 'MC.1.1.01', 'Trung', 2026) $$,
  '23505',
  null,
  'K-Q2: trong mot nam hoc, ma van la duy nhat'
);

-- K-Q1: trigger giữ tệp chính đồng bộ với các cột trên minh_chung.
select is(
  (select concat_ws('|', count(*), bool_and(la_tep_chinh), min(nguon), min(hash_tep))
   from public.minh_chung_tep where minh_chung_id = '90000000-0000-0000-0000-000000000401'),
  concat_ws('|', 1, true, 'storage', repeat('a', 64)),
  'Tao minh chung tu dong co mot tep chinh'
);

insert into public.minh_chung_tep(co_so_id, minh_chung_id, nguon, ma_dinh_danh_nguon, ten_tep, nam_bat_dau_nguon, trang_thai_xac_minh)
values ('90000000-0000-0000-0000-000000000101', '90000000-0000-0000-0000-000000000401', 'google_drive', 'drive-file-1', 'Phu luc.pdf', 2026, 'cho_xac_minh');

select is(
  (select count(*) from public.minh_chung_tep where minh_chung_id = '90000000-0000-0000-0000-000000000401'),
  2::bigint,
  'K-Q1: mot ma minh chung gom nhieu tep'
);

select throws_ok(
  $$ insert into public.minh_chung_tep(co_so_id, minh_chung_id, nguon, ten_tep)
     values ('90000000-0000-0000-0000-000000000101', '90000000-0000-0000-0000-000000000401', 'lien_ket', 'Khong co dia chi') $$,
  '23514',
  null,
  'Tep phai co dinh danh hoac duong dan'
);

update public.minh_chung
set hash_tep = repeat('c', 64)
where id = '90000000-0000-0000-0000-000000000401';

select is(
  (select hash_tep::text from public.minh_chung_tep
   where minh_chung_id = '90000000-0000-0000-0000-000000000401' and la_tep_chinh),
  repeat('c', 64),
  'Doi hash tren minh chung cap nhat tep chinh'
);

insert into public.minh_chung_tieu_chi(minh_chung_id, tieu_chi_id, la_tieu_chi_goc)
select evidence.id, current_setting('test.criterion')::uuid, true
from public.minh_chung evidence where evidence.co_so_id = '90000000-0000-0000-0000-000000000101';

-- Bản tự đánh giá chỉ gắn minh chứng năm cũ; năm đích kế thừa từ bản đó.
insert into public.tu_danh_gia(id, co_so_id, nam_hoc_id, tieu_chi_id, cap_hoc, trang_thai)
values ('90000000-0000-0000-0000-000000000501', '90000000-0000-0000-0000-000000000101', '90000000-0000-0000-0000-000000000110',
        current_setting('test.criterion')::uuid, 'thcs', 'da_duyet');

insert into public.tu_danh_gia(id, co_so_id, nam_hoc_id, tieu_chi_id, cap_hoc, trang_thai, ke_thua_tu_id)
values ('90000000-0000-0000-0000-000000000502', '90000000-0000-0000-0000-000000000101', '90000000-0000-0000-0000-000000000112',
        current_setting('test.criterion')::uuid, 'thcs', 'ke_thua_cho_cap_nhat', '90000000-0000-0000-0000-000000000501');

insert into public.tu_danh_gia_minh_chung(co_so_id, nam_hoc_id, tu_danh_gia_id, minh_chung_id)
values ('90000000-0000-0000-0000-000000000101', '90000000-0000-0000-0000-000000000110',
        '90000000-0000-0000-0000-000000000501', '90000000-0000-0000-0000-000000000401');

set local role authenticated;
select set_config('request.jwt.claim.role', 'authenticated', true);

-- RLS: trường khác không đọc được, không ai ghi trực tiếp được.
select set_config('request.jwt.claim.sub', '90000000-0000-0000-0000-000000000202', true);

select is(
  (select count(*) from public.minh_chung_tep where co_so_id = '90000000-0000-0000-0000-000000000101'),
  0::bigint,
  'Truong khac khong doc duoc tep minh chung'
);

select set_config('request.jwt.claim.sub', '90000000-0000-0000-0000-000000000201', true);

select cmp_ok(
  (select count(*) from public.minh_chung_tep where co_so_id = '90000000-0000-0000-0000-000000000101'),
  '>=',
  3::bigint,
  'Cung truong doc duoc tep minh chung'
);

select throws_ok(
  $$ insert into public.minh_chung_tep(co_so_id, minh_chung_id, nguon, duong_dan, ten_tep)
     values ('90000000-0000-0000-0000-000000000101', '90000000-0000-0000-0000-000000000401', 'lien_ket', 'https://x.test/a', 'a') $$,
  '42501',
  null,
  'Khong ghi truc tiep vao bang tep'
);

-- Mang sang: giữ mã, gộp tệp của các năm cùng mã thành một bản ghi.
select set_config('test.ket_qua', public.fn_mang_minh_chung_sang_nam_hoc('90000000-0000-0000-0000-000000000112')::text, false);

select is(
  current_setting('test.ket_qua')::jsonb ->> 'mang_sang',
  '1',
  'Hai nam cung ma tao mot ban ghi o nam dich'
);

select is(
  current_setting('test.ket_qua')::jsonb ->> 'gop_tep',
  '2',
  'Tep cua nam cu (tep chinh va tep phu) duoc gop vao ban ghi nam dich'
);

set local role postgres;

select is(
  (select concat_ws('|', count(*), min(ma), min(ten), min(trang_thai_xac_minh::text))
   from public.minh_chung where nam_hoc_id = '90000000-0000-0000-0000-000000000112'),
  '1|MC.1.1.01|Ke hoach 2027|da_xac_minh',
  'K-Q2: ban mang sang giu nguyen ma va lay thong tin nam gan nhat'
);

select is(
  (select count(*) from public.minh_chung_tep file
   join public.minh_chung evidence on evidence.id = file.minh_chung_id
   where evidence.nam_hoc_id = '90000000-0000-0000-0000-000000000112'),
  3::bigint,
  'Ban ghi nam dich co du tep cua ca hai nam, khong trung'
);

select is(
  (select file.trang_thai_xac_minh::text from public.minh_chung_tep file
   join public.minh_chung evidence on evidence.id = file.minh_chung_id
   where evidence.nam_hoc_id = '90000000-0000-0000-0000-000000000112' and file.ma_dinh_danh_nguon = 'drive-file-1'),
  'cho_xac_minh',
  'Tep chua xac minh khong tu thanh da xac minh khi gop vao ban ghi da xac minh'
);

select is(
  (select count(*) from public.minh_chung_tep file
   join public.minh_chung evidence on evidence.id = file.minh_chung_id
   where evidence.nam_hoc_id = '90000000-0000-0000-0000-000000000112' and file.la_tep_chinh),
  1::bigint,
  'Ban ghi nam dich co dung mot tep chinh'
);

select is(
  (select count(*) from public.tu_danh_gia_minh_chung
   where tu_danh_gia_id = '90000000-0000-0000-0000-000000000502'),
  1::bigint,
  'Ban tu danh gia ke thua duoc gan lai du minh chung gop tu nam cu'
);

select is(
  (select count(*) from public.minh_chung where id in (
    '90000000-0000-0000-0000-000000000401', '90000000-0000-0000-0000-000000000402')),
  2::bigint,
  'Ban ghi o cac nam cu van nguyen ven'
);

-- Chạy lại không tạo trùng và danh sách báo đã mang sang cả hai.
set local role authenticated;
select set_config('request.jwt.claim.sub', '90000000-0000-0000-0000-000000000201', true);

select is(
  public.fn_mang_minh_chung_sang_nam_hoc('90000000-0000-0000-0000-000000000112') - 'lien_ket_tieu_chi' - 'lien_ket_tu_danh_gia',
  '{"mang_sang": 0, "da_co": 2, "bo_qua": 0, "gop_tep": 0}'::jsonb,
  'Chay lai khong mang va khong gop trung'
);

select is(
  (select count(*) from public.fn_danh_sach_minh_chung_co_the_mang_sang('90000000-0000-0000-0000-000000000112') where da_mang_sang),
  2::bigint,
  'Danh sach bao ca hai nam cung ma la da mang sang'
);

select * from finish();
rollback;
