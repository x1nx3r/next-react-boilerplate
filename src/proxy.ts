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

function matches(pathname: string, routes: string[]) {
  return routes.some(
    (route) => pathname === route || pathname.startsWith(`${route}/`),
  );
}

export function proxy(request: NextRequest) {
  const { pathname, search } = request.nextUrl;
  // Token-gated internal routes authenticate themselves (e.g. the job runner
  // checks x-internal-job-token) and must not be redirected to the login page.
  if (matches(pathname, ["/api/internal"])) {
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
    "/((?!api/auth|api/health|api/internal|_next/static|_next/image|favicon.ico|robots.txt|sitemap.xml|.*\\.(?:svg|png|jpg|jpeg|gif|webp|ico)$).*)",
  ],
};
