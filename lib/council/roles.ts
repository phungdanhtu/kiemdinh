// Thành phần Hội đồng tự đánh giá: Chủ tịch, Phó Chủ tịch, Thư ký tổng hợp, Nhóm trưởng/Nhóm phó/Thư ký nhóm
// phụ trách từng Tiêu chuẩn và Ủy viên đại diện lãnh đạo, tổ văn phòng, tổ chuyên môn, giáo viên.

export const COUNCIL_ROLES = [
  { code: "chu_tich", label: "Chủ tịch", group: false, leadership: true, systemRole: "SELF_ASSESSMENT_CHAIR" },
  { code: "pho_chu_tich", label: "Phó Chủ tịch", group: false, leadership: true, systemRole: "SELF_ASSESSMENT_VICE_CHAIR" },
  { code: "thu_ky_tong_hop", label: "Thư ký tổng hợp", group: false, leadership: false, systemRole: "SECRETARY" },
  { code: "nhom_truong", label: "Nhóm trưởng", group: true, leadership: false, systemRole: "MEMBER" },
  { code: "nhom_pho", label: "Nhóm phó", group: true, leadership: false, systemRole: "MEMBER" },
  { code: "thu_ky_nhom", label: "Thư ký nhóm", group: true, leadership: false, systemRole: "MEMBER" },
  { code: "uy_vien", label: "Ủy viên", group: false, leadership: false, systemRole: "MEMBER" },
] as const;

export type CouncilRoleCode = (typeof COUNCIL_ROLES)[number]["code"];

export const REPRESENTATIONS = [
  { code: "lanh_dao", label: "Lãnh đạo cơ sở giáo dục" },
  { code: "to_van_phong", label: "Tổ văn phòng" },
  { code: "to_chuyen_mon", label: "Tổ chuyên môn" },
  { code: "giao_vien", label: "Giáo viên" },
] as const;

export type RepresentationCode = (typeof REPRESENTATIONS)[number]["code"];

export const councilRoleLabels: Record<string, string> = Object.fromEntries(
  COUNCIL_ROLES.map((role) => [role.code, role.label]),
);

export const representationLabels: Record<string, string> = Object.fromEntries(
  REPRESENTATIONS.map((item) => [item.code, item.label]),
);

export function isGroupRole(code: string) {
  return COUNCIL_ROLES.some((role) => role.code === code && role.group);
}

export function isLeadershipRole(code: string) {
  return COUNCIL_ROLES.some((role) => role.code === code && role.leadership);
}

// Chỉ Hiệu trưởng hoặc Quản trị hệ thống được chỉ định Chủ tịch/Phó Chủ tịch.
export function assignableCouncilRoles(canAssignLeadership: boolean) {
  return COUNCIL_ROLES.filter((role) => canAssignLeadership || !role.leadership);
}

export function councilRoleOrder(code: string) {
  const index = COUNCIL_ROLES.findIndex((role) => role.code === code);
  return index === -1 ? COUNCIL_ROLES.length : index;
}

export function systemRoleForCouncilRole(code: string) {
  return COUNCIL_ROLES.find((role) => role.code === code)?.systemRole ?? "MEMBER";
}
