begin;
\ir _bootstrap.pgtap

create extension if not exists pgtap with schema extensions;
set local search_path = public, extensions;
select no_plan();

insert into public.co_so_giao_duc(id, ten, ma_truong, loai_hinh, cap_hoc, trang_thai, tinh_thanh)
values (
  '83000000-0000-0000-0000-000000000101', 'Truong 083', 'T83-A', 'pho_thong',
  array['thcs']::public.cap_hoc[], 'active', 'Hà Nội'
);

-- Năm học đang đánh giá 2026-2027 (kết thúc 31/05/2027).
insert into public.nam_hoc(id, co_so_id, ten, ngay_bat_dau, ngay_ket_thuc, trang_thai)
values ('83000000-0000-0000-0000-000000000111', '83000000-0000-0000-0000-000000000101',
        '2026-2027', '2026-09-01', '2027-05-31', 'dang_hoat_dong');

alter table public.minh_chung disable trigger user;
alter table public.minh_chung enable trigger trg_minh_chung_chuan_hoa_nam_nguon;

insert into public.minh_chung(
  id, co_so_id, nam_hoc_id, ma, ten, duong_dan, trang_thai_xac_minh, ngay_het_gia_tri, nam_bat_dau_nguon
) values
  -- Của năm 2023-2024, hết giá trị 30/06/2024: còn hiệu lực tại cuối năm học 2023-2024 (31/05/2024).
  ('83000000-0000-0000-0000-000000000401', '83000000-0000-0000-0000-000000000101', '83000000-0000-0000-0000-000000000111',
   'MC.1.1.01', 'Cu hop le', 'https://example.test/a', 'da_xac_minh', date '2024-06-30', 2023),
  -- Của năm 2023-2024, hết giá trị 01/01/2024: đã hết hiệu lực trước khi năm học đó kết thúc.
  ('83000000-0000-0000-0000-000000000402', '83000000-0000-0000-0000-000000000101', '83000000-0000-0000-0000-000000000111',
   'MC.1.1.02', 'Cu da het han', 'https://example.test/b', 'da_xac_minh', date '2024-01-01', 2023),
  -- Của năm đang đánh giá, hết giá trị 30/06/2024: hết hạn từ lâu.
  ('83000000-0000-0000-0000-000000000403', '83000000-0000-0000-0000-000000000101', '83000000-0000-0000-0000-000000000111',
   'MC.1.1.03', 'Nam nay het han', 'https://example.test/c', 'da_xac_minh', date '2024-06-30', 2026),
  -- Không có ngày hết giá trị.
  ('83000000-0000-0000-0000-000000000404', '83000000-0000-0000-0000-000000000101', '83000000-0000-0000-0000-000000000111',
   'MC.1.1.04', 'Khong het han', 'https://example.test/d', 'da_xac_minh', null, 2024);

select is(
  public.fn_ngay_xet_hieu_luc_minh_chung(2026::smallint, '83000000-0000-0000-0000-000000000111'),
  least(current_date, date '2027-05-31'),
  'Minh chung cua nam dang danh gia: xet tai min(hom nay, cuoi nam hoc)'
);

select is(
  public.fn_ngay_xet_hieu_luc_minh_chung(2023::smallint, '83000000-0000-0000-0000-000000000111'),
  least(current_date, date '2024-05-31'),
  'Minh chung cua nam 2023-2024: xet tai cuoi nam hoc 2023-2024'
);

select is(
  public.fn_ngay_xet_hieu_luc_minh_chung(null, '83000000-0000-0000-0000-000000000111'),
  least(current_date, date '2027-05-31'),
  'Khong co nhan nam hoc: giu cach xet cu'
);

select is(
  array(
    select id from public.v_minh_chung_hop_le_danh_gia
    where co_so_id = '83000000-0000-0000-0000-000000000101' order by ma
  ),
  array[
    '83000000-0000-0000-0000-000000000401'::uuid,
    '83000000-0000-0000-0000-000000000404'::uuid
  ],
  'View chi giu minh chung con hieu luc theo nam hoc cua minh chung'
);

select ok(
  public.fn_minh_chung_hop_le_cho_tieu_chi(
    '83000000-0000-0000-0000-000000000101', '83000000-0000-0000-0000-000000000111',
    (select id from public.tieu_chi limit 1)
  ) in (true, false),
  'Ham kiem tra theo tieu chi van chay voi quy tac moi'
);

select * from finish();
rollback;
