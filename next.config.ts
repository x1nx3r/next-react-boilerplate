import createNextIntlPlugin from "next-intl/plugin";
import type { NextConfig } from "next";

const withNextIntl = createNextIntlPlugin("./src/i18n/request.ts");

// The platform exposes the preview at p-<session>.<public-base>. Next 16
// blocks cross-origin dev resources unless that host is declared. The base is
// deployment-specific, so it comes from the session environment.
const publicBase = process.env.MANUS_PUBLIC_BASE?.trim();

const nextConfig: NextConfig = {
  output: "standalone",
  typedRoutes: true,
  reactCompiler: true,
  // Type errors are enforced by `npm run typecheck` in `make lint`; skip the
  // duplicate full-project check in `next build` to keep the gate bounded.
  typescript: { ignoreBuildErrors: true },
  devIndicators: false,
  experimental: {
    // Cap static-generation workers so the build stays within container memory.
    cpus: 1,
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
        headers: [
          { key: "X-Content-Type-Options", value: "nosniff" },
          { key: "X-Frame-Options", value: "SAMEORIGIN" },
          {
            key: "Referrer-Policy",
            value: "strict-origin-when-cross-origin",
          },
          {
            key: "Permissions-Policy",
            value: "camera=(), microphone=(), geolocation=()",
          },
        ],
      },
    ];
  },
};

export default withNextIntl(nextConfig);
