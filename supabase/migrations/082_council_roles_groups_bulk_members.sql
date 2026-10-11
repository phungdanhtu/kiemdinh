begin;

-- Hội đồng tự đánh giá theo Thông tư:
--   Chủ tịch, Phó Chủ tịch, Thư ký tổng hợp, Nhóm trưởng/Nhóm phó/Thư ký nhóm (phụ trách từng
--   Tiêu chuẩn) và Ủy viên (đại diện lãnh đạo, tổ văn phòng, tổ chuyên môn, giáo viên).
-- Chủ tịch/Phó Chủ tịch (và Hiệu trưởng) thêm, bớt, điều chỉnh thành viên. Chỉ Hiệu trưởng hoặc
-- Quản trị hệ thống chỉ định Chủ tịch/Phó Chủ tịch.

-- 1. Cấu trúc ---------------------------------------------------------------------------

alter table public.thanh_vien_hoi_dong
  add column if not exists thanh_phan_dai_dien varchar(30),
  add column if not exists tieu_chuan_id uuid references public.tieu_chuan(id) on delete restrict,
  add column if not exists vai_tro_he_thong_cap text[] not null default '{}';

update public.thanh_vien_hoi_dong
set vai_tro_hoi_dong = 'thu_ky_tong_hop'
where vai_tro_hoi_dong = 'thu_ky';

-- Dữ liệu cũ có thể có nhiều Chủ tịch/Thư ký tổng hợp: giữ người đầu tiên, còn lại thành Ủy viên.
with ranked as (
  select
    member.id,
    row_number() over (
      partition by member.hoi_dong_id, member.vai_tro_hoi_dong
      order by member.thu_tu, member.created_at, member.id
    ) as position
  from public.thanh_vien_hoi_dong member
  where member.vai_tro_hoi_dong in ('chu_tich', 'thu_ky_tong_hop')
)
update public.thanh_vien_hoi_dong member
set vai_tro_hoi_dong = 'uy_vien'
from ranked
where ranked.id = member.id and ranked.position > 1;

alter table public.thanh_vien_hoi_dong
  add constraint chk_thanh_vien_hoi_dong_vai_tro check (
    vai_tro_hoi_dong in (
      'chu_tich', 'pho_chu_tich', 'thu_ky_tong_hop', 'nhom_truong', 'nhom_pho', 'thu_ky_nhom', 'uy_vien'
    )
  ),
  add constraint chk_thanh_vien_hoi_dong_thanh_phan check (
    thanh_phan_dai_dien is null
    or thanh_phan_dai_dien in ('lanh_dao', 'to_van_phong', 'to_chuyen_mon', 'giao_vien')
  ),
  add constraint chk_thanh_vien_hoi_dong_nhom check (
    vai_tro_hoi_dong not in ('nhom_truong', 'nhom_pho', 'thu_ky_nhom') or tieu_chuan_id is not null
  );

create unique index if not exists uq_thanh_vien_chu_tich
  on public.thanh_vien_hoi_dong(hoi_dong_id) where vai_tro_hoi_dong = 'chu_tich';
create unique index if not exists uq_thanh_vien_thu_ky_tong_hop
  on public.thanh_vien_hoi_dong(hoi_dong_id) where vai_tro_hoi_dong = 'thu_ky_tong_hop';
create unique index if not exists uq_thanh_vien_nhom_truong
  on public.thanh_vien_hoi_dong(hoi_dong_id, tieu_chuan_id) where vai_tro_hoi_dong = 'nhom_truong';

alter table public.loi_moi_thanh_vien
  add column if not exists nam_hoc_id uuid references public.nam_hoc(id) on delete set null,
  add column if not exists vai_tro_hoi_dong varchar(50),
  add column if not exists thanh_phan_dai_dien varchar(30),
  add column if not exists tieu_chuan_id uuid references public.tieu_chuan(id) on delete set null,
  add column if not exists chuc_vu_hoi_dong varchar(255);

-- 2. Hàm hỗ trợ -------------------------------------------------------------------------

create or replace function public.fn_vai_tro_he_thong_cua_hoi_dong(p_vai_tro_hoi_dong text)
returns text
language sql
immutable
set search_path = pg_catalog
as $$
  select case p_vai_tro_hoi_dong
    when 'chu_tich' then 'SELF_ASSESSMENT_CHAIR'
    when 'pho_chu_tich' then 'SELF_ASSESSMENT_VICE_CHAIR'
    when 'thu_ky_tong_hop' then 'SECRETARY'
    else 'MEMBER'
  end
$$;

create or replace function public.fn_la_chi_dinh_lanh_dao_hoi_dong(p_vai_tro_hoi_dong text)
returns boolean
language sql
immutable
set search_path = pg_catalog
as $$
  select p_vai_tro_hoi_dong in ('chu_tich', 'pho_chu_tich')
$$;

-- Ghi trực tiếp vào bảng thành viên (khi không đi qua hàm SECURITY DEFINER) không được tạo hoặc
-- sửa chỉ định Chủ tịch/Phó Chủ tịch nếu người gọi không phải Hiệu trưởng/Quản trị hệ thống.
create or replace function public.fn_guard_chi_dinh_lanh_dao_hoi_dong()
returns trigger
language plpgsql
set search_path = pg_catalog, public
as $$
declare
  v_new_role text;
  v_old_role text;
begin
  if tg_op <> 'DELETE' then
    v_new_role := new.vai_tro_hoi_dong;
  end if;

  if tg_op <> 'INSERT' then
    v_old_role := old.vai_tro_hoi_dong;
  end if;

  if current_user in ('authenticated', 'anon')
    and not (public.fn_has_role('PRINCIPAL') or public.fn_has_role('SYSTEM_ADMIN'))
    and (
      coalesce(public.fn_la_chi_dinh_lanh_dao_hoi_dong(v_new_role), false)
      or coalesce(public.fn_la_chi_dinh_lanh_dao_hoi_dong(v_old_role), false)
    )
  then
    raise exception using
      errcode = '42501',
      message = 'Chỉ Hiệu trưởng hoặc Quản trị hệ thống được chỉ định hoặc thay đổi Chủ tịch/Phó Chủ tịch hội đồng.';
  end if;

  return case when tg_op = 'DELETE' then old else new end;
end;
$$;

drop trigger if exists trg_thanh_vien_hoi_dong_guard_lanh_dao on public.thanh_vien_hoi_dong;
create trigger trg_thanh_vien_hoi_dong_guard_lanh_dao
before insert or update or delete on public.thanh_vien_hoi_dong
for each row execute function public.fn_guard_chi_dinh_lanh_dao_hoi_dong();

-- Áp dụng một chỉ định hội đồng cho một người dùng: tạo hội đồng nếu chưa có, ghi thành viên,
-- cấp vai trò hệ thống tương ứng và phân công tiêu chí cho nhóm trưởng/nhóm phó/thư ký nhóm.
-- Hàm nội bộ: các hàm công khai phải kiểm tra quyền trước khi gọi.
create or replace function public.fn_ap_dung_thanh_vien_hoi_dong_noi_bo(
  p_co_so_id uuid,
  p_nam_hoc_id uuid,
  p_nguoi_dung_id uuid,
  p_vai_tro_hoi_dong text,
  p_thanh_phan text,
  p_tieu_chuan_id uuid,
  p_chuc_vu text,
  p_thu_tu integer,
  p_nguoi_thuc_hien uuid
)
returns uuid
language plpgsql
security definer
set search_path = pg_catalog, public
as $$
declare
  v_hoi_dong_id uuid;
  v_member public.thanh_vien_hoi_dong%rowtype;
  v_old_granted text[];
  v_granted text[] := '{}';
  v_new_role text := public.fn_vai_tro_he_thong_cua_hoi_dong(p_vai_tro_hoi_dong);
  v_role text;
  v_role_id uuid;
  v_cap public.cap_hoc;
  v_assign_role text;
  v_year_name text;
begin
  select council.id into v_hoi_dong_id
  from public.hoi_dong_tu_danh_gia council
  where council.co_so_id = p_co_so_id and council.nam_hoc_id = p_nam_hoc_id;

  if v_hoi_dong_id is null then
    select school_year.ten into v_year_name
    from public.nam_hoc school_year
    where school_year.id = p_nam_hoc_id and school_year.co_so_id = p_co_so_id;

    insert into public.hoi_dong_tu_danh_gia(co_so_id, nam_hoc_id, ten, trang_thai)
    values (p_co_so_id, p_nam_hoc_id, 'Hội đồng tự đánh giá năm học ' || coalesce(v_year_name, ''), 'nhap')
    returning id into v_hoi_dong_id;
  end if;

  select * into v_member
  from public.thanh_vien_hoi_dong member
  where member.hoi_dong_id = v_hoi_dong_id and member.nguoi_dung_id = p_nguoi_dung_id
  for update;

  v_old_granted := coalesce(v_member.vai_tro_he_thong_cap, '{}');

  -- Thu hồi vai trò hệ thống do chỉ định cũ cấp mà chỉ định mới không còn cần.
  foreach v_role in array v_old_granted loop
    if v_role <> v_new_role then
      delete from public.nguoi_dung_vai_tro assigned
      using public.vai_tro role
      where role.id = assigned.vai_tro_id
        and role.ma = v_role
        and assigned.nguoi_dung_id = p_nguoi_dung_id
        and assigned.co_so_id = p_co_so_id;
    else
      v_granted := v_granted || v_role;
    end if;
  end loop;

  if not exists (
    select 1
    from public.nguoi_dung_vai_tro assigned
    join public.vai_tro role on role.id = assigned.vai_tro_id
    where assigned.nguoi_dung_id = p_nguoi_dung_id
      and assigned.co_so_id = p_co_so_id
      and role.ma = v_new_role
  ) then
    select role.id into v_role_id from public.vai_tro role where role.ma = v_new_role;

    insert into public.nguoi_dung_vai_tro(nguoi_dung_id, vai_tro_id, co_so_id, created_by)
    values (p_nguoi_dung_id, v_role_id, p_co_so_id, p_nguoi_thuc_hien)
    on conflict do nothing;

    v_granted := v_granted || v_new_role;
  end if;

  -- Phân công tiêu chí do chỉ định nhóm cũ tạo ra được dọn trước khi áp dụng chỉ định mới.
  delete from public.phan_cong_tieu_chi assignment
  where assignment.co_so_id = p_co_so_id
    and assignment.nam_hoc_id = p_nam_hoc_id
    and assignment.nguoi_dung_id = p_nguoi_dung_id
    and assignment.vai_tro_phan_cong in ('nhom_truong', 'nhom_pho', 'thu_ky_nhom');

  if v_member.id is null then
    insert into public.thanh_vien_hoi_dong(
      hoi_dong_id, co_so_id, nam_hoc_id, nguoi_dung_id, chuc_vu, vai_tro_hoi_dong,
      thu_tu, thanh_phan_dai_dien, tieu_chuan_id, vai_tro_he_thong_cap
    ) values (
      v_hoi_dong_id, p_co_so_id, p_nam_hoc_id, p_nguoi_dung_id,
      nullif(pg_catalog.btrim(coalesce(p_chuc_vu, '')), ''), p_vai_tro_hoi_dong,
      coalesce(p_thu_tu, 1), p_thanh_phan, p_tieu_chuan_id, v_granted
    )
    returning * into v_member;
  else
    update public.thanh_vien_hoi_dong member
    set chuc_vu = nullif(pg_catalog.btrim(coalesce(p_chuc_vu, '')), ''),
        vai_tro_hoi_dong = p_vai_tro_hoi_dong,
        thu_tu = coalesce(p_thu_tu, member.thu_tu),
        thanh_phan_dai_dien = p_thanh_phan,
        tieu_chuan_id = p_tieu_chuan_id,
        vai_tro_he_thong_cap = v_granted
    where member.id = v_member.id
    returning * into v_member;
  end if;

  if p_vai_tro_hoi_dong in ('nhom_truong', 'nhom_pho', 'thu_ky_nhom') and p_tieu_chuan_id is not null then
    v_assign_role := case when p_vai_tro_hoi_dong = 'thu_ky_nhom' then 'tong_hop' else 'ra_soat' end;

    for v_cap in
      select unnest(school.cap_hoc) from public.co_so_giao_duc school where school.id = p_co_so_id
    loop
      insert into public.phan_cong_tieu_chi(
        co_so_id, nam_hoc_id, cap_hoc, nguoi_dung_id, tieu_chi_id,
        vai_tro_trong_tieu_chi, vai_tro_phan_cong, created_by, can_ra_soat
      )
      select
        p_co_so_id, p_nam_hoc_id, v_cap, p_nguoi_dung_id, criterion.id,
        v_assign_role, p_vai_tro_hoi_dong, p_nguoi_thuc_hien, false
      from public.tieu_chi criterion
      where criterion.tieu_chuan_id = p_tieu_chuan_id
        and public.fn_tieu_chi_thuoc_nam_hoc(p_nam_hoc_id, criterion.id)
      on conflict on constraint uq_phan_cong_nam_nguoi_tieu_chi_cap
      do update set
        vai_tro_trong_tieu_chi = excluded.vai_tro_trong_tieu_chi,
        vai_tro_phan_cong = excluded.vai_tro_phan_cong,
        can_ra_soat = false,
        updated_at = now();
    end loop;
  end if;

  return v_member.id;
end;
$$;

revoke all on function public.fn_ap_dung_thanh_vien_hoi_dong_noi_bo(
  uuid, uuid, uuid, text, text, uuid, text, integer, uuid
) from public, anon, authenticated;

-- Kiểm tra dùng chung cho một chỉ định (hàm công khai và nhập hàng loạt).
create or replace function public.fn_kiem_tra_chi_dinh_hoi_dong(
  p_co_so_id uuid,
  p_nam_hoc_id uuid,
  p_vai_tro_hoi_dong text,
  p_thanh_phan text,
  p_tieu_chuan_id uuid
)
returns text
language plpgsql
stable
security definer
set search_path = pg_catalog, public
as $$
begin
  if p_vai_tro_hoi_dong is null or p_vai_tro_hoi_dong not in (
    'chu_tich', 'pho_chu_tich', 'thu_ky_tong_hop', 'nhom_truong', 'nhom_pho', 'thu_ky_nhom', 'uy_vien'
  ) then
    return 'Chức danh trong hội đồng không hợp lệ.';
  end if;

  if p_thanh_phan is not null and p_thanh_phan not in ('lanh_dao', 'to_van_phong', 'to_chuyen_mon', 'giao_vien') then
    return 'Thành phần đại diện không hợp lệ.';
  end if;

  if p_vai_tro_hoi_dong in ('nhom_truong', 'nhom_pho', 'thu_ky_nhom') and p_tieu_chuan_id is null then
    return 'Nhóm trưởng, nhóm phó và thư ký nhóm phải gắn với một Tiêu chuẩn.';
  end if;

  if public.fn_la_chi_dinh_lanh_dao_hoi_dong(p_vai_tro_hoi_dong)
    and not (public.fn_has_role('PRINCIPAL', p_co_so_id) or public.fn_has_role('SYSTEM_ADMIN'))
  then
    return 'Chỉ Hiệu trưởng hoặc Quản trị hệ thống được chỉ định Chủ tịch/Phó Chủ tịch hội đồng.';
  end if;

  if p_tieu_chuan_id is not null and not exists (
    select 1
    from public.tieu_chuan standard
    join public.nam_hoc school_year on school_year.bo_tieu_chuan_id = standard.bo_id
    where standard.id = p_tieu_chuan_id
      and school_year.id = p_nam_hoc_id
      and school_year.co_so_id = p_co_so_id
  ) then
    return 'Tiêu chuẩn không thuộc bộ tiêu chuẩn của năm học.';
  end if;

  return null;
end;
$$;

revoke all on function public.fn_kiem_tra_chi_dinh_hoi_dong(uuid, uuid, text, text, uuid)
from public, anon, authenticated;

-- 3. Hàm công khai ----------------------------------------------------------------------

create or replace function public.fn_luu_thanh_vien_hoi_dong(
  p_nam_hoc_id uuid,
  p_nguoi_dung_id uuid,
  p_vai_tro_hoi_dong text,
  p_thanh_phan_dai_dien text default null,
  p_tieu_chuan_id uuid default null,
  p_chuc_vu text default null,
  p_thu_tu integer default null
)
returns uuid
language plpgsql
security definer
set search_path = pg_catalog, public
as $$
declare
  v_co_so_id uuid := public.fn_current_co_so_id();
  v_actor_id uuid := public.fn_current_nguoi_dung_id();
  v_problem text;
  v_existing record;
  v_conflict record;
  v_member_id uuid;
  v_thanh_phan text := nullif(pg_catalog.btrim(coalesce(p_thanh_phan_dai_dien, '')), '');
begin
  if v_co_so_id is null or v_actor_id is null then
    raise exception using errcode = '28000', message = 'Bạn cần đăng nhập và thuộc một cơ sở giáo dục.';
  end if;

  if not public.fn_has_permission('council.manage', v_co_so_id) then
    raise exception using errcode = '42501', message = 'Bạn không có quyền quản lý thành viên hội đồng.';
  end if;

  if not exists (
    select 1 from public.nam_hoc school_year
    where school_year.id = p_nam_hoc_id and school_year.co_so_id = v_co_so_id
  ) then
    raise exception using errcode = 'P0002', message = 'Không tìm thấy năm học của đơn vị.';
  end if;

  if not exists (
    select 1 from public.nguoi_dung app_user
    where app_user.id = p_nguoi_dung_id and app_user.co_so_id = v_co_so_id and app_user.trang_thai = 'active'
  ) then
    raise exception using errcode = 'P0002', message = 'Người dùng không thuộc đơn vị hoặc không còn hoạt động.';
  end if;

  v_problem := public.fn_kiem_tra_chi_dinh_hoi_dong(
    v_co_so_id, p_nam_hoc_id, p_vai_tro_hoi_dong, v_thanh_phan, p_tieu_chuan_id
  );
  if v_problem is not null then
    raise exception using errcode = '22023', message = v_problem;
  end if;

  select member.id, member.vai_tro_hoi_dong into v_existing
  from public.thanh_vien_hoi_dong member
  where member.co_so_id = v_co_so_id and member.nam_hoc_id = p_nam_hoc_id
    and member.nguoi_dung_id = p_nguoi_dung_id;

  -- Đổi hoặc gỡ một Chủ tịch/Phó Chủ tịch đang có cũng chỉ Hiệu trưởng được làm.
  if v_existing.id is not null
    and public.fn_la_chi_dinh_lanh_dao_hoi_dong(v_existing.vai_tro_hoi_dong)
    and not (public.fn_has_role('PRINCIPAL', v_co_so_id) or public.fn_has_role('SYSTEM_ADMIN'))
  then
    raise exception using errcode = '42501',
      message = 'Chỉ Hiệu trưởng hoặc Quản trị hệ thống được thay đổi chỉ định Chủ tịch/Phó Chủ tịch.';
  end if;

  select member.id into v_conflict
  from public.thanh_vien_hoi_dong member
  where member.co_so_id = v_co_so_id and member.nam_hoc_id = p_nam_hoc_id
    and member.nguoi_dung_id <> p_nguoi_dung_id
    and (
      (p_vai_tro_hoi_dong in ('chu_tich', 'thu_ky_tong_hop') and member.vai_tro_hoi_dong = p_vai_tro_hoi_dong)
      or (p_vai_tro_hoi_dong = 'nhom_truong' and member.vai_tro_hoi_dong = 'nhom_truong'
          and member.tieu_chuan_id = p_tieu_chuan_id)
    )
  limit 1;

  if v_conflict.id is not null then
    raise exception using errcode = '23505',
      message = 'Chức danh này đã có người đảm nhiệm. Hãy chuyển người đó sang chức danh khác trước.';
  end if;

  v_member_id := public.fn_ap_dung_thanh_vien_hoi_dong_noi_bo(
    v_co_so_id, p_nam_hoc_id, p_nguoi_dung_id, p_vai_tro_hoi_dong, v_thanh_phan,
    p_tieu_chuan_id, p_chuc_vu, p_thu_tu, v_actor_id
  );

  perform public.fn_log_audit(
    'COUNCIL_MEMBER_SAVED', 'thanh_vien_hoi_dong', v_member_id,
    case when v_existing.id is null then null
         else jsonb_build_object('vai_tro_hoi_dong', v_existing.vai_tro_hoi_dong) end,
    jsonb_build_object(
      'nguoi_dung_id', p_nguoi_dung_id,
      'vai_tro_hoi_dong', p_vai_tro_hoi_dong,
      'thanh_phan_dai_dien', v_thanh_phan,
      'tieu_chuan_id', p_tieu_chuan_id
    )
  );

  return v_member_id;
end;
$$;

create or replace function public.fn_go_thanh_vien_hoi_dong(p_thanh_vien_id uuid)
returns void
language plpgsql
security definer
set search_path = pg_catalog, public
as $$
declare
  v_co_so_id uuid := public.fn_current_co_so_id();
  v_member public.thanh_vien_hoi_dong%rowtype;
  v_role text;
begin
  if v_co_so_id is null or public.fn_current_nguoi_dung_id() is null then
    raise exception using errcode = '28000', message = 'Bạn cần đăng nhập và thuộc một cơ sở giáo dục.';
  end if;

  if not public.fn_has_permission('council.manage', v_co_so_id) then
    raise exception using errcode = '42501', message = 'Bạn không có quyền quản lý thành viên hội đồng.';
  end if;

  select * into v_member
  from public.thanh_vien_hoi_dong member
  where member.id = p_thanh_vien_id and member.co_so_id = v_co_so_id
  for update;

  if v_member.id is null then
    raise exception using errcode = 'P0002', message = 'Không tìm thấy thành viên hội đồng.';
  end if;

  if public.fn_la_chi_dinh_lanh_dao_hoi_dong(v_member.vai_tro_hoi_dong)
    and not (public.fn_has_role('PRINCIPAL', v_co_so_id) or public.fn_has_role('SYSTEM_ADMIN'))
  then
    raise exception using errcode = '42501',
      message = 'Chỉ Hiệu trưởng hoặc Quản trị hệ thống được gỡ Chủ tịch/Phó Chủ tịch.';
  end if;

  foreach v_role in array coalesce(v_member.vai_tro_he_thong_cap, '{}') loop
    delete from public.nguoi_dung_vai_tro assigned
    using public.vai_tro role
    where role.id = assigned.vai_tro_id
      and role.ma = v_role
      and assigned.nguoi_dung_id = v_member.nguoi_dung_id
      and assigned.co_so_id = v_co_so_id;
  end loop;

  delete from public.phan_cong_tieu_chi assignment
  where assignment.co_so_id = v_co_so_id
    and assignment.nam_hoc_id = v_member.nam_hoc_id
    and assignment.nguoi_dung_id = v_member.nguoi_dung_id
    and assignment.vai_tro_phan_cong in ('nhom_truong', 'nhom_pho', 'thu_ky_nhom');

  delete from public.thanh_vien_hoi_dong where id = v_member.id;

  perform public.fn_log_audit(
    'COUNCIL_MEMBER_REMOVED', 'thanh_vien_hoi_dong', v_member.id,
    jsonb_build_object('nguoi_dung_id', v_member.nguoi_dung_id, 'vai_tro_hoi_dong', v_member.vai_tro_hoi_dong),
    null
  );
end;
$$;

revoke all on function public.fn_luu_thanh_vien_hoi_dong(uuid, uuid, text, text, uuid, text, integer)
from public, anon;
revoke all on function public.fn_go_thanh_vien_hoi_dong(uuid) from public, anon;
grant execute on function public.fn_luu_thanh_vien_hoi_dong(uuid, uuid, text, text, uuid, text, integer)
to authenticated;
grant execute on function public.fn_go_thanh_vien_hoi_dong(uuid) to authenticated;

-- 4. Lời mời mang chỉ định hội đồng -----------------------------------------------------

-- Áp dụng một lời mời đang chờ cho người dùng đã có hồ sơ trong đơn vị của lời mời.
create or replace function public.fn_ap_dung_loi_moi_noi_bo(
  p_loi_moi_id uuid,
  p_auth_user_id uuid,
  p_nguoi_dung_id uuid
)
returns void
language plpgsql
security definer
set search_path = pg_catalog, public
as $$
declare
  v_invite public.loi_moi_thanh_vien%rowtype;
begin
  select * into v_invite
  from public.loi_moi_thanh_vien invite
  where invite.id = p_loi_moi_id for update;

  if v_invite.id is null or v_invite.trang_thai <> 'cho_phan_hoi' then
    return;
  end if;

  if v_invite.vai_tro_hoi_dong is not null and v_invite.nam_hoc_id is not null then
    perform public.fn_ap_dung_thanh_vien_hoi_dong_noi_bo(
      v_invite.co_so_id, v_invite.nam_hoc_id, p_nguoi_dung_id, v_invite.vai_tro_hoi_dong,
      v_invite.thanh_phan_dai_dien, v_invite.tieu_chuan_id, v_invite.chuc_vu_hoi_dong, null,
      v_invite.nguoi_moi_id
    );
  else
    insert into public.nguoi_dung_vai_tro(nguoi_dung_id, vai_tro_id, co_so_id, created_by)
    values (p_nguoi_dung_id, v_invite.vai_tro_id, v_invite.co_so_id, v_invite.nguoi_moi_id)
    on conflict do nothing;
  end if;

  update public.loi_moi_thanh_vien
  set trang_thai = 'da_chap_nhan', auth_user_nhan_id = p_auth_user_id, phan_hoi_luc = now()
  where id = p_loi_moi_id;
end;
$$;

revoke all on function public.fn_ap_dung_loi_moi_noi_bo(uuid, uuid, uuid) from public, anon, authenticated;

create or replace function public.fn_chap_nhan_loi_moi(p_loi_moi_id uuid)
returns uuid
language plpgsql
security definer
set search_path = pg_catalog, public
as $$
declare
  v_auth_user_id uuid := auth.uid();
  v_email text;
  v_ho_ten_metadata text;
  v_nguoi_dung_id uuid;
  v_nguoi_dung_co_so uuid;
  v_loi_moi public.loi_moi_thanh_vien%rowtype;
begin
  select lower(au.email), au.raw_user_meta_data ->> 'ho_ten'
  into v_email, v_ho_ten_metadata
  from auth.users au
  where au.id = v_auth_user_id and au.email_confirmed_at is not null;

  if v_email is null then
    raise exception 'Bạn cần đăng nhập bằng tài khoản đã xác nhận email.';
  end if;

  select * into v_loi_moi from public.loi_moi_thanh_vien lm where lm.id = p_loi_moi_id for update;

  if v_loi_moi.id is null or v_loi_moi.trang_thai <> 'cho_phan_hoi' or v_loi_moi.het_han_luc <= now() then
    raise exception 'Lời mời không còn hiệu lực.';
  end if;

  if lower(v_loi_moi.email) <> v_email then
    raise exception 'Lời mời không dành cho tài khoản đang đăng nhập.';
  end if;

  select nd.id, nd.co_so_id into v_nguoi_dung_id, v_nguoi_dung_co_so
  from public.nguoi_dung nd where nd.auth_user_id = v_auth_user_id;

  -- Người đã có hồ sơ trong đúng đơn vị (ví dụ tự đăng ký trước) vẫn nhận được chỉ định.
  if v_nguoi_dung_id is not null and v_nguoi_dung_co_so <> v_loi_moi.co_so_id then
    raise exception 'Tài khoản này đã thuộc một cơ sở giáo dục.';
  end if;

  if v_nguoi_dung_id is null then
    insert into public.nguoi_dung(auth_user_id, co_so_id, ho_ten, email, trang_thai)
    values (
      v_auth_user_id, v_loi_moi.co_so_id,
      coalesce(nullif(trim(v_loi_moi.ho_ten), ''), nullif(trim(v_ho_ten_metadata), ''), v_email),
      v_email, 'active'
    )
    returning public.nguoi_dung.id into v_nguoi_dung_id;
  end if;

  perform public.fn_ap_dung_loi_moi_noi_bo(p_loi_moi_id, v_auth_user_id, v_nguoi_dung_id);

  perform public.fn_log_audit(
    'MEMBER_INVITATION_ACCEPTED', 'loi_moi_thanh_vien', p_loi_moi_id, null,
    jsonb_build_object('nguoi_dung_id', v_nguoi_dung_id)
  );

  return v_loi_moi.co_so_id;
end;
$$;

revoke all on function public.fn_chap_nhan_loi_moi(uuid) from public, anon;
grant execute on function public.fn_chap_nhan_loi_moi(uuid) to authenticated;

-- Tự đăng ký vào trường: lời mời đang chờ cùng email và cùng trường được áp dụng ngay.
create or replace function public.fn_tu_dang_ky_vao_co_so(p_co_so_id uuid)
returns uuid
language plpgsql
security definer
set search_path = pg_catalog, public
as $$
declare
  v_auth_user_id uuid := auth.uid();
  v_email text;
  v_ho_ten text;
  v_nguoi_dung public.nguoi_dung%rowtype;
  v_vai_tro_id uuid;
  v_invite record;
begin
  if v_auth_user_id is null then
    raise exception using errcode = '42501', message = 'Ban can dang nhap de tham gia truong.';
  end if;

  select
    lower(pg_catalog.btrim(auth_user.email)),
    nullif(pg_catalog.btrim(auth_user.raw_user_meta_data ->> 'ho_ten'), '')
  into v_email, v_ho_ten
  from auth.users auth_user
  where auth_user.id = v_auth_user_id
    and auth_user.email_confirmed_at is not null
  for update;

  if v_email is null then
    raise exception using errcode = '42501', message = 'Ban can xac nhan email truoc khi tham gia truong.';
  end if;

  if not exists (
    select 1
    from public.co_so_giao_duc school
    where school.id = p_co_so_id
      and school.cho_phep_tu_dang_ky
      and school.trang_thai = 'active'
      and school.tinh_thanh is not null
  ) then
    raise exception using errcode = 'P0002', message = 'Khong tim thay truong trong danh muc dang ky.';
  end if;

  select * into v_nguoi_dung
  from public.nguoi_dung app_user
  where app_user.auth_user_id = v_auth_user_id
  for update;

  if v_nguoi_dung.id is not null then
    if v_nguoi_dung.co_so_id <> p_co_so_id then
      raise exception using errcode = '23505', message = 'Tai khoan da thuoc mot don vi khac.';
    end if;
  else
    if v_ho_ten is null then
      raise exception using errcode = '22023', message = 'Ho va ten khong duoc de trong.';
    end if;

    insert into public.nguoi_dung(auth_user_id, co_so_id, ho_ten, email, trang_thai)
    values (v_auth_user_id, p_co_so_id, v_ho_ten, v_email, 'active')
    returning * into v_nguoi_dung;

    select role.id into v_vai_tro_id from public.vai_tro role where role.ma = 'TEACHER';

    if v_vai_tro_id is null then
      raise exception using errcode = 'P0001', message = 'He thong chua cau hinh vai tro Giao vien.';
    end if;

    insert into public.nguoi_dung_vai_tro(nguoi_dung_id, vai_tro_id, co_so_id, created_by)
    values (v_nguoi_dung.id, v_vai_tro_id, p_co_so_id, v_nguoi_dung.id);
  end if;

  for v_invite in
    select invite.id
    from public.loi_moi_thanh_vien invite
    where invite.co_so_id = p_co_so_id
      and lower(invite.email) = v_email
      and invite.trang_thai = 'cho_phan_hoi'
      and invite.het_han_luc > now()
  loop
    perform public.fn_ap_dung_loi_moi_noi_bo(v_invite.id, v_auth_user_id, v_nguoi_dung.id);
  end loop;

  return p_co_so_id;
end;
$$;

revoke all on function public.fn_tu_dang_ky_vao_co_so(uuid) from public, anon, authenticated;
grant execute on function public.fn_tu_dang_ky_vao_co_so(uuid) to authenticated;

-- 5. Nhập hàng loạt thành viên ----------------------------------------------------------

-- p_dong: mảng JSON, mỗi phần tử có stt, ho_ten, email, chuc_danh, thanh_phan, tieu_chuan, chuc_vu.
-- p_xac_nhan = false chỉ kiểm tra (xem trước). Có bất kỳ dòng lỗi nào thì không ghi gì cả.
create or replace function public.fn_nhap_thanh_vien_hang_loat(
  p_nam_hoc_id uuid,
  p_dong jsonb,
  p_xac_nhan boolean default false
)
returns jsonb
language plpgsql
security definer
set search_path = pg_catalog, public
as $$
declare
  v_co_so_id uuid := public.fn_current_co_so_id();
  v_actor_id uuid := public.fn_current_nguoi_dung_id();
  v_item jsonb;
  v_index integer := 0;
  v_results jsonb := '[]'::jsonb;
  v_error_count integer := 0;
  v_seen_emails text[] := '{}';
  v_email text;
  v_ho_ten text;
  v_chuc_danh text;
  v_thanh_phan text;
  v_chuc_vu text;
  v_tieu_chuan_so integer;
  v_tieu_chuan_id uuid;
  v_problem text;
  v_action text;
  v_user_id uuid;
  v_user_co_so uuid;
  v_role_id uuid;
  v_system_role text;
  v_applied integer := 0;
  v_invited integer := 0;
  v_leaders integer := 0;
  v_secretaries integer := 0;
  v_year_name text;
begin
  if v_co_so_id is null or v_actor_id is null then
    raise exception using errcode = '28000', message = 'Bạn cần đăng nhập và thuộc một cơ sở giáo dục.';
  end if;

  if not public.fn_has_permission('council.manage', v_co_so_id) then
    raise exception using errcode = '42501', message = 'Bạn không có quyền quản lý thành viên hội đồng.';
  end if;

  select school_year.ten into v_year_name
  from public.nam_hoc school_year
  where school_year.id = p_nam_hoc_id and school_year.co_so_id = v_co_so_id;

  if v_year_name is null then
    raise exception using errcode = 'P0002', message = 'Không tìm thấy năm học của đơn vị.';
  end if;

  if p_dong is null or jsonb_typeof(p_dong) <> 'array' or jsonb_array_length(p_dong) = 0 then
    raise exception using errcode = '22023', message = 'Tệp không có dòng dữ liệu nào.';
  end if;

  if jsonb_array_length(p_dong) > 300 then
    raise exception using errcode = '22023', message = 'Mỗi lần nhập tối đa 300 dòng.';
  end if;

  -- Lượt 1: kiểm tra từng dòng.
  for v_item in select value from jsonb_array_elements(p_dong) loop
    v_index := v_index + 1;
    v_problem := null;
    v_action := null;
    v_user_id := null;
    v_email := lower(pg_catalog.btrim(coalesce(v_item ->> 'email', '')));
    v_ho_ten := nullif(pg_catalog.btrim(coalesce(v_item ->> 'ho_ten', '')), '');
    v_chuc_danh := nullif(pg_catalog.btrim(coalesce(v_item ->> 'chuc_danh', '')), '');
    v_thanh_phan := nullif(pg_catalog.btrim(coalesce(v_item ->> 'thanh_phan', '')), '');
    v_chuc_vu := nullif(pg_catalog.btrim(coalesce(v_item ->> 'chuc_vu', '')), '');
    v_tieu_chuan_so := case when coalesce(v_item ->> 'tieu_chuan', '') ~ '^[0-9]+$'
      then (v_item ->> 'tieu_chuan')::integer else null end;
    v_tieu_chuan_id := null;

    if v_email = '' or char_length(v_email) > 255
      or v_email !~ '^[^@[:space:]]+@[^@[:space:]]+\.[^@[:space:]]+$' then
      v_problem := 'Email không hợp lệ.';
    elsif v_email = any(v_seen_emails) then
      v_problem := 'Email bị trùng trong tệp.';
    elsif v_chuc_danh is null then
      v_problem := 'Thiếu chức danh trong hội đồng.';
    elsif coalesce(v_item ->> 'tieu_chuan', '') <> '' and v_tieu_chuan_so is null then
      v_problem := 'Tiêu chuẩn phải là số từ 1 đến 4.';
    end if;

    v_seen_emails := v_seen_emails || v_email;

    if v_problem is null and v_tieu_chuan_so is not null then
      select standard.id into v_tieu_chuan_id
      from public.tieu_chuan standard
      join public.nam_hoc school_year on school_year.bo_tieu_chuan_id = standard.bo_id
      where school_year.id = p_nam_hoc_id and standard.so_thu_tu = v_tieu_chuan_so;

      if v_tieu_chuan_id is null then
        v_problem := 'Không tìm thấy Tiêu chuẩn ' || v_tieu_chuan_so || ' trong bộ tiêu chuẩn của năm học.';
      end if;
    end if;

    if v_problem is null then
      v_problem := public.fn_kiem_tra_chi_dinh_hoi_dong(
        v_co_so_id, p_nam_hoc_id, v_chuc_danh, v_thanh_phan, v_tieu_chuan_id
      );
    end if;

    if v_problem is null then
      if v_chuc_danh = 'chu_tich' then v_leaders := v_leaders + 1; end if;
      if v_chuc_danh = 'thu_ky_tong_hop' then v_secretaries := v_secretaries + 1; end if;
      if v_leaders > 1 then v_problem := 'Tệp có nhiều hơn một Chủ tịch.'; end if;
      if v_secretaries > 1 then v_problem := 'Tệp có nhiều hơn một Thư ký tổng hợp.'; end if;
    end if;

    if v_problem is null then
      select app_user.id, app_user.co_so_id into v_user_id, v_user_co_so
      from public.nguoi_dung app_user
      where lower(app_user.email) = v_email
      limit 1;

      if v_user_id is not null and v_user_co_so <> v_co_so_id then
        v_problem := 'Email này đã thuộc một đơn vị khác.';
      elsif v_user_id is not null then
        v_action := 'cap_nhat_hoi_dong';
      elsif exists (
        select 1 from public.tai_khoan_giam_sat supervisor
        join auth.users auth_user on auth_user.id = supervisor.auth_user_id
        where lower(auth_user.email) = v_email
      ) then
        v_problem := 'Email này là tài khoản giám sát, không thể làm thành viên hội đồng.';
      else
        v_action := 'moi_tai_khoan';
        if v_ho_ten is null then
          v_problem := 'Thiếu họ và tên cho tài khoản mới.';
        end if;
      end if;
    end if;

    v_results := v_results || jsonb_build_array(jsonb_build_object(
      'stt', coalesce(v_item ->> 'stt', v_index::text),
      'email', v_email,
      'ho_ten', v_ho_ten,
      'chuc_danh', v_chuc_danh,
      'hop_le', v_problem is null,
      'hanh_dong', v_action,
      'thong_bao', v_problem
    ));

    if v_problem is not null then
      v_error_count := v_error_count + 1;
    end if;
  end loop;

  if not p_xac_nhan or v_error_count > 0 then
    return jsonb_build_object(
      'da_ghi', false,
      'so_dong', v_index,
      'so_loi', v_error_count,
      'dong', v_results
    );
  end if;

  -- Lượt 2: ghi (toàn bộ hoặc không gì cả vì chạy trong một giao dịch).
  v_index := 0;
  for v_item in select value from jsonb_array_elements(p_dong) loop
    v_index := v_index + 1;
    v_email := lower(pg_catalog.btrim(v_item ->> 'email'));
    v_ho_ten := nullif(pg_catalog.btrim(coalesce(v_item ->> 'ho_ten', '')), '');
    v_chuc_danh := pg_catalog.btrim(v_item ->> 'chuc_danh');
    v_thanh_phan := nullif(pg_catalog.btrim(coalesce(v_item ->> 'thanh_phan', '')), '');
    v_chuc_vu := nullif(pg_catalog.btrim(coalesce(v_item ->> 'chuc_vu', '')), '');
    v_tieu_chuan_id := null;

    if coalesce(v_item ->> 'tieu_chuan', '') ~ '^[0-9]+$' then
      select standard.id into v_tieu_chuan_id
      from public.tieu_chuan standard
      join public.nam_hoc school_year on school_year.bo_tieu_chuan_id = standard.bo_id
      where school_year.id = p_nam_hoc_id and standard.so_thu_tu = (v_item ->> 'tieu_chuan')::integer;
    end if;

    select app_user.id into v_user_id
    from public.nguoi_dung app_user
    where lower(app_user.email) = v_email and app_user.co_so_id = v_co_so_id
    limit 1;

    if v_user_id is not null then
      perform public.fn_ap_dung_thanh_vien_hoi_dong_noi_bo(
        v_co_so_id, p_nam_hoc_id, v_user_id, v_chuc_danh, v_thanh_phan,
        v_tieu_chuan_id, v_chuc_vu, v_index, v_actor_id
      );
      v_applied := v_applied + 1;
    else
      v_system_role := public.fn_vai_tro_he_thong_cua_hoi_dong(v_chuc_danh);
      select role.id into v_role_id from public.vai_tro role where role.ma = v_system_role;

      update public.loi_moi_thanh_vien
      set trang_thai = 'da_huy'
      where co_so_id = v_co_so_id and lower(email) = v_email and trang_thai = 'cho_phan_hoi';

      insert into public.loi_moi_thanh_vien(
        co_so_id, email, ho_ten, vai_tro_id, nguoi_moi_id, het_han_luc,
        nam_hoc_id, vai_tro_hoi_dong, thanh_phan_dai_dien, tieu_chuan_id, chuc_vu_hoi_dong
      ) values (
        v_co_so_id, v_email, v_ho_ten, v_role_id, v_actor_id, now() + interval '30 days',
        p_nam_hoc_id, v_chuc_danh, v_thanh_phan, v_tieu_chuan_id, v_chuc_vu
      );
      v_invited := v_invited + 1;
    end if;
  end loop;

  perform public.fn_log_audit(
    'COUNCIL_MEMBERS_IMPORTED', 'hoi_dong_tu_danh_gia', p_nam_hoc_id, null,
    jsonb_build_object('so_dong', v_index, 'cap_nhat_hoi_dong', v_applied, 'moi_tai_khoan', v_invited)
  );

  return jsonb_build_object(
    'da_ghi', true,
    'so_dong', v_index,
    'so_loi', 0,
    'cap_nhat_hoi_dong', v_applied,
    'moi_tai_khoan', v_invited,
    'dong', v_results
  );
end;
$$;

revoke all on function public.fn_nhap_thanh_vien_hang_loat(uuid, jsonb, boolean) from public, anon;
grant execute on function public.fn_nhap_thanh_vien_hang_loat(uuid, jsonb, boolean) to authenticated;

commit;
