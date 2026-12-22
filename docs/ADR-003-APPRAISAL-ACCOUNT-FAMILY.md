# ADR-003 - Họ tài khoản thẩm định (Hội đồng thẩm định theo Thông tư 57)

## Trạng thái

Đề xuất, đã được chủ dự án chốt hướng ngày 25/11/2026. Chưa có migration. Đặc tả chi tiết: `docs/DAC-TA-MO-DUN-THAM-DINH.md`.

## Bối cảnh

Thông tư 57/2026/TT-BGDĐT (Điều 17–21) giao Giám đốc Sở GDĐT thành lập Hội đồng thẩm định để xem xét việc đáp ứng yêu cầu công nhận trường đạt chuẩn quốc gia. Hội đồng gồm 7 hoặc 9 người: lãnh đạo, chuyên viên Sở, cán bộ quản lý và giáo viên của **các trường khác**, chuyên gia. Một Hội đồng thường phụ trách **nhiều trường** trong một đợt và tự giải thể sau khi xong nhiệm vụ (Quyết định 1479 và 1480 của Sở GDĐT Quảng Ninh, tháng 10/2026). Một người có thể ngồi trong **nhiều Hội đồng**.

Hệ thống hiện có hai họ tài khoản:

1. Tài khoản nhà trường: 8 vai trò (`AppRole`), gắn một `co_so_id` qua `nguoi_dung_vai_tro`.
2. Tài khoản giám sát (`tai_khoan_giam_sat`, migration 079): Sở hoặc xã/phường, chỉ xem, phạm vi theo tỉnh hoặc xã. Trigger chặn một tài khoản vừa thuộc trường vừa là giám sát.

Cả hai không phù hợp: thành viên Hội đồng không thuộc trường được thẩm định, không cần xem cả tỉnh, và có thể đồng thời là hiệu trưởng một trường khác.

## Quyết định

1. Thêm **họ tài khoản thứ ba, "thẩm định"**. Đó là **tư cách thành viên của một Hội đồng**, lưu ở bảng riêng, không phải thêm giá trị vào `AppRole` và không ghi vào `nguoi_dung_vai_tro`.
2. Quyền đọc dữ liệu trường được cấp **theo hồ sơ trong Hội đồng**, có hiệu lực từ lúc Hội đồng có quyết định đến lúc giải thể. Thành viên không có quyền đọc ngoài các hồ sơ của Hội đồng mình.
3. Quy tắc "một tài khoản chỉ thuộc một họ" của migration 079 **không áp** cho tư cách thành viên Hội đồng. Hiệu trưởng trường A có thể là ủy viên Hội đồng thẩm định trường B. Việc chuyển ngữ cảnh dùng ô "Khu vực làm việc" đã có.
4. Chuyên viên Sở phụ trách thẩm định vẫn là `PROVINCE_OFFICER`, thêm cột `quyen_tham_dinh` (`khong`, `tham_muu`, `giam_doc`). Người này có thể đồng thời là thành viên Hội đồng. Mỗi thao tác ghi nhật ký **tư cách** thực hiện (tham mưu hay thành viên).
5. Hội đồng **chỉ đọc** dữ liệu của trường và **chỉ ghi** vào bảng `tham_dinh_*`. Trường chỉ ghi vào hai nơi: hồ sơ đề nghị thẩm định và phản hồi yêu cầu bổ sung.
6. Hệ thống phải **dùng được cho trường chưa dùng NỀN**: hồ sơ có hai nguồn, `trong_he_thong` (đọc dữ liệu đã có) và `tai_len` (Sở hoặc Thư ký tải tệp). Phần lớn trường trong đợt thẩm định hiện chưa dùng NỀN.
7. Mọi quyết định là của con người theo bốn tầng: thành viên cho ý kiến, Hội đồng quyết theo đa số, Giám đốc Sở quyết định công nhận. Hệ thống chỉ gợi ý và tính toán theo Điều 5.3, không tự kết luận (Điều 27.4).
8. Phương án quyền nằm ở cơ sở dữ liệu (RLS và hàm `security definer`), theo mẫu `fn_giam_sat_*`. Giao diện chỉ phản ánh.

## Phương án đã cân nhắc

| Phương án | Lý do không chọn |
|---|---|
| Thêm vai trò thẩm định vào `AppRole` và `nguoi_dung_vai_tro` | Vai trò này gắn `co_so_id`. Gán vai trò tại trường được thẩm định vi phạm tính độc lập (Điều 17.6.a), gán tại trường khác thì cho thành viên quyền ở đó mà họ không cần |
| Mở rộng `tai_khoan_giam_sat` thêm vai trò thành viên Hội đồng | Phạm vi theo tỉnh/xã quá rộng. Trigger chặn trùng họ làm hiệu trưởng không thể là thành viên |
| Cấp quyền xem toàn tỉnh cho thành viên Hội đồng | Vi phạm nguyên tắc tối thiểu quyền; lộ dữ liệu trường ngoài đợt |
| Tách hệ thống riêng cho thẩm định | Mất dữ liệu 3 năm học và minh chứng đã có; nhân đôi vận hành |

## Hệ quả

- Cần migration mới từ số 091 (bảng `tham_dinh_*`, cột `quyen_tham_dinh`, hàm `fn_td_*`, chính sách Storage).
- Cần `lib/appraisal/capabilities.ts` và `types.ts` riêng, không sửa `lib/auth/capabilities.ts` (`AppRole` của trường giữ nguyên). Cập nhật `docs/MATRAN-NANG-LUC-VAI-TRO.md`, `docs/luong-man-hinh-theo-vai-tro.md`, `docs/PHAN-CAP-GIAM-SAT.md`.
- Mọi lượt mở hồ sơ, minh chứng, báo cáo ghi `APPRAISAL_*` vào `nhat_ky_truy_cap`.
- Kiểm soát độc lập chỉ kiểm được phần dữ liệu có trong hệ thống; phần còn lại là cam kết có ghi nhật ký. Giao diện không được tuyên bố hệ thống "bảo đảm" độc lập.
- Cần bộ kiểm thử RLS riêng (xem mục 10 của đặc tả) trước khi áp lên production.
- Migration chỉ áp lên production sau cửa sổ chuyển đổi hạ tầng và khi PM xác nhận.
