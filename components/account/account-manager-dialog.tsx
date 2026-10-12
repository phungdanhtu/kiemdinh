"use client";

import { KeyRound, Mail, ShieldCheck, UserRound, X } from "lucide-react";
import { FormEvent, useEffect, useId, useRef, useState } from "react";
import { Alert } from "@/components/ui/alert";
import { roleLabels } from "@/components/admin/admin-format";
import { MIN_PASSWORD_LENGTH } from "@/lib/auth/password-policy";
import { toUserMessage } from "@/lib/errors/user-message";
import { createBrowserSupabaseClient, getPublicAppUrl } from "@/lib/supabase/client";

type SupabaseBrowserClient = ReturnType<typeof createBrowserSupabaseClient>;

type Tab = "ho-so" | "email" | "mat-khau" | "vai-tro";

type ManagedProfile = {
  ho_ten: string;
  email: string | null;
  dien_thoai: string | null;
  chuc_vu: string | null;
};

// Vai trò cấp đơn vị mà Quản trị hệ thống được gán ở màn hình này (Hiệu trưởng đặt riêng).
const ASSIGNABLE_ROLES = [
  "SELF_ASSESSMENT_CHAIR",
  "SELF_ASSESSMENT_VICE_CHAIR",
  "SECRETARY",
  "MEMBER",
  "TEACHER",
  "VIEWER",
] as const;

const PASSWORD_ALPHABET = "ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnpqrstuvwxyz23456789";

function generatePassword(length = 12) {
  const values = new Uint32Array(length);
  window.crypto.getRandomValues(values);
  return Array.from(values, (value) => PASSWORD_ALPHABET[value % PASSWORD_ALPHABET.length]).join("");
}

export function AccountManagerDialog(props: {
  currentRoleCodes?: string[];
  nguoiDungId: string;
  supabase: SupabaseBrowserClient;
  // Quản trị hệ thống mới sửa được vai trò của người ở trường khác.
  allowRoleEditing?: boolean;
  onChanged: () => void | Promise<void>;
  onClose: () => void;
}) {
  const titleId = useId();
  const closeRef = useRef<HTMLButtonElement>(null);
  const [tab, setTab] = useState<Tab>("ho-so");
  const [profile, setProfile] = useState<ManagedProfile | null>(null);
  const [hoTen, setHoTen] = useState("");
  const [dienThoai, setDienThoai] = useState("");
  const [chucVu, setChucVu] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [issuedPassword, setIssuedPassword] = useState("");
  const [roleCodes, setRoleCodes] = useState<string[]>(
    (props.currentRoleCodes ?? []).filter((code) => (ASSIGNABLE_ROLES as readonly string[]).includes(code)),
  );
  const [working, setWorking] = useState(false);
  const [loading, setLoading] = useState(true);
  const [message, setMessage] = useState<{ tone: "success" | "warning"; text: string } | null>(null);

  const { onClose, nguoiDungId, supabase } = props;

  useEffect(() => {
    let active = true;
    void supabase
      .rpc("fn_ho_so_nguoi_dung_quan_ly", { p_nguoi_dung_id: nguoiDungId })
      .then(({ data, error }) => {
        if (!active) return;
        const row = Array.isArray(data) ? (data[0] as ManagedProfile | undefined) : undefined;
        if (error || !row) {
          setMessage({ tone: "warning", text: toUserMessage(error, "Không tải được hồ sơ tài khoản.") });
        } else {
          setProfile(row);
          setHoTen(row.ho_ten ?? "");
          setDienThoai(row.dien_thoai ?? "");
          setChucVu(row.chuc_vu ?? "");
          setEmail(row.email ?? "");
        }
        setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [nguoiDungId, supabase]);

  useEffect(() => {
    const timer = window.setTimeout(() => closeRef.current?.focus(), 0);
    function handleKeyDown(event: KeyboardEvent) {
      if (event.key === "Escape") onClose();
    }
    window.addEventListener("keydown", handleKeyDown);
    return () => {
      window.clearTimeout(timer);
      window.removeEventListener("keydown", handleKeyDown);
    };
  }, [onClose]);

  async function run(action: () => PromiseLike<{ error: unknown }>, success: string, fallback: string) {
    setWorking(true);
    setMessage(null);
    const { error } = await action();
    setWorking(false);
    if (error) {
      setMessage({ tone: "warning", text: toUserMessage(error, fallback) });
      return false;
    }
    setMessage({ tone: "success", text: success });
    await props.onChanged();
    return true;
  }

  async function saveProfile(event: FormEvent) {
    event.preventDefault();
    await run(
      () => supabase.rpc("fn_cap_nhat_ho_so_nguoi_dung", {
        p_chuc_vu: chucVu,
        p_dien_thoai: dienThoai,
        p_ho_ten: hoTen,
        p_nguoi_dung_id: nguoiDungId,
      }),
      "Đã cập nhật hồ sơ.",
      "Không cập nhật được hồ sơ.",
    );
  }

  async function saveEmail(event: FormEvent) {
    event.preventDefault();
    const ok = await run(
      () => supabase.rpc("fn_doi_email_nguoi_dung", { p_email_moi: email, p_nguoi_dung_id: nguoiDungId }),
      "Đã đổi email đăng nhập. Người dùng bị đăng xuất khỏi các thiết bị và cần đăng nhập lại bằng email mới.",
      "Không đổi được email.",
    );
    if (ok) setProfile((current) => (current ? { ...current, email: email.trim().toLowerCase() } : current));
  }

  async function savePassword(event: FormEvent) {
    event.preventDefault();
    if (password.length < MIN_PASSWORD_LENGTH) {
      setMessage({ tone: "warning", text: `Mật khẩu cần tối thiểu ${MIN_PASSWORD_LENGTH} ký tự.` });
      return;
    }
    const chosen = password;
    const ok = await run(
      () => supabase.rpc("fn_dat_mat_khau_nguoi_dung", { p_mat_khau: chosen, p_nguoi_dung_id: nguoiDungId }),
      "Đã đặt mật khẩu mới. Người dùng bị đăng xuất khỏi các thiết bị.",
      "Không đặt được mật khẩu.",
    );
    if (ok) {
      setIssuedPassword(chosen);
      setPassword("");
    }
  }

  async function sendResetEmail() {
    if (!profile?.email) return;
    await run(
      () => supabase.auth.resetPasswordForEmail(profile.email as string, {
        redirectTo: `${getPublicAppUrl()}/quen-mat-khau`,
      }),
      `Đã gửi email đặt lại mật khẩu tới ${profile.email}.`,
      "Không gửi được email đặt lại mật khẩu.",
    );
  }

  async function saveRoles() {
    await run(
      () => supabase.rpc("fn_admin_cap_nhat_vai_tro_nguoi_dung", {
        p_nguoi_dung_id: nguoiDungId,
        p_vai_tro_mas: roleCodes,
      }),
      "Đã cập nhật vai trò.",
      "Không cập nhật được vai trò.",
    );
  }

  const tabs: { id: Tab; label: string; icon: typeof UserRound }[] = [
    { id: "ho-so", label: "Hồ sơ", icon: UserRound },
    { id: "email", label: "Email đăng nhập", icon: Mail },
    { id: "mat-khau", label: "Mật khẩu", icon: KeyRound },
    ...(props.allowRoleEditing ? [{ id: "vai-tro" as Tab, label: "Vai trò", icon: ShieldCheck }] : []),
  ];

  return (
    <div className="admin-user-dialog-backdrop" role="presentation" onMouseDown={onClose}>
      <div
        aria-labelledby={titleId}
        aria-modal="true"
        className="admin-user-dialog"
        role="dialog"
        onMouseDown={(event) => event.stopPropagation()}
      >
        <header className="admin-user-dialog-header">
          <div className="min-w-0">
            <h2 id={titleId}>Quản lý tài khoản</h2>
            <p>{profile ? `${profile.ho_ten} · ${profile.email ?? "chưa có email"}` : "Đang tải…"}</p>
          </div>
          <button
            aria-label="Đóng"
            className="admin-user-dialog-close"
            ref={closeRef}
            type="button"
            onClick={onClose}
          >
            <X aria-hidden="true" className="h-5 w-5" />
          </button>
        </header>

        <div className="admin-user-dialog-body">
          <div className="flex flex-wrap gap-2" role="tablist" aria-label="Nhóm thao tác">
            {tabs.map((item) => (
              <button
                aria-selected={tab === item.id}
                className={tab === item.id ? "button-primary min-h-9 gap-2 px-4 py-2 text-sm" : "button-secondary min-h-9 gap-2 px-4 py-2 text-sm"}
                key={item.id}
                role="tab"
                type="button"
                onClick={() => {
                  setTab(item.id);
                  setMessage(null);
                }}
              >
                <item.icon aria-hidden="true" className="h-4 w-4" />
                {item.label}
              </button>
            ))}
          </div>

          {message ? <Alert tone={message.tone}>{message.text}</Alert> : null}

          {loading ? (
            <p className="text-sm">Đang tải hồ sơ…</p>
          ) : !profile ? null : tab === "ho-so" ? (
            <form className="grid gap-4" onSubmit={saveProfile}>
              <label className="text-sm font-medium">
                Họ và tên
                <input className="form-control mt-2" required value={hoTen} onChange={(e) => setHoTen(e.target.value)} />
              </label>
              <label className="text-sm font-medium">
                Chức vụ / nhiệm vụ tại trường
                <input
                  className="form-control mt-2"
                  maxLength={150}
                  placeholder="Ví dụ: Tổ trưởng chuyên môn Toán"
                  value={chucVu}
                  onChange={(e) => setChucVu(e.target.value)}
                />
              </label>
              <label className="text-sm font-medium">
                Số điện thoại
                <input
                  className="form-control mt-2"
                  maxLength={30}
                  inputMode="tel"
                  value={dienThoai}
                  onChange={(e) => setDienThoai(e.target.value)}
                />
              </label>
              <div>
                <button className="button-primary" disabled={working} type="submit">
                  {working ? "Đang lưu…" : "Lưu hồ sơ"}
                </button>
              </div>
            </form>
          ) : tab === "email" ? (
            <form className="grid gap-4" onSubmit={saveEmail}>
              <p className="text-sm leading-6">
                Email này là tên đăng nhập. Sau khi đổi, người dùng bị đăng xuất khỏi mọi thiết bị và đăng nhập lại
                bằng email mới. Hãy xác nhận người dùng đã sở hữu hộp thư mới trước khi đổi.
              </p>
              <label className="text-sm font-medium">
                Email mới
                <input
                  autoComplete="off"
                  className="form-control mt-2"
                  required
                  type="email"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                />
              </label>
              <div>
                <button
                  className="button-primary"
                  disabled={working || email.trim().toLowerCase() === (profile.email ?? "").toLowerCase()}
                  type="submit"
                >
                  {working ? "Đang lưu…" : "Đổi email"}
                </button>
              </div>
            </form>
          ) : tab === "mat-khau" ? (
            <div className="grid gap-5">
              <section className="grid gap-3">
                <h3 className="font-semibold">Gửi email đặt lại mật khẩu</h3>
                <p className="text-sm leading-6">
                  Người dùng nhận liên kết qua email và tự đặt mật khẩu. Cách này an toàn nhất khi họ còn truy cập
                  được hộp thư.
                </p>
                <div>
                  <button
                    className="button-secondary"
                    disabled={working || !profile.email}
                    type="button"
                    onClick={() => void sendResetEmail()}
                  >
                    Gửi email đặt lại tới {profile.email ?? "(chưa có email)"}
                  </button>
                </div>
              </section>

              <form className="grid gap-3 border-t border-[var(--color-border)] pt-4" onSubmit={savePassword}>
                <h3 className="font-semibold">Đặt mật khẩu tạm thời</h3>
                <p className="text-sm leading-6">
                  Dùng khi người dùng không vào được email. Hãy giao mật khẩu trực tiếp và nhắc họ đổi lại tại trang
                  Tài khoản cá nhân sau khi đăng nhập. Mật khẩu chỉ hiển thị một lần.
                </p>
                <div className="flex flex-wrap items-end gap-2">
                  <label className="min-w-[220px] flex-1 text-sm font-medium">
                    Mật khẩu mới (tối thiểu {MIN_PASSWORD_LENGTH} ký tự)
                    <input
                      autoComplete="new-password"
                      className="form-control mt-2"
                      minLength={MIN_PASSWORD_LENGTH}
                      maxLength={72}
                      value={password}
                      onChange={(e) => setPassword(e.target.value)}
                    />
                  </label>
                  <button className="button-secondary" type="button" onClick={() => setPassword(generatePassword())}>
                    Tạo ngẫu nhiên
                  </button>
                  <button className="button-primary" disabled={working || !password} type="submit">
                    {working ? "Đang lưu…" : "Đặt mật khẩu"}
                  </button>
                </div>
                {issuedPassword ? (
                  <div className="rounded-[6px] border border-[var(--color-border)] bg-[var(--color-lavender-mist)]/45 p-3 text-sm">
                    <p>Mật khẩu vừa đặt (chỉ hiển thị lần này):</p>
                    <p className="mt-1 select-all break-all font-mono text-base font-semibold">{issuedPassword}</p>
                    <div className="mt-2 flex gap-2">
                      <button
                        className="button-secondary min-h-9 px-3 py-1 text-xs"
                        type="button"
                        onClick={() => void navigator.clipboard?.writeText(issuedPassword)}
                      >
                        Sao chép
                      </button>
                      <button
                        className="button-secondary min-h-9 px-3 py-1 text-xs"
                        type="button"
                        onClick={() => setIssuedPassword("")}
                      >
                        Ẩn
                      </button>
                    </div>
                  </div>
                ) : null}
              </form>
            </div>
          ) : (
            <div className="grid gap-4">
              <p className="text-sm leading-6">
                Vai trò cấp đơn vị của người dùng. Quyền Hiệu trưởng đặt ở mục Cài đặt người dùng.
              </p>
              <fieldset className="grid gap-1 rounded-[6px] border border-[var(--color-border)] p-2 sm:grid-cols-2">
                <legend className="sr-only">Vai trò</legend>
                {ASSIGNABLE_ROLES.map((code) => (
                  <label className="flex min-h-11 cursor-pointer items-center gap-3 px-3 py-2 text-sm" key={code}>
                    <input
                      checked={roleCodes.includes(code)}
                      type="checkbox"
                      onChange={() =>
                        setRoleCodes((current) =>
                          current.includes(code) ? current.filter((item) => item !== code) : [...current, code],
                        )
                      }
                    />
                    <span>{roleLabels[code] ?? code}</span>
                  </label>
                ))}
              </fieldset>
              <div>
                <button className="button-primary" disabled={working} type="button" onClick={() => void saveRoles()}>
                  {working ? "Đang lưu…" : "Lưu vai trò"}
                </button>
              </div>
            </div>
          )}
        </div>

        <footer className="admin-user-dialog-footer">
          <button className="button-secondary" type="button" onClick={onClose}>Đóng</button>
        </footer>
      </div>
    </div>
  );
}
