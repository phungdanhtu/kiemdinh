"use client";

import { type FormEvent, useCallback, useEffect, useMemo, useState } from "react";
import { Alert } from "@/components/ui/alert";
import { ConfirmDialog } from "@/components/ui/confirm-dialog";
import { EmptyState } from "@/components/ui/empty-state";
import { LoadingState } from "@/components/ui/loading-state";
import { toUserMessage } from "@/lib/errors/user-message";
import { createBrowserSupabaseClient } from "@/lib/supabase/client";

type Rule = {
  id: string;
  tu_nam_bat_dau: number | null;
  den_nam_bat_dau: number | null;
  so_nam_lien_ke: number;
  ghi_chu: string | null;
};

function rangeLabel(rule: Rule) {
  const from = rule.tu_nam_bat_dau ? `${rule.tu_nam_bat_dau}-${rule.tu_nam_bat_dau + 1}` : "mọi năm học trước";
  const to = rule.den_nam_bat_dau ? `${rule.den_nam_bat_dau}-${rule.den_nam_bat_dau + 1}` : "các năm học sau";
  if (rule.tu_nam_bat_dau && !rule.den_nam_bat_dau) return `Từ năm học ${from}`;
  if (!rule.tu_nam_bat_dau && rule.den_nam_bat_dau) return `Đến năm học ${to}`;
  return `${from} đến ${to}`;
}

export function AdminEvidenceWindow() {
  const supabase = useMemo(() => createBrowserSupabaseClient(), []);
  const [rules, setRules] = useState<Rule[]>([]);
  const [loading, setLoading] = useState(true);
  const [working, setWorking] = useState(false);
  const [message, setMessage] = useState("");
  const [tone, setTone] = useState<"success" | "warning">("warning");
  const [editingId, setEditingId] = useState<string | null>(null);
  const [fromYear, setFromYear] = useState("");
  const [toYear, setToYear] = useState("");
  const [windowYears, setWindowYears] = useState("0");
  const [note, setNote] = useState("");
  const [removing, setRemoving] = useState<Rule | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    const { data, error } = await supabase.rpc("fn_admin_danh_sach_quy_dinh_cua_so_minh_chung");

    if (error) {
      setTone("warning");
      setMessage(toUserMessage(error, "Không tải được quy định."));
    } else {
      setRules((data ?? []) as Rule[]);
    }

    setLoading(false);
  }, [supabase]);

  useEffect(() => {
    const timer = window.setTimeout(() => void load(), 0);
    return () => window.clearTimeout(timer);
  }, [load]);

  function reset() {
    setEditingId(null);
    setFromYear("");
    setToYear("");
    setWindowYears("0");
    setNote("");
  }

  function edit(rule: Rule) {
    setEditingId(rule.id);
    setFromYear(rule.tu_nam_bat_dau ? String(rule.tu_nam_bat_dau) : "");
    setToYear(rule.den_nam_bat_dau ? String(rule.den_nam_bat_dau) : "");
    setWindowYears(String(rule.so_nam_lien_ke));
    setNote(rule.ghi_chu ?? "");
  }

  async function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setWorking(true);
    setMessage("");

    const { error } = await supabase.rpc("fn_admin_luu_quy_dinh_cua_so_minh_chung", {
      p_den_nam_bat_dau: toYear ? Number(toYear) : null,
      p_ghi_chu: note || null,
      p_id: editingId,
      p_so_nam_lien_ke: Number(windowYears),
      p_tu_nam_bat_dau: fromYear ? Number(fromYear) : null,
    });

    setWorking(false);

    if (error) {
      setTone("warning");
      setMessage(toUserMessage(error, "Không lưu được quy định."));
      return;
    }

    setTone("success");
    setMessage("Đã lưu quy định.");
    reset();
    await load();
  }

  async function remove() {
    if (!removing) return;

    setWorking(true);
    const { error } = await supabase.rpc("fn_admin_xoa_quy_dinh_cua_so_minh_chung", { p_id: removing.id });
    setWorking(false);
    setRemoving(null);

    if (error) {
      setTone("warning");
      setMessage(toUserMessage(error, "Không xóa được quy định."));
      return;
    }

    setTone("success");
    setMessage("Đã xóa quy định.");
    await load();
  }

  return (
    <>
      {message ? <Alert tone={tone}>{message}</Alert> : null}

      <Alert tone="info">
        Quy định số năm học liền kề được dùng minh chứng, tính theo <strong>năm học đang tự đánh giá</strong>. Giai đoạn
        chuyển tiếp: 3 năm liền kề. Từ năm học 2029-2030: 0 (chỉ tính năm học hiện tại). Năm học không khớp quy định nào
        được tính là 0. Thay đổi có hiệu lực ngay với minh chứng tạo mới; minh chứng đã có không bị sửa.
      </Alert>

      <section className="admin-table-shell">
        <div className="admin-table-header">
          <div>
            <h2>Quy định hiện hành</h2>
            <p>{rules.length} quy định</p>
          </div>
        </div>

        {loading ? (
          <div className="p-5">
            <LoadingState label="Đang tải quy định…" />
          </div>
        ) : rules.length === 0 ? (
          <div className="p-5">
            <EmptyState title="Chưa có quy định" description="Không có quy định thì mọi năm học chỉ được tính theo năm hiện tại." />
          </div>
        ) : (
          <div className="admin-table-scroll" data-lenis-prevent>
            <table className="admin-table">
              <thead>
                <tr>
                  <th scope="col">Áp dụng cho năm học đánh giá</th>
                  <th scope="col">Số năm liền kề</th>
                  <th scope="col">Ghi chú</th>
                  <th scope="col">
                    <span className="sr-only">Thao tác</span>
                  </th>
                </tr>
              </thead>
              <tbody>
                {rules.map((rule) => (
                  <tr key={rule.id}>
                    <td>{rangeLabel(rule)}</td>
                    <td>{rule.so_nam_lien_ke}</td>
                    <td>{rule.ghi_chu ?? "—"}</td>
                    <td>
                      <div className="flex flex-wrap gap-2">
                        <button className="button-secondary min-h-9 px-4 py-2 text-xs" type="button" onClick={() => edit(rule)}>
                          Sửa
                        </button>
                        <button
                          className="button-secondary button-warning min-h-9 px-4 py-2 text-xs"
                          type="button"
                          onClick={() => setRemoving(rule)}
                        >
                          Xóa
                        </button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>

      <form className="admin-table-shell grid gap-4 p-5" onSubmit={save}>
        <h2 className="text-base font-semibold text-[var(--color-ink-navy)]">
          {editingId ? "Sửa quy định" : "Thêm quy định"}
        </h2>
        <div className="grid gap-4 md:grid-cols-3">
          <label className="text-sm font-medium">
            Từ năm học bắt đầu (để trống: không giới hạn)
            <input
              className="form-control mt-2"
              inputMode="numeric"
              placeholder="Ví dụ 2029"
              value={fromYear}
              onChange={(event) => setFromYear(event.target.value.replace(/\D/g, ""))}
            />
          </label>
          <label className="text-sm font-medium">
            Đến năm học bắt đầu (để trống: không giới hạn)
            <input
              className="form-control mt-2"
              inputMode="numeric"
              placeholder="Ví dụ 2028"
              value={toYear}
              onChange={(event) => setToYear(event.target.value.replace(/\D/g, ""))}
            />
          </label>
          <label className="text-sm font-medium">
            Số năm học liền kề trước đó
            <input
              className="form-control mt-2"
              max={10}
              min={0}
              type="number"
              value={windowYears}
              onChange={(event) => setWindowYears(event.target.value)}
            />
          </label>
          <label className="text-sm font-medium md:col-span-3">
            Ghi chú (dẫn chiếu điều khoản)
            <input className="form-control mt-2" value={note} onChange={(event) => setNote(event.target.value)} />
          </label>
        </div>
        <div className="flex flex-wrap gap-3">
          <button className="button-primary" disabled={working} type="submit">
            {working ? "Đang lưu…" : "Lưu quy định"}
          </button>
          {editingId ? (
            <button className="button-secondary" type="button" onClick={reset}>
              Hủy
            </button>
          ) : null}
        </div>
      </form>

      <ConfirmDialog
        confirmLabel="Xóa quy định"
        description={removing ? `Quy định “${rangeLabel(removing)}” sẽ bị xóa; các năm học này được tính là 0 năm liền kề.` : ""}
        isOpen={Boolean(removing)}
        isWorking={working}
        title="Xóa quy định?"
        tone="warning"
        onCancel={() => setRemoving(null)}
        onConfirm={() => void remove()}
      />
    </>
  );
}
