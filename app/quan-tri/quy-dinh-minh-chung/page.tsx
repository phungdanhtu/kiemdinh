import { AdminEvidenceWindow } from "@/components/admin/admin-evidence-window";
import { AdminPageHeader } from "@/components/admin/admin-page-header";

export default function AdminEvidenceWindowPage() {
  return (
    <>
      <AdminPageHeader
        title="Quy định minh chứng liền kề"
        description="Số năm học liền kề được dùng minh chứng khi tự đánh giá, theo từng giai đoạn."
      />
      <AdminEvidenceWindow />
    </>
  );
}
