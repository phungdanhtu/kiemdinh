import { NextRequest } from "next/server";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const supabaseMock = vi.hoisted(() => ({
  getUser: vi.fn(),
  rpc: vi.fn(),
}));

vi.mock("@supabase/supabase-js", () => ({
  createClient: vi.fn(() => ({
    auth: { getUser: supabaseMock.getUser },
    rpc: supabaseMock.rpc,
  })),
}));

import { isRequestId } from "@/lib/observability/request-context";
import { GET } from "./route";

const originalUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
const originalKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
const originalToken = process.env.HEALTH_CHECK_TOKEN;
const TOKEN = "monitor-token-for-tests";

function healthRequest(init?: { headers?: Record<string, string> }) {
  return new NextRequest("https://app.test/api/health", {
    headers: { authorization: `Bearer ${TOKEN}`, ...init?.headers },
  });
}

describe("GET /api/health", () => {
  beforeEach(() => {
    process.env.NEXT_PUBLIC_SUPABASE_URL = "https://project.supabase.test";
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY = "secret-publishable-key";
    process.env.HEALTH_CHECK_TOKEN = TOKEN;
    supabaseMock.getUser.mockReset();
    supabaseMock.rpc.mockReset();
  });

  afterEach(() => {
    vi.restoreAllMocks();
    process.env.NEXT_PUBLIC_SUPABASE_URL = originalUrl;
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY = originalKey;
    if (originalToken === undefined) delete process.env.HEALTH_CHECK_TOKEN;
    else process.env.HEALTH_CHECK_TOKEN = originalToken;
  });

  it("trả readiness đạt và không lộ URL hoặc API key", async () => {
    const fetchSpy = vi.spyOn(globalThis, "fetch").mockResolvedValue(
      new Response('{"name":"GoTrue"}', { status: 200 }),
    );
    const requestId = "123e4567-e89b-42d3-a456-426614174000";
    const response = await GET(healthRequest({ headers: { "x-request-id": requestId } }));
    const payload = await response.json() as {
      checks: Record<string, string>;
      requestId: string;
      status: string;
    };
    const responseRequestId = response.headers.get("x-request-id");
    const serialized = JSON.stringify(payload);

    expect(response.status).toBe(200);
    expect(response.headers.get("cache-control")).toBe("no-store");
    expect(isRequestId(responseRequestId)).toBe(true);
    expect(responseRequestId).not.toBe(requestId);
    expect(payload.requestId).toBe(responseRequestId);
    expect(payload).toMatchObject({
      status: "ok",
      checks: {
        application: "ok",
        database: "ok",
        storage: "ok",
        supabaseAuth: "ok",
      },
    });
    expect(fetchSpy).toHaveBeenCalledTimes(3);
    expect(serialized).not.toContain("project.supabase.test");
    expect(serialized).not.toContain("secret-publishable-key");
  });

  it("trả 503 khi Supabase không sẵn sàng", async () => {
    vi.spyOn(console, "error").mockImplementation(() => undefined);
    vi.spyOn(globalThis, "fetch")
      .mockResolvedValueOnce(new Response(null, { status: 200 }))
      .mockResolvedValueOnce(new Response(null, { status: 503 }))
      .mockResolvedValueOnce(new Response(null, { status: 200 }));

    const response = await GET(healthRequest());
    const payload = await response.json() as {
      checks: Record<string, string>;
      status: string;
    };

    expect(response.status).toBe(503);
    expect(payload.status).toBe("degraded");
    expect(payload.checks).toMatchObject({
      database: "unavailable",
      storage: "ok",
      supabaseAuth: "ok",
    });
  });
  // RT-005: readiness chi tiết không được mở công khai.
  it("trả 404 và không thăm dò Supabase khi không có thông tin xác thực", async () => {
    const fetchSpy = vi.spyOn(globalThis, "fetch");
    const response = await GET(new NextRequest("https://app.test/api/health"));

    expect(response.status).toBe(404);
    expect(response.headers.get("cache-control")).toBe("no-store");
    expect(fetchSpy).not.toHaveBeenCalled();
  });

  it("trả 404 khi token giám sát sai", async () => {
    supabaseMock.getUser.mockResolvedValue({ data: { user: null }, error: new Error("invalid") });
    const fetchSpy = vi.spyOn(globalThis, "fetch");
    const response = await GET(healthRequest({ headers: { authorization: "Bearer sai-token" } }));

    expect(response.status).toBe(404);
    expect(fetchSpy).not.toHaveBeenCalled();
  });

  it("đóng kín khi chưa cấu hình HEALTH_CHECK_TOKEN: token rỗng hay bất kỳ đều bị từ chối", async () => {
    delete process.env.HEALTH_CHECK_TOKEN;
    supabaseMock.getUser.mockResolvedValue({ data: { user: null }, error: new Error("invalid") });
    const fetchSpy = vi.spyOn(globalThis, "fetch");

    const response = await GET(healthRequest({ headers: { authorization: "Bearer " } }));
    const second = await GET(healthRequest({ headers: { authorization: "Bearer undefined" } }));

    expect(response.status).toBe(404);
    expect(second.status).toBe(404);
    expect(fetchSpy).not.toHaveBeenCalled();
  });

  it("cho Quản trị hệ thống đang đăng nhập xem readiness", async () => {
    supabaseMock.getUser.mockResolvedValue({ data: { user: { id: "admin-1" } }, error: null });
    supabaseMock.rpc.mockResolvedValue({ data: true, error: null });
    vi.spyOn(globalThis, "fetch").mockResolvedValue(new Response("{}", { status: 200 }));

    const response = await GET(healthRequest({ headers: { authorization: "Bearer session-jwt" } }));

    expect(response.status).toBe(200);
    expect(supabaseMock.rpc).toHaveBeenCalledWith("fn_la_quan_tri_he_thong");
  });

  it("từ chối người dùng đã đăng nhập nhưng không phải Quản trị hệ thống", async () => {
    supabaseMock.getUser.mockResolvedValue({ data: { user: { id: "teacher-1" } }, error: null });
    supabaseMock.rpc.mockResolvedValue({ data: false, error: null });
    const fetchSpy = vi.spyOn(globalThis, "fetch");

    const response = await GET(healthRequest({ headers: { authorization: "Bearer session-jwt" } }));

    expect(response.status).toBe(404);
    expect(fetchSpy).not.toHaveBeenCalled();
  });
});
