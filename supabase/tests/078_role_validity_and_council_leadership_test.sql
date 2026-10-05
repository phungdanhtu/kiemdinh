begin;
\ir _bootstrap.pgtap

create extension if not exists pgtap with schema extensions;
set local search_path = public, extensions;
select no_plan();

insert into public.co_so_giao_duc(id, ten, ma_truong, loai_hinh, cap_hoc, trang_thai, tinh_thanh)
values (
  '78000000-0000-0000-0000-000000000101', 'Truong 078', 'T78-A', 'pho_thong',
  array['thcs']::public.cap_hoc[], 'active', 'Hà Nội'
);

insert into auth.users(id, email, aud, role, email_confirmed_at, raw_user_meta_data, created_at, updated_at)
values
  ('78000000-0000-0000-0000-000000000201', 'principal-078@test.local', 'authenticated', 'authenticated', now(), '{}'::jsonb, now(), now()),
  ('78000000-0000-0000-0000-000000000202', 'chair-078@test.local', 'authenticated', 'authenticated', now(), '{}'::jsonb, now(), now()),
  ('78000000-0000-0000-0000-000000000203', 'vice-078@test.local', 'authenticated', 'authenticated', now(), '{}'::jsonb, now(), now()),
  ('78000000-0000-0000-0000-000000000204', 'member-078@test.local', 'authenticated', 'authenticated', now(), '{}'::jsonb, now(), now()),
  ('78000000-0000-0000-0000-000000000205', 'expired-078@test.local', 'authenticated', 'authenticated', now(), '{}'::jsonb, now(), now());

insert into public.nguoi_dung(id, auth_user_id, co_so_id, ho_ten, email)
values
  ('78000000-0000-0000-0000-000000000301', '78000000-0000-0000-0000-000000000201', '78000000-0000-0000-0000-000000000101', 'Hieu truong 078', 'principal-078@test.local'),
  ('78000000-0000-0000-0000-000000000302', '78000000-0000-0000-0000-000000000202', '78000000-0000-0000-0000-000000000101', 'Chu tich 078', 'chair-078@test.local'),
  ('78000000-0000-0000-0000-000000000303', '78000000-0000-0000-0000-000000000203', '78000000-0000-0000-0000-000000000101', 'Pho chu tich 078', 'vice-078@test.local'),
  ('78000000-0000-0000-0000-000000000304', '78000000-0000-0000-0000-000000000204', '78000000-0000-0000-0000-000000000101', 'Uy vien 078', 'member-078@test.local'),
  ('78000000-0000-0000-0000-000000000305', '78000000-0000-0000-0000-000000000205', '78000000-0000-0000-0000-000000000101', 'Het han 078', 'expired-078@test.local');

insert into public.nguoi_dung_vai_tro(nguoi_dung_id, vai_tro_id, co_so_id, valid_until)
select assignment.nguoi_dung_id::uuid, role.id, '78000000-0000-0000-0000-000000000101'::uuid, assignment.valid_until::date
from (values
  ('78000000-0000-0000-0000-000000000301', 'PRINCIPAL', null),
  ('78000000-0000-0000-0000-000000000302', 'SELF_ASSESSMENT_CHAIR', null),
  ('78000000-0000-0000-0000-000000000303', 'SELF_ASSESSMENT_VICE_CHAIR', null),
  ('78000000-0000-0000-0000-000000000304', 'MEMBER', null),
  ('78000000-0000-0000-0000-000000000305', 'MEMBER', (current_date - 1)::text)
) as assignment(nguoi_dung_id, role_code, valid_until)
join public.vai_tro role on role.ma = assignment.role_code;

-- Phó Chủ tịch có đúng bộ quyền của Chủ tịch.
select is(
  (select count(*) from public.vai_tro_quyen vtq join public.vai_tro r on r.id = vtq.vai_tro_id where r.ma = 'SELF_ASSESSMENT_VICE_CHAIR'),
  (select count(*) from public.vai_tro_quyen vtq join public.vai_tro r on r.id = vtq.vai_tro_id where r.ma = 'SELF_ASSESSMENT_CHAIR'),
  'Pho Chu tich co cung so quyen voi Chu tich'
);

set local role authenticated;

-- Vai trò hết hạn không còn hiệu lực ở fn_has_role và fn_user_role_labels.
select set_config('request.jwt.claim.role', 'authenticated', true);
select set_config('request.jwt.claim.sub', '78000000-0000-0000-0000-000000000205', true);

select is(
  public.fn_has_role('MEMBER', '78000000-0000-0000-0000-000000000101'),
  false,
  'Vai tro MEMBER het han khong con duoc chap nhan'
);

select is(
  (select count(*) from public.fn_user_role_labels()),
  0::bigint,
  'Nhan vai tro khong liet ke vai tro het han'
);

select set_config('request.jwt.claim.sub', '78000000-0000-0000-0000-000000000204', true);

select is(
  public.fn_has_role('MEMBER', '78000000-0000-0000-0000-000000000101'),
  true,
  'Vai tro con han van duoc chap nhan'
);

-- Phó Chủ tịch được coi như Chủ tịch ở các cổng kiểm tra vai trò.
select set_config('request.jwt.claim.sub', '78000000-0000-0000-0000-000000000203', true);

select is(
  public.fn_has_role('SELF_ASSESSMENT_CHAIR', '78000000-0000-0000-0000-000000000101'),
  true,
  'Pho Chu tich qua cong vai tro Chu tich'
);

select is(
  public.fn_can_manage_users('78000000-0000-0000-0000-000000000101'),
  true,
  'Pho Chu tich quan ly duoc thanh vien'
);

-- Thành viên thường không quản lý người dùng.
select set_config('request.jwt.claim.sub', '78000000-0000-0000-0000-000000000204', true);

select is(
  public.fn_can_manage_users('78000000-0000-0000-0000-000000000101'),
  false,
  'Uy vien khong quan ly duoc thanh vien'
);

-- Chủ tịch gán được vai trò thành viên nhưng không gán được Chủ tịch/Phó Chủ tịch.
select set_config('request.jwt.claim.sub', '78000000-0000-0000-0000-000000000202', true);

select lives_ok(
  $$ select public.fn_cap_nhat_vai_tro_nguoi_dung('78000000-0000-0000-0000-000000000304', array['SECRETARY']) $$,
  'Chu tich doi vai tro thanh vien sang Thu ky'
);

select throws_ok(
  $$ select public.fn_cap_nhat_vai_tro_nguoi_dung('78000000-0000-0000-0000-000000000304', array['SELF_ASSESSMENT_VICE_CHAIR']) $$,
  'P0001',
  'Vai tro SELF_ASSESSMENT_VICE_CHAIR khong duoc gan tu man hinh don vi.',
  'Chu tich khong the gan vai tro Pho Chu tich'
);

select throws_ok(
  $$ select public.fn_moi_nguoi_dung_vao_co_so('moi-078@test.local', 'Nguoi moi', 'SELF_ASSESSMENT_CHAIR') $$,
  'P0001',
  'Vai trò này không được gán từ màn hình đơn vị.',
  'Chu tich khong the moi Chu tich khac'
);

select lives_ok(
  $$ select public.fn_moi_nguoi_dung_vao_co_so('moi-078@test.local', 'Nguoi moi', 'MEMBER') $$,
  'Chu tich moi duoc Uy vien'
);

-- Hiệu trưởng gán được Phó Chủ tịch.
select set_config('request.jwt.claim.sub', '78000000-0000-0000-0000-000000000201', true);

select lives_ok(
  $$ select public.fn_cap_nhat_vai_tro_nguoi_dung('78000000-0000-0000-0000-000000000304', array['SELF_ASSESSMENT_VICE_CHAIR']) $$,
  'Hieu truong gan duoc vai tro Pho Chu tich'
);

select * from finish();
rollback;
