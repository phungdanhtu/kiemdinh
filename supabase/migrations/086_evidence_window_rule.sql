begin;

-- Quy định cửa sổ minh chứng liền kề theo năm học đang tự đánh giá.
--   * Giai đoạn chuyển tiếp (năm học bắt đầu đến 2028, tức 2026-2027, 2027-2028, 2028-2029):
--     được dùng minh chứng của năm học đang đánh giá và 3 năm học liền kề trước đó.
--   * Từ năm học bắt đầu 2029 (2029-2030 trở đi): chỉ tính theo năm học hiện tại.
-- Văn bản ban hành lâu năm nhưng còn hiệu lực vẫn nhập được ở năm hiện tại và được gán nhãn năm hiện tại.
-- Nội dung của từng năm học được giữ nguyên trong hồ sơ năm đó; quy tắc chỉ quyết định phần được
-- dùng chéo năm cho bản tự đánh giá của năm học nhận.

create table if not exists public.quy_dinh_cua_so_minh_chung (
  id uuid primary key default gen_random_uuid(),
  tu_nam_bat_dau smallint,
  den_nam_bat_dau smallint,
  so_nam_lien_ke smallint not null check (so_nam_lien_ke between 0 and 10),
  ghi_chu text,
  updated_by uuid references public.nguoi_dung(id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint chk_quy_dinh_cua_so_khoang check (
    tu_nam_bat_dau is null or den_nam_bat_dau is null or tu_nam_bat_dau <= den_nam_bat_dau
  )
);

alter table public.quy_dinh_cua_so_minh_chung enable row level security;
revoke all on table public.quy_dinh_cua_so_minh_chung from public, anon, authenticated;

drop trigger if exists trg_quy_dinh_cua_so_updated_at on public.quy_dinh_cua_so_minh_chung;
create trigger trg_quy_dinh_cua_so_updated_at
before update on public.quy_dinh_cua_so_minh_chung
for each row execute function public.fn_set_updated_at();

insert into public.quy_dinh_cua_so_minh_chung(tu_nam_bat_dau, den_nam_bat_dau, so_nam_lien_ke, ghi_chu)
select null, 2028, 3,
  'Giai đoạn chuyển tiếp: năm học đang đánh giá (2026-2027, 2027-2028, 2028-2029) dùng minh chứng của năm hiện tại và 3 năm học liền kề trước đó.'
where not exists (select 1 from public.quy_dinh_cua_so_minh_chung);

insert into public.quy_dinh_cua_so_minh_chung(tu_nam_bat_dau, den_nam_bat_dau, so_nam_lien_ke, ghi_chu)
select 2029, null, 0,
  'Từ năm học 2029-2030: minh chứng chỉ được tính theo năm học hiện tại.'
where (select count(*) from public.quy_dinh_cua_so_minh_chung) = 1;

create or replace function public.fn_so_nam_lien_ke_minh_chung(p_nam_bat_dau integer)
returns integer
language sql
stable
security definer
set search_path = pg_catalog, public
as $$
  -- Không có quy định khớp thì không cho dùng năm liền kề (chặt nhất).
  select coalesce((
    select rule.so_nam_lien_ke
    from public.quy_dinh_cua_so_minh_chung rule
    where (rule.tu_nam_bat_dau is null or rule.tu_nam_bat_dau <= p_nam_bat_dau)
      and (rule.den_nam_bat_dau is null or rule.den_nam_bat_dau >= p_nam_bat_dau)
    order by rule.tu_nam_bat_dau desc nulls last, rule.created_at desc
    limit 1
  ), 0)::integer
$$;

revoke all on function public.fn_so_nam_lien_ke_minh_chung(integer) from public, anon;
grant execute on function public.fn_so_nam_lien_ke_minh_chung(integer) to authenticated;

-- Giao diện: quy định áp dụng cho một năm học bắt đầu từ năm nào.
create or replace function public.fn_quy_dinh_minh_chung_theo_nam(p_nam_bat_dau integer)
returns table (so_nam_lien_ke integer, ghi_chu text)
language sql
stable
security definer
set search_path = pg_catalog, public
as $$
  select
    public.fn_so_nam_lien_ke_minh_chung(p_nam_bat_dau),
    (
      select rule.ghi_chu
      from public.quy_dinh_cua_so_minh_chung rule
      where (rule.tu_nam_bat_dau is null or rule.tu_nam_bat_dau <= p_nam_bat_dau)
        and (rule.den_nam_bat_dau is null or rule.den_nam_bat_dau >= p_nam_bat_dau)
      order by rule.tu_nam_bat_dau desc nulls last, rule.created_at desc
      limit 1
    )
  where auth.uid() is not null
$$;

revoke all on function public.fn_quy_dinh_minh_chung_theo_nam(integer) from public, anon;
grant execute on function public.fn_quy_dinh_minh_chung_theo_nam(integer) to authenticated;

-- Quản trị hệ thống xem và sửa quy định.
create or replace function public.fn_admin_danh_sach_quy_dinh_cua_so_minh_chung()
returns table (
  id uuid,
  tu_nam_bat_dau smallint,
  den_nam_bat_dau smallint,
  so_nam_lien_ke smallint,
  ghi_chu text,
  updated_at timestamptz
)
language plpgsql
stable
security definer
set search_path = pg_catalog, public
as $$
begin
  perform public.fn_require_system_admin();

  return query
  select rule.id, rule.tu_nam_bat_dau, rule.den_nam_bat_dau, rule.so_nam_lien_ke, rule.ghi_chu, rule.updated_at
  from public.quy_dinh_cua_so_minh_chung rule
  order by rule.tu_nam_bat_dau nulls first, rule.den_nam_bat_dau nulls last;
end;
$$;

create or replace function public.fn_admin_luu_quy_dinh_cua_so_minh_chung(
  p_id uuid,
  p_tu_nam_bat_dau smallint,
  p_den_nam_bat_dau smallint,
  p_so_nam_lien_ke smallint,
  p_ghi_chu text default null
)
returns uuid
language plpgsql
security definer
set search_path = pg_catalog, public
as $$
declare
  v_actor_id uuid := public.fn_require_system_admin();
  v_id uuid;
begin
  if p_so_nam_lien_ke is null or p_so_nam_lien_ke not between 0 and 10 then
    raise exception using errcode = '22023', message = 'Số năm liền kề phải từ 0 đến 10.';
  end if;

  if p_tu_nam_bat_dau is not null and p_den_nam_bat_dau is not null and p_tu_nam_bat_dau > p_den_nam_bat_dau then
    raise exception using errcode = '22023', message = 'Khoảng năm học không hợp lệ.';
  end if;

  if exists (
    select 1
    from public.quy_dinh_cua_so_minh_chung rule
    where rule.id is distinct from p_id
      and (rule.tu_nam_bat_dau is null or p_den_nam_bat_dau is null or rule.tu_nam_bat_dau <= p_den_nam_bat_dau)
      and (rule.den_nam_bat_dau is null or p_tu_nam_bat_dau is null or rule.den_nam_bat_dau >= p_tu_nam_bat_dau)
  ) then
    raise exception using errcode = '23505', message = 'Khoảng năm học trùng với một quy định khác.';
  end if;

  if p_id is null then
    insert into public.quy_dinh_cua_so_minh_chung(
      tu_nam_bat_dau, den_nam_bat_dau, so_nam_lien_ke, ghi_chu, updated_by
    ) values (
      p_tu_nam_bat_dau, p_den_nam_bat_dau, p_so_nam_lien_ke,
      nullif(pg_catalog.btrim(coalesce(p_ghi_chu, '')), ''), v_actor_id
    )
    returning id into v_id;
  else
    update public.quy_dinh_cua_so_minh_chung
    set tu_nam_bat_dau = p_tu_nam_bat_dau,
        den_nam_bat_dau = p_den_nam_bat_dau,
        so_nam_lien_ke = p_so_nam_lien_ke,
        ghi_chu = nullif(pg_catalog.btrim(coalesce(p_ghi_chu, '')), ''),
        updated_by = v_actor_id
    where id = p_id
    returning id into v_id;

    if v_id is null then
      raise exception using errcode = 'P0002', message = 'Không tìm thấy quy định.';
    end if;
  end if;

  perform public.fn_log_audit(
    'EVIDENCE_WINDOW_RULE_SAVED', 'quy_dinh_cua_so_minh_chung', v_id, null,
    jsonb_build_object(
      'tu_nam_bat_dau', p_tu_nam_bat_dau,
      'den_nam_bat_dau', p_den_nam_bat_dau,
      'so_nam_lien_ke', p_so_nam_lien_ke
    )
  );

  return v_id;
end;
$$;

create or replace function public.fn_admin_xoa_quy_dinh_cua_so_minh_chung(p_id uuid)
returns void
language plpgsql
security definer
set search_path = pg_catalog, public
as $$
begin
  perform public.fn_require_system_admin();

  delete from public.quy_dinh_cua_so_minh_chung where id = p_id;

  if not found then
    raise exception using errcode = 'P0002', message = 'Không tìm thấy quy định.';
  end if;

  perform public.fn_log_audit('EVIDENCE_WINDOW_RULE_REMOVED', 'quy_dinh_cua_so_minh_chung', p_id, null, null);
end;
$$;

revoke all on function public.fn_admin_danh_sach_quy_dinh_cua_so_minh_chung() from public, anon;
revoke all on function public.fn_admin_luu_quy_dinh_cua_so_minh_chung(uuid, smallint, smallint, smallint, text)
from public, anon;
revoke all on function public.fn_admin_xoa_quy_dinh_cua_so_minh_chung(uuid) from public, anon;
grant execute on function public.fn_admin_danh_sach_quy_dinh_cua_so_minh_chung() to authenticated;
grant execute on function public.fn_admin_luu_quy_dinh_cua_so_minh_chung(uuid, smallint, smallint, smallint, text)
to authenticated;
grant execute on function public.fn_admin_xoa_quy_dinh_cua_so_minh_chung(uuid) to authenticated;

create or replace function public.fn_chuan_hoa_nam_nguon_minh_chung()
returns trigger
language plpgsql
security definer
set search_path = pg_catalog, public
as $$
declare
  v_nam_bat_dau integer;
  v_nam_tu_ngay integer;
  v_so_nam integer;
begin
  select pg_catalog.date_part('year', school_year.ngay_bat_dau)::integer
  into v_nam_bat_dau
  from public.nam_hoc school_year
  where school_year.id = new.nam_hoc_id
    and school_year.co_so_id = new.co_so_id;

  if v_nam_bat_dau is null then
    return new;
  end if;

  v_so_nam := public.fn_so_nam_lien_ke_minh_chung(v_nam_bat_dau);

  if new.nam_bat_dau_nguon is null then
    -- Năm học bắt đầu từ tháng 8: văn bản ban hành tháng 8 trở đi thuộc năm học bắt đầu năm đó.
    if new.ngay_ban_hanh is not null then
      v_nam_tu_ngay := case
        when pg_catalog.date_part('month', new.ngay_ban_hanh) >= 8
          then pg_catalog.date_part('year', new.ngay_ban_hanh)::integer
        else pg_catalog.date_part('year', new.ngay_ban_hanh)::integer - 1
      end;
    end if;

    new.nam_bat_dau_nguon := case
      when v_nam_tu_ngay between v_nam_bat_dau - v_so_nam and v_nam_bat_dau then v_nam_tu_ngay
      else v_nam_bat_dau
    end;
  end if;

  if new.nam_bat_dau_nguon not between v_nam_bat_dau - v_so_nam and v_nam_bat_dau then
    raise exception using
      errcode = '23514',
      message = case
        when v_so_nam = 0
          then 'Từ năm học này minh chứng chỉ được tính theo năm học hiện tại.'
        else format('Năm học của minh chứng chỉ được là năm học đang đánh giá hoặc %s năm học liền kề trước đó.', v_so_nam)
      end;
  end if;

  return new;
end;
$$;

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
    cross join generate_series(0, public.fn_so_nam_lien_ke_minh_chung(school_year.start_year)) as offsets(n)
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

create or replace function public.fn_danh_sach_minh_chung_co_the_mang_sang(p_nam_hoc_dich_id uuid)
returns table (
  id uuid,
  ma text,
  ten text,
  nam_hoc_ten text,
  nam_bat_dau_nguon smallint,
  trang_thai_xac_minh text,
  da_mang_sang boolean
)
language plpgsql
stable
security definer
set search_path = pg_catalog, public
as $$
declare
  v_co_so_id uuid := public.fn_current_co_so_id();
  v_nam_bat_dau integer;
begin
  if v_co_so_id is null or public.fn_current_nguoi_dung_id() is null then
    raise exception using errcode = '28000', message = 'Bạn cần đăng nhập và thuộc một cơ sở giáo dục.';
  end if;

  if not public.fn_is_management_role(v_co_so_id) then
    raise exception using errcode = '42501', message = 'Chỉ nhóm quản lý được mang minh chứng sang năm học mới.';
  end if;

  select pg_catalog.date_part('year', school_year.ngay_bat_dau)::integer into v_nam_bat_dau
  from public.nam_hoc school_year
  where school_year.id = p_nam_hoc_dich_id and school_year.co_so_id = v_co_so_id;

  if v_nam_bat_dau is null then
    raise exception using errcode = 'P0002', message = 'Không tìm thấy năm học đích của đơn vị.';
  end if;

  return query
  select
    evidence.id,
    evidence.ma::text,
    evidence.ten,
    source_year.ten::text,
    evidence.nam_bat_dau_nguon,
    evidence.trang_thai_xac_minh::text,
    exists (
      select 1 from public.minh_chung carried
      where carried.nam_hoc_id = p_nam_hoc_dich_id and carried.nguon_minh_chung_id = evidence.id
    )
  from public.minh_chung evidence
  join public.nam_hoc source_year on source_year.id = evidence.nam_hoc_id
  where evidence.co_so_id = v_co_so_id
    and evidence.nam_hoc_id <> p_nam_hoc_dich_id
    and evidence.deleted_at is null
    and not evidence.la_du_lieu_demo
    and evidence.trang_thai_xac_minh <> 'tu_choi'
    and evidence.nam_bat_dau_nguon between v_nam_bat_dau - public.fn_so_nam_lien_ke_minh_chung(v_nam_bat_dau) and v_nam_bat_dau
    and public.fn_so_nam_lien_ke_minh_chung(v_nam_bat_dau) > 0
  order by evidence.nam_bat_dau_nguon desc, evidence.ma;
end;
$$;

create or replace function public.fn_mang_minh_chung_sang_nam_hoc(
  p_nam_hoc_dich_id uuid,
  p_minh_chung_ids uuid[] default null
)
returns jsonb
language plpgsql
security definer
set search_path = pg_catalog, public
as $$
declare
  v_co_so_id uuid := public.fn_current_co_so_id();
  v_actor_id uuid := public.fn_current_nguoi_dung_id();
  v_nam_bat_dau integer;
  v_source public.minh_chung%rowtype;
  v_root_criterion uuid;
  v_new_id uuid;
  v_ma text;
  v_carried integer := 0;
  v_existing integer := 0;
  v_skipped integer := 0;
  v_criterion_links integer := 0;
  v_assessment_links integer := 0;
  v_count integer;
begin
  if v_co_so_id is null or v_actor_id is null then
    raise exception using errcode = '28000', message = 'Bạn cần đăng nhập và thuộc một cơ sở giáo dục.';
  end if;

  if not public.fn_is_management_role(v_co_so_id) then
    raise exception using errcode = '42501', message = 'Chỉ nhóm quản lý được mang minh chứng sang năm học mới.';
  end if;

  select pg_catalog.date_part('year', school_year.ngay_bat_dau)::integer into v_nam_bat_dau
  from public.nam_hoc school_year
  where school_year.id = p_nam_hoc_dich_id and school_year.co_so_id = v_co_so_id;

  if v_nam_bat_dau is null then
    raise exception using errcode = 'P0002', message = 'Không tìm thấy năm học đích của đơn vị.';
  end if;

  if public.fn_so_nam_lien_ke_minh_chung(v_nam_bat_dau) = 0 then
    raise exception using errcode = '22023',
      message = 'Từ năm học này minh chứng chỉ được tính theo năm học hiện tại nên không mang minh chứng sang.';
  end if;

  for v_source in
    select evidence.*
    from public.minh_chung evidence
    where evidence.co_so_id = v_co_so_id
      and evidence.nam_hoc_id <> p_nam_hoc_dich_id
      and evidence.deleted_at is null
      and not evidence.la_du_lieu_demo
      and evidence.trang_thai_xac_minh <> 'tu_choi'
      and evidence.nam_bat_dau_nguon between v_nam_bat_dau - public.fn_so_nam_lien_ke_minh_chung(v_nam_bat_dau) and v_nam_bat_dau
      and (p_minh_chung_ids is null or evidence.id = any(p_minh_chung_ids))
    order by evidence.nam_bat_dau_nguon, evidence.ma
  loop
    if exists (
      select 1 from public.minh_chung carried
      where carried.nam_hoc_id = p_nam_hoc_dich_id and carried.nguon_minh_chung_id = v_source.id
    ) then
      v_existing := v_existing + 1;
      continue;
    end if;

    -- Tiêu chí gốc của minh chứng gốc, đối chiếu sang tiêu chí cùng mã của năm học đích.
    select target.id
    into v_root_criterion
    from public.minh_chung_tieu_chi link
    join public.tieu_chi source_criterion on source_criterion.id = link.tieu_chi_id
    join public.v_tieu_chi_nam_hoc target
      on target.nam_hoc_id = p_nam_hoc_dich_id and target.co_so_id = v_co_so_id
      and target.ma = source_criterion.ma
    where link.minh_chung_id = v_source.id
    order by link.la_tieu_chi_goc desc, source_criterion.ma
    limit 1;

    if v_root_criterion is null then
      v_skipped := v_skipped + 1;
      continue;
    end if;

    v_ma := public.fn_sinh_ma_minh_chung(v_root_criterion, v_co_so_id);

    insert into public.minh_chung(
      co_so_id, nam_hoc_id, ma, ten, loai_tep, duong_dan, storage_path, hash_tep, kich_thuoc,
      ngay_ban_hanh, ngay_het_gia_tri, nguoi_tai_len,
      trang_thai_xac_minh, nguoi_xac_minh, ngay_xac_minh,
      ghi_chu, nam_bat_dau_nguon, nguon_minh_chung_id
    ) values (
      v_co_so_id, p_nam_hoc_dich_id, v_ma, v_source.ten, v_source.loai_tep, v_source.duong_dan,
      v_source.storage_path, v_source.hash_tep, v_source.kich_thuoc,
      v_source.ngay_ban_hanh, v_source.ngay_het_gia_tri, v_actor_id,
      v_source.trang_thai_xac_minh, v_source.nguoi_xac_minh, v_source.ngay_xac_minh,
      'Mang sang từ ' || v_source.ma, v_source.nam_bat_dau_nguon, v_source.id
    )
    returning id into v_new_id;

    insert into public.minh_chung_tieu_chi(minh_chung_id, tieu_chi_id, la_tieu_chi_goc, created_by)
    select
      v_new_id,
      target.id,
      bool_or(link.la_tieu_chi_goc),
      v_actor_id
    from public.minh_chung_tieu_chi link
    join public.tieu_chi source_criterion on source_criterion.id = link.tieu_chi_id
    join public.v_tieu_chi_nam_hoc target
      on target.nam_hoc_id = p_nam_hoc_dich_id and target.co_so_id = v_co_so_id
      and target.ma = source_criterion.ma
    where link.minh_chung_id = v_source.id
    group by target.id
    on conflict (minh_chung_id, tieu_chi_id) do nothing;

    get diagnostics v_count = row_count;
    v_criterion_links := v_criterion_links + v_count;

    -- Bảo đảm có đúng một tiêu chí gốc.
    update public.minh_chung_tieu_chi link
    set la_tieu_chi_goc = (link.tieu_chi_id = v_root_criterion)
    where link.minh_chung_id = v_new_id;

    v_carried := v_carried + 1;
  end loop;

  -- Bản tự đánh giá của năm đích kế thừa từ năm trước: gắn lại các minh chứng đã mang sang.
  insert into public.tu_danh_gia_minh_chung(co_so_id, nam_hoc_id, tu_danh_gia_id, minh_chung_id, created_by)
  select distinct
    v_co_so_id, p_nam_hoc_dich_id, new_assessment.id, carried.id, v_actor_id
  from public.minh_chung carried
  join public.tu_danh_gia_minh_chung old_link on old_link.minh_chung_id = carried.nguon_minh_chung_id
  join public.tu_danh_gia new_assessment
    on new_assessment.ke_thua_tu_id = old_link.tu_danh_gia_id
    and new_assessment.co_so_id = v_co_so_id
    and new_assessment.nam_hoc_id = p_nam_hoc_dich_id
  where carried.nam_hoc_id = p_nam_hoc_dich_id
    and carried.co_so_id = v_co_so_id
    and carried.deleted_at is null
    and new_assessment.trang_thai in ('nhap', 'ke_thua_cho_cap_nhat')
    and (p_minh_chung_ids is null or carried.nguon_minh_chung_id = any(p_minh_chung_ids))
    and exists (
      select 1 from public.minh_chung_tieu_chi criterion_link
      where criterion_link.minh_chung_id = carried.id
        and criterion_link.tieu_chi_id = new_assessment.tieu_chi_id
    )
  on conflict (tu_danh_gia_id, minh_chung_id) do nothing;

  get diagnostics v_assessment_links = row_count;

  perform public.fn_log_audit(
    'EVIDENCE_CARRIED_OVER', 'nam_hoc', p_nam_hoc_dich_id, null,
    jsonb_build_object(
      'mang_sang', v_carried, 'da_co', v_existing, 'bo_qua', v_skipped,
      'lien_ket_tieu_chi', v_criterion_links, 'lien_ket_tu_danh_gia', v_assessment_links
    )
  );

  return jsonb_build_object(
    'mang_sang', v_carried,
    'da_co', v_existing,
    'bo_qua', v_skipped,
    'lien_ket_tieu_chi', v_criterion_links,
    'lien_ket_tu_danh_gia', v_assessment_links
  );
end;
$$;

commit;
