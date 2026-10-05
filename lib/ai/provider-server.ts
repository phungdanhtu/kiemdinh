import { ApiError, apiErrors } from "@/lib/api/errors";
import { getAiProviderDefinition } from "@/lib/ai/provider-catalog";
import {
  buildAiInstructions,
  buildOpenAiRequest,
  extractOpenAiOutputText,
  jsonSchemaFor,
} from "@/lib/ai/server";
import type { AiConnectionRequest, AiDraftRequest, AiProvider } from "@/lib/ai/types";
import type { GeminiEvidencePart } from "@/lib/ai/evidence-content";
import {
  buildEvidenceReviewInstructions,
  evidenceReviewJsonSchema,
  type EvidenceReviewContext,
} from "@/lib/ai/evidence-review";

type ProviderHttpRequest = {
  url: string;
  init: RequestInit;
};

const PROVIDER_ENDPOINTS: Record<AiProvider, string> = {
  openai: "https://api.openai.com/v1/responses",
  gemini: "https://generativelanguage.googleapis.com/v1beta/models",
  claude: "https://api.anthropic.com/v1/messages",
  deepseek: "https://api.deepseek.com/responses",
  qwen: "https://dashscope-intl.aliyuncs.com/compatible-mode/v1/responses",
};

function bearerHeaders(apiKey: string) {
  return {
    Authorization: `Bearer ${apiKey}`,
    "Content-Type": "application/json",
  };
}

function responseCompatibleBody(request: AiDraftRequest, context: unknown) {
  return {
    model: request.model,
    max_output_tokens: 1_600,
    instructions: buildAiInstructions(request.kind),
    input: JSON.stringify(context),
    text: {
      format: {
        type: "json_schema",
        name: request.kind === "report_standard"
          ? "report_standard_draft"
          : "improvement_task_draft",
        schema: jsonSchemaFor(request.kind),
      },
    },
  };
}

function geminiDraftBody(request: AiDraftRequest, context: unknown) {
  const isGemini3 = request.model.startsWith("gemini-3");

  return {
    systemInstruction: {
      parts: [{ text: buildAiInstructions(request.kind) }],
    },
    contents: [{ role: "user", parts: [{ text: JSON.stringify(context) }] }],
    generationConfig: {
      maxOutputTokens: 4_096,
      responseMimeType: "application/json",
      responseJsonSchema: jsonSchemaFor(request.kind),
      ...(isGemini3 ? { thinkingConfig: { thinkingLevel: "low" } } : {}),
    },
  };
}

function claudeDraftBody(request: AiDraftRequest, context: unknown) {
  return {
    model: request.model,
    max_tokens: 1_600,
    system: buildAiInstructions(request.kind),
    messages: [{ role: "user", content: JSON.stringify(context) }],
    output_config: {
      format: {
        type: "json_schema",
        schema: jsonSchemaFor(request.kind),
      },
    },
  };
}

export function buildProviderDraftRequest(
  request: AiDraftRequest,
  context: unknown,
  apiKey: string,
): ProviderHttpRequest {
  if (request.provider === "gemini") {
    return {
      url: `${PROVIDER_ENDPOINTS.gemini}/${encodeURIComponent(request.model)}:generateContent`,
      init: {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "X-Goog-Api-Key": apiKey,
          "X-Goog-Api-Client": "pdt-quality/1.0",
        },
        body: JSON.stringify(geminiDraftBody(request, context)),
      },
    };
  }

  if (request.provider === "claude") {
    return {
      url: PROVIDER_ENDPOINTS.claude,
      init: {
        method: "POST",
        headers: {
          "Anthropic-Version": "2023-06-01",
          "Content-Type": "application/json",
          "X-Api-Key": apiKey,
        },
        body: JSON.stringify(claudeDraftBody(request, context)),
      },
    };
  }

  const compatibleBody = responseCompatibleBody(request, context);
  const body = request.provider === "openai"
    ? buildOpenAiRequest(request, context)
    : request.provider === "qwen"
      ? { ...compatibleBody, reasoning: { effort: "none" }, store: false }
      : { ...compatibleBody, reasoning: { effort: "none" } };

  return {
    url: PROVIDER_ENDPOINTS[request.provider],
    init: {
      method: "POST",
      headers: {
        ...bearerHeaders(apiKey),
        ...(request.provider === "qwen" ? { "X-DashScope-Session-Cache": "disable" } : {}),
      },
      body: JSON.stringify(body),
    },
  };
}

export function buildGeminiEvidenceReviewRequest(
  model: string,
  context: EvidenceReviewContext,
  evidencePart: GeminiEvidencePart,
  apiKey: string,
): ProviderHttpRequest {
  return {
    url: `${PROVIDER_ENDPOINTS.gemini}/${encodeURIComponent(model)}:generateContent`,
    init: {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "X-Goog-Api-Key": apiKey,
        "X-Goog-Api-Client": "pdt-quality/1.0",
      },
      body: JSON.stringify({
        systemInstruction: {
          parts: [{ text: buildEvidenceReviewInstructions() }],
        },
        contents: [{
          role: "user",
          parts: [
            { text: `DỮ LIỆU ĐỐI CHIẾU:\n${JSON.stringify(context)}` },
            evidencePart,
          ],
        }],
        generationConfig: {
          maxOutputTokens: 8_192,
          responseMimeType: "application/json",
          responseJsonSchema: evidenceReviewJsonSchema(),
          ...(model.startsWith("gemini-3") ? { thinkingConfig: { thinkingLevel: "low" } } : {}),
        },
      }),
    },
  };
}

export function buildProviderConnectionRequest(
  request: AiConnectionRequest,
  apiKey: string,
): ProviderHttpRequest {
  if (request.provider === "gemini") {
    return {
      url: `${PROVIDER_ENDPOINTS.gemini}/${encodeURIComponent(request.model)}`,
      init: {
        method: "GET",
        headers: {
          "X-Goog-Api-Key": apiKey,
          "X-Goog-Api-Client": "pdt-quality/1.0",
        },
      },
    };
  }

  if (request.provider === "claude") {
    return {
      url: PROVIDER_ENDPOINTS.claude,
      init: {
        method: "POST",
        headers: {
          "Anthropic-Version": "2023-06-01",
          "Content-Type": "application/json",
          "X-Api-Key": apiKey,
        },
        body: JSON.stringify({
          model: request.model,
          max_tokens: 16,
          messages: [{ role: "user", content: "Chỉ trả lời OK." }],
        }),
      },
    };
  }

  return {
    url: PROVIDER_ENDPOINTS[request.provider],
    init: {
      method: "POST",
      headers: {
        ...bearerHeaders(apiKey),
        ...(request.provider === "qwen" ? { "X-DashScope-Session-Cache": "disable" } : {}),
      },
      body: JSON.stringify({
        model: request.model,
        input: "Chỉ trả lời OK.",
        max_output_tokens: 16,
        ...(["openai", "qwen"].includes(request.provider) ? { store: false } : {}),
        ...(["deepseek", "qwen"].includes(request.provider)
          ? { reasoning: { effort: "none" } }
          : {}),
      }),
    },
  };
}

function extractGeminiOutputText(value: unknown) {
  if (!value || typeof value !== "object") return "";
  const candidates = (value as { candidates?: unknown }).candidates;
  if (!Array.isArray(candidates)) return "";

  for (const candidate of candidates) {
    if (!candidate || typeof candidate !== "object") continue;
    const content = (candidate as { content?: unknown }).content;
    if (!content || typeof content !== "object") continue;
    const parts = (content as { parts?: unknown }).parts;
    if (!Array.isArray(parts)) continue;
    for (const part of parts) {
      if (part && typeof part === "object" && typeof (part as { text?: unknown }).text === "string") {
        return (part as { text: string }).text;
      }
    }
  }

  return "";
}

function extractClaudeOutputText(value: unknown) {
  if (!value || typeof value !== "object") return "";
  const content = (value as { content?: unknown }).content;
  if (!Array.isArray(content)) return "";

  for (const part of content) {
    if (!part || typeof part !== "object") continue;
    const candidate = part as { type?: unknown; text?: unknown };
    if (candidate.type === "text" && typeof candidate.text === "string") {
      return candidate.text;
    }
  }

  return "";
}

export function extractProviderOutputText(provider: AiProvider, value: unknown) {
  if (provider === "gemini") return extractGeminiOutputText(value);
  if (provider === "claude") return extractClaudeOutputText(value);
  return extractOpenAiOutputText(value);
}

export function isProviderConnectionResponseValid(provider: AiProvider, value: unknown) {
  if (provider !== "gemini") {
    return Boolean(extractProviderOutputText(provider, value).trim());
  }

  if (!value || typeof value !== "object" || Array.isArray(value)) return false;
  const model = value as { name?: unknown; supportedGenerationMethods?: unknown };
  return typeof model.name === "string"
    && model.name.startsWith("models/")
    && Array.isArray(model.supportedGenerationMethods)
    && model.supportedGenerationMethods.includes("generateContent");
}

function serializedProviderError(value: unknown) {
  if (value === undefined) return "";

  try {
    return JSON.stringify(value).toLowerCase();
  } catch {
    return "";
  }
}

export function providerApiError(provider: AiProvider, status: number, value?: unknown) {
  const label = getAiProviderDefinition(provider).label;
  const details = serializedProviderError(value);

  if (provider === "gemini") {
    if (details.includes("reported as leaked") || details.includes("key was leaked")) {
      return apiErrors.unauthorized(
        "API key Google Gemini đã bị Google chặn vì có dấu hiệu bị lộ. Hãy tạo auth key mới trong Google AI Studio.",
      );
    }
    if (
      details.includes("api_key_invalid")
      || details.includes("api key not valid")
      || details.includes("invalid api key")
    ) {
      return apiErrors.unauthorized(
        "API key Google Gemini không hợp lệ. Hãy tạo auth key mới trong Google AI Studio rồi thử lại.",
      );
    }
    if (details.includes("unrestricted") || details.includes("standard key")) {
      return apiErrors.unauthorized(
        "Google không còn chấp nhận loại API key này. Hãy tạo auth key mới hoặc giới hạn key cho Gemini API.",
      );
    }
    if (
      details.includes("failed_precondition")
      || details.includes("billing")
      || details.includes("free tier is not available")
    ) {
      return apiErrors.unprocessable(
        "Dự án Google chưa đáp ứng điều kiện sử dụng Gemini API. Hãy kiểm tra billing và khu vực trong Google AI Studio.",
      );
    }
    if (
      details.includes("service_disabled")
      || details.includes("generative language api has not been used")
      || details.includes("generativelanguage.googleapis.com is disabled")
    ) {
      return apiErrors.unprocessable(
        "Gemini API chưa được bật cho dự án của API key này. Hãy bật Generative Language API rồi thử lại.",
      );
    }
  }

  if (status === 401 || status === 403) {
    return apiErrors.unauthorized(`API key ${label} không hợp lệ hoặc không có quyền dùng mô hình đã chọn.`);
  }
  if (status === 402) {
    return apiErrors.unprocessable(`Tài khoản ${label} không đủ hạn mức hoặc số dư để gọi mô hình.`);
  }
  if (status === 429) {
    return new ApiError(429, "AI_PROVIDER_RATE_LIMITED", `${label} đang giới hạn tần suất. Vui lòng thử lại sau.`);
  }
  if (status === 400 || status === 404 || status === 422) {
    return apiErrors.unprocessable(`Mô hình hoặc cấu hình ${label} không hợp lệ.`);
  }
  return apiErrors.internal(`${label} đang không khả dụng. Vui lòng thử lại sau.`);
}
