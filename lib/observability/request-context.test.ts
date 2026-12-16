import { describe, expect, it } from "vitest";
import {
  getRequestContext,
  isRequestId,
  isSameOriginRequest,
  withRequestId,
} from "./request-context";

describe("request context", () => {
  it("không tin request ID hợp lệ do client gửi vào", () => {
    const requestId = "123e4567-e89b-42d3-a456-426614174000";
    const request = new Request("https://app.test/api/health?secret=hidden", {
      headers: { "x-request-id": requestId },
    });

    const context = getRequestContext(request);

    expect(context.route).toBe("/api/health");
    expect(isRequestId(context.requestId)).toBe(true);
    expect(context.requestId).not.toBe(requestId);
  });

  it("tạo UUID mới khi header không hợp lệ", () => {
    const request = new Request("https://app.test/api/health", {
      headers: { "x-request-id": "javascript:token=secret" },
    });
    const context = getRequestContext(request);

    expect(isRequestId(context.requestId)).toBe(true);
    expect(context.requestId).not.toBe("javascript:token=secret");
  });

  it("gắn request ID của server vào response", () => {
    const requestId = crypto.randomUUID();
    const response = withRequestId(new Response("ok"), requestId);

    expect(response.headers.get("x-request-id")).toBe(requestId);
  });

  describe("isSameOriginRequest", () => {
    const req = (url: string, headers: Record<string, string>) => ({
      url,
      headers: new Headers(headers),
    });

    it("chấp nhận Origin trùng origin của request.url", () => {
      expect(
        isSameOriginRequest(req("https://app.test/api/x", { origin: "https://app.test" })),
      ).toBe(true);
    });

    it("từ chối khi thiếu Origin", () => {
      expect(isSameOriginRequest(req("https://app.test/api/x", {}))).toBe(false);
    });

    it("từ chối Origin của trang khác", () => {
      expect(
        isSameOriginRequest(req("https://app.test/api/x", { origin: "https://evil.test" })),
      ).toBe(false);
    });

    it("sau reverse proxy: request.url là localhost nội bộ nhưng Origin khớp Host/X-Forwarded-*", () => {
      const url = "http://localhost:4101/api/x";
      expect(
        isSameOriginRequest(
          req(url, {
            origin: "https://app.nenqa.vn",
            host: "app.nenqa.vn",
            "x-forwarded-host": "app.nenqa.vn",
            "x-forwarded-proto": "https",
          }),
        ),
      ).toBe(true);
      expect(
        isSameOriginRequest(
          req(url, { origin: "https://app.nenqa.vn", "x-forwarded-host": "app.nenqa.vn", "x-forwarded-proto": "https" }),
        ),
      ).toBe(true);
    });

    it("sau reverse proxy: vẫn từ chối Origin khác tên miền công khai", () => {
      expect(
        isSameOriginRequest(
          req("http://localhost:4101/api/x", {
            origin: "https://evil.test",
            host: "app.nenqa.vn",
            "x-forwarded-host": "app.nenqa.vn",
            "x-forwarded-proto": "https",
          }),
        ),
      ).toBe(false);
    });

    it("từ chối khi khác giao thức (http so với https)", () => {
      expect(
        isSameOriginRequest(
          req("http://localhost:4101/api/x", {
            origin: "http://app.nenqa.vn",
            host: "app.nenqa.vn",
            "x-forwarded-proto": "https",
          }),
        ),
      ).toBe(false);
    });

    it("từ chối giao thức lạ trong X-Forwarded-Proto và Host không hợp lệ", () => {
      expect(
        isSameOriginRequest(
          req("http://localhost:4101/api/x", {
            origin: "javascript://app.nenqa.vn",
            host: "app.nenqa.vn",
            "x-forwarded-proto": "javascript",
          }),
        ),
      ).toBe(false);
      expect(
        isSameOriginRequest(
          req("http://localhost:4101/api/x", { origin: "https://app.nenqa.vn", host: "bad host" }),
        ),
      ).toBe(false);
    });
  });
});
