import { getSessionCookie } from "better-auth/cookies";
import { NextResponse } from "next/server";
import type { NextRequest } from "next/server";

const PUBLIC_ROUTES = [
  "/",
  "/login",
  "/forgot-password",
  "/reset-password",
  "/verify-email",
  "/two-factor",
  "/403",
];

// Exact-path exemption for the token-protected internal job runner. The route
// enforces x-internal-job-token itself; every other /api/internal path keeps
// the cookie-based redirect.
const INTERNAL_JOB_RUN_PATH = "/api/internal/jobs/run";
// Documented career portal pages (/careers/[tenantCode]/...) and public
// portal endpoints (/api/v1/public/[tenantCode]/...) are unauthenticated by
// spec (docs/hris/13-module-hiring.md §1). The route handlers enforce their
// own input validation and rate limits.
const PUBLIC_PORTAL_PATTERNS = [
  /^\/careers\/[^/]+(?:\/.*)?$/,
  /^\/api\/v1\/public\/[^/]+\/[^/]+(?:\/.*)?$/,
];
function matches(pathname: string, routes: string[]) {
  return routes.some(
    (route) => pathname === route || pathname.startsWith(`${route}/`),
  );
}

export function proxy(request: NextRequest) {
  const { pathname, search } = request.nextUrl;
  if (pathname === INTERNAL_JOB_RUN_PATH) {
    return NextResponse.next();
  }
  if (PUBLIC_PORTAL_PATTERNS.some((pattern) => pattern.test(pathname))) {
    return NextResponse.next();
  }
  const sessionCookie = getSessionCookie(request, {
    cookiePrefix: "next-boilerplate",
  });

  if (!sessionCookie && !matches(pathname, PUBLIC_ROUTES)) {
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
