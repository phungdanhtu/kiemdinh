begin;
\ir _bootstrap.pgtap

create extension if not exists pgtap with schema extensions;
set local search_path = public, extensions;
select no_plan();

insert into public.co_so_giao_duc(id, ten, ma_truong, loai_hinh, cap_hoc, trang_thai, tinh_thanh)
values
  ('87000000-0000-0000-0000-000000000101', 'Truong 087 A', 'T87-A', 'pho_thong', array['thcs']::public.cap_hoc[], 'active', 'Hà Nội'),
  ('87000000-0000-0000-0000-000000000102', 'Truong 087 B', 'T87-B', 'pho_thong', array['thcs']::public.cap_hoc[], 'active', 'Hà Nội');

insert into auth.users(id, email, aud, role, email_confirmed_at, encrypted_password, raw_user_meta_data, created_at, updated_at)
values
  ('87000000-0000-0000-0000-000000000201', 'admin-087@test.local', 'authenticated', 'authenticated', now(), 'x', '{}'::jsonb, now(), now()),
  ('87000000-0000-0000-0000-000000000202', 'principal-087@test.local', 'authenticated', 'authenticated', now(), 'x', '{}'::jsonb, now(), now()),
  ('87000000-0000-0000-0000-000000000203', 'teacher-087@test.local', 'authenticated', 'authenticated', now(), 'x', '{}'::jsonb, now(), now()),
  ('87000000-0000-0000-0000-000000000204', 'chair-087@test.local', 'authenticated', 'authenticated', now(), 'x', '{}'::jsonb, now(), now()),
  ('87000000-0000-0000-0000-000000000205', 'other-teacher-087@test.local', 'authenticated', 'authenticated', now(), 'x', '{}'::jsonb, now(), now());

insert into auth.identities(id, user_id, provider_id, provider, identity_data, created_at, updated_at)
select gen_random_uuid(), u.id, u.id::text, 'email',
       jsonb_build_object('sub', u.id::text, 'email', u.email), now(), now()
from auth.users u where u.id::text like '87000000-%';

insert into public.nguoi_dung(id, auth_user_id, co_so_id, ho_ten, email)
values
  ('87000000-0000-0000-0000-000000000301', '87000000-0000-0000-0000-000000000201', '87000000-0000-0000-0000-000000000101', 'Admin 087', 'admin-087@test.local'),
  ('87000000-0000-0000-0000-000000000302', '87000000-0000-0000-0000-000000000202', '87000000-0000-0000-0000-000000000101', 'Hieu truong 087', 'principal-087@test.local'),
  ('87000000-0000-0000-0000-000000000303', '87000000-0000-0000-0000-000000000203', '87000000-0000-0000-0000-000000000101', 'Giao vien 087', 'teacher-087@test.local'),
  ('87000000-0000-0000-0000-000000000304', '87000000-0000-0000-0000-000000000204', '87000000-0000-0000-0000-000000000101', 'Chu tich 087', 'chair-087@test.local'),
  ('87000000-0000-0000-0000-000000000305', '87000000-0000-0000-0000-000000000205', '87000000-0000-0000-0000-000000000102', 'Giao vien B 087', 'other-teacher-087@test.local');

insert into public.nguoi_dung_vai_tro(nguoi_dung_id, vai_tro_id, co_so_id)
select v.nd::uuid, r.id, v.cs::uuid
from (values
  ('87000000-0000-0000-0000-000000000301', 'SYSTEM_ADMIN', '87000000-0000-0000-0000-000000000101'),
  ('87000000-0000-0000-0000-000000000302', 'PRINCIPAL', '87000000-0000-0000-0000-000000000101'),
  ('87000000-0000-0000-0000-000000000303', 'TEACHER', '87000000-0000-0000-0000-000000000101'),
  ('87000000-0000-0000-0000-000000000304', 'SELF_ASSESSMENT_CHAIR', '87000000-0000-0000-0000-000000000101'),
  ('87000000-0000-0000-0000-000000000305', 'TEACHER', '87000000-0000-0000-0000-000000000102')
) as v(nd, ma, cs)
join public.vai_tro r on r.ma = v.ma;

insert into auth.sessions(id, user_id, created_at, updated_at)
values ('87000000-0000-0000-0000-000000000901', '87000000-0000-0000-0000-000000000203', now(), now());

-- Hàm bảo vệ không mở cho anon.
select ok(
  not has_function_privilege('anon', 'public.fn_dat_mat_khau_nguoi_dung(uuid, text)', 'execute')
    and not has_function_privilege('anon', 'public.fn_doi_email_nguoi_dung(uuid, text)', 'execute')
    and not has_function_privilege('authenticated', 'public.fn_thu_hoi_phien_dang_nhap(uuid)', 'execute'),
  'Ham quan ly tai khoan khong mo cho anon va ham thu hoi phien khong lo ra client'
);

-- Giáo viên không quản lý được ai.
set local role authenticated;
select set_config('request.jwt.claim.role', 'authenticated', true);
select set_config('request.jwt.claim.sub', '87000000-0000-0000-0000-000000000203', true);

select throws_ok(
  $$ select public.fn_dat_mat_khau_nguoi_dung('87000000-0000-0000-0000-000000000304', 'matkhau-moi-1') $$,
  '42501', null, 'Giao vien khong dat duoc mat khau'
);

-- Chủ tịch: quản lý giáo viên cùng trường, không quản lý Hiệu trưởng hay trường khác.
select set_config('request.jwt.claim.sub', '87000000-0000-0000-0000-000000000204', true);

select lives_ok(
  $$ select public.fn_cap_nhat_ho_so_nguoi_dung('87000000-0000-0000-0000-000000000303', 'Giao Vien Moi', '0900000000', 'To truong') $$,
  'Chu tich sua duoc ho so giao vien cung truong'
);
select throws_ok(
  $$ select public.fn_dat_mat_khau_nguoi_dung('87000000-0000-0000-0000-000000000302', 'matkhau-moi-1') $$,
  '42501', null, 'Chu tich khong dat duoc mat khau Hieu truong'
);
select throws_ok(
  $$ select public.fn_dat_mat_khau_nguoi_dung('87000000-0000-0000-0000-000000000305', 'matkhau-moi-1') $$,
  '42501', null, 'Chu tich khong dat duoc mat khau nguoi truong khac'
);
select throws_ok(
  $$ select public.fn_doi_email_nguoi_dung('87000000-0000-0000-0000-000000000304', 'x@test.local') $$,
  '42501', null, 'Khong tu doi email cua chinh minh tu man hinh quan ly'
);
select throws_ok(
  $$ select public.fn_dat_mat_khau_nguoi_dung('87000000-0000-0000-0000-000000000303', 'ngan') $$,
  '22023', 'Mật khẩu cần tối thiểu 8 ký tự.', 'Mat khau duoi 8 ky tu bi tu choi'
);

-- Hiệu trưởng: đặt mật khẩu và đổi email giáo viên cùng trường.
select set_config('request.jwt.claim.sub', '87000000-0000-0000-0000-000000000202', true);

select lives_ok(
  $$ select public.fn_dat_mat_khau_nguoi_dung('87000000-0000-0000-0000-000000000303', 'matkhau-moi-1') $$,
  'Hieu truong dat duoc mat khau giao vien'
);
select lives_ok(
  $$ select public.fn_doi_email_nguoi_dung('87000000-0000-0000-0000-000000000303', ' Teacher-Moi-087@Test.Local ') $$,
  'Hieu truong doi duoc email giao vien'
);
select throws_ok(
  $$ select public.fn_doi_email_nguoi_dung('87000000-0000-0000-0000-000000000303', 'chair-087@test.local') $$,
  '23505', null, 'Khong doi sang email da dung'
);
select throws_ok(
  $$ select public.fn_doi_email_nguoi_dung('87000000-0000-0000-0000-000000000303', 'khong-hop-le') $$,
  '22023', 'Email không hợp lệ.', 'Email sai dinh dang bi tu choi'
);
select lives_ok(
  $$ select public.fn_dat_mat_khau_nguoi_dung('87000000-0000-0000-0000-000000000304', 'matkhau-moi-2') $$,
  'Hieu truong dat duoc mat khau Chu tich'
);
select is(
  (select ho_ten || '|' || coalesce(dien_thoai, '') || '|' || coalesce(chuc_vu, '')
   from public.fn_ho_so_nguoi_dung_quan_ly('87000000-0000-0000-0000-000000000303')),
  'Giao Vien Moi|0900000000|To truong',
  'Doc lai duoc ho so da sua'
);

set local role postgres;

select ok(
  (select encrypted_password = extensions.crypt('matkhau-moi-1', encrypted_password)
   from auth.users where id = '87000000-0000-0000-0000-000000000203'),
  'Mat khau moi dung bcrypt va khop'
);
select is(
  (select email from auth.users where id = '87000000-0000-0000-0000-000000000203'),
  'teacher-moi-087@test.local',
  'Email auth duoc chuan hoa chu thuong'
);
select is(
  (select identity_data ->> 'email' from auth.identities
   where user_id = '87000000-0000-0000-0000-000000000203' and provider = 'email'),
  'teacher-moi-087@test.local',
  'Identity email dong bo'
);
select is(
  (select email from public.nguoi_dung where id = '87000000-0000-0000-0000-000000000303'),
  'teacher-moi-087@test.local',
  'Ho so nguoi dung dong bo email'
);
select is(
  (select count(*) from auth.sessions where user_id = '87000000-0000-0000-0000-000000000203'),
  0::bigint,
  'Phien dang nhap cu bi thu hoi'
);
select is(
  (select count(*) from public.nhat_ky_truy_cap
   where hanh_dong in ('USER_PASSWORD_RESET_BY_MANAGER', 'USER_EMAIL_CHANGED_BY_MANAGER', 'USER_PROFILE_UPDATED_BY_MANAGER')
     and doi_tuong_id = '87000000-0000-0000-0000-000000000303'
     and coalesce(du_lieu_moi::text, '') not like '%matkhau%'),
  3::bigint,
  'Moi thao tac deu duoc ghi nhat ky, khong lo mat khau'
);

-- Quản trị hệ thống: mọi trường, trừ Quản trị hệ thống.
set local role authenticated;
select set_config('request.jwt.claim.sub', '87000000-0000-0000-0000-000000000201', true);

select lives_ok(
  $$ select public.fn_dat_mat_khau_nguoi_dung('87000000-0000-0000-0000-000000000305', 'matkhau-moi-3') $$,
  'Quan tri dat duoc mat khau nguoi trong truong khac'
);
select lives_ok(
  $$ select public.fn_dat_mat_khau_nguoi_dung('87000000-0000-0000-0000-000000000302', 'matkhau-moi-4') $$,
  'Quan tri dat duoc mat khau Hieu truong'
);
select lives_ok(
  $$ select public.fn_admin_cap_nhat_vai_tro_nguoi_dung('87000000-0000-0000-0000-000000000305', array['MEMBER','SECRETARY']) $$,
  'Quan tri cap nhat duoc vai tro nguoi trong truong khac'
);
select throws_ok(
  $$ select public.fn_admin_cap_nhat_vai_tro_nguoi_dung('87000000-0000-0000-0000-000000000305', array['PRINCIPAL']) $$,
  '22023', null, 'Khong gan Hieu truong qua ham vai tro'
);
select throws_ok(
  $$ select public.fn_dat_mat_khau_nguoi_dung('87000000-0000-0000-0000-000000000301', 'matkhau-moi-5') $$,
  '42501', null, 'Khong dat mat khau tai khoan Quan tri he thong'
);

set local role postgres;
select is(
  (select string_agg(r.ma, ',' order by r.ma) from public.nguoi_dung_vai_tro ur
   join public.vai_tro r on r.id = ur.vai_tro_id
   where ur.nguoi_dung_id = '87000000-0000-0000-0000-000000000305'),
  'MEMBER,SECRETARY',
  'Vai tro duoc thay dung'
);

select * from finish();
rollback;
