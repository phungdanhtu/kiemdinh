import { describe, expect, it } from "vitest";
import {
  canProvisionSchools,
  formatLevels,
  isSupervisorRole,
  supervisionNavigation,
  supervisorScopeLabel,
} from "./types";

describe("tài khoản giám sát", () => {
  it("chỉ nhận hai vai trò giám sát", () => {
    expect(isSupervisorRole("PROVINCE_OFFICER")).toBe(true);
    expect(isSupervisorRole("COMMUNE_OFFICER")).toBe(true);
    expect(isSupervisorRole("PRINCIPAL")).toBe(false);
    expect(isSupervisorRole(null)).toBe(false);
  });

  it("chỉ Sở được tạo trường và mời Hiệu trưởng", () => {
    expect(canProvisionSchools("PROVINCE_OFFICER")).toBe(true);
    expect(canProvisionSchools("COMMUNE_OFFICER")).toBe(false);
    expect(supervisionNavigation("COMMUNE_OFFICER").map((item) => item.href)).toEqual(["/giam-sat"]);
    expect(supervisionNavigation("PROVINCE_OFFICER").map((item) => item.href)).toContain("/giam-sat/truong-moi");
  });

  it("hiển thị phạm vi theo vai trò", () => {
    expect(supervisorScopeLabel({ vai_tro: "PROVINCE_OFFICER", tinh_thanh: "Quảng Ninh", xa_phuong: null })).toBe("Quảng Ninh");
    expect(supervisorScopeLabel({ vai_tro: "COMMUNE_OFFICER", tinh_thanh: "Quảng Ninh", xa_phuong: "Hà Lầm" })).toBe("Hà Lầm, Quảng Ninh");
  });

  it("gộp nhãn cấp học", () => {
    expect(formatLevels(["tieu_hoc", "thcs"])).toBe("Tiểu học, THCS");
  });
});
