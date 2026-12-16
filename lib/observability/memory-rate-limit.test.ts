import { describe, expect, it } from "vitest";
import { createMemoryRateLimiter } from "./memory-rate-limit";

function make(overrides: Partial<Parameters<typeof createMemoryRateLimiter>[0]> = {}) {
  let time = 1_000;
  const limiter = createMemoryRateLimiter({
    perKeyLimit: 3,
    globalLimit: 100,
    windowMs: 60_000,
    maxKeys: 100,
    now: () => time,
    ...overrides,
  });
  return {
    limiter,
    advance(ms: number) {
      time += ms;
    },
  };
}

describe("createMemoryRateLimiter", () => {
  it("cho phép đến ngưỡng theo khóa rồi từ chối", () => {
    const { limiter } = make();
    expect([1, 2, 3, 4].map(() => limiter.allow("a"))).toEqual([true, true, true, false]);
  });

  it("đếm riêng từng khóa", () => {
    const { limiter } = make();
    for (let i = 0; i < 3; i += 1) limiter.allow("a");
    expect(limiter.allow("a")).toBe(false);
    expect(limiter.allow("b")).toBe(true);
  });

  it("mở lại sau khi hết cửa sổ", () => {
    const { limiter, advance } = make();
    for (let i = 0; i < 3; i += 1) limiter.allow("a");
    expect(limiter.allow("a")).toBe(false);
    advance(60_000);
    expect(limiter.allow("a")).toBe(true);
  });

  it("chặn tổng khi đổi khóa liên tục (khóa giả)", () => {
    const { limiter } = make({ globalLimit: 5 });
    const results = Array.from({ length: 8 }, (_, i) => limiter.allow(`k${i}`));
    expect(results.filter(Boolean)).toHaveLength(5);
    expect(results.slice(5)).toEqual([false, false, false]);
  });

  it("từ chối khóa mới khi bảng đầy và chưa có mục hết hạn", () => {
    const { limiter } = make({ maxKeys: 2 });
    expect(limiter.allow("a")).toBe(true);
    expect(limiter.allow("b")).toBe(true);
    expect(limiter.allow("c")).toBe(false);
    expect(limiter.allow("a")).toBe(true);
  });

  it("dọn mục hết hạn để nhận khóa mới", () => {
    const { limiter, advance } = make({ maxKeys: 2 });
    limiter.allow("a");
    limiter.allow("b");
    advance(60_000);
    expect(limiter.allow("c")).toBe(true);
  });

  it("lần từ chối không tăng bộ đếm tổng", () => {
    const { limiter } = make({ globalLimit: 4 });
    for (let i = 0; i < 3; i += 1) limiter.allow("a");
    for (let i = 0; i < 10; i += 1) limiter.allow("a");
    expect(limiter.allow("b")).toBe(true);
  });
});
