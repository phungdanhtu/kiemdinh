import { EvidenceCoverage } from "@/components/evidence/evidence-coverage";
import { ApplicationShell } from "@/components/layout/application-shell";

export const dynamic = "force-dynamic";

export default function EvidenceCoveragePage() {
  return (
    <ApplicationShell
      active="evidence"
      title="Độ phủ minh chứng 3 năm học"
      description="Xem từng tiêu chí đã có minh chứng hợp lệ cho năm học đang đánh giá và 3 năm học liền kề hay chưa."
    >
      <EvidenceCoverage />
    </ApplicationShell>
  );
}
