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
// Exact documented career portal pages (SCR-024..026) and public portal API
// routes (docs/hris/13-module-hiring.md §1, docs/hris/20-ui-and-navigation.md
// §2, docs/routes-reference.md). Any other subpath keeps the cookie-based
// redirect. The route handlers enforce their own validation and rate limits.
const PUBLIC_PORTAL_PATTERNS = [
  /^\/careers\/[^/]+\/?$/,
  /^\/careers\/[^/]+\/jobs\/[^/]+\/?$/,
  /^\/careers\/[^/]+\/me\/profile\/?$/,
  /^\/api\/v1\/public\/[^/]+\/vacancies\/?$/,
  /^\/api\/v1\/public\/[^/]+\/vacancies\/[^/]+\/?$/,
  /^\/api\/v1\/public\/[^/]+\/vacancies\/[^/]+\/apply\/?$/,
  /^\/api\/v1\/public\/[^/]+\/candidate\/register\/?$/,
  /^\/api\/v1\/public\/[^/]+\/me\/profile\/?$/,
  /^\/api\/v1\/public\/[^/]+\/me\/applications\/?$/,
  /^\/api\/v1\/public\/[^/]+\/offers\/[^/]+\/respond\/?$/,
  // HMAC-signed document/export file tokens; the route verifies signature,
  // expiry, tenant and permission itself, so no session cookie is required.
  /^\/api\/v1\/files\/[^/]+\/?$/,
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
