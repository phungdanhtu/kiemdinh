import { createClient } from "@supabase/supabase-js";
import { NextRequest, NextResponse } from "next/server";
import { ApiError, apiErrorResponse, apiErrors } from "@/lib/api/errors";
import { RateLimitClient, enforceRateLimit } from "@/lib/api/rate-limit";
import { SchemaValidationError, uuidSchema } from "@/lib/api/validation";
import {
  logOperationalAlert,
  logServerError,
} from "@/lib/observability/logger";
import {
  getRequestContext,
  withRequestId,
} from "@/lib/observability/request-context";

function createRequestSupabaseClient(authorization: string) {
  const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const supabaseAnonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;

  if (!supabaseUrl || !supabaseAnonKey) {
    throw new Error("Supabase environment is not configured.");
  }

  return createClient(supabaseUrl, supabaseAnonKey, {
    global: {
      headers: {
        Authorization: authorization,
      },
    },
  });
}

type EvidenceReference = {
  id: string;
  co_so_id: string;
  storage_path: string | null;
  duong_dan: string | null;
};

function safeExternalUrl(value: string | null) {
  if (!value) return null;

  try {
    const url = new URL(value);
    return url.protocol === "http:" || url.protocol === "https:"
      ? url.toString()
      : null;
  } catch {
    return null;
  }
}

async function createEvidenceSignedUrl(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> },
  requestContext: ReturnType<typeof getRequestContext>,
) {
  const authorization = request.headers.get("authorization");

  if (!authorization) {
    return apiErrorResponse(
      apiErrors.unauthorized("Bạn cần đăng nhập để xem tệp minh chứng."),
    );
  }

  const { id: rawId } = await params;

  try {
    const id = uuidSchema.parse(rawId, "id");
    const supabase = createRequestSupabaseClient(authorization);
    const { data: authData, error: authError } = await supabase.auth.getUser();

    if (authError || !authData.user) {
      throw apiErrors.unauthorized(
        "Phiên đăng nhập không hợp lệ hoặc đã hết hạn.",
      );
    }

    await enforceRateLimit(
      supabase as unknown as RateLimitClient,
      "evidence_signed_url",
    );

    const accessScope = request.nextUrl.searchParams.get("scope");
    const isSystemAdminAccess = accessScope === "system-admin";
    const isSupervisionAccess = accessScope === "giam-sat";
    let evidence: EvidenceReference | null = null;
    let evidenceError: { code?: string; message?: string } | null = null;

    if (isSupervisionAccess) {
      const result = await supabase.rpc("fn_giam_sat_mo_minh_chung", {
        p_minh_chung_id: id,
      });
      evidenceError = result.error;
      evidence = (Array.isArray(result.data) ? result.data[0] : result.data) as EvidenceReference | null;

      if (evidenceError?.code === "42501") {
        throw apiErrors.forbidden("Bạn không có quyền xem minh chứng của đơn vị này.");
      }
    } else if (isSystemAdminAccess) {
      const result = await supabase.rpc("fn_admin_mo_minh_chung", {
        p_minh_chung_id: id,
      });
      evidenceError = result.error;
      evidence = (Array.isArray(result.data) ? result.data[0] : result.data) as EvidenceReference | null;

      if (evidenceError?.code === "42501") {
        throw apiErrors.forbidden("Bạn không có quyền quản trị nội dung minh chứng.");
      }
    } else {
      const result = await supabase
        .from("minh_chung")
        .select("id, co_so_id, storage_path, duong_dan")
        .eq("id", id)
        .maybeSingle();
      evidenceError = result.error;
      evidence = result.data as EvidenceReference | null;
    }

    if (evidenceError || !evidence) {
      throw apiErrors.notFound(
        "Không tìm thấy minh chứng hoặc bạn không có quyền xem.",
      );
    }

    if (!evidence.storage_path) {
      const externalUrl = safeExternalUrl(evidence.duong_dan);
      if (externalUrl) return NextResponse.json({ externalUrl });
      throw apiErrors.badRequest("Minh chứng này không có tệp hoặc liên kết hợp lệ.");
    }

    const { data: signedUrlData, error: signedUrlError } = await supabase.storage
      .from("evidence")
      .createSignedUrl(evidence.storage_path, 600);

    if (signedUrlError || !signedUrlData?.signedUrl) {
      logOperationalAlert(
        "STORAGE_FAILURE",
        "evidence_signed_url_storage_failed",
        signedUrlError,
        {
          operation: "create_signed_url",
          resourceId: id,
          ...requestContext,
          status: 403,
        },
      );
      throw apiErrors.forbidden(
        "Không thể mở tệp minh chứng. Hãy kiểm tra quyền truy cập rồi thử lại.",
      );
    }

    return NextResponse.json({ signedUrl: signedUrlData.signedUrl });
  } catch (error) {
    const status = error instanceof ApiError
      ? error.status
      : error instanceof SchemaValidationError
        ? 422
        : 500;
    logServerError("evidence_signed_url_failed", error, {
      operation: "create_signed_url",
      resourceId: rawId,
      ...requestContext,
      status,
    });
    return apiErrorResponse(
      error,
      "Không thể mở tệp minh chứng lúc này. Vui lòng thử lại.",
    );
  }
}

export async function POST(
  request: NextRequest,
  context: { params: Promise<{ id: string }> },
) {
  const requestContext = getRequestContext(request);
  const response = await createEvidenceSignedUrl(request, context, requestContext);
  const result = withRequestId(response, requestContext.requestId);
  // Phản hồi chứa signed URL (hiệu lực 10 phút): không được để trình duyệt/proxy lưu đệm, kể cả khi lỗi.
  result.headers.set("Cache-Control", "no-store, private");
  result.headers.set("Pragma", "no-cache");
  return result;
}
