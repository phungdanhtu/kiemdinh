import ExcelJS from "exceljs";
import { COUNCIL_ROLES, REPRESENTATIONS } from "@/lib/council/roles";

export const MEMBER_IMPORT_MAX_ROWS = 300;
export const MEMBER_IMPORT_MAX_BYTES = 2 * 1024 * 1024;

export type MemberImportRecord = {
  stt: number;
  ho_ten: string;
  email: string;
  chuc_danh: string;
  thanh_phan: string;
  tieu_chuan: number | null;
  chuc_vu: string;
};

export class MemberImportFileError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "MemberImportFileError";
  }
}

type Field = "stt" | "ho_ten" | "email" | "chuc_danh" | "thanh_phan" | "tieu_chuan" | "chuc_vu";

const HEADERS: Array<{ key: Field; title: string; required: boolean; width: number }> = [
  { key: "stt", title: "STT", required: false, width: 7 },
  { key: "ho_ten", title: "Họ và tên", required: true, width: 28 },
  { key: "email", title: "Email", required: true, width: 32 },
  { key: "chuc_danh", title: "Chức danh trong Hội đồng", required: true, width: 26 },
  { key: "thanh_phan", title: "Thành phần đại diện", required: false, width: 26 },
  { key: "tieu_chuan", title: "Nhóm phụ trách Tiêu chuẩn", required: false, width: 22 },
  { key: "chuc_vu", title: "Chức vụ / Đơn vị công tác", required: false, width: 30 },
];

export function normalizeKey(value: string) {
  return value
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .replace(/đ/gi, "d")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "_")
    .replace(/^_|_$/g, "");
}

const HEADER_ALIASES: Record<string, Field> = {
  stt: "stt",
  ho_va_ten: "ho_ten",
  ho_ten: "ho_ten",
  email: "email",
  chuc_danh_trong_hoi_dong: "chuc_danh",
  chuc_danh: "chuc_danh",
  vai_tro_hoi_dong: "chuc_danh",
  thanh_phan_dai_dien: "thanh_phan",
  thanh_phan: "thanh_phan",
  nhom_phu_trach_tieu_chuan: "tieu_chuan",
  tieu_chuan: "tieu_chuan",
  chuc_vu_don_vi_cong_tac: "chuc_vu",
  chuc_vu: "chuc_vu",
  don_vi_cong_tac: "chuc_vu",
};

const ROLE_ALIASES: Record<string, string> = {
  chu_tich: "chu_tich",
  chu_tich_hoi_dong: "chu_tich",
  pho_chu_tich: "pho_chu_tich",
  pho_chu_tich_hoi_dong: "pho_chu_tich",
  thu_ky_tong_hop: "thu_ky_tong_hop",
  thu_ky: "thu_ky_tong_hop",
  thu_ky_hoi_dong: "thu_ky_tong_hop",
  nhom_truong: "nhom_truong",
  nhom_pho: "nhom_pho",
  thu_ky_nhom: "thu_ky_nhom",
  uy_vien: "uy_vien",
  thanh_vien: "uy_vien",
};

const REPRESENTATION_ALIASES: Record<string, string> = {
  lanh_dao: "lanh_dao",
  lanh_dao_co_so_giao_duc: "lanh_dao",
  lanh_dao_nha_truong: "lanh_dao",
  to_van_phong: "to_van_phong",
  van_phong: "to_van_phong",
  to_chuyen_mon: "to_chuyen_mon",
  chuyen_mon: "to_chuyen_mon",
  giao_vien: "giao_vien",
};

// Nhãn tiếng Việt hoặc mã đều được chấp nhận; giá trị lạ được giữ nguyên để cơ sở dữ liệu báo lỗi rõ ràng.
export function mapCouncilRole(value: string) {
  const key = normalizeKey(value);
  return ROLE_ALIASES[key] ?? value.trim();
}

export function mapRepresentation(value: string) {
  const key = normalizeKey(value);
  return key ? REPRESENTATION_ALIASES[key] ?? value.trim() : "";
}

export function mapStandardNumber(value: string): { value: number | null; invalid: boolean } {
  const trimmed = value.trim();
  if (!trimmed) return { invalid: false, value: null };
  const match = /^(?:tieu\s*chuan|tc|nhom)?\s*([1-9])$/.exec(
    trimmed.normalize("NFD").replace(/[̀-ͯ]/g, "").replace(/đ/gi, "d").toLowerCase(),
  );
  return match ? { invalid: false, value: Number(match[1]) } : { invalid: true, value: null };
}

function cellText(cell: ExcelJS.Cell): { text: string; error: string | null } {
  const value = cell.value;
  if (value === null || value === undefined) return { text: "", error: null };
  if (cell.type === ExcelJS.ValueType.Formula) {
    return { text: "", error: "Ô chứa công thức; hãy dán giá trị văn bản." };
  }
  if (value instanceof Date) return { text: "", error: "Ô ngày tháng không hợp lệ cho cột này." };
  if (typeof value === "string" || typeof value === "number" || typeof value === "boolean") {
    return { text: String(value).trim(), error: null };
  }
  if (typeof value === "object" && "richText" in value && Array.isArray(value.richText)) {
    return { text: value.richText.map((part) => part.text).join("").trim(), error: null };
  }
  if (typeof value === "object" && "text" in value && typeof value.text === "string") {
    return { text: value.text.trim(), error: null };
  }
  return { text: "", error: "Ô có kiểu dữ liệu không được hỗ trợ." };
}

export async function buildMemberImportTemplate(options: { schoolYearName?: string } = {}) {
  const workbook = new ExcelJS.Workbook();
  workbook.creator = "KiemDinh";
  workbook.created = new Date();

  const sheet = workbook.addWorksheet("Danh sách thành viên");
  sheet.columns = HEADERS.map((header) => ({ header: header.title, key: header.key, width: header.width }));
  const headerRow = sheet.getRow(1);
  headerRow.font = { bold: true, name: "Arial", size: 11 };
  headerRow.alignment = { vertical: "middle", horizontal: "center", wrapText: true };
  headerRow.height = 32;
  headerRow.eachCell((cell, column) => {
    const required = HEADERS[column - 1]?.required;
    cell.fill = {
      type: "pattern",
      pattern: "solid",
      fgColor: { argb: required ? "FFDCE6F4" : "FFEFEFEF" },
    };
    cell.border = { top: { style: "thin" }, left: { style: "thin" }, bottom: { style: "thin" }, right: { style: "thin" } };
  });
  sheet.views = [{ state: "frozen", ySplit: 1 }];

  const lists = workbook.addWorksheet("Danh mục");
  lists.getCell("A1").value = "Chức danh trong Hội đồng";
  lists.getCell("B1").value = "Thành phần đại diện";
  lists.getCell("C1").value = "Nhóm phụ trách Tiêu chuẩn";
  lists.getRow(1).font = { bold: true, name: "Arial", size: 11 };
  COUNCIL_ROLES.forEach((role, index) => {
    lists.getCell(index + 2, 1).value = role.label;
  });
  REPRESENTATIONS.forEach((item, index) => {
    lists.getCell(index + 2, 2).value = item.label;
  });
  [1, 2, 3, 4].forEach((number, index) => {
    lists.getCell(index + 2, 3).value = number;
  });
  lists.columns = [{ width: 28 }, { width: 28 }, { width: 28 }];

  for (let row = 2; row <= MEMBER_IMPORT_MAX_ROWS + 1; row += 1) {
    sheet.getCell(row, 4).dataValidation = {
      type: "list",
      allowBlank: true,
      formulae: [`'Danh mục'!$A$2:$A$${COUNCIL_ROLES.length + 1}`],
    };
    sheet.getCell(row, 5).dataValidation = {
      type: "list",
      allowBlank: true,
      formulae: [`'Danh mục'!$B$2:$B$${REPRESENTATIONS.length + 1}`],
    };
    sheet.getCell(row, 6).dataValidation = {
      type: "list",
      allowBlank: true,
      formulae: ["'Danh mục'!$C$2:$C$5"],
    };
  }

  const guide = workbook.addWorksheet("Hướng dẫn");
  guide.columns = [{ width: 110 }];
  const lines = [
    `HƯỚNG DẪN NHẬP THÀNH VIÊN HỘI ĐỒNG TỰ ĐÁNH GIÁ${options.schoolYearName ? ` NĂM HỌC ${options.schoolYearName}` : ""}`,
    "",
    "1. Nhập mỗi thành viên một dòng ở trang \"Danh sách thành viên\". Không đổi tên hay thứ tự các cột tiêu đề.",
    "2. Cột bắt buộc: Họ và tên, Email, Chức danh trong Hội đồng. Email là tài khoản đăng nhập của thành viên.",
    "3. Chức danh: Chủ tịch, Phó Chủ tịch, Thư ký tổng hợp, Nhóm trưởng, Nhóm phó, Thư ký nhóm, Ủy viên (chọn từ danh sách thả xuống).",
    "4. Nhóm trưởng, Nhóm phó, Thư ký nhóm phải ghi Nhóm phụ trách Tiêu chuẩn (1 đến 4). Ủy viên có thể bỏ trống.",
    "5. Mỗi Tiêu chuẩn chỉ có một Nhóm trưởng. Hội đồng chỉ có một Chủ tịch và một Thư ký tổng hợp.",
    "6. Thành phần đại diện: Lãnh đạo cơ sở giáo dục, Tổ văn phòng, Tổ chuyên môn, Giáo viên.",
    "7. Chỉ Hiệu trưởng được chỉ định Chủ tịch và Phó Chủ tịch.",
    "8. Người đã có tài khoản trong trường được thêm thẳng vào Hội đồng. Người chưa có tài khoản nhận lời mời (hiệu lực 30 ngày):",
    "   họ đăng ký hoặc đăng nhập bằng đúng email trong tệp, chức danh được áp dụng khi họ chấp nhận lời mời hoặc đăng ký vào trường.",
    "9. Hệ thống kiểm tra toàn bộ tệp trước khi ghi. Có dòng lỗi thì không dòng nào được ghi; sửa tệp rồi nhập lại.",
    `10. Tối đa ${MEMBER_IMPORT_MAX_ROWS} dòng mỗi lần. Chỉ dùng tệp .xlsx tải từ hệ thống.`,
  ];
  lines.forEach((line, index) => {
    const cell = guide.getCell(index + 1, 1);
    cell.value = line;
    cell.alignment = { wrapText: true, vertical: "top" };
    cell.font = { name: "Arial", size: 11, bold: index === 0 };
  });

  return workbook.xlsx.writeBuffer();
}

export async function parseMemberImportWorkbook(bytes: Uint8Array): Promise<MemberImportRecord[]> {
  let workbook: ExcelJS.Workbook;

  try {
    workbook = new ExcelJS.Workbook();
    await workbook.xlsx.load(Buffer.from(bytes) as unknown as Parameters<typeof workbook.xlsx.load>[0]);
  } catch {
    throw new MemberImportFileError("Tệp Excel không đọc được. Hãy dùng mẫu .xlsx được tải từ hệ thống.");
  }

  const sheet = workbook.worksheets[0];
  if (!sheet) throw new MemberImportFileError("Tệp Excel không có trang dữ liệu.");

  const columns = new Map<Field, number>();
  const headerRow = sheet.getRow(1);

  for (let column = 1; column <= Math.min(headerRow.cellCount, 30); column += 1) {
    const heading = cellText(headerRow.getCell(column));
    if (heading.error) throw new MemberImportFileError(`Tiêu đề cột ${column} không hợp lệ.`);
    const field = HEADER_ALIASES[normalizeKey(heading.text)];
    if (!field) continue;
    if (columns.has(field)) throw new MemberImportFileError(`Cột “${heading.text}” xuất hiện nhiều lần.`);
    columns.set(field, column);
  }

  const missing = HEADERS.filter((header) => header.required && !columns.has(header.key)).map((header) => header.title);
  if (missing.length > 0) throw new MemberImportFileError(`Thiếu cột bắt buộc: ${missing.join(", ")}.`);

  const rows: MemberImportRecord[] = [];

  for (let rowNumber = 2; rowNumber <= sheet.rowCount; rowNumber += 1) {
    const source = sheet.getRow(rowNumber);
    const values = {} as Record<Field, string>;
    let hasContent = false;

    for (const header of HEADERS) {
      const column = columns.get(header.key);
      if (!column) {
        values[header.key] = "";
        continue;
      }

      const cell = source.getCell(column);
      if (cell.value !== null && cell.value !== undefined && String(cellText(cell).text) !== "") hasContent = true;
      values[header.key] = cellText(cell).text;
    }

    if (!hasContent) continue;

    if (rows.length >= MEMBER_IMPORT_MAX_ROWS) {
      throw new MemberImportFileError(`Mỗi tệp chỉ được có tối đa ${MEMBER_IMPORT_MAX_ROWS} thành viên.`);
    }

    const standard = mapStandardNumber(values.tieu_chuan);

    rows.push({
      chuc_danh: mapCouncilRole(values.chuc_danh),
      chuc_vu: values.chuc_vu,
      email: values.email.toLowerCase(),
      ho_ten: values.ho_ten,
      stt: rowNumber - 1,
      thanh_phan: mapRepresentation(values.thanh_phan),
      // Giá trị không đọc được được chuyển nguyên văn (số 0) để cơ sở dữ liệu báo "Tiêu chuẩn không hợp lệ".
      tieu_chuan: standard.invalid ? 0 : standard.value,
    });
  }

  if (rows.length === 0) throw new MemberImportFileError("Tệp không có dòng dữ liệu nào.");

  return rows;
}

// Dữ liệu gửi cho hàm cơ sở dữ liệu: bỏ chuỗi rỗng để hàm nhận NULL.
export function memberImportPayload(rows: MemberImportRecord[]) {
  return rows.map((row) => ({
    chuc_danh: row.chuc_danh,
    chuc_vu: row.chuc_vu || null,
    email: row.email,
    ho_ten: row.ho_ten || null,
    stt: row.stt,
    thanh_phan: row.thanh_phan || null,
    tieu_chuan: row.tieu_chuan === null ? null : String(row.tieu_chuan),
  }));
}
