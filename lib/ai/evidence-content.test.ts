import ExcelJS from "exceljs";
import JSZip from "jszip";
import { describe, expect, it } from "vitest";
import { prepareEvidenceForGemini } from "./evidence-content";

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
});
