"use client";

import { toUserMessage } from "@/lib/errors/user-message";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useCallback, useEffect, useMemo, useState } from "react";
import {
  createBrowserSupabaseClient,
  isSupabaseConfigured,
} from "@/lib/supabase/client";
import {
  Evidence,
  EvidenceCriterionLink,
  formatEvidenceStatus,
} from "@/lib/evidence";
import { Alert } from "@/components/ui/alert";
import { LoadingState } from "@/components/ui/loading-state";
import { EvidenceAiReview } from "@/components/evidence/evidence-ai-review";
import { sourceYearLabel, sourceYearOptions, windowDescription } from "@/lib/evidence-source-year";
import { useEvidenceWindow } from "@/components/evidence/use-evidence-window";

export function EvidenceDetail({ evidenceId }: { evidenceId: string }) {
  const router = useRouter();
  const supabase = useMemo(() => {
    if (!isSupabaseConfigured()) {
      return null;
    }

    return createBrowserSupabaseClient();
  }, []);
  const [evidence, setEvidence] = useState<Evidence | null>(null);
  const [links, setLinks] = useState<EvidenceCriterionLink[]>([]);
  const [message, setMessage] = useState("");
  const [schoolYearName, setSchoolYearName] = useState("");
  const [sourceYear, setSourceYear] = useState("");
  const [savingSourceYear, setSavingSourceYear] = useState(false);
  const evidenceWindow = useEvidenceWindow(supabase, schoolYearName);

  const loadDetail = useCallback(async () => {
    if (!supabase) {
      setMessage("Chưa cấu hình Supabase trong .env.local.");
      return;
    }

    const { data: userData } = await supabase.auth.getUser();

    if (!userData.user) {
      router.replace("/login");
      return;
    }

    const { data: evidenceData, error } = await supabase
      .from("minh_chung")
      .select("*")
      .eq("id", evidenceId)
      .maybeSingle();

    if (error || !evidenceData) {
      setMessage(toUserMessage(error, "Không tìm thấy minh chứng hoặc bạn không có quyền xem."));
      return;
    }

    const { data: linkData, error: linkError } = await supabase
      .from("minh_chung_tieu_chi")
      .select(
        "minh_chung_id, tieu_chi_id, la_tieu_chi_goc, tieu_chi: tieu_chi_id(id, ma, ten, la_bat_buoc, tieu_chuan_id, tieu_chuan: tieu_chuan_id(so_thu_tu, ten))",
      )
      .eq("minh_chung_id", evidenceId);

    if (linkError) {
      setMessage(toUserMessage(linkError, "Không tải được danh sách tiêu chí đang sử dụng minh chứng."));
      return;
    }

    const enrichedLinks = (linkData ?? []) as unknown as EvidenceCriterionLink[];

    const { data: yearData } = await supabase
      .from("nam_hoc")
      .select("ten")
      .eq("id", (evidenceData as Evidence).nam_hoc_id)
      .maybeSingle();

    setSchoolYearName((yearData as { ten?: string } | null)?.ten ?? "");
    setSourceYear(String((evidenceData as Evidence).nam_bat_dau_nguon ?? ""));
    setEvidence(evidenceData as Evidence);
    setLinks(enrichedLinks);
  }, [evidenceId, router, supabase]);

  useEffect(() => {
    const timer = window.setTimeout(() => {
      void loadDetail();
    }, 0);

    return () => window.clearTimeout(timer);
  }, [loadDetail]);

  async function saveSourceYear() {
    if (!supabase || !evidence || !sourceYear) return;

    setSavingSourceYear(true);
    setMessage("");

    const { error } = await supabase.rpc("fn_dat_nam_hoc_nguon_minh_chung", {
      p_minh_chung_id: evidence.id,
      p_nam_bat_dau: Number(sourceYear),
    });

    setSavingSourceYear(false);

    if (error) {
      setMessage(toUserMessage(error, "Không đổi được năm học của minh chứng."));
      return;
    }

    setMessage("Đã đổi năm học của minh chứng.");
    await loadDetail();
  }

  async function openFile() {
    if (!supabase || !evidence?.storage_path) {
      return;
    }

    const { data: sessionData } = await supabase.auth.getSession();
    const accessToken = sessionData.session?.access_token;

    if (!accessToken) {
      setMessage("Phiên đăng nhập đã hết hạn. Vui lòng đăng nhập lại.");
      return;
    }

    const response = await fetch(`/api/minh-chung/${evidence.id}/signed-url`, {
      method: "POST",
      headers: {
        Authorization: `Bearer ${accessToken}`,
      },
    });
    const payload = (await response.json()) as {
      signedUrl?: string;
      error?: string;
    };

    if (!response.ok || !payload.signedUrl) {
      setMessage(payload.error ?? "Không tạo được liên kết tạm thời.");
      return;
    }

    window.open(payload.signedUrl, "_blank", "noopener,noreferrer");
  }

  if (!evidence) {
    return message ? <Alert tone="warning">{message}</Alert> : <LoadingState label="Đang tải minh chứng…" />;
  }

  return (
    <div className="grid gap-6">
      <div className="flex flex-wrap gap-3">
        <Link
          className="button-secondary"
          href="/minh-chung"
        >
          Quay lại kho
        </Link>
        {evidence.storage_path ? (
          <button
            className="button-primary"
            aria-label="Tạo liên kết tạm thời và mở tệp minh chứng trong tab mới"
            onClick={openFile}
          >
            Xem tệp đính kèm
          </button>
        ) : null}
        {evidence.duong_dan ? (
          <a
            className="button-primary"
            href={evidence.duong_dan}
            rel="noreferrer"
            target="_blank"
          >
            Mở liên kết
          </a>
        ) : null}
      </div>

      {message ? <Message text={message} /> : null}

      <section className="featured-card">
        <p className="text-sm font-medium text-white/70">
          {evidence.ma}
        </p>
        <h1 className="mt-2 font-serif text-4xl font-medium leading-tight text-white">
          {evidence.ten}
        </h1>
        <dl className="mt-5 grid gap-4 text-sm sm:grid-cols-2 lg:grid-cols-4">
          <Info
            label="Trạng thái"
            value={formatEvidenceStatus(evidence.trang_thai_xac_minh)}
          />
          <Info label="Ngày ban hành" value={evidence.ngay_ban_hanh ?? "Chưa ghi"} />
          <Info
            label="Ngày hết giá trị"
            value={evidence.ngay_het_gia_tri ?? "Không ghi hạn"}
          />
          <Info label="SHA-256" value={evidence.hash_tep ?? "Không có"} />
          <Info
            label="Năm học của minh chứng"
            value={evidence.nam_bat_dau_nguon ? sourceYearLabel(evidence.nam_bat_dau_nguon) : "Chưa ghi"}
          />
        </dl>
      </section>

      {sourceYearOptions(schoolYearName, evidenceWindow.windowYears).length > 0 ? (
        <section className="surface-card grid gap-3 p-5 sm:grid-cols-[1fr_auto] sm:items-end">
          <label className="text-sm font-medium">
            Năm học của minh chứng
            <select
              className="form-control mt-2"
              value={sourceYear}
              onChange={(event) => setSourceYear(event.target.value)}
            >
              {sourceYearOptions(schoolYearName, evidenceWindow.windowYears).map((option) => (
                <option key={option.value} value={option.value}>
                  {option.label}
                </option>
              ))}
            </select>
            <span className="mt-1 block text-xs font-normal text-[var(--color-graphite)]/65">
              {windowDescription(evidenceWindow.windowYears)} Hiệu lực được xét tại ngày kết thúc của năm học này.
            </span>
          </label>
          <button
            className="button-secondary"
            disabled={savingSourceYear || !sourceYear || sourceYear === String(evidence.nam_bat_dau_nguon ?? "")}
            type="button"
            onClick={() => void saveSourceYear()}
          >
            {savingSourceYear ? "Đang lưu…" : "Lưu năm học"}
          </button>
        </section>
      ) : null}

      <section className="surface-card overflow-hidden">
        <div className="border-b border-[var(--color-border)] px-5 py-4">
          <h2 className="text-lg font-semibold text-[var(--color-ink-navy)]">
            Tiêu chí đang sử dụng minh chứng này
          </h2>
        </div>
        <div className="divide-y divide-[var(--color-border)]">
          {links.length === 0 ? (
            <p className="px-5 py-6 text-sm text-[var(--color-graphite)]/70">
              Minh chứng này chưa được gắn với tiêu chí nào.
            </p>
          ) : (
            links.map((link) => (
              <div
                className="grid gap-2 px-5 py-4 hover:bg-[var(--color-lavender-mist)]/45 sm:grid-cols-[140px_1fr]"
                key={link.tieu_chi_id}
              >
                <p className="font-semibold text-[var(--color-ink-navy)]">
                  {link.tieu_chi?.ma}
                  {link.la_tieu_chi_goc ? " - gốc" : ""}
                </p>
                <p className="text-sm text-[var(--color-graphite)]/70">{link.tieu_chi?.ten}</p>
              </div>
            ))
          )}
        </div>
      </section>

      {evidence.storage_path ? <EvidenceAiReview evidenceId={evidence.id} /> : null}
    </div>
  );
}

function Info({ label, value }: { label: string; value: string }) {
  return (
    <div>
      <dt className="text-white/70">{label}</dt>
      <dd className="mt-1 break-words font-medium text-white">{value}</dd>
    </div>
  );
}

function Message({ text }: { text: string }) {
  return (
    <Alert tone="warning">{text}</Alert>
  );
}
