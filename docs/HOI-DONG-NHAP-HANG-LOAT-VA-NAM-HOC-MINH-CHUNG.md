# Hội đồng tự đánh giá, nhập thành viên hàng loạt và năm học của minh chứng

Tài liệu này mô tả migration `081` và `082`.

## 1. Minh chứng của 3 năm học liền kề: có cần tạo 3 năm học trước đó không?

**Không cần tạo thêm 3 năm học.** Cách làm đã chọn là gắn nhãn **năm học của minh chứng**.

### Lý do không tạo năm học lịch sử
- Mỗi bản tự đánh giá và mỗi minh chứng gắn khóa với **đúng một** năm học (`nam_hoc_id`). Các ràng buộc khóa ngoại, hàm kiểm tra minh chứng hợp lệ, báo cáo, gói xuất và nhật ký đều so khớp cùng một năm học.
- Nếu tạo năm học 2023-2024, 2024-2025, 2025-2026 và đưa minh chứng vào đó, các minh chứng này **không dùng được** cho bản tự đánh giá 2026-2027: hệ thống coi là khác năm học. Muốn dùng được phải sửa lại hầu hết các hàm trên, rủi ro cao và không cần thiết.
- Năm học lịch sử còn kéo theo một hội đồng, một bản tự đánh giá, kế hoạch cải tiến và bộ báo cáo rỗng cho mỗi năm.

### Cách thực hiện
- Minh chứng vẫn nằm trong năm học đang đánh giá (ví dụ 2026-2027) nhưng có thêm thuộc tính **Năm học của minh chứng** (`nam_bat_dau_nguon`): năm học đang đánh giá hoặc 3 năm học liền kề trước đó (2023-2024, 2024-2025, 2025-2026).
- Khi tạo minh chứng, người dùng chọn năm học của minh chứng; để trống thì hệ thống tự xác định theo **ngày ban hành** (văn bản ban hành từ tháng 8 trở đi thuộc năm học bắt đầu năm đó). Văn bản ngoài cửa sổ 3 năm (ví dụ quyết định thành lập từ 2019) được tính vào năm học đang đánh giá.
- Cơ sở dữ liệu chặn giá trị ngoài cửa sổ 3 năm. Người tải lên hoặc người quản lý có thể đổi năm học của minh chứng bằng `fn_dat_nam_hoc_nguon_minh_chung`.
- Danh sách minh chứng hiển thị nhãn năm học; danh mục minh chứng `.xlsx` có thêm cột "Năm học của minh chứng"; JSON năm học và gói lưu trữ mang theo trường này.

### Khi nào cần năm học lịch sử thật
Chỉ khi trường muốn lưu trọn bộ hồ sơ tự đánh giá riêng cho từng năm cũ (Mẫu 1, Mẫu 2 của các năm trước). Khi đó tạo bằng chức năng tạo năm học hiện có và nhập dữ liệu theo từng năm; không dùng chéo minh chứng giữa các năm.

## 2. Hội đồng tự đánh giá theo Thông tư

### Chức danh
| Chức danh | Vai trò hệ thống được cấp | Ghi chú |
|---|---|---|
| Chủ tịch | Chủ tịch Hội đồng (`SELF_ASSESSMENT_CHAIR`) | Chỉ Hiệu trưởng hoặc Quản trị hệ thống chỉ định. Mỗi hội đồng một người. |
| Phó Chủ tịch | Phó Chủ tịch (`SELF_ASSESSMENT_VICE_CHAIR`) | Chỉ Hiệu trưởng hoặc Quản trị hệ thống chỉ định. |
| Thư ký tổng hợp | Thư ký (`SECRETARY`) | Mỗi hội đồng một người; tổng hợp toàn trường. |
| Nhóm trưởng | Ủy viên (`MEMBER`) | Phụ trách một Tiêu chuẩn; mỗi Tiêu chuẩn một Nhóm trưởng. |
| Nhóm phó | Ủy viên (`MEMBER`) | Phụ trách một Tiêu chuẩn. |
| Thư ký nhóm | Ủy viên (`MEMBER`) | Tổng hợp theo nhóm Tiêu chuẩn. |
| Ủy viên | Ủy viên (`MEMBER`) | Có thể thuộc một nhóm Tiêu chuẩn hoặc không. |

Thành phần đại diện của mỗi thành viên: Lãnh đạo cơ sở giáo dục, Tổ văn phòng, Tổ chuyên môn, Giáo viên.

### Quyền quản lý
- **Chủ tịch, Phó Chủ tịch, Hiệu trưởng** thêm, bớt, điều chỉnh thành viên và phân công. Chủ tịch/Phó Chủ tịch **không** chỉ định hay gỡ Chủ tịch/Phó Chủ tịch (chỉ Hiệu trưởng), kể cả khi ghi trực tiếp vào bảng (có trigger chặn).
- Nhóm trưởng, Nhóm phó, Thư ký nhóm **tự được phân công toàn bộ tiêu chí** của Tiêu chuẩn phụ trách (vai trò "rà soát" cho nhóm trưởng/phó, "tổng hợp" cho thư ký nhóm), theo từng cấp học của trường. Các thành viên khác được phân công tiêu chí như trước ở mục Thiết lập.
- Vai trò hệ thống do chỉ định hội đồng cấp được **thu hồi đúng phần đã cấp** khi đổi chức danh hoặc bỏ khỏi hội đồng; vai trò có sẵn trước đó (ví dụ Giáo viên) được giữ.
- Mọi thay đổi ghi nhật ký (`COUNCIL_MEMBER_SAVED`, `COUNCIL_MEMBER_REMOVED`, `COUNCIL_MEMBERS_IMPORTED`).

Màn hình: **Hội đồng TĐG** (`/hoi-dong-tu-danh-gia`).

## 3. Nhập thành viên hàng loạt từ Excel

1. Vào **Hội đồng TĐG → Nhập thành viên hàng loạt**, bấm **Tải tệp mẫu**.
2. Nhập mỗi thành viên một dòng: Họ và tên, Email, Chức danh trong Hội đồng, Thành phần đại diện, Nhóm phụ trách Tiêu chuẩn (1–4), Chức vụ/Đơn vị công tác. Trang "Danh mục" và "Hướng dẫn" nằm trong tệp.
3. Tải tệp lên, bấm **Kiểm tra tệp**. Mọi dòng được kiểm tra trước; có lỗi thì **không ghi gì cả**.
4. Bấm **Xác nhận nhập**.

Kết quả theo từng dòng:
- **Đã có tài khoản trong trường:** được thêm thẳng vào hội đồng với chức danh đã nhập.
- **Chưa có tài khoản:** tạo **lời mời** (hiệu lực 30 ngày) mang sẵn chức danh. Người được mời đăng ký hoặc đăng nhập bằng đúng email trong tệp; khi chấp nhận lời mời hoặc tự đăng ký vào trường, tài khoản được tạo hồ sơ và chức danh hội đồng, vai trò, phân công tiêu chí được áp dụng.

Hệ thống **không tạo mật khẩu thay người dùng**: để tạo tài khoản đăng nhập trực tiếp phải dùng khóa quản trị của Supabase ở phía máy chủ, mở rộng bề mặt tấn công và mâu thuẫn với nguyên tắc hiện tại (không dùng service role). Mỗi người tự đặt mật khẩu (tối thiểu 8 ký tự) khi đăng ký.

Giới hạn: tối đa 300 dòng, 2 MB, tệp `.xlsx`; mỗi email chỉ một dòng.

## 4. Kiểm thử
- pgTAP: `081_evidence_source_school_year_test.sql` (11 kiểm tra), `082_council_roles_groups_bulk_members_test.sql` (34 kiểm tra).
- Vitest: `lib/members/import.test.ts`, `lib/council/roles.test.ts`, `lib/evidence-source-year.test.ts`.
