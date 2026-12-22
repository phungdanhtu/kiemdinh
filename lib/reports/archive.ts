import { ZipArchive } from "archiver";
import { createHash } from "node:crypto";
import { Readable } from "node:stream";
import { ReportData, ReportSupabaseClient } from "./data";
import { buildImprovementPlanDocx, buildSelfAssessmentDocx } from "./docx";
import { appendEvidenceEntries, buildSchoolYearJson } from "./export";
import { sanitizeFileName } from "./format";

export const ARCHIVE_SCHEMA_VERSION = "1.0";

export type ArchiveManifestFile = {
  bytes: number;
  path: string;
  sha256: string;
};

export type ArchiveManifest = {
  cap_hoc: string;
  co_so: { ma_truong: string | null; ten: string };
  exported_at: string;
  files: ArchiveManifestFile[];
  ghi_chu: string;
  nam_hoc: string;
  schema_version: string;
};

export function sha256Hex(content: Uint8Array | string) {
  return createHash("sha256").update(content).digest("hex");
}

export function archiveReadme(data: Pick<ReportData, "school" | "year">) {
  return [
    `GÓI LƯU TRỮ NĂM HỌC ${data.year.ten}`,
    `Đơn vị: ${data.school.ten}`,
    "",
    "Gói này chỉ được tạo và lưu trên máy của đơn vị. Hệ thống không giữ bản sao của gói.",
    "",
    "Nội dung:",
    "- MANIFEST.json: danh sách tệp kèm kích thước và mã băm SHA-256 để kiểm tra toàn vẹn.",
    "- du-lieu/du-lieu-nam-hoc.json: toàn bộ dữ liệu có cấu trúc của năm học (tự đánh giá, kế hoạch cải tiến, hội đồng...).",
    "- bao-cao/: Mẫu 1 và Mẫu 2 (.docx) tại thời điểm xuất. Bản nháp còn cảnh báo đỏ không phải báo cáo xuất bản chính thức.",
    "- danh-muc-minh-chung.xlsx: danh mục minh chứng.",
    "- minh-chung/: tệp minh chứng gốc, đặt tên theo mã minh chứng.",
    "",
    "Cách kiểm tra toàn vẹn (Windows PowerShell):",
    "  Get-FileHash -Algorithm SHA256 <đường-dẫn-tệp>",
    "So sánh kết quả với trường sha256 của tệp đó trong MANIFEST.json.",
    "",
    "Không cần ứng dụng để đọc: JSON mở bằng bất kỳ trình soạn thảo văn bản, .docx bằng Word, .xlsx bằng Excel.",
    "Hãy lưu gói ở nơi an toàn và sao lưu theo quy định của đơn vị.",
    "",
  ].join("\n");
}

export function buildManifest(
  data: Pick<ReportData, "capHoc" | "school" | "year">,
  files: ArchiveManifestFile[],
  exportedAt = new Date().toISOString(),
): ArchiveManifest {
  return {
    cap_hoc: String(data.capHoc),
    co_so: { ma_truong: data.school.ma_truong ?? null, ten: data.school.ten },
    exported_at: exportedAt,
    files: [...files].sort((left, right) => left.path.localeCompare(right.path)),
    ghi_chu:
      "Gói được tạo theo luồng và không lưu trên máy chủ. Mã SHA-256 tính trên nội dung từng tệp trong gói.",
    nam_hoc: data.year.ten,
    schema_version: ARCHIVE_SCHEMA_VERSION,
  };
}

/**
 * Gói lưu trữ năm học cho đơn vị: dữ liệu JSON, Mẫu 1/2, danh mục và tệp minh chứng,
 * kèm MANIFEST.json (SHA-256 từng tệp). Trả về luồng để tải thẳng về máy người dùng.
 */
export async function buildArchivePackage(data: ReportData, supabase: ReportSupabaseClient) {
  const archive = new ZipArchive({ zlib: { level: 6 } });
  const files: ArchiveManifestFile[] = [];

  const addFile = (name: string, content: Uint8Array | string) => {
    const bytes = typeof content === "string" ? Buffer.byteLength(content) : content.byteLength;
    files.push({ bytes, path: name, sha256: sha256Hex(content) });
  };

  const jsonContent = JSON.stringify(buildSchoolYearJson(data), null, 2);
  archive.append(jsonContent, { name: "du-lieu/du-lieu-nam-hoc.json" });
  addFile("du-lieu/du-lieu-nam-hoc.json", jsonContent);

  const baseName = `${sanitizeFileName(data.school.ten)}-${sanitizeFileName(data.year.ten)}`;
  const mau1 = new Uint8Array(await buildSelfAssessmentDocx(data));
  const mau1Name = `bao-cao/Mau-1-Bao-cao-tu-danh-gia-${baseName}.docx`;
  archive.append(Readable.from([mau1]), { name: mau1Name });
  addFile(mau1Name, mau1);

  const mau2 = new Uint8Array(await buildImprovementPlanDocx(data));
  const mau2Name = `bao-cao/Mau-2-Ke-hoach-cai-tien-${baseName}.docx`;
  archive.append(Readable.from([mau2]), { name: mau2Name });
  addFile(mau2Name, mau2);

  await appendEvidenceEntries(archive, data, supabase, {}, (entry) => addFile(entry.name, entry.content));

  const readme = archiveReadme(data);
  archive.append(readme, { name: "HUONG-DAN-DOC-OFFLINE.txt" });
  addFile("HUONG-DAN-DOC-OFFLINE.txt", readme);

  archive.append(JSON.stringify(buildManifest(data, files), null, 2), { name: "MANIFEST.json" });

  void archive.finalize();
  return Readable.toWeb(archive) as ReadableStream<Uint8Array>;
}
