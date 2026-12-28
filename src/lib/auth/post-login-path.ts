export const POST_LOGIN_MOBILE_PATH = "/me/attendance";
export const POST_LOGIN_DESKTOP_PATH = "/dashboard";
const MOBILE_BREAKPOINT = 768;

export function isMobileViewport() {
  if (typeof window === "undefined") return false;
  return window.innerWidth < MOBILE_BREAKPOINT;
}

export function defaultPostLoginPath(
  mobile: boolean = isMobileViewport(),
): string {
  return mobile ? POST_LOGIN_MOBILE_PATH : POST_LOGIN_DESKTOP_PATH;
}
