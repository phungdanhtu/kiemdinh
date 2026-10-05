import { NextRequest } from "next/server";
import { databaseApiError } from "@/lib/api/errors";
import { buildArchivePackage } from "@/lib/reports/archive";
import { downloadResponse, withReportData } from "@/lib/reports/routes";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

// Gói lưu trữ năm học: sinh theo luồng, tải thẳng về máy đơn vị, không lưu trên máy chủ.
export async function GET(request: NextRequest) {
  return withReportData(request, async (context) => {
    const { data, supabase } = context;

    const { error } = await supabase.rpc("fn_ghi_nhat_ky_xuat_luu_tru", {
      p_cap_hoc: data.capHoc,
      p_nam_hoc_id: data.year.id,
    });

    if (error) {
      throw databaseApiError(error, "Không ghi được nhật ký xuất gói lưu trữ.");
    }

    const stream = await buildArchivePackage(data, supabase);
    return downloadResponse(
      stream,
      `Goi-luu-tru-${data.school.ten}-${data.year.ten}.zip`,
      "application/zip",
    );
  }, { rateLimitAction: "evidence_zip", reportType: "goi_minh_chung" });
}
