# Đặc tả mô-đun thẩm định và công nhận trường đạt chuẩn quốc gia (TN-15 / A19)

Phiên bản dự thảo 0.1, ngày 25/11/2026. Căn cứ: Thông tư 57/2026/TT-BGDĐT (Điều 5, 15–21, 24, 27; Biểu 3, 4, 5, 6, 7) và 6 văn bản của Sở GDĐT Quảng Ninh (Quyết định 1479 và 1480, hai Kế hoạch làm việc của Hội đồng, hai công văn tháng 10/2026). Quyết định liên quan: `ADR-003-APPRAISAL-ACCOUNT-FAMILY.md`.

**Đây là đặc tả để PM duyệt, chưa phải migration.** Tên bảng, hàm và cột là đề xuất. Chưa đối chiếu với migration 001–078 và 080–090; các chỗ nối với bảng hiện có (mục 4.3) cần kiểm tra khi viết migration.

Quy ước dữ liệu: **không chép họ tên, số điện thoại của cán bộ trong các văn bản của Sở vào tài liệu, dữ liệu thử hay ảnh chụp màn hình.** Dữ liệu thử dùng tên giả.

---

## 1. Phạm vi

**Trong phạm vi:** tài khoản và quyền của Hội đồng thẩm định; hồ sơ đề nghị thẩm định; phân công nhiệm vụ; phiếu kết quả theo tiêu chí và phiếu ý kiến (Biểu 3); tổng hợp mức theo Điều 5.3 và Điều 15; yêu cầu bổ sung và xác minh thực tế; họp, túc số, biểu quyết, biên bản (Biểu 5); thông báo kết quả (Biểu 4); ghi quyết định công nhận (Biểu 6); lưu trữ tại Sở.

**Ngoài phạm vi giai đoạn này:** ký số; biểu quyết trực tuyến từng người; thu hồi công nhận (Điều 20) và báo cáo năm Biểu 7 (để Pha 4); kiểm tra, giám sát (Điều 24.6); tích hợp CSDL quốc gia của Cục Quản lý chất lượng; thanh toán chế độ cho thành viên.

## 2. Các quyết định đã chốt (25/11/2026)

| # | Nội dung | Quyết định |
|---|---|---|
| Q1 | Ai mời thành viên | Chuyên viên Sở mời trong phạm vi đợt; Quản trị hệ thống chỉ cấp quyền thẩm định cho tài khoản Sở |
| Q2 | Giám đốc Sở | Chuyên viên nhập thay, tải tệp quyết định đã ký; chưa làm ký số |
| Q3 | Số thành viên | 7 hoặc 9. Khác thì **cảnh báo, không chặn** (xem 6.1) |
| Q4 | Thành viên là cán bộ trường khác | Cho phép, quyền theo hồ sơ (ADR-003) |
| Q5 | Phạm vi xem của thành viên | Xem toàn bộ hồ sơ của Hội đồng mình; phân công chỉ xác định người phụ trách |
| Q6 | Thời điểm xây lát cắt lõi | Có điều kiện: chỉ kéo lên sớm nếu Sở cần dùng; đợt 2026 sẽ kết thúc 30/11/2026, nên mốc cần là đợt 2027 (chờ Sở cho biết kế hoạch) |
| Q8 | Tên gọi | "Thẩm định và công nhận" thay "đánh giá ngoài"; vẫn lưu hồ sơ theo quy trình cũ (Điều 27.1) |
| Q9 | Phiếu ý kiến cá nhân | Không hiển thị cho trường; trường chỉ thấy yêu cầu bổ sung và Biểu 4 |
| O1 | Dưới 7 thành viên hoặc số chẵn | Cảnh báo mạnh, bắt buộc ghi lý do, không chặn (chốt 15/12/2026) |
| O2 | Cách biểu quyết | Thư ký nhập số phiếu; biểu quyết trực tuyến để sau (chốt 15/12/2026) |
| O4 | Ẩn kết quả tiêu chí giữa các thành viên | Ẩn đến khi tổng hợp; Chủ tịch được mở sớm (chốt 15/12/2026) |
| O5, O8 | Giới hạn tệp tải lên; nhập danh sách trường | Theo đề xuất ở mục 12 (chốt 15/12/2026) |

## 3. Thực tế vận hành của Sở (rút từ văn bản) và tác động lên thiết kế

| Quan sát | Tác động |
|---|---|
| Một Hội đồng phụ trách **nhiều trường** (5 trường THPT; 2 trường tiểu học và THCS), 9 thành viên mỗi Hội đồng | Hội đồng 1–n hồ sơ; Biểu 3 và Biểu 5 lập **theo từng trường** |
| Thành phần gồm chuyên viên các phòng Sở, lãnh đạo Văn phòng Sở, hiệu trưởng và phó hiệu trưởng trường khác | Tư cách thành viên độc lập với `nguoi_dung`; có trường hợp cùng tên địa phương, khác trường (cần so theo `co_so_id`, không theo tên) |
| **Một người ngồi trong hai Hội đồng** | Một `auth_user_id` có nhiều tư cách thành viên; màn hình "Hội đồng của tôi" liệt kê nhiều Hội đồng |
| Chủ tịch phân công; phân công **theo tiêu chí, áp cho tất cả trường trong Hội đồng**; có người "phối hợp" ở một tiêu chí (ví dụ nguồn lực ở tiêu chí 1.3); Thư ký cũng có thể được giao một tiêu chí | Phân công ở cấp Hội đồng, có thể ghi đè theo từng trường; vai `phu_trach` và `phoi_hop`; Thư ký và Phó Chủ tịch cũng được phân công |
| Kế hoạch yêu cầu "phân công rõ trách nhiệm... bảo đảm **không bỏ sót** nội dung" | Có kiểm tra **phủ phân công**: mỗi tiêu chí của mỗi trường có đúng một người phụ trách |
| Thành viên gửi kết quả cho **Phó Chủ tịch và Thư ký**; Phó Chủ tịch **rà soát, tổng hợp** 15 tiêu chí từng trường và xác định mức; Thư ký tổng hợp phiếu, lập biên bản, dự thảo báo cáo, lưu trữ | Luồng ba bước (mục 5.3); Phó Chủ tịch có quyền tổng hợp; Thư ký có quyền biên bản và lưu trữ |
| Thư ký "chuẩn bị hồ sơ, cung cấp cho các thành viên" | Thư ký quản lý bộ hồ sơ (tải lên, sắp xếp) |
| Hội đồng làm trong 1–3 tuần; hạn hoàn thành thẩm định, họp, thông báo, quyết định đều có mốc | Mốc hạn theo hồ sơ, nhắc việc, hạn 10 ngày làm việc ra quyết định (Điều 19.1) |
| "Hội đồng tự giải thể sau khi hoàn thành nhiệm vụ" | Trạng thái `da_giai_the` thu hồi toàn bộ quyền đọc của thành viên |
| Công văn yêu cầu trường gửi **báo cáo tự đánh giá, dữ liệu 3 năm học (2023–2024, 2024–2025, 2025–2026) kèm công văn đề nghị theo mẫu**, **không làm lại hồ sơ**, kế thừa dữ liệu theo các thông tư cũ | Hồ sơ lưu số và ngày công văn đề nghị; có nguồn dữ liệu cũ; dùng trạng thái "kế thừa, chờ cập nhật" đã có |
| Danh sách trường nêu loại hình (công lập, tư thục) và ghi chú "đã công nhận", "đề nghị công nhận mới" | Hồ sơ có `loai_de_nghi` (công nhận mới, công nhận lại, nâng Mức độ 2) |
| Danh sách theo kế hoạch của thành phố; Sở xác định hằng năm (Điều 17.2) | Đối tượng "đợt thẩm định" với danh sách trường nhập hoặc nhập từ bảng |
| Hồ sơ đánh giá ngoài và công nhận do **Sở lưu trữ** (công văn kiểm tra của Bộ) | Kho hồ sơ của Sở, gồm hồ sơ theo quy trình chuyển tiếp |
| Văn bản Sở có thể dùng từ ngữ của cấp học khác (Kế hoạch cho Hội đồng trường THPT ghi tên một số tiêu chí 3.x, 4.x theo cách gọi của mầm non) | Tên tiêu chí lấy từ bộ tiêu chuẩn theo cấp học của trường, không để người dùng gõ tay. Quan sát này cần xác nhận với Sở; không tự sửa văn bản của Hội đồng |

Hai Quyết định cho thấy thẩm quyền thành lập là Giám đốc Sở; người đề nghị là Chánh Văn phòng Sở. Vì vậy "chuyên viên phụ trách thẩm định" hiện là **Văn phòng Sở**, không phải một phòng chuyên về chất lượng. Một người có thể vừa là chuyên viên tham mưu vừa là Chủ tịch hoặc Thư ký (xem 4.2).

## 4. Tài khoản, vai trò và quyền

### 4.1. Họ tài khoản

| Họ | Gắn với | Có sẵn? |
|---|---|---|
| Nhà trường | `co_so_id` (`nguoi_dung_vai_tro`) | Có |
| Giám sát (Sở, xã) | Tỉnh hoặc xã (`tai_khoan_giam_sat`) | Có |
| **Thẩm định** | **Hội đồng** (`tham_dinh_thanh_vien`) | **Mới** |

Một người có thể có tư cách ở nhiều họ trừ quy tắc cũ "nhà trường hoặc giám sát" (giữ nguyên). Tư cách thành viên là ngoại lệ có chủ đích (ADR-003, quyết định 3).

### 4.2. Vai trò

| Mã | Vai trò | Cách có |
|---|---|---|
| `SO_STAFF` | Chuyên viên Sở phụ trách thẩm định (tham mưu, điều phối) | `PROVINCE_OFFICER` có `quyen_tham_dinh = 'tham_muu'` |
| `SO_DIRECTOR` | Giám đốc Sở hoặc người được ủy quyền | `PROVINCE_OFFICER` có `quyen_tham_dinh = 'giam_doc'` (giai đoạn đầu chuyên viên nhập thay, xem Q2) |
| `CHAIR` | Chủ tịch Hội đồng | `tham_dinh_thanh_vien.vai_tro = 'chu_tich'` |
| `VICE_CHAIR` | Phó Chủ tịch | `pho_chu_tich` |
| `SECRETARY` | Thư ký | `thu_ky` |
| `MEMBER` | Ủy viên | `uy_vien` |
| `OBSERVER` | Đại biểu tham dự (Biểu 5, mục I.4) | `dai_bieu`, tùy chọn |
| Trường | Hiệu trưởng, Thư ký của trường | Dùng `PRINCIPAL`, `SECRETARY` hiện có với capability mới |

Khi một người vừa là `SO_STAFF` vừa là `CHAIR`, hệ thống chọn **tư cách theo hành động**: quản trị đợt và thành viên dùng `SO_STAFF`; điều hành Hội đồng dùng `CHAIR`. Nhật ký ghi `tu_cach` cho mỗi thao tác.

### 4.3. Ma trận quyền (đề xuất)

Ký hiệu: **G** ghi, **X** xem, **P** chỉ phần mình phụ trách, **D** dự thảo, người có thẩm quyền xác nhận, **–** không.

| Hành động | SO_STAFF | SO_DIRECTOR | CHAIR | VICE_CHAIR | SECRETARY | MEMBER | OBSERVER | Trường |
|---|---|---|---|---|---|---|---|---|
| Lập đợt, danh sách trường | G | xác nhận | – | – | – | – | – | – |
| Nhập quyết định thành lập, thành viên | G | X | – | – | – | – | – | – |
| Tải và sắp xếp hồ sơ | G | – | – | – | G | – | – | nộp hồ sơ của mình |
| Xem hồ sơ trường của Hội đồng | X | X | X | X | X | X | – | của mình |
| Cam kết độc lập | – | – | G | G | G | G | – | – |
| Phân công nhiệm vụ | D | – | G | G (khi ủy quyền) | – | – | – | – |
| Ghi kết quả tiêu chí được giao (W1) | – | – | P | P | P | P | – | – |
| Lập phiếu ý kiến Biểu 3 | – | – | G | G | G | G | – | – |
| Xem kết quả tiêu chí của người khác | X (lưu trữ) | X | theo giai đoạn | theo giai đoạn | theo giai đoạn | theo giai đoạn | – | – |
| Tổng hợp kết quả tiêu chí, tính mức | – | – | G | G | X | X (sau tổng hợp) | – | – |
| Phát hành yêu cầu bổ sung, xác minh | – | – | G | G | G (theo kết luận) | đề xuất | – | trả lời |
| Chủ trì họp | – | – | G | G (khi ủy quyền) | – | – | – | – |
| Điểm danh, ghi biểu quyết | – | – | – | – | G | – | – | – |
| Lập, khóa biên bản Biểu 5 | – | – | ký | rà soát | G, ký | – | – | – |
| Ban hành thông báo Biểu 4 | D | G | – | – | – | – | – | X |
| Ghi quyết định công nhận Biểu 6 | D | G | – | – | – | – | – | X |
| Xem phiếu ý kiến cá nhân | X (lưu trữ) | X | X | X | X | chỉ của mình | – | **–** |
| Xem thông tin liên hệ thành viên | X | X | – | – | X | – | – | – |
| Kho lưu trữ của Sở | G | X | – | – | – | – | – | – |

Capability TypeScript (đề xuất, trong `lib/appraisal/capabilities.ts`): `appraisal.round.manage`, `appraisal.council.manage`, `appraisal.dossier.manage`, `appraisal.dossier.read`, `appraisal.pledge.sign`, `appraisal.assign.manage`, `appraisal.criterion.write`, `appraisal.opinion.write`, `appraisal.aggregate`, `appraisal.request.issue`, `appraisal.meeting.run`, `appraisal.attendance.record`, `appraisal.vote.record`, `appraisal.minutes.write`, `appraisal.minutes.sign`, `appraisal.notice.issue`, `appraisal.decision.record`, `appraisal.archive.read`; phía trường `action.appraisal.submit`, `action.appraisal.respond`.

## 5. Quy trình và trạng thái

### 5.1. Đợt và hồ sơ

`tham_dinh_dot`: `mo` → `dang_xu_ly` → `dong`.

`tham_dinh_ho_so` (một trường trong một đợt): `cho_tiep_nhan` → `da_tiep_nhan` (đóng băng mốc dữ liệu) → `dang_tham_dinh` → `da_hop` → `cho_quyet_dinh` → `da_cong_nhan` hoặc `chua_de_nghi_cong_nhan` → `dong`. Mọi bước chỉ tiến theo thứ tự, có ghi nhật ký; lùi bước chỉ do `SO_STAFF` kèm lý do.

Trạng thái tiếp nhận (phiếu W0, theo quy trình thẩm định của PM): kiểm tra hình thức, không đánh giá nội dung: báo cáo tự đánh giá đã phê duyệt; có ít nhất một khóa hoàn thành chương trình (Điều 16.1.a); dữ liệu 3 năm học liên tiếp (Điều 16.1.b); trường có tổ chức lại không (Điều 27.5, tham số cấu hình, không viết cứng mốc thời gian); mức trường tự xác định; thông tin điều kiện cơ sở vật chất.

### 5.2. Hội đồng

`tham_dinh_hoi_dong`: `du_thao` → `hieu_luc` (có số, ngày và tệp quyết định; kiểm tra thành phần đạt) → `da_giai_the` (tất cả hồ sơ đã `cho_quyet_dinh` trở đi, hoặc `SO_STAFF` chốt).

Thành viên: `moi` → `hoat_dong` (đăng nhập bằng email đã mời, xác nhận lời mời, ký cam kết độc lập) → `het_hieu_luc` (giải thể, rút lui). Lời mời gửi qua cơ chế email xác thực đã có; khớp bằng email đã xác thực, giống cách Hiệu trưởng nhận lời mời hiện nay.

### 5.3. Luồng thẩm định mỗi hồ sơ (bốn giai đoạn hiển thị)

| Giai đoạn (`giai_doan`) | Ai làm | Ai thấy kết quả tiêu chí |
|---|---|---|
| `nghien_cuu` | Từng thành viên ghi kết quả tiêu chí được giao (W1) và soạn phiếu Biểu 3; có thể gửi yêu cầu bổ sung đề xuất | Chỉ người ghi; Chủ tịch, Phó Chủ tịch, Thư ký thấy khi đã **gửi** |
| `tong_hop` | Phó Chủ tịch rà soát, tổng hợp 15 tiêu chí; hệ thống tính mức (6.2); Thư ký tổng hợp phiếu | Chủ tịch, Phó Chủ tịch, Thư ký |
| `thao_luan` | Họp: điểm danh, thảo luận, thống nhất kết quả tiêu chí (Hội đồng xác định), biểu quyết | Mọi thành viên |
| `hoan_thien` | Thư ký hoàn thiện biên bản Biểu 5; Chủ tịch và Thư ký ký; Sở lập Biểu 4 | Mọi thành viên; sau khi ban hành, trường thấy Biểu 4 |

Lý do ẩn kết quả giữa các thành viên trong `nghien_cuu`: tránh ảnh hưởng lẫn nhau trước khi tổng hợp. Chủ tịch có thể mở sớm sang `thao_luan`. Đây là lựa chọn thiết kế, Thông tư không quy định; cần PM xác nhận (O4).

Bốn tầng quyết định, không nhảy tầng: thành viên quyết ý kiến của mình → Hội đồng quyết theo đa số → Giám đốc Sở quyết định công nhận. Hệ thống không có thao tác "tự kết luận".

## 6. Quy tắc nghiệp vụ

### 6.1. Thành phần Hội đồng

- Bắt buộc có đủ 1 Chủ tịch, ít nhất 1 Phó Chủ tịch, 1 Thư ký trước khi chuyển `hieu_luc`. Thiếu thì **chặn**.
- Tổng số thành viên (không tính `OBSERVER`): đúng 7 hoặc 9 thì không cảnh báo. Khác thì **cảnh báo, không chặn**, ghi `ly_do_so_luong` bắt buộc. Từ đề xuất của đặc tả này (chưa được PM chốt, xem O1): dưới 7 và số chẵn cảnh báo mạnh hơn vì Điều 17.5 nêu "số lẻ"; trên 9 cảnh báo nhẹ theo quyết định Q3.
- Quyền biểu quyết: mặc định mọi thành viên có quyền (Biểu 5 xếp Thư ký trong danh sách thành viên); `co_quyen_bieu_quyet` cho phép Sở đánh dấu ngoại lệ (Biểu 5, mục VII có "số thành viên có quyền biểu quyết").

### 6.2. Tính mức (Điều 5.3, Điều 15)

Cho mỗi cấp học của trường, với tập kết quả tiêu chí `muc_hoi_dong` (0, 1, 2; null là chưa xác định):

```
bat_buoc = {1.3, 1.4, 2.1, 2.2, 3.1, 3.2, 4.1, 4.2}      -- lấy từ tieu_chi.la_bat_buoc, không viết cứng
con_lai  = 7 tiêu chí còn lại
Mức 2 nếu: mọi bat_buoc >= 2  và  số con_lai >= 2 là >= 5  và  mọi con_lai >= 1
Mức 1 nếu: mọi bat_buoc >= 1  và  số con_lai >= 1 là >= 5
Không đạt Mức 1 trong các trường hợp còn lại
Có tiêu chí null: trả "chưa đủ dữ liệu", không trả 0
Trường nhiều cấp học: lấy mức thấp nhất của các cấp (Điều 15.2)
```

Hệ thống hiển thị kèm **điều kiện còn thiếu để lên mức cao hơn** (ví dụ tiêu chí bắt buộc nào chưa đạt Mức 2). Kết quả là **gợi ý** cho Phó Chủ tịch; Hội đồng quyết bằng biểu quyết.

Không hiển thị bảng xếp hạng, điểm tổng hay so sánh giữa các trường (Điều 5.3.e). Chỉ số định lượng chính chỉ để đối chiếu, không tự dẫn tới "không đạt" (Điều 27.4, hiệu lực đến 31/12/2028).

### 6.3. Điều kiện công nhận (Biểu 5, mục V)

Mỗi hồ sơ có các dòng: khóa hoàn thành chương trình (16.1.a), dữ liệu ≥ 3 năm học liên tiếp (16.1.b), mức thực hiện (16.1.c, lấy từ kết luận mục IV), cơ sở vật chất và an toàn (16.1.d), yêu cầu khác (nếu có). Mỗi dòng `dat` hoặc `chua_dat` kèm căn cứ. Với hồ sơ `trong_he_thong`, hệ thống gợi ý dòng 16.1.b bằng cách kiểm tra từng năm học: có năm học, có báo cáo tự đánh giá đã phê duyệt, có kế hoạch cải tiến. **Chỉ gợi ý**; thành viên xác nhận.

### 6.4. Họp và biểu quyết

- Túc số: số thành viên dự (trực tiếp hoặc kết hợp trực tuyến) ≥ ⌈2/3 × tổng số thành viên⌉ (Điều 17.7.c). Ví dụ 9 người cần ít nhất 6. Không đủ túc số thì không cho khóa biên bản.
- Biểu quyết hai nội dung cho mỗi trường: mức thực hiện (không đạt Mức 1, Mức 1, Mức 2) và đề xuất công nhận (không đề nghị, Mức độ 1, Mức độ 2). Thư ký **nhập số phiếu** từng phương án (Biểu 5, mục VII); tổng không vượt số thành viên tham gia biểu quyết; tỷ lệ tính trên tổng số thành viên tham gia biểu quyết (chú thích 5 của Biểu 5).
- Đa số: phương án có hơn 50% số phiếu của người tham gia biểu quyết. Chưa có phương án nào đạt thì cảnh báo, không khóa.
- Ý kiến bảo lưu của thành viên được ghi riêng (Biểu 5, mục VI.2).
- Hình thức: `truc_tiep` hoặc `ket_hop`; không có hình thức chỉ trực tuyến.

### 6.5. Kiểm soát độc lập

| Lớp | Thực hiện |
|---|---|
| Hệ thống kiểm được | Khi thêm thành viên, đối chiếu `co_so_id_cong_tac` và các vai trò (kể cả đã hết hạn, `valid_until`) trong `nguoi_dung_vai_tro` với trường được thẩm định. Trùng thì **chặn chốt** Hội đồng. Đối chiếu theo `co_so_id`, không theo tên trường hay xã |
| Không kiểm được | Người từng công tác ở trường trong 5 năm liền kề nhưng không còn dữ liệu trong hệ thống: **cam kết bắt buộc** (`tham_dinh_cam_ket_doc_lap`), có dấu thời gian, người xác nhận |
| Không hai vai | Thành viên là chuyên gia hoặc cộng tác viên PDT đã làm dịch vụ cho trường đó: đối chiếu bảng vai trò theo từng trường (công việc E01 trong báo cáo hợp nhất 17/11/2026); chưa có bảng này thì cam kết có câu hỏi riêng |
| Phát sinh về sau | Thành viên báo tình huống trong hệ thống; Chủ tịch và `SO_STAFF` xử lý; nội dung đưa vào Biểu 5, mục I.5 |

Giao diện chỉ ghi "đã ghi nhận cam kết và các kiểm tra đã chạy". Không dùng từ "bảo đảm độc lập".

### 6.6. Phân công và phủ phân công

- Phân công ở cấp Hội đồng: (thành viên, phạm vi, vai). Phạm vi: `tieu_chi` (mã như 1.4), `tieu_chuan` (1–4), `dieu_kien_cong_nhan`, `tong_hop`, `ho_so_luu_tru`. Có thể ghi đè theo từng hồ sơ.
- Vai: `phu_trach` (chịu trách nhiệm ghi kết quả), `phoi_hop`.
- Kiểm tra phủ: mỗi tiêu chí của mỗi hồ sơ có **đúng một** `phu_trach`; có tiêu chí không ai phụ trách hoặc có hai người cùng `phu_trach` thì cảnh báo trước khi chuyển sang `nghien_cuu`.
- Mã tiêu chí lưu theo mã (`1.1`…`4.3`), tên lấy từ bộ tiêu chuẩn theo cấp học của trường. Tiêu chí tồn tại trong bộ tiêu chuẩn của trường mới được phân công.
- Thành viên chỉ **ghi** kết quả tiêu chí được giao, nhưng **đọc** toàn bộ hồ sơ của Hội đồng (Q5).

## 7. Dữ liệu (đề xuất)

Tiền tố `tham_dinh_`. Mọi bảng: `id uuid`, `created_at`, `updated_at`, bật RLS, `revoke all from public, anon`; chỉ truy cập qua hàm `fn_td_*` (`security definer`, `search_path = pg_catalog, public`), theo mẫu migration 079. Chi tiết cột chính:

| Bảng | Cột chính | Ràng buộc đáng chú ý |
|---|---|---|
| `tham_dinh_dot` | `tinh_thanh`, `ten`, `nam`, `ke_hoach_so`, `trang_thai` | Một tỉnh có nhiều đợt |
| `tham_dinh_ho_so` | `dot_id`, `co_so_id`, `nguon` (`trong_he_thong`, `tai_len`), `quy_trinh` (`tt57`, `chuyen_tiep_27_1`), `loai_de_nghi` (`cong_nhan_moi`, `cong_nhan_lai`, `nang_muc_2`), `muc_tdg_truong`, `muc_do_de_nghi`, `cong_van_so`, `cong_van_ngay`, `thoi_diem_tiep_nhan`, `nam_hoc_ids uuid[]`, `giai_doan`, `trang_thai`, `hoi_dong_id`, `han_*` | Mỗi (đợt, trường) một hồ sơ |
| `tham_dinh_tep` | `ho_so_id`, `loai`, `storage_path`, `sha256`, `nguoi_tai`, `ghi_chu_vi_tri_luu` | Bucket riêng `appraisal-files`; giới hạn kích thước và định dạng cùng kho minh chứng (cần xác nhận) |
| `tham_dinh_hoi_dong` | `dot_id`, `so_quyet_dinh`, `ngay_quyet_dinh`, `tep_quyet_dinh`, `trang_thai`, `ly_do_so_luong` | Số quyết định không rỗng khi `hieu_luc` |
| `tham_dinh_thanh_vien` | `hoi_dong_id`, `auth_user_id`, `email`, `ho_ten`, `chuc_vu`, `don_vi`, `co_so_id_cong_tac`, `vai_tro`, `co_quyen_bieu_quyet`, `trang_thai`, `hieu_luc_tu`, `hieu_luc_den` | Duy nhất (`hoi_dong_id`, email chữ thường); một `chu_tich` và một `thu_ky` trên mỗi Hội đồng |
| `tham_dinh_cam_ket_doc_lap` | `thanh_vien_id`, `ho_so_id`, `kiem_tra_tu_dong jsonb`, `cam_ket`, `tinh_huong`, `xu_ly`, `xac_nhan_boi`, `xac_nhan_luc` | Duy nhất (`thanh_vien_id`, `ho_so_id`) |
| `tham_dinh_phan_cong` | `hoi_dong_id`, `ho_so_id` (null là mọi hồ sơ), `thanh_vien_id`, `pham_vi`, `ma_tieu_chi`, `tieu_chuan`, `vai`, `han` | Kiểm tra phủ ở hàm, không ràng buộc cứng |
| `tham_dinh_ket_qua_thanh_vien` (W1) | `ho_so_id`, `thanh_vien_id`, `cap_hoc`, `ma_tieu_chi`, `muc_tdg` (chụp lại), `muc_de_xuat` (0, 1, 2), `nhan_dinh` (`du_minh_chung`, `chua_du`, `chua_co`, `khong_ap_dung`), `can_cu`, `can_lam_ro`, `trang_thai` (`nhap`, `da_gui`) | Duy nhất (`ho_so_id`, `thanh_vien_id`, `cap_hoc`, `ma_tieu_chi`) |
| `tham_dinh_phieu_y_kien` (Biểu 3) | `ho_so_id`, `thanh_vien_id`, `bao_cao_tdg`, `du_lieu`, `muc_tdg_truong`, `muc_thanh_vien`, `dieu_kien`, `can_cu`, `diem_manh jsonb`, `han_che jsonb`, `khuyen_nghi`, `y_kien_khac`, `trang_thai`, `gui_luc` | Duy nhất (`ho_so_id`, `thanh_vien_id`); sau khi `da_gui` không sửa, chỉ lập bản bổ sung |
| `tham_dinh_ket_qua_hoi_dong` (Biểu 5 mục IV) | `ho_so_id`, `cap_hoc`, `ma_tieu_chi`, `muc_tdg`, `muc_hoi_dong`, `can_cu`, `nhan_xet`, `ghi_chu`, `tong_hop_boi` | Duy nhất (`ho_so_id`, `cap_hoc`, `ma_tieu_chi`) |
| `tham_dinh_dieu_kien` (Biểu 5 mục V) | `ho_so_id`, `ma_yeu_cau`, `ket_qua`, `can_cu`, `ghi_chu` | |
| `tham_dinh_yeu_cau_bo_sung` | `ho_so_id`, `tu_thanh_vien_id`, `noi_dung`, `han`, `trang_thai` (`nhap`, `da_gui`, `da_tra_loi`, `dong`), `phan_hoi`, `tep` | Chỉ trường thấy bản `da_gui` trở đi |
| `tham_dinh_xac_minh` | `ho_so_id`, `thoi_gian`, `thanh_phan`, `noi_dung`, `tep` | Chỉ khi Hội đồng quyết (Điều 18.2.c) |
| `tham_dinh_cuoc_hop`, `tham_dinh_diem_danh` | thời gian, địa điểm, hình thức, trạng thái; (`cuoc_hop_id`, `thanh_vien_id`, `co_mat`) | |
| `tham_dinh_bieu_quyet` | `cuoc_hop_id`, `ho_so_id`, `noi_dung`, `phuong_an`, `so_phieu`, `y_kien_bao_luu` | Tổng phiếu ≤ số thành viên tham gia biểu quyết |
| `tham_dinh_bien_ban` | `ho_so_id`, `cuoc_hop_id`, `noi_dung_khoa jsonb`, `tep_path`, `sha256`, `trang_thai` (`nhap`, `cho_ky`, `da_ky`) | `da_ky` bất biến; chỉ đủ túc số mới khóa |
| `tham_dinh_thong_bao` (Biểu 4), `tham_dinh_quyet_dinh_cong_nhan` (Biểu 6) | số, ngày, tệp, mức độ, `hieu_luc_den` (bằng 5 năm, Điều 19.2), `trang_thai` | Biểu 4 là tài liệu công khai duy nhất |

Cột nối với bảng hiện có: `co_so_id` (`co_so_giao_duc`), `nam_hoc_ids` (`nam_hoc`), mã tiêu chí khớp `tieu_chi.ma` và `tieu_chi.la_bat_buoc`, `cap_hoc` khớp kiểu `cap_hoc`. Bảng `tu_danh_gia`, `minh_chung`, `bao_cao` **không bị sửa**.

Cột mới trên bảng hiện có (duy nhất): `tai_khoan_giam_sat.quyen_tham_dinh text not null default 'khong' check (quyen_tham_dinh in ('khong','tham_muu','giam_doc'))`.

## 8. Hàm và API (đề xuất)

| Hàm | Người gọi | Việc làm | Nhật ký (`APPRAISAL_*`) |
|---|---|---|---|
| `fn_td_tao_dot`, `fn_td_them_ho_so` | `SO_STAFF` | Tạo đợt; thêm trường vào đợt | `ROUND_CREATED`, `DOSSIER_ADDED` |
| `fn_td_nhap_hoi_dong`, `fn_td_them_thanh_vien` | `SO_STAFF` | Ghi quyết định; thêm thành viên; kiểm tra xung đột | `COUNCIL_SAVED`, `MEMBER_ADDED` |
| `fn_td_kiem_tra_hoi_dong` | `SO_STAFF` | Trả cảnh báo: số lượng, thiếu vai trò, xung đột | – |
| `fn_td_chot_hoi_dong`, `fn_td_giai_the` | `SO_STAFF` | `hieu_luc` hoặc `da_giai_the`; gửi lời mời; thu hồi quyền khi giải thể | `COUNCIL_ACTIVATED`, `COUNCIL_CLOSED` |
| `fn_td_hoi_dong_cua_toi`, `fn_td_ho_so_cua_toi` | Thành viên | Liệt kê Hội đồng và hồ sơ theo tư cách | – |
| `fn_td_co_the_xem_ho_so(ho_so_id)` | (hàm trợ giúp, dùng trong RLS và Storage) | Thành viên hoạt động, Hội đồng `hieu_luc`, hồ sơ thuộc Hội đồng, chưa giải thể | – |
| `fn_td_mo_ho_so`, `fn_td_mo_minh_chung`, `fn_td_mo_bao_cao` | Thành viên | Đọc dữ liệu trường; ghi nhật ký mỗi lượt mở (như `fn_giam_sat_mo_*`) | `DOSSIER_OPENED`, `EVIDENCE_OPENED`, `REPORT_OPENED` |
| `fn_td_luu_cam_ket` | Thành viên | Ký cam kết độc lập cho từng hồ sơ | `PLEDGE_SIGNED` |
| `fn_td_luu_phan_cong`, `fn_td_kiem_tra_phu_phan_cong` | `CHAIR`, `VICE_CHAIR` (ủy quyền), `SO_STAFF` (dự thảo) | Lưu phân công; trả danh sách tiêu chí chưa phủ hoặc trùng | `ASSIGNMENT_SAVED` |
| `fn_td_luu_ket_qua_thanh_vien`, `fn_td_gui_ket_qua` | Thành viên (tiêu chí được giao) | Ghi và gửi W1 | `CRITERION_SAVED`, `CRITERION_SENT` |
| `fn_td_luu_phieu_y_kien`, `fn_td_gui_phieu` | Thành viên | Biểu 3 | `OPINION_SAVED`, `OPINION_SENT` |
| `fn_td_tong_hop`, `fn_td_tinh_muc` | `VICE_CHAIR`, `CHAIR` | Tổng hợp vào `ket_qua_hoi_dong`; tính mức (6.2) | `AGGREGATED` |
| `fn_td_chuyen_giai_doan` | `CHAIR` | `nghien_cuu` → `tong_hop` → `thao_luan` → `hoan_thien` | `STAGE_CHANGED` |
| `fn_td_phat_hanh_yeu_cau_bo_sung`, `fn_td_tra_loi_bo_sung` | `CHAIR`/`SECRETARY`; trường | Yêu cầu bổ sung và phản hồi | `REQUEST_ISSUED`, `REQUEST_ANSWERED` |
| `fn_td_tao_cuoc_hop`, `fn_td_diem_danh`, `fn_td_ghi_bieu_quyet` | `SECRETARY` | Họp, túc số, số phiếu | `MEETING_SAVED`, `QUORUM_CHECKED`, `VOTE_RECORDED` |
| `fn_td_lap_bien_ban`, `fn_td_khoa_bien_ban` | `SECRETARY`; ký bởi `CHAIR` và `SECRETARY` | Biểu 5, khóa bản | `MINUTES_LOCKED` |
| `fn_td_ban_hanh_thong_bao`, `fn_td_ghi_quyet_dinh` | `SO_DIRECTOR` (hoặc `SO_STAFF` nhập thay) | Biểu 4, Biểu 6; hạn 10 ngày làm việc | `NOTICE_ISSUED`, `DECISION_RECORDED` |
| `fn_td_truong_nop_ho_so` | Trường | Ghi công văn đề nghị, liên kết dữ liệu 3 năm | `SCHOOL_SUBMITTED` |
| `fn_td_kiem_tra_du_lieu_3_nam` | Thành viên, `SO_STAFF` | Gợi ý 16.1.b | – |

Storage: bucket `appraisal-files` (hồ sơ tải lên, quyết định, biên bản đã ký) và chính sách đọc tệp minh chứng, báo cáo của trường theo `fn_td_co_the_xem_ho_so`, theo mẫu `fn_giam_sat_co_the_doc_tep_*`.

## 9. Màn hình

| Route | Người dùng | Nội dung |
|---|---|---|
| `/tham-dinh` | Thành viên | Hội đồng của tôi (có thể nhiều); hạn việc |
| `/tham-dinh/hoi-dong/[id]` | Thành viên | Danh sách hồ sơ trong Hội đồng; tiến độ; phân công |
| `/tham-dinh/ho-so/[id]` | Thành viên | Các thẻ: Hồ sơ và dữ liệu; Nhiệm vụ của tôi (W1); Tổng hợp (Phó Chủ tịch, Chủ tịch); Phiếu ý kiến (Biểu 3); Yêu cầu bổ sung; Họp và biên bản |
| `/giam-sat/tham-dinh` | `SO_STAFF`, `SO_DIRECTOR` | Đợt, hồ sơ, Hội đồng, thành viên, tiến độ và hạn, kho lưu trữ |
| Hộp trong `/viec-cua-toi` và `/bao-cao` của trường | Hiệu trưởng, Thư ký trường | Nộp hồ sơ đề nghị; trả lời yêu cầu bổ sung; xem Biểu 4 |

Không gian làm việc "Hội đồng thẩm định" thêm vào ô "Khu vực làm việc" hiện có. Khi ở không gian này hệ thống chỉ xét tư cách thẩm định; khi ở không gian nhà trường chỉ xét vai trò cấp cơ sở (giữ quy tắc đang có trong ma trận năng lực).

Xuất tệp: Biểu 3, 4, 5 từ dữ liệu có cấu trúc, đúng thể thức; Biểu 6 và Biểu 7 ở Pha 4. Mọi tệp xuất ghi "bản nháp" đến khi khóa.

## 10. Kiểm thử chấp nhận (bắt buộc trước khi áp production)

Bộ kiểm thử SQL mới theo mẫu `supabase/tests/0xx_*_test.sql`; kiểm thử đơn vị cho `lib/appraisal/*`; kiểm tra tự động ma trận tài liệu với mã.

1. Thành viên Hội đồng A **không** đọc được bất kỳ dữ liệu nào của hồ sơ thuộc Hội đồng B (kể cả qua Storage).
2. Thành viên đồng thời thuộc hai Hội đồng đọc đúng từng bên theo hồ sơ; hết hiệu lực một bên không ảnh hưởng bên kia.
3. Hội đồng `da_giai_the`: mọi truy cập đọc của thành viên bị từ chối ngay.
4. Hiệu trưởng trường X là thành viên Hội đồng thẩm định trường Y; không đọc được dữ liệu trường X qua tư cách thành viên; không ghi được vào bất kỳ bảng dữ liệu trường nào qua tư cách thành viên.
5. Thành viên cùng trường với hồ sơ bị chặn chốt Hội đồng; thành viên cũ (vai trò đã `valid_until`) cũng bị chặn.
6. Hội đồng thiếu Chủ tịch, Phó Chủ tịch hoặc Thư ký không chuyển được `hieu_luc`; 6 hoặc 8 hoặc 11 thành viên chuyển được kèm cảnh báo và lý do.
7. Thành viên không ghi được kết quả tiêu chí không được giao; không sửa được sau khi `da_gui`.
8. Giai đoạn `nghien_cuu`: thành viên không thấy kết quả của người khác; Phó Chủ tịch thấy bản `da_gui`.
9. Túc số đúng ⌈2/3⌉ với 7 và 9 thành viên; không khóa được biên bản khi thiếu túc số; biên bản `da_ky` không sửa được.
10. `fn_td_tinh_muc` đúng cho các ca biên: 8 bắt buộc đạt đủ nhưng chỉ 4/7 tiêu chí còn lại; Mức 2 với 1 tiêu chí còn lại dưới Mức 1; trường nhiều cấp học lấy mức thấp nhất; tiêu chí null trả "chưa đủ dữ liệu".
11. Trường không thấy phiếu ý kiến cá nhân, chỉ thấy yêu cầu bổ sung đã phát hành và Biểu 4 đã ban hành.
12. Tài khoản `SYSTEM_ADMIN` không đọc nội dung hồ sơ thẩm định (giữ nguyên tắc chỉ xem metadata).
13. Mọi lượt mở hồ sơ, minh chứng, báo cáo ghi nhật ký có `tu_cach`; nhật ký không chứa nội dung nhạy cảm.
14. Quét `SECURITY DEFINER` đúng `search_path = pg_catalog, public` (cổng kiểm tra 017 hiện có).

Kịch bản thử nghiệm (UAT) dựng lại **cấu trúc** của hai Hội đồng thực tế bằng tên giả: Hội đồng 9 người với 5 trường THPT; Hội đồng 9 người với 2 trường (một trường nhiều cấp học); một người ngồi trong cả hai; phân công theo tiêu chí áp cho mọi trường; Phó Chủ tịch tổng hợp; Thư ký lập biên bản.

## 11. Kế hoạch triển khai (tóm tắt, chi tiết ở báo cáo)

| Pha | Nội dung | Điều kiện vào |
|---|---|---|
| 0 | Chốt đặc tả này, các câu hỏi mở (mục 12) | PM duyệt |
| 1 | Tài khoản và quyền: `quyen_tham_dinh`, thành viên, cam kết, `fn_td_co_the_xem_ho_so`, kiểm thử 1–6 | Sau cửa sổ chuyển đổi 19–20/12 (trên staging trước) |
| 2 | Hồ sơ (hai nguồn), phân công, phủ phân công, W1 | Pha 1 xong |
| 3 | Phiếu Biểu 3, tổng hợp, tính mức, yêu cầu bổ sung, họp, biên bản Biểu 5, Biểu 4 | Pha 2 xong |
| 4 | Biểu 6, hiệu lực 5 năm, nâng mức, thu hồi, Biểu 7, kho lưu trữ | Pha 3 xong |

## 12. Điểm còn mở

| # | Nội dung | Đề xuất |
|---|---|---|
| O1 | Thành viên dưới 7 hoặc số chẵn: cảnh báo mạnh hay chỉ cảnh báo? (PM mới chốt phần "nhiều hơn 9") | Cảnh báo, bắt buộc lý do, không chặn |
| O2 | Biểu quyết trực tuyến từng người, hay Thư ký nhập số phiếu | Thư ký nhập số phiếu (như Biểu 5); biểu quyết trực tuyến để sau |
| O3 | Kế hoạch đợt thẩm định 2027 của Sở (số trường, thời gian) | Xin Sở; quyết định mốc xây lát cắt lõi |
| O4 | Ẩn kết quả tiêu chí giữa các thành viên trong giai đoạn nghiên cứu | Ẩn đến khi tổng hợp; Chủ tịch được mở sớm |
| O5 | Giới hạn kích thước và định dạng tệp hồ sơ tải lên | Dùng cùng giới hạn kho minh chứng; kiểm tra khi viết migration |
| O6 | Điều 27.5.c: mốc "ít nhất 06 tháng" theo Quyết định 3220/QĐ-BGDĐT ngày 05/11/2026 (nêu trong skill thẩm định của PM, **chưa đối chiếu văn bản gốc**) so với "18 tháng" trong bản PDF | Để thành tham số cấu hình; PM đối chiếu văn bản gốc |
| O7 | Tên tỉnh/thành phố trong `danh_muc_tinh_thanh` cho Sở "thành phố Quảng Ninh" | **Đã kiểm 15/12/2026 trên mã nguồn:** khớp. Danh mục có dòng `('22', 'Quảng Ninh')` (migration 073, theo Quyết định 19/2025/QĐ-TTg); `tai_khoan_giam_sat.tinh_thanh` và `co_so_giao_duc.tinh_thanh` dùng đúng giá trị `Quảng Ninh`. Danh mục chỉ lưu tên riêng, không có từ chỉ cấp hành chính. Giữ nguyên khóa; phần "UBND thành phố" hoặc "UBND tỉnh" ở đầu Biểu 4 và Biểu 6 do mẫu xuất lấy từ một trường hiển thị riêng, không đổi `ten` (các cột tham chiếu như `tai_khoan_giam_sat.tinh_thanh` dùng chính giá trị này làm khóa). Chưa kiểm dữ liệu thật trên cơ sở dữ liệu đang chạy, chỉ kiểm mã nguồn migration và seed |
| O8 | Phương án nhập danh sách 26 trường trong Phụ lục của công văn: nhập tay, hay nhập bảng | Nhập bảng, khớp `co_so_giao_duc` theo **tên trường và xã/phường** (Phụ lục không có mã trường), Sở xác nhận từng dòng khớp. Đã đối chiếu mẫu 7 trường (THPT Hồng Đức, THPT Hạ Long, THPT Nguyễn Du, THPT Trần Quốc Tuấn, THPT Đông Thành, TH và THCS Kỳ Thượng, Tiểu học Tiên Yên): đều có trong seed migration 062 với xã/phường trùng Phụ lục |
