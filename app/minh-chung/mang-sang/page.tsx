import { EvidenceCarryOver } from "@/components/evidence/evidence-carry-over";
import { ApplicationShell } from "@/components/layout/application-shell";

export const dynamic = "force-dynamic";

export default function EvidenceCarryOverPage() {
  return (
    <ApplicationShell
      active="evidence"
      title="Mang minh chứng sang năm học mới"
      description="Dùng lại minh chứng của các năm học liền kề mà không phải tải lại tệp."
    >
      <EvidenceCarryOver />
    </ApplicationShell>
  );
}
