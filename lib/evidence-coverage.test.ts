import { describe, expect, it } from "vitest";
import { buildCoverage, coverageStatus, type CoverageRow } from "./evidence-coverage";

function row(overrides: Partial<CoverageRow>): CoverageRow {
  return {
    la_bat_buoc: false,
    ma_tieu_chi: "1.1",
    nam_bat_dau: 2026,
    so_hop_le: 0,
    so_minh_chung: 0,
    ten_tieu_chi: "Tiêu chí 1.1",
    tieu_chi_id: "c1",
    tieu_chuan_so: 1,
    tieu_chuan_ten: "Tổ chức và quản lý",
    ...overrides,
  };
}

describe("độ phủ minh chứng", () => {
  it("phân loại ô theo số minh chứng và số minh chứng hợp lệ", () => {
    expect(coverageStatus(0, 0)).toBe("thieu");
    expect(coverageStatus(2, 0)).toBe("chua_hop_le");
    expect(coverageStatus(2, 1)).toBe("du");
  });

  it("gom theo Tiêu chuẩn, năm học giảm dần và đếm ô còn thiếu theo năm", () => {
    const coverage = buildCoverage([
      row({ nam_bat_dau: 2024, so_hop_le: 1, so_minh_chung: 1 }),
      row({ nam_bat_dau: 2026, so_hop_le: 0, so_minh_chung: 0 }),
      row({ nam_bat_dau: 2025, so_hop_le: 0, so_minh_chung: 2 }),
      row({ ma_tieu_chi: "2.1", tieu_chi_id: "c2", tieu_chuan_so: 2, tieu_chuan_ten: "Hạ tầng", nam_bat_dau: 2026, so_hop_le: 1, so_minh_chung: 1 }),
    ]);

    expect(coverage.years).toEqual([2026, 2025, 2024]);
    expect(coverage.criteriaCount).toBe(2);
    expect(coverage.standards.map((standard) => standard.so)).toEqual([1, 2]);
    expect(coverage.standards[0].criteria[0].cells.map((cell) => cell.year)).toEqual([2026, 2025, 2024]);
    expect(coverage.missingByYear).toEqual({ 2025: 1, 2026: 1 });
  });

  it("danh sách rỗng cho kết quả rỗng", () => {
    const coverage = buildCoverage([]);
    expect(coverage.years).toEqual([]);
    expect(coverage.standards).toEqual([]);
  });
});
