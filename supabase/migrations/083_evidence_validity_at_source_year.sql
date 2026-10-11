begin;

-- Hiệu lực của minh chứng được xét tại ngày kết thúc năm học MÀ MINH CHỨNG THUỘC VỀ (nhãn
-- nam_bat_dau_nguon), không phải ngày hôm nay. Trước đây minh chứng của 2023-2024 có ngày hết giá
-- trị trong quá khứ bị coi là hết hiệu lực, làm bản tự đánh giá không thể gửi duyệt.
--
-- Quy tắc mới: minh chứng hợp lệ khi chưa có ngày hết giá trị, hoặc ngày hết giá trị không sớm hơn
--   least(hôm nay, ngày kết thúc năm học của minh chứng).
-- Với minh chứng của năm đang đánh giá, kết quả giữ nguyên như trước.

create or replace function public.fn_ngay_xet_hieu_luc_minh_chung(
  p_nam_bat_dau_nguon smallint,
  p_nam_hoc_id uuid
)
returns date
language sql
stable
security definer
set search_path = pg_catalog, public
as $$
  -- Ngày dùng để xét hiệu lực của một minh chứng: sớm hơn của (hôm nay, ngày kết thúc năm học
  -- mà minh chứng thuộc về). Với minh chứng của năm học trước, ngày kết thúc được lùi theo số năm
  -- chênh lệch so với năm học đang đánh giá.
  select coalesce((
    select least(
      current_date,
      (
        school_year.ngay_ket_thuc
        - pg_catalog.make_interval(
          years => greatest(
            pg_catalog.date_part('year', school_year.ngay_bat_dau)::integer
              - coalesce(p_nam_bat_dau_nguon::integer, pg_catalog.date_part('year', school_year.ngay_bat_dau)::integer),
            0
          )
        )
      )::date
    )
    from public.nam_hoc school_year
    where school_year.id = p_nam_hoc_id
  ), current_date)
$$;

revoke all on function public.fn_ngay_xet_hieu_luc_minh_chung(smallint, uuid) from public, anon;
grant execute on function public.fn_ngay_xet_hieu_luc_minh_chung(smallint, uuid) to authenticated;

comment on function public.fn_ngay_xet_hieu_luc_minh_chung(smallint, uuid) is
  'Ngày xét hiệu lực của minh chứng: tối đa là ngày kết thúc của năm học mà minh chứng thuộc về, để minh chứng lịch sử không bị coi là hết hạn oan.';

CREATE OR REPLACE FUNCTION public.fn_minh_chung_hop_le_cho_tieu_chi(p_co_so_id uuid, p_nam_hoc_id uuid, p_tieu_chi_id uuid)
 RETURNS boolean
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO 'pg_catalog', 'public'
AS $function$
  select exists (
    select 1
    from public.minh_chung mc
    join public.nam_hoc nh on nh.id = mc.nam_hoc_id and nh.co_so_id = mc.co_so_id
    join public.minh_chung_tieu_chi mctc on mctc.minh_chung_id = mc.id
    where mc.co_so_id = p_co_so_id
      and mc.nam_hoc_id = p_nam_hoc_id
      and mctc.tieu_chi_id = p_tieu_chi_id
      and public.fn_tieu_chi_thuoc_nam_hoc(p_nam_hoc_id, p_tieu_chi_id)
      and mc.deleted_at is null
      and mc.trang_thai_xac_minh = 'da_xac_minh'
      and (
        mc.ngay_het_gia_tri is null
        or mc.ngay_het_gia_tri >= public.fn_ngay_xet_hieu_luc_minh_chung(mc.nam_bat_dau_nguon, mc.nam_hoc_id)
      )
  )
$function$;

CREATE OR REPLACE FUNCTION public.fn_minh_chung_hop_le_cho_tu_danh_gia(p_tu_danh_gia_id uuid, p_co_so_id uuid, p_nam_hoc_id uuid, p_tieu_chi_id uuid)
 RETURNS boolean
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO 'pg_catalog', 'public'
AS $function$
  select exists (
    select 1
    from public.tu_danh_gia_minh_chung scoped_link
    join public.minh_chung evidence
      on evidence.id = scoped_link.minh_chung_id
      and evidence.co_so_id = scoped_link.co_so_id
      and evidence.nam_hoc_id = scoped_link.nam_hoc_id
    join public.nam_hoc school_year
      on school_year.id = evidence.nam_hoc_id
      and school_year.co_so_id = evidence.co_so_id
    join public.minh_chung_tieu_chi criterion_link
      on criterion_link.minh_chung_id = evidence.id
      and criterion_link.tieu_chi_id = p_tieu_chi_id
    where scoped_link.tu_danh_gia_id = p_tu_danh_gia_id
      and scoped_link.co_so_id = p_co_so_id
      and scoped_link.nam_hoc_id = p_nam_hoc_id
      and evidence.deleted_at is null
      and not evidence.la_du_lieu_demo
      and not coalesce((
        select assessment.la_du_lieu_demo
        from public.tu_danh_gia assessment
        where assessment.id = p_tu_danh_gia_id
          and assessment.co_so_id = p_co_so_id
          and assessment.nam_hoc_id = p_nam_hoc_id
          and assessment.tieu_chi_id = p_tieu_chi_id
      ), false)
      and evidence.trang_thai_xac_minh = 'da_xac_minh'
      and (
        evidence.ngay_het_gia_tri is null
        or evidence.ngay_het_gia_tri >= public.fn_ngay_xet_hieu_luc_minh_chung(evidence.nam_bat_dau_nguon, evidence.nam_hoc_id)
      )
      and public.fn_tieu_chi_thuoc_nam_hoc(p_nam_hoc_id, p_tieu_chi_id)
  )
$function$;

CREATE OR REPLACE FUNCTION public.fn_cap_nhat_trang_thai_tu_danh_gia(p_nam_hoc_id uuid, p_cap_hoc cap_hoc, p_tieu_chi_id uuid, p_trang_thai trang_thai_tu_danh_gia, p_expected_revision bigint)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'pg_catalog', 'public'
AS $function$
declare
  v_co_so_id uuid := public.fn_current_co_so_id();
  v_nguoi_dung_id uuid := public.fn_current_nguoi_dung_id();
  v_assessment public.tu_danh_gia%rowtype;
  v_new_revision bigint;
  v_is_approver boolean;
begin
  if v_co_so_id is null or v_nguoi_dung_id is null then
    raise exception using errcode = '28000', message = 'Ban can dang nhap va thuoc mot co so giao duc.';
  end if;

  select assessment.*
  into v_assessment
  from public.tu_danh_gia assessment
  where assessment.co_so_id = v_co_so_id
    and assessment.nam_hoc_id = p_nam_hoc_id
    and assessment.cap_hoc = p_cap_hoc
    and assessment.tieu_chi_id = p_tieu_chi_id
  for update;

  if not found then
    raise exception using errcode = 'P0002', message = 'Khong tim thay ban tu danh gia trong pham vi da chon.';
  end if;

  if v_assessment.revision <> p_expected_revision then
    raise exception using
      errcode = '40001',
      message = 'Ban tu danh gia da thay doi. Hay tai lai du lieu truoc khi thao tac.';
  end if;

  v_is_approver := public.fn_has_permission('assessment.approve', v_co_so_id)
    and (
      public.fn_has_role('PRINCIPAL', v_co_so_id)
      or public.fn_has_role('SELF_ASSESSMENT_CHAIR', v_co_so_id)
    );

  if p_trang_thai = 'cho_duyet'::public.trang_thai_tu_danh_gia then
    if v_assessment.trang_thai not in (
      'nhap'::public.trang_thai_tu_danh_gia,
      'dang_ra_soat'::public.trang_thai_tu_danh_gia,
      'ke_thua_cho_cap_nhat'::public.trang_thai_tu_danh_gia
    ) then
      raise exception using errcode = '55000', message = 'Chi co the gui duyet tu ban nhap hoac ban dang ra soat.';
    end if;

    if not public.fn_can_write_tu_danh_gia(
      v_co_so_id, p_nam_hoc_id, p_tieu_chi_id
    ) then
      raise exception using errcode = '42501', message = 'Ban khong co quyen gui duyet tu danh gia nay.';
    end if;
  elsif p_trang_thai in (
    'da_duyet'::public.trang_thai_tu_danh_gia,
    'dang_ra_soat'::public.trang_thai_tu_danh_gia
  ) then
    if v_assessment.trang_thai <> 'cho_duyet'::public.trang_thai_tu_danh_gia then
      raise exception using errcode = '55000', message = 'Chi co the duyet tu trang thai cho duyet.';
    end if;

    if not v_is_approver then
      raise exception using errcode = '42501', message = 'Ban khong co quyen duyet tu danh gia.';
    end if;
  else
    raise exception using errcode = '22023', message = 'Trang thai dich khong nam trong quy trinh duyet.';
  end if;

  -- Khi ghi nhận mức đạt, toàn bộ minh chứng của đúng bản tự đánh giá/cấp học
  -- phải đã xác minh và còn hiệu lực. Một minh chứng lỗi không được che bởi một
  -- minh chứng hợp lệ khác.
  if p_trang_thai in (
      'cho_duyet'::public.trang_thai_tu_danh_gia,
      'da_duyet'::public.trang_thai_tu_danh_gia
    )
    and v_assessment.muc_dat > 0
    and (
      not public.fn_minh_chung_hop_le_cho_tu_danh_gia(
        v_assessment.id,
        v_assessment.co_so_id,
        v_assessment.nam_hoc_id,
        v_assessment.tieu_chi_id
      )
      or exists (
        select 1
        from public.tu_danh_gia_minh_chung scoped_link
        join public.minh_chung evidence
          on evidence.id = scoped_link.minh_chung_id
          and evidence.co_so_id = scoped_link.co_so_id
          and evidence.nam_hoc_id = scoped_link.nam_hoc_id
        join public.nam_hoc school_year
          on school_year.id = evidence.nam_hoc_id
          and school_year.co_so_id = evidence.co_so_id
        where scoped_link.tu_danh_gia_id = v_assessment.id
          and (
            evidence.deleted_at is not null
            or evidence.trang_thai_xac_minh <> 'da_xac_minh'
            or (
              evidence.ngay_het_gia_tri is not null
              and evidence.ngay_het_gia_tri < public.fn_ngay_xet_hieu_luc_minh_chung(evidence.nam_bat_dau_nguon, evidence.nam_hoc_id)
            )
          )
      )
    )
  then
    raise exception using
      errcode = '23514',
      message = 'Tat ca minh chung cua ban tu danh gia phai da xac minh va con hieu luc.';
  end if;

  perform set_config('app.assessment_status_transition', 'allowed', true);

  update public.tu_danh_gia assessment
  set trang_thai = p_trang_thai,
      nguoi_duyet = case
        when p_trang_thai = 'da_duyet'::public.trang_thai_tu_danh_gia then v_nguoi_dung_id
        when p_trang_thai in (
          'cho_duyet'::public.trang_thai_tu_danh_gia,
          'dang_ra_soat'::public.trang_thai_tu_danh_gia
        ) then null
        else assessment.nguoi_duyet
      end,
      updated_at = now(),
      ngay_cap_nhat = now()
  where assessment.id = v_assessment.id
  returning assessment.revision into v_new_revision;

  perform public.fn_log_audit(
    'ASSESSMENT_STATUS_UPDATED',
    'tu_danh_gia',
    v_assessment.id,
    jsonb_build_object(
      'trang_thai', v_assessment.trang_thai,
      'revision', v_assessment.revision
    ),
    jsonb_build_object(
      'trang_thai', p_trang_thai,
      'revision', v_new_revision,
      'nam_hoc_id', p_nam_hoc_id,
      'cap_hoc', p_cap_hoc,
      'tieu_chi_id', p_tieu_chi_id
    )
  );

  return jsonb_build_object(
    'id', v_assessment.id,
    'co_so_id', v_assessment.co_so_id,
    'nam_hoc_id', v_assessment.nam_hoc_id,
    'cap_hoc', v_assessment.cap_hoc,
    'tieu_chi_id', v_assessment.tieu_chi_id,
    'trang_thai', p_trang_thai,
    'revision', v_new_revision
  );
end;
$function$;

CREATE OR REPLACE FUNCTION public.fn_suc_khoe_minh_chung(p_nam_hoc_id uuid)
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO 'pg_catalog', 'public'
AS $function$
declare
  v_co_so_id uuid := public.fn_current_co_so_id();
  v_result jsonb;
begin
  if v_co_so_id is null or not public.fn_has_permission('evidence.verify', v_co_so_id) then
    raise exception using errcode = '42501', message = 'Bạn không có quyền xem tổng hợp sức khỏe minh chứng.';
  end if;

  if not exists (
    select 1 from public.nam_hoc school_year
    where school_year.id = p_nam_hoc_id and school_year.co_so_id = v_co_so_id
  ) then
    raise exception using errcode = 'P0002', message = 'Năm học không thuộc đơn vị hiện tại.';
  end if;

  select jsonb_build_object(
    'expired', coalesce((
      select jsonb_agg(jsonb_build_object('id', evidence.id, 'ma', evidence.ma, 'ten', evidence.ten) order by evidence.ma)
      from public.minh_chung evidence
      where evidence.co_so_id = v_co_so_id
        and evidence.nam_hoc_id = p_nam_hoc_id
        and evidence.deleted_at is null
        and evidence.ngay_het_gia_tri < public.fn_ngay_xet_hieu_luc_minh_chung(evidence.nam_bat_dau_nguon, evidence.nam_hoc_id)
    ), '[]'::jsonb),
    'orphans', coalesce((
      select jsonb_agg(jsonb_build_object('id', evidence.id, 'ma', evidence.ma, 'ten', evidence.ten) order by evidence.ma)
      from public.minh_chung evidence
      where evidence.co_so_id = v_co_so_id
        and evidence.nam_hoc_id = p_nam_hoc_id
        and evidence.deleted_at is null
        and not exists (
          select 1 from public.minh_chung_tieu_chi link
          where link.minh_chung_id = evidence.id
        )
    ), '[]'::jsonb),
    'duplicate_groups', coalesce((
      select jsonb_agg(jsonb_build_object('hash_tep', duplicate.hash_tep, 'items', duplicate.items) order by duplicate.hash_tep)
      from (
        select evidence.hash_tep,
          jsonb_agg(jsonb_build_object('id', evidence.id, 'ma', evidence.ma, 'ten', evidence.ten, 'hash_tep', evidence.hash_tep) order by evidence.ma) as items
        from public.minh_chung evidence
        where evidence.co_so_id = v_co_so_id
          and evidence.nam_hoc_id = p_nam_hoc_id
          and evidence.deleted_at is null
          and evidence.hash_tep is not null
        group by evidence.hash_tep
        having count(*) > 1
      ) duplicate
    ), '[]'::jsonb),
    'empty_criteria', coalesce((
      select jsonb_agg(jsonb_build_object(
        'id', criterion.id,
        'ma', criterion.ma,
        'ten', criterion.ten,
        'la_bat_buoc', criterion.la_bat_buoc,
        'tieu_chuan_id', criterion.tieu_chuan_id,
        'tieu_chuan_so_thu_tu', criterion.tieu_chuan_so_thu_tu,
        'tieu_chuan_ten', criterion.tieu_chuan_ten
      ) order by criterion.ma)
      from public.v_tieu_chi_nam_hoc criterion
      where criterion.co_so_id = v_co_so_id
        and criterion.nam_hoc_id = p_nam_hoc_id
        and not exists (
          select 1
          from public.minh_chung_tieu_chi link
          join public.minh_chung evidence on evidence.id = link.minh_chung_id
          where link.tieu_chi_id = criterion.id
            and evidence.co_so_id = v_co_so_id
            and evidence.nam_hoc_id = p_nam_hoc_id
            and evidence.deleted_at is null
        )
    ), '[]'::jsonb)
  ) into v_result;

  return v_result;
end;
$function$;

create or replace view public.v_minh_chung_hop_le_danh_gia
with (security_invoker = true)
as
SELECT mc.id,
    mc.co_so_id,
    mc.nam_hoc_id,
    mc.ma,
    mc.ten,
    mc.loai_tep,
    mc.duong_dan,
    mc.storage_path,
    mc.hash_tep,
    mc.kich_thuoc,
    mc.ngay_ban_hanh,
    mc.ngay_het_gia_tri,
    mc.nguoi_tai_len,
    mc.trang_thai_xac_minh,
    mc.nguoi_xac_minh,
    mc.ngay_xac_minh,
    mc.ghi_chu,
    mc.deleted_at,
    mc.created_at,
    mc.updated_at,
    mc.la_du_lieu_demo,
    mc.nam_bat_dau_nguon
   FROM minh_chung mc
     JOIN nam_hoc nh ON nh.id = mc.nam_hoc_id AND nh.co_so_id = mc.co_so_id
  WHERE mc.deleted_at IS NULL AND NOT mc.la_du_lieu_demo AND mc.trang_thai_xac_minh = 'da_xac_minh'::trang_thai_xac_minh_minh_chung AND (mc.ngay_het_gia_tri IS NULL OR mc.ngay_het_gia_tri >= public.fn_ngay_xet_hieu_luc_minh_chung(mc.nam_bat_dau_nguon, mc.nam_hoc_id));

commit;
