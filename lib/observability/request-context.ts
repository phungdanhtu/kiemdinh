export const REQUEST_ID_HEADER = "x-request-id";

const REQUEST_ID_PATTERN =
  /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

export function isRequestId(value: unknown): value is string {
  return typeof value === "string" && REQUEST_ID_PATTERN.test(value);
}

export function createRequestId() {
  return crypto.randomUUID();
}

export function withRequestId(response: Response, requestId: string) {
  response.headers.set(REQUEST_ID_HEADER, requestId);
  return response;
}

export function getRequestContext(request: Pick<Request, "headers" | "url">) {
  return {
    // API tự cấp ID tại biên xử lý; không tin cả UUID có hình thức hợp lệ từ client.
    requestId: createRequestId(),
    route: new URL(request.url).pathname,
  };
}

export function isSameOriginRequest(
  request: Pick<Request, "headers" | "url">,
) {
  const origin = request.headers.get("origin");

  if (!origin) {
    return false;
  }

  try {
    const originUrl = new URL(origin).origin;
    const requestUrl = new URL(request.url);

    if (originUrl === requestUrl.origin) {
      return true;
    }

    // Chạy sau reverse proxy (Caddy trên máy chủ riêng): Next standalone dựng
    // request.url từ địa chỉ nghe nội bộ (http://localhost:PORT), không phải tên miền
    // công khai. Trình duyệt luôn gửi Host đúng tên miền và trang khác không giả được
    // Host, nên so Origin với Host/X-Forwarded-* vẫn chống được CSRF.
    const firstValue = (name: string) =>
      request.headers.get(name)?.split(",")[0]?.trim() || null;
    const publicHost = firstValue("x-forwarded-host") ?? firstValue("host");
    const publicProto = firstValue("x-forwarded-proto") ?? requestUrl.protocol.replace(":", "");

    if (!publicHost || (publicProto !== "http" && publicProto !== "https")) {
      return false;
    }

    return originUrl === new URL(`${publicProto}://${publicHost}`).origin;
  } catch {
    return false;
  }
}
