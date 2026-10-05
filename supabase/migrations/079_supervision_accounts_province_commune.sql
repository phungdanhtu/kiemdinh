begin;

-- Tài khoản giám sát cấp Sở GDĐT (tỉnh) và cấp xã/phường/đặc khu.
-- Nguyên tắc:
--   * Chỉ xem: không có quyền ghi vào dữ liệu tự đánh giá, minh chứng, báo cáo của trường.
--   * Sở xem được mọi trường trong tỉnh; xã xem được các trường trong đúng một xã.
--   * Chỉ Quản trị hệ thống cấp tài khoản giám sát. Sở được tạo trường và mời Hiệu trưởng
--     đầu tiên trong tỉnh của mình.
--   * Tài khoản giám sát không có hàng trong nguoi_dung, nên fn_current_co_so_id() trả null
--     và mọi policy theo đơn vị hiện có tiếp tục từ chối. Quyền đọc chỉ đi qua các hàm bên dưới.

-- 1. Danh mục xã/phường/đặc khu --------------------------------------------------------

create table public.danh_muc_xa_phuong (
  id uuid primary key default gen_random_uuid(),
  tinh_thanh text not null references public.danh_muc_tinh_thanh(ten) on update cascade,
  ten text not null,
  ma_chinh_thuc text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint chk_danh_muc_xa_phuong_ten check (pg_catalog.btrim(ten) <> ''),
  constraint uq_danh_muc_xa_phuong_id_tinh unique (id, tinh_thanh)
);

create unique index uq_danh_muc_xa_phuong_ten
on public.danh_muc_xa_phuong(tinh_thanh, pg_catalog.lower(pg_catalog.btrim(ten)));

alter table public.danh_muc_xa_phuong enable row level security;
revoke all on table public.danh_muc_xa_phuong from public, anon, authenticated;

create trigger trg_danh_muc_xa_phuong_updated_at
before update on public.danh_muc_xa_phuong
for each row execute function public.fn_set_updated_at();

alter table public.co_so_giao_duc
  add column xa_phuong_id uuid references public.danh_muc_xa_phuong(id) on delete set null;

create index idx_co_so_giao_duc_xa_phuong on public.co_so_giao_duc(xa_phuong_id)
where xa_phuong_id is not null;
create index idx_co_so_giao_duc_tinh_thanh on public.co_so_giao_duc(tinh_thanh)
where tinh_thanh is not null;

-- Đồng bộ xa_phuong_id với cột chữ phuong_xa (bản ghi cũ và import Excel chỉ có chữ).
create or replace function public.fn_dong_bo_xa_phuong_co_so()
returns trigger
language plpgsql
security definer
set search_path = pg_catalog, public
as $$
declare
  v_ten text := nullif(pg_catalog.btrim(coalesce(new.phuong_xa, '')), '');
  v_xa_id uuid;
begin
  if new.xa_phuong_id is not null then
    if not exists (
      select 1
      from public.danh_muc_xa_phuong ward
      where ward.id = new.xa_phuong_id
        and ward.tinh_thanh is not distinct from new.tinh_thanh
    ) then
      raise exception using errcode = '23514', message = 'Xã/phường phải thuộc đúng tỉnh/thành phố của trường.';
    end if;
    return new;
  end if;

  if v_ten is null or new.tinh_thanh is null then
    return new;
  end if;

  if not exists (select 1 from public.danh_muc_tinh_thanh province where province.ten = new.tinh_thanh) then
    return new;
  end if;

  select ward.id
  into v_xa_id
  from public.danh_muc_xa_phuong ward
  where ward.tinh_thanh = new.tinh_thanh
    and pg_catalog.lower(pg_catalog.btrim(ward.ten)) = pg_catalog.lower(v_ten);

  if v_xa_id is null then
    insert into public.danh_muc_xa_phuong(tinh_thanh, ten)
    values (new.tinh_thanh, v_ten)
    returning id into v_xa_id;
  end if;

  new.xa_phuong_id := v_xa_id;
  return new;
end;
$$;

revoke all on function public.fn_dong_bo_xa_phuong_co_so() from public, anon, authenticated;

create trigger trg_co_so_giao_duc_dong_bo_xa_phuong
before insert or update of tinh_thanh, phuong_xa, xa_phuong_id on public.co_so_giao_duc
for each row execute function public.fn_dong_bo_xa_phuong_co_so();

-- Bản ghi hiện có: tạo danh mục từ cột chữ rồi gán khóa.
insert into public.danh_muc_xa_phuong(tinh_thanh, ten)
select distinct on (school.tinh_thanh, pg_catalog.lower(pg_catalog.btrim(school.phuong_xa)))
  school.tinh_thanh, pg_catalog.btrim(school.phuong_xa)
from public.co_so_giao_duc school
join public.danh_muc_tinh_thanh province on province.ten = school.tinh_thanh
where nullif(pg_catalog.btrim(coalesce(school.phuong_xa, '')), '') is not null
order by school.tinh_thanh, pg_catalog.lower(pg_catalog.btrim(school.phuong_xa)), pg_catalog.btrim(school.phuong_xa)
on conflict do nothing;

update public.co_so_giao_duc school
set xa_phuong_id = ward.id
from public.danh_muc_xa_phuong ward
where school.xa_phuong_id is null
  and ward.tinh_thanh = school.tinh_thanh
  and pg_catalog.lower(pg_catalog.btrim(ward.ten)) = pg_catalog.lower(pg_catalog.btrim(coalesce(school.phuong_xa, '')));

-- 2. Tài khoản giám sát ----------------------------------------------------------------

create table public.tai_khoan_giam_sat (
  auth_user_id uuid primary key references auth.users(id) on delete cascade,
  vai_tro text not null check (vai_tro in ('PROVINCE_OFFICER', 'COMMUNE_OFFICER')),
  tinh_thanh text not null references public.danh_muc_tinh_thanh(ten) on update cascade,
  xa_phuong_id uuid,
  trang_thai text not null default 'active' check (trang_thai in ('active', 'inactive')),
  valid_from date,
  valid_until date,
  created_by uuid references public.nguoi_dung(id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint fk_tai_khoan_giam_sat_xa
    foreign key (xa_phuong_id, tinh_thanh)
    references public.danh_muc_xa_phuong(id, tinh_thanh),
  constraint chk_tai_khoan_giam_sat_pham_vi check (
    (vai_tro = 'PROVINCE_OFFICER' and xa_phuong_id is null)
    or (vai_tro = 'COMMUNE_OFFICER' and xa_phuong_id is not null)
  ),
  constraint chk_tai_khoan_giam_sat_han check (
    valid_until is null or valid_from is null or valid_until >= valid_from
  )
);

create trigger trg_tai_khoan_giam_sat_updated_at
before update on public.tai_khoan_giam_sat
for each row execute function public.fn_set_updated_at();

alter table public.tai_khoan_giam_sat enable row level security;
revoke all on table public.tai_khoan_giam_sat from public, anon, authenticated;
grant select on table public.tai_khoan_giam_sat to authenticated;

create policy "tai_khoan_giam_sat_chu_so_huu_doc"
on public.tai_khoan_giam_sat
for select to authenticated
using (auth_user_id = auth.uid());

-- Một tài khoản chỉ là người dùng của trường HOẶC tài khoản giám sát.
create or replace function public.fn_chan_trung_vai_tro_giam_sat()
returns trigger
language plpgsql
security definer
set search_path = pg_catalog, public
as $$
begin
  if tg_table_name = 'tai_khoan_giam_sat' then
    if exists (select 1 from public.nguoi_dung app_user where app_user.auth_user_id = new.auth_user_id) then
      raise exception using errcode = '23505', message = 'Tài khoản đã thuộc một trường nên không thể là tài khoản giám sát.';
    end if;
  elsif exists (select 1 from public.tai_khoan_giam_sat supervisor where supervisor.auth_user_id = new.auth_user_id) then
    raise exception using errcode = '23505', message = 'Tài khoản giám sát không thể tham gia một trường.';
  end if;
  return new;
end;
$$;

revoke all on function public.fn_chan_trung_vai_tro_giam_sat() from public, anon, authenticated;

create trigger trg_tai_khoan_giam_sat_chan_trung
before insert on public.tai_khoan_giam_sat
for each row execute function public.fn_chan_trung_vai_tro_giam_sat();

create trigger trg_nguoi_dung_chan_tai_khoan_giam_sat
before insert on public.nguoi_dung
for each row execute function public.fn_chan_trung_vai_tro_giam_sat();

-- 3. Hàm phạm vi ----------------------------------------------------------------------

create or replace function public.fn_giam_sat_hien_tai()
returns table (
  vai_tro text,
  tinh_thanh text,
  xa_phuong_id uuid,
  xa_phuong text,
  ho_ten text,
  email text
)
language sql
stable
security definer
set search_path = pg_catalog, public
as $$
  select
    supervisor.vai_tro,
    supervisor.tinh_thanh,
    supervisor.xa_phuong_id,
    ward.ten::text,
    coalesce(nullif(pg_catalog.btrim(auth_user.raw_user_meta_data ->> 'ho_ten'), ''), auth_user.email::text),
    auth_user.email::text
  from public.tai_khoan_giam_sat supervisor
  join auth.users auth_user on auth_user.id = supervisor.auth_user_id
  left join public.danh_muc_xa_phuong ward on ward.id = supervisor.xa_phuong_id
  where supervisor.auth_user_id = auth.uid()
    and supervisor.trang_thai = 'active'
    and (supervisor.valid_from is null or supervisor.valid_from <= current_date)
    and (supervisor.valid_until is null or supervisor.valid_until >= current_date)
$$;

revoke all on function public.fn_giam_sat_hien_tai() from public, anon;
grant execute on function public.fn_giam_sat_hien_tai() to authenticated;

create or replace function public.fn_giam_sat_co_the_xem_co_so(p_co_so_id uuid)
returns boolean
language sql
stable
security definer
set search_path = pg_catalog, public
as $$
  select p_co_so_id is not null
    and exists (
      select 1
      from public.tai_khoan_giam_sat supervisor
      join public.co_so_giao_duc school on school.id = p_co_so_id
      where supervisor.auth_user_id = auth.uid()
        and supervisor.trang_thai = 'active'
        and (supervisor.valid_from is null or supervisor.valid_from <= current_date)
        and (supervisor.valid_until is null or supervisor.valid_until >= current_date)
        and school.tinh_thanh = supervisor.tinh_thanh
        and (
          supervisor.vai_tro = 'PROVINCE_OFFICER'
          or (supervisor.vai_tro = 'COMMUNE_OFFICER' and school.xa_phuong_id = supervisor.xa_phuong_id)
        )
    )
$$;

revoke all on function public.fn_giam_sat_co_the_xem_co_so(uuid) from public, anon;
grant execute on function public.fn_giam_sat_co_the_xem_co_so(uuid) to authenticated;

create or replace function public.fn_giam_sat_yeu_cau_pham_vi(p_co_so_id uuid)
returns void
language plpgsql
stable
security definer
set search_path = pg_catalog, public
as $$
begin
  if auth.uid() is null or not public.fn_giam_sat_co_the_xem_co_so(p_co_so_id) then
    raise exception using errcode = '42501', message = 'Bạn không có quyền xem dữ liệu của đơn vị này.';
  end if;
end;
$$;

revoke all on function public.fn_giam_sat_yeu_cau_pham_vi(uuid) from public, anon, authenticated;

create or replace function public.fn_giam_sat_la_cap_tinh()
returns boolean
language sql
stable
security definer
set search_path = pg_catalog, public
as $$
  select exists (
    select 1
    from public.fn_giam_sat_hien_tai() supervisor
    where supervisor.vai_tro = 'PROVINCE_OFFICER'
  )
$$;

revoke all on function public.fn_giam_sat_la_cap_tinh() from public, anon, authenticated;

create or replace function public.fn_giam_sat_ghi_nhat_ky(
  p_co_so_id uuid,
  p_hanh_dong text,
  p_doi_tuong text,
  p_doi_tuong_id uuid,
  p_du_lieu jsonb default '{}'::jsonb
)
returns void
language sql
security definer
set search_path = pg_catalog, public
as $$
  insert into public.nhat_ky_truy_cap(co_so_id, nguoi_dung_id, hanh_dong, doi_tuong, doi_tuong_id, du_lieu_moi)
  select
    p_co_so_id,
    null,
    p_hanh_dong,
    p_doi_tuong,
    p_doi_tuong_id,
    p_du_lieu || jsonb_build_object(
      'tai_khoan_giam_sat', auth.uid(),
      'vai_tro_giam_sat', supervisor.vai_tro
    )
  from public.fn_giam_sat_hien_tai() supervisor
$$;

revoke all on function public.fn_giam_sat_ghi_nhat_ky(uuid, text, text, uuid, jsonb) from public, anon, authenticated;

-- 4. Hàm đọc dữ liệu (chỉ xem) --------------------------------------------------------

create or replace function public.fn_giam_sat_danh_sach_xa_phuong()
returns table (id uuid, ten text, tinh_thanh text)
language sql
stable
security definer
set search_path = pg_catalog, public
as $$
  select ward.id, ward.ten::text, ward.tinh_thanh::text
  from public.fn_giam_sat_hien_tai() supervisor
  join public.danh_muc_xa_phuong ward on ward.tinh_thanh = supervisor.tinh_thanh
  where supervisor.vai_tro = 'PROVINCE_OFFICER'
     or ward.id = supervisor.xa_phuong_id
  order by ward.ten
$$;

revoke all on function public.fn_giam_sat_danh_sach_xa_phuong() from public, anon;
grant execute on function public.fn_giam_sat_danh_sach_xa_phuong() to authenticated;

create or replace function public.fn_giam_sat_danh_sach_co_so(
  p_tu_khoa text default null,
  p_xa_phuong_id uuid default null,
  p_cap_hoc text default null,
  p_limit integer default 25,
  p_offset integer default 0
)
returns table (
  co_so_id uuid,
  ten text,
  ma_truong text,
  loai_hinh text,
  cap_hoc text[],
  xa_phuong text,
  trang_thai text,
  nam_hoc_id uuid,
  nam_hoc_ten text,
  so_tu_danh_gia integer,
  so_tu_danh_gia_da_duyet integer,
  so_dat_muc_1 integer,
  so_dat_muc_2 integer,
  so_minh_chung integer,
  so_minh_chung_da_xac_minh integer,
  so_bao_cao_da_phe_duyet integer,
  total_count bigint
)
language plpgsql
stable
security definer
set search_path = pg_catalog, public
as $$
declare
  v_tu_khoa text := nullif(pg_catalog.btrim(coalesce(p_tu_khoa, '')), '');
  v_cap_hoc text := nullif(pg_catalog.btrim(coalesce(p_cap_hoc, '')), '');
begin
  if auth.uid() is null or not exists (select 1 from public.fn_giam_sat_hien_tai()) then
    raise exception using errcode = '42501', message = 'Bạn cần đăng nhập bằng tài khoản giám sát.';
  end if;

  if p_limit < 1 or p_limit > 100 or p_offset < 0 then
    raise exception using errcode = '22023', message = 'Phân trang không hợp lệ.';
  end if;

  if v_tu_khoa is not null and char_length(v_tu_khoa) > 100 then
    raise exception using errcode = '22023', message = 'Từ khóa không được vượt quá 100 ký tự.';
  end if;

  if v_cap_hoc is not null and v_cap_hoc not in ('mam_non', 'tieu_hoc', 'thcs', 'thpt', 'gdtx') then
    raise exception using errcode = '22023', message = 'Cấp học không hợp lệ.';
  end if;

  return query
  with scoped as (
    select school.*
    from public.co_so_giao_duc school
    where public.fn_giam_sat_co_the_xem_co_so(school.id)
      and school.trang_thai = 'active'
      and (p_xa_phuong_id is null or school.xa_phuong_id = p_xa_phuong_id)
      and (v_cap_hoc is null or v_cap_hoc::public.cap_hoc = any(school.cap_hoc))
      and (
        v_tu_khoa is null
        or school.ten ilike '%' || v_tu_khoa || '%'
        or school.ma_truong ilike '%' || v_tu_khoa || '%'
      )
  ), counted as (
    select scoped.*, count(*) over () as total
    from scoped
    order by scoped.ten, scoped.ma_truong
    limit p_limit offset p_offset
  )
  select
    school.id,
    school.ten::text,
    school.ma_truong::text,
    school.loai_hinh::text,
    school.cap_hoc::text[],
    ward.ten::text,
    school.trang_thai::text,
    year.id,
    year.ten::text,
    coalesce(assessment.tong, 0)::integer,
    coalesce(assessment.da_duyet, 0)::integer,
    coalesce(assessment.muc_1, 0)::integer,
    coalesce(assessment.muc_2, 0)::integer,
    coalesce(evidence.tong, 0)::integer,
    coalesce(evidence.da_xac_minh, 0)::integer,
    coalesce(report.da_phe_duyet, 0)::integer,
    school.total
  from counted school
  left join public.danh_muc_xa_phuong ward on ward.id = school.xa_phuong_id
  left join public.nam_hoc year
    on year.co_so_id = school.id and year.trang_thai = 'dang_hoat_dong'
  left join lateral (
    select
      count(*) as tong,
      count(*) filter (where item.trang_thai = 'da_duyet') as da_duyet,
      count(*) filter (where item.muc_dat >= 1) as muc_1,
      count(*) filter (where item.muc_dat >= 2) as muc_2
    from public.tu_danh_gia item
    where item.co_so_id = school.id
      and item.nam_hoc_id = year.id
      and not item.la_du_lieu_demo
  ) assessment on true
  left join lateral (
    select
      count(*) as tong,
      count(*) filter (where item.trang_thai_xac_minh = 'da_xac_minh') as da_xac_minh
    from public.minh_chung item
    where item.co_so_id = school.id
      and item.nam_hoc_id = year.id
      and item.deleted_at is null
      and not item.la_du_lieu_demo
  ) evidence on true
  left join lateral (
    select count(*) as da_phe_duyet
    from public.bao_cao item
    where item.co_so_id = school.id
      and item.nam_hoc_id = year.id
      and public.fn_is_approved_report_status(item.trang_thai)
  ) report on true
  order by school.ten, school.ma_truong;
end;
$$;

revoke all on function public.fn_giam_sat_danh_sach_co_so(text, uuid, text, integer, integer) from public, anon;
grant execute on function public.fn_giam_sat_danh_sach_co_so(text, uuid, text, integer, integer) to authenticated;

create or replace function public.fn_giam_sat_chi_tiet_co_so(p_co_so_id uuid)
returns table (
  co_so_id uuid,
  ten text,
  ma_truong text,
  loai_hinh text,
  cap_hoc text[],
  dia_chi text,
  xa_phuong text,
  tinh_thanh text
)
language plpgsql
stable
security definer
set search_path = pg_catalog, public
as $$
begin
  perform public.fn_giam_sat_yeu_cau_pham_vi(p_co_so_id);

  perform public.fn_giam_sat_ghi_nhat_ky(
    p_co_so_id, 'SUPERVISION_SCHOOL_OPENED', 'co_so_giao_duc', p_co_so_id
  );

  return query
  select
    school.id, school.ten::text, school.ma_truong::text, school.loai_hinh::text,
    school.cap_hoc::text[], school.dia_chi::text, ward.ten::text, school.tinh_thanh::text
  from public.co_so_giao_duc school
  left join public.danh_muc_xa_phuong ward on ward.id = school.xa_phuong_id
  where school.id = p_co_so_id;
end;
$$;

revoke all on function public.fn_giam_sat_chi_tiet_co_so(uuid) from public, anon;
grant execute on function public.fn_giam_sat_chi_tiet_co_so(uuid) to authenticated;

create or replace function public.fn_giam_sat_danh_sach_nam_hoc(p_co_so_id uuid)
returns table (id uuid, ten text, trang_thai text, ngay_bat_dau date, ngay_ket_thuc date)
language plpgsql
stable
security definer
set search_path = pg_catalog, public
as $$
begin
  perform public.fn_giam_sat_yeu_cau_pham_vi(p_co_so_id);

  return query
  select year.id, year.ten::text, year.trang_thai::text, year.ngay_bat_dau, year.ngay_ket_thuc
  from public.nam_hoc year
  where year.co_so_id = p_co_so_id
  order by year.ngay_bat_dau desc;
end;
$$;

revoke all on function public.fn_giam_sat_danh_sach_nam_hoc(uuid) from public, anon;
grant execute on function public.fn_giam_sat_danh_sach_nam_hoc(uuid) to authenticated;

create or replace function public.fn_giam_sat_tu_danh_gia(p_co_so_id uuid, p_nam_hoc_id uuid)
returns table (
  tieu_chi_id uuid,
  ma_tieu_chi text,
  ten_tieu_chi text,
  la_bat_buoc boolean,
  cap_hoc text,
  muc_dat integer,
  trang_thai text,
  mo_ta_muc_1 text,
  mo_ta_muc_2 text,
  so_minh_chung integer
)
language plpgsql
stable
security definer
set search_path = pg_catalog, public
as $$
begin
  perform public.fn_giam_sat_yeu_cau_pham_vi(p_co_so_id);

  if not exists (
    select 1 from public.nam_hoc year where year.id = p_nam_hoc_id and year.co_so_id = p_co_so_id
  ) then
    raise exception using errcode = 'P0002', message = 'Không tìm thấy năm học của đơn vị.';
  end if;

  perform public.fn_giam_sat_ghi_nhat_ky(
    p_co_so_id, 'SUPERVISION_ASSESSMENT_OPENED', 'nam_hoc', p_nam_hoc_id
  );

  return query
  select
    criterion.id,
    criterion.ma::text,
    criterion.ten::text,
    criterion.la_bat_buoc,
    item.cap_hoc::text,
    item.muc_dat::integer,
    item.trang_thai::text,
    item.mo_ta_muc_1,
    item.mo_ta_muc_2,
    (
      select count(*)::integer
      from public.tu_danh_gia_minh_chung link
      join public.minh_chung evidence on evidence.id = link.minh_chung_id
      where link.tu_danh_gia_id = item.id
        and evidence.deleted_at is null
    )
  from public.tu_danh_gia item
  join public.tieu_chi criterion on criterion.id = item.tieu_chi_id
  where item.co_so_id = p_co_so_id
    and item.nam_hoc_id = p_nam_hoc_id
    and not item.la_du_lieu_demo
  order by item.cap_hoc, criterion.thu_tu, criterion.ma;
end;
$$;

revoke all on function public.fn_giam_sat_tu_danh_gia(uuid, uuid) from public, anon;
grant execute on function public.fn_giam_sat_tu_danh_gia(uuid, uuid) to authenticated;

create or replace function public.fn_giam_sat_danh_sach_minh_chung(
  p_co_so_id uuid,
  p_nam_hoc_id uuid,
  p_limit integer default 25,
  p_offset integer default 0
)
returns table (
  id uuid,
  ma text,
  ten text,
  loai_tep text,
  trang_thai_xac_minh text,
  ngay_ban_hanh date,
  ngay_het_gia_tri date,
  kich_thuoc bigint,
  co_tep boolean,
  co_lien_ket boolean,
  total_count bigint
)
language plpgsql
stable
security definer
set search_path = pg_catalog, public
as $$
begin
  perform public.fn_giam_sat_yeu_cau_pham_vi(p_co_so_id);

  if p_limit < 1 or p_limit > 100 or p_offset < 0 then
    raise exception using errcode = '22023', message = 'Phân trang không hợp lệ.';
  end if;

  return query
  select
    evidence.id,
    evidence.ma::text,
    evidence.ten,
    evidence.loai_tep::text,
    evidence.trang_thai_xac_minh::text,
    evidence.ngay_ban_hanh,
    evidence.ngay_het_gia_tri,
    evidence.kich_thuoc,
    evidence.storage_path is not null,
    evidence.duong_dan is not null,
    count(*) over ()
  from public.minh_chung evidence
  where evidence.co_so_id = p_co_so_id
    and evidence.nam_hoc_id = p_nam_hoc_id
    and evidence.deleted_at is null
    and not evidence.la_du_lieu_demo
  order by evidence.ma
  limit p_limit offset p_offset;
end;
$$;

revoke all on function public.fn_giam_sat_danh_sach_minh_chung(uuid, uuid, integer, integer) from public, anon;
grant execute on function public.fn_giam_sat_danh_sach_minh_chung(uuid, uuid, integer, integer) to authenticated;

create or replace function public.fn_giam_sat_danh_sach_bao_cao(p_co_so_id uuid, p_nam_hoc_id uuid)
returns table (
  id uuid,
  loai_bao_cao text,
  version integer,
  trang_thai text,
  ngay_phe_duyet timestamptz,
  co_tep boolean
)
language plpgsql
stable
security definer
set search_path = pg_catalog, public
as $$
begin
  perform public.fn_giam_sat_yeu_cau_pham_vi(p_co_so_id);

  return query
  select
    report.id,
    report.loai_bao_cao::text,
    report.version,
    report.trang_thai::text,
    report.ngay_phe_duyet,
    report.storage_path is not null
  from public.bao_cao report
  where report.co_so_id = p_co_so_id
    and report.nam_hoc_id = p_nam_hoc_id
    and public.fn_is_approved_report_status(report.trang_thai)
  order by report.loai_bao_cao, report.version desc;
end;
$$;

revoke all on function public.fn_giam_sat_danh_sach_bao_cao(uuid, uuid) from public, anon;
grant execute on function public.fn_giam_sat_danh_sach_bao_cao(uuid, uuid) to authenticated;

create or replace function public.fn_giam_sat_mo_minh_chung(p_minh_chung_id uuid)
returns table (id uuid, co_so_id uuid, storage_path text, duong_dan text)
language plpgsql
security definer
set search_path = pg_catalog, public
as $$
declare
  v_evidence record;
begin
  if p_minh_chung_id is null then
    raise exception using errcode = '22023', message = 'Mã minh chứng không hợp lệ.';
  end if;

  select evidence.id, evidence.co_so_id, evidence.storage_path, evidence.duong_dan
  into v_evidence
  from public.minh_chung evidence
  where evidence.id = p_minh_chung_id
    and evidence.deleted_at is null;

  if v_evidence.id is null then
    raise exception using errcode = 'P0002', message = 'Không tìm thấy minh chứng.';
  end if;

  perform public.fn_giam_sat_yeu_cau_pham_vi(v_evidence.co_so_id);

  perform public.fn_giam_sat_ghi_nhat_ky(
    v_evidence.co_so_id,
    'SUPERVISION_EVIDENCE_OPENED',
    'minh_chung',
    v_evidence.id,
    jsonb_build_object('co_tep', v_evidence.storage_path is not null)
  );

  return query
  select v_evidence.id::uuid, v_evidence.co_so_id::uuid, v_evidence.storage_path::text, v_evidence.duong_dan::text;
end;
$$;

revoke all on function public.fn_giam_sat_mo_minh_chung(uuid) from public, anon;
grant execute on function public.fn_giam_sat_mo_minh_chung(uuid) to authenticated;

create or replace function public.fn_giam_sat_mo_bao_cao(p_bao_cao_id uuid)
returns table (id uuid, co_so_id uuid, storage_path text)
language plpgsql
security definer
set search_path = pg_catalog, public
as $$
declare
  v_report record;
begin
  if p_bao_cao_id is null then
    raise exception using errcode = '22023', message = 'Mã báo cáo không hợp lệ.';
  end if;

  select report.id, report.co_so_id, report.storage_path
  into v_report
  from public.bao_cao report
  where report.id = p_bao_cao_id
    and public.fn_is_approved_report_status(report.trang_thai);

  if v_report.id is null then
    raise exception using errcode = 'P0002', message = 'Không tìm thấy báo cáo đã phê duyệt.';
  end if;

  perform public.fn_giam_sat_yeu_cau_pham_vi(v_report.co_so_id);

  perform public.fn_giam_sat_ghi_nhat_ky(
    v_report.co_so_id, 'SUPERVISION_REPORT_OPENED', 'bao_cao', v_report.id
  );

  return query select v_report.id::uuid, v_report.co_so_id::uuid, v_report.storage_path::text;
end;
$$;

revoke all on function public.fn_giam_sat_mo_bao_cao(uuid) from public, anon;
grant execute on function public.fn_giam_sat_mo_bao_cao(uuid) to authenticated;

-- Storage: cho phép phát liên kết tạm tới tệp trong phạm vi giám sát (chỉ đọc).
create or replace function public.fn_giam_sat_co_the_doc_tep_minh_chung(p_storage_path text)
returns boolean
language sql
stable
security definer
set search_path = pg_catalog, public
as $$
  select p_storage_path is not null
    and exists (
      select 1
      from public.minh_chung evidence
      where evidence.storage_path = p_storage_path
        and evidence.deleted_at is null
        and public.fn_giam_sat_co_the_xem_co_so(evidence.co_so_id)
    )
$$;

create or replace function public.fn_giam_sat_co_the_doc_tep_bao_cao(p_storage_path text)
returns boolean
language sql
stable
security definer
set search_path = pg_catalog, public
as $$
  select p_storage_path is not null
    and exists (
      select 1
      from public.bao_cao report
      where report.storage_path = p_storage_path
        and public.fn_is_approved_report_status(report.trang_thai)
        and public.fn_giam_sat_co_the_xem_co_so(report.co_so_id)
    )
$$;

revoke all on function public.fn_giam_sat_co_the_doc_tep_minh_chung(text) from public, anon;
revoke all on function public.fn_giam_sat_co_the_doc_tep_bao_cao(text) from public, anon;
grant execute on function public.fn_giam_sat_co_the_doc_tep_minh_chung(text) to authenticated;
grant execute on function public.fn_giam_sat_co_the_doc_tep_bao_cao(text) to authenticated;

do $$
begin
  if exists (select 1 from information_schema.schemata where schema_name = 'storage') then
    drop policy if exists "evidence_storage_select_giam_sat" on storage.objects;
    create policy "evidence_storage_select_giam_sat" on storage.objects
    for select to authenticated
    using (bucket_id = 'evidence' and public.fn_giam_sat_co_the_doc_tep_minh_chung(name));

    drop policy if exists "reports_storage_select_giam_sat" on storage.objects;
    create policy "reports_storage_select_giam_sat" on storage.objects
    for select to authenticated
    using (bucket_id = 'reports' and public.fn_giam_sat_co_the_doc_tep_bao_cao(name));
  end if;
end;
$$;

-- 5. Quản trị hệ thống cấp và thu hồi tài khoản giám sát ------------------------------

create or replace function public.fn_admin_danh_sach_xa_phuong(p_tinh_thanh text default null)
returns table (id uuid, ten text, tinh_thanh text, ma_chinh_thuc text, so_co_so bigint)
language plpgsql
stable
security definer
set search_path = pg_catalog, public
as $$
begin
  perform public.fn_require_system_admin();

  return query
  select
    ward.id, ward.ten::text, ward.tinh_thanh::text, ward.ma_chinh_thuc::text,
    (select count(*) from public.co_so_giao_duc school where school.xa_phuong_id = ward.id)
  from public.danh_muc_xa_phuong ward
  where p_tinh_thanh is null or ward.tinh_thanh = p_tinh_thanh
  order by ward.tinh_thanh, ward.ten;
end;
$$;

create or replace function public.fn_admin_luu_xa_phuong(
  p_tinh_thanh text,
  p_ten text,
  p_ma_chinh_thuc text default null
)
returns uuid
language plpgsql
security definer
set search_path = pg_catalog, public
as $$
declare
  v_actor_id uuid := public.fn_require_system_admin();
  v_ten text := nullif(pg_catalog.btrim(coalesce(p_ten, '')), '');
  v_xa_id uuid;
begin
  if v_ten is null or char_length(v_ten) > 150 then
    raise exception using errcode = '22023', message = 'Tên xã/phường/đặc khu không hợp lệ.';
  end if;

  if not exists (select 1 from public.danh_muc_tinh_thanh province where province.ten = p_tinh_thanh) then
    raise exception using errcode = '22023', message = 'Tỉnh/thành phố không có trong danh mục.';
  end if;

  insert into public.danh_muc_xa_phuong(tinh_thanh, ten, ma_chinh_thuc)
  values (p_tinh_thanh, v_ten, nullif(pg_catalog.btrim(coalesce(p_ma_chinh_thuc, '')), ''))
  on conflict (tinh_thanh, (pg_catalog.lower(pg_catalog.btrim(ten))))
  do update set ma_chinh_thuc = coalesce(excluded.ma_chinh_thuc, public.danh_muc_xa_phuong.ma_chinh_thuc)
  returning id into v_xa_id;

  insert into public.nhat_ky_truy_cap(nguoi_dung_id, hanh_dong, doi_tuong, doi_tuong_id, du_lieu_moi)
  values (v_actor_id, 'ADMIN_WARD_SAVED', 'danh_muc_xa_phuong', v_xa_id,
    jsonb_build_object('tinh_thanh', p_tinh_thanh, 'ten', v_ten));

  return v_xa_id;
end;
$$;

create or replace function public.fn_admin_cap_tai_khoan_giam_sat(
  p_auth_user_id uuid,
  p_vai_tro text,
  p_tinh_thanh text,
  p_xa_phuong_id uuid default null,
  p_valid_until date default null
)
returns void
language plpgsql
security definer
set search_path = pg_catalog, public
as $$
declare
  v_actor_id uuid := public.fn_require_system_admin();
begin
  if p_auth_user_id is null or p_vai_tro is null or p_tinh_thanh is null then
    raise exception using errcode = '22023', message = 'Thông tin tài khoản giám sát chưa đầy đủ.';
  end if;

  if p_vai_tro not in ('PROVINCE_OFFICER', 'COMMUNE_OFFICER') then
    raise exception using errcode = '22023', message = 'Vai trò giám sát không hợp lệ.';
  end if;

  if p_vai_tro = 'PROVINCE_OFFICER' and p_xa_phuong_id is not null then
    raise exception using errcode = '22023', message = 'Tài khoản Sở không gắn với một xã/phường.';
  end if;

  if p_vai_tro = 'COMMUNE_OFFICER' and p_xa_phuong_id is null then
    raise exception using errcode = '22023', message = 'Tài khoản xã/phường phải gắn với đúng một xã/phường.';
  end if;

  if p_valid_until is not null and p_valid_until < current_date then
    raise exception using errcode = '22023', message = 'Ngày hết hạn không được ở quá khứ.';
  end if;

  if not exists (
    select 1 from auth.users auth_user
    where auth_user.id = p_auth_user_id and auth_user.email_confirmed_at is not null
  ) then
    raise exception using errcode = '42501', message = 'Tài khoản phải xác thực email trước khi được cấp quyền giám sát.';
  end if;

  if exists (select 1 from public.nguoi_dung app_user where app_user.auth_user_id = p_auth_user_id) then
    raise exception using errcode = '23505', message = 'Tài khoản đã thuộc một trường. Hãy dùng tài khoản riêng cho nhiệm vụ giám sát.';
  end if;

  insert into public.tai_khoan_giam_sat(
    auth_user_id, vai_tro, tinh_thanh, xa_phuong_id, trang_thai, valid_until, created_by
  ) values (
    p_auth_user_id, p_vai_tro, p_tinh_thanh, p_xa_phuong_id, 'active', p_valid_until, v_actor_id
  )
  on conflict (auth_user_id) do update
  set vai_tro = excluded.vai_tro,
      tinh_thanh = excluded.tinh_thanh,
      xa_phuong_id = excluded.xa_phuong_id,
      trang_thai = 'active',
      valid_until = excluded.valid_until;

  insert into public.nhat_ky_truy_cap(nguoi_dung_id, hanh_dong, doi_tuong, doi_tuong_id, du_lieu_moi)
  values (v_actor_id, 'ADMIN_SUPERVISOR_GRANTED', 'tai_khoan_giam_sat', p_auth_user_id,
    jsonb_build_object('vai_tro', p_vai_tro, 'tinh_thanh', p_tinh_thanh, 'xa_phuong_id', p_xa_phuong_id));
end;
$$;

create or replace function public.fn_admin_thu_hoi_tai_khoan_giam_sat(p_auth_user_id uuid)
returns void
language plpgsql
security definer
set search_path = pg_catalog, public
as $$
declare
  v_actor_id uuid := public.fn_require_system_admin();
begin
  update public.tai_khoan_giam_sat
  set trang_thai = 'inactive'
  where auth_user_id = p_auth_user_id
    and trang_thai = 'active';

  if not found then
    raise exception using errcode = 'P0002', message = 'Không tìm thấy tài khoản giám sát đang hoạt động.';
  end if;

  insert into public.nhat_ky_truy_cap(nguoi_dung_id, hanh_dong, doi_tuong, doi_tuong_id)
  values (v_actor_id, 'ADMIN_SUPERVISOR_REVOKED', 'tai_khoan_giam_sat', p_auth_user_id);
end;
$$;

create or replace function public.fn_admin_danh_sach_tai_khoan_giam_sat(
  p_limit integer default 25,
  p_offset integer default 0
)
returns table (
  auth_user_id uuid,
  email text,
  ho_ten text,
  vai_tro text,
  tinh_thanh text,
  xa_phuong text,
  trang_thai text,
  valid_until date,
  created_at timestamptz,
  total_count bigint
)
language plpgsql
stable
security definer
set search_path = pg_catalog, public
as $$
begin
  perform public.fn_require_system_admin();

  if p_limit < 1 or p_limit > 100 or p_offset < 0 then
    raise exception using errcode = '22023', message = 'Phân trang không hợp lệ.';
  end if;

  return query
  select
    supervisor.auth_user_id,
    auth_user.email::text,
    coalesce(nullif(pg_catalog.btrim(auth_user.raw_user_meta_data ->> 'ho_ten'), ''), auth_user.email::text),
    supervisor.vai_tro,
    supervisor.tinh_thanh::text,
    ward.ten::text,
    supervisor.trang_thai,
    supervisor.valid_until,
    supervisor.created_at,
    count(*) over ()
  from public.tai_khoan_giam_sat supervisor
  join auth.users auth_user on auth_user.id = supervisor.auth_user_id
  left join public.danh_muc_xa_phuong ward on ward.id = supervisor.xa_phuong_id
  order by supervisor.tinh_thanh, supervisor.vai_tro, ward.ten nulls first, auth_user.email
  limit p_limit offset p_offset;
end;
$$;

revoke all on function public.fn_admin_danh_sach_xa_phuong(text) from public, anon;
revoke all on function public.fn_admin_luu_xa_phuong(text, text, text) from public, anon;
revoke all on function public.fn_admin_cap_tai_khoan_giam_sat(uuid, text, text, uuid, date) from public, anon;
revoke all on function public.fn_admin_thu_hoi_tai_khoan_giam_sat(uuid) from public, anon;
revoke all on function public.fn_admin_danh_sach_tai_khoan_giam_sat(integer, integer) from public, anon;
grant execute on function public.fn_admin_danh_sach_xa_phuong(text) to authenticated;
grant execute on function public.fn_admin_luu_xa_phuong(text, text, text) to authenticated;
grant execute on function public.fn_admin_cap_tai_khoan_giam_sat(uuid, text, text, uuid, date) to authenticated;
grant execute on function public.fn_admin_thu_hoi_tai_khoan_giam_sat(uuid) to authenticated;
grant execute on function public.fn_admin_danh_sach_tai_khoan_giam_sat(integer, integer) to authenticated;

-- 6. Sở tạo trường và mời Hiệu trưởng đầu tiên -----------------------------------------

alter table public.loi_moi_thanh_vien
  alter column nguoi_moi_id drop not null,
  add column nguoi_moi_auth_user_id uuid references auth.users(id) on delete set null,
  add constraint chk_loi_moi_nguoi_moi check (nguoi_moi_id is not null or nguoi_moi_auth_user_id is not null);

create or replace function public.fn_giam_sat_moi_hieu_truong_noi_bo(
  p_co_so_id uuid,
  p_email text,
  p_ho_ten text
)
returns uuid
language plpgsql
security definer
set search_path = pg_catalog, public
as $$
declare
  v_email text := pg_catalog.lower(pg_catalog.btrim(coalesce(p_email, '')));
  v_vai_tro_id uuid;
  v_loi_moi_id uuid;
begin
  if char_length(v_email) > 255 or v_email !~ '^[^@[:space:]]+@[^@[:space:]]+\.[^@[:space:]]+$' then
    raise exception using errcode = '22023', message = 'Email Hiệu trưởng chưa hợp lệ.';
  end if;

  if exists (
    select 1
    from public.nguoi_dung_vai_tro assigned
    join public.vai_tro role on role.id = assigned.vai_tro_id
    where assigned.co_so_id = p_co_so_id
      and role.ma = 'PRINCIPAL'
      and (assigned.valid_until is null or assigned.valid_until >= current_date)
  ) then
    raise exception using errcode = '23505', message = 'Trường đã có Hiệu trưởng. Việc thay Hiệu trưởng do Quản trị hệ thống thực hiện.';
  end if;

  if exists (select 1 from public.nguoi_dung app_user where pg_catalog.lower(app_user.email) = v_email) then
    raise exception using errcode = '23505', message = 'Email này đã thuộc một đơn vị trong hệ thống.';
  end if;

  if exists (
    select 1 from public.tai_khoan_giam_sat supervisor
    join auth.users auth_user on auth_user.id = supervisor.auth_user_id
    where pg_catalog.lower(auth_user.email) = v_email
  ) then
    raise exception using errcode = '23505', message = 'Email này là tài khoản giám sát, không thể làm Hiệu trưởng.';
  end if;

  select role.id into v_vai_tro_id from public.vai_tro role where role.ma = 'PRINCIPAL';
  if v_vai_tro_id is null then
    raise exception using errcode = 'P0001', message = 'Hệ thống chưa cấu hình vai trò Hiệu trưởng.';
  end if;

  update public.loi_moi_thanh_vien
  set trang_thai = 'da_huy'
  where co_so_id = p_co_so_id
    and vai_tro_id = v_vai_tro_id
    and trang_thai = 'cho_phan_hoi';

  insert into public.loi_moi_thanh_vien(
    co_so_id, email, ho_ten, vai_tro_id, nguoi_moi_id, nguoi_moi_auth_user_id
  ) values (
    p_co_so_id, v_email, nullif(pg_catalog.btrim(coalesce(p_ho_ten, '')), ''), v_vai_tro_id, null, auth.uid()
  )
  returning id into v_loi_moi_id;

  return v_loi_moi_id;
end;
$$;

revoke all on function public.fn_giam_sat_moi_hieu_truong_noi_bo(uuid, text, text) from public, anon, authenticated;

create or replace function public.fn_giam_sat_tao_co_so_va_moi_hieu_truong(
  p_ten_co_so text,
  p_ma_truong text,
  p_loai_hinh public.loai_hinh_co_so,
  p_cap_hoc public.cap_hoc[],
  p_xa_phuong_id uuid,
  p_nam_hoc_ten varchar,
  p_ngay_bat_dau date,
  p_ngay_ket_thuc date,
  p_email_hieu_truong text,
  p_ho_ten_hieu_truong text default null
)
returns table (co_so_id uuid, nam_hoc_id uuid, loi_moi_id uuid)
language plpgsql
security definer
set search_path = pg_catalog, public
as $$
declare
  v_supervisor record;
  v_bo_tieu_chuan_id uuid;
  v_co_so_id uuid;
  v_nam_hoc_id uuid;
  v_loi_moi_id uuid;
  v_ma_truong text := nullif(pg_catalog.btrim(coalesce(p_ma_truong, '')), '');
begin
  select * into v_supervisor from public.fn_giam_sat_hien_tai() limit 1;

  if v_supervisor.vai_tro is distinct from 'PROVINCE_OFFICER' then
    raise exception using errcode = '42501', message = 'Chỉ tài khoản Sở GDĐT được tạo trường.';
  end if;

  if nullif(pg_catalog.btrim(coalesce(p_ten_co_so, '')), '') is null then
    raise exception using errcode = '22023', message = 'Tên cơ sở giáo dục không được để trống.';
  end if;

  if v_ma_truong is null then
    raise exception using errcode = '22023', message = 'Mã trường không được để trống.';
  end if;

  if not public.fn_cap_hoc_hop_loai_hinh(p_loai_hinh, p_cap_hoc) then
    raise exception using errcode = '22023', message = 'Cấp học chưa phù hợp với loại hình đơn vị.';
  end if;

  if p_xa_phuong_id is not null and not exists (
    select 1 from public.danh_muc_xa_phuong ward
    where ward.id = p_xa_phuong_id and ward.tinh_thanh = v_supervisor.tinh_thanh
  ) then
    raise exception using errcode = '22023', message = 'Xã/phường không thuộc tỉnh của tài khoản Sở.';
  end if;

  if p_nam_hoc_ten !~ '^[0-9]{4}-[0-9]{4}$'
    or substring(p_nam_hoc_ten from 6 for 4)::integer <> substring(p_nam_hoc_ten from 1 for 4)::integer + 1 then
    raise exception using errcode = '22023', message = 'Năm học phải có dạng YYYY-YYYY và gồm hai năm liên tiếp.';
  end if;

  if p_ngay_ket_thuc <= p_ngay_bat_dau then
    raise exception using errcode = '22023', message = 'Ngày kết thúc năm học phải sau ngày bắt đầu.';
  end if;

  if exists (
    select 1 from public.co_so_giao_duc school
    where pg_catalog.lower(school.ma_truong) = pg_catalog.lower(v_ma_truong)
  ) then
    raise exception using errcode = '23505', message = 'Mã trường đã tồn tại trong hệ thống.';
  end if;

  select standard_set.id
  into v_bo_tieu_chuan_id
  from public.bo_tieu_chuan standard_set
  where standard_set.loai_hinh = p_loai_hinh
    and standard_set.trang_thai = 'dang_ap_dung'
    and (standard_set.ngay_hieu_luc is null or standard_set.ngay_hieu_luc <= p_ngay_ket_thuc)
  order by standard_set.ngay_hieu_luc desc nulls last, standard_set.version desc, standard_set.created_at desc
  limit 1;

  if v_bo_tieu_chuan_id is null then
    raise exception using errcode = 'P0001', message = 'Không tìm thấy bộ tiêu chuẩn phù hợp cho năm học ban đầu.';
  end if;

  insert into public.co_so_giao_duc(
    ten, ma_truong, loai_hinh, cap_hoc, tinh_thanh, xa_phuong_id, nguon_danh_muc, cho_phep_tu_dang_ky
  ) values (
    pg_catalog.btrim(p_ten_co_so), v_ma_truong, p_loai_hinh, p_cap_hoc,
    v_supervisor.tinh_thanh, p_xa_phuong_id, 'so_gddt', true
  )
  returning id into v_co_so_id;

  insert into public.nam_hoc(co_so_id, ten, ngay_bat_dau, ngay_ket_thuc, trang_thai, bo_tieu_chuan_id)
  values (v_co_so_id, p_nam_hoc_ten, p_ngay_bat_dau, p_ngay_ket_thuc, 'dang_hoat_dong', v_bo_tieu_chuan_id)
  returning id into v_nam_hoc_id;

  v_loi_moi_id := public.fn_giam_sat_moi_hieu_truong_noi_bo(v_co_so_id, p_email_hieu_truong, p_ho_ten_hieu_truong);

  perform public.fn_giam_sat_ghi_nhat_ky(
    v_co_so_id, 'SUPERVISION_SCHOOL_CREATED', 'co_so_giao_duc', v_co_so_id,
    jsonb_build_object('nam_hoc_id', v_nam_hoc_id, 'loi_moi_id', v_loi_moi_id)
  );

  return query select v_co_so_id, v_nam_hoc_id, v_loi_moi_id;
end;
$$;

create or replace function public.fn_giam_sat_moi_hieu_truong(
  p_co_so_id uuid,
  p_email text,
  p_ho_ten text default null
)
returns uuid
language plpgsql
security definer
set search_path = pg_catalog, public
as $$
declare
  v_loi_moi_id uuid;
begin
  if not public.fn_giam_sat_la_cap_tinh() then
    raise exception using errcode = '42501', message = 'Chỉ tài khoản Sở GDĐT được mời Hiệu trưởng.';
  end if;

  perform public.fn_giam_sat_yeu_cau_pham_vi(p_co_so_id);

  v_loi_moi_id := public.fn_giam_sat_moi_hieu_truong_noi_bo(p_co_so_id, p_email, p_ho_ten);

  perform public.fn_giam_sat_ghi_nhat_ky(
    p_co_so_id, 'SUPERVISION_PRINCIPAL_INVITED', 'loi_moi_thanh_vien', v_loi_moi_id
  );

  return v_loi_moi_id;
end;
$$;

revoke all on function public.fn_giam_sat_tao_co_so_va_moi_hieu_truong(
  text, text, public.loai_hinh_co_so, public.cap_hoc[], uuid, varchar, date, date, text, text
) from public, anon;
revoke all on function public.fn_giam_sat_moi_hieu_truong(uuid, text, text) from public, anon;
grant execute on function public.fn_giam_sat_tao_co_so_va_moi_hieu_truong(
  text, text, public.loai_hinh_co_so, public.cap_hoc[], uuid, varchar, date, date, text, text
) to authenticated;
grant execute on function public.fn_giam_sat_moi_hieu_truong(uuid, text, text) to authenticated;

create or replace function public.fn_giam_sat_them_xa_phuong(p_ten text)
returns uuid
language plpgsql
security definer
set search_path = pg_catalog, public
as $$
declare
  v_supervisor record;
  v_ten text := nullif(pg_catalog.btrim(coalesce(p_ten, '')), '');
  v_xa_id uuid;
begin
  select * into v_supervisor from public.fn_giam_sat_hien_tai() limit 1;

  if v_supervisor.vai_tro is distinct from 'PROVINCE_OFFICER' then
    raise exception using errcode = '42501', message = 'Chỉ tài khoản Sở GDĐT được thêm xã/phường/đặc khu.';
  end if;

  if v_ten is null or char_length(v_ten) > 150 then
    raise exception using errcode = '22023', message = 'Tên xã/phường/đặc khu không hợp lệ.';
  end if;

  insert into public.danh_muc_xa_phuong(tinh_thanh, ten)
  values (v_supervisor.tinh_thanh, v_ten)
  on conflict (tinh_thanh, (pg_catalog.lower(pg_catalog.btrim(ten))))
  do update set updated_at = now()
  returning id into v_xa_id;

  perform public.fn_giam_sat_ghi_nhat_ky(
    null, 'SUPERVISION_WARD_ADDED', 'danh_muc_xa_phuong', v_xa_id,
    jsonb_build_object('ten', v_ten)
  );

  return v_xa_id;
end;
$$;

revoke all on function public.fn_giam_sat_them_xa_phuong(text) from public, anon;
grant execute on function public.fn_giam_sat_them_xa_phuong(text) to authenticated;

-- Cổng kiểm tra 017: mọi SECURITY DEFINER trong public dùng đúng search_path = pg_catalog, public.
-- Hai hàm 076/077 mở rộng thêm schema auth; mọi truy cập auth.users đều đã viết đầy đủ tiền tố.
alter function public.fn_admin_danh_sach_tai_khoan(text, uuid, text, text, boolean, integer, integer)
  set search_path = pg_catalog, public;
alter function public.fn_admin_cau_hinh_tai_khoan_da_xac_thuc(uuid, uuid, text, boolean)
  set search_path = pg_catalog, public;

commit;
