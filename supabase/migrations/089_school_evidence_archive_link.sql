begin;

-- Nơi nhà trường lưu bản đầy đủ minh chứng (Google Drive, OneDrive...). Hệ thống chỉ giữ minh chứng
-- đại diện và không sao lưu tệp, nên báo cáo cần chỉ ra nơi tìm bản đầy đủ.
alter table public.co_so_giao_duc
  add column if not exists lien_ket_luu_tru_minh_chung text;

alter table public.co_so_giao_duc
  drop constraint if exists co_so_giao_duc_lien_ket_luu_tru_hop_le;

alter table public.co_so_giao_duc
  add constraint co_so_giao_duc_lien_ket_luu_tru_hop_le
  check (
    lien_ket_luu_tru_minh_chung is null
    or (
      lien_ket_luu_tru_minh_chung ~* '^https://[^\s/]+\.[^\s/]+(/\S*)?$'
      and char_length(lien_ket_luu_tru_minh_chung) <= 500
    )
  );

create or replace function public.fn_dat_lien_ket_luu_tru_minh_chung(p_lien_ket text)
returns void
language plpgsql
security definer
set search_path = pg_catalog, public
as $$
declare
  v_co_so_id uuid := public.fn_current_co_so_id();
  v_actor uuid := public.fn_current_nguoi_dung_id();
  v_link text := nullif(btrim(coalesce(p_lien_ket, '')), '');
  v_old text;
begin
  if v_co_so_id is null or not public.fn_can_manage_users(v_co_so_id) then
    raise exception using errcode = '42501',
      message = 'Chỉ Hiệu trưởng hoặc Chủ tịch Hội đồng được cập nhật nơi lưu trữ minh chứng.';
  end if;

  if v_link is not null and (
    v_link !~* '^https://[^\s/]+\.[^\s/]+(/\S*)?$' or char_length(v_link) > 500
  ) then
    raise exception using errcode = '22023',
      message = 'Liên kết cần bắt đầu bằng https:// và không quá 500 ký tự.';
  end if;

  select school.lien_ket_luu_tru_minh_chung into v_old
  from public.co_so_giao_duc school where school.id = v_co_so_id for update;

  update public.co_so_giao_duc
  set lien_ket_luu_tru_minh_chung = v_link, updated_at = now()
  where id = v_co_so_id;

  insert into public.nhat_ky_truy_cap(co_so_id, nguoi_dung_id, hanh_dong, doi_tuong, doi_tuong_id, du_lieu_cu, du_lieu_moi)
  values (v_co_so_id, v_actor, 'SCHOOL_EVIDENCE_ARCHIVE_LINK_UPDATED', 'co_so_giao_duc', v_co_so_id,
          jsonb_build_object('lien_ket', v_old), jsonb_build_object('lien_ket', v_link));
end;
$$;

revoke all on function public.fn_dat_lien_ket_luu_tru_minh_chung(text) from public, anon;
grant execute on function public.fn_dat_lien_ket_luu_tru_minh_chung(text) to authenticated;

commit;
