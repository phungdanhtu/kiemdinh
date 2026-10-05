import { apiErrors, databaseApiError } from "@/lib/api/errors";
import type { EvidenceReviewContext, EvidenceReviewCriterion } from "@/lib/ai/evidence-review";
import { inspectEvidenceBlob } from "@/lib/evidence-inspection";
import { getReportProfile, type ReportSupabaseClient } from "@/lib/reports/data";

type EvidenceRow = {
  id: string;
  co_so_id: string;
  nam_hoc_id: string;
  ma: string;
  ten: string;
  loai_tep: string | null;
  storage_path: string | null;
  hash_tep: string | null;
  ngay_ban_hanh: string | null;
  ngay_het_gia_tri: string | null;
  ghi_chu: string | null;
  trang_thai_xac_minh: string;
};

type CriterionRow = {
  id: string;
  ma: string;
  ten: string;
  la_bat_buoc: boolean;
  muc_1: string | null;
  muc_2: string | null;
};

export type EvidenceReviewSource = {
  blob: Blob;
  context: EvidenceReviewContext;
  criteria: EvidenceReviewCriterion[];
  mimeType: string;
  storagePath: string;
  warnings: string[];
};

export async function collectEvidenceReviewSource(
  supabase: ReportSupabaseClient,
  evidenceId: string,
): Promise<EvidenceReviewSource> {
  const profile = await getReportProfile(supabase);
  const { data: canRead, error: permissionError } = await supabase.rpc("fn_has_permission", {
    p_permission: "evidence.read",
    p_co_so_id: profile.co_so_id,
  });
  if (permissionError) {
    throw databaseApiError(permissionError, "Không kiểm tra được quyền đọc minh chứng.");
  }
  if (!canRead) throw apiErrors.forbidden("Bạn chưa có quyền đọc nội dung minh chứng.");

  const { data: evidenceData, error: evidenceError } = await supabase
    .from("minh_chung")
    .select("id, co_so_id, nam_hoc_id, ma, ten, loai_tep, storage_path, hash_tep, ngay_ban_hanh, ngay_het_gia_tri, ghi_chu, trang_thai_xac_minh")
    .eq("id", evidenceId)
    .eq("co_so_id", profile.co_so_id)
    .is("deleted_at", null)
    .maybeSingle();
  if (evidenceError) {
    throw databaseApiError(evidenceError, "Không tải được thông tin minh chứng.");
  }
  if (!evidenceData) throw apiErrors.notFound("Không tìm thấy minh chứng hoặc bạn không có quyền xem.");
  const evidence = evidenceData as EvidenceRow;
  if (!evidence.storage_path) {
    throw apiErrors.unprocessable("AI chỉ rà soát minh chứng có tệp được lưu trong hệ thống.");
  }

  const [criterionResult, linkResult, downloadResult] = await Promise.all([
    supabase
      .from("v_tieu_chi_nam_hoc")
      .select("id, ma, ten, la_bat_buoc, muc_1, muc_2")
      .eq("co_so_id", profile.co_so_id)
      .eq("nam_hoc_id", evidence.nam_hoc_id)
      .order("ma", { ascending: true }),
    supabase
      .from("minh_chung_tieu_chi")
      .select("tieu_chi_id")
      .eq("minh_chung_id", evidence.id),
    supabase.storage.from("evidence").download(evidence.storage_path),
  ]);

  if (criterionResult.error) {
    throw databaseApiError(criterionResult.error, "Không tải được bộ tiêu chí để đối chiếu.");
  }
  if (linkResult.error) {
    throw databaseApiError(linkResult.error, "Không tải được liên kết tiêu chí của minh chứng.");
  }
  if (downloadResult.error || !downloadResult.data) {
    throw apiErrors.forbidden("Không thể đọc tệp minh chứng. Hãy kiểm tra quyền truy cập rồi thử lại.");
  }

  const inspection = await inspectEvidenceBlob(evidence.storage_path, downloadResult.data);
  if (evidence.hash_tep && evidence.hash_tep !== inspection.sha256) {
    throw apiErrors.unprocessable("Tệp minh chứng không khớp mã SHA-256 đã lưu; cần kiểm tra tính toàn vẹn trước khi dùng AI.");
  }

  const linkedIds = new Set((linkResult.data ?? []).map((link) => link.tieu_chi_id));
  const criteria = ((criterionResult.data ?? []) as CriterionRow[]).map((criterion) => ({
    id: criterion.id,
    ma: criterion.ma,
    ten: criterion.ten,
    la_bat_buoc: criterion.la_bat_buoc,
    muc_1: criterion.muc_1 ?? "",
    muc_2: criterion.muc_2 ?? "",
    dang_gan: linkedIds.has(criterion.id),
  }));
  if (criteria.length === 0) {
    throw apiErrors.unprocessable("Năm học của minh chứng chưa có bộ tiêu chí để đối chiếu.");
  }

  const warnings: string[] = [];
  if (evidence.trang_thai_xac_minh !== "da_xac_minh") {
    warnings.push("Minh chứng chưa được người có thẩm quyền xác minh.");
  }
  if (evidence.ngay_het_gia_tri && evidence.ngay_het_gia_tri < new Date().toISOString().slice(0, 10)) {
    warnings.push(`Minh chứng đã hết hiệu lực từ ngày ${evidence.ngay_het_gia_tri}.`);
  }
  if (evidence.hash_tep) {
    const { count, error: duplicateError } = await supabase
      .from("minh_chung")
      .select("id", { count: "exact", head: true })
      .eq("co_so_id", profile.co_so_id)
      .eq("nam_hoc_id", evidence.nam_hoc_id)
      .eq("hash_tep", evidence.hash_tep)
      .neq("id", evidence.id)
      .is("deleted_at", null);
    if (duplicateError) {
      throw databaseApiError(duplicateError, "Không kiểm tra được minh chứng trùng lặp.");
    }
    if ((count ?? 0) > 0) warnings.push(`Phát hiện ${count} minh chứng khác có cùng SHA-256.`);
  }

  return {
    blob: downloadResult.data,
    context: {
      minh_chung: {
        id: evidence.id,
        ma: evidence.ma,
        ten: evidence.ten,
        ngay_ban_hanh: evidence.ngay_ban_hanh,
        ngay_het_gia_tri: evidence.ngay_het_gia_tri,
        ghi_chu: evidence.ghi_chu,
      },
      tieu_chi: criteria,
      ghi_chu_noi_dung: "",
    },
    criteria,
    mimeType: inspection.mimeType,
    storagePath: evidence.storage_path,
    warnings,
  };
}
