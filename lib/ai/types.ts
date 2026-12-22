import type { CapHoc } from "@/lib/assessment/level-engine";

export type AiDraftKind = "report_standard" | "improvement_task";

export type AiProvider = "openai" | "gemini" | "claude" | "deepseek" | "qwen";

export type ReportStandardDraft = {
  diem_manh_noi_bat: string;
  han_che_trong_tam: string;
  dinh_huong_cai_tien: string;
};

export type ImprovementTaskDraft = {
  noi_dung: string;
  muc_tieu: string;
  hoat_dong: string;
  chi_so_ket_qua: string;
  nguon_luc: string;
  minh_chung_du_kien: string;
};

export type AiDraftRequest = {
  kind: AiDraftKind;
  provider: AiProvider;
  namHocId: string;
  capHoc: CapHoc;
  model: string;
  standardId?: string;
  criterionId?: string;
  currentDraft?: Record<string, string>;
};

export type AiConnectionRequest = {
  provider: AiProvider;
  model: string;
};

export type AiConnectionResponse = AiConnectionRequest & {
  ok: true;
};

export type EvidenceCitation = {
  vi_tri: string;
  trich_dan: string;
};

export type EvidenceCriterionReview = {
  tieu_chi_id: string;
  ma: string;
  ten: string;
  muc_do_phu_hop: "phu_hop" | "mot_phan" | "chua_du_can_cu";
  nhan_xet: string;
  phan_con_thieu: string[];
  trich_dan: EvidenceCitation[];
};

export type EvidenceCriterionSuggestion = {
  tieu_chi_id: string;
  ma: string;
  ten: string;
  ly_do: string;
  trich_dan: EvidenceCitation[];
};

export type AiEvidenceReviewRequest = {
  evidenceId: string;
  provider: AiProvider;
  model: string;
  /** Phiên bản văn bản đồng ý người dùng đã xác nhận trước khi gửi nội dung tệp cho nhà cung cấp AI. */
  consentVersion: string;
};

export type AiEvidenceReviewResponse = {
  evidenceId: string;
  tom_tat: string;
  tieu_chi_dang_gan: EvidenceCriterionReview[];
  tieu_chi_goi_y: EvidenceCriterionSuggestion[];
  canh_bao: string[];
  chi_la_goi_y: true;
};

export type AiDraftResponse =
  | { kind: "report_standard"; draft: ReportStandardDraft }
  | { kind: "improvement_task"; draft: ImprovementTaskDraft };
