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

### Quy định cửa sổ theo giai đoạn (migration 086)
Số năm học liền kề được dùng phụ thuộc vào **năm học đang tự đánh giá** và nằm trong bảng `quy_dinh_cua_so_minh_chung` (Quản trị hệ thống sửa ở **Quy định minh chứng 3 năm**):

| Năm học đang đánh giá | Minh chứng được dùng |
|---|---|
| 2026-2027, 2027-2028, 2028-2029 (giai đoạn chuyển tiếp) | Năm hiện tại và 3 năm học liền kề trước đó |
| Từ 2029-2030 | Chỉ năm học hiện tại |

- Năm học hiện tại chưa kết thúc vẫn được dùng, và nội dung của năm hiện tại được giữ nguyên để các chu kỳ sau dùng lại (mang sang hoặc gán nhãn trong cửa sổ của năm đó).
- Văn bản ban hành lâu năm nhưng còn hiệu lực: nhập ở năm hiện tại, gán nhãn năm hiện tại (cách A).
- Từ 2029-2030: ô chọn năm chỉ còn năm hiện tại; trang "Mang sang năm mới" báo không áp dụng; độ phủ chỉ một cột năm; trigger và hàm cơ sở dữ liệu từ chối nhãn các năm trước.
- Quy định áp dụng ở trigger nhãn năm học, báo cáo độ phủ và các hàm mang sang. Không có quy định khớp thì coi là 0 năm liền kề (chặt nhất).
- Đổi quy định chỉ ảnh hưởng minh chứng tạo hoặc gán nhãn mới, không sửa dữ liệu đã có.

### Hiệu lực của minh chứng lịch sử (migration 083)
Hiệu lực được xét tại ngày kết thúc của **năm học mà minh chứng thuộc về**, không phải ngày hôm nay: minh chứng hợp lệ khi chưa có ngày hết giá trị, hoặc ngày hết giá trị không sớm hơn `min(hôm nay, ngày kết thúc năm học của minh chứng)`. Ví dụ minh chứng của 2023-2024 hết giá trị 30/06/2024 vẫn hợp lệ cho tự đánh giá 2026-2027; hết giá trị 01/01/2024 thì không. Quy tắc áp dụng thống nhất ở view minh chứng hợp lệ, các hàm kiểm tra tự đánh giá, bước gửi duyệt và màn hình kiểm tra tình trạng. Với minh chứng của năm đang đánh giá, kết quả giữ nguyên như trước.

### Lọc và đổi nhãn (giao diện)
- Kho minh chứng có bộ lọc **Năm học của minh chứng**; màn hình chi tiết có ô chọn và nút **Lưu năm học**.
- Màn hình giám sát của Sở và xã hiển thị cột năm học và có bộ lọc theo năm học của minh chứng.

### Độ phủ minh chứng (migration 084)
Màn hình **Minh chứng → Độ phủ 3 năm** cho từng tiêu chí biết số minh chứng hợp lệ trên tổng số minh chứng ở năm đang đánh giá và 3 năm liền kề. Ô đỏ: chưa có minh chứng; ô vàng: có nhưng chưa hợp lệ; ô xanh: đã có minh chứng hợp lệ. Tài khoản Sở/xã xem được cùng báo cáo ở tab **Độ phủ 3 năm** của trường.

### Mang minh chứng sang năm học mới (migration 085)
Màn hình **Minh chứng → Mang sang năm mới** (Hiệu trưởng, Chủ tịch/Phó Chủ tịch, Thư ký).
- Chọn năm học đích; hệ thống liệt kê minh chứng của năm học khác nằm trong cửa sổ 3 năm của năm đích (không liệt kê minh chứng bị từ chối).
- Mỗi minh chứng được mang sang tạo một **bản ghi mới ở năm đích dùng chung tệp gốc** (cùng đường dẫn, cùng SHA-256, không sao chép tệp), **giữ nguyên mã MC** (migration 090), giữ nhãn năm học và trạng thái xác minh, kèm ghi chú "Mang sang từ năm học ..." và `nguon_minh_chung_id` để truy vết.
- Mã là duy nhất theo trường và năm học. Nhiều năm cùng một mã thì năm đích chỉ có một bản ghi: thông tin lấy từ năm gần nhất, tệp của các năm cũ hơn được gộp vào `minh_chung_tep` và giữ trạng thái xác minh riêng của từng tệp.
- Gắn các tiêu chí tương ứng của năm đích theo **mã tiêu chí**; minh chứng không có tiêu chí tương ứng bị bỏ qua và được báo.
- Với bản tự đánh giá của năm đích kế thừa từ năm trước (trạng thái nháp hoặc kế thừa chờ cập nhật), minh chứng mang sang được gắn lại vào đúng bản tự đánh giá.
- Chạy lại không tạo trùng (chỉ mục duy nhất theo năm đích và minh chứng gốc). Minh chứng gốc ở năm cũ không bị thay đổi.
- Lưu ý: hai bản ghi cùng trỏ một tệp; việc dọn tệp mồ côi chỉ xóa tệp không còn bản ghi nào tham chiếu.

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
