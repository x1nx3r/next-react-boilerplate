/**
 * Security headers shared by next.config.ts and unit tests.
 *
 * CSP is compatible with Next 16's inline bootstrap/hydration scripts and
 * inline style attributes, so `'unsafe-inline'` is required for script-src and
 * style-src unless a per-request nonce pipeline is installed. Development adds
 * `'unsafe-eval'` and websocket origins for React refresh/HMR.
 */
export const PERMISSIONS_POLICY =
  "camera=(self), geolocation=(self), microphone=()";

export type SecurityHeaderOptions = {
  isDev?: boolean;
};

export function buildContentSecurityPolicy(
  options: SecurityHeaderOptions = {},
): string {
  const isDev = options.isDev ?? false;
  const directives = [
    "default-src 'self'",
    `script-src 'self' 'unsafe-inline'${isDev ? " 'unsafe-eval'" : ""}`,
    "style-src 'self' 'unsafe-inline'",
    "img-src 'self' data: blob: https://tile.openstreetmap.org",
    "media-src 'self' blob:",
    "font-src 'self' data:",
    `connect-src 'self'${isDev ? " ws: wss:" : ""}`,
    "worker-src 'self' blob:",
    "manifest-src 'self'",
    "frame-src 'self'",
    "object-src 'none'",
    "base-uri 'self'",
    "form-action 'self'",
    "frame-ancestors 'self'",
  ];
  if (!isDev) directives.push("upgrade-insecure-requests");
  return directives.join("; ");
}

export function securityHeaders(
  options: SecurityHeaderOptions = {},
): Array<{ key: string; value: string }> {
  const headers = [
    { key: "X-Content-Type-Options", value: "nosniff" },
    { key: "X-Frame-Options", value: "SAMEORIGIN" },
    { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
    { key: "Permissions-Policy", value: PERMISSIONS_POLICY },
    { key: "Cross-Origin-Opener-Policy", value: "same-origin" },
    { key: "Cross-Origin-Resource-Policy", value: "same-origin" },
    { key: "X-DNS-Prefetch-Control", value: "off" },
    {
      key: "Content-Security-Policy",
      value: buildContentSecurityPolicy(options),
    },
  ];
  if (!options.isDev) {
    headers.push({
      key: "Strict-Transport-Security",
      value: "max-age=63072000; includeSubDomains; preload",
    });
  }
  return headers;
}
