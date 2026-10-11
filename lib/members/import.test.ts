import ExcelJS from "exceljs";
import { describe, expect, it } from "vitest";
import {
  MEMBER_IMPORT_MAX_ROWS,
  MemberImportFileError,
  buildMemberImportTemplate,
  mapCouncilRole,
  mapRepresentation,
  mapStandardNumber,
  memberImportPayload,
  parseMemberImportWorkbook,
} from "./import";

async function workbookWithRows(rows: Array<Array<string | number | null>>, headers?: string[]) {
  const workbook = new ExcelJS.Workbook();
  const sheet = workbook.addWorksheet("Danh sách thành viên");
  sheet.addRow(
    headers ?? [
      "STT",
      "Họ và tên",
      "Email",
      "Chức danh trong Hội đồng",
      "Thành phần đại diện",
      "Nhóm phụ trách Tiêu chuẩn",
      "Chức vụ / Đơn vị công tác",
    ],
  );
  rows.forEach((row) => sheet.addRow(row));
  return new Uint8Array(await workbook.xlsx.writeBuffer());
}

describe("nhập thành viên hội đồng từ Excel", () => {
  it("chấp nhận nhãn tiếng Việt và mã cho chức danh", () => {
    expect(mapCouncilRole("Chủ tịch")).toBe("chu_tich");
    expect(mapCouncilRole("Phó Chủ tịch")).toBe("pho_chu_tich");
    expect(mapCouncilRole("Thư ký tổng hợp")).toBe("thu_ky_tong_hop");
    expect(mapCouncilRole("Nhóm trưởng")).toBe("nhom_truong");
    expect(mapCouncilRole("Thư ký nhóm")).toBe("thu_ky_nhom");
    expect(mapCouncilRole("Ủy viên")).toBe("uy_vien");
    expect(mapCouncilRole("uy_vien")).toBe("uy_vien");
    expect(mapCouncilRole("Chức danh lạ")).toBe("Chức danh lạ");
  });

  it("chuẩn hóa thành phần đại diện và số Tiêu chuẩn", () => {
    expect(mapRepresentation("Tổ chuyên môn")).toBe("to_chuyen_mon");
    expect(mapRepresentation("Lãnh đạo cơ sở giáo dục")).toBe("lanh_dao");
    expect(mapRepresentation("")).toBe("");
    expect(mapStandardNumber("2")).toEqual({ invalid: false, value: 2 });
    expect(mapStandardNumber("Tiêu chuẩn 3")).toEqual({ invalid: false, value: 3 });
    expect(mapStandardNumber("")).toEqual({ invalid: false, value: null });
    expect(mapStandardNumber("abc").invalid).toBe(true);
  });

  it("tệp mẫu có đủ cột, danh mục và hướng dẫn rồi đọc lại được", async () => {
    const bytes = new Uint8Array(await buildMemberImportTemplate({ schoolYearName: "2026-2027" }));
    const workbook = new ExcelJS.Workbook();
    await workbook.xlsx.load(Buffer.from(bytes) as unknown as Parameters<typeof workbook.xlsx.load>[0]);

    expect(workbook.worksheets.map((sheet) => sheet.name)).toEqual(["Danh sách thành viên", "Danh mục", "Hướng dẫn"]);
    const header = workbook.worksheets[0].getRow(1);
    expect(header.getCell(3).value).toBe("Email");
    expect(header.getCell(4).value).toBe("Chức danh trong Hội đồng");
    expect(String(workbook.worksheets[2].getCell("A1").value)).toContain("2026-2027");

    await expect(parseMemberImportWorkbook(bytes)).rejects.toThrow("Tệp không có dòng dữ liệu nào.");
  });

  it("đọc các dòng nhập, bỏ dòng trống và chuẩn hóa email", async () => {
    const bytes = await workbookWithRows([
      [1, "Nguyễn Văn A", "  A@Truong.EDU.vn ", "Chủ tịch", "Lãnh đạo cơ sở giáo dục", null, "Hiệu trưởng"],
      [null, null, null, null, null, null, null],
      [2, "Trần Thị B", "b@truong.edu.vn", "Nhóm trưởng", "Tổ chuyên môn", 1, "Tổ trưởng Toán"],
      [3, "Lê Văn C", "c@truong.edu.vn", "Ủy viên", "", "", ""],
    ]);

    const rows = await parseMemberImportWorkbook(bytes);

    expect(rows).toHaveLength(3);
    expect(rows[0]).toMatchObject({ chuc_danh: "chu_tich", email: "a@truong.edu.vn", thanh_phan: "lanh_dao", tieu_chuan: null });
    expect(rows[1]).toMatchObject({ chuc_danh: "nhom_truong", thanh_phan: "to_chuyen_mon", tieu_chuan: 1 });
    expect(rows[2]).toMatchObject({ chuc_danh: "uy_vien", thanh_phan: "" });
    expect(memberImportPayload(rows)[2]).toMatchObject({ chuc_vu: null, thanh_phan: null, tieu_chuan: null });
    expect(memberImportPayload(rows)[1].tieu_chuan).toBe("1");
  });

  it("từ chối tệp thiếu cột bắt buộc hoặc không phải xlsx", async () => {
    const missing = await workbookWithRows([[1, "A", "a@x.vn"]], ["STT", "Họ và tên", "Email"]);
    await expect(parseMemberImportWorkbook(missing)).rejects.toThrow("Thiếu cột bắt buộc");
    await expect(parseMemberImportWorkbook(new TextEncoder().encode("khong phai xlsx"))).rejects.toBeInstanceOf(
      MemberImportFileError,
    );
  });

  it("giới hạn số dòng mỗi tệp", async () => {
    const many = Array.from({ length: MEMBER_IMPORT_MAX_ROWS + 1 }, (_, index) => [
      index + 1,
      `Thành viên ${index}`,
      `tv${index}@truong.vn`,
      "Ủy viên",
      "",
      "",
      "",
    ]);

    await expect(parseMemberImportWorkbook(await workbookWithRows(many))).rejects.toThrow("tối đa");
  });
});
