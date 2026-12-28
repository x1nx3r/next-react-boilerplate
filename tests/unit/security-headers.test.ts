import { describe, expect, it } from "vitest";
import {
  PERMISSIONS_POLICY,
  buildContentSecurityPolicy,
  securityHeaders,
} from "@/lib/platform/security-headers";
import { nextConfig } from "../../next.config";

describe("security headers", () => {
  it("builds a Next 16 compatible CSP with inline script/style support", () => {
    const prod = buildContentSecurityPolicy({ isDev: false });
    expect(prod).toContain("default-src 'self'");
    expect(prod).toContain("script-src 'self' 'unsafe-inline'");
    expect(prod).not.toContain("'unsafe-eval'");
    expect(prod).toContain("style-src 'self' 'unsafe-inline'");
    expect(prod).toContain(
      "img-src 'self' data: blob: https://tile.openstreetmap.org",
    );
    expect(prod).toContain("font-src 'self' data:");
    expect(prod).toContain("connect-src 'self'");
    expect(prod).toContain("object-src 'none'");
    expect(prod).toContain("base-uri 'self'");
    expect(prod).toContain("form-action 'self'");
    expect(prod).toContain("frame-ancestors 'self'");
    expect(prod).toContain("frame-src 'self'");

    const dev = buildContentSecurityPolicy({ isDev: true });
    expect(dev).toContain("'unsafe-eval'");
    expect(dev).toContain("ws: wss:");
  });

  it("allows camera and geolocation on self while keeping microphone disabled", () => {
    expect(PERMISSIONS_POLICY).toContain("camera=(self)");
    expect(PERMISSIONS_POLICY).toContain("geolocation=(self)");
    expect(PERMISSIONS_POLICY).toContain("microphone=()");
    expect(PERMISSIONS_POLICY).not.toContain("camera=()");
    expect(PERMISSIONS_POLICY).not.toContain("geolocation=()");
  });

  it("emits the CSP and Permissions-Policy headers for every path", () => {
    const headers = securityHeaders({ isDev: false });
    const byKey = Object.fromEntries(
      headers.map((header) => [header.key, header.value]),
    );
    expect(byKey["Content-Security-Policy"]).toBe(
      buildContentSecurityPolicy({ isDev: false }),
    );
    expect(byKey["Permissions-Policy"]).toBe(PERMISSIONS_POLICY);
    expect(byKey["X-Content-Type-Options"]).toBe("nosniff");
    expect(byKey["X-Frame-Options"]).toBe("SAMEORIGIN");
    expect(byKey["Referrer-Policy"]).toBe("strict-origin-when-cross-origin");
  });

  it("wires the headers into next.config for pages and API routes", async () => {
    const rules = await nextConfig.headers?.();
    expect(rules).toHaveLength(1);
    expect(rules?.[0].source).toBe("/(.*)");
    const byKey = Object.fromEntries(
      (rules?.[0].headers ?? []).map((header) => [header.key, header.value]),
    );
    expect(byKey["Content-Security-Policy"]).toContain("default-src 'self'");
    expect(byKey["Content-Security-Policy"]).toContain(
      "script-src 'self' 'unsafe-inline'",
    );
    expect(byKey["Permissions-Policy"]).toContain("camera=(self)");
    expect(byKey["Permissions-Policy"]).toContain("geolocation=(self)");
  });

  it("hardens additional browser isolation headers and prod HSTS", () => {
    const prod = Object.fromEntries(
      securityHeaders({ isDev: false }).map((header) => [
        header.key,
        header.value,
      ]),
    );
    expect(prod["Strict-Transport-Security"]).toContain("max-age=63072000");
    expect(prod["Strict-Transport-Security"]).toContain("includeSubDomains");
    expect(prod["Cross-Origin-Opener-Policy"]).toBe("same-origin");
    expect(prod["Cross-Origin-Resource-Policy"]).toBe("same-origin");
    expect(prod["X-DNS-Prefetch-Control"]).toBe("off");
    expect(prod["Content-Security-Policy"]).toContain(
      "upgrade-insecure-requests",
    );
    const dev = Object.fromEntries(
      securityHeaders({ isDev: true }).map((header) => [
        header.key,
        header.value,
      ]),
    );
    expect(dev["Strict-Transport-Security"]).toBeUndefined();
    expect(dev["Content-Security-Policy"]).not.toContain(
      "upgrade-insecure-requests",
    );
  });
  it("keeps build-time TypeScript checking enabled", () => {
    expect(nextConfig.typescript?.ignoreBuildErrors).not.toBe(true);
  });
});
