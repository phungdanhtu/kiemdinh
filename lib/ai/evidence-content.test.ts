import ExcelJS from "exceljs";
import JSZip from "jszip";
import { describe, expect, it } from "vitest";
import { DEFAULT_ARCHIVE_LIMITS, assertSafeArchive, prepareEvidenceForGemini } from "./evidence-content";

describe("prepare evidence for Gemini", () => {
  it("trích xuất nội dung DOCX", async () => {
    const zip = new JSZip();
    zip.file("word/document.xml", "<w:document><w:body><w:p><w:r><w:t>Kế hoạch năm học</w:t></w:r></w:p></w:body></w:document>");
    const generated = await zip.generateAsync({ type: "arraybuffer" });
    const blob = new Blob([generated]);
    const result = await prepareEvidenceForGemini("school/year/file.docx", "application/vnd.openxmlformats-officedocument.wordprocessingml.document", blob);
    expect(result.part).toMatchObject({ text: expect.stringContaining("Kế hoạch năm học") });
  });

  it("giữ địa chỉ ô khi trích xuất XLSX", async () => {
    const workbook = new ExcelJS.Workbook();
    const worksheet = workbook.addWorksheet("Kết quả");
    worksheet.getCell("A1").value = "Chỉ số";
    worksheet.getCell("B1").value = 95;
    const blob = new Blob([await workbook.xlsx.writeBuffer() as ArrayBuffer]);
    const result = await prepareEvidenceForGemini("school/year/file.xlsx", "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet", blob);
    expect(result.part).toMatchObject({ text: expect.stringContaining("A1=Chỉ số") });
    expect(result.part).toMatchObject({ text: expect.stringContaining("B1=95") });
  });

  it("gửi PDF dưới dạng inlineData và từ chối DOC cũ", async () => {
    const pdf = await prepareEvidenceForGemini("school/year/file.pdf", "application/pdf", new Blob(["%PDF-1.7"]));
    expect(pdf.part).toMatchObject({ inlineData: { mimeType: "application/pdf" } });
    await expect(prepareEvidenceForGemini("school/year/file.doc", "application/msword", new Blob(["legacy"])))
      .rejects.toThrow("DOC/XLS cũ");
  });
  // RT-009: chặn bom giải nén trước khi giải nén nội dung.
  describe("giới hạn kho nén (RT-009)", () => {
    async function zipWith(files: Record<string, string>) {
      const zip = new JSZip();
      for (const [name, content] of Object.entries(files)) zip.file(name, content);
      return JSZip.loadAsync(await zip.generateAsync({ type: "uint8array", compression: "DEFLATE" }));
    }

    it("cho qua kho nén bình thường", async () => {
      const zip = await zipWith({ "word/document.xml": "<w:p>ok</w:p>" });
      expect(() => assertSafeArchive(zip)).not.toThrow();
    });

    it("từ chối kho nén có quá nhiều mục", async () => {
      const files: Record<string, string> = {};
      for (let i = 0; i <= DEFAULT_ARCHIVE_LIMITS.maxEntries; i += 1) files[`f${i}.xml`] = "x";
      const zip = await zipWith(files);
      expect(() => assertSafeArchive(zip)).toThrow(/cấu trúc nén bất thường/);
    });

    it("từ chối khi tổng dung lượng sau giải nén vượt trần", async () => {
      const zip = await zipWith({ "a.xml": "x".repeat(5_000) });
      expect(() => assertSafeArchive(zip, { ...DEFAULT_ARCHIVE_LIMITS, maxTotalUncompressedBytes: 1_000 }))
        .toThrow(/cấu trúc nén bất thường/);
    });

    it("từ chối khi tỷ lệ nén quá cao dù chưa vượt trần tuyệt đối", async () => {
      const zip = await zipWith({ "a.xml": "x".repeat(200_000) });
      expect(() => assertSafeArchive(zip, {
        ...DEFAULT_ARCHIVE_LIMITS,
        ratioCheckFromBytes: 1_000,
        maxCompressionRatio: 10,
      })).toThrow(/cấu trúc nén bất thường/);
    });

    it("DOCX nhiều mục bị từ chối trước khi đọc nội dung", async () => {
      const zip = new JSZip();
      zip.file("word/document.xml", "<w:p>ok</w:p>");
      for (let i = 0; i <= DEFAULT_ARCHIVE_LIMITS.maxEntries; i += 1) zip.file(`pad${i}.txt`, "x");
      const blob = new Blob([await zip.generateAsync({ type: "uint8array" }) as BlobPart]);
      await expect(prepareEvidenceForGemini("a/b/file.docx", "application/octet-stream", blob))
        .rejects.toThrow(/cấu trúc nén bất thường/);
    });
  });
});
