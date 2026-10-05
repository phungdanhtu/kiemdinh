# Phân cấp giám sát: Sở GDĐT, xã/phường/đặc khu và trường

Tài liệu này mô tả các thay đổi của migration `078`–`080` và giao diện `/giam-sat`.

## Nguyên tắc

- Có hai loại tài khoản giám sát: **Sở Giáo dục và Đào tạo** (theo tỉnh) và **cán bộ xã/phường/đặc khu** (đúng một xã).
- Hai loại này **chỉ xem**: không có quyền ghi vào tự đánh giá, minh chứng, báo cáo, kế hoạch cải tiến của trường. Cơ sở dữ liệu từ chối ghi, không chỉ giao diện.
- Sở và xã xem được chi tiết báo cáo đã phê duyệt, nội dung tự đánh giá và tệp minh chứng của các trường trong phạm vi. Mỗi lượt mở trường, tự đánh giá, minh chứng, báo cáo đều ghi nhật ký (`SUPERVISION_*`).
- Không có cấp huyện/phòng GDĐT.
- Chỉ **Quản trị hệ thống** cấp và thu hồi tài khoản giám sát. **Sở** được tạo trường trong tỉnh và mời Hiệu trưởng đầu tiên. Trường vẫn tự đăng ký như trước, Quản trị cấp quyền.
- Tài khoản giám sát không có hàng trong `nguoi_dung`, nên không có quyền ở cấp trường. Một tài khoản là người dùng của trường **hoặc** tài khoản giám sát, không phải cả hai (có trigger chặn).

## Cấp tài khoản giám sát (Quản trị hệ thống)

1. Người được cấp quyền đăng ký tài khoản và xác thực email, **không** chọn trường.
2. Quản trị vào **Quản trị hệ thống → Tài khoản giám sát**, tìm theo email, chọn cấp (Sở hoặc xã), tỉnh, và với cấp xã chọn đúng một xã/phường/đặc khu. Có thể đặt ngày hết hạn.
3. Thu hồi bằng nút **Thu hồi**; quyền mất hiệu lực ngay.

Danh mục xã/phường/đặc khu (`danh_muc_xa_phuong`) được tạo từ cột `phuong_xa` của các trường hiện có và tự bổ sung khi trường mới có `phuong_xa`. Cột `ma_chinh_thuc` để trống cho tới khi có mã chính thức.

## Sở tạo trường và mời Hiệu trưởng

Trang `/giam-sat/truong-moi` (chỉ Sở): nhập thông tin trường, năm học đầu tiên và email Hiệu trưởng. Hệ thống tạo trường (đúng tỉnh của Sở), năm học gắn bộ tiêu chuẩn, và lời mời Hiệu trưởng. Hiệu trưởng đăng nhập bằng đúng email và chấp nhận lời mời như quy trình hiện có. Sở không thay được Hiệu trưởng đang có.

## Chủ tịch và Phó Chủ tịch Hội đồng

- Vai trò mới `SELF_ASSESSMENT_VICE_CHAIR` có đúng bộ quyền của Chủ tịch.
- Chủ tịch và Phó Chủ tịch quản lý thành viên (mời, gán vai trò Thư ký, Ủy viên, Giáo viên, Khách) nhưng **không** gán được Chủ tịch/Phó Chủ tịch; chỉ Hiệu trưởng hoặc Quản trị hệ thống làm được việc đó.
- `fn_has_role` và `fn_user_role_labels` nay bỏ qua vai trò đã hết hạn (`valid_from`/`valid_until`).

## Gói lưu trữ năm học (lưu cục bộ)

Trang **Báo cáo → Dữ liệu hỗ trợ → Gói lưu trữ năm học** tạo một ZIP gồm dữ liệu JSON, Mẫu 1/Mẫu 2, danh mục minh chứng, tệp minh chứng gốc, `MANIFEST.json` (SHA-256 từng tệp) và hướng dẫn đọc offline. Gói được sinh theo luồng và tải thẳng về máy người dùng; **máy chủ không lưu gói**. Mỗi lần xuất ghi nhật ký `SCHOOL_ARCHIVE_EXPORTED`. Sở và xã không có chức năng này.

Giới hạn cần theo dõi: trường có rất nhiều minh chứng có thể gặp giới hạn thời gian của Cloudflare Worker. Nếu xảy ra, tải riêng từng cấp học hoặc dùng "Tệp minh chứng đính kèm" rồi báo để chia gói nhỏ theo tiêu chuẩn.

## Sao lưu dữ liệu hằng tuần

Xem `docs/BACKUP-HANG-TUAN.md`. Chỉ sao lưu cơ sở dữ liệu, không gồm tệp trong Storage. Nơi lưu và khóa mã hóa **chưa được chốt**, nên chưa có lịch tự động.

## Chưa làm (chờ thông tin)

- Mô-đun kiểm tra/đánh giá ngoài do Sở thiết lập: chờ chủ dự án nghiên cứu Thông tư.
- Lịch sao lưu tự động hằng tuần: chờ quyết định nơi lưu và người giữ khóa.
- Chính sách mật khẩu thống nhất (hiện 6 ký tự ở cấu hình và đăng nhập, 8 ở trang hồ sơ).
- Bước migration/Edge Function trong `production.yml`.
