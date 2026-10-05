export type SupervisorRole = "PROVINCE_OFFICER" | "COMMUNE_OFFICER";

export type SupervisorProfile = {
  vai_tro: SupervisorRole;
  tinh_thanh: string;
  xa_phuong_id: string | null;
  xa_phuong: string | null;
  ho_ten: string;
  email: string;
};

export const supervisorRoleLabels: Record<SupervisorRole, string> = {
  PROVINCE_OFFICER: "Sở Giáo dục và Đào tạo",
  COMMUNE_OFFICER: "Cán bộ xã/phường/đặc khu",
};

export function isSupervisorRole(value: unknown): value is SupervisorRole {
  return value === "PROVINCE_OFFICER" || value === "COMMUNE_OFFICER";
}

export function supervisorScopeLabel(profile: Pick<SupervisorProfile, "vai_tro" | "tinh_thanh" | "xa_phuong">) {
  if (profile.vai_tro === "COMMUNE_OFFICER") {
    return profile.xa_phuong ? `${profile.xa_phuong}, ${profile.tinh_thanh}` : profile.tinh_thanh;
  }

  return profile.tinh_thanh;
}

// Chỉ tài khoản Sở được tạo trường và mời Hiệu trưởng; cấp xã chỉ xem.
export function canProvisionSchools(role: SupervisorRole) {
  return role === "PROVINCE_OFFICER";
}

export type SupervisionNavItem = { href: string; label: string };

export function supervisionNavigation(role: SupervisorRole): SupervisionNavItem[] {
  const items: SupervisionNavItem[] = [{ href: "/giam-sat", label: "Danh sách trường" }];

  if (canProvisionSchools(role)) {
    items.push({ href: "/giam-sat/truong-moi", label: "Tạo trường và mời Hiệu trưởng" });
  }

  return items;
}

export const levelLabels: Record<string, string> = {
  mam_non: "Mầm non",
  tieu_hoc: "Tiểu học",
  thcs: "THCS",
  thpt: "THPT",
  gdtx: "GDTX",
  khac: "Khác",
};

export function formatLevels(levels: readonly string[]) {
  return levels.map((level) => levelLabels[level] ?? level).join(", ");
}

export const assessmentStatusLabels: Record<string, string> = {
  nhap: "Đang nhập",
  ke_thua_cho_cap_nhat: "Kế thừa, chờ cập nhật",
  dang_ra_soat: "Đang rà soát",
  cho_duyet: "Chờ duyệt",
  da_duyet: "Đã duyệt",
};

export const verificationLabels: Record<string, string> = {
  cho_xac_minh: "Chờ xác minh",
  da_xac_minh: "Đã xác minh",
  tu_choi: "Bị từ chối",
  het_hieu_luc: "Hết hiệu lực",
};

export const reportTypeLabels: Record<string, string> = {
  mau_1_tu_danh_gia: "Mẫu 1 – Báo cáo tự đánh giá",
  mau_2_ke_hoach_cai_tien: "Mẫu 2 – Kế hoạch cải tiến chất lượng",
  danh_muc_minh_chung: "Danh mục minh chứng",
};
