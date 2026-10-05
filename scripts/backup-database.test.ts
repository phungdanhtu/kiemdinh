import { describe, expect, it } from "vitest";
import { backupsToDelete, isInsideRepository, timestampName, verifyDumpText } from "./backup-database.mjs";

describe("sao lưu dữ liệu hằng tuần", () => {
  it("chỉ chấp nhận bản dump có dữ liệu public và dòng kết thúc hợp lệ", () => {
    expect(verifyDumpText("COPY public.minh_chung (id) FROM stdin;\n-- PostgreSQL database dump complete\n")).toEqual([]);
    expect(verifyDumpText("COPY public.minh_chung (id) FROM stdin;")).toHaveLength(1);
    expect(verifyDumpText("-- PostgreSQL database dump complete")).toHaveLength(1);
  });

  it("từ chối thư mục đầu ra nằm trong repository", () => {
    expect(isInsideRepository("D:/App/kiemdinh/backups", "D:/App/kiemdinh")).toBe(true);
    expect(isInsideRepository("D:/App/kiemdinh", "D:/App/kiemdinh")).toBe(true);
    expect(isInsideRepository("D:/Sao-luu/kiemdinh", "D:/App/kiemdinh")).toBe(false);
  });

  it("giữ N bản mới nhất và không đụng tệp lạ", () => {
    const names = [
      "kiemdinh-data-20260901-020000.sql",
      "kiemdinh-data-20260908-020000.sql.age",
      "kiemdinh-data-20260915-020000.sql",
      "ghi-chu.txt",
    ];
    expect(backupsToDelete(names, 2)).toEqual(["kiemdinh-data-20260901-020000.sql"]);
    expect(backupsToDelete(names, 0)).toHaveLength(2);
  });

  it("đặt tên theo giờ UTC", () => {
    expect(timestampName(new Date(Date.UTC(2026, 9, 5, 1, 2, 3)))).toBe("kiemdinh-data-20261005-010203.sql");
  });
});
