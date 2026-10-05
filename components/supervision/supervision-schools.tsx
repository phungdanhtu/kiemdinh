"use client";

import Link from "next/link";
import { useCallback, useDeferredValue, useEffect, useMemo, useState } from "react";
import { useSupervisor } from "@/components/supervision/supervision-shell";
import { Alert } from "@/components/ui/alert";
import { EmptyState } from "@/components/ui/empty-state";
import { LoadingState } from "@/components/ui/loading-state";
import { DEFAULT_PAGE_SIZE, Pagination } from "@/components/ui/pagination";
import { toUserMessage } from "@/lib/errors/user-message";
import { createBrowserSupabaseClient } from "@/lib/supabase/client";
import { formatLevels, levelLabels } from "@/lib/supervision/types";

type SchoolRow = {
  co_so_id: string;
  ten: string;
  ma_truong: string | null;
  loai_hinh: string;
  cap_hoc: string[];
  xa_phuong: string | null;
  nam_hoc_ten: string | null;
  so_tu_danh_gia: number;
  so_tu_danh_gia_da_duyet: number;
  so_dat_muc_1: number;
  so_dat_muc_2: number;
  so_minh_chung: number;
  so_minh_chung_da_xac_minh: number;
  so_bao_cao_da_phe_duyet: number;
  total_count: number;
};

type WardOption = { id: string; ten: string };

const levelOptions = ["mam_non", "tieu_hoc", "thcs", "thpt", "gdtx"] as const;

export function SupervisionSchools() {
  const supervisor = useSupervisor();
  const supabase = useMemo(() => createBrowserSupabaseClient(), []);
  const [rows, setRows] = useState<SchoolRow[]>([]);
  const [wards, setWards] = useState<WardOption[]>([]);
  const [keyword, setKeyword] = useState("");
  const [wardId, setWardId] = useState("");
  const [level, setLevel] = useState("");
  const [page, setPage] = useState(1);
  const [total, setTotal] = useState(0);
  const [loading, setLoading] = useState(true);
  const [message, setMessage] = useState("");
  const deferredKeyword = useDeferredValue(keyword.trim());
  const isProvince = supervisor.vai_tro === "PROVINCE_OFFICER";

  const loadSchools = useCallback(async () => {
    setLoading(true);
    setMessage("");

    const { data, error } = await supabase.rpc("fn_giam_sat_danh_sach_co_so", {
      p_cap_hoc: level || null,
      p_limit: DEFAULT_PAGE_SIZE,
      p_offset: (page - 1) * DEFAULT_PAGE_SIZE,
      p_tu_khoa: deferredKeyword || null,
      p_xa_phuong_id: wardId || null,
    });

    if (error) {
      setMessage(toUserMessage(error, "Không tải được danh sách trường."));
      setLoading(false);
      return;
    }

    const nextRows = (data ?? []) as SchoolRow[];
    setRows(nextRows);
    setTotal(nextRows[0]?.total_count ?? 0);
    setLoading(false);
  }, [deferredKeyword, level, page, supabase, wardId]);

  useEffect(() => {
    const timer = window.setTimeout(() => void loadSchools(), 0);
    return () => window.clearTimeout(timer);
  }, [loadSchools]);

  useEffect(() => {
    let active = true;

    async function loadWards() {
      const { data } = await supabase.rpc("fn_giam_sat_danh_sach_xa_phuong");
      if (active) setWards((data ?? []) as WardOption[]);
    }

    void loadWards();
    return () => {
      active = false;
    };
  }, [supabase]);

  return (
    <>
      {message ? <Alert tone="warning">{message}</Alert> : null}

      <section className="admin-toolbar" aria-label="Bộ lọc trường">
        <label>
          Tìm theo tên hoặc mã trường
          <input
            className="form-control"
            placeholder="Nhập từ khóa"
            value={keyword}
            onChange={(event) => {
              setPage(1);
              setKeyword(event.target.value);
            }}
          />
        </label>
        {isProvince ? (
          <label>
            Xã/phường/đặc khu
            <select
              className="form-control"
              value={wardId}
              onChange={(event) => {
                setPage(1);
                setWardId(event.target.value);
              }}
            >
              <option value="">Tất cả</option>
              {wards.map((ward) => (
                <option key={ward.id} value={ward.id}>
                  {ward.ten}
                </option>
              ))}
            </select>
          </label>
        ) : null}
        <label>
          Cấp học
          <select
            className="form-control"
            value={level}
            onChange={(event) => {
              setPage(1);
              setLevel(event.target.value);
            }}
          >
            <option value="">Tất cả</option>
            {levelOptions.map((value) => (
              <option key={value} value={value}>
                {levelLabels[value]}
              </option>
            ))}
          </select>
        </label>
      </section>

      <section className="admin-table-shell">
        <div className="admin-table-header">
          <div>
            <h2>Trường trong phạm vi phụ trách</h2>
            <p>{total.toLocaleString("vi-VN")} trường phù hợp với bộ lọc</p>
          </div>
        </div>

        {loading ? (
          <div className="p-5">
            <LoadingState label="Đang tải danh sách trường…" />
          </div>
        ) : rows.length === 0 ? (
          <div className="p-5">
            <EmptyState
              title="Không có trường phù hợp"
              description="Hãy thay đổi từ khóa hoặc bộ lọc. Nếu danh sách trống hoàn toàn, trường có thể chưa được gắn đúng tỉnh hoặc xã/phường."
            />
          </div>
        ) : (
          <div className="admin-table-scroll" data-lenis-prevent>
            <table className="admin-table">
              <thead>
                <tr>
                  <th scope="col">Trường</th>
                  <th scope="col">Cấp học</th>
                  <th scope="col">Năm học</th>
                  <th scope="col">Tự đánh giá</th>
                  <th scope="col">Minh chứng</th>
                  <th scope="col">Báo cáo phê duyệt</th>
                  <th scope="col">
                    <span className="sr-only">Xem</span>
                  </th>
                </tr>
              </thead>
              <tbody>
                {rows.map((school) => (
                  <tr key={school.co_so_id}>
                    <td>
                      <p className="admin-cell-title">{school.ten}</p>
                      <p className="admin-cell-meta">
                        {school.ma_truong || "Chưa có mã trường"}
                        {school.xa_phuong ? ` · ${school.xa_phuong}` : ""}
                      </p>
                    </td>
                    <td>{formatLevels(school.cap_hoc) || "Chưa xác định"}</td>
                    <td>{school.nam_hoc_ten || "Chưa có năm học hoạt động"}</td>
                    <td>
                      <p>{school.so_tu_danh_gia_da_duyet}/{school.so_tu_danh_gia} đã duyệt</p>
                      <p className="admin-cell-meta">
                        Mức 1: {school.so_dat_muc_1} · Mức 2: {school.so_dat_muc_2}
                      </p>
                    </td>
                    <td>
                      <p>{school.so_minh_chung.toLocaleString("vi-VN")} minh chứng</p>
                      <p className="admin-cell-meta">
                        {school.so_minh_chung_da_xac_minh.toLocaleString("vi-VN")} đã xác minh
                      </p>
                    </td>
                    <td>{school.so_bao_cao_da_phe_duyet}</td>
                    <td>
                      <Link className="button-secondary min-h-9 px-4 py-2 text-xs" href={`/giam-sat/co-so/${school.co_so_id}`}>
                        Xem chi tiết
                      </Link>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}

        <Pagination disabled={loading} page={page} total={total} onPageChange={setPage} />
      </section>
    </>
  );
}
