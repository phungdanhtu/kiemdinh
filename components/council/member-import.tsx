"use client";

import { type ChangeEvent, useRef, useState } from "react";
import { Alert } from "@/components/ui/alert";
import { toUserMessage } from "@/lib/errors/user-message";
import { councilRoleLabels } from "@/lib/council/roles";
import type { createBrowserSupabaseClient } from "@/lib/supabase/client";

type ImportRow = {
  stt: string;
  email: string;
  ho_ten: string | null;
  chuc_danh: string | null;
  hop_le: boolean;
  hanh_dong: "cap_nhat_hoi_dong" | "moi_tai_khoan" | null;
  thong_bao: string | null;
};

type ImportResult = {
  da_ghi: boolean;
  so_dong: number;
  so_loi: number;
  cap_nhat_hoi_dong?: number;
  moi_tai_khoan?: number;
  dong: ImportRow[];
};

const actionLabels: Record<string, string> = {
  cap_nhat_hoi_dong: "Đã có tài khoản: thêm vào hội đồng",
  moi_tai_khoan: "Chưa có tài khoản: gửi lời mời",
};

export function MemberImport(props: {
  schoolYearId: string;
  schoolYearName: string;
  supabase: ReturnType<typeof createBrowserSupabaseClient> | null;
  onImported: () => Promise<void>;
}) {
  const inputRef = useRef<HTMLInputElement>(null);
  const [file, setFile] = useState<File | null>(null);
  const [result, setResult] = useState<ImportResult | null>(null);
  const [message, setMessage] = useState("");
  const [tone, setTone] = useState<"success" | "warning">("warning");
  const [working, setWorking] = useState(false);

  async function accessToken() {
    const { data } = (await props.supabase?.auth.getSession()) ?? { data: { session: null } };
    return data.session?.access_token ?? null;
  }

  async function downloadTemplate() {
    setMessage("");
    setWorking(true);

    try {
      const token = await accessToken();
      if (!token) throw new Error("Phiên đăng nhập đã hết hạn. Vui lòng đăng nhập lại.");

      const response = await fetch(`/api/hoi-dong/thanh-vien?namHoc=${encodeURIComponent(props.schoolYearName)}`, {
        headers: { Authorization: `Bearer ${token}` },
      });

      if (!response.ok) throw new Error("Không tải được tệp mẫu.");

      const url = URL.createObjectURL(await response.blob());
      const anchor = document.createElement("a");
      anchor.href = url;
      anchor.download = "Mau-nhap-thanh-vien-hoi-dong.xlsx";
      anchor.click();
      URL.revokeObjectURL(url);
    } catch (error) {
      setTone("warning");
      setMessage(toUserMessage(error, "Không tải được tệp mẫu."));
    } finally {
      setWorking(false);
    }
  }

  async function submit(action: "preview" | "commit") {
    if (!file) {
      setTone("warning");
      setMessage("Hãy chọn tệp Excel (.xlsx) theo mẫu.");
      return;
    }

    setWorking(true);
    setMessage("");

    try {
      const token = await accessToken();
      if (!token) throw new Error("Phiên đăng nhập đã hết hạn. Vui lòng đăng nhập lại.");

      const form = new FormData();
      form.set("action", action);
      form.set("file", file);
      form.set("namHocId", props.schoolYearId);

      const response = await fetch("/api/hoi-dong/thanh-vien", {
        body: form,
        headers: { Authorization: `Bearer ${token}` },
        method: "POST",
      });
      const payload = (await response.json()) as ImportResult & { message?: string; error?: string };

      if (!response.ok) {
        throw new Error(payload.message ?? payload.error ?? "Không xử lý được tệp.");
      }

      setResult(payload);

      if (action === "commit" && payload.da_ghi) {
        setTone("success");
        setMessage(
          `Đã nhập ${payload.so_dong} thành viên: ${payload.cap_nhat_hoi_dong ?? 0} thêm vào hội đồng, ${payload.moi_tai_khoan ?? 0} lời mời tài khoản mới.`,
        );
        setFile(null);
        if (inputRef.current) inputRef.current.value = "";
        await props.onImported();
      } else if (payload.so_loi > 0) {
        setTone("warning");
        setMessage(`Tệp có ${payload.so_loi} dòng lỗi. Hãy sửa tệp rồi kiểm tra lại; chưa có dữ liệu nào được ghi.`);
      } else {
        setTone("success");
        setMessage(`Tệp hợp lệ (${payload.so_dong} dòng). Bấm "Xác nhận nhập" để ghi.`);
      }
    } catch (error) {
      setTone("warning");
      setMessage(toUserMessage(error, "Không xử lý được tệp."));
    } finally {
      setWorking(false);
    }
  }

  function chooseFile(event: ChangeEvent<HTMLInputElement>) {
    setFile(event.target.files?.[0] ?? null);
    setResult(null);
    setMessage("");
  }

  const canCommit = result !== null && !result.da_ghi && result.so_loi === 0;

  return (
    <section className="surface-card grid gap-4 p-5">
      <div>
        <h2 className="text-lg font-semibold text-[var(--color-ink-navy)]">Nhập thành viên hàng loạt từ Excel</h2>
        <p className="mt-1 max-w-[80ch] text-sm leading-6 text-[var(--color-graphite)]/70">
          Tải tệp mẫu, nhập mỗi thành viên một dòng (họ tên, email, chức danh, thành phần đại diện, nhóm Tiêu chuẩn) rồi tải
          lên. Người đã có tài khoản được thêm thẳng vào hội đồng; người chưa có tài khoản nhận lời mời và chỉ định được áp
          dụng khi họ đăng ký hoặc đăng nhập bằng đúng email.
        </p>
      </div>

      {message ? <Alert tone={tone}>{message}</Alert> : null}

      <div className="flex flex-wrap items-end gap-3">
        <button className="button-secondary" disabled={working} type="button" onClick={() => void downloadTemplate()}>
          Tải tệp mẫu
        </button>
        <label className="text-sm font-medium">
          Tệp Excel đã nhập
          <input
            accept=".xlsx"
            className="form-control mt-2"
            ref={inputRef}
            type="file"
            onChange={chooseFile}
          />
        </label>
        <button className="button-secondary" disabled={working || !file} type="button" onClick={() => void submit("preview")}>
          Kiểm tra tệp
        </button>
        <button className="button-primary" disabled={working || !canCommit} type="button" onClick={() => void submit("commit")}>
          Xác nhận nhập
        </button>
      </div>

      {result ? (
        <div className="overflow-x-auto" data-lenis-prevent>
          <table className="admin-table">
            <thead>
              <tr>
                <th scope="col">Dòng</th>
                <th scope="col">Họ và tên</th>
                <th scope="col">Email</th>
                <th scope="col">Chức danh</th>
                <th scope="col">Kết quả</th>
              </tr>
            </thead>
            <tbody>
              {result.dong.map((row) => (
                <tr key={`${row.stt}-${row.email}`}>
                  <td>{row.stt}</td>
                  <td>{row.ho_ten ?? "—"}</td>
                  <td>{row.email}</td>
                  <td>{row.chuc_danh ? councilRoleLabels[row.chuc_danh] ?? row.chuc_danh : "—"}</td>
                  <td>
                    {row.hop_le
                      ? (row.hanh_dong ? actionLabels[row.hanh_dong] : "Hợp lệ")
                      : <span className="font-semibold text-[var(--color-danger)]">{row.thong_bao}</span>}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : null}
    </section>
  );
}
