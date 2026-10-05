# Sao lưu dữ liệu hằng tuần

## Phạm vi

- Có: dữ liệu cơ sở dữ liệu của schema `public` và `auth`.
- Không có: tệp minh chứng và tệp báo cáo trong Storage (quyết định của chủ dự án).

**Hệ quả:** nếu Storage hỏng hoặc bị xóa, khôi phục cơ sở dữ liệu vẫn giữ bản ghi nhưng tệp thật không còn, và hash/đường dẫn không còn khớp tệp. Bản dự phòng tệp duy nhất là **gói lưu trữ năm học** mà từng trường tự xuất về máy. Nên nhắc trường xuất gói sau mỗi kỳ báo cáo.

## Chạy thủ công

```bash
# Chuỗi kết nối cơ sở dữ liệu lấy từ bảng điều khiển Supabase; không lưu vào repository.
export SUPABASE_DB_URL='postgresql://...'
# Tùy chọn: mã hóa bằng age (https://github.com/FiloSottile/age); giữ khóa riêng ở nơi an toàn.
export BACKUP_AGE_RECIPIENT='age1...'
# Tùy chọn: số bản giữ lại (mặc định 8).
export BACKUP_KEEP=8
npm run backup:data -- --out D:/Sao-luu/kiemdinh
```

Script từ chối ghi vào thư mục của repository, kiểm tra bản dump (có dữ liệu `public` và dòng kết thúc hợp lệ), ghi `*.manifest.json` kèm SHA-256 và xóa các bản cũ vượt số lượng giữ lại.

## Chưa quyết định (nên chốt trước khi đặt lịch tự động)

1. Nơi lưu bản sao lưu ("lưu theo Server" cụ thể là đâu). Lưu cùng nhà cung cấp với dữ liệu thì không bảo vệ được khi mất tài khoản nhà cung cấp.
2. Người giữ khóa mã hóa và cách giữ bản dự phòng khóa.
3. Cách chạy lịch: dịch vụ sao lưu/PITR của Supabase theo gói đang dùng, hay tác vụ định kỳ trên máy chủ riêng.

Sau khi chốt, đặt lịch tuần và diễn tập khôi phục theo `supabase/runbooks/RESTORE-DRILL.md` mỗi quý.

## Không làm

- Không đưa chuỗi kết nối, khóa hay bản sao lưu vào Git.
- Không coi dump có dòng kết thúc hợp lệ là bằng chứng khôi phục thành công.
