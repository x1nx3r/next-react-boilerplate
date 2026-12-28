export const POST_LOGIN_MOBILE_PATH = "/me/attendance";
export const POST_LOGIN_DESKTOP_PATH = "/dashboard";
const MOBILE_BREAKPOINT = 768;

export function isMobileViewport() {
  if (typeof window === "undefined") return false;
  return window.innerWidth < MOBILE_BREAKPOINT;
}

export function isStandalonePwa() {
  if (typeof window === "undefined") return false;
  const standaloneNavigator = window.navigator as Navigator & {
    standalone?: boolean;
  };
  if (standaloneNavigator.standalone === true) return true;
  if (typeof window.matchMedia !== "function") return false;
  return window.matchMedia("(display-mode: standalone)").matches;
}

export function defaultPostLoginPath(
  mobile: boolean = isMobileViewport() || isStandalonePwa(),
): string {
  return mobile ? POST_LOGIN_MOBILE_PATH : POST_LOGIN_DESKTOP_PATH;
}
