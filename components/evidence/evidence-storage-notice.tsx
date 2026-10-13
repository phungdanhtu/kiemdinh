"use client";

import { FormEvent, useEffect, useMemo, useState } from "react";
import { Alert } from "@/components/ui/alert";
import { toUserMessage } from "@/lib/errors/user-message";
import { createBrowserSupabaseClient } from "@/lib/supabase/client";

// Hệ thống chỉ giữ minh chứng đại diện và không sao lưu tệp; nhà trường giữ bản đầy đủ ở nơi lưu trữ riêng.
export function EvidenceStorageNotice({ schoolId }: { schoolId: string }) {
  const supabase = useMemo(() => createBrowserSupabaseClient(), []);
  const [link, setLink] = useState("");
  const [saved, setSaved] = useState("");
  const [canEdit, setCanEdit] = useState(false);
  const [editing, setEditing] = useState(false);
  const [working, setWorking] = useState(false);
  const [message, setMessage] = useState<{ tone: "success" | "warning"; text: string } | null>(null);

  useEffect(() => {
    let active = true;
    async function load() {
      const [school, manage] = await Promise.all([
        supabase.from("co_so_giao_duc").select("lien_ket_luu_tru_minh_chung").eq("id", schoolId).maybeSingle(),
        supabase.rpc("fn_can_manage_users", { p_co_so_id: schoolId }),
      ]);
      if (!active) return;
      const value = (school.data as { lien_ket_luu_tru_minh_chung: string | null } | null)?.lien_ket_luu_tru_minh_chung ?? "";
      setLink(value);
      setSaved(value);
      setCanEdit(manage.data === true);
    }
    void load();
    return () => {
      active = false;
    };
  }, [schoolId, supabase]);

  async function save(event: FormEvent) {
    event.preventDefault();
    setWorking(true);
    setMessage(null);
    const { error } = await supabase.rpc("fn_dat_lien_ket_luu_tru_minh_chung", { p_lien_ket: link });
    setWorking(false);
    if (error) {
      setMessage({ tone: "warning", text: toUserMessage(error, "Không lưu được liên kết.") });
      return;
    }
    setSaved(link.trim());
    setLink(link.trim());
    setEditing(false);
    setMessage({ tone: "success", text: "Đã lưu nơi lưu trữ bản đầy đủ." });
  }

  return (
    <section className="surface-card grid gap-3 p-4" aria-label="Nơi lưu trữ minh chứng">
      <Alert tone="info">
        Hệ thống chỉ giữ các minh chứng tiêu biểu và <strong>không sao lưu tệp minh chứng</strong>. Nhà trường cần
        tự giữ bản gốc đầy đủ (Google Drive, OneDrive…) và nên tải gói lưu trữ cuối năm học.
      </Alert>

      <div className="text-sm">
        <p className="font-semibold">Nơi lưu trữ bản đầy đủ của nhà trường</p>
        {saved && !editing ? (
          <p className="mt-1 break-all">
            <a className="underline" href={saved} rel="noopener noreferrer" target="_blank">{saved}</a>
          </p>
        ) : !editing ? (
          <p className="mt-1 text-[var(--color-graphite)]/70">Chưa khai báo.</p>
        ) : null}
      </div>

      {canEdit && !editing ? (
        <div>
          <button className="button-secondary" type="button" onClick={() => setEditing(true)}>
            {saved ? "Sửa liên kết" : "Khai báo liên kết"}
          </button>
        </div>
      ) : null}

      {canEdit && editing ? (
        <form className="grid gap-3" onSubmit={save}>
          <label className="text-sm font-medium">
            Liên kết thư mục Drive/OneDrive của trường
            <input
              className="form-control mt-2"
              maxLength={500}
              placeholder="https://drive.google.com/drive/folders/…"
              type="url"
              value={link}
              onChange={(event) => setLink(event.target.value)}
            />
          </label>
          <p className="text-xs text-[var(--color-graphite)]/70">
            Chỉ nhập liên kết bắt đầu bằng https://. Hãy đặt quyền chia sẻ chỉ cho người cần xem; hệ thống không kiểm
            tra quyền truy cập của liên kết.
          </p>
          <div className="flex gap-2">
            <button className="button-primary" disabled={working} type="submit">
              {working ? "Đang lưu…" : "Lưu"}
            </button>
            <button
              className="button-secondary"
              type="button"
              onClick={() => {
                setLink(saved);
                setEditing(false);
              }}
            >
              Hủy
            </button>
          </div>
        </form>
      ) : null}

      {message ? <Alert tone={message.tone}>{message.text}</Alert> : null}
    </section>
  );
}
