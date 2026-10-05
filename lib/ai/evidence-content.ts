import ExcelJS from "exceljs";
import JSZip from "jszip";
import { apiErrors } from "@/lib/api/errors";
import { evidenceFileExtension } from "@/lib/evidence";

const MAX_EXTRACTED_TEXT = 250_000;

export type GeminiEvidencePart =
  | { text: string }
  | { inlineData: { mimeType: string; data: string } };

function decodeXmlText(value: string) {
  return value
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&quot;/g, "\"")
    .replace(/&apos;/g, "'")
    .replace(/&amp;/g, "&");
}

function boundedText(value: string) {
  const normalized = value.replace(/\r\n/g, "\n").replace(/\n{3,}/g, "\n\n").trim();
  if (!normalized) throw apiErrors.unprocessable("Không đọc được nội dung chữ trong tệp minh chứng.");
  if (normalized.length <= MAX_EXTRACTED_TEXT) {
    return { text: normalized, truncated: false };
  }
  return { text: normalized.slice(0, MAX_EXTRACTED_TEXT), truncated: true };
}

async function extractDocx(blob: Blob) {
  const zip = await JSZip.loadAsync(await blob.arrayBuffer());
  const xml = await zip.file("word/document.xml")?.async("text");
  if (!xml) throw apiErrors.unprocessable("Tệp DOCX không có nội dung tài liệu hợp lệ.");
  return boundedText(decodeXmlText(xml
    .replace(/<w:tab\s*\/>/g, "\t")
    .replace(/<w:br\s*\/>/g, "\n")
    .replace(/<\/w:p>/g, "\n")
    .replace(/<[^>]+>/g, "")));
}

async function extractXlsx(blob: Blob) {
  const workbook = new ExcelJS.Workbook();
  await workbook.xlsx.load(await blob.arrayBuffer() as never);
  const lines: string[] = [];
  for (const worksheet of workbook.worksheets) {
    lines.push(`[Trang tính: ${worksheet.name}]`);
    worksheet.eachRow({ includeEmpty: false }, (row, rowNumber) => {
      const cells = row.values as unknown[];
      const values = cells.slice(1).map((cell, index) => {
        const text = row.getCell(index + 1).text.trim();
        return text ? `${row.getCell(index + 1).address}=${text}` : "";
      }).filter(Boolean);
      if (values.length > 0) lines.push(`Dòng ${rowNumber}: ${values.join(" | ")}`);
    });
  }
  return boundedText(lines.join("\n"));
}

function toBase64(bytes: Uint8Array) {
  let binary = "";
  const chunkSize = 32_768;
  for (let offset = 0; offset < bytes.length; offset += chunkSize) {
    binary += String.fromCharCode(...bytes.subarray(offset, offset + chunkSize));
  }
  return btoa(binary);
}

export async function prepareEvidenceForGemini(storagePath: string, mimeType: string, blob: Blob) {
  const extension = evidenceFileExtension(storagePath);
  if (["pdf", "jpg", "jpeg", "png", "webp"].includes(extension)) {
    const bytes = new Uint8Array(await blob.arrayBuffer());
    return {
      part: { inlineData: { mimeType, data: toBase64(bytes) } } as GeminiEvidencePart,
      note: "Tệp gốc được gửi trực tiếp để mô hình đọc; vị trí trích dẫn dùng số trang hoặc vùng ảnh.",
      warnings: [] as string[],
    };
  }

  let extracted: { text: string; truncated: boolean };
  if (extension === "docx") {
    extracted = await extractDocx(blob);
  } else if (extension === "xlsx") {
    extracted = await extractXlsx(blob);
  } else if (extension === "txt" || extension === "csv") {
    extracted = boundedText(new TextDecoder("utf-8").decode(await blob.arrayBuffer()));
  } else {
    throw apiErrors.unprocessable(
      "AI chưa đọc trực tiếp định dạng DOC/XLS cũ. Hãy chuyển tệp sang PDF, DOCX, XLSX, TXT hoặc CSV rồi thử lại.",
    );
  }

  return {
    part: { text: `NỘI DUNG TỆP MINH CHỨNG:\n${extracted.text}` } as GeminiEvidencePart,
    note: extension === "xlsx"
      ? "Nội dung bảng tính đã được chuyển thành dòng và địa chỉ ô để trích dẫn."
      : "Nội dung chữ đã được trích xuất; vị trí trích dẫn dùng đoạn, dòng hoặc địa chỉ ô được cung cấp.",
    warnings: extracted.truncated
      ? ["Tệp quá dài nên AI chỉ rà soát 250.000 ký tự đầu; cần kiểm tra thủ công phần còn lại."]
      : [],
  };
}
