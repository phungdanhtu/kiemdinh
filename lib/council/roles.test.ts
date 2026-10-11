import { describe, expect, it } from "vitest";
import {
  COUNCIL_ROLES,
  assignableCouncilRoles,
  councilRoleOrder,
  isGroupRole,
  isLeadershipRole,
  systemRoleForCouncilRole,
} from "./roles";

describe("chức danh hội đồng tự đánh giá", () => {
  it("có đủ bảy chức danh theo Thông tư", () => {
    expect(COUNCIL_ROLES.map((role) => role.code)).toEqual([
      "chu_tich",
      "pho_chu_tich",
      "thu_ky_tong_hop",
      "nhom_truong",
      "nhom_pho",
      "thu_ky_nhom",
      "uy_vien",
    ]);
  });

  it("chỉ Chủ tịch và Phó Chủ tịch là chỉ định lãnh đạo", () => {
    expect(isLeadershipRole("chu_tich")).toBe(true);
    expect(isLeadershipRole("pho_chu_tich")).toBe(true);
    expect(isLeadershipRole("thu_ky_tong_hop")).toBe(false);
    expect(assignableCouncilRoles(false).map((role) => role.code)).not.toContain("chu_tich");
    expect(assignableCouncilRoles(true)).toHaveLength(7);
  });

  it("chức danh nhóm bắt buộc gắn Tiêu chuẩn", () => {
    expect(isGroupRole("nhom_truong")).toBe(true);
    expect(isGroupRole("nhom_pho")).toBe(true);
    expect(isGroupRole("thu_ky_nhom")).toBe(true);
    expect(isGroupRole("uy_vien")).toBe(false);
  });

  it("ánh xạ sang vai trò hệ thống khớp với cơ sở dữ liệu", () => {
    expect(systemRoleForCouncilRole("chu_tich")).toBe("SELF_ASSESSMENT_CHAIR");
    expect(systemRoleForCouncilRole("pho_chu_tich")).toBe("SELF_ASSESSMENT_VICE_CHAIR");
    expect(systemRoleForCouncilRole("thu_ky_tong_hop")).toBe("SECRETARY");
    expect(systemRoleForCouncilRole("nhom_truong")).toBe("MEMBER");
    expect(councilRoleOrder("chu_tich")).toBeLessThan(councilRoleOrder("uy_vien"));
  });
});
