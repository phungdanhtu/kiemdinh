import { describe, expect, it } from "vitest";
import {
  isSourceYearInWindow,
  sourceYearLabel,
  sourceYearOptions,
  startYearFromSchoolYearName,
} from "./evidence-source-year";

describe("năm học của minh chứng", () => {
  it("đọc năm bắt đầu từ tên năm học hợp lệ", () => {
    expect(startYearFromSchoolYearName("2026-2027")).toBe(2026);
    expect(startYearFromSchoolYearName("2026-2028")).toBeNull();
    expect(startYearFromSchoolYearName("năm học")).toBeNull();
    expect(startYearFromSchoolYearName(null)).toBeNull();
  });

  it("liệt kê năm học đang đánh giá và 3 năm liền kề trước đó", () => {
    expect(sourceYearOptions("2026-2027").map((option) => option.value)).toEqual([2026, 2025, 2024, 2023]);
    expect(sourceYearOptions("2026-2027")[0].label).toContain("đang đánh giá");
    expect(sourceYearOptions("hỏng")).toEqual([]);
  });

  it("kiểm tra cửa sổ 3 năm", () => {
    expect(isSourceYearInWindow("2026-2027", 2023)).toBe(true);
    expect(isSourceYearInWindow("2026-2027", 2022)).toBe(false);
    expect(isSourceYearInWindow("2026-2027", 2027)).toBe(false);
    expect(sourceYearLabel(2024)).toBe("2024-2025");
  });
});
