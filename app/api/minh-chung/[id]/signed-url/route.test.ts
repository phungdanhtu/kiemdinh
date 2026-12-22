import { createClient } from "@supabase/supabase-js";
import { NextRequest } from "next/server";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { POST } from "./route";

vi.mock("@supabase/supabase-js", () => ({ createClient: vi.fn() }));

const evidenceId = "8f6f40d1-e3fe-4eb0-a576-801367e1d9b1";

function mockSupabase(options: {
  adminEvidence?: { id: string; co_so_id: string; storage_path: string | null; duong_dan: string | null } | null;
  adminEvidenceError?: { code?: string; message: string } | null;
  evidence?: { id: string; co_so_id: string; storage_path: string | null; duong_dan?: string | null } | null;
  evidenceError?: { message: string } | null;
  signedUrl?: string | null;
  signedUrlError?: { message: string } | null;
  rateLimited?: boolean;
  userError?: { message: string } | null;
} = {}) {
  const query = {
    select: vi.fn(),
    eq: vi.fn(),
    maybeSingle: vi.fn().mockResolvedValue({
      data: options.evidence === undefined
        ? { id: evidenceId, co_so_id: "school-1", storage_path: "school-1/year-1/file.pdf" }
        : options.evidence,
      error: options.evidenceError ?? null,
    }),
  };
  query.select.mockReturnValue(query);
  query.eq.mockReturnValue(query);

  const createSignedUrl = vi.fn().mockResolvedValue({
    data: options.signedUrl === null ? null : { signedUrl: options.signedUrl ?? "https://storage.test/signed" },
    error: options.signedUrlError ?? null,
  });
  const rpc = vi.fn(async (name: string) => {
    if (name === "fn_kiem_tra_gioi_han_api") {
      return {
        data: [{
          duoc_phep: !options.rateLimited,
          con_lai: options.rateLimited ? 0 : 59,
          thu_lai_sau_giay: 60,
        }],
        error: null,
      };
    }

    if (name === "fn_admin_mo_minh_chung") {
      return {
        data: options.adminEvidence === undefined
          ? [{ id: evidenceId, co_so_id: "school-2", storage_path: "school-2/year-1/file.pdf", duong_dan: null }]
          : options.adminEvidence
            ? [options.adminEvidence]
            : [],
        error: options.adminEvidenceError ?? null,
      };
    }

    return { data: null, error: null };
  });
  const client = {
    auth: {
      getUser: vi.fn().mockResolvedValue({
        data: options.userError ? { user: null } : { user: { id: "user-1" } },
        error: options.userError ?? null,
      }),
    },
    from: vi.fn(() => query),
    storage: { from: vi.fn(() => ({ createSignedUrl })) },
    rpc,
  };
  vi.mocked(createClient).mockReturnValue(client as never);
  return { createSignedUrl, rpc };
}

function callRoute(withAuth = true, id = evidenceId, systemAdminAccess = false) {
  const scope = systemAdminAccess ? "?scope=system-admin" : "";
  const request = new NextRequest(`http://localhost/api/minh-chung/${id}/signed-url${scope}`, {
    method: "POST",
    headers: withAuth ? { authorization: "Bearer token" } : undefined,
  });
  return POST(request, { params: Promise.resolve({ id }) });
}

describe("API signed URL minh chứng", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    process.env.NEXT_PUBLIC_SUPABASE_URL = "https://supabase.test";
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY = "anon-key";
  });

  it("yêu cầu đăng nhập", async () => {
    const response = await callRoute(false);
    expect(response.status).toBe(401);
    // RT-006: kể cả phản hồi lỗi cũng không được lưu đệm.
    expect(response.headers.get("cache-control")).toBe("no-store, private");
    expect(await response.json()).toMatchObject({ code: "UNAUTHORIZED" });
  });

  it("từ chối id không phải UUID trước khi truy vấn", async () => {
    const response = await callRoute(true, "evidence-1");

    expect(response.status).toBe(422);
    expect(createClient).not.toHaveBeenCalled();
  });

  it("không làm lộ minh chứng không hiển thị qua RLS dù biết UUID", async () => {
    mockSupabase({ evidence: null });
    const response = await callRoute();

    expect(response.status).toBe(404);
  });

  it("không tạo URL cho bản ghi không có tệp Storage", async () => {
    mockSupabase({ evidence: { id: evidenceId, co_so_id: "school-1", storage_path: null } });
    const response = await callRoute();

    expect(response.status).toBe(400);
    expect(await response.json()).toMatchObject({ code: "BAD_REQUEST" });
  });

  it("tạo URL 10 phút nhưng không ghi nhật ký đọc", async () => {
    const { createSignedUrl, rpc } = mockSupabase();
    const response = await callRoute();

    expect(response.status).toBe(200);
    // RT-006: signed URL không được lưu đệm ở trình duyệt hay proxy.
    expect(response.headers.get("cache-control")).toBe("no-store, private");
    expect(response.headers.get("pragma")).toBe("no-cache");
    expect(createSignedUrl).toHaveBeenCalledWith("school-1/year-1/file.pdf", 600);
    expect(rpc).not.toHaveBeenCalledWith("fn_log_user_access", expect.anything());
    expect(rpc).toHaveBeenCalledWith("fn_kiem_tra_gioi_han_api", {
      p_hanh_dong: "evidence_signed_url",
    });
    expect(await response.json()).toEqual({ signedUrl: "https://storage.test/signed" });
  });

  it("cho Quản trị hệ thống mở tệp của trường qua RPC có ghi nhật ký", async () => {
    const { createSignedUrl, rpc } = mockSupabase();
    const response = await callRoute(true, evidenceId, true);

    expect(response.status).toBe(200);
    expect(rpc).toHaveBeenCalledWith("fn_admin_mo_minh_chung", {
      p_minh_chung_id: evidenceId,
    });
    expect(createSignedUrl).toHaveBeenCalledWith("school-2/year-1/file.pdf", 600);
  });

  it("cho Quản trị hệ thống mở liên kết điện tử hợp lệ", async () => {
    mockSupabase({
      adminEvidence: {
        id: evidenceId,
        co_so_id: "school-2",
        storage_path: null,
        duong_dan: "https://example.test/evidence",
      },
    });
    const response = await callRoute(true, evidenceId, true);

    expect(response.status).toBe(200);
    expect(await response.json()).toEqual({ externalUrl: "https://example.test/evidence" });
  });

  it("từ chối phạm vi quản trị khi người dùng không có vai trò hệ thống", async () => {
    mockSupabase({
      adminEvidence: null,
      adminEvidenceError: { code: "42501", message: "forbidden" },
    });
    const response = await callRoute(true, evidenceId, true);

    expect(response.status).toBe(403);
    expect(await response.json()).toMatchObject({ code: "FORBIDDEN" });
  });

  it("trả 429 và không tạo signed URL khi vượt giới hạn", async () => {
    const { createSignedUrl } = mockSupabase({ rateLimited: true });
    const response = await callRoute();

    expect(response.status).toBe(429);
    expect(response.headers.get("retry-after")).toBe("60");
    expect(createSignedUrl).not.toHaveBeenCalled();
  });

  it("phát cảnh báo Storage nhưng không ghi signed URL hoặc lỗi gốc", async () => {
    const spy = vi.spyOn(console, "error").mockImplementation(() => undefined);
    mockSupabase({
      signedUrl: null,
      signedUrlError: { message: "token=secret at https://storage.test/file" },
    });

    const response = await callRoute();
    const alert = spy.mock.calls
      .map(([entry]) => entry as Record<string, unknown>)
      .find((entry) => entry.alertType === "STORAGE_FAILURE");
    const serialized = JSON.stringify(alert);

    expect(response.status).toBe(403);
    expect(alert).toMatchObject({
      event: "evidence_signed_url_storage_failed",
      operation: "create_signed_url",
    });
    expect(serialized).not.toContain("storage.test");
    expect(serialized).not.toContain("token=secret");
    spy.mockRestore();
  });
});
