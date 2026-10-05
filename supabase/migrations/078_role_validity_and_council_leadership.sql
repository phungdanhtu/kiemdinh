begin;

-- 1. Vai trò hết hạn không còn được fn_has_role và fn_user_role_labels chấp nhận.
--    fn_has_permission đã xét valid_from/valid_until; hai hàm này trước đây bỏ sót.
-- 2. Phó Chủ tịch Hội đồng (SELF_ASSESSMENT_VICE_CHAIR) có quyền như Chủ tịch.
--    Mọi chỗ gọi fn_has_role('SELF_ASSESSMENT_CHAIR') chấp nhận cả Phó Chủ tịch.
-- 3. Chủ tịch/Phó Chủ tịch được quản lý thành viên trong đơn vị, nhưng chỉ gán được
--    vai trò cấp thành viên; vai trò Chủ tịch/Phó Chủ tịch chỉ do Hiệu trưởng hoặc
--    Quản trị hệ thống gán.

insert into public.vai_tro(ma, ten, mo_ta, pham_vi)
values (
  'SELF_ASSESSMENT_VICE_CHAIR',
  'Phó Chủ tịch Hội đồng TĐG',
  'Hỗ trợ Chủ tịch điều phối tự đánh giá và quản lý thành viên hội đồng.',
  'co_so'
)
on conflict (ma) do nothing;

insert into public.vai_tro_quyen(vai_tro_id, quyen_id)
select vice.id, chair_permission.quyen_id
from public.vai_tro vice
join public.vai_tro chair on chair.ma = 'SELF_ASSESSMENT_CHAIR'
join public.vai_tro_quyen chair_permission on chair_permission.vai_tro_id = chair.id
where vice.ma = 'SELF_ASSESSMENT_VICE_CHAIR'
on conflict (vai_tro_id, quyen_id) do nothing;

create or replace function public.fn_has_role(p_role text, p_co_so_id uuid default null)
returns boolean
language sql
stable
security definer
set search_path = pg_catalog, public
as $$
  select exists (
    select 1
    from nguoi_dung nd
    join nguoi_dung_vai_tro ndvt on ndvt.nguoi_dung_id = nd.id
    join vai_tro vt on vt.id = ndvt.vai_tro_id
    where nd.auth_user_id = auth.uid()
      and nd.trang_thai = 'active'
      and (ndvt.valid_from is null or ndvt.valid_from <= current_date)
      and (ndvt.valid_until is null or ndvt.valid_until >= current_date)
      and (
        vt.ma = p_role
        or (p_role = 'SELF_ASSESSMENT_CHAIR' and vt.ma = 'SELF_ASSESSMENT_VICE_CHAIR')
      )
      and (
        p_co_so_id is null
        or ndvt.co_so_id = p_co_so_id
        or vt.pham_vi = 'he_thong'
      )
  )
$$;

create or replace function public.fn_user_role_labels(p_nguoi_dung_id uuid default null)
returns table (ma text, ten text)
language sql
stable
security definer
set search_path = pg_catalog, public
as $$
  select vt.ma::text, vt.ten::text
  from nguoi_dung nd
  join nguoi_dung_vai_tro ndvt on ndvt.nguoi_dung_id = nd.id
  join vai_tro vt on vt.id = ndvt.vai_tro_id
  where nd.id = coalesce(p_nguoi_dung_id, fn_current_nguoi_dung_id())
    and nd.co_so_id = fn_current_co_so_id()
    and (ndvt.valid_from is null or ndvt.valid_from <= current_date)
    and (ndvt.valid_until is null or ndvt.valid_until >= current_date)
  order by vt.ten
$$;

create or replace function public.fn_allowed_assignable_role(p_role text)
returns boolean
language sql
stable
security definer
set search_path = pg_catalog, public
as $$
  select p_role in (
    'SELF_ASSESSMENT_CHAIR',
    'SELF_ASSESSMENT_VICE_CHAIR',
    'SECRETARY',
    'MEMBER',
    'TEACHER',
    'VIEWER'
  )
  and (
    p_role not in ('SELF_ASSESSMENT_CHAIR', 'SELF_ASSESSMENT_VICE_CHAIR')
    or public.fn_has_role('PRINCIPAL')
    or public.fn_has_role('SYSTEM_ADMIN')
  )
$$;

create or replace function public.fn_can_manage_users(p_co_so_id uuid)
returns boolean
language sql
stable
security definer
set search_path = pg_catalog, public
as $$
  select p_co_so_id = fn_current_co_so_id()
    and (
      fn_has_role('PRINCIPAL', p_co_so_id)
      or fn_has_role('SELF_ASSESSMENT_CHAIR', p_co_so_id)
      or fn_has_role('SYSTEM_ADMIN')
    )
$$;

revoke all on function public.fn_allowed_assignable_role(text) from public, anon;
grant execute on function public.fn_allowed_assignable_role(text) to authenticated;

comment on function public.fn_allowed_assignable_role(text) is
  'Vai trò cấp đơn vị được phép gán từ màn hình đơn vị. Chủ tịch/Phó Chủ tịch chỉ gán được vai trò thành viên.';

commit;
