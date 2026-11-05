import { mkdirSync, mkdtempSync, readdirSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, describe, expect, it } from "vitest";
import {
  docFrontMatter,
  docThuMucMc,
  kiemTraBanSoHoa,
  kiemTraKho,
  phanLoaiTep,
  tenBanSoHoa,
  timTepGoc,
  tongHop,
  xuatCsv,
} from "./kiem-tra-kho.mjs";

const MD_HOP_LE = `---
schema: nen-minh-chung/1
ma: MC.1.1.01
ten: Ke hoach nam hoc
nam_hoc: 2025-2026
tep_goc:
  ten: MC.1.1.01_Ke-hoach.pdf
  sha256: ${"a".repeat(64)}
so_hoa:
  phuong_phap: lop_chu
  ngay: 2026-11-02
  nguoi_ra_soat: Thu ky
du_lieu_ca_nhan: khong
---
# Noi dung
`;

describe("tên bản số hóa", () => {
  it("trùng tên tệp gốc, đổi đuôi thành .md", () => {
    expect(tenBanSoHoa("MC.1.1.01_KH.pdf", ["MC.1.1.01_KH.pdf"])).toBe("MC.1.1.01_KH.md");
  });

  it("giữ cả đuôi khi thư mục có tệp cùng tên khác đuôi", () => {
    const thuMuc = ["KH.pdf", "KH.docx"];
    expect(tenBanSoHoa("KH.pdf", thuMuc)).toBe("KH.pdf.md");
    expect(tenBanSoHoa("KH.docx", thuMuc)).toBe("KH.docx.md");
  });

  it("không coi tệp hướng dẫn hay .md là va chạm", () => {
    expect(tenBanSoHoa("KH.pdf", ["KH.pdf", "KH.md", "_KH.md"])).toBe("KH.md");
  });

  it("tìm đúng tệp gốc và báo nhập nhằng thay vì đoán", () => {
    expect(timTepGoc("KH.md", ["KH.pdf", "KH.md"]).tep).toBe("KH.pdf");
    expect(timTepGoc("KH.pdf.md", ["KH.pdf", "KH.docx", "KH.pdf.md"]).tep).toBe("KH.pdf");
    expect(timTepGoc("KH.md", ["KH.pdf", "KH.docx", "KH.md"])).toEqual({ tep: null, nhapNhang: true });
    expect(timTepGoc("Mo-coi.md", ["KH.pdf"]).tep).toBeNull();
  });
});

describe("đọc mã", () => {
  it("nhận dạng chuẩn, tên dài và dạng sai", () => {
    expect(docThuMucMc("MC.1.1.01")).toEqual({ ma: "MC.1.1.01", hopLe: true, tenDai: false });
    expect(docThuMucMc("MC.1.1.01_Ke-hoach")).toEqual({ ma: "MC.1.1.01", hopLe: true, tenDai: true });
    expect(docThuMucMc("MC. 1.4.0").hopLe).toBe(false);
    expect(docThuMucMc("TIEU_CHI_1.1")).toBeNull();
  });

  it("phân loại tệp đúng khung và các vi phạm", () => {
    const dung = phanLoaiTep(["TIEU_CHUAN_1", "TIEU_CHI_1.1_x", "2025-2026", "MC.1.1.01", "MC.1.1.01_KH.pdf"]);
    expect(dung).toMatchObject({ loai: "minh_chung", ma: "MC.1.1.01", nam: "2025-2026", quyTac: [] });

    const khacThuMuc = phanLoaiTep(["TIEU_CHUAN_1", "TIEU_CHI_1.1_x", "2025-2026", "MC.1.1.01", "MC.1.1.02_KH.pdf"]);
    expect(khacThuMuc.quyTac).toContain("MA_KHAC_THU_MUC");

    const khacTieuChi = phanLoaiTep(["TIEU_CHUAN_1", "TIEU_CHI_1.2_x", "2025-2026", "MC.1.1.01", "a.pdf"]);
    expect(khacTieuChi.quyTac).toContain("MA_KHAC_TIEU_CHI");

    const khongNam = phanLoaiTep(["TIEU_CHUAN_1", "TIEU_CHI_1.1_x", "a.pdf"]);
    expect(khongNam.quyTac).toEqual(expect.arrayContaining(["KHONG_XAC_DINH_MA", "THIEU_NAM", "THIEU_THU_MUC_MC"]));

    expect(phanLoaiTep(["91_BAO_CAO", "a.pdf"]).loai).toBe("ngoai_pham_vi");
    expect(phanLoaiTep(["TIEU_CHUAN_1", "_HUONG_DAN.md"]).loai).toBe("huong_dan");
    expect(phanLoaiTep(["TIEU_CHUAN_1", "TIEU_CHI_1.1_x", "_scan.pdf"]).loai).toBe("minh_chung");
    expect(phanLoaiTep(["TIEU_CHUAN_1", "TIEU_CHI_1.1_x", "2025-2026", "MC. 1.1.01 x", "a.pdf"]).quyTac).toContain("THU_MUC_MC_LECH_DANG");
    expect(phanLoaiTep(["TIEU_CHUAN_1", "desktop.ini"]).loai).toBe("bo_qua");
  });
});

describe("kiểm tra bản số hóa", () => {
  const goc = { tenGoc: "MC.1.1.01_Ke-hoach.pdf", maGoc: "MC.1.1.01" };

  it("chấp nhận bản hợp lệ", () => {
    expect(docFrontMatter(MD_HOP_LE).tep_goc.ten).toBe("MC.1.1.01_Ke-hoach.pdf");
    expect(kiemTraBanSoHoa(MD_HOP_LE, { ...goc, sha256Goc: "a".repeat(64) })).toEqual([]);
  });

  it("báo lệch khi tệp gốc đã đổi, sai mã, sai tên, thiếu người rà soát", () => {
    expect(kiemTraBanSoHoa(MD_HOP_LE, { ...goc, sha256Goc: "b".repeat(64) })).toContain("MD_LECH_HASH");
    expect(kiemTraBanSoHoa(MD_HOP_LE, { ...goc, maGoc: "MC.1.1.02" })).toContain("MD_SAI_MA");
    expect(kiemTraBanSoHoa(MD_HOP_LE, { ...goc, tenGoc: "khac.pdf" })).toContain("MD_SAI_TEP_GOC");
    expect(kiemTraBanSoHoa(MD_HOP_LE.replace("  nguoi_ra_soat: Thu ky\n", ""), goc)).toContain("MD_CHUA_RA_SOAT");
  });

  it("từ chối tệp không có front matter hoặc sai schema", () => {
    expect(kiemTraBanSoHoa("# Khong co front matter", goc)).toEqual(["MD_KHONG_FRONT_MATTER"]);
    expect(kiemTraBanSoHoa(MD_HOP_LE.replace("nen-minh-chung/1", "khac/9"), goc)).toEqual(["MD_KHONG_FRONT_MATTER"]);
  });
});

describe("quét kho", () => {
  const thuMucTam = [];
  afterEach(() => {
    thuMucTam.splice(0).forEach((thuMuc) => rmSync(thuMuc, { recursive: true, force: true }));
  });

  function taoKho() {
    const goc = mkdtempSync(join(tmpdir(), "kho-"));
    thuMucTam.push(goc);
    const mc = join(goc, "TIEU_CHUAN_1", "TIEU_CHI_1.1_x", "2025-2026", "MC.1.1.01");
    mkdirSync(mc, { recursive: true });
    writeFileSync(join(mc, "MC.1.1.01_Ke-hoach.pdf"), "pdf");
    writeFileSync(join(mc, "MC.1.1.01_Ke-hoach.md"), MD_HOP_LE);
    writeFileSync(join(mc, "MC.1.1.01_Mo-coi.md"), MD_HOP_LE);
    writeFileSync(join(goc, "TIEU_CHUAN_1", "_HUONG_DAN.md"), "# hd");
    return { goc, mc };
  }

  it("không tính bản số hóa là minh chứng, ghép đúng cặp và không thay đổi kho", async () => {
    const { goc, mc } = taoKho();
    const truoc = readdirSync(mc).sort();
    const ketQua = await kiemTraKho(goc);
    const soLieu = tongHop(ketQua);
    expect(soLieu).toMatchObject({ tongMinhChung: 1, soBanSoHoa: 2, daCoBanSoHoa: 1, huong_dan: 1, soMa: 1 });
    expect(soLieu.demQuyTac.MD_MO_COI).toBe(1);
    expect(readdirSync(mc).sort()).toEqual(truoc);
  });

  it("đọc được đường dẫn trên 260 ký tự", async () => {
    const goc = mkdtempSync(join(tmpdir(), "kho-"));
    thuMucTam.push(goc);
    const sau = join(goc, "TIEU_CHUAN_1", "TIEU_CHI_1.1_x", "2025-2026", `MC.1.1.01_${"x".repeat(120)}`, "y".repeat(120));
    mkdirSync(sau, { recursive: true });
    writeFileSync(join(sau, "MC.1.1.01_a.pdf"), "pdf");
    const soLieu = tongHop(await kiemTraKho(goc));
    expect(soLieu.tongMinhChung).toBe(1);
    expect(soLieu.demQuyTac.DUONG_DAN_DAI).toBe(1);
  });

  it("CSV có BOM và chặn công thức trong tên tệp", () => {
    const csv = xuatCsv([{ tuongDoi: "=cmd.pdf", loai: "minh_chung", quyTac: [], kichThuoc: 1 }]);
    expect(csv.startsWith("﻿")).toBe(true);
    expect(csv).toContain("'=cmd.pdf");
  });
});
