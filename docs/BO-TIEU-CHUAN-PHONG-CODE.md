# BỘ TIÊU CHUẨN XÂY DỰNG ỨNG DỤNG & PHẦN MỀM — PHÒNG CODE (v1.0)

> **Phạm vi áp dụng:** Toàn bộ dự án Web App, SaaS, Mobile App và Phần mềm nội bộ do Phòng Code thiết kế, lập trình, kiểm thử và vận hành (ưu tiên chuẩn công nghệ Next.js / React / TypeScript / PostgreSQL / Supabase).
> **Cơ sở phương pháp:** Kết hợp quy trình phát triển *Clean-room & Quality-Gate* (bộ công cụ `replica-skill` bản Việt hóa `upgrade-vn`) và thực tiễn kiểm thử bảo mật nội bộ.

---

## CHƯƠNG 1. NGUYÊN TẮC CỐT LÕI (BẮT BUỘC TUÂN THỦ 100%)

### 1.1. Nguyên tắc Clean-room (Sạch bản quyền & Độc lập thương hiệu)
- **Tái tạo nghiệp vụ, không sao chép tài sản:** Chỉ học hỏi luồng trải nghiệm (UX flow) và giải bài toán nghiệp vụ; **tuyệt đối không** sao chép mã nguồn, HTML/CSS, SVG, logo, hình ảnh, câu chữ giao diện, dữ liệu bản quyền hay gọi API nội bộ (private API) của sản phẩm khác.
- **Tài nguyên mã nguồn mở & tự chủ:** Sử dụng bộ biểu tượng (Lucide, Phosphor, Heroicons...) và phông chữ mã nguồn mở (Inter, Geist, IBM Plex, Be Vietnam Pro...) có giấy phép rõ ràng.
- **Không chạy theo giống 100% điểm ảnh (Trade Dress):** Mọi ứng dụng thương mại phải có nhận diện thương hiệu riêng (tên, bảng màu, logo, giọng văn) và vượt qua bước quét sạch dấu vết (`sweep.py`) trước khi phát hành.

### 1.2. Nguyên tắc Trung thực Dữ liệu & Nghiên cứu thị trường
- Mọi đề xuất tính năng từ nghiên cứu đối thủ phải có **bằng chứng thực tế kèm URL nguồn gốc** (`reviews.csv` + `reviews.py`), không bịa đặt số liệu, không tạo đánh giá giả, không trích dẫn đánh giá của đối thủ làm lời chứng thực (testimonial) trên trang bán hàng.
- Chỉ thu thập dữ liệu từ nguồn công khai hợp lệ, API/RSS chính thức hoặc tài khoản hợp pháp của chính đơn vị; không cào dữ liệu vượt tường đăng nhập/paywall.

### 1.3. Nguyên tắc Chuẩn mực Thể chế & Pháp lý Việt Nam
- **Bảo vệ dữ liệu cá nhân (Nghị định 356/2025/NĐ-CP và Nghị định 330/2026/NĐ-CP):** Có trang Chính sách quyền riêng tư liệt kê đầy đủ bên xử lý dữ liệu, cơ chế chấp thuận rõ ràng (explicit consent), thời hạn lưu trữ, và luồng xóa/ẩn danh tài khoản hoạt động thật.
- **Tổ chức bộ máy nhà nước (nếu sản phẩm phục vụ hành chính công / giáo dục):** Tuân thủ tuyệt đối mô hình **chính quyền địa phương 02 cấp** (Cấp tỉnh/Thành phố trực thuộc Trung ương và Cấp cơ sở - xã, phường, thị trấn; không sử dụng cấp trung gian đã bãi bỏ).

---

## CHƯƠNG 2. QUY TRÌNH PHÁT TRIỂN CHUẨN (11 BƯỚC TỐI ƯU)

Phòng Code triển khai dự án theo chuỗi khép kín, mỗi bước xuất tài liệu chuẩn vào thư mục `replica/` của dự án:

```text
[1] Recon (Khảo sát) -> [2] Entrepreneur (Tìm điểm đau & Khác biệt) -> [3] Architect (Kiến trúc & DB)
  -> [4] Design (Design System & Contrast) -> [5] Build (Lập trình theo lát cắt dọc)
  -> [6] Backend (Auth, DB, Thanh toán VN, Bảo mật) -> [7] Test (QA & Playwright E2E)
  -> [8] Diff (Đo độ hoàn thiện & Lệch UI) -> [9] Brand (Thương hiệu & Sweep)
  -> [10] Launch (Landing, Giá VND/VAT, Store) -> [11] Deploy (Preflight Gate & Go-live)
```

> **Lưu ý cải tiến bắt buộc:** Bước `[2] Entrepreneur` được đẩy lên **ngay sau `[1] Recon`** (trước khi thiết kế CSDL & lập trình) nhằm tích hợp sẵn các tính năng khác biệt ngay từ kiến trúc gốc, tránh sửa lại CSDL về sau.
> Với **ứng dụng đã có sẵn**, Phòng Code chạy tách lẻ từng bước tương ứng với mục tiêu nâng cấp (VD: chỉ chạy `Test` + `Backend` để rà soát bảo mật, hoặc `Entrepreneur` + `Build` để nâng cấp tính năng).

---

## CHƯƠNG 3. TIÊU CHUẨN KIẾN TRÚC & CƠ SỞ DỮ LIỆU

1. **Stack mặc định (Web App / SaaS):** Next.js (App Router) + TypeScript strict + Tailwind CSS + PostgreSQL (Supabase/Neon/Embedded PG) + Prisma/Drizzle + Zod.
2. **Thiết kế lát cắt dọc (Vertical Slice):** Luôn hoàn thiện 1 luồng nghiệp vụ cốt lõi (Core Loop) chạy thông từ giao diện đến CSDL trước khi mở rộng sang các màn hình phụ.
3. **Chuẩn lược đồ CSDL (SQL):**
   - Khóa chính `uuid`, bắt buộc có `created_at`, `updated_at`; cột sở hữu (`tenant_id` / `user_id` / `org_id`) trên mọi bảng dữ liệu nghiệp vụ.
   - Ràng buộc khóa ngoại ghi rõ `ON DELETE`; tạo index cho mọi khóa ngoại và cột thường dùng để lọc/sắp xếp.
   - Thời gian luôn lưu `timestamptz` (UTC), hiển thị theo múi giờ Việt Nam (`Asia/Ho_Chi_Minh`).
   - **Tiền tệ:** Lưu **số nguyên** kèm cột `currency` (VND lưu trực tiếp số nguyên không thập phân; USD lưu cents).
   - Xử lý xung đột nghiệp vụ (trùng lịch, nộp trùng, trừ tồn kho âm) bằng **ràng buộc ở tầng CSDL** (unique index / exclusion constraint / transaction), không chỉ kiểm tra ở giao diện.

---

## CHƯƠNG 4. TIÊU CHUẨN GIAO DIỆN (UI/UX & ACCESSIBILITY)

1. **Quản trị bằng Design Tokens:** Mọi màu sắc, cỡ chữ, khoảng cách, bo góc định nghĩa trong `tokens.json` / `tokens.css` và ánh xạ vào Tailwind. **Cấm hard-code mã màu hex hoặc kích thước tùy tiện** trong component.
2. **Độ tương phản màu (WCAG AA):** Bắt buộc chạy `contrast.py` đạt **0 lỗi AA** (tối thiểu `4.5:1` cho chữ thường, `3:1` cho chữ lớn, viền ô nhập và vòng focus).
3. **Đủ trạng thái màn hình (Definition of Done cho từng màn hình):**
   - Bắt buộc xử lý đủ: *trống (empty), đang tải (loading/skeleton), có dữ liệu (filled), lỗi (error), không có quyền (permission denied), nội dung quá dài (60+ ký tự)*.
   - Hiển thị chuẩn trên cả Desktop (`1440px`) và Mobile (`390px`).
   - Điều khiển được bằng bàn phím, có `label` cho ô nhập và `alt` cho ảnh.
4. **Kiểm tra hồi quy giao diện (UI Regression):** Dùng `imgdiff.py --mode pixel` so sánh ảnh chụp trước/sau khi sửa code cho các màn hình trọng yếu.

---

## CHƯƠNG 5. TIÊU CHUẨN BẢO MẬT, PHÂN QUYỀN & THANH TOÁN VIỆT NAM

### 5.1. Phòng thủ đa tầng (Defense-in-Depth)
- **Tầng Edge Middleware (`proxy.ts` / `middleware.ts`):** `matcher` bắt buộc bao phủ **100% phân hệ cần đăng nhập** (Admin, Giáo viên, Phụ huynh, Học viên, Cài đặt...) và trang `/login` (để chuyển hướng người đã đăng nhập). Không để sót bất kỳ prefix route nào.
- **Tầng Layout & Server Action / API Route:** Mọi truy vấn đọc/ghi đều phải kiểm tra xác thực (`auth`), vai trò (`RBAC`), và phạm vi dữ liệu (`tenant_id` / `branch_id` / `owner_id`). Bắt buộc kiểm thử bằng **tài khoản người dùng thứ hai** để đảm bảo không lộ dữ liệu chéo.
- **Xác thực đầu vào:** 100% API route và Server Action phải validate đầu vào phía server bằng `zod`.

### 5.2. Bảo mật Bí mật, Headers & Xuất dữ liệu
- **Không mật khẩu mặc định / hard-code secret:** Cấm tuyệt đối dùng mật khẩu CSDL mặc định trên môi trường chạy thật; mọi secret nằm trong `.env.local` (được đưa vào `.gitignore`), chỉ commit `.env.example` không chứa giá trị.
- **Endpoint Cron / Health sâu:** Bắt buộc bảo vệ bằng `CRON_TOKEN` so sánh thời gian hằng (`timingSafeEqual`); chưa cấu hình token thì trả `404`.
- **Security Headers bắt buộc:** `X-Frame-Options: SAMEORIGIN`, `X-Content-Type-Options: nosniff`, `Referrer-Policy`, `Strict-Transport-Security`, `Permissions-Policy`.
- **API xuất tệp nhạy cảm (Excel/CSV/PDF/Backup):** Bắt buộc gắn header `"Cache-Control": "no-store"` và chống công thức độc hại CSV/Excel injection (escape ký tự đầu `= + - @`).
- **Quản lý lỗ hổng thư viện:** Chạy `npm audit --omit=dev` định kỳ; **không phát hành** khi còn lỗ hổng mức `Critical` đã có bản vá.

### 5.3. Chuẩn Thanh toán & Hóa đơn Việt Nam
- **Cổng thanh toán:** Hỗ trợ **PayOS / SePay (VietQR chuyển khoản tự động qua webhook)**, **VNPay**, **MoMo** (và Stripe/Paddle nếu bán quốc tế).
- **Bảo mật giao dịch:** Luôn xác thực chữ ký HMAC/checksum tại server IPN/webhook, lưu mã giao dịch chống xử lý trùng (idempotent), cập nhật trạng thái đơn hàng từ CSDL phía server — **tuyệt đối không tin tham số URL trả về từ trình duyệt**.
- **Hóa đơn điện tử B2B:** Nếu phục vụ tổ chức/doanh nghiệp tại VN, thu thập Mã số thuế ở bước thanh toán và dự phòng tích hợp hóa đơn điện tử (MISA meInvoice, VNPT, Viettel S-Invoice).

---

## CHƯƠNG 6. TIÊU CHUẨN KIỂM THỬ (QA) & CỔNG CHẶN PHÁT HÀNH (PREFLIGHT GATE)

### 6.1. Phân cấp mức độ lỗi
| Mức độ | Định nghĩa | Quy tắc xử lý |
| --- | --- | --- |
| **S1** | Mất dữ liệu, lỗ hổng bảo mật nghiêm trọng, sai tiền/thanh toán, kẹt luồng lõi | **CHẶN PHÁT HÀNH TUYỆT ĐỐI** — sửa ngay lập tức |
| **S2** | Hỏng tính năng không có cách thay thế, lỗ hổng Critical ở thư viện, mật khẩu mặc định | **CHẶN PHÁT HÀNH** — phải đóng trước khi go-live |
| **S3** | Lỗi có cách xử lý tạm, thiếu cấu hình lint/cache/matcher | Sửa trong sprint hiện tại |
| **S4** | Lỗi thẩm mỹ nhẹ, cải tiến kỹ thuật | Ghi backlog theo dõi |

### 6.2. Cổng chặn bắt buộc trước khi Merge / Deploy (Preflight Gate)
Mọi dự án chỉ được phép đưa lên Production khi **tất cả** điều kiện sau đạt trạng thái **XANH**:
1. `npx tsc --noEmit` → **Exit 0** (0 lỗi kiểu TypeScript).
2. `npm run lint` → **Exit 0** (`eslint.config.mjs` phải loại trừ `backups/**`, `.next/**`, `.tools/**`).
3. `npm run build` → **Exit 0** (build production thành công).
4. `npm audit --omit=dev` → **0 lỗi Critical** có bản vá chưa cập nhật.
5. **Kiểm thử tự động (Playwright E2E):** Xanh toàn bộ luồng lõi (Đăng nhập đa vai trò, Thanh toán/Nghiệp vụ chính, Phân quyền chéo 2 user, không lỗi console, không response `5xx`).
6. **Công cụ kiểm tra chất lượng (`replica-skill`):**
   - `parity.py`: 100% tính năng `must` hoàn thành, điểm parity `>= 80`.
   - `contrast.py`: 0 lỗi tương phản WCAG AA.
   - `sweep.py`: Exit 0 (sạch 100% tên/domain/màu của bản mẫu cũ nếu có).
   - `listing.py`: Exit 0 (nếu phát hành lên App Store / Google Play).
7. **Không còn lỗi `S1` hoặc `S2` đang mở** trong `replica/bugs.md`.
8. **Hạ tầng Production:** CSDL tách biệt với môi trường Dev, bật sao lưu tự động, xác thực tên miền gửi email (`SPF / DKIM / DMARC`), cấu hình theo dõi lỗi & uptime, và thực hiện thành công 1 giao dịch thật + hoàn tiền.

---

## CHƯƠNG 7. CHUẨN THƯƠNG HIỆU & PHÁT HÀNH TẠI VIỆT NAM

- Tra cứu nhãn hiệu trước khi công bố tại **Cục Sở hữu trí tuệ Việt Nam** (`wipopublish.ipvietnam.gov.vn`, nhóm 9 & 42) và WIPO Global Brand Database.
- Kiểm tra tên miền `.vn` / `.com.vn` (VNNIC) và các kênh nhận diện chính thức (Facebook Page, Zalo OA, GitHub).
- Niêm yết giá rõ ràng bằng VND số nguyên (VD: `199.000 VND/tháng`), ghi rõ đã/chưa bao gồm VAT, có cơ chế hủy gói minh bạch.

---

## CHƯƠNG 8. CHUẨN BÁO CÁO & BÀN GIAO PHIÊN LÀM VIỆC

- Mỗi đợt kiểm thử phải xuất đủ 2 tệp trong dự án: `replica/test-plan.md` và `replica/bugs.md` (có bước tái hiện, kết quả kỳ vọng, thực tế và bằng chứng).
- Cuối mỗi phiên làm việc (khi có lệnh **"Kết thúc phiên"**), tổng hợp toàn bộ công việc, tệp thay đổi, kết quả kiểm thử và đầu việc tiếp theo lưu theo ngày vào `E:\7.AI_Work\output\YYYY-MM-DD\bao-cao-phien_HH-mm.md`.
