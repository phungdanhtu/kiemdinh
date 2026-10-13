begin;
\ir _bootstrap.pgtap

create extension if not exists pgtap with schema extensions;
set local search_path = public, extensions;
select no_plan();

insert into public.co_so_giao_duc(id, ten, ma_truong, loai_hinh, cap_hoc, trang_thai, tinh_thanh)
values ('89000000-0000-0000-0000-000000000101', 'Truong 089', 'T89-A', 'pho_thong',
        array['thcs']::public.cap_hoc[], 'active', 'Hà Nội');

insert into auth.users(id, email, aud, role, email_confirmed_at, raw_user_meta_data, created_at, updated_at)
values
  ('89000000-0000-0000-0000-000000000201', 'principal-089@test.local', 'authenticated', 'authenticated', now(), '{}'::jsonb, now(), now()),
  ('89000000-0000-0000-0000-000000000202', 'teacher-089@test.local', 'authenticated', 'authenticated', now(), '{}'::jsonb, now(), now());

insert into public.nguoi_dung(id, auth_user_id, co_so_id, ho_ten, email)
values
  ('89000000-0000-0000-0000-000000000301', '89000000-0000-0000-0000-000000000201', '89000000-0000-0000-0000-000000000101', 'Hieu truong 089', 'principal-089@test.local'),
  ('89000000-0000-0000-0000-000000000302', '89000000-0000-0000-0000-000000000202', '89000000-0000-0000-0000-000000000101', 'Giao vien 089', 'teacher-089@test.local');

insert into public.nguoi_dung_vai_tro(nguoi_dung_id, vai_tro_id, co_so_id)
select v.nd::uuid, r.id, '89000000-0000-0000-0000-000000000101'::uuid
from (values
  ('89000000-0000-0000-0000-000000000301', 'PRINCIPAL'),
  ('89000000-0000-0000-0000-000000000302', 'TEACHER')
) as v(nd, ma) join public.vai_tro r on r.ma = v.ma;

select ok(
  not has_function_privilege('anon', 'public.fn_dat_lien_ket_luu_tru_minh_chung(text)', 'execute'),
  'anon khong goi duoc ham dat lien ket'
);

set local role authenticated;
select set_config('request.jwt.claim.role', 'authenticated', true);
select set_config('request.jwt.claim.sub', '89000000-0000-0000-0000-000000000202', true);

select throws_ok(
  $$ select public.fn_dat_lien_ket_luu_tru_minh_chung('https://drive.google.com/drive/folders/abc') $$,
  '42501', null, 'Giao vien khong dat duoc lien ket'
);

select set_config('request.jwt.claim.sub', '89000000-0000-0000-0000-000000000201', true);

select lives_ok(
  $$ select public.fn_dat_lien_ket_luu_tru_minh_chung(' https://drive.google.com/drive/folders/abc ') $$,
  'Hieu truong dat duoc lien ket'
);
select throws_ok(
  $$ select public.fn_dat_lien_ket_luu_tru_minh_chung('http://drive.google.com/x') $$,
  '22023', null, 'Lien ket khong https bi tu choi'
);
select throws_ok(
  $$ select public.fn_dat_lien_ket_luu_tru_minh_chung('javascript:alert(1)') $$,
  '22023', null, 'Lien ket javascript bi tu choi'
);

select is(
  (select lien_ket_luu_tru_minh_chung from public.co_so_giao_duc
   where id = '89000000-0000-0000-0000-000000000101'),
  'https://drive.google.com/drive/folders/abc',
  'Lien ket duoc luu da cat khoang trang'
);

select lives_ok(
  $$ select public.fn_dat_lien_ket_luu_tru_minh_chung('') $$,
  'Xoa duoc lien ket'
);

set local role postgres;
select is(
  (select count(*) from public.nhat_ky_truy_cap
   where hanh_dong = 'SCHOOL_EVIDENCE_ARCHIVE_LINK_UPDATED'
     and co_so_id = '89000000-0000-0000-0000-000000000101'),
  2::bigint,
  'Moi lan doi lien ket deu co nhat ky'
);

select * from finish();
rollback;
