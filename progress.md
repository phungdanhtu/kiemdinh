# Tiến độ tích hợp Gemini 3.5 Flash

- [x] Đối chiếu model `gemini-3.5-flash` với tài liệu Gemini API.
- [x] Đặt Gemini 3.5 Flash làm model mặc định và bổ sung vào danh sách gợi ý.
- [x] Chuyển kiểm tra kết nối Gemini sang API tra cứu metadata model.
- [x] Giới hạn mức suy luận khi Gemini soạn bản nháp và tăng dung lượng đầu ra có cấu trúc.
- [x] Kiểm thử adapter, cấu hình phiên, API kết nối và API tạo bản nháp.
- [ ] Kiểm tra gọi thật bằng API key của người dùng trong màn hình Thiết lập.

AI hiện hỗ trợ soạn bản nháp nhận xét theo tiêu chuẩn cho Mẫu 1 và gợi ý nhiệm vụ cải tiến cho Mẫu 2. Nội dung AI tạo vẫn cần người dùng rà soát và lưu trước khi xuất báo cáo.

## Vai trò AI: rà soát và gợi ý

- [x] Đối chiếu nội dung tệp minh chứng với yêu cầu Mức 1/Mức 2 của tiêu chí đang gắn.
- [x] Gợi ý tiêu chí liên quan kèm vị trí và trích dẫn nguyên văn.
- [x] Gộp cảnh báo xác minh, hết hiệu lực, trùng SHA-256 và tệp bị cắt ngắn.
- [x] Chặn AI xác định mức đạt, chặn sinh báo cáo khi chưa có minh chứng thật hợp lệ.
- [x] Không có thao tác tự động ghi kết quả AI vào hồ sơ; người có thẩm quyền phải kiểm tra và quyết định.
- [x] Kiểm thử parser, bộ chuyển đổi PDF/Word/Excel, adapter Gemini và API rà soát.
