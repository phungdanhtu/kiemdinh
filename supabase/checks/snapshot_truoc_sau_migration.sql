-- Anh chup tong hop (chi doc, khong co du lieu ca nhan) de so sanh truoc/sau khi ap migration len du lieu that.
-- Chay cung mot cau lenh truoc va sau, luu hai ket qua roi doi chieu tung dong.
-- Chi dung cot da co tu cac migration dau, nen chay duoc o moi muc migration.
--   psql "$SUPABASE_DB_URL" -At -F ' | ' -f supabase/checks/snapshot_truoc_sau_migration.sql

select '00 migration cuoi cung' as hang_muc,
       coalesce((select max(version)::text from supabase_migrations.schema_migrations), 'khong doc duoc') as gia_tri
union all select '10 so co so', count(*)::text from public.co_so_giao_duc
union all select '11 so nam hoc', count(*)::text from public.nam_hoc
union all select '12 so nguoi dung', count(*)::text from public.nguoi_dung
union all select '13 so gan vai tro', count(*)::text from public.nguoi_dung_vai_tro
union all select '20 so minh chung', count(*)::text from public.minh_chung
union all select '21 so lien ket minh chung-tieu chi', count(*)::text from public.minh_chung_tieu_chi
union all select '30 so ban tu danh gia', count(*)::text from public.tu_danh_gia
union all select '31 so lien ket tu danh gia-minh chung', count(*)::text from public.tu_danh_gia_minh_chung
union all select '40 so ke hoach cai tien', count(*)::text from public.ke_hoach_cai_tien
union all select '50 so thanh vien hoi dong', count(*)::text from public.thanh_vien_hoi_dong
union all select '60 so dong nhat ky', count(*)::text from public.nhat_ky_truy_cap
union all
select '70 trang thai tu danh gia: ' || school.ma_truong || ' / ' || year.ten || ' / ' || assessment.trang_thai::text,
       count(*)::text
from public.tu_danh_gia assessment
join public.co_so_giao_duc school on school.id = assessment.co_so_id
join public.nam_hoc year on year.id = assessment.nam_hoc_id
group by school.ma_truong, year.ten, assessment.trang_thai
union all
select '71 muc dat tu danh gia: ' || school.ma_truong || ' / ' || year.ten || ' / ' || coalesce(to_jsonb(assessment) ->> 'muc_dat', 'khong co cot'),
       count(*)::text
from public.tu_danh_gia assessment
join public.co_so_giao_duc school on school.id = assessment.co_so_id
join public.nam_hoc year on year.id = assessment.nam_hoc_id
group by school.ma_truong, year.ten, coalesce(to_jsonb(assessment) ->> 'muc_dat', 'khong co cot')
union all
select '80 xac minh minh chung: ' || school.ma_truong || ' / ' || year.ten || ' / ' || evidence.trang_thai_xac_minh::text,
       count(*)::text
from public.minh_chung evidence
join public.co_so_giao_duc school on school.id = evidence.co_so_id
join public.nam_hoc year on year.id = evidence.nam_hoc_id
group by school.ma_truong, year.ten, evidence.trang_thai_xac_minh
order by 1;
