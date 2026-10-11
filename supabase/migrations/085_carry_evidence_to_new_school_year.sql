begin;

-- Mang minh chứng sang năm học mới mà không phải tải lại tệp.
--
-- Mỗi minh chứng thuộc đúng một năm học, nên "mang sang" tạo một bản ghi minh chứng mới ở năm học
-- đích, TRỎ CÙNG TỆP (không sao chép tệp, cùng SHA-256) và giữ nhãn năm học của minh chứng.
-- Bản mới có mã riêng theo bộ đếm của trường, gắn các tiêu chí tương ứng của năm đích (theo mã tiêu
-- chí) và nguon_minh_chung_id để truy vết, tránh mang trùng. Minh chứng đã xác minh giữ trạng thái
-- xác minh vì cùng một tệp đã được kiểm tra.

alter table public.minh_chung
  add column if not exists nguon_minh_chung_id uuid references public.minh_chung(id) on delete set null;

create unique index if not exists uq_minh_chung_mang_sang
  on public.minh_chung(nam_hoc_id, nguon_minh_chung_id)
  where nguon_minh_chung_id is not null;

comment on column public.minh_chung.nguon_minh_chung_id is
  'Minh chứng gốc ở năm học trước mà bản ghi này được mang sang; hai bản ghi dùng chung một tệp.';

-- Đường dẫn tệp phải thuộc đúng trường. Bản ghi mang sang được phép trỏ tệp nằm trong thư mục năm học gốc.
alter table public.minh_chung drop constraint if exists ck_minh_chung_storage_path_tenant_year;
alter table public.minh_chung
  add constraint ck_minh_chung_storage_path_tenant_year check (
    storage_path is null
    or (
      (
        storage_path like (co_so_id::text || '/' || nam_hoc_id::text || '/%')
        or (nguon_minh_chung_id is not null and storage_path like (co_so_id::text || '/%'))
      )
      and storage_path !~ '(^|/)\.{1,2}(/|$)'
      and position('//' in storage_path) = 0
    )
  );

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
    and evidence.nam_bat_dau_nguon between v_nam_bat_dau - 3 and v_nam_bat_dau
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

  for v_source in
    select evidence.*
    from public.minh_chung evidence
    where evidence.co_so_id = v_co_so_id
      and evidence.nam_hoc_id <> p_nam_hoc_dich_id
      and evidence.deleted_at is null
      and not evidence.la_du_lieu_demo
      and evidence.trang_thai_xac_minh <> 'tu_choi'
      and evidence.nam_bat_dau_nguon between v_nam_bat_dau - 3 and v_nam_bat_dau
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

revoke all on function public.fn_danh_sach_minh_chung_co_the_mang_sang(uuid) from public, anon;
revoke all on function public.fn_mang_minh_chung_sang_nam_hoc(uuid, uuid[]) from public, anon;
grant execute on function public.fn_danh_sach_minh_chung_co_the_mang_sang(uuid) to authenticated;
grant execute on function public.fn_mang_minh_chung_sang_nam_hoc(uuid, uuid[]) to authenticated;

commit;
