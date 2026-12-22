# Khắc phục báo cáo red team ngày 22/12/2026

Nguồn: `replica/bugs.md`, `replica/test-plan.md` (kết luận ban đầu: **BLOCK RELEASE**, 3 S2 + 7 S3).
Nhánh làm việc: `fix/red-team-2026-12-22` (chưa push, chưa merge vào `master`).

## 1. Kết quả

| Mã | Mức | Việc | Trạng thái | Commit |
|---|---|---|---|---|
| RT-001 | S2 | Dependency production có 3 Critical | **Đã đóng**: `npm audit --omit=dev` = 0 lỗ hổng | `ba1a93f` |
| RT-002 | S2 | Credential E2E, dump dữ liệu plaintext, ACL rộng | **Cần PM làm tay** (mục 3) | — |
| RT-003 | S2 | Gửi tệp cho Gemini chưa có đồng ý và chính sách | **Đã đóng phần mã**; văn bản pháp lý do PM bổ sung | `ba1e877`, `5525a7d` |
| RT-004 | S3 | Không có `proxy.ts`, auth chỉ sau hydration | **Kế hoạch** (mục 4.1): cần đổi sang phiên bằng cookie | — |
| RT-005 | S3 | `/api/health` công khai | **Đã đóng** | `2341e47` |
| RT-006 | S3 | Signed URL thiếu `Cache-Control: no-store` | **Đã đóng** | `2341e47` |
| RT-007 | S3 | Quản lý tài khoản cho phép takeover trực tiếp | **Kế hoạch** (mục 4.2): cần migration 091 + pgTAP | — |
| RT-008 | S3 | CSP cho phép `unsafe-inline`, API key ở `sessionStorage` | **Kế hoạch** (mục 4.1): làm cùng RT-004 | — |
| RT-009 | S3 | Giải nén DOCX/XLSX thiếu giới hạn | **Đã đóng** | `0c37d3b` |
| RT-010 | S3 | `design:check` đỏ | **Đã đóng** | `e316fca` |

Ngoài báo cáo: ngắt kết nối `kdclgd.io.vn`, production chỉ chấp nhận `https://app.nenqa.vn` (`c1ecc50`).

Sau khi đóng RT-002 (việc của PM), không còn S2 mở; còn 3 S3 (RT-004, RT-007, RT-008) có kế hoạch ở mục 4.

## 2. Chi tiết đã làm

**RT-001 Dependency.**
- `next` 16.3.5 → **16.5.3** (cùng dòng 16, không đổi API ứng dụng), `eslint-config-next` theo.
- `archiver` 7 → **8** (đổi sang `ZipArchive` ở `lib/reports/archive.ts`, `export.ts`), `@types/archiver` 8.
- `overrides`: `unzipper ^0.12.5` (ExcelJS 4.4.0 kéo bản có Zip Slip, 0.12.5 đã vá), `readdir-glob → minimatch ^11.0.21`. Không dùng `npm audit fix --force`.
- `@opennextjs/cloudflare` chuyển sang `devDependencies` (VPS không chạy nó); `next.config.ts` chỉ nạp khi `next dev`.
- `npm audit` (cả dev) còn 7 mức Moderate: chuỗi `vitest`/`@vitest/mocker` và `terser` thuộc OpenNext. Đều là công cụ phát triển, không nằm trong gói chạy trên VPS. Nâng `vitest` lên 5.x bị chặn bởi xung đột peer (`ERESOLVE`), để việc riêng.

**RT-003 Đồng ý gửi AI.** Giao diện bắt buộc tick xác nhận (có liên kết chính sách) trước khi nút AI hoạt động. API từ chối 422, không đọc tệp, không gọi Gemini nếu thiếu hoặc sai `consentVersion` (`AI_EVIDENCE_CONSENT_VERSION` trong `lib/ai/evidence-review.ts`; đổi giá trị khi văn bản đồng ý thay đổi). Trang `/quyen-rieng-tu` có mục "Nhà cung cấp AI (tùy chọn)" mô tả đúng hành vi của mã. **Chưa làm:** ghi nhận đồng ý vào CSDL để kiểm toán (cần migration), phân loại/che dữ liệu cá nhân trước khi gửi, DPA với Google, quy định lưu giữ. Phần văn bản pháp lý và DPA do PM bổ sung theo xác nhận ngày 22/12.

**RT-005 `/api/health`.** Chỉ trả khi có `Authorization: Bearer <HEALTH_CHECK_TOKEN>` (so sánh `timingSafeEqual` trên băm SHA-256) hoặc phiên của Quản trị hệ thống (`fn_la_quan_tri_he_thong`); còn lại 404. Chưa đặt `HEALTH_CHECK_TOKEN` thì chỉ còn đường quản trị. Giám sát bên ngoài dùng `/api/health/live`. Màn hình quản trị đã gửi kèm phiên đăng nhập.

**RT-006.** Mọi phản hồi của API signed URL (cả lỗi) có `Cache-Control: no-store, private` và `Pragma: no-cache`.

**RT-009.** Trước khi đọc DOCX/XLSX: tối đa 2.000 mục, tổng 150 MiB sau giải nén, tỷ lệ nén không quá 100:1 khi tổng trên 20 MiB; XLSX tối đa 50 trang tính và 500.000 ô. Chưa làm: chạy trong tiến trình cô lập có timeout/giới hạn bộ nhớ.

**RT-010.** Hai khối `border-left: 3px` đổi thành viền 1px đủ bốn cạnh; `design:check` exit 0.

## 3. RT-002: việc PM phải làm tay (tôi không đụng vào tệp trong phạm vi cấm)

1. **Xoay mật khẩu 7 tài khoản E2E** ở môi trường staging, rồi cập nhật tệp `.env.e2e.local` (hoặc tốt hơn, chuyển sang trình quản lý bí mật; CI đã dùng GitHub Secrets).
2. **Thu hẹp quyền** (PowerShell, chạy trong `F:\App\kiemdinh`; thay đường dẫn nếu khác):
   ```powershell
   foreach ($p in ".env.e2e.local", ".env.local", ".env.staging.local", ".dev.vars") {
     if (Test-Path $p) { icacls $p /inheritance:r /grant:r "$($env:USERNAME):(F)" "Administrators:(F)" "SYSTEM:(F)" }
   }
   icacls ".tmp" /inheritance:r /grant:r "$($env:USERNAME):(OI)(CI)(F)" "Administrators:(OI)(CI)(F)" "SYSTEM:(OI)(CI)(F)"
   icacls "supabase\.temp" /inheritance:r /grant:r "$($env:USERNAME):(OI)(CI)(F)" "Administrators:(OI)(CI)(F)" "SYSTEM:(OI)(CI)(F)"
   ```
   Kiểm tra lại bằng `icacls <đường dẫn>`: không còn `Authenticated Users` hoặc `Users`.
3. **Chuyển các bản sao lưu (`.tmp\remediation-backups`) ra khỏi thư mục repo**, mã hóa bằng `age` (xem mục D2 hướng dẫn máy chủ), rồi xóa bản gốc theo quy trình xóa an toàn.
4. Đặt lịch lưu giữ (ví dụ giữ 30 ngày) cho dump.

## 4. Kế hoạch cho phần chưa làm

### 4.1 RT-004 và RT-008: phiên bằng cookie, `proxy.ts`, CSP nonce
Hiện trạng: trình duyệt dùng `createClient` của `supabase-js` (phiên trong `localStorage`), nên máy chủ không thấy phiên và một `proxy.ts` không thể chặn route chưa đăng nhập. Dữ liệu vẫn được bảo vệ bởi RLS và xác thực ở từng API.

Các bước (ước 3–4 ngày công, cần môi trường Supabase thử để chạy E2E):
1. Thêm `@supabase/ssr`; tạo client trình duyệt/máy chủ dùng cookie (`HttpOnly` không khả thi cho client trình duyệt, dùng `SameSite=Lax; Secure`).
2. Thêm `proxy.ts` (Next 16): làm mới phiên, chuyển hướng `/login` cho mọi route cần đăng nhập, matcher bao phủ trang nghiệp vụ, quản trị, giám sát; loại trừ `/login`, `/quen-mat-khau`, `/xac-thuc-email`, `/quyen-rieng-tu`, `/api/health/live`, tài nguyên tĩnh.
3. Giữ xác thực Bearer ở các API hiện có trong giai đoạn chuyển tiếp; thêm test matcher và E2E đăng nhập/đăng xuất.
4. Cũng trong `proxy.ts`: sinh nonce mỗi yêu cầu, đặt `script-src 'self' 'nonce-…' 'strict-dynamic'` thay `'unsafe-inline'` (`lib/security/headers.ts`), cập nhật test header.
5. RT-008 phần API key: giữ key trong bộ nhớ của tab (không `sessionStorage`), xóa khi đăng xuất hoặc tab không hoạt động; về lâu dài chuyển sang cổng AI giữ khóa ở máy chủ (quyết định ngày 15/12/2026).

### 4.2 RT-007: quản lý tài khoản thiếu step-up
Cần migration **091** (không sửa 087 đã áp) kèm pgTAP, chạy được khi có Docker:
1. Mặc định chỉ gửi liên kết khôi phục; đường đặt mật khẩu trực tiếp thành "khẩn cấp" (break-glass) đòi lý do/số phiếu.
2. Cột `phai_doi_mat_khau` bắt buộc đổi ở lần đăng nhập đầu; mật khẩu tạm có thời hạn.
3. Yêu cầu xác thực lại gần đây (reauthenticate) hoặc AAL2 khi bật xác thực hai lớp (TN-03).
4. Thông báo cho chủ tài khoản khi email/mật khẩu bị đổi; giới hạn tần suất và cảnh báo theo người thực hiện và theo trường.
5. Giao diện không hiển thị/sao chép mật khẩu tạm, chỉ cho gửi qua kênh có kiểm soát.

## 5. Lưu ý vận hành

- **Máy này không có Node 22.** Đã build và chạy thử gói VPS bằng Node 24 (chấp nhận bởi `engines >=22 <25`). `npm run build` đường Cloudflare chưa chạy. CI dùng Node 22.
- **Vitest cục bộ không ổn định:** trên máy này đôi lúc báo "no tests / Cannot read properties of undefined (reading 'config')" cho cả 60 tệp, chạy lại thì đạt (60 tệp, 327 test). Chưa xác định nguyên nhân, không phụ thuộc mã. Nếu CI Linux cũng lỗi, báo lại để điều tra.
- **Vitest ghi đè `artifacts/bao-cao-mau-thu-2026-2027/`**: sau mỗi lần chạy phải `git checkout -- artifacts/` (đã làm, cây làm việc sạch).
- E2E (`npm run test:e2e`) chưa chạy vì cần môi trường được phê duyệt.

## 6. Việc cần làm trên Supabase cho site mới `app.nenqa.vn` (do PM thực hiện)

1. **Authentication → URL Configuration:** Site URL `https://app.nenqa.vn`; Redirect URLs `https://app.nenqa.vn/xac-thuc-email` và `https://app.nenqa.vn/quen-mat-khau`; gỡ các URL `kdclgd.io.vn`.
2. SMTP hoặc Send Email hook với địa chỉ gửi trên `nenqa.vn` (SPF, DKIM, DMARC); xem `docs/AUTH-EMAIL-ROLLOUT.md`.
3. Mật khẩu tối thiểu 8 ký tự, giới hạn tần suất email, thời hạn OTP 3.600 giây.
4. Áp migration đến 090 **sau khi sao lưu** và chụp ảnh trước/sau (`docs`: kế hoạch triển khai mục 7.3). Chỉ áp khi PM xác nhận.
5. Đặt `HEALTH_CHECK_TOKEN` trong `/etc/apps/nen.env` trên VPS.
