# Triển khai NỀN lên máy chủ riêng (VPS)

Đường này chạy song song với đường Cloudflare (OpenNext) hiện có, không thay thế nó. Mặc định `npm run build` và `npm run deploy` không đổi.

**Trạng thái (16/12/2026):** gói phát hành đã build và chạy thử cục bộ trên Windows (Node 24, địa chỉ Supabase giả). **Chưa chạy thử trên Linux, chưa chạy thử trên máy iNET, chưa có CI cho đường này.** Các tệp `app-nen.service`, `Caddyfile.example`, `install-release.sh` chưa được chạy thật.

Hướng dẫn cài máy và quản trị đầy đủ (ngoài repo): `F:\App\Chien_luoc_san_pham\HUONG-DAN-QUAN-TRI-VA-CAI-DAT-MAY-CHU-INET-2026-12-16.md`.

## Các tệp

| Tệp | Việc |
|---|---|
| `../../scripts/build-vps-release.mjs` | Build `standalone` và đóng gói `dist-vps/nen-<mã>.tar.gz` (chạy bằng `npm run build:vps`) |
| `app-nen.service` | Dịch vụ systemd, cài tại `/etc/systemd/system/` |
| `Caddyfile.example` | Mẫu Caddy cho `app.nenqa.vn` |
| `install-release.sh` | Chạy trên máy chủ: giải nén, đổi liên kết `current`, khởi động lại, kiểm tra, tự quay lại nếu lỗi |

## Quy trình

1. **Build (CI hoặc máy build, không build trên máy chủ).** Đặt giá trị thật cho `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_ANON_KEY`, `NEXT_PUBLIC_APP_URL`: Next nhúng chúng vào mã trình duyệt lúc build. Dùng Node 22 như `engines` quy định. Chạy `npm run build:vps`. Script dừng nếu thiếu biến và từ chối đóng gói nếu gói chứa tệp `.env*`.
2. **Chép lên máy chủ:** `scp -P 24700 dist-vps/nen-<mã>.tar.gz quantri@<IP>:/tmp/`, và chép kèm `deploy/vps/install-release.sh` lần đầu.
3. **Cài:** `sudo bash install-release.sh /tmp/nen-<mã>.tar.gz`.
4. **Quay lại bản cũ thủ công:** `sudo ln -sfn /srv/apps/nen/releases/<mã cũ> /srv/apps/nen/current && sudo systemctl restart app-nen`.

Chuẩn bị máy chủ một lần (người dùng `app-nen`, thư mục, tệp `/etc/apps/nen.env`, cài dịch vụ, Caddy): mục B2 đến B4 trong hướng dẫn quản trị.

## Giới hạn đã biết

- **Giới hạn tần suất endpoint quan sát phụ thuộc Cloudflare.** `lib/observability/edge-rate-limit.ts` dùng binding `OBSERVABILITY_RATE_LIMITER` của Cloudflare Workers. Trên VPS không có binding này, nên trong môi trường production hàm trả về "không cho phép", tức các endpoint `app/api/observability/auth-failure` và `storage-failure` sẽ từ chối mọi báo cáo. Cần một bộ giới hạn trong tiến trình hoặc cách khác trước khi dựa vào các endpoint này trên VPS. Chưa sửa.
- `/api/health` thăm dò Supabase nên trả 503 khi Supabase không với tới được, kể cả khi máy chủ khỏe. Script cài dùng `/login` để kiểm tra bản mới.
- Migration cơ sở dữ liệu áp **trước** khi chạy bản app mới, và quay lại bản app không hoàn tác migration.
