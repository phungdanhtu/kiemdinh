import { AdminEvidence } from "@/components/admin/admin-evidence";
import { AdminPageHeader } from "@/components/admin/admin-page-header";

export default function AdminEvidencePage() {
  return (
    <>
      <AdminPageHeader
        title="Quản trị minh chứng"
        description="Mở kho của từng cơ sở để theo dõi minh chứng, hiệu lực, trạng thái xác minh và nội dung đính kèm."
      />
      <AdminEvidence />
    </>
  );
}
