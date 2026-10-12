"use client";

import Link from "next/link";
import { useCallback, useEffect, useMemo, useState } from "react";
import { Alert } from "@/components/ui/alert";
import { EmptyState } from "@/components/ui/empty-state";
import { LoadingState } from "@/components/ui/loading-state";
import { DEFAULT_PAGE_SIZE, Pagination } from "@/components/ui/pagination";
import { StatusBadge } from "@/components/ui/status-badge";
import { CoverageTable } from "@/components/evidence/coverage-table";
import { buildCoverage, type CoverageRow } from "@/lib/evidence-coverage";
import { sourceYearLabel, sourceYearOptions } from "@/lib/evidence-source-year";
import { useEvidenceWindow } from "@/components/evidence/use-evidence-window";
import { toUserMessage } from "@/lib/errors/user-message";
import { createBrowserSupabaseClient } from "@/lib/supabase/client";
import {
  assessmentStatusLabels,
  formatLevels,
  levelLabels,
  reportTypeLabels,
  verificationLabels,
} from "@/lib/supervision/types";

type SchoolInfo = {
  co_so_id: string;
  ten: string;
  ma_truong: string | null;
  loai_hinh: string;
  cap_hoc: string[];
  dia_chi: string | null;
  xa_phuong: string | null;
  tinh_thanh: string | null;
};

type YearRow = { id: string; ten: string; trang_thai: string };

type AssessmentRow = {
  tieu_chi_id: string;
  ma_tieu_chi: string;
  ten_tieu_chi: string;
  la_bat_buoc: boolean;
  cap_hoc: string;
  muc_dat: number;
  trang_thai: string;
  mo_ta_muc_1: string | null;
  mo_ta_muc_2: string | null;
  so_minh_chung: number;
};

type EvidenceRow = {
  id: string;
  ma: string;
  ten: string;
  loai_tep: string | null;
  trang_thai_xac_minh: string;
  ngay_ban_hanh: string | null;
  ngay_het_gia_tri: string | null;
  kich_thuoc: number | null;
  co_tep: boolean;
  co_lien_ket: boolean;
  nam_bat_dau_nguon: number | null;
  total_count: number;
};

type ReportRow = {
  id: string;
  loai_bao_cao: string;
  version: number;
  trang_thai: string;
  ngay_phe_duyet: string | null;
  co_tep: boolean;
};

type Tab = "assessment" | "evidence" | "coverage" | "reports";

function formatBytes(value: number | null) {
  if (!value) return "—";
  if (value < 1024 * 1024) return `${Math.max(1, Math.round(value / 1024))} KB`;
  return `${(value / (1024 * 1024)).toFixed(1)} MB`;
}

function formatDate(value: string | null) {
  return value ? new Date(value).toLocaleDateString("vi-VN") : "—";
}

export function SupervisionSchoolDetail({ coSoId }: { coSoId: string }) {
  const supabase = useMemo(() => createBrowserSupabaseClient(), []);
  const [school, setSchool] = useState<SchoolInfo | null>(null);
  const [years, setYears] = useState<YearRow[]>([]);
  const [yearId, setYearId] = useState("");
  const [tab, setTab] = useState<Tab>("assessment");
  const [loading, setLoading] = useState(true);
  const [message, setMessage] = useState("");

  const [assessments, setAssessments] = useState<AssessmentRow[]>([]);
  const [evidence, setEvidence] = useState<EvidenceRow[]>([]);
  const [evidencePage, setEvidencePage] = useState(1);
  const [evidenceTotal, setEvidenceTotal] = useState(0);
  const [reports, setReports] = useState<ReportRow[]>([]);
  const [coverageRows, setCoverageRows] = useState<CoverageRow[]>([]);
  const [sourceYearFilter, setSourceYearFilter] = useState("");
  const evidenceWindow = useEvidenceWindow(supabase, years.find((year) => year.id === yearId)?.ten);
  const [tabLoading, setTabLoading] = useState(false);
  const [openingId, setOpeningId] = useState<string | null>(null);

  useEffect(() => {
    let active = true;

    async function loadSchool() {
      const [schoolResult, yearResult] = await Promise.all([
        supabase.rpc("fn_giam_sat_chi_tiet_co_so", { p_co_so_id: coSoId }),
        supabase.rpc("fn_giam_sat_danh_sach_nam_hoc", { p_co_so_id: coSoId }),
      ]);

      if (!active) return;

      if (schoolResult.error || yearResult.error) {
        setMessage(
          toUserMessage(schoolResult.error ?? yearResult.error, "Không tải được thông tin trường."),
        );
        setLoading(false);
        return;
      }

      const schoolRow = (Array.isArray(schoolResult.data) ? schoolResult.data[0] : schoolResult.data) as SchoolInfo | undefined;
      const yearRows = (yearResult.data ?? []) as YearRow[];
      setSchool(schoolRow ?? null);
      setYears(yearRows);
      setYearId(yearRows.find((year) => year.trang_thai === "dang_hoat_dong")?.id ?? yearRows[0]?.id ?? "");
      setLoading(false);
    }

    void loadSchool();
    return () => {
      active = false;
    };
  }, [coSoId, supabase]);

  const loadTab = useCallback(async () => {
    if (!yearId) return;

    setTabLoading(true);
    setMessage("");

    if (tab === "assessment") {
      const { data, error } = await supabase.rpc("fn_giam_sat_tu_danh_gia", {
        p_co_so_id: coSoId,
        p_nam_hoc_id: yearId,
      });
      if (error) setMessage(toUserMessage(error, "Không tải được dữ liệu tự đánh giá."));
      else setAssessments((data ?? []) as AssessmentRow[]);
    } else if (tab === "evidence") {
      const { data, error } = await supabase.rpc("fn_giam_sat_danh_sach_minh_chung", {
        p_co_so_id: coSoId,
        p_limit: DEFAULT_PAGE_SIZE,
        p_nam_bat_dau_nguon: sourceYearFilter ? Number(sourceYearFilter) : null,
        p_nam_hoc_id: yearId,
        p_offset: (evidencePage - 1) * DEFAULT_PAGE_SIZE,
      });
      if (error) {
        setMessage(toUserMessage(error, "Không tải được danh sách minh chứng."));
      } else {
        const rows = (data ?? []) as EvidenceRow[];
        setEvidence(rows);
        setEvidenceTotal(rows[0]?.total_count ?? 0);
      }
    } else if (tab === "coverage") {
      const { data, error } = await supabase.rpc("fn_giam_sat_do_phu_minh_chung", {
        p_co_so_id: coSoId,
        p_nam_hoc_id: yearId,
      });
      if (error) setMessage(toUserMessage(error, "Không tải được độ phủ minh chứng."));
      else setCoverageRows((data ?? []) as CoverageRow[]);
    } else {
      const { data, error } = await supabase.rpc("fn_giam_sat_danh_sach_bao_cao", {
        p_co_so_id: coSoId,
        p_nam_hoc_id: yearId,
      });
      if (error) setMessage(toUserMessage(error, "Không tải được danh sách báo cáo."));
      else setReports((data ?? []) as ReportRow[]);
    }

    setTabLoading(false);
  }, [coSoId, evidencePage, sourceYearFilter, supabase, tab, yearId]);

  useEffect(() => {
    const timer = window.setTimeout(() => void loadTab(), 0);
    return () => window.clearTimeout(timer);
  }, [loadTab]);

  async function openEvidence(row: EvidenceRow) {
    if (!row.co_tep && !row.co_lien_ket) return;

    setOpeningId(row.id);
    setMessage("");

    try {
      const { data: sessionData } = await supabase.auth.getSession();
      const accessToken = sessionData.session?.access_token;
      if (!accessToken) throw new Error("Phiên đăng nhập đã hết hạn. Vui lòng đăng nhập lại.");

      const response = await fetch(`/api/minh-chung/${row.id}/signed-url?scope=giam-sat`, {
        method: "POST",
        headers: { Authorization: `Bearer ${accessToken}` },
      });
      const payload = (await response.json()) as {
        error?: string;
        externalUrl?: string;
        message?: string;
        signedUrl?: string;
      };
      const targetUrl = payload.signedUrl ?? payload.externalUrl;

      if (!response.ok || !targetUrl) {
        throw new Error(payload.message ?? payload.error ?? "Không mở được minh chứng.");
      }

      window.open(targetUrl, "_blank", "noopener,noreferrer");
    } catch (error) {
      setMessage(toUserMessage(error, "Không mở được minh chứng."));
    } finally {
      setOpeningId(null);
    }
  }

  async function openReport(row: ReportRow) {
    setOpeningId(row.id);
    setMessage("");

    const { data, error } = await supabase.rpc("fn_giam_sat_mo_bao_cao", { p_bao_cao_id: row.id });
    const target = (Array.isArray(data) ? data[0] : data) as { storage_path: string | null } | undefined;

    if (error || !target?.storage_path) {
      setMessage(toUserMessage(error, "Báo cáo này chưa có tệp lưu trữ để tải xuống."));
      setOpeningId(null);
      return;
    }

    const signed = await supabase.storage.from("reports").createSignedUrl(target.storage_path, 60);
    setOpeningId(null);

    if (signed.error || !signed.data?.signedUrl) {
      setMessage(toUserMessage(signed.error, "Không tạo được liên kết tải báo cáo."));
      return;
    }

    window.open(signed.data.signedUrl, "_blank", "noopener,noreferrer");
  }

  if (loading) return <LoadingState label="Đang tải thông tin trường…" />;

  if (!school) {
    return (
      <div className="grid gap-4">
        {message ? <Alert tone="warning">{message}</Alert> : null}
        <EmptyState
          title="Không xem được trường này"
          description="Trường không tồn tại hoặc nằm ngoài phạm vi phụ trách của tài khoản."
          action={
            <Link className="button-secondary" href="/giam-sat">
              Quay lại danh sách
            </Link>
          }
        />
      </div>
    );
  }

  const tabs: Array<{ key: Tab; label: string }> = [
    { key: "assessment", label: "Tự đánh giá" },
    { key: "evidence", label: "Minh chứng" },
    { key: "coverage", label: "Độ phủ theo năm" },
    { key: "reports", label: "Báo cáo đã phê duyệt" },
  ];

  return (
    <>
      <section className="admin-table-shell">
        <div className="admin-table-header">
          <div>
            <h2>{school.ten}</h2>
            <p>
              {school.ma_truong || "Chưa có mã trường"} · {formatLevels(school.cap_hoc)}
              {school.xa_phuong ? ` · ${school.xa_phuong}` : ""}
              {school.tinh_thanh ? `, ${school.tinh_thanh}` : ""}
            </p>
          </div>
          <Link className="button-secondary" href="/giam-sat">
            Quay lại danh sách
          </Link>
        </div>
      </section>

      {message ? <Alert tone="warning">{message}</Alert> : null}

      <section className="admin-toolbar" aria-label="Chọn năm học">
        <label>
          Năm học
          <select
            className="form-control"
            value={yearId}
            onChange={(event) => {
              setEvidencePage(1);
              setYearId(event.target.value);
            }}
          >
            {years.map((year) => (
              <option key={year.id} value={year.id}>
                {year.ten}
                {year.trang_thai === "dang_hoat_dong" ? " (đang hoạt động)" : ""}
              </option>
            ))}
          </select>
        </label>
      </section>

      {tab === "evidence" ? (
        <section className="admin-toolbar" aria-label="Lọc minh chứng theo năm học">
          <label>
            Năm học của minh chứng
            <select
              className="form-control"
              value={sourceYearFilter}
              onChange={(event) => {
                setEvidencePage(1);
                setSourceYearFilter(event.target.value);
              }}
            >
              <option value="">Tất cả</option>
              {sourceYearOptions(years.find((year) => year.id === yearId)?.ten, evidenceWindow.windowYears).map((option) => (
                <option key={option.value} value={option.value}>
                  {option.label}
                </option>
              ))}
            </select>
          </label>
        </section>
      ) : null}

      <nav aria-label="Nội dung giám sát" className="flex flex-wrap gap-2">
        {tabs.map((item) => (
          <button
            aria-pressed={tab === item.key}
            className={tab === item.key ? "button-primary" : "button-secondary"}
            key={item.key}
            type="button"
            onClick={() => setTab(item.key)}
          >
            {item.label}
          </button>
        ))}
      </nav>

      {!yearId ? (
        <EmptyState title="Trường chưa có năm học" description="Chưa có dữ liệu để xem." />
      ) : tabLoading ? (
        <LoadingState label="Đang tải dữ liệu…" />
      ) : tab === "assessment" ? (
        assessments.length === 0 ? (
          <EmptyState
            title="Chưa có dữ liệu tự đánh giá"
            description="Trường chưa nhập tự đánh giá cho năm học này, hoặc chỉ có dữ liệu thử nghiệm không được hiển thị."
          />
        ) : (
          <section className="admin-table-shell">
            <div className="admin-table-scroll" data-lenis-prevent>
              <table className="admin-table">
                <thead>
                  <tr>
                    <th scope="col">Tiêu chí</th>
                    <th scope="col">Cấp học</th>
                    <th scope="col">Mức đạt</th>
                    <th scope="col">Trạng thái</th>
                    <th scope="col">Minh chứng</th>
                    <th scope="col">Mô tả hiện trạng</th>
                  </tr>
                </thead>
                <tbody>
                  {assessments.map((row) => (
                    <tr key={`${row.tieu_chi_id}-${row.cap_hoc}`}>
                      <td>
                        <p className="admin-cell-title">
                          {row.ma_tieu_chi}
                          {row.la_bat_buoc ? " · bắt buộc" : ""}
                        </p>
                        <p className="admin-cell-meta">{row.ten_tieu_chi}</p>
                      </td>
                      <td>{levelLabels[row.cap_hoc] ?? row.cap_hoc}</td>
                      <td>{row.muc_dat === 0 ? "Chưa đạt" : `Mức ${row.muc_dat}`}</td>
                      <td>
                        <StatusBadge tone={row.trang_thai === "da_duyet" ? "success" : "default"}>
                          {assessmentStatusLabels[row.trang_thai] ?? row.trang_thai}
                        </StatusBadge>
                      </td>
                      <td>{row.so_minh_chung}</td>
                      <td>
                        <p className="admin-cell-meta">{row.mo_ta_muc_1 || "Chưa có mô tả Mức 1"}</p>
                        {row.mo_ta_muc_2 ? <p className="admin-cell-meta">{row.mo_ta_muc_2}</p> : null}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </section>
        )
      ) : tab === "coverage" ? (
        <CoverageTable coverage={buildCoverage(coverageRows)} onlyGaps={false} />
      ) : tab === "evidence" ? (
        evidence.length === 0 ? (
          <EmptyState title="Chưa có minh chứng" description="Trường chưa có minh chứng nào cho năm học này." />
        ) : (
          <section className="admin-table-shell">
            <div className="admin-table-scroll" data-lenis-prevent>
              <table className="admin-table">
                <thead>
                  <tr>
                    <th scope="col">Mã</th>
                    <th scope="col">Tên minh chứng</th>
                    <th scope="col">Xác minh</th>
                    <th scope="col">Năm học</th>
                    <th scope="col">Ngày ban hành</th>
                    <th scope="col">Dung lượng</th>
                    <th scope="col">
                      <span className="sr-only">Mở</span>
                    </th>
                  </tr>
                </thead>
                <tbody>
                  {evidence.map((row) => (
                    <tr key={row.id}>
                      <td>{row.ma}</td>
                      <td>
                        <p className="admin-cell-title">{row.ten}</p>
                        <p className="admin-cell-meta">{row.loai_tep || (row.co_lien_ket ? "Liên kết ngoài" : "")}</p>
                      </td>
                      <td>
                        <StatusBadge tone={row.trang_thai_xac_minh === "da_xac_minh" ? "success" : "default"}>
                          {verificationLabels[row.trang_thai_xac_minh] ?? row.trang_thai_xac_minh}
                        </StatusBadge>
                      </td>
                      <td>{row.nam_bat_dau_nguon ? sourceYearLabel(row.nam_bat_dau_nguon) : "—"}</td>
                      <td>{formatDate(row.ngay_ban_hanh)}</td>
                      <td>{formatBytes(row.kich_thuoc)}</td>
                      <td>
                        <button
                          className="button-secondary min-h-9 px-4 py-2 text-xs"
                          disabled={openingId === row.id || (!row.co_tep && !row.co_lien_ket)}
                          type="button"
                          onClick={() => void openEvidence(row)}
                        >
                          {openingId === row.id ? "Đang mở…" : "Xem"}
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <Pagination disabled={tabLoading} page={evidencePage} total={evidenceTotal} onPageChange={setEvidencePage} />
          </section>
        )
      ) : reports.length === 0 ? (
        <EmptyState
          title="Chưa có báo cáo được phê duyệt"
          description="Chỉ báo cáo đã được Hiệu trưởng hoặc Chủ tịch Hội đồng phê duyệt mới hiển thị ở đây."
        />
      ) : (
        <section className="admin-table-shell">
          <div className="admin-table-scroll" data-lenis-prevent>
            <table className="admin-table">
              <thead>
                <tr>
                  <th scope="col">Báo cáo</th>
                  <th scope="col">Phiên bản</th>
                  <th scope="col">Ngày phê duyệt</th>
                  <th scope="col">
                    <span className="sr-only">Tải</span>
                  </th>
                </tr>
              </thead>
              <tbody>
                {reports.map((row) => (
                  <tr key={row.id}>
                    <td>{reportTypeLabels[row.loai_bao_cao] ?? row.loai_bao_cao}</td>
                    <td>{row.version}</td>
                    <td>{formatDate(row.ngay_phe_duyet)}</td>
                    <td>
                      <button
                        className="button-secondary min-h-9 px-4 py-2 text-xs"
                        disabled={openingId === row.id || !row.co_tep}
                        type="button"
                        onClick={() => void openReport(row)}
                      >
                        {openingId === row.id ? "Đang mở…" : "Tải báo cáo"}
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      )}
    </>
  );
}
