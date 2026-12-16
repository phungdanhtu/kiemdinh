import { getCloudflareContext } from "@opennextjs/cloudflare";
import { createMemoryRateLimiter } from "./memory-rate-limit";

type RateLimitResult = {
  success: boolean;
};

type RateLimitBinding = {
  limit(options: { key: string }): Promise<RateLimitResult>;
};

// Dự phòng khi chạy ngoài Cloudflare (máy chủ riêng): cùng ngưỡng 20 lần/60 giây
// như binding trong wrangler.jsonc, kèm chặn tổng để khóa giả không lách được.
const fallbackLimiter = createMemoryRateLimiter({
  perKeyLimit: 20,
  globalLimit: 200,
  windowMs: 60_000,
  maxKeys: 1_000,
});

export async function isOperationalAlertAllowed(key: string) {
  try {
    const { env } = await getCloudflareContext({ async: true });
    const limiter = (env as { OBSERVABILITY_RATE_LIMITER?: RateLimitBinding })
      .OBSERVABILITY_RATE_LIMITER;

    if (limiter) {
      const result = await limiter.limit({ key });
      return result.success;
    }
  } catch {
    // Không có ngữ cảnh Cloudflare hoặc binding lỗi: dùng bộ giới hạn trong tiến trình.
  }

  if (process.env.NODE_ENV !== "production") return true;

  // Production luôn có giới hạn (đóng khi vượt), không bao giờ mở tự do.
  return fallbackLimiter.allow(key);
}

export function unauthenticatedAlertKey(request: Pick<Request, "headers">) {
  const forwarded = request.headers.get("x-forwarded-for")?.split(",")[0]?.trim();
  const edgeAddress =
    request.headers.get("cf-connecting-ip") ?? (forwarded || "unknown");
  return `auth-failure:${edgeAddress}`;
}
