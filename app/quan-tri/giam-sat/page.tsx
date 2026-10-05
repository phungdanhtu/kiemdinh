import { AdminPageHeader } from "@/components/admin/admin-page-header";
import { AdminSupervisors } from "@/components/admin/admin-supervisors";

export default function AdminSupervisorsPage() {
  return (
    <>
      <AdminPageHeader
        title="Tài khoản giám sát"
        description="Cấp và thu hồi quyền xem cho Sở Giáo dục và Đào tạo (theo tỉnh) và cán bộ xã/phường/đặc khu (theo một xã). Các tài khoản này chỉ xem, không can thiệp vào tự đánh giá."
      />
      <AdminSupervisors />
    </>
  );
}
