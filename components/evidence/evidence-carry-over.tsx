"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { EvidenceSubnav } from "@/components/evidence/evidence-subnav";
import { useAppContext } from "@/components/shared/use-app-context";
import { Alert } from "@/components/ui/alert";
import { EmptyState } from "@/components/ui/empty-state";
import { LoadingState } from "@/components/ui/loading-state";
import { toUserMessage } from "@/lib/errors/user-message";
import { formatEvidenceStatus } from "@/lib/evidence";
import { sourceYearLabel } from "@/lib/evidence-source-year";
import { useEvidenceWindow } from "@/components/evidence/use-evidence-window";

type Candidate = {
  id: string;
  ma: string;
  ten: string;
  nam_hoc_ten: string;
  nam_bat_dau_nguon: number;
  trang_thai_xac_minh: string;
  da_mang_sang: boolean;
};

type CarryResult = {
  mang_sang: number;
  da_co: number;
  bo_qua: number;
  lien_ket_tieu_chi: number;
  lien_ket_tu_danh_gia: number;
};

export function EvidenceCarryOver() {
  const { activeYear, loading, message, profile, setMessage, supabase, years } = useAppContext();
  const [targetYearId, setTargetYearId] = useState("");
  const [candidates, setCandidates] = useState<Candidate[]>([]);
  const [selected, setSelected] = useState<string[]>([]);
  const [working, setWorking] = useState(false);
  const [loadingData, setLoadingData] = useState(false);
  const [result, setResult] = useState<CarryResult | null>(null);

  const effectiveYearId = targetYearId || activeYear?.id || "";
  const evidenceWindow = useEvidenceWindow(supabase, years.find((year) => year.id === effectiveYearId)?.ten);
  const pending = useMemo(() => candidates.filter((item) => !item.da_mang_sang), [candidates]);

  const load = useCallback(async () => {
    if (!supabase || !profile || !effectiveYearId) return;

    setLoadingData(true);
    setMessage("");
    setResult(null);

    const { data, error } = await supabase.rpc("fn_danh_sach_minh_chung_co_the_mang_sang", {
      p_nam_hoc_dich_id: effectiveYearId,
    });

    if (error) {
      setMessage(toUserMessage(error, "Không tải được danh sách minh chứng có thể mang sang."));
      setCandidates([]);
    } else {
      const rows = (data ?? []) as Candidate[];
      setCandidates(rows);
      setSelected(rows.filter((row) => !row.da_mang_sang).map((row) => row.id));
    }

    setLoadingData(false);
  }, [effectiveYearId, profile, setMessage, supabase]);

  useEffect(() => {
    const timer = window.setTimeout(() => void load(), 0);
    return () => window.clearTimeout(timer);
  }, [load]);

  function toggle(id: string) {
    setSelected((current) => (current.includes(id) ? current.filter((item) => item !== id) : [...current, id]));
  }

  async function carryOver() {
    if (!supabase || selected.length === 0) return;

    setWorking(true);
    setMessage("");

    const { data, error } = await supabase.rpc("fn_mang_minh_chung_sang_nam_hoc", {
      p_minh_chung_ids: selected,
      p_nam_hoc_dich_id: effectiveYearId,
    });

    setWorking(false);

    if (error) {
      setMessage(toUserMessage(error, "Không mang được minh chứng sang năm học mới."));
      return;
    }

    setResult(data as CarryResult);
    await load();
  }

  if (loading) return <LoadingState label="Đang tải…" />;

  if (!profile || !activeYear) {
    return (
      <EmptyState
        title="Chưa có năm học đang hoạt động"
        description="Hãy thiết lập đơn vị và năm học trước khi mang minh chứng sang năm học mới."
      />
    );
  }

  return (
    <div className="grid gap-6">
      <EvidenceSubnav active="carry" />

      {message ? <Alert tone="warning">{message}</Alert> : null}

      {result ? (
        <Alert tone="success">
          Đã mang sang {result.mang_sang} minh chứng
          {result.da_co > 0 ? `, ${result.da_co} minh chứng đã có từ trước` : ""}
          {result.bo_qua > 0 ? `, ${result.bo_qua} minh chứng bỏ qua vì tiêu chí không có ở năm học này` : ""}. Đã gắn{" "}
          {result.lien_ket_tieu_chi} liên kết tiêu chí và {result.lien_ket_tu_danh_gia} liên kết vào bản tự đánh giá kế
          thừa.
        </Alert>
      ) : null}

      <section className="surface-card grid gap-3 p-5">
        <label className="text-sm font-medium">
          Năm học đích
          <select
            className="form-control mt-2"
            value={effectiveYearId}
            onChange={(event) => setTargetYearId(event.target.value)}
          >
            {years.map((year) => (
              <option key={year.id} value={year.id}>
                {year.ten}
                {year.trang_thai === "dang_hoat_dong" ? " (đang hoạt động)" : ""}
              </option>
            ))}
          </select>
        </label>
        <p className="max-w-[80ch] text-sm leading-6 text-[var(--color-graphite)]/72">
          Mang minh chứng của các năm học trước sang năm học này mà không phải tải lại tệp. Bản mới dùng chung tệp gốc
          (cùng SHA-256), giữ nguyên mã MC, nhãn năm học và trạng thái xác minh, được gắn các tiêu chí cùng mã của năm học này.
          Nhiều năm học cùng một mã thì được gộp thành một minh chứng gồm nhiều tệp.
          Chỉ minh chứng trong năm học đích và 3 năm học liền kề được liệt kê; minh chứng bị từ chối không được mang sang.
        </p>
      </section>

      {evidenceWindow.loaded && evidenceWindow.windowYears === 0 ? (
        <Alert tone="info">
          Từ năm học này minh chứng chỉ được tính theo năm học hiện tại nên không mang minh chứng của năm học khác sang.
          {evidenceWindow.note ? ` ${evidenceWindow.note}` : ""}
        </Alert>
      ) : loadingData ? (
        <LoadingState label="Đang tải danh sách…" />
      ) : candidates.length === 0 ? (
        <EmptyState
          title="Không có minh chứng để mang sang"
          description="Không có minh chứng của năm học khác nằm trong cửa sổ 3 năm của năm học đích."
        />
      ) : (
        <section className="surface-card overflow-hidden">
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[var(--color-border)] px-5 py-4">
            <div>
              <h2 className="text-lg font-semibold text-[var(--color-ink-navy)]">Minh chứng có thể mang sang</h2>
              <p className="mt-1 text-sm text-[var(--color-graphite)]/70">
                {pending.length} chưa mang sang, {candidates.length - pending.length} đã mang sang.
              </p>
            </div>
            <div className="flex flex-wrap gap-2">
              <button
                className="button-secondary"
                type="button"
                onClick={() => setSelected(selected.length === pending.length ? [] : pending.map((item) => item.id))}
              >
                {selected.length === pending.length ? "Bỏ chọn tất cả" : "Chọn tất cả"}
              </button>
              <button
                className="button-primary"
                disabled={working || selected.length === 0}
                type="button"
                onClick={() => void carryOver()}
              >
                {working ? "Đang mang sang…" : `Mang sang ${selected.length} minh chứng`}
              </button>
            </div>
          </div>
          <div className="overflow-x-auto" data-lenis-prevent>
            <table className="admin-table">
              <thead>
                <tr>
                  <th scope="col">
                    <span className="sr-only">Chọn</span>
                  </th>
                  <th scope="col">Mã</th>
                  <th scope="col">Tên minh chứng</th>
                  <th scope="col">Năm học của minh chứng</th>
                  <th scope="col">Đang lưu ở năm học</th>
                  <th scope="col">Xác minh</th>
                  <th scope="col">Tình trạng</th>
                </tr>
              </thead>
              <tbody>
                {candidates.map((item) => (
                  <tr key={item.id}>
                    <td>
                      <input
                        aria-label={`Chọn ${item.ma}`}
                        checked={selected.includes(item.id)}
                        disabled={item.da_mang_sang}
                        type="checkbox"
                        onChange={() => toggle(item.id)}
                      />
                    </td>
                    <td>{item.ma}</td>
                    <td>{item.ten}</td>
                    <td>{sourceYearLabel(item.nam_bat_dau_nguon)}</td>
                    <td>{item.nam_hoc_ten}</td>
                    <td>{formatEvidenceStatus(item.trang_thai_xac_minh)}</td>
                    <td>{item.da_mang_sang ? "Đã mang sang" : "Chưa mang sang"}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      )}
    </div>
  );
}
