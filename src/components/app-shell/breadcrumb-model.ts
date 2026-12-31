import {
  filterNavItems,
  findModuleBySlug,
  moduleDefinitions,
  moduleHubHref,
  settingsNavItems,
  type NavTitleKey,
} from "@/config/navigation";

export type BreadcrumbModel = {
  groupKey: NavTitleKey | null;
  itemKey: NavTitleKey;
  href: string;
  exact: boolean;
};

type RouteCandidate = {
  href: string;
  itemKey: NavTitleKey;
  groupKey: NavTitleKey;
};

const ROUTE_CANDIDATES: RouteCandidate[] = [
  ...moduleDefinitions.flatMap((moduleDef) =>
    moduleDef.items.map((item) => ({
      href: item.href,
      itemKey: item.titleKey,
      groupKey: moduleDef.titleKey,
    })),
  ),
  ...settingsNavItems.map((item) => ({
    href: item.href,
    itemKey: item.titleKey,
    groupKey: "settings" as const,
  })),
].sort((left, right) => right.href.length - left.href.length);

/**
 * Resolves the breadcrumb group and page labels from the shared navigation
 * registry so non-admin modules do not collapse to the dashboard label.
 */
export function resolveBreadcrumbModel(pathname: string): BreadcrumbModel {
  const path = (pathname.split("?")[0] ?? "/").replace(/\/+$/, "") || "/";
  if (path === "/dashboard") {
    return {
      groupKey: null,
      itemKey: "dashboard",
      href: "/dashboard",
      exact: true,
    };
  }
  if (path === "/me") {
    return {
      groupKey: null,
      itemKey: "me",
      href: "/me",
      exact: true,
    };
  }
  if (path === "/modules") {
    return {
      groupKey: null,
      itemKey: "modules",
      href: "/modules",
      exact: true,
    };
  }
  if (path.startsWith("/modules/")) {
    const moduleDef = findModuleBySlug(path.slice("/modules/".length));
    if (moduleDef && !moduleDef.hidden) {
      return {
        groupKey: null,
        itemKey: moduleDef.titleKey,
        href: moduleHubHref(moduleDef),
        exact: true,
      };
    }
  }
  if (path === "/me/attendance/history") {
    return {
      groupKey: "myWorkspace",
      itemKey: "attendanceHistory",
      href: "/me/attendance/history",
      exact: true,
    };
  }
  const match = ROUTE_CANDIDATES.find(
    (candidate) =>
      path === candidate.href || path.startsWith(`${candidate.href}/`),
  );
  if (!match) {
    return {
      groupKey: null,
      itemKey: "dashboard",
      href: "/dashboard",
      exact: true,
    };
  }
  return {
    groupKey:
      match.groupKey === match.itemKey || match.groupKey === "home"
        ? null
        : match.groupKey,
    itemKey: match.itemKey,
    href: match.href,
    exact: path === match.href,
  };
}

/**
 * Resolves the parent group crumb to the first navigation item the current
 * actor can actually open, so clicking the group never lands on a 403 page.
 */
export function resolveBreadcrumbGroupHref(
  groupKey: NavTitleKey,
  permissions: readonly string[],
): string | null {
  if (groupKey === "settings") return "/settings/password";
  const moduleDef = moduleDefinitions.find(
    (entry) => entry.titleKey === groupKey,
  );
  if (!moduleDef || moduleDef.hidden) return null;
  const visibleItems = filterNavItems(moduleDef.items, {
    permissions: [...permissions],
  });
  return visibleItems.length > 0 ? moduleHubHref(moduleDef) : null;
}
