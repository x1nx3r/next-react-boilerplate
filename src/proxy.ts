import { getSessionCookie } from "better-auth/cookies";
import { NextResponse } from "next/server";
import type { NextRequest } from "next/server";
import {
  isMutatingMethod,
  isTrustedRequestOrigin,
} from "@/lib/platform/request-origin";
const PUBLIC_ROUTES = new Set([
  "/",
  "/login",
  "/forgot-password",
  "/reset-password",
  "/verify-email",
  "/two-factor",
  "/403",
]);
// Exact-path exemption for the token-protected internal job runner. The route
// enforces x-internal-job-token itself; every other /api/internal path keeps
// the cookie-based redirect.
const INTERNAL_JOB_RUN_PATH = "/api/internal/jobs/run";
// Exact documented career portal pages (SCR-024..026) and public portal API
// routes (docs/hris/13-module-hiring.md §1, docs/hris/20-ui-and-navigation.md
// §2, docs/routes-reference.md). Any other subpath keeps the cookie-based
// redirect. The route handlers enforce their own validation and rate limits.
const TENANT_SEGMENT = "[A-Za-z0-9][A-Za-z0-9_-]{0,31}";
const ID_SEGMENT = "[A-Za-z0-9][A-Za-z0-9_-]{0,63}";
const FILE_TOKEN_SEGMENT = "[A-Za-z0-9._~-]{1,2048}";
const PUBLIC_PORTAL_PATTERNS = [
  new RegExp(`^/careers/${TENANT_SEGMENT}/?$`),
  new RegExp(`^/careers/${TENANT_SEGMENT}/jobs/${ID_SEGMENT}/?$`),
  new RegExp(`^/careers/${TENANT_SEGMENT}/me/profile/?$`),
  new RegExp(`^/api/v1/public/${TENANT_SEGMENT}/vacancies/?$`),
  new RegExp(`^/api/v1/public/${TENANT_SEGMENT}/vacancies/${ID_SEGMENT}/?$`),
  new RegExp(
    `^/api/v1/public/${TENANT_SEGMENT}/vacancies/${ID_SEGMENT}/apply/?$`,
  ),
  new RegExp(`^/api/v1/public/${TENANT_SEGMENT}/candidate/register/?$`),
  new RegExp(`^/api/v1/public/${TENANT_SEGMENT}/me/profile/?$`),
  new RegExp(`^/api/v1/public/${TENANT_SEGMENT}/me/applications/?$`),
  new RegExp(
    `^/api/v1/public/${TENANT_SEGMENT}/offers/${ID_SEGMENT}/respond/?$`,
  ),
  // HMAC-signed document/export file tokens; the route verifies signature,
  // expiry, tenant and permission itself, so no session cookie is required.
  new RegExp(`^/api/v1/files/${FILE_TOKEN_SEGMENT}/?$`),
];
function requestIdFor(request: NextRequest): string {
  const header = request.headers.get("x-request-id")?.trim();
  if (header) return header;
  const random =
    typeof crypto !== "undefined" && typeof crypto.randomUUID === "function"
      ? crypto.randomUUID().replace(/-/g, "")
      : `${Date.now().toString(36)}`;
  return `req_${random}`;
}
function crossOriginResponse(request: NextRequest): NextResponse {
  const requestId = requestIdFor(request);
  return NextResponse.json(
    {
      error: {
        code: "FORBIDDEN_SCOPE",
        message: "Cross-origin request is not allowed.",
        requestId,
      },
    },
    { status: 403, headers: { "X-Request-Id": requestId } },
  );
}
export function proxy(request: NextRequest) {
  const { pathname, search } = request.nextUrl;
  const isAuthPath =
    pathname === "/api/auth" || pathname.startsWith("/api/auth/");
  if (
    !isAuthPath &&
    pathname.startsWith("/api/") &&
    isMutatingMethod(request.method) &&
    !isTrustedRequestOrigin(request.headers, request.nextUrl.origin, {
      checkFetchMetadata: true,
    })
  ) {
    return crossOriginResponse(request);
  }
  if (pathname === INTERNAL_JOB_RUN_PATH) {
    return NextResponse.next();
  }
  if (PUBLIC_PORTAL_PATTERNS.some((pattern) => pattern.test(pathname))) {
    return NextResponse.next();
  }
  const sessionCookie = getSessionCookie(request, {
    cookiePrefix: "next-boilerplate",
  });
  if (!sessionCookie && !PUBLIC_ROUTES.has(pathname)) {
    const loginUrl = new URL("/login", request.url);
    loginUrl.searchParams.set("next", `${pathname}${search}`);
    return NextResponse.redirect(loginUrl);
  }
  return NextResponse.next();
}
export const config = {
  matcher: [
    "/((?!api/auth|api/health|_next/static|_next/image|favicon.ico|robots.txt|sitemap.xml|.*\\.(?:svg|png|jpg|jpeg|gif|webp|ico)$).*)",
  ],
};
