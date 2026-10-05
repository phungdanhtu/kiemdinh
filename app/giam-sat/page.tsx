import { AdminPageHeader } from "@/components/admin/admin-page-header";
import { SupervisionSchools } from "@/components/supervision/supervision-schools";

export default function SupervisionHomePage() {
  return (
    <>
      <AdminPageHeader
        eyebrow="Giám sát chất lượng"
        title="Danh sách trường trong phạm vi phụ trách"
        description="Theo dõi tiến độ tự đánh giá, minh chứng và báo cáo đã phê duyệt. Dữ liệu chỉ để xem."
      />
      <SupervisionSchools />
    </>
  );
}
