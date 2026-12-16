// Đóng gói bản phát hành NỀN để chạy trên máy chủ riêng (VPS) bằng `node server.js`.
// Chạy: npm run build:vps
//   - Build Next.js với NEXT_OUTPUT=standalone (đường Cloudflare không bị ảnh hưởng).
//   - Ghép .next/standalone + .next/static + public thành một thư mục phát hành.
//   - Nén thành dist-vps/nen-<mã>.tar.gz để chép lên máy chủ (xem deploy/vps/README.md).
// Biến NEXT_PUBLIC_* PHẢI có giá trị thật trong môi trường build vì Next nhúng chúng vào mã trình duyệt.
// Script chỉ đọc tên biến, không in giá trị, không ghi tệp .env vào gói.
import { spawnSync } from "node:child_process";
import {
  cpSync,
  existsSync,
  mkdirSync,
  readdirSync,
  rmSync,
  statSync,
  writeFileSync,
} from "node:fs";
import { join, resolve } from "node:path";

const root = resolve(import.meta.dirname, "..");
const outDir = join(root, "dist-vps");
const releaseId = process.env.RELEASE_ID?.trim() || defaultReleaseId();
const stage = join(outDir, `nen-${releaseId}`);
const archive = join(outDir, `nen-${releaseId}.tar.gz`);

const REQUIRED_PUBLIC_ENV = [
  "NEXT_PUBLIC_SUPABASE_URL",
  "NEXT_PUBLIC_SUPABASE_ANON_KEY",
  "NEXT_PUBLIC_APP_URL",
];

function defaultReleaseId() {
  const now = new Date();
  const pad = (value) => String(value).padStart(2, "0");
  const stamp = `${now.getFullYear()}${pad(now.getMonth() + 1)}${pad(now.getDate())}-${pad(now.getHours())}${pad(now.getMinutes())}`;
  const commit = run("git", ["rev-parse", "--short", "HEAD"], { allowFail: true }).stdout.trim();
  return commit ? `${stamp}-${commit}` : stamp;
}

function run(command, args, options = {}) {
  const result = spawnSync(command, args, {
    cwd: options.cwd ?? root,
    env: options.env ?? process.env,
    encoding: "utf8",
    stdio: options.inherit ? "inherit" : ["ignore", "pipe", "pipe"],
    shell: false,
  });
  if (result.status !== 0 && !options.allowFail) {
    throw new Error(`Lệnh thất bại (${result.status}): ${command} ${args.join(" ")}\n${result.stderr ?? ""}`);
  }
  return { status: result.status, stdout: result.stdout ?? "" };
}

function assertSafeReleaseId(id) {
  if (!/^[A-Za-z0-9._-]{1,64}$/.test(id)) {
    throw new Error("RELEASE_ID chỉ gồm chữ, số, dấu chấm, gạch ngang, gạch dưới (tối đa 64 ký tự).");
  }
}

function listFilesRecursive(dir) {
  const files = [];
  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    const full = join(dir, entry.name);
    if (entry.isDirectory()) files.push(...listFilesRecursive(full));
    else files.push(full);
  }
  return files;
}

assertSafeReleaseId(releaseId);

const missing = REQUIRED_PUBLIC_ENV.filter((name) => !process.env[name]?.trim());
if (missing.length > 0) {
  console.error(`Thiếu biến môi trường khi build: ${missing.join(", ")}`);
  console.error("Các biến NEXT_PUBLIC_* được nhúng vào mã trình duyệt lúc build, nên phải đặt trước khi chạy.");
  process.exit(1);
}

console.log(`[1/4] Build Next.js (standalone), mã phát hành ${releaseId}`);
run(process.execPath, [join(root, "node_modules", "next", "dist", "bin", "next"), "build"], {
  inherit: true,
  env: { ...process.env, NEXT_OUTPUT: "standalone" },
});

const standalone = join(root, ".next", "standalone");
if (!existsSync(join(standalone, "server.js"))) {
  console.error("Không thấy .next/standalone/server.js sau khi build.");
  process.exit(1);
}

console.log("[2/4] Ghép thư mục phát hành");
rmSync(stage, { recursive: true, force: true });
mkdirSync(stage, { recursive: true });
cpSync(standalone, stage, { recursive: true });
cpSync(join(root, ".next", "static"), join(stage, ".next", "static"), { recursive: true });
if (existsSync(join(root, "public"))) {
  cpSync(join(root, "public"), join(stage, "public"), { recursive: true });
}

console.log("[3/4] Soát gói (không được chứa tệp bí mật)");
const forbidden = listFilesRecursive(stage).filter((file) => {
  const name = file.split(/[\\/]/).pop() ?? "";
  return name.startsWith(".env") || name === ".dev.vars" || name.endsWith(".pem") || name.endsWith(".key");
});
if (forbidden.length > 0) {
  console.error("Gói chứa tệp không được phép:");
  for (const file of forbidden) console.error(`  ${file}`);
  rmSync(stage, { recursive: true, force: true });
  process.exit(1);
}

const nextVersion = JSON.parse(
  run(process.execPath, ["-p", "JSON.stringify(require('next/package.json').version)"]).stdout.trim() || '"?"',
);
writeFileSync(
  join(stage, "RELEASE.json"),
  `${JSON.stringify(
    {
      releaseId,
      builtAt: new Date().toISOString(),
      node: process.version,
      next: nextVersion,
      commit: run("git", ["rev-parse", "HEAD"], { allowFail: true }).stdout.trim() || null,
    },
    null,
    2,
  )}\n`,
);

console.log("[4/4] Nén gói");
rmSync(archive, { force: true });
// Dùng tar có sẵn trên Windows 10+, macOS và Linux.
// Dùng đường dẫn tương đối: GNU tar trên Windows hiểu nhầm "C:" là tên máy.
run("tar", ["-czf", `nen-${releaseId}.tar.gz`, "-C", `nen-${releaseId}`, "."], { cwd: outDir });
rmSync(stage, { recursive: true, force: true });

const sizeMb = (statSync(archive).size / 1024 / 1024).toFixed(1);
console.log(`Xong: ${archive} (${sizeMb} MB)`);
console.log("Chưa triển khai gì. Chép lên máy chủ theo deploy/vps/README.md.");
