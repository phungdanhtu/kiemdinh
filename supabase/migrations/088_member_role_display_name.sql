begin;

-- Vai trò MEMBER chỉ hiển thị là "Ủy viên". Chức danh tổ/nhóm (nhóm trưởng, thư ký nhóm)
-- được thể hiện ở phần Hội đồng, không nằm trong tên vai trò hệ thống.
update public.vai_tro
set ten = 'Ủy viên'
where ma = 'MEMBER';

-- Đồng bộ thông báo lỗi trong hai hàm phân công, giữ nguyên phần còn lại của định nghĩa.
do $$
declare
  v_def text;
  v_fn regprocedure;
begin
  for v_fn in
    select p.oid::regprocedure
    from pg_proc p
    where p.pronamespace = 'public'::regnamespace
      and p.proname in ('fn_phan_cong_tieu_chi_cho_nguoi_dung', 'fn_guard_assignment_target')
      and pg_get_functiondef(p.oid) like '%Ủy viên/Tổ trưởng%'
  loop
    v_def := replace(pg_get_functiondef(v_fn), 'Ủy viên/Tổ trưởng', 'Ủy viên');
    execute v_def;
  end loop;
end;
$$;

commit;
