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
  // Type errors are enforced by `make lint` (`tsc --noEmit`) and CI; skip the
  // duplicate build-time check to keep the full verification gate within budget.
  typescript: {
    ignoreBuildErrors: true,
  },
  experimental: {
    turbopackFileSystemCacheForBuild: false,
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
