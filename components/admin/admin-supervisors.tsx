"use client";

import { type FormEvent, useCallback, useEffect, useMemo, useState } from "react";
import { Alert } from "@/components/ui/alert";
import { ConfirmDialog } from "@/components/ui/confirm-dialog";
import { EmptyState } from "@/components/ui/empty-state";
import { LoadingState } from "@/components/ui/loading-state";
import { DEFAULT_PAGE_SIZE, Pagination } from "@/components/ui/pagination";
import { StatusBadge } from "@/components/ui/status-badge";
import { toUserMessage } from "@/lib/errors/user-message";
import { provinces } from "@/lib/localities/provinces";
import { createBrowserSupabaseClient } from "@/lib/supabase/client";
import { supervisorRoleLabels, type SupervisorRole } from "@/lib/supervision/types";

type SupervisorRow = {
  auth_user_id: string;
  email: string;
  ho_ten: string;
  vai_tro: SupervisorRole;
  tinh_thanh: string;
  xa_phuong: string | null;
  trang_thai: "active" | "inactive";
  valid_until: string | null;
  total_count: number;
};

type AccountCandidate = {
  auth_user_id: string;
  nguoi_dung_id: string | null;
  email: string;
  ho_ten: string;
  email_da_xac_thuc: boolean;
};

type WardRow = { id: string; ten: string };

export function AdminSupervisors() {
  const supabase = useMemo(() => createBrowserSupabaseClient(), []);
  const [rows, setRows] = useState<SupervisorRow[]>([]);
  const [page, setPage] = useState(1);
  const [total, setTotal] = useState(0);
  const [loading, setLoading] = useState(true);
  const [working, setWorking] = useState(false);
  const [message, setMessage] = useState("");
  const [tone, setTone] = useState<"success" | "warning">("warning");
  const [revoking, setRevoking] = useState<SupervisorRow | null>(null);

  const [keyword, setKeyword] = useState("");
  const [candidates, setCandidates] = useState<AccountCandidate[]>([]);
  const [searched, setSearched] = useState(false);
  const [selectedId, setSelectedId] = useState("");
  const [role, setRole] = useState<SupervisorRole>("PROVINCE_OFFICER");
  const [province, setProvince] = useState("");
  const [wards, setWards] = useState<WardRow[]>([]);
  const [wardId, setWardId] = useState("");
  const [newWard, setNewWard] = useState("");
  const [validUntil, setValidUntil] = useState("");

  const loadRows = useCallback(async () => {
    setLoading(true);

    const { data, error } = await supabase.rpc("fn_admin_danh_sach_tai_khoan_giam_sat", {
      p_limit: DEFAULT_PAGE_SIZE,
      p_offset: (page - 1) * DEFAULT_PAGE_SIZE,
    });

    if (error) {
      setTone("warning");
      setMessage(toUserMessage(error, "Không tải được danh sách tài khoản giám sát."));
      setLoading(false);
      return;
    }

    const next = (data ?? []) as SupervisorRow[];
    setRows(next);
    setTotal(next[0]?.total_count ?? 0);
    setLoading(false);
  }, [page, supabase]);

  useEffect(() => {
    const timer = window.setTimeout(() => void loadRows(), 0);
    return () => window.clearTimeout(timer);
  }, [loadRows]);

  useEffect(() => {
    if (!province || role !== "COMMUNE_OFFICER") return;

    let active = true;

    async function loadWards() {
      const { data } = await supabase.rpc("fn_admin_danh_sach_xa_phuong", { p_tinh_thanh: province });
      if (active) setWards((data ?? []) as WardRow[]);
    }

    void loadWards();
    return () => {
      active = false;
    };
  }, [province, role, supabase]);

  async function searchAccounts(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setMessage("");

    if (keyword.trim().length < 3) {
      setTone("warning");
      setMessage("Nhập ít nhất 3 ký tự của email để tìm tài khoản.");
      return;
    }

    const { data, error } = await supabase.rpc("fn_admin_danh_sach_tai_khoan", {
      p_email_da_xac_thuc: true,
      p_limit: 10,
      p_offset: 0,
      p_tu_khoa: keyword.trim(),
    });

    if (error) {
      setTone("warning");
      setMessage(toUserMessage(error, "Không tìm được tài khoản."));
      return;
    }

    setCandidates(((data ?? []) as AccountCandidate[]).filter((account) => !account.nguoi_dung_id));
    setSelectedId("");
    setSearched(true);
  }

  async function grant(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setMessage("");

    if (!selectedId || !province) {
      setTone("warning");
      setMessage("Hãy chọn tài khoản và tỉnh/thành phố.");
      return;
    }

    setWorking(true);
    let resolvedWardId: string | null = null;

    if (role === "COMMUNE_OFFICER") {
      if (wardId === "__moi__") {
        const created = await supabase.rpc("fn_admin_luu_xa_phuong", {
          p_ten: newWard,
          p_tinh_thanh: province,
        });

        if (created.error) {
          setTone("warning");
          setMessage(toUserMessage(created.error, "Không lưu được xã/phường/đặc khu."));
          setWorking(false);
          return;
        }

        resolvedWardId = created.data as string;
      } else {
        resolvedWardId = wardId || null;
      }

      if (!resolvedWardId) {
        setTone("warning");
        setMessage("Tài khoản cấp xã phải gắn với đúng một xã/phường/đặc khu.");
        setWorking(false);
        return;
      }
    }

    const { error } = await supabase.rpc("fn_admin_cap_tai_khoan_giam_sat", {
      p_auth_user_id: selectedId,
      p_tinh_thanh: province,
      p_valid_until: validUntil || null,
      p_vai_tro: role,
      p_xa_phuong_id: resolvedWardId,
    });

    setWorking(false);

    if (error) {
      setTone("warning");
      setMessage(toUserMessage(error, "Không cấp được quyền giám sát."));
      return;
    }

    setTone("success");
    setMessage("Đã cấp quyền giám sát. Tài khoản chỉ có quyền xem trong phạm vi được gán.");
    setCandidates([]);
    setSelectedId("");
    setKeyword("");
    setSearched(false);
    setNewWard("");
    setWardId("");
    await loadRows();
  }

  async function revoke() {
    if (!revoking) return;

    setWorking(true);
    const { error } = await supabase.rpc("fn_admin_thu_hoi_tai_khoan_giam_sat", {
      p_auth_user_id: revoking.auth_user_id,
    });
    setWorking(false);
    setRevoking(null);

    if (error) {
      setTone("warning");
      setMessage(toUserMessage(error, "Không thu hồi được quyền giám sát."));
      return;
    }

    setTone("success");
    setMessage("Đã thu hồi quyền giám sát.");
    await loadRows();
  }

  return (
    <>
      {message ? <Alert tone={tone}>{message}</Alert> : null}

      <section className="admin-table-shell grid gap-5 p-5">
        <div>
          <h2 className="text-base font-semibold text-[var(--color-ink-navy)]">Cấp quyền giám sát</h2>
          <p className="mt-1 text-sm text-[var(--color-graphite)]/72">
            Người được cấp quyền cần đăng ký tài khoản và xác thực email trước, nhưng không chọn trường. Tài khoản đã thuộc một trường không thể làm tài khoản giám sát.
          </p>
        </div>

        <form className="flex flex-wrap items-end gap-3" onSubmit={searchAccounts}>
          <label className="text-sm font-medium">
            Email tài khoản
            <input
              className="form-control mt-2"
              placeholder="Nhập một phần email"
              value={keyword}
              onChange={(event) => setKeyword(event.target.value)}
            />
          </label>
          <button className="button-secondary" type="submit">
            Tìm tài khoản
          </button>
        </form>

        {searched ? (
          candidates.length === 0 ? (
            <Alert tone="info">
              Không có tài khoản đã xác thực email và chưa thuộc trường nào khớp với từ khóa này.
            </Alert>
          ) : (
            <form className="grid gap-4" onSubmit={grant}>
              <div className="grid gap-4 md:grid-cols-2">
                <label className="text-sm font-medium">
                  Tài khoản
                  <select className="form-control mt-2" value={selectedId} onChange={(event) => setSelectedId(event.target.value)}>
                    <option value="">Chọn tài khoản</option>
                    {candidates.map((account) => (
                      <option key={account.auth_user_id} value={account.auth_user_id}>
                        {account.ho_ten ? `${account.ho_ten} – ` : ""}
                        {account.email}
                      </option>
                    ))}
                  </select>
                </label>
                <label className="text-sm font-medium">
                  Cấp giám sát
                  <select
                    className="form-control mt-2"
                    value={role}
                    onChange={(event) => setRole(event.target.value as SupervisorRole)}
                  >
                    <option value="PROVINCE_OFFICER">{supervisorRoleLabels.PROVINCE_OFFICER}</option>
                    <option value="COMMUNE_OFFICER">{supervisorRoleLabels.COMMUNE_OFFICER}</option>
                  </select>
                </label>
                <label className="text-sm font-medium">
                  Tỉnh/thành phố
                  <select
                    className="form-control mt-2"
                    value={province}
                    onChange={(event) => {
                      setProvince(event.target.value);
                      setWardId("");
                    }}
                  >
                    <option value="">Chọn tỉnh/thành phố</option>
                    {provinces.map((item) => (
                      <option key={item.code} value={item.name}>
                        {item.name}
                      </option>
                    ))}
                  </select>
                </label>
                {role === "COMMUNE_OFFICER" ? (
                  <label className="text-sm font-medium">
                    Xã/phường/đặc khu phụ trách
                    <select className="form-control mt-2" value={wardId} onChange={(event) => setWardId(event.target.value)}>
                      <option value="">Chọn xã/phường/đặc khu</option>
                      {wards.map((ward) => (
                        <option key={ward.id} value={ward.id}>
                          {ward.ten}
                        </option>
                      ))}
                      <option value="__moi__">Thêm mới…</option>
                    </select>
                  </label>
                ) : null}
                {role === "COMMUNE_OFFICER" && wardId === "__moi__" ? (
                  <label className="text-sm font-medium">
                    Tên xã/phường/đặc khu mới
                    <input className="form-control mt-2" value={newWard} onChange={(event) => setNewWard(event.target.value)} />
                  </label>
                ) : null}
                <label className="text-sm font-medium">
                  Hết hạn (không bắt buộc)
                  <input className="form-control mt-2" type="date" value={validUntil} onChange={(event) => setValidUntil(event.target.value)} />
                </label>
              </div>
              <div>
                <button className="button-primary" disabled={working} type="submit">
                  {working ? "Đang cấp quyền…" : "Cấp quyền giám sát"}
                </button>
              </div>
            </form>
          )
        ) : null}
      </section>

      <section className="admin-table-shell">
        <div className="admin-table-header">
          <div>
            <h2>Tài khoản giám sát</h2>
            <p>{total.toLocaleString("vi-VN")} tài khoản</p>
          </div>
        </div>

        {loading ? (
          <div className="p-5">
            <LoadingState label="Đang tải tài khoản giám sát…" />
          </div>
        ) : rows.length === 0 ? (
          <div className="p-5">
            <EmptyState
              title="Chưa có tài khoản giám sát"
              description="Cấp quyền cho tài khoản Sở GDĐT hoặc cán bộ xã/phường ở phần trên."
            />
          </div>
        ) : (
          <div className="admin-table-scroll" data-lenis-prevent>
            <table className="admin-table">
              <thead>
                <tr>
                  <th scope="col">Tài khoản</th>
                  <th scope="col">Cấp</th>
                  <th scope="col">Phạm vi</th>
                  <th scope="col">Trạng thái</th>
                  <th scope="col">
                    <span className="sr-only">Thao tác</span>
                  </th>
                </tr>
              </thead>
              <tbody>
                {rows.map((row) => (
                  <tr key={row.auth_user_id}>
                    <td>
                      <p className="admin-cell-title">{row.ho_ten}</p>
                      <p className="admin-cell-meta">{row.email}</p>
                    </td>
                    <td>{supervisorRoleLabels[row.vai_tro]}</td>
                    <td>
                      {row.xa_phuong ? `${row.xa_phuong}, ` : ""}
                      {row.tinh_thanh}
                    </td>
                    <td>
                      <StatusBadge tone={row.trang_thai === "active" ? "success" : "default"}>
                        {row.trang_thai === "active" ? "Đang hoạt động" : "Đã thu hồi"}
                      </StatusBadge>
                      {row.valid_until ? (
                        <p className="admin-cell-meta">Hết hạn {new Date(row.valid_until).toLocaleDateString("vi-VN")}</p>
                      ) : null}
                    </td>
                    <td>
                      {row.trang_thai === "active" ? (
                        <button
                          className="button-secondary button-warning min-h-9 px-4 py-2 text-xs"
                          type="button"
                          onClick={() => setRevoking(row)}
                        >
                          Thu hồi
                        </button>
                      ) : null}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}

        <Pagination disabled={loading} page={page} total={total} onPageChange={setPage} />
      </section>

      <ConfirmDialog
        confirmLabel="Thu hồi quyền"
        description={
          revoking
            ? `Tài khoản ${revoking.email} sẽ không còn xem được dữ liệu của các trường trong phạm vi.`
            : ""
        }
        isOpen={Boolean(revoking)}
        isWorking={working}
        title="Thu hồi quyền giám sát?"
        tone="warning"
        onCancel={() => setRevoking(null)}
        onConfirm={() => void revoke()}
      />
    </>
  );
}
