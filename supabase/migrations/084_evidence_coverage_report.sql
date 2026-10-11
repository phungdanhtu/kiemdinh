begin;

-- Độ phủ minh chứng theo tiêu chí và năm học: với mỗi tiêu chí của năm học đang đánh giá, đếm số
-- minh chứng của năm đang đánh giá và 3 năm liền kề trước đó (theo nhãn nam_bat_dau_nguon).
-- so_hop_le = đã xác minh và còn hiệu lực tại ngày xét của năm học mà minh chứng thuộc về.

create or replace function public.fn_do_phu_minh_chung_noi_bo(
  p_co_so_id uuid,
  p_nam_hoc_id uuid
)
returns table (
  tieu_chuan_so smallint,
  tieu_chuan_ten text,
  tieu_chi_id uuid,
  ma_tieu_chi text,
  ten_tieu_chi text,
  la_bat_buoc boolean,
  nam_bat_dau smallint,
  so_minh_chung integer,
  so_hop_le integer
)
language sql
stable
security definer
set search_path = pg_catalog, public
as $$
  with school_year as (
    select pg_catalog.date_part('year', year.ngay_bat_dau)::integer as start_year
    from public.nam_hoc year
    where year.id = p_nam_hoc_id and year.co_so_id = p_co_so_id
  ), window_years as (
    select (school_year.start_year - offsets.n)::smallint as nam_bat_dau
    from school_year
    cross join generate_series(0, 3) as offsets(n)
  )
  select
    criterion.tieu_chuan_so_thu_tu::smallint,
    criterion.tieu_chuan_ten::text,
    criterion.id,
    criterion.ma::text,
    criterion.ten::text,
    criterion.la_bat_buoc,
    window_years.nam_bat_dau,
    coalesce(counts.so_minh_chung, 0)::integer,
    coalesce(counts.so_hop_le, 0)::integer
  from public.v_tieu_chi_nam_hoc criterion
  cross join window_years
  left join lateral (
    select
      count(distinct evidence.id) as so_minh_chung,
      count(distinct evidence.id) filter (
        where evidence.trang_thai_xac_minh = 'da_xac_minh'
          and (
            evidence.ngay_het_gia_tri is null
            or evidence.ngay_het_gia_tri >= public.fn_ngay_xet_hieu_luc_minh_chung(
              evidence.nam_bat_dau_nguon, evidence.nam_hoc_id
            )
          )
      ) as so_hop_le
    from public.minh_chung_tieu_chi link
    join public.minh_chung evidence on evidence.id = link.minh_chung_id
    where link.tieu_chi_id = criterion.id
      and evidence.co_so_id = p_co_so_id
      and evidence.nam_hoc_id = p_nam_hoc_id
      and evidence.nam_bat_dau_nguon = window_years.nam_bat_dau
      and evidence.deleted_at is null
      and not evidence.la_du_lieu_demo
  ) counts on true
  where criterion.nam_hoc_id = p_nam_hoc_id
    and criterion.co_so_id = p_co_so_id
  order by criterion.tieu_chuan_so_thu_tu, criterion.thu_tu, criterion.ma, window_years.nam_bat_dau desc
$$;

revoke all on function public.fn_do_phu_minh_chung_noi_bo(uuid, uuid) from public, anon, authenticated;

create or replace function public.fn_bao_cao_do_phu_minh_chung(p_nam_hoc_id uuid)
returns table (
  tieu_chuan_so smallint,
  tieu_chuan_ten text,
  tieu_chi_id uuid,
  ma_tieu_chi text,
  ten_tieu_chi text,
  la_bat_buoc boolean,
  nam_bat_dau smallint,
  so_minh_chung integer,
  so_hop_le integer
)
language plpgsql
stable
security definer
set search_path = pg_catalog, public
as $$
declare
  v_co_so_id uuid := public.fn_current_co_so_id();
begin
  if v_co_so_id is null or not public.fn_has_permission('evidence.read', v_co_so_id) then
    raise exception using errcode = '42501', message = 'Bạn không có quyền xem độ phủ minh chứng.';
  end if;

  if not exists (
    select 1 from public.nam_hoc school_year
    where school_year.id = p_nam_hoc_id and school_year.co_so_id = v_co_so_id
  ) then
    raise exception using errcode = 'P0002', message = 'Năm học không thuộc đơn vị hiện tại.';
  end if;

  return query select * from public.fn_do_phu_minh_chung_noi_bo(v_co_so_id, p_nam_hoc_id);
end;
$$;

revoke all on function public.fn_bao_cao_do_phu_minh_chung(uuid) from public, anon;
grant execute on function public.fn_bao_cao_do_phu_minh_chung(uuid) to authenticated;

-- Tài khoản giám sát (Sở, xã) xem độ phủ của trường trong phạm vi.
create or replace function public.fn_giam_sat_do_phu_minh_chung(p_co_so_id uuid, p_nam_hoc_id uuid)
returns table (
  tieu_chuan_so smallint,
  tieu_chuan_ten text,
  tieu_chi_id uuid,
  ma_tieu_chi text,
  ten_tieu_chi text,
  la_bat_buoc boolean,
  nam_bat_dau smallint,
  so_minh_chung integer,
  so_hop_le integer
)
language plpgsql
stable
security definer
set search_path = pg_catalog, public
as $$
begin
  perform public.fn_giam_sat_yeu_cau_pham_vi(p_co_so_id);

  if not exists (
    select 1 from public.nam_hoc school_year
    where school_year.id = p_nam_hoc_id and school_year.co_so_id = p_co_so_id
  ) then
    raise exception using errcode = 'P0002', message = 'Không tìm thấy năm học của đơn vị.';
  end if;

  return query select * from public.fn_do_phu_minh_chung_noi_bo(p_co_so_id, p_nam_hoc_id);
end;
$$;

revoke all on function public.fn_giam_sat_do_phu_minh_chung(uuid, uuid) from public, anon;
grant execute on function public.fn_giam_sat_do_phu_minh_chung(uuid, uuid) to authenticated;

-- Danh sách minh chứng cho giám sát: thêm năm học của minh chứng và bộ lọc theo năm.
drop function if exists public.fn_giam_sat_danh_sach_minh_chung(uuid, uuid, integer, integer);

create or replace function public.fn_giam_sat_danh_sach_minh_chung(
  p_co_so_id uuid,
  p_nam_hoc_id uuid,
  p_limit integer default 25,
  p_offset integer default 0,
  p_nam_bat_dau_nguon smallint default null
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
  nam_bat_dau_nguon smallint,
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
    evidence.nam_bat_dau_nguon,
    count(*) over ()
  from public.minh_chung evidence
  where evidence.co_so_id = p_co_so_id
    and evidence.nam_hoc_id = p_nam_hoc_id
    and evidence.deleted_at is null
    and not evidence.la_du_lieu_demo
    and (p_nam_bat_dau_nguon is null or evidence.nam_bat_dau_nguon = p_nam_bat_dau_nguon)
  order by evidence.ma
  limit p_limit offset p_offset;
end;
$$;

revoke all on function public.fn_giam_sat_danh_sach_minh_chung(uuid, uuid, integer, integer, smallint)
from public, anon;
grant execute on function public.fn_giam_sat_danh_sach_minh_chung(uuid, uuid, integer, integer, smallint)
to authenticated;

commit;
