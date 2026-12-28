import {
  navGroups,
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
  ...navGroups.flatMap((group) =>
    group.items.map((item) => ({
      href: item.href,
      itemKey: item.titleKey,
      groupKey: group.titleKey,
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
