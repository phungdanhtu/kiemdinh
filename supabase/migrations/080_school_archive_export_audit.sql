begin;

-- Gói lưu trữ năm học được tạo theo luồng và chỉ tải về máy của đơn vị. Máy chủ không giữ
-- bản sao, nên mỗi lần xuất phải ghi nhật ký để đơn vị biết ai đã lấy dữ liệu.
create or replace function public.fn_ghi_nhat_ky_xuat_luu_tru(
  p_nam_hoc_id uuid,
  p_cap_hoc text
)
returns void
language plpgsql
security definer
set search_path = pg_catalog, public
as $$
declare
  v_co_so_id uuid := public.fn_current_co_so_id();
begin
  if v_co_so_id is null or not public.fn_has_permission('report.export', v_co_so_id) then
    raise exception using errcode = '42501', message = 'Bạn không có quyền xuất gói lưu trữ.';
  end if;

  if not exists (
    select 1 from public.nam_hoc school_year
    where school_year.id = p_nam_hoc_id and school_year.co_so_id = v_co_so_id
  ) then
    raise exception using errcode = 'P0002', message = 'Không tìm thấy năm học của đơn vị.';
  end if;

  insert into public.nhat_ky_truy_cap(co_so_id, nguoi_dung_id, hanh_dong, doi_tuong, doi_tuong_id, du_lieu_moi)
  values (
    v_co_so_id,
    public.fn_current_nguoi_dung_id(),
    'SCHOOL_ARCHIVE_EXPORTED',
    'nam_hoc',
    p_nam_hoc_id,
    jsonb_build_object('cap_hoc', p_cap_hoc)
  );
end;
$$;

revoke all on function public.fn_ghi_nhat_ky_xuat_luu_tru(uuid, text) from public, anon;
grant execute on function public.fn_ghi_nhat_ky_xuat_luu_tru(uuid, text) to authenticated;

commit;
