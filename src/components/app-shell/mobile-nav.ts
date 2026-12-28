export type MobileNavSection = "attendance" | "leave" | "work" | "me";

function normalizePath(pathname: string): string {
  return (pathname.split("?")[0] ?? "/").replace(/\/+$/, "") || "/";
}

function matchesPrefix(pathname: string, prefix: string): boolean {
  const path = normalizePath(pathname);
  return path === prefix || path.startsWith(`${prefix}/`);
}

/**
 * Returns the single bottom-nav section that owns the current pathname.
 * Attendance and Leave are checked before Me so nested routes such as
 * /me/attendance/corrections stay on their own tab.
 */
export function resolveMobileNavActive(
  pathname: string,
): MobileNavSection | null {
  if (matchesPrefix(pathname, "/me/attendance")) return "attendance";
  if (matchesPrefix(pathname, "/me/leave")) return "leave";
  if (
    matchesPrefix(pathname, "/approvals") ||
    matchesPrefix(pathname, "/notifications")
  ) {
    return "work";
  }
  if (matchesPrefix(pathname, "/me") || matchesPrefix(pathname, "/settings")) {
    return "me";
  }
  return null;
}
