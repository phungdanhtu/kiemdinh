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

import('@opennextjs/cloudflare').then(m => m.initOpenNextCloudflareForDev());
