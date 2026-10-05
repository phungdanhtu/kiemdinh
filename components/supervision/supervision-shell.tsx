"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { createContext, useContext, useEffect, useMemo, useState } from "react";
import { LogoutButton } from "@/components/auth/logout-button";
import { Alert } from "@/components/ui/alert";
import { LoadingState } from "@/components/ui/loading-state";
import { toUserMessage } from "@/lib/errors/user-message";
import { createBrowserSupabaseClient, isSupabaseConfigured } from "@/lib/supabase/client";
import {
  isSupervisorRole,
  supervisionNavigation,
  supervisorRoleLabels,
  supervisorScopeLabel,
  type SupervisorProfile,
} from "@/lib/supervision/types";

const SupervisorContext = createContext<SupervisorProfile | null>(null);

export function useSupervisor() {
  const profile = useContext(SupervisorContext);

  if (!profile) {
    throw new Error("useSupervisor chỉ dùng được bên trong SupervisionShell.");
  }

  return profile;
}

function isActivePath(pathname: string, href: string) {
  if (href === "/giam-sat") {
    return pathname === href || pathname.startsWith("/giam-sat/co-so/");
  }

  return pathname === href || pathname.startsWith(`${href}/`);
}

export function SupervisionShell({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const router = useRouter();
  const configured = isSupabaseConfigured();
  const [menuOpen, setMenuOpen] = useState(false);
  const [profile, setProfile] = useState<SupervisorProfile | null>(null);
  const [loading, setLoading] = useState(configured);
  const [message, setMessage] = useState(configured ? "" : "Chưa cấu hình kết nối hệ thống.");
  const supabase = useMemo(() => (configured ? createBrowserSupabaseClient() : null), [configured]);

  useEffect(() => {
    if (!supabase) return;

    const client = supabase;
    let activeRequest = true;

    async function loadProfile() {
      const { data: authData, error: authError } = await client.auth.getUser();

      if (!activeRequest) return;

      if (authError || !authData.user) {
        router.replace(`/login?next=${encodeURIComponent(pathname)}`);
        return;
      }

      const { data, error } = await client.rpc("fn_giam_sat_hien_tai");

      if (!activeRequest) return;

      if (error) {
        setMessage(toUserMessage(error, "Không tải được quyền giám sát. Vui lòng tải lại trang."));
      } else {
        const row = (Array.isArray(data) ? data[0] : data) as SupervisorProfile | undefined;
        setProfile(row && isSupervisorRole(row.vai_tro) ? row : null);
      }
      setLoading(false);
    }

    void loadProfile();

    return () => {
      activeRequest = false;
    };
  }, [pathname, router, supabase]);

  useEffect(() => {
    if (!menuOpen) return;

    function closeOnEscape(event: KeyboardEvent) {
      if (event.key === "Escape") setMenuOpen(false);
    }

    window.addEventListener("keydown", closeOnEscape);
    return () => window.removeEventListener("keydown", closeOnEscape);
  }, [menuOpen]);

  if (loading) {
    return (
      <main className="grid min-h-screen place-items-center p-6">
        <LoadingState label="Đang kiểm tra quyền giám sát…" />
      </main>
    );
  }

  if (!configured || message) {
    return (
      <main className="mx-auto grid min-h-screen max-w-xl place-items-center p-6">
        <Alert tone="warning">{message || "Chưa cấu hình kết nối hệ thống."}</Alert>
      </main>
    );
  }

  if (!profile) {
    return (
      <main className="mx-auto grid min-h-screen max-w-xl place-items-center gap-4 p-6">
        <Alert tone="warning">
          Tài khoản này không có quyền giám sát cấp Sở hoặc cấp xã/phường. Liên hệ Quản trị hệ thống nếu bạn cần được cấp quyền.
        </Alert>
        <LogoutButton />
      </main>
    );
  }

  const navigation = supervisionNavigation(profile.vai_tro);

  return (
    <SupervisorContext.Provider value={profile}>
      <div className="app-layout admin-layout">
        <a className="skip-link" href="#noi-dung-giam-sat">
          Bỏ qua điều hướng
        </a>

        <div className="app-mobile-header">
          <Link className="text-base font-bold text-[var(--color-ink-navy)]" href="/giam-sat" onClick={() => setMenuOpen(false)}>
            PDT Quality
          </Link>
          <button
            aria-controls="supervision-sidebar"
            aria-expanded={menuOpen}
            aria-label={menuOpen ? "Đóng điều hướng" : "Mở điều hướng"}
            className="app-menu-button"
            type="button"
            onClick={() => setMenuOpen((current) => !current)}
          >
            Menu
          </button>
        </div>

        {menuOpen ? (
          <button aria-label="Đóng điều hướng" className="app-mobile-backdrop" type="button" onClick={() => setMenuOpen(false)} />
        ) : null}

        <div className="app-frame admin-frame">
          <aside
            className={`app-sidebar admin-sidebar ${menuOpen ? "app-sidebar-open" : ""}`}
            id="supervision-sidebar"
          >
            <Link className="block text-lg font-bold text-[var(--color-ink-navy)]" href="/giam-sat" onClick={() => setMenuOpen(false)}>
              PDT Quality
            </Link>
            <p className="mt-2 text-xs font-semibold uppercase text-[var(--color-electric-cobalt)]">
              {supervisorRoleLabels[profile.vai_tro]}
            </p>
            <p className="mt-2 text-xs leading-5 text-[var(--color-graphite)]/65">
              Phạm vi: {supervisorScopeLabel(profile)}. Tài khoản này chỉ xem, không can thiệp vào hoạt động tự đánh giá của trường.
            </p>

            <nav aria-label="Điều hướng giám sát" className="mt-8 grid gap-1">
              {navigation.map((item) => {
                const isActive = isActivePath(pathname, item.href);

                return (
                  <Link
                    aria-current={isActive ? "page" : undefined}
                    className={`app-nav-link ${isActive ? "app-nav-link-active" : ""}`}
                    href={item.href}
                    key={item.href}
                    onClick={() => setMenuOpen(false)}
                  >
                    {item.label}
                  </Link>
                );
              })}
            </nav>

            <div className="mt-8 border-t border-[var(--color-border)] pt-6">
              <p className="mb-3 break-words text-xs text-[var(--color-graphite)]/65">{profile.ho_ten}</p>
              <LogoutButton />
            </div>
          </aside>

          <main className="app-main admin-main" id="noi-dung-giam-sat" tabIndex={-1}>
            <div className="mx-auto grid w-full max-w-[1360px] gap-7">{children}</div>
          </main>
        </div>
      </div>
    </SupervisorContext.Provider>
  );
}
