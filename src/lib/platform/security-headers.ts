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
    "img-src 'self' data: blob:",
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
  return directives.join("; ");
}

export function securityHeaders(
  options: SecurityHeaderOptions = {},
): Array<{ key: string; value: string }> {
  return [
    { key: "X-Content-Type-Options", value: "nosniff" },
    { key: "X-Frame-Options", value: "SAMEORIGIN" },
    { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
    { key: "Permissions-Policy", value: PERMISSIONS_POLICY },
    {
      key: "Content-Security-Policy",
      value: buildContentSecurityPolicy(options),
    },
  ];
}
