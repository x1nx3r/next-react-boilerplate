import createNextIntlPlugin from "next-intl/plugin";
import type { NextConfig } from "next";
import { securityHeaders } from "./src/lib/platform/security-headers";

const withNextIntl = createNextIntlPlugin("./src/i18n/request.ts");

// The platform exposes the preview at p-<session>.<public-base>. Next 16
// blocks cross-origin dev resources unless that host is declared. The base is
// deployment-specific, so it comes from the session environment.
const publicBase = process.env.MANUS_PUBLIC_BASE?.trim();

const nextConfig: NextConfig = {
  output: "standalone",
  typedRoutes: true,
  reactCompiler: true,
  devIndicators: false,
  serverExternalPackages: ["exceljs"],
  experimental: {
    turbopackFileSystemCacheForBuild: false,
    // W2.6: leave attachment multipart uploads are capped at
    // DOCUMENTS.max_upload_mb (seeded 10MB). The proxy default body cap is
    // 10MB including multipart overhead, so give it 1MB headroom and let the
    // route enforce the exact file limit.
    proxyClientMaxBodySize: "11mb",
  },
  allowedDevOrigins: publicBase ? [`*.${publicBase}`] : [],
  turbopack: {
    rules: {
      "*.css": {
        loaders: ["@tailwindcss/turbopack"],
        as: "*.css",
      },
    },
  },
  async headers() {
    return [
      {
        source: "/(.*)",
        headers: securityHeaders({
          isDev: process.env.NODE_ENV === "development",
        }),
      },
    ];
  },
};

export { nextConfig };
export default withNextIntl(nextConfig);
