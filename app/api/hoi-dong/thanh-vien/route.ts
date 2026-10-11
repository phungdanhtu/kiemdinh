import { createClient } from "@supabase/supabase-js";
import { NextRequest, NextResponse } from "next/server";
import { apiErrorResponse, apiErrors, databaseApiError } from "@/lib/api/errors";
import { uuidSchema } from "@/lib/api/validation";
import {
  MEMBER_IMPORT_MAX_BYTES,
  MemberImportFileError,
  buildMemberImportTemplate,
  memberImportPayload,
  parseMemberImportWorkbook,
} from "@/lib/members/import";
import { getRequestContext, isSameOriginRequest, withRequestId } from "@/lib/observability/request-context";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

function requestClient(authorization: string) {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
  if (!url || !key) throw apiErrors.internal("Cấu hình kết nối Supabase chưa sẵn sàng.");

  return createClient(url, key, {
    auth: { autoRefreshToken: false, persistSession: false },
    global: { headers: { Authorization: authorization } },
  });
}

async function authorizedClient(request: NextRequest) {
  const authorization = request.headers.get("authorization");
  if (!authorization?.startsWith("Bearer ")) throw apiErrors.unauthorized();

  const supabase = requestClient(authorization);
  const { data, error } = await supabase.auth.getUser();

  if (error || !data.user) {
    throw apiErrors.unauthorized("Phiên đăng nhập không hợp lệ hoặc đã hết hạn.");
  }

  return supabase;
}

function errorResponse(error: unknown, requestId: string) {
  const normalized = error instanceof MemberImportFileError ? apiErrors.unprocessable(error.message) : error;
  return withRequestId(apiErrorResponse(normalized, "Không xử lý được tệp Excel."), requestId);
}

// Tải tệp mẫu nhập thành viên hội đồng.
export async function GET(request: NextRequest) {
  const { requestId } = getRequestContext(request);

  try {
    await authorizedClient(request);
    const schoolYearName = request.nextUrl.searchParams.get("namHoc")?.slice(0, 20) ?? undefined;
    const bytes = await buildMemberImportTemplate({ schoolYearName });

    return withRequestId(
      new Response(new Uint8Array(bytes).buffer, {
        headers: {
          "Cache-Control": "no-store",
          "Content-Disposition": "attachment; filename*=UTF-8''Mau-nhap-thanh-vien-hoi-dong.xlsx",
          "Content-Type": "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
        },
      }),
      requestId,
    );
  } catch (error) {
    return errorResponse(error, requestId);
  }
}

// action=preview chỉ kiểm tra; action=commit ghi sau khi toàn bộ tệp hợp lệ.
export async function POST(request: NextRequest) {
  const { requestId } = getRequestContext(request);

  try {
    if (!isSameOriginRequest(request)) throw apiErrors.forbidden();
    const supabase = await authorizedClient(request);

    const contentLength = Number(request.headers.get("content-length") || 0);
    if (contentLength > MEMBER_IMPORT_MAX_BYTES + 64 * 1024) {
      throw apiErrors.unprocessable("Tệp Excel vượt quá giới hạn 2 MB.");
    }

    let form: FormData;
    try {
      form = await request.formData();
    } catch {
      throw apiErrors.badRequest("Biểu mẫu tải lên không hợp lệ.");
    }

    const action = form.get("action");
    const file = form.get("file");
    const namHocId = uuidSchema.parse(form.get("namHocId"), "namHocId");

    if (action !== "preview" && action !== "commit") {
      throw apiErrors.badRequest("Thao tác nhập không hợp lệ.");
    }

    if (!(file instanceof File) || !file.name.toLowerCase().endsWith(".xlsx")) {
      throw apiErrors.unprocessable("Hãy chọn tệp Excel định dạng .xlsx.");
    }

    if (file.size === 0 || file.size > MEMBER_IMPORT_MAX_BYTES) {
      throw apiErrors.unprocessable("Tệp Excel phải có dung lượng từ 1 byte đến 2 MB.");
    }

    const rows = await parseMemberImportWorkbook(new Uint8Array(await file.arrayBuffer()));
    const { data, error } = await supabase.rpc("fn_nhap_thanh_vien_hang_loat", {
      p_dong: memberImportPayload(rows),
      p_nam_hoc_id: namHocId,
      p_xac_nhan: action === "commit",
    });

    if (error) throw databaseApiError(error, "Không nhập được danh sách thành viên.");

    return withRequestId(NextResponse.json(data), requestId);
  } catch (error) {
    return errorResponse(error, requestId);
  }
}
