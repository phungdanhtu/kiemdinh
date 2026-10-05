import { describe, expect, it } from "vitest";
import { archiveReadme, buildManifest, sha256Hex, ARCHIVE_SCHEMA_VERSION } from "./archive";

const data = {
  capHoc: "thcs" as const,
  school: { ma_truong: "T-001", ten: "Trường Thử" },
  year: { ten: "2026-2027" },
};

describe("gói lưu trữ năm học", () => {
  it("tính SHA-256 đúng với giá trị chuẩn", () => {
    expect(sha256Hex("abc")).toBe("ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad");
    expect(sha256Hex(new TextEncoder().encode("abc"))).toBe(sha256Hex("abc"));
  });

  it("manifest sắp xếp tệp theo đường dẫn và ghi đúng đơn vị, năm học", () => {
    const manifest = buildManifest(
      data as never,
      [
        { bytes: 2, path: "minh-chung/b.pdf", sha256: "b" },
        { bytes: 1, path: "bao-cao/a.docx", sha256: "a" },
      ],
      "2026-10-05T00:00:00.000Z",
    );

    expect(manifest.schema_version).toBe(ARCHIVE_SCHEMA_VERSION);
    expect(manifest.files.map((file) => file.path)).toEqual(["bao-cao/a.docx", "minh-chung/b.pdf"]);
    expect(manifest).toMatchObject({
      cap_hoc: "thcs",
      co_so: { ma_truong: "T-001", ten: "Trường Thử" },
      exported_at: "2026-10-05T00:00:00.000Z",
      nam_hoc: "2026-2027",
    });
  });

  it("hướng dẫn đọc offline nêu rõ gói chỉ lưu cục bộ và cách kiểm tra toàn vẹn", () => {
    const text = archiveReadme(data as never);

    expect(text).toContain("2026-2027");
    expect(text).toContain("Trường Thử");
    expect(text).toContain("không giữ bản sao");
    expect(text).toContain("Get-FileHash");
    expect(text).toContain("MANIFEST.json");
  });
});
