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
