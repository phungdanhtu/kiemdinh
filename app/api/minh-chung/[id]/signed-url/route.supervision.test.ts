import { createClient } from "@supabase/supabase-js";
import { NextRequest } from "next/server";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { POST } from "./route";

vi.mock("@supabase/supabase-js", () => ({ createClient: vi.fn() }));

const evidenceId = "8f6f40d1-e3fe-4eb0-a576-801367e1d9b1";

function mockSupabase(evidenceResult: { data: unknown; error: { code?: string; message: string } | null }) {
  const from = vi.fn();
  const createSignedUrl = vi.fn().mockResolvedValue({ data: { signedUrl: "https://storage.test/signed" }, error: null });
  const rpc = vi.fn(async (name: string) => {
    if (name === "fn_kiem_tra_gioi_han_api") {
      return { data: [{ duoc_phep: true, con_lai: 59, thu_lai_sau_giay: 60 }], error: null };
    }

    if (name === "fn_giam_sat_mo_minh_chung") return evidenceResult;
    return { data: null, error: null };
  });

  vi.mocked(createClient).mockReturnValue({
    auth: { getUser: vi.fn().mockResolvedValue({ data: { user: { id: "supervisor-1" } }, error: null }) },
    from,
    rpc,
    storage: { from: vi.fn(() => ({ createSignedUrl })) },
  } as never);

  return { createSignedUrl, from, rpc };
}

function call() {
  const request = new NextRequest(`http://localhost/api/minh-chung/${evidenceId}/signed-url?scope=giam-sat`, {
    method: "POST",
    headers: { authorization: "Bearer token" },
  });
  return POST(request, { params: Promise.resolve({ id: evidenceId }) });
}

describe("API signed URL minh chứng cho tài khoản giám sát", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    process.env.NEXT_PUBLIC_SUPABASE_URL = "https://supabase.test";
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY = "anon-key";
  });

  it("mở minh chứng qua hàm giám sát, không đọc trực tiếp bảng minh chứng", async () => {
    const { createSignedUrl, from, rpc } = mockSupabase({
      data: [{ id: evidenceId, co_so_id: "school-1", storage_path: "school-1/year-1/file.pdf", duong_dan: null }],
      error: null,
    });

    const response = await call();

    expect(response.status).toBe(200);
    expect(await response.json()).toEqual({ signedUrl: "https://storage.test/signed" });
    expect(rpc).toHaveBeenCalledWith("fn_giam_sat_mo_minh_chung", { p_minh_chung_id: evidenceId });
    expect(from).not.toHaveBeenCalled();
    expect(createSignedUrl).toHaveBeenCalledWith("school-1/year-1/file.pdf", 600);
  });

  it("từ chối minh chứng ngoài phạm vi giám sát", async () => {
    const { createSignedUrl } = mockSupabase({
      data: null,
      error: { code: "42501", message: "Bạn không có quyền xem dữ liệu của đơn vị này." },
    });

    const response = await call();

    expect(response.status).toBe(403);
    expect(createSignedUrl).not.toHaveBeenCalled();
  });
});
