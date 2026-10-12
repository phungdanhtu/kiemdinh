"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { CoverageTable } from "@/components/evidence/coverage-table";
import { EvidenceSubnav } from "@/components/evidence/evidence-subnav";
import { useAppContext } from "@/components/shared/use-app-context";
import { Alert } from "@/components/ui/alert";
import { EmptyState } from "@/components/ui/empty-state";
import { LoadingState } from "@/components/ui/loading-state";
import { toUserMessage } from "@/lib/errors/user-message";
import { useEvidenceWindow } from "@/components/evidence/use-evidence-window";
import { buildCoverage, type CoverageRow } from "@/lib/evidence-coverage";

export function EvidenceCoverage() {
  const { activeYear, loading, message, profile, setMessage, supabase, years } = useAppContext();
  const [selectedYearId, setSelectedYearId] = useState("");
  const [rows, setRows] = useState<CoverageRow[]>([]);
  const [loadingData, setLoadingData] = useState(false);
  const [onlyGaps, setOnlyGaps] = useState(false);

  const effectiveYearId = selectedYearId || activeYear?.id || "";
  const evidenceWindow = useEvidenceWindow(supabase, years.find((year) => year.id === effectiveYearId)?.ten);

  const load = useCallback(async () => {
    if (!supabase || !profile || !effectiveYearId) return;

    setLoadingData(true);
    setMessage("");

    const { data, error } = await supabase.rpc("fn_bao_cao_do_phu_minh_chung", {
      p_nam_hoc_id: effectiveYearId,
    });

    if (error) {
      setMessage(toUserMessage(error, "Không tải được độ phủ minh chứng."));
      setRows([]);
    } else {
      setRows((data ?? []) as CoverageRow[]);
    }

    setLoadingData(false);
  }, [effectiveYearId, profile, setMessage, supabase]);

  useEffect(() => {
    const timer = window.setTimeout(() => void load(), 0);
    return () => window.clearTimeout(timer);
  }, [load]);

  const coverage = useMemo(() => buildCoverage(rows), [rows]);

  if (loading) return <LoadingState label="Đang tải…" />;

  if (!profile || !activeYear) {
    return (
      <EmptyState
        title="Chưa có năm học đang hoạt động"
        description="Hãy thiết lập đơn vị và năm học trước khi xem độ phủ minh chứng."
      />
    );
  }

  return (
    <div className="grid gap-6">
      <EvidenceSubnav active="coverage" />

      {message ? <Alert tone="warning">{message}</Alert> : null}

      <section className="surface-card grid gap-3 p-5 md:grid-cols-[1fr_auto] md:items-end">
        <label className="text-sm font-medium">
          Năm học đang đánh giá
          <select
            className="form-control mt-2"
            value={effectiveYearId}
            onChange={(event) => setSelectedYearId(event.target.value)}
          >
            {years.map((year) => (
              <option key={year.id} value={year.id}>
                {year.ten}
                {year.trang_thai === "dang_hoat_dong" ? " (đang hoạt động)" : ""}
              </option>
            ))}
          </select>
        </label>
        <label className="flex items-center gap-2 text-sm font-medium">
          <input checked={onlyGaps} type="checkbox" onChange={(event) => setOnlyGaps(event.target.checked)} />
          Chỉ hiện tiêu chí còn thiếu
        </label>
      </section>

      {evidenceWindow.loaded && evidenceWindow.windowYears === 0 ? (
        <Alert tone="info">
          Từ năm học này minh chứng chỉ được tính theo năm học hiện tại nên bảng chỉ có một cột năm học.
          {evidenceWindow.note ? ` ${evidenceWindow.note}` : ""}
        </Alert>
      ) : null}

      <p className="max-w-[80ch] text-sm leading-6 text-[var(--color-graphite)]/72">
        Mỗi ô là số minh chứng hợp lệ trên tổng số minh chứng của tiêu chí theo năm học của minh chứng. Minh chứng hợp lệ là
        minh chứng đã xác minh và còn hiệu lực tại ngày kết thúc của năm học mà minh chứng thuộc về. Ô đỏ: chưa có minh chứng;
        ô vàng: có minh chứng nhưng chưa có minh chứng hợp lệ.
      </p>

      {loadingData ? (
        <LoadingState label="Đang tính độ phủ…" />
      ) : coverage.years.length === 0 ? (
        <EmptyState
          title="Chưa có dữ liệu độ phủ"
          description="Năm học chưa có tiêu chí hoặc chưa có minh chứng nào được gắn nhãn năm học."
        />
      ) : (
        <CoverageTable coverage={coverage} onlyGaps={onlyGaps} />
      )}
    </div>
  );
}
