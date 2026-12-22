import { NextRequest } from "next/server";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { enforceRateLimit } from "@/lib/api/rate-limit";
import { createRequestSupabaseClient } from "@/lib/reports/data";
import { AI_EVIDENCE_CONSENT_VERSION } from "@/lib/ai/evidence-review";
import { collectEvidenceReviewSource } from "@/lib/ai/evidence-review-data";
import { prepareEvidenceForGemini } from "@/lib/ai/evidence-content";
import { POST } from "./route";

vi.mock("@/lib/api/rate-limit", () => ({ enforceRateLimit: vi.fn() }));
vi.mock("@/lib/reports/data", () => ({ createRequestSupabaseClient: vi.fn() }));
vi.mock("@/lib/ai/evidence-review-data", () => ({ collectEvidenceReviewSource: vi.fn() }));
vi.mock("@/lib/ai/evidence-content", () => ({ prepareEvidenceForGemini: vi.fn() }));

const evidenceId = "10000000-0000-4000-8000-000000000001";
const criterionId = "10000000-0000-4000-8000-000000000002";

function request(withAuth = true, consent = true) {
  const headers = new Headers({
    "Content-Type": "application/json",
    Origin: "http://localhost",
    "X-User-AI-Key": "gemini-user-key",
  });
  if (withAuth) headers.set("Authorization", "Bearer user-token");
  return new NextRequest("http://localhost/api/ai/evidence-review", {
    method: "POST",
    headers,
    body: JSON.stringify({ evidenceId, provider: "gemini", model: "gemini-3.5-flash", ...(consent ? { consentVersion: AI_EVIDENCE_CONSENT_VERSION } : {}) }),
  });
}

describe("API AI rà soát minh chứng", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.mocked(createRequestSupabaseClient).mockReturnValue({} as never);
    vi.mocked(enforceRateLimit).mockResolvedValue({ allowed: true, remaining: 10, retryAfterSeconds: 300 });
    vi.mocked(collectEvidenceReviewSource).mockResolvedValue({
      blob: new Blob(["%PDF-1.7"]),
      mimeType: "application/pdf",
      storagePath: "school/year/evidence.pdf",
      warnings: ["Minh chứng chưa được người có thẩm quyền xác minh."],
      criteria: [{ id: criterionId, ma: "1.1", ten: "Chiến lược", la_bat_buoc: true, muc_1: "Có kế hoạch", muc_2: "Có rà soát", dang_gan: true }],
      context: {
        minh_chung: { id: evidenceId, ma: "MC.01", ten: "Kế hoạch", ngay_ban_hanh: null, ngay_het_gia_tri: null, ghi_chu: null },
        tieu_chi: [{ id: criterionId, ma: "1.1", ten: "Chiến lược", la_bat_buoc: true, muc_1: "Có kế hoạch", muc_2: "Có rà soát", dang_gan: true }],
        ghi_chu_noi_dung: "",
      },
    });
    vi.mocked(prepareEvidenceForGemini).mockResolvedValue({
      part: { inlineData: { mimeType: "application/pdf", data: "UERG" } },
      note: "Tệp PDF",
      warnings: [],
    });
  });

  afterEach(() => vi.unstubAllGlobals());

  it("không đọc tệp và không gọi AI khi thiếu xác nhận đồng ý (RT-003)", async () => {
    const response = await POST(request(true, false));
    expect(response.status).toBe(422);
    expect(collectEvidenceReviewSource).not.toHaveBeenCalled();
  });

  it("yêu cầu đăng nhập trước khi đọc tệp", async () => {
    expect((await POST(request(false))).status).toBe(401);
    expect(collectEvidenceReviewSource).not.toHaveBeenCalled();
  });

  it("trả kết quả chỉ-gợi-ý và giữ cảnh báo xác minh", async () => {
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue(new Response(JSON.stringify({
      candidates: [{ content: { parts: [{ text: JSON.stringify({
        tom_tat: "Kế hoạch năm học.",
        tieu_chi_dang_gan: [{
          tieu_chi_id: criterionId,
          muc_do_phu_hop: "mot_phan",
          nhan_xet: "Có kế hoạch, chưa thấy kết quả rà soát.",
          phan_con_thieu: ["Kết quả rà soát"],
          trich_dan: [{ vi_tri: "Trang 1", trich_dan: "Kế hoạch năm học" }],
        }],
        tieu_chi_goi_y: [],
        canh_bao: [],
      }) }] } }],
    }), { status: 200 })));

    const response = await POST(request());
    const body = await response.json() as {
      chi_la_goi_y: boolean;
      canh_bao: string[];
      tieu_chi_dang_gan: Array<{ ma: string; ten: string }>;
    };
    expect(response.status).toBe(200);
    expect(body.chi_la_goi_y).toBe(true);
    expect(body.canh_bao).toContain("Minh chứng chưa được người có thẩm quyền xác minh.");
    expect(body.tieu_chi_dang_gan[0]).toMatchObject({ ma: "1.1", ten: "Chiến lược" });
  });
});
