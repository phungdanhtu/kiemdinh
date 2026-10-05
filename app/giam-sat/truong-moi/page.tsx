import { AdminPageHeader } from "@/components/admin/admin-page-header";
import { SupervisionCreateSchool } from "@/components/supervision/supervision-create-school";

export default function SupervisionCreateSchoolPage() {
  return (
    <>
      <AdminPageHeader
        eyebrow="Giám sát chất lượng"
        title="Tạo trường và mời Hiệu trưởng"
        description="Sở Giáo dục và Đào tạo tạo trường trong tỉnh và gửi lời mời cho Hiệu trưởng đầu tiên. Hiệu trưởng đăng nhập và chấp nhận lời mời."
      />
      <SupervisionCreateSchool />
    </>
  );
}
