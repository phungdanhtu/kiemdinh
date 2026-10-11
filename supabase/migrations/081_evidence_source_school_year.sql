begin;

-- Tự đánh giá giai đoạn đầu cần minh chứng của 3 năm học liền kề trước năm học đang đánh giá.
-- Minh chứng và bản tự đánh giá gắn khóa với đúng một năm học (nam_hoc_id) ở nhiều hàm kiểm tra,
-- nên KHÔNG tạo thêm các năm học lịch sử: minh chứng vẫn thuộc năm học đang đánh giá, nhưng
-- mang nhãn "năm học của minh chứng" (nam_bat_dau_nguon). Nhãn chỉ nhận năm học đang đánh giá
-- hoặc 3 năm học liền kề trước đó.

alter table public.minh_chung
  add column if not exists nam_bat_dau_nguon smallint;

alter table public.minh_chung disable trigger user;

update public.minh_chung evidence
set nam_bat_dau_nguon = pg_catalog.date_part('year', school_year.ngay_bat_dau)::smallint
from public.nam_hoc school_year
where school_year.id = evidence.nam_hoc_id
  and school_year.co_so_id = evidence.co_so_id
  and evidence.nam_bat_dau_nguon is null;

alter table public.minh_chung enable trigger user;

-- Cột cho phép NULL để các thao tác bảo trì tắt trigger vẫn chèn được dòng; trigger luôn điền giá trị.

comment on column public.minh_chung.nam_bat_dau_nguon is
  'Năm bắt đầu của năm học mà minh chứng thuộc về (ví dụ 2024 cho 2024-2025). Chỉ nhận năm học đang đánh giá hoặc 3 năm học liền kề trước đó.';

create index if not exists idx_minh_chung_nam_nguon
  on public.minh_chung(co_so_id, nam_hoc_id, nam_bat_dau_nguon)
  where deleted_at is null;

create or replace function public.fn_chuan_hoa_nam_nguon_minh_chung()
returns trigger
language plpgsql
security definer
set search_path = pg_catalog, public
as $$
declare
  v_nam_bat_dau integer;
  v_nam_tu_ngay integer;
begin
  select pg_catalog.date_part('year', school_year.ngay_bat_dau)::integer
  into v_nam_bat_dau
  from public.nam_hoc school_year
  where school_year.id = new.nam_hoc_id
    and school_year.co_so_id = new.co_so_id;

  if v_nam_bat_dau is null then
    return new;
  end if;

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
      when v_nam_tu_ngay between v_nam_bat_dau - 3 and v_nam_bat_dau then v_nam_tu_ngay
      else v_nam_bat_dau
    end;
  end if;

  if new.nam_bat_dau_nguon not between v_nam_bat_dau - 3 and v_nam_bat_dau then
    raise exception using
      errcode = '23514',
      message = 'Năm học của minh chứng chỉ được là năm học đang đánh giá hoặc 3 năm học liền kề trước đó.';
  end if;

  return new;
end;
$$;

revoke all on function public.fn_chuan_hoa_nam_nguon_minh_chung() from public, anon, authenticated;

drop trigger if exists trg_minh_chung_chuan_hoa_nam_nguon on public.minh_chung;
create trigger trg_minh_chung_chuan_hoa_nam_nguon
before insert or update of nam_bat_dau_nguon on public.minh_chung
for each row execute function public.fn_chuan_hoa_nam_nguon_minh_chung();

create or replace function public.fn_dat_nam_hoc_nguon_minh_chung(
  p_minh_chung_id uuid,
  p_nam_bat_dau smallint
)
returns void
language plpgsql
security definer
set search_path = pg_catalog, public
as $$
declare
  v_co_so_id uuid := public.fn_current_co_so_id();
  v_nguoi_dung_id uuid := public.fn_current_nguoi_dung_id();
  v_evidence record;
begin
  if v_co_so_id is null or v_nguoi_dung_id is null then
    raise exception using errcode = '28000', message = 'Bạn cần đăng nhập và thuộc một cơ sở giáo dục.';
  end if;

  select evidence.id, evidence.nguoi_tai_len, evidence.nam_bat_dau_nguon
  into v_evidence
  from public.minh_chung evidence
  where evidence.id = p_minh_chung_id
    and evidence.co_so_id = v_co_so_id
    and evidence.deleted_at is null
  for update;

  if v_evidence.id is null then
    raise exception using errcode = 'P0002', message = 'Không tìm thấy minh chứng.';
  end if;

  if not (
    public.fn_is_management_role(v_co_so_id)
    or v_evidence.nguoi_tai_len = v_nguoi_dung_id
  ) then
    raise exception using errcode = '42501', message = 'Bạn không có quyền đổi năm học của minh chứng này.';
  end if;

  if v_evidence.nam_bat_dau_nguon is distinct from p_nam_bat_dau then
    update public.minh_chung
    set nam_bat_dau_nguon = p_nam_bat_dau
    where id = p_minh_chung_id;

    perform public.fn_log_audit(
      'EVIDENCE_SOURCE_YEAR_UPDATED',
      'minh_chung',
      p_minh_chung_id,
      jsonb_build_object('nam_bat_dau_nguon', v_evidence.nam_bat_dau_nguon),
      jsonb_build_object('nam_bat_dau_nguon', p_nam_bat_dau)
    );
  end if;
end;
$$;

revoke all on function public.fn_dat_nam_hoc_nguon_minh_chung(uuid, smallint) from public, anon;
grant execute on function public.fn_dat_nam_hoc_nguon_minh_chung(uuid, smallint) to authenticated;

commit;
