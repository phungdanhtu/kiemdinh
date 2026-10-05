# Lỗi "Không xử lý được yêu cầu" khi nhiều người cùng đăng ký

## Hiện tượng

Bấm **Tạo tài khoản** hiện: "Không xử lý được yêu cầu. Vui lòng thử lại hoặc liên hệ quản trị hệ thống." Khi nhiều người đăng ký gần nhau, lỗi xuất hiện.

## Nguyên nhân trong mã

Thông báo trên là nhánh dự phòng của `authErrorMessage` trong form đăng nhập. Mọi lỗi của Supabase Auth không phải "sai mật khẩu", "email trùng" hay "mật khẩu yếu" đều rơi vào đó, nên không thể biết nguyên nhân thật. Đã sửa: lỗi được phân loại theo **mã lỗi** của Supabase (`lib/auth/auth-errors.ts`), người dùng thấy thông báo đúng nguyên nhân, và mã nguyên nhân ổn định (không chứa email) được ghi vào nhật ký vận hành.

## Nguyên nhân khả dĩ ở môi trường thật (chưa xác minh được)

Tôi không có quyền truy cập bảng điều khiển Supabase/Cloudflare thật nên **chưa xác nhận** nguyên nhân. Ba khả năng, theo thứ tự đáng ngờ:

1. **Giới hạn email của Supabase Auth.** Dự án chưa có SMTP riêng thì Supabase chỉ cho gửi rất ít email mỗi giờ (mặc định khoảng 2 email/giờ cho cả dự án). Mỗi lần đăng ký cần 1 email xác thực, nên người thứ 3 trong cùng giờ bị từ chối với mã `over_email_send_rate_limit`. Khớp với "nhiều người cùng đăng ký thì lỗi".
2. **Giới hạn theo địa chỉ mạng.** Mặc định 30 lượt đăng ký/đăng nhập mỗi 5 phút cho mỗi địa chỉ IP (`over_request_rate_limit`). Cả phòng máy trường dùng chung một IP công cộng sẽ chạm giới hạn.
3. **Lỗi gửi email qua hook Resend** (`supabase/functions/send-email`): thiếu `RESEND_API_KEY`/`SEND_EMAIL_HOOK_SECRET`, tên miền gửi chưa xác minh, hoặc hook chưa được bật. Supabase trả lỗi "Error sending confirmation email".

Sau khi triển khai bản mới, thông báo hiển thị sẽ cho biết đang là trường hợp nào.

## Việc cần làm trên Supabase thật (do chủ dự án hoặc người có quyền)

1. **Authentication → Emails (SMTP Settings):** bật SMTP riêng (ví dụ Resend, tên miền `kdclgd.io.vn` đã xác minh SPF/DKIM). Nếu dùng hook Resend trong repo, triển khai Edge Function `send-email`, đặt secret theo `supabase/functions/env.example` và bật **Send Email Hook**.
2. **Authentication → Rate Limits:** nâng "Rate limit for sending emails" (đề xuất 100/giờ) và "Rate limit for sign-ups and sign-ins" (đề xuất 100 mỗi 5 phút/IP). Các giá trị này đã đặt trong `supabase/config.toml`; môi trường thật chỉ nhận khi bạn đặt trên bảng điều khiển hoặc chạy `supabase config push` có chủ đích.
3. **Authentication → Sign In / Providers → Email → Minimum password length:** đặt **8** (khớp `config.toml` và form).
4. Xem **Auth Logs** trong Supabase quanh giờ có lỗi để xác nhận mã lỗi thật.

## Mật khẩu tối thiểu 8 ký tự

Áp dụng cho đăng ký, đặt lại và đổi mật khẩu (`lib/auth/password-policy.ts`, `supabase/config.toml`). Đăng nhập không kiểm tra độ dài để tài khoản cũ có mật khẩu ngắn hơn vẫn vào được và đổi sang mật khẩu mới.
