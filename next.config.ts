import type { NextConfig } from "next";
import { buildSecurityHeaders } from "./lib/security/headers";

// Build cho máy chủ riêng (VPS): NEXT_OUTPUT=standalone tạo thư mục .next/standalone chạy bằng `node server.js`.
// Mặc định không bật để đường build Cloudflare (OpenNext) giữ nguyên.
const standaloneForVps = process.env.NEXT_OUTPUT === "standalone";

const nextConfig: NextConfig = {
  ...(standaloneForVps ? { output: "standalone" as const } : {}),
  poweredByHeader: false,
  experimental: {
    // Keep local Windows and small CI builders below their memory ceiling.
    cpus: 1,
  },
  async headers() {
    return [
      {
        source: "/(.*)",
        headers: buildSecurityHeaders(),
      },
    ];
  },
};

export default nextConfig;

// OpenNext/Cloudflare chỉ là công cụ phát triển (devDependency): chỉ nạp khi chạy `next dev`,
// không nạp khi build cho VPS (NEXT_OUTPUT=standalone) hay khi build production.
if (process.env.NODE_ENV === "development" && !standaloneForVps) {
  import("@opennextjs/cloudflare").then((m) => m.initOpenNextCloudflareForDev());
}
