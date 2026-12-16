import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const getCloudflareContext = vi.fn();
vi.mock("@opennextjs/cloudflare", () => ({ getCloudflareContext }));

async function load() {
  vi.resetModules();
  return import("./edge-rate-limit");
}

describe("isOperationalAlertAllowed", () => {
  beforeEach(() => {
    getCloudflareContext.mockReset();
  });
  afterEach(() => {
    vi.unstubAllEnvs();
  });

  it("dùng binding Cloudflare khi có", async () => {
    vi.stubEnv("NODE_ENV", "production");
    const limit = vi.fn().mockResolvedValue({ success: false });
    getCloudflareContext.mockResolvedValue({
      env: { OBSERVABILITY_RATE_LIMITER: { limit } },
    });
    const { isOperationalAlertAllowed } = await load();
    expect(await isOperationalAlertAllowed("k")).toBe(false);
    expect(limit).toHaveBeenCalledWith({ key: "k" });
  });

  it("production không có binding: dùng bộ giới hạn trong tiến trình, đóng khi vượt 20 lần", async () => {
    vi.stubEnv("NODE_ENV", "production");
    getCloudflareContext.mockResolvedValue({ env: {} });
    const { isOperationalAlertAllowed } = await load();
    const results: boolean[] = [];
    for (let i = 0; i < 22; i += 1) results.push(await isOperationalAlertAllowed("same"));
    expect(results.filter(Boolean)).toHaveLength(20);
    expect(results.slice(20)).toEqual([false, false]);
  });

  it("production gặp lỗi ngữ cảnh Cloudflare: vẫn dùng bộ trong tiến trình, không trả 429 cho mọi báo cáo", async () => {
    vi.stubEnv("NODE_ENV", "production");
    getCloudflareContext.mockRejectedValue(new Error("no cloudflare context"));
    const { isOperationalAlertAllowed } = await load();
    expect(await isOperationalAlertAllowed("a")).toBe(true);
  });

  it("không phải production và không có binding: cho phép", async () => {
    vi.stubEnv("NODE_ENV", "development");
    getCloudflareContext.mockResolvedValue({ env: {} });
    const { isOperationalAlertAllowed } = await load();
    for (let i = 0; i < 30; i += 1) {
      expect(await isOperationalAlertAllowed("dev")).toBe(true);
    }
  });
});

describe("unauthenticatedAlertKey", () => {
  it("ưu tiên cf-connecting-ip, rồi x-forwarded-for, rồi unknown", async () => {
    const { unauthenticatedAlertKey } = await load();
    const h = (init: Record<string, string>) => ({ headers: new Headers(init) });
    expect(
      unauthenticatedAlertKey(h({ "cf-connecting-ip": "1.1.1.1", "x-forwarded-for": "2.2.2.2" })),
    ).toBe("auth-failure:1.1.1.1");
    expect(unauthenticatedAlertKey(h({ "x-forwarded-for": "2.2.2.2, 3.3.3.3" }))).toBe(
      "auth-failure:2.2.2.2",
    );
    expect(unauthenticatedAlertKey(h({}))).toBe("auth-failure:unknown");
  });
});
