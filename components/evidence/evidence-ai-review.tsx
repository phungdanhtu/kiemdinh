"use client";

import Link from "next/link";
import { useMemo, useState } from "react";
import { requestAiEvidenceReview } from "@/lib/ai/client";
import { AI_EVIDENCE_CONSENT_VERSION } from "@/lib/ai/evidence-review";
import type {
  AiEvidenceReviewResponse,
  EvidenceCitation,
  EvidenceCriterionReview,
} from "@/lib/ai/types";
import { createBrowserSupabaseClient, isSupabaseConfigured } from "@/lib/supabase/client";
import { Alert } from "@/components/ui/alert";

const coverageLabel: Record<EvidenceCriterionReview["muc_do_phu_hop"], string> = {
  phu_hop: "Có căn cứ phù hợp",
  mot_phan: "Phù hợp một phần",
  chua_du_can_cu: "Chưa đủ căn cứ",
};

export function EvidenceAiReview({ evidenceId }: { evidenceId: string }) {
  const supabase = useMemo(
    () => isSupabaseConfigured() ? createBrowserSupabaseClient() : null,
    [],
  );
  const [loading, setLoading] = useState(false);
  const [consented, setConsented] = useState(false);
  const [message, setMessage] = useState("");
  const [result, setResult] = useState<AiEvidenceReviewResponse | null>(null);

  async function review() {
    if (!supabase) {
      setMessage("Chưa cấu hình Supabase.");
      return;
    }
    setLoading(true);
    setMessage("");
    try {
      const { data } = await supabase.auth.getSession();
      const accessToken = data.session?.access_token;
      if (!accessToken) throw new Error("Phiên đăng nhập đã hết hạn. Vui lòng đăng nhập lại.");
      setResult(await requestAiEvidenceReview(accessToken, evidenceId, AI_EVIDENCE_CONSENT_VERSION));
    } catch (error) {
      setMessage(error instanceof Error ? error.message : "Không rà soát được minh chứng bằng AI.");
    } finally {
      setLoading(false);
    }
  }

  return (
    <section className="surface-card overflow-hidden">
      <div className="flex flex-wrap items-start justify-between gap-4 border-b border-[var(--color-border)] px-5 py-4">
        <div className="max-w-3xl">
          <p className="text-xs font-semibold uppercase tracking-[0.16em] text-[var(--color-electric-cobalt)]">
            AI rà soát và gợi ý
          </p>
          <h2 className="mt-1 text-lg font-semibold text-[var(--color-ink-navy)]">
            Đối chiếu nội dung minh chứng với tiêu chí
          </h2>
          <p className="mt-1 text-sm leading-6 text-[var(--color-graphite)]/70">
            Gemini đọc tệp, chỉ ra phần còn thiếu và gợi ý tiêu chí kèm trích dẫn. AI không xác định mức đạt và không tự ghi kết quả vào hồ sơ.
          </p>
        </div>
        <button className="button-primary" disabled={loading || !consented} type="button" onClick={review}>
          {loading ? "Đang rà soát…" : "AI rà soát minh chứng"}
        </button>
      </div>

      <div className="grid gap-5 p-5">
        <p className="text-xs leading-5 text-[var(--color-graphite)]/65">
          Nội dung tệp sẽ được gửi tới Google Gemini bằng API key đang giữ trong tab này. Có thể đổi mô hình tại{" "}
          <Link className="font-semibold text-[var(--color-electric-cobalt)] underline" href="/thiet-lap">
            Cài đặt
          </Link>.
        </p>
        <label className="flex items-start gap-3 text-sm leading-6 text-[var(--color-graphite)]">
          <input
            checked={consented}
            className="mt-1"
            type="checkbox"
            onChange={(event) => setConsented(event.target.checked)}
          />
          <span>
            Tôi đã đọc{" "}
            <Link className="font-semibold text-[var(--color-electric-cobalt)] underline" href="/quyen-rieng-tu">
              chính sách quyền riêng tư
            </Link>
            , hiểu rằng nội dung tệp minh chứng này sẽ được gửi tới Google (Gemini) để xử lý, và xác nhận tệp không chứa thông tin cá nhân nhạy cảm không cần thiết hoặc tài liệu mật.
          </span>
        </label>
        {message ? <Alert tone="warning">{message}</Alert> : null}
        {result ? <ReviewResult result={result} /> : null}
      </div>
    </section>
  );
}

function ReviewResult({ result }: { result: AiEvidenceReviewResponse }) {
  return (
    <div className="grid gap-5">
      <Alert tone="info">
        <strong>Kết quả chỉ để tham khảo.</strong> Người có thẩm quyền phải mở tệp, kiểm tra trích dẫn và tự quyết định trước khi cập nhật hồ sơ.
      </Alert>

      <div>
        <h3 className="font-semibold text-[var(--color-ink-navy)]">Tóm tắt nội dung</h3>
        <p className="mt-2 text-sm leading-6 text-[var(--color-graphite)]/80">{result.tom_tat}</p>
      </div>

      {result.canh_bao.length > 0 ? (
        <div className="rounded-[var(--radius-card)] border border-[var(--color-warning)]/30 bg-[var(--color-warning-soft)] p-4">
          <h3 className="font-semibold text-[var(--color-warning)]">Cảnh báo cần xử lý</h3>
          <ul className="mt-2 grid list-disc gap-1 pl-5 text-sm leading-6 text-[var(--color-graphite)]/80">
            {result.canh_bao.map((warning) => <li key={warning}>{warning}</li>)}
          </ul>
        </div>
      ) : null}

      <div>
        <h3 className="font-semibold text-[var(--color-ink-navy)]">Tiêu chí đang sử dụng minh chứng</h3>
        {result.tieu_chi_dang_gan.length === 0 ? (
          <p className="mt-2 text-sm text-[var(--color-graphite)]/70">Minh chứng chưa được gắn với tiêu chí nào.</p>
        ) : (
          <div className="mt-3 grid gap-3">
            {result.tieu_chi_dang_gan.map((item) => (
              <article className="rounded-[var(--radius-card)] border border-[var(--color-border)] p-4" key={item.tieu_chi_id}>
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <h4 className="font-semibold text-[var(--color-ink-navy)]">{item.ma} — {item.ten}</h4>
                  <span className="rounded-full bg-[var(--color-lavender-mist)] px-3 py-1 text-xs font-semibold text-[var(--color-ink-navy)]">
                    {coverageLabel[item.muc_do_phu_hop]}
                  </span>
                </div>
                <p className="mt-2 text-sm leading-6 text-[var(--color-graphite)]/80">{item.nhan_xet}</p>
                {item.phan_con_thieu.length > 0 ? (
                  <div className="mt-3">
                    <p className="text-sm font-semibold text-[var(--color-warning)]">Phần còn thiếu</p>
                    <ul className="mt-1 list-disc space-y-1 pl-5 text-sm leading-6 text-[var(--color-graphite)]/80">
                      {item.phan_con_thieu.map((entry) => <li key={entry}>{entry}</li>)}
                    </ul>
                  </div>
                ) : null}
                <Citations items={item.trich_dan} />
              </article>
            ))}
          </div>
        )}
      </div>

      <div>
        <h3 className="font-semibold text-[var(--color-ink-navy)]">Tiêu chí AI gợi ý tham khảo</h3>
        {result.tieu_chi_goi_y.length === 0 ? (
          <p className="mt-2 text-sm text-[var(--color-graphite)]/70">Không có gợi ý nào đủ trích dẫn để đối chiếu.</p>
        ) : (
          <div className="mt-3 grid gap-3 sm:grid-cols-2">
            {result.tieu_chi_goi_y.map((item) => (
              <article className="rounded-[var(--radius-card)] border border-[var(--color-border)] p-4" key={item.tieu_chi_id}>
                <h4 className="font-semibold text-[var(--color-ink-navy)]">{item.ma} — {item.ten}</h4>
                <p className="mt-2 text-sm leading-6 text-[var(--color-graphite)]/80">{item.ly_do}</p>
                <Citations items={item.trich_dan} />
              </article>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}

function Citations({ items }: { items: EvidenceCitation[] }) {
  if (items.length === 0) return null;
  return (
    <div className="mt-3 grid gap-2">
      {items.map((citation, index) => (
        <blockquote className="border-l-2 border-[var(--color-electric-cobalt)] pl-3 text-sm leading-6 text-[var(--color-graphite)]/75" key={`${citation.vi_tri}-${index}`}>
          “{citation.trich_dan}” <cite className="not-italic">— {citation.vi_tri}</cite>
        </blockquote>
      ))}
    </div>
  );
}
