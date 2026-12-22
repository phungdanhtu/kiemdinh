import { describe, expect, it } from "vitest";
import {
  buildEvidenceReviewInstructions,
  evidenceReviewJsonSchema,
  AI_EVIDENCE_CONSENT_VERSION,
  parseAiEvidenceReviewRequest,
  parseAiEvidenceReviewResponse,
  type EvidenceReviewCriterion,
} from "./evidence-review";

const evidenceId = "10000000-0000-4000-8000-000000000001";
const linkedId = "10000000-0000-4000-8000-000000000002";
const suggestedId = "10000000-0000-4000-8000-000000000003";
const criteria: EvidenceReviewCriterion[] = [
  { id: linkedId, ma: "1.1", ten: "Chiến lược", la_bat_buoc: true, muc_1: "Có kế hoạch", muc_2: "Có rà soát", dang_gan: true },
  { id: suggestedId, ma: "1.2", ten: "Quản trị", la_bat_buoc: false, muc_1: "Có phân công", muc_2: "Có cải tiến", dang_gan: false },
];

describe("AI evidence review helpers", () => {
  it("chỉ nhận Google Gemini và UUID hợp lệ", () => {
    expect(parseAiEvidenceReviewRequest({
      evidenceId,
      provider: "gemini",
      model: "gemini-3.5-flash",
      consentVersion: AI_EVIDENCE_CONSENT_VERSION,
    })).toMatchObject({ evidenceId, provider: "gemini" });
    expect(() => parseAiEvidenceReviewRequest({
      evidenceId,
      provider: "openai",
      model: "gpt-5.4-mini",
      consentVersion: AI_EVIDENCE_CONSENT_VERSION,
    })).toThrow("hiện hỗ trợ Google Gemini");
  });

  // RT-003: không gửi nội dung tệp cho bên thứ ba nếu người dùng chưa xác nhận đồng ý (đúng phiên bản).
  it("từ chối khi thiếu hoặc sai phiên bản xác nhận đồng ý gửi AI", () => {
    const base = { evidenceId, provider: "gemini", model: "gemini-3.5-flash" };
    expect(() => parseAiEvidenceReviewRequest(base)).toThrow("xác nhận đồng ý");
    expect(() => parseAiEvidenceReviewRequest({ ...base, consentVersion: "phien-ban-cu" })).toThrow("xác nhận đồng ý");
  });

  it("cấm AI xác định mức đạt và yêu cầu trích dẫn", () => {
    const instructions = buildEvidenceReviewInstructions();
    expect(instructions).toContain("Không tự xác định");
    expect(instructions).toContain("Mức 1/Mức 2");
    expect(instructions).toContain("trích dẫn nguyên văn");
    expect(evidenceReviewJsonSchema()).toMatchObject({ type: "object" });
  });

  it("chỉ trả tiêu chí có thật và dùng tên chính thức từ CSDL", () => {
    const response = parseAiEvidenceReviewResponse(evidenceId, JSON.stringify({
      tom_tat: "Kế hoạch năm học có nội dung phân công.",
      tieu_chi_dang_gan: [{
        tieu_chi_id: linkedId,
        muc_do_phu_hop: "mot_phan",
        nhan_xet: "Có kế hoạch nhưng chưa thấy kết quả rà soát.",
        phan_con_thieu: ["Kết quả rà soát"],
        trich_dan: [{ vi_tri: "Trang 2", trich_dan: "Kế hoạch năm học 2026–2027" }],
      }],
      tieu_chi_goi_y: [{
        tieu_chi_id: suggestedId,
        ly_do: "Có bảng phân công nhiệm vụ.",
        trich_dan: [{ vi_tri: "Trang 4", trich_dan: "Phân công thực hiện" }],
      }],
      canh_bao: [],
    }), criteria, ["Minh chứng chưa được xác minh."]);

    expect(response.tieu_chi_dang_gan[0]).toMatchObject({ ma: "1.1", ten: "Chiến lược" });
    expect(response.tieu_chi_goi_y[0]).toMatchObject({ ma: "1.2", ten: "Quản trị" });
    expect(response.canh_bao).toContain("Minh chứng chưa được xác minh.");
    expect(response.chi_la_goi_y).toBe(true);
  });

  it("từ chối khi AI bỏ sót tiêu chí đang gắn", () => {
    expect(() => parseAiEvidenceReviewResponse(evidenceId, JSON.stringify({
      tom_tat: "Nội dung",
      tieu_chi_dang_gan: [],
      tieu_chi_goi_y: [],
      canh_bao: [],
    }), criteria, [])).toThrow("chưa rà soát đủ");
  });
});
