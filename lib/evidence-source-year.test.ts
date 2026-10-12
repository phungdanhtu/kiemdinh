import { describe, expect, it } from "vitest";
import {
  isSourceYearInWindow,
  sourceYearLabel,
  sourceYearOptions,
  startYearFromSchoolYearName,
  windowDescription,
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

  it("từ năm học 2029-2030 chỉ còn năm học hiện tại", () => {
    expect(sourceYearOptions("2029-2030", 0).map((option) => option.value)).toEqual([2029]);
    expect(sourceYearOptions("2027-2028", 3).map((option) => option.value)).toEqual([2027, 2026, 2025, 2024]);
    expect(isSourceYearInWindow("2029-2030", 2028, 0)).toBe(false);
    expect(isSourceYearInWindow("2029-2030", 2029, 0)).toBe(true);
    expect(windowDescription(0)).toContain("năm học hiện tại");
    expect(windowDescription(3)).toContain("3 năm học liền kề");
  });

  it("kiểm tra cửa sổ 3 năm", () => {
    expect(isSourceYearInWindow("2026-2027", 2023)).toBe(true);
    expect(isSourceYearInWindow("2026-2027", 2022)).toBe(false);
    expect(isSourceYearInWindow("2026-2027", 2027)).toBe(false);
    expect(sourceYearLabel(2024)).toBe("2024-2025");
  });
});
