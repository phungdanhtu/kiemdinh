import { NextRequest, NextResponse } from "next/server";
import { ApiError, apiErrorResponse, apiErrors } from "@/lib/api/errors";
import { enforceRateLimit, type RateLimitClient } from "@/lib/api/rate-limit";
import { createRequestSupabaseClient } from "@/lib/reports/data";
import { parseAiEvidenceReviewRequest, parseAiEvidenceReviewResponse } from "@/lib/ai/evidence-review";
import { collectEvidenceReviewSource } from "@/lib/ai/evidence-review-data";
import { prepareEvidenceForGemini } from "@/lib/ai/evidence-content";
import {
  buildGeminiEvidenceReviewRequest,
  extractProviderOutputText,
  providerApiError,
} from "@/lib/ai/provider-server";
import {
  getRequestContext,
  isSameOriginRequest,
  REQUEST_ID_HEADER,
} from "@/lib/observability/request-context";
import { logServerError } from "@/lib/observability/logger";

const MAX_BODY_BYTES = 16 * 1024;
const AI_TIMEOUT_MS = 60_000;

export async function POST(request: NextRequest) {
  const requestContext = getRequestContext(request);

  try {
    const origin = request.headers.get("origin");
    if (origin && !isSameOriginRequest(request)) {
      throw apiErrors.forbidden("Nguồn gửi yêu cầu không hợp lệ.");
    }

    const authorization = request.headers.get("authorization");
    if (!authorization) throw apiErrors.unauthorized();

    const apiKey = request.headers.get("x-user-ai-key")?.trim() ?? "";
    if (apiKey.length < 8 || apiKey.length > 512) {
      throw apiErrors.unprocessable("API key AI không hợp lệ.");
    }

    const contentLength = Number(request.headers.get("content-length") ?? "0");
    if (Number.isFinite(contentLength) && contentLength > MAX_BODY_BYTES) {
      throw apiErrors.unprocessable("Dữ liệu yêu cầu rà soát quá lớn.");
    }

    let rawBody: unknown;
    try {
      rawBody = await request.json();
    } catch {
      throw apiErrors.badRequest("Nội dung JSON gửi lên không hợp lệ.");
    }
    const body = parseAiEvidenceReviewRequest(rawBody);
    const supabase = createRequestSupabaseClient(authorization);
    await enforceRateLimit(supabase as unknown as RateLimitClient, "ai_generate");
    const source = await collectEvidenceReviewSource(supabase, body.evidenceId);
    const prepared = await prepareEvidenceForGemini(source.storagePath, source.mimeType, source.blob);
    const context = { ...source.context, ghi_chu_noi_dung: prepared.note };
    const providerRequest = buildGeminiEvidenceReviewRequest(
      body.model,
      context,
      prepared.part,
      apiKey,
    );

    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), AI_TIMEOUT_MS);
    let providerResponse: Response;
    try {
      providerResponse = await fetch(providerRequest.url, {
        ...providerRequest.init,
        signal: controller.signal,
      });
    } catch (error) {
      if (error instanceof Error && error.name === "AbortError") {
        throw apiErrors.internal("Gemini phản hồi quá lâu khi đọc tệp. Vui lòng thử lại.");
      }
      throw apiErrors.internal("Không kết nối được tới Google Gemini.");
    } finally {
      clearTimeout(timeout);
    }

    if (!providerResponse.ok) {
      const providerErrorBody = await providerResponse.json().catch(() => undefined) as unknown;
      throw providerApiError("gemini", providerResponse.status, providerErrorBody);
    }

    const providerBody = await providerResponse.json() as unknown;
    const outputText = extractProviderOutputText("gemini", providerBody);
    if (!outputText) throw apiErrors.internal("Gemini không trả về kết quả rà soát.");

    const response = NextResponse.json(parseAiEvidenceReviewResponse(
      body.evidenceId,
      outputText,
      source.criteria,
      [...source.warnings, ...prepared.warnings],
    ));
    response.headers.set(REQUEST_ID_HEADER, requestContext.requestId);
    response.headers.set("Cache-Control", "no-store");
    return response;
  } catch (error) {
    const normalized = error instanceof ApiError
      ? error
      : apiErrors.internal("Không thể rà soát minh chứng bằng AI lúc này. Vui lòng thử lại.");
    logServerError("ai_evidence_review_failed", normalized, {
      operation: "ai_evidence_review",
      requestId: requestContext.requestId,
      route: requestContext.route,
      status: normalized.status,
    });
    const response = apiErrorResponse(normalized);
    response.headers.set(REQUEST_ID_HEADER, requestContext.requestId);
    response.headers.set("Cache-Control", "no-store");
    return response;
  }
}
