// Sao lưu dữ liệu hằng tuần: chỉ dữ liệu cơ sở dữ liệu (schema public và auth), KHÔNG gồm tệp
// minh chứng/báo cáo trong Storage. Nơi lưu và người giữ khóa do chủ dự án quyết định; script
// không tự gửi bản sao đi đâu và từ chối ghi vào thư mục của repository.
import { spawnSync } from "node:child_process";
import { createHash } from "node:crypto";
import { existsSync, mkdirSync, readFileSync, readdirSync, rmSync, statSync, writeFileSync } from "node:fs";
import { basename, join, relative, resolve, sep } from "node:path";
import { fileURLToPath } from "node:url";

const DUMP_END_MARKER = "PostgreSQL database dump complete";
const BACKUP_FILE_PATTERN = /^kiemdinh-data-\d{8}-\d{6}\.sql(\.age)?$/;

export function verifyDumpText(text) {
  const problems = [];

  if (!text.includes(DUMP_END_MARKER)) problems.push("Thiếu dòng kết thúc hợp lệ của bản dump.");
  if (!/COPY public\./.test(text) && !/INSERT INTO public\./.test(text)) {
    problems.push("Bản dump không chứa dữ liệu của schema public.");
  }

  return problems;
}

export function isInsideRepository(outputDir, repositoryRoot) {
  const relativePath = relative(resolve(repositoryRoot), resolve(outputDir));
  return relativePath === "" || (!relativePath.startsWith("..") && !relativePath.startsWith(sep) && !/^[a-zA-Z]:/.test(relativePath));
}

export function backupsToDelete(fileNames, keep) {
  const backups = fileNames.filter((name) => BACKUP_FILE_PATTERN.test(name)).sort().reverse();
  return backups.slice(Math.max(keep, 1));
}

export function timestampName(now = new Date()) {
  const pad = (value) => String(value).padStart(2, "0");
  const date = `${now.getUTCFullYear()}${pad(now.getUTCMonth() + 1)}${pad(now.getUTCDate())}`;
  const time = `${pad(now.getUTCHours())}${pad(now.getUTCMinutes())}${pad(now.getUTCSeconds())}`;
  return `kiemdinh-data-${date}-${time}.sql`;
}

function sha256File(path) {
  return createHash("sha256").update(readFileSync(path)).digest("hex");
}

function parseArguments(argv) {
  const parsed = {};
  for (let index = 0; index < argv.length; index += 1) {
    if (argv[index].startsWith("--")) parsed[argv[index].slice(2)] = argv[index + 1] ?? "";
  }
  return parsed;
}

function main() {
  const args = parseArguments(process.argv.slice(2));
  const repositoryRoot = resolve(fileURLToPath(new URL("..", import.meta.url)));
  const outputDir = args.out ? resolve(args.out) : "";
  const databaseUrl = process.env.SUPABASE_DB_URL;
  const keep = Number.parseInt(process.env.BACKUP_KEEP ?? "8", 10);
  const recipient = process.env.BACKUP_AGE_RECIPIENT;

  if (!outputDir) {
    console.error("Thiếu --out <thư mục lưu bản sao lưu>. Thư mục phải nằm ngoài repository.");
    process.exit(2);
  }

  if (isInsideRepository(outputDir, repositoryRoot)) {
    console.error("Từ chối ghi bản sao lưu vào thư mục của repository.");
    process.exit(2);
  }

  if (!databaseUrl) {
    console.error("Thiếu biến môi trường SUPABASE_DB_URL (chuỗi kết nối cơ sở dữ liệu).");
    process.exit(2);
  }

  mkdirSync(outputDir, { recursive: true });
  const dumpName = timestampName();
  const dumpPath = join(outputDir, dumpName);

  const dump = spawnSync(
    "npx",
    ["supabase", "db", "dump", "--db-url", databaseUrl, "--data-only", "--schema", "public,auth", "--file", dumpPath],
    { encoding: "utf8", shell: process.platform === "win32" },
  );

  if (dump.status !== 0) {
    console.error("Lệnh dump thất bại.");
    if (existsSync(dumpPath)) rmSync(dumpPath);
    process.exit(1);
  }

  const problems = verifyDumpText(readFileSync(dumpPath, "utf8"));
  if (problems.length > 0) {
    console.error(`Bản sao lưu không đạt kiểm tra: ${problems.join(" ")}`);
    rmSync(dumpPath);
    process.exit(1);
  }

  let finalPath = dumpPath;

  if (recipient) {
    const encryptedPath = `${dumpPath}.age`;
    const encrypt = spawnSync("age", ["-r", recipient, "-o", encryptedPath, dumpPath], { encoding: "utf8" });
    if (encrypt.status !== 0) {
      console.error("Mã hóa bằng age thất bại; giữ nguyên bản chưa mã hóa để bạn xử lý thủ công.");
      process.exit(1);
    }
    rmSync(dumpPath);
    finalPath = encryptedPath;
  } else {
    console.warn("CẢNH BÁO: chưa đặt BACKUP_AGE_RECIPIENT nên bản sao lưu CHƯA được mã hóa.");
  }

  const manifest = {
    created_at: new Date().toISOString(),
    file: basename(finalPath),
    bytes: statSync(finalPath).size,
    sha256: sha256File(finalPath),
    encrypted: Boolean(recipient),
    scope: "public,auth (chỉ dữ liệu; không gồm tệp trong Storage)",
  };
  writeFileSync(`${finalPath}.manifest.json`, `${JSON.stringify(manifest, null, 2)}\n`);

  for (const name of backupsToDelete(readdirSync(outputDir), keep)) {
    rmSync(join(outputDir, name));
    rmSync(join(outputDir, `${name}.manifest.json`), { force: true });
  }

  console.log(`Đã tạo ${manifest.file} (${manifest.bytes} byte, sha256 ${manifest.sha256}).`);
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  main();
}
