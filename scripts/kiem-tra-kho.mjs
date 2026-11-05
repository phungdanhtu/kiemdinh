#!/usr/bin/env node
// Kiem tra mot kho minh chung theo chuan "Kho minh chung NEN v1".
// CHI DOC: khong tao, sua, doi ten hay xoa bat cu gi trong kho. Ket qua ghi vao thu muc --ra.
//
//   node scripts/kiem-tra-kho.mjs --kho="G:\My Drive\Kho_truong" --ra="F:\App\Output\kiem-tra" [--bam]
//
// --bam: tinh SHA-256 tung tep. Mac dinh TAT vi tren o dong bo (Google Drive for Desktop) viec doc
// noi dung se tai tep ve may. Khong co --bam thi khong doi chieu duoc sha256 cua ban so hoa.
import { createHash } from "node:crypto";
import { createReadStream, mkdirSync, promises as fs, writeFileSync } from "node:fs";
import { join, relative, resolve, sep } from "node:path";
import { pathToFileURL } from "node:url";

export const SCHEMA_SO_HOA = "nen-minh-chung/1";
const GIOI_HAN_DUONG_DAN_WINDOWS = 260;
const GIOI_HAN_TAI_LEN_BYTES = 25 * 1024 * 1024;

const MUC = { LOI: "loi", CANH_BAO: "canh_bao" };

export const QUY_TAC = {
  KHONG_XAC_DINH_MA: [MUC.LOI, "Không xác định được mã MC (không có trong thư mục lẫn tên tệp)"],
  MA_THU_MUC_SAI_DANG: [MUC.LOI, "Thư mục MC sai dạng, không đọc được mã (ví dụ MC. 1.4.0)"],
  MA_KHAC_THU_MUC: [MUC.LOI, "Mã trong tên tệp khác mã của thư mục chứa nó"],
  MA_KHAC_TIEU_CHI: [MUC.LOI, "Mã MC không thuộc tiêu chí của thư mục chứa nó"],
  THIEU_NAM: [MUC.LOI, "Không nằm trong thư mục năm học YYYY-YYYY"],
  THU_MUC_MC_TEN_DAI: [MUC.CANH_BAO, "Thư mục MC kèm tên dài (chuẩn v1 chỉ dùng mã; vẫn chấp nhận)"],
  THU_MUC_MC_LECH_DANG: [MUC.CANH_BAO, "Thư mục MC lệch dạng nhưng vẫn đọc được mã (khoảng trắng, thiếu gạch dưới)"],
  THIEU_THU_MUC_MC: [MUC.CANH_BAO, "Tệp không nằm trong thư mục MC"],
  TEN_TEP_THIEU_MA: [MUC.CANH_BAO, "Tên tệp không mang mã MC"],
  DUONG_DAN_DAI: [MUC.CANH_BAO, "Đường dẫn vượt 260 ký tự, dễ lỗi khi sao lưu hoặc giải nén trên Windows"],
  DUOI_TEP_LOI: [MUC.CANH_BAO, "Đuôi tệp lặp hoặc cụt (.pdf.pdf, .p.pdf, .pdff...)"],
  TEP_LON: [MUC.CANH_BAO, "Tệp trên 25 MiB, chỉ liên kết được, không tải lên NỀN được"],
  TEP_NEN: [MUC.CANH_BAO, "Tệp nén: không số hóa tự động, nên tách theo minh chứng"],
  DINH_DANG_CU: [MUC.CANH_BAO, "Định dạng cũ (.doc, .xls): cần chuyển đổi trước khi số hóa"],
  TRUNG_TEN_KICH_THUOC: [MUC.CANH_BAO, "Trùng tên và kích thước với tệp khác (chưa đối chiếu hash)"],
  GOC_TRUNG_TEN_BO_DUOI: [MUC.CANH_BAO, "Có tệp cùng tên khác đuôi trong thư mục: bản số hóa phải giữ cả đuôi (X.pdf.md)"],
  MD_MO_COI: [MUC.LOI, "Bản số hóa không có tệp gốc tương ứng trong cùng thư mục"],
  MD_KHONG_FRONT_MATTER: [MUC.LOI, "Bản số hóa thiếu phần đầu (front matter) hoặc sai schema"],
  MD_THIEU_TRUONG: [MUC.LOI, "Bản số hóa thiếu trường bắt buộc"],
  MD_SAI_MA: [MUC.LOI, "Mã trong bản số hóa khác mã của tệp gốc"],
  MD_SAI_TEP_GOC: [MUC.LOI, "tep_goc.ten trong bản số hóa khác tên tệp gốc"],
  MD_LECH_HASH: [MUC.LOI, "sha256 trong bản số hóa khác tệp gốc: tệp gốc đã đổi, phải số hóa lại"],
  MD_CHUA_RA_SOAT: [MUC.CANH_BAO, "Bản số hóa chưa có người rà soát"],
};

const DINH_DANG_CU = new Set([".doc", ".xls", ".ppt"]);
const TEP_NEN = new Set([".zip", ".rar", ".7z"]);

export function dinhDangMa(tieuChuan, tieuChi, so) {
  return `MC.${tieuChuan}.${tieuChi}.${String(so).padStart(2, "0")}`;
}

/** Đọc mã từ tên thư mục MC. `hopLe=false` nghĩa là không đọc được mã đầy đủ. */
export function docThuMucMc(ten) {
  if (!/^MC\b/.test(ten)) return null;
  const chuan = ten.match(/^MC\.(\d)\.(\d)\.(\d\d)(_.*)?$/);
  if (chuan) return { ma: `MC.${chuan[1]}.${chuan[2]}.${chuan[3]}`, hopLe: true, tenDai: Boolean(chuan[4]) };
  // Biến thể lỏng: có khoảng trắng hoặc phân tách khác sau mã, nhưng vẫn đủ hai chữ số.
  const long = ten.match(/^MC\.\s*(\d)\.(\d)\.(\d\d)(?!\d)/);
  if (long) return { ma: `MC.${long[1]}.${long[2]}.${long[3]}`, hopLe: true, tenDai: true, lechDang: true };
  return { ma: null, hopLe: false, tenDai: true };
}

export function docMaTuTenTep(ten) {
  const khop = ten.match(/MC\.(\d)\.(\d)\.(\d\d)(?!\d)/);
  return khop ? `MC.${khop[1]}.${khop[2]}.${khop[3]}` : null;
}

export function layDuoi(ten) {
  const vt = ten.lastIndexOf(".");
  return vt <= 0 ? "" : ten.slice(vt).toLowerCase();
}

export function boDuoi(ten) {
  const vt = ten.lastIndexOf(".");
  return vt <= 0 ? ten : ten.slice(0, vt);
}

export function laDuoiLoi(ten) {
  return /\.(pdf|docx?|xlsx?|p|pd)\.(pdf|docx?|xlsx?)$/i.test(ten) || /\.(pdff|docxx|p|pd)$/i.test(ten);
}

/**
 * Tên bản số hóa theo chuẩn v1: cùng tên, cùng thư mục, đổi đuôi thành .md.
 * Khi trong thư mục có tệp khác cùng phần tên (X.pdf và X.docx) thì giữ cả đuôi gốc: X.pdf.md.
 */
export function tenBanSoHoa(tenGoc, tenCungThuMuc = []) {
  const goc = boDuoi(tenGoc).toLowerCase();
  const trung = tenCungThuMuc.some(
    (ten) => ten !== tenGoc && layDuoi(ten) !== ".md" && boDuoi(ten).toLowerCase() === goc,
  );
  return trung ? `${tenGoc}.md` : `${boDuoi(tenGoc)}.md`;
}

/** Tìm tệp gốc của một bản số hóa: ưu tiên X.pdf.md → X.pdf, sau đó X.md → X.<đuôi bất kỳ>. */
export function timTepGoc(tenMd, tenCungThuMuc) {
  const phanTen = tenMd.slice(0, -3);
  const khac = tenCungThuMuc.filter((ten) => layDuoi(ten) !== ".md");
  const chinhXac = khac.find((ten) => ten.toLowerCase() === phanTen.toLowerCase());
  if (chinhXac) return { tep: chinhXac, nhapNhang: false };
  const cungTen = khac.filter((ten) => boDuoi(ten).toLowerCase() === phanTen.toLowerCase());
  if (cungTen.length === 1) return { tep: cungTen[0], nhapNhang: false };
  return { tep: null, nhapNhang: cungTen.length > 1 };
}

/** Đọc phần đầu YAML của bản số hóa. Chỉ hỗ trợ khóa phẳng và một cấp lồng, đúng phạm vi schema v1. */
export function docFrontMatter(noiDung) {
  const khop = noiDung.replace(/^\uFEFF/, "").match(/^---\r?\n([\s\S]*?)\r?\n---(?:\r?\n|$)/);
  if (!khop) return null;
  const ketQua = {};
  let cha = null;
  for (const dong of khop[1].split(/\r?\n/)) {
    if (!dong.trim() || dong.trim().startsWith("#")) continue;
    const con = dong.match(/^\s+([A-Za-z0-9_]+):\s*(.*)$/);
    if (con && cha) {
      ketQua[cha][con[1]] = boNhay(con[2]);
      continue;
    }
    const goc = dong.match(/^([A-Za-z0-9_]+):\s*(.*)$/);
    if (!goc) continue;
    if (goc[2].trim() === "") {
      cha = goc[1];
      ketQua[cha] = {};
    } else {
      cha = null;
      ketQua[goc[1]] = boNhay(goc[2]);
    }
  }
  return ketQua;
}

function boNhay(giaTri) {
  return giaTri.trim().replace(/^["'](.*)["']$/, "$1");
}

/** Kiểm tra một bản số hóa. Trả về danh sách mã quy tắc vi phạm. */
export function kiemTraBanSoHoa(noiDung, { tenGoc, maGoc, sha256Goc = null }) {
  const front = docFrontMatter(noiDung);
  if (!front || front.schema !== SCHEMA_SO_HOA) return ["MD_KHONG_FRONT_MATTER"];
  const loi = [];
  const thieu =
    !front.ma ||
    !front.ten ||
    !front.nam_hoc ||
    !front.du_lieu_ca_nhan ||
    !front.tep_goc?.ten ||
    !front.so_hoa?.phuong_phap ||
    !front.so_hoa?.ngay;
  if (thieu) loi.push("MD_THIEU_TRUONG");
  if (maGoc && front.ma && front.ma !== maGoc) loi.push("MD_SAI_MA");
  if (front.tep_goc?.ten && front.tep_goc.ten !== tenGoc) loi.push("MD_SAI_TEP_GOC");
  if (sha256Goc && front.tep_goc?.sha256 && front.tep_goc.sha256.toLowerCase() !== sha256Goc) loi.push("MD_LECH_HASH");
  if (!front.so_hoa?.nguoi_ra_soat) loi.push("MD_CHUA_RA_SOAT");
  return loi;
}

/** Phân loại một tệp theo đường dẫn tương đối (mảng thành phần). Hàm thuần, không đụng ổ đĩa. */
export function phanLoaiTep(thanhPhan) {
  const ten = thanhPhan[thanhPhan.length - 1];
  if (ten === "desktop.ini" || ten.startsWith("~$")) return { loai: "bo_qua" };
  if (!/^TIEU_CHUAN_/.test(thanhPhan[0])) return { loai: "ngoai_pham_vi" };
  if (ten.startsWith("_") && layDuoi(ten) === ".md") return { loai: "huong_dan" };

  const thuMuc = thanhPhan.slice(0, -1);
  const nam = thuMuc.find((phan) => /^20\d\d-20\d\d$/.test(phan)) ?? null;
  const tieuChiThuMuc = thuMuc.find((phan) => /^TIEU_CHI_/.test(phan)) ?? null;
  const tieuChi = tieuChiThuMuc?.match(/^TIEU_CHI_(\d\.\d)/)?.[1] ?? null;
  const thuMucMc = thuMuc.find((phan) => /^MC\b/.test(phan)) ?? null;
  const mc = thuMucMc ? docThuMucMc(thuMucMc) : null;
  const maTep = docMaTuTenTep(ten);
  const ma = mc?.ma ?? maTep;
  const quyTac = [];

  if (mc && !mc.hopLe) quyTac.push("MA_THU_MUC_SAI_DANG");
  if (!ma) quyTac.push("KHONG_XAC_DINH_MA");
  if (mc?.ma && maTep && mc.ma !== maTep) quyTac.push("MA_KHAC_THU_MUC");
  if (ma && tieuChi && ma.slice(3, 6) !== tieuChi) quyTac.push("MA_KHAC_TIEU_CHI");
  if (!nam) quyTac.push("THIEU_NAM");
  if (!thuMucMc) quyTac.push("THIEU_THU_MUC_MC");
  if (mc?.lechDang) quyTac.push("THU_MUC_MC_LECH_DANG");
  else if (mc?.hopLe && mc.tenDai) quyTac.push("THU_MUC_MC_TEN_DAI");
  if (!maTep) quyTac.push("TEN_TEP_THIEU_MA");

  const duoi = layDuoi(ten);
  const laSoHoa = duoi === ".md";
  if (!laSoHoa) {
    if (laDuoiLoi(ten)) quyTac.push("DUOI_TEP_LOI");
    if (TEP_NEN.has(duoi)) quyTac.push("TEP_NEN");
    if (DINH_DANG_CU.has(duoi)) quyTac.push("DINH_DANG_CU");
  }
  return { loai: laSoHoa ? "so_hoa" : "minh_chung", ma, nam, tieuChi, thuMucMc, quyTac };
}

async function* duyet(goc, hienTai = goc) {
  // Node tự thêm tiền tố đường dẫn dài trên Windows nên không bỏ sót đường dẫn trên 260 ký tự.
  for (const muc of await fs.readdir(hienTai, { withFileTypes: true })) {
    const duongDan = join(hienTai, muc.name);
    if (muc.isDirectory()) yield* duyet(goc, duongDan);
    else if (muc.isFile()) yield duongDan;
  }
}

function bam(duongDan) {
  return new Promise((ok, loi) => {
    const hash = createHash("sha256");
    createReadStream(duongDan)
      .on("data", (chunk) => hash.update(chunk))
      .on("end", () => ok(hash.digest("hex")))
      .on("error", loi);
  });
}

export async function kiemTraKho(kho, { tinhBam = false } = {}) {
  const goc = resolve(kho);
  const tep = [];
  const dem = { bo_qua: 0, ngoai_pham_vi: 0, huong_dan: 0 };
  const theoThuMuc = new Map();

  for await (const duongDan of duyet(goc)) {
    const tuongDoi = relative(goc, duongDan);
    const thanhPhan = tuongDoi.split(sep);
    const phanLoai = phanLoaiTep(thanhPhan);
    if (phanLoai.loai in dem) {
      dem[phanLoai.loai] += 1;
      continue;
    }
    const thongTin = await fs.stat(duongDan);
    const banGhi = {
      ...phanLoai,
      duongDan,
      tuongDoi,
      ten: thanhPhan[thanhPhan.length - 1],
      kichThuoc: thongTin.size,
      sua: thongTin.mtime.toISOString(),
      sha256: tinhBam ? await bam(duongDan) : null,
      soHoa: null,
    };
    if (duongDan.length > GIOI_HAN_DUONG_DAN_WINDOWS) banGhi.quyTac.push("DUONG_DAN_DAI");
    tep.push(banGhi);
    const thuMuc = duongDan.slice(0, duongDan.length - banGhi.ten.length);
    if (!theoThuMuc.has(thuMuc)) theoThuMuc.set(thuMuc, []);
    theoThuMuc.get(thuMuc).push(banGhi);
  }

  const theoTenKichThuoc = new Map();
  for (const banGhi of tep) {
    if (banGhi.loai !== "minh_chung") continue;
    if (banGhi.kichThuoc > GIOI_HAN_TAI_LEN_BYTES) banGhi.quyTac.push("TEP_LON");
    const khoa = `${banGhi.ten}|${banGhi.kichThuoc}`;
    if (!theoTenKichThuoc.has(khoa)) theoTenKichThuoc.set(khoa, []);
    theoTenKichThuoc.get(khoa).push(banGhi);
  }
  for (const nhom of theoTenKichThuoc.values()) {
    if (nhom.length > 1) nhom.forEach((banGhi) => banGhi.quyTac.push("TRUNG_TEN_KICH_THUOC"));
  }

  let soBanSoHoa = 0;
  for (const nhom of theoThuMuc.values()) {
    const tenNhom = nhom.map((banGhi) => banGhi.ten);
    for (const banGhi of nhom) {
      if (banGhi.loai === "minh_chung" && tenBanSoHoa(banGhi.ten, tenNhom) !== `${boDuoi(banGhi.ten)}.md`) {
        banGhi.quyTac.push("GOC_TRUNG_TEN_BO_DUOI");
      }
      if (banGhi.loai !== "so_hoa") continue;
      soBanSoHoa += 1;
      const { tep: tenGoc } = timTepGoc(banGhi.ten, tenNhom);
      if (!tenGoc) {
        banGhi.quyTac.push("MD_MO_COI");
        continue;
      }
      const goc2 = nhom.find((muc) => muc.ten === tenGoc);
      goc2.soHoa = banGhi.ten;
      const noiDung = await fs.readFile(banGhi.duongDan, "utf8");
      banGhi.quyTac.push(
        ...kiemTraBanSoHoa(noiDung, { tenGoc, maGoc: goc2.ma, sha256Goc: goc2.sha256 }),
      );
    }
  }

  const tenThuMucTheoMa = new Map();
  for (const banGhi of tep) {
    if (!banGhi.ma || !banGhi.thuMucMc) continue;
    if (!tenThuMucTheoMa.has(banGhi.ma)) tenThuMucTheoMa.set(banGhi.ma, new Set());
    tenThuMucTheoMa.get(banGhi.ma).add(banGhi.thuMucMc);
  }

  return { goc, tep, dem, tenThuMucTheoMa, soBanSoHoa };
}

export function tongHop({ tep, dem, tenThuMucTheoMa, soBanSoHoa }) {
  const minhChung = tep.filter((banGhi) => banGhi.loai === "minh_chung");
  const demQuyTac = {};
  for (const banGhi of tep) {
    for (const quyTac of banGhi.quyTac) demQuyTac[quyTac] = (demQuyTac[quyTac] ?? 0) + 1;
  }
  const coLoi = (banGhi) => banGhi.quyTac.some((quyTac) => QUY_TAC[quyTac]?.[0] === MUC.LOI);
  return {
    tongMinhChung: minhChung.length,
    nhapDuoc: minhChung.filter((banGhi) => !coLoi(banGhi)).length,
    canSua: minhChung.filter(coLoi).length,
    dungLuongByte: minhChung.reduce((tong, banGhi) => tong + banGhi.kichThuoc, 0),
    soMa: new Set(minhChung.map((banGhi) => banGhi.ma).filter(Boolean)).size,
    maNhieuTenThuMuc: [...tenThuMucTheoMa.values()].filter((ten) => ten.size > 1).length,
    soBanSoHoa,
    daCoBanSoHoa: minhChung.filter((banGhi) => banGhi.soHoa).length,
    demQuyTac,
    ...dem,
  };
}

function oCsv(giaTri) {
  const chuoi = String(giaTri ?? "");
  // Chặn công thức khi mở bằng Excel: tên tệp là dữ liệu của người dùng.
  const an = /^[=+\-@\t\r]/.test(chuoi) ? `'${chuoi}` : chuoi;
  return /[",\r\n]/.test(an) ? `"${an.replaceAll('"', '""')}"` : an;
}

export function xuatCsv(tep) {
  const dau = ["duong_dan", "loai", "ma", "tieu_chi", "nam_hoc", "kich_thuoc", "ban_so_hoa", "loi", "canh_bao"];
  const dong = tep.map((banGhi) => {
    const nhom = (muc) => banGhi.quyTac.filter((quyTac) => QUY_TAC[quyTac]?.[0] === muc).join(" ");
    return [
      banGhi.tuongDoi, banGhi.loai, banGhi.ma, banGhi.tieuChi, banGhi.nam, banGhi.kichThuoc,
      banGhi.soHoa, nhom(MUC.LOI), nhom(MUC.CANH_BAO),
    ].map(oCsv).join(",");
  });
  return `\uFEFF${[dau.join(","), ...dong].join("\r\n")}\r\n`;
}

export function xuatManifest(ketQua) {
  return {
    schema: "nen-manifest-kho/1",
    ngay_quet: new Date().toISOString(),
    tep: ketQua.tep
      .filter((banGhi) => banGhi.loai === "minh_chung")
      .map((banGhi) => ({
        duong_dan: banGhi.tuongDoi.split(sep).join("/"),
        ma: banGhi.ma,
        tieu_chi: banGhi.tieuChi,
        nam_hoc: banGhi.nam,
        kich_thuoc: banGhi.kichThuoc,
        sua_luc: banGhi.sua,
        sha256: banGhi.sha256,
        ban_so_hoa: banGhi.soHoa,
        quy_tac: banGhi.quyTac,
      })),
  };
}

export function xuatBaoCao(ketQua, soLieu) {
  const hang = Object.entries(soLieu.demQuyTac).sort((a, b) => b[1] - a[1]);
  const bang = (muc) =>
    hang
      .filter(([quyTac]) => QUY_TAC[quyTac]?.[0] === muc)
      .map(([quyTac, so]) => `| \`${quyTac}\` | ${QUY_TAC[quyTac][1]} | ${so} |`)
      .join("\n") || "| | Không có | 0 |";
  return `# Kết quả kiểm tra kho minh chứng theo chuẩn NỀN v1

Kiểm tra lúc ${new Date().toISOString()}. Công cụ chỉ đọc, không thay đổi gì trong kho.

| Chỉ số | Số lượng |
|---|---:|
| Tệp minh chứng | ${soLieu.tongMinhChung} |
| Nhập tự động được | ${soLieu.nhapDuoc} |
| Cần sửa trước khi nhập | ${soLieu.canSua} |
| Dung lượng (GB) | ${(soLieu.dungLuongByte / 1e9).toFixed(2)} |
| Số mã MC | ${soLieu.soMa} |
| Mã có nhiều tên thư mục | ${soLieu.maNhieuTenThuMuc} |
| Bản số hóa \`.md\` | ${soLieu.soBanSoHoa} |
| Tệp đã có bản số hóa | ${soLieu.daCoBanSoHoa} |
| Tệp hướng dẫn (\`_*.md\`...) | ${soLieu.huong_dan} |
| Tệp ngoài cây tiêu chuẩn (không quét) | ${soLieu.ngoai_pham_vi} |

## Lỗi: tệp chưa nhập tự động được

| Quy tắc | Ý nghĩa | Số tệp |
|---|---|---:|
${bang(MUC.LOI)}

## Cảnh báo: vẫn nhập được

| Quy tắc | Ý nghĩa | Số tệp |
|---|---|---:|
${bang(MUC.CANH_BAO)}

Danh sách từng tệp nằm trong \`tep.csv\`; lọc theo cột \`loi\` để sửa.
`;
}

function docThamSo(argv) {
  const thamSo = {};
  for (const muc of argv) {
    const khop = muc.match(/^--([a-z]+)(?:=(.*))?$/);
    if (khop) thamSo[khop[1]] = khop[2] ?? true;
  }
  return thamSo;
}

async function main() {
  const { kho, ra, bam: tinhBam } = docThamSo(process.argv.slice(2));
  if (!kho || !ra) {
    console.error('Cách dùng: node scripts/kiem-tra-kho.mjs --kho="<thu muc kho>" --ra="<thu muc ket qua>" [--bam]');
    process.exit(2);
  }
  const thuMucRa = resolve(ra);
  if (thuMucRa.startsWith(resolve(kho) + sep) || thuMucRa === resolve(kho)) {
    console.error("Thư mục kết quả không được nằm trong kho: công cụ này không ghi gì vào kho.");
    process.exit(2);
  }
  const ketQua = await kiemTraKho(kho, { tinhBam: Boolean(tinhBam) });
  const soLieu = tongHop(ketQua);
  mkdirSync(thuMucRa, { recursive: true });
  writeFileSync(join(thuMucRa, "bao-cao.md"), xuatBaoCao(ketQua, soLieu));
  writeFileSync(join(thuMucRa, "tep.csv"), xuatCsv(ketQua.tep));
  writeFileSync(join(thuMucRa, "manifest.json"), JSON.stringify(xuatManifest(ketQua), null, 2));
  console.log(JSON.stringify(soLieu, null, 2));
}

if (process.argv[1] && import.meta.url === pathToFileURL(resolve(process.argv[1])).href) {
  main().catch((error) => {
    console.error(error);
    process.exit(1);
  });
}
