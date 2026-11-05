begin;

-- Quyết định của PM ngày 02/11/2026 (K-Q1, K-Q2 trong báo cáo kết nối kho minh chứng):
--   K-Q1: một mã minh chứng gồm nhiều tệp  -> thêm bảng minh_chung_tep.
--   K-Q2: giữ nguyên mã qua các năm học    -> mã duy nhất theo trường VÀ năm học;
--         "mang sang năm mới" giữ mã cũ thay vì sinh mã mới.
--
-- fn_sinh_ma_minh_chung vẫn lấy số lớn nhất trên mọi năm học của trường, nên minh chứng mới không
-- bao giờ dùng lại một mã đã có. Nhờ vậy cùng một mã ở hai năm luôn là cùng một minh chứng.

alter table public.minh_chung
  drop constraint minh_chung_co_so_id_ma_key;

alter table public.minh_chung
  add constraint uq_minh_chung_truong_nam_ma unique (co_so_id, nam_hoc_id, ma);

create index if not exists idx_minh_chung_truong_ma
  on public.minh_chung(co_so_id, ma);

-- Mỗi tệp thuộc một minh chứng. Các cột tệp trên minh_chung (storage_path, duong_dan, hash_tep...)
-- được giữ lại làm "tệp chính" để các màn hình và báo cáo hiện có chạy nguyên trạng; trigger bên dưới
-- đồng bộ chúng sang đây, nên bảng này luôn liệt kê đủ tệp của minh chứng.
create table public.minh_chung_tep (
  id uuid primary key default gen_random_uuid(),
  co_so_id uuid not null references public.co_so_giao_duc(id),
  minh_chung_id uuid not null references public.minh_chung(id) on delete cascade,
  la_tep_chinh boolean not null default false,
  nguon text not null check (nguon in ('storage', 'lien_ket', 'google_drive', 'onedrive', 'manifest')),
  ma_dinh_danh_nguon text,
  storage_path text,
  duong_dan text,
  ten_tep text not null,
  loai_tep varchar(100),
  hash_tep varchar(64),
  kich_thuoc bigint,
  nam_bat_dau_nguon smallint,
  trang_thai_xac_minh public.trang_thai_xac_minh_minh_chung not null default 'cho_xac_minh',
  khoa_tep text generated always as (coalesce(ma_dinh_danh_nguon, storage_path, duong_dan)) stored,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint ck_minh_chung_tep_co_khoa check (coalesce(ma_dinh_danh_nguon, storage_path, duong_dan) is not null),
  constraint uq_minh_chung_tep_khoa unique (minh_chung_id, khoa_tep)
);

create unique index uq_minh_chung_tep_chinh
  on public.minh_chung_tep(minh_chung_id)
  where la_tep_chinh;

create index idx_minh_chung_tep_truong on public.minh_chung_tep(co_so_id);

comment on table public.minh_chung_tep is
  'Các tệp của một minh chứng (một mã MC gồm nhiều tệp). Tệp gốc có thể nằm ở Storage hoặc kho của trường.';
comment on column public.minh_chung_tep.khoa_tep is
  'Định danh tệp trong minh chứng: mã của nhà cung cấp, nếu không có thì đường dẫn; dùng để không ghi trùng.';
comment on column public.minh_chung_tep.trang_thai_xac_minh is
  'Trạng thái của riêng tệp. Tệp gộp vào minh chứng đã xác minh giữ trạng thái của nó, không tự thành đã xác minh.';

alter table public.minh_chung_tep enable row level security;

-- Chỉ đọc qua RLS theo đúng quyền đọc minh chứng; ghi qua trigger và RPC SECURITY DEFINER.
create policy minh_chung_tep_select on public.minh_chung_tep
  for select to authenticated
  using (public.fn_can_read_minh_chung(minh_chung_id));

revoke all on table public.minh_chung_tep from public, anon, authenticated;
grant select on table public.minh_chung_tep to authenticated;

insert into public.minh_chung_tep(
  co_so_id, minh_chung_id, la_tep_chinh, nguon, storage_path, duong_dan, ten_tep,
  loai_tep, hash_tep, kich_thuoc, nam_bat_dau_nguon, trang_thai_xac_minh, created_at, updated_at
)
select
  evidence.co_so_id, evidence.id, true,
  case when evidence.storage_path is not null then 'storage' else 'lien_ket' end,
  evidence.storage_path, case when evidence.storage_path is null then evidence.duong_dan end,
  evidence.ten, evidence.loai_tep, evidence.hash_tep, evidence.kich_thuoc,
  evidence.nam_bat_dau_nguon, evidence.trang_thai_xac_minh, evidence.created_at, evidence.updated_at
from public.minh_chung evidence
where coalesce(evidence.storage_path, evidence.duong_dan) is not null;

create or replace function public.fn_dong_bo_tep_chinh_minh_chung()
returns trigger
language plpgsql
security definer
set search_path = pg_catalog, public
as $$
declare
  v_khoa text := coalesce(new.storage_path, new.duong_dan);
begin
  if v_khoa is null then
    delete from public.minh_chung_tep file where file.minh_chung_id = new.id and file.la_tep_chinh;
    return null;
  end if;

  -- Tệp chính mới có thể trùng một tệp phụ đã có; khi đó tệp phụ được nâng thành tệp chính.
  delete from public.minh_chung_tep file
  where file.minh_chung_id = new.id and file.khoa_tep = v_khoa and not file.la_tep_chinh;

  insert into public.minh_chung_tep(
    co_so_id, minh_chung_id, la_tep_chinh, nguon, storage_path, duong_dan, ten_tep,
    loai_tep, hash_tep, kich_thuoc, nam_bat_dau_nguon, trang_thai_xac_minh
  ) values (
    new.co_so_id, new.id, true,
    case when new.storage_path is not null then 'storage' else 'lien_ket' end,
    new.storage_path, case when new.storage_path is null then new.duong_dan end,
    new.ten, new.loai_tep, new.hash_tep, new.kich_thuoc, new.nam_bat_dau_nguon, new.trang_thai_xac_minh
  )
  on conflict (minh_chung_id) where la_tep_chinh do update set
    nguon = excluded.nguon,
    storage_path = excluded.storage_path,
    duong_dan = excluded.duong_dan,
    ten_tep = excluded.ten_tep,
    loai_tep = excluded.loai_tep,
    hash_tep = excluded.hash_tep,
    kich_thuoc = excluded.kich_thuoc,
    nam_bat_dau_nguon = excluded.nam_bat_dau_nguon,
    trang_thai_xac_minh = excluded.trang_thai_xac_minh,
    updated_at = now();

  return null;
end;
$$;

revoke all on function public.fn_dong_bo_tep_chinh_minh_chung() from public, anon, authenticated;

create trigger trg_minh_chung_dong_bo_tep_chinh
after insert or update of storage_path, duong_dan, ten, loai_tep, hash_tep, kich_thuoc, nam_bat_dau_nguon, trang_thai_xac_minh
on public.minh_chung
for each row execute function public.fn_dong_bo_tep_chinh_minh_chung();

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
      where carried.nam_hoc_id = p_nam_hoc_dich_id
        and (carried.nguon_minh_chung_id = evidence.id
          or (carried.co_so_id = evidence.co_so_id and carried.ma = evidence.ma))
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
  v_target public.minh_chung%rowtype;
  v_root_criterion uuid;
  v_new_id uuid;
  v_source_year text;
  v_carried integer := 0;
  v_existing integer := 0;
  v_skipped integer := 0;
  v_merged_files integer := 0;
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

  -- Năm gần nhất đi trước: khi nhiều năm cùng một mã, thông tin của bản mới nhất làm bản ghi ở năm đích,
  -- tệp của các năm cũ hơn được gộp vào.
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
    order by evidence.nam_bat_dau_nguon desc, evidence.ma, evidence.id
  loop
    if exists (
      select 1 from public.minh_chung carried
      where carried.nam_hoc_id = p_nam_hoc_dich_id and carried.nguon_minh_chung_id = v_source.id
    ) then
      v_existing := v_existing + 1;
      continue;
    end if;

    select evidence.* into v_target
    from public.minh_chung evidence
    where evidence.co_so_id = v_co_so_id
      and evidence.nam_hoc_id = p_nam_hoc_dich_id
      and evidence.ma = v_source.ma;

    if v_target.id is not null then
      v_existing := v_existing + 1;
      -- Bản ghi đã xóa hoặc bị từ chối ở năm đích là quyết định của người dùng: không gộp thêm vào.
      if v_target.deleted_at is null and v_target.trang_thai_xac_minh <> 'tu_choi' then
        insert into public.minh_chung_tep(
          co_so_id, minh_chung_id, la_tep_chinh, nguon, ma_dinh_danh_nguon, storage_path, duong_dan,
          ten_tep, loai_tep, hash_tep, kich_thuoc, nam_bat_dau_nguon, trang_thai_xac_minh
        )
        select
          file.co_so_id, v_target.id, false, file.nguon, file.ma_dinh_danh_nguon, file.storage_path, file.duong_dan,
          file.ten_tep, file.loai_tep, file.hash_tep, file.kich_thuoc, file.nam_bat_dau_nguon, file.trang_thai_xac_minh
        from public.minh_chung_tep file
        where file.minh_chung_id = v_source.id
        on conflict (minh_chung_id, khoa_tep) do nothing;

        get diagnostics v_count = row_count;
        v_merged_files := v_merged_files + v_count;
      end if;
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

    select school_year.ten::text into v_source_year
    from public.nam_hoc school_year where school_year.id = v_source.nam_hoc_id;

    insert into public.minh_chung(
      co_so_id, nam_hoc_id, ma, ten, loai_tep, duong_dan, storage_path, hash_tep, kich_thuoc,
      ngay_ban_hanh, ngay_het_gia_tri, nguoi_tai_len,
      trang_thai_xac_minh, nguoi_xac_minh, ngay_xac_minh,
      ghi_chu, nam_bat_dau_nguon, nguon_minh_chung_id
    ) values (
      v_co_so_id, p_nam_hoc_dich_id, v_source.ma, v_source.ten, v_source.loai_tep, v_source.duong_dan,
      v_source.storage_path, v_source.hash_tep, v_source.kich_thuoc,
      v_source.ngay_ban_hanh, v_source.ngay_het_gia_tri, v_actor_id,
      v_source.trang_thai_xac_minh, v_source.nguoi_xac_minh, v_source.ngay_xac_minh,
      'Mang sang từ năm học ' || v_source_year, v_source.nam_bat_dau_nguon, v_source.id
    )
    returning id into v_new_id;

    -- Tệp chính đã được trigger tạo; chép thêm các tệp phụ của bản gốc.
    insert into public.minh_chung_tep(
      co_so_id, minh_chung_id, la_tep_chinh, nguon, ma_dinh_danh_nguon, storage_path, duong_dan,
      ten_tep, loai_tep, hash_tep, kich_thuoc, nam_bat_dau_nguon, trang_thai_xac_minh
    )
    select
      file.co_so_id, v_new_id, false, file.nguon, file.ma_dinh_danh_nguon, file.storage_path, file.duong_dan,
      file.ten_tep, file.loai_tep, file.hash_tep, file.kich_thuoc, file.nam_bat_dau_nguon, file.trang_thai_xac_minh
    from public.minh_chung_tep file
    where file.minh_chung_id = v_source.id and not file.la_tep_chinh
    on conflict (minh_chung_id, khoa_tep) do nothing;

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

  -- Bản tự đánh giá của năm đích kế thừa từ năm trước: gắn lại minh chứng theo nguồn đã ghi hoặc cùng mã,
  -- vì minh chứng được gộp từ năm khác không phải nguon_minh_chung_id của bản ghi năm đích.
  insert into public.tu_danh_gia_minh_chung(co_so_id, nam_hoc_id, tu_danh_gia_id, minh_chung_id, created_by)
  select distinct
    v_co_so_id, p_nam_hoc_dich_id, new_assessment.id, carried.id, v_actor_id
  from public.minh_chung carried
  join public.minh_chung source_evidence
    on source_evidence.co_so_id = carried.co_so_id
    and source_evidence.nam_hoc_id <> carried.nam_hoc_id
    and (source_evidence.id = carried.nguon_minh_chung_id or source_evidence.ma = carried.ma)
  join public.tu_danh_gia_minh_chung old_link on old_link.minh_chung_id = source_evidence.id
  join public.tu_danh_gia new_assessment
    on new_assessment.ke_thua_tu_id = old_link.tu_danh_gia_id
    and new_assessment.co_so_id = v_co_so_id
    and new_assessment.nam_hoc_id = p_nam_hoc_dich_id
  where carried.nam_hoc_id = p_nam_hoc_dich_id
    and carried.co_so_id = v_co_so_id
    and carried.deleted_at is null
    and new_assessment.trang_thai in ('nhap', 'ke_thua_cho_cap_nhat')
    and (p_minh_chung_ids is null or source_evidence.id = any(p_minh_chung_ids))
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
      'mang_sang', v_carried, 'da_co', v_existing, 'bo_qua', v_skipped, 'gop_tep', v_merged_files,
      'lien_ket_tieu_chi', v_criterion_links, 'lien_ket_tu_danh_gia', v_assessment_links
    )
  );

  return jsonb_build_object(
    'mang_sang', v_carried,
    'da_co', v_existing,
    'bo_qua', v_skipped,
    'gop_tep', v_merged_files,
    'lien_ket_tieu_chi', v_criterion_links,
    'lien_ket_tu_danh_gia', v_assessment_links
  );
end;
$$;

commit;
