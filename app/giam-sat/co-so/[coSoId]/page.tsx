import { AdminPageHeader } from "@/components/admin/admin-page-header";
import { SupervisionSchoolDetail } from "@/components/supervision/supervision-school-detail";

export default async function SupervisionSchoolPage({ params }: PageProps<"/giam-sat/co-so/[coSoId]">) {
  const { coSoId } = await params;

  return (
    <>
      <AdminPageHeader
        eyebrow="Giám sát chất lượng"
        title="Thông tin kiểm định của trường"
        description="Xem tự đánh giá, minh chứng và báo cáo đã phê duyệt. Mọi lượt mở minh chứng và báo cáo đều được ghi nhật ký."
      />
      <SupervisionSchoolDetail coSoId={coSoId} />
    </>
  );
}
