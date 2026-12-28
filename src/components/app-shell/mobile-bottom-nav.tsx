"use client";

import Link from "next/link";
import type { Route } from "next";
import { usePathname } from "next/navigation";
import {
  AlarmClockCheckIcon,
  Briefcase01Icon,
  CalendarIcon,
  UserCircleIcon,
} from "@x1nx3r/altics-react-icons";
import { useTranslations } from "next-intl";
import { cn } from "cn";

import { formatUnreadBadge } from "@/components/notifications/helpers";
import { resolveMobileNavActive, type MobileNavSection } from "./mobile-nav";

type MobileNavTab = {
  section: MobileNavSection;
  href: Route;
  labelKey: "attendance" | "leave" | "work" | "me";
  icon: typeof AlarmClockCheckIcon;
};

export function MobileBottomNav({
  canAttendance,
  canLeave,
  workHref,
  unreadCount,
}: {
  canAttendance: boolean;
  canLeave: boolean;
  workHref: "/approvals" | "/notifications";
  unreadCount: number;
}) {
  const pathname = usePathname();
  const t = useTranslations("nav.mobile");
  const tBell = useTranslations("notifications.bell");
  const activeSection = resolveMobileNavActive(pathname);
  const badge = formatUnreadBadge(unreadCount);

  const tabs: MobileNavTab[] = [];
  if (canAttendance) {
    tabs.push({
      section: "attendance",
      href: "/me/attendance" as Route,
      labelKey: "attendance",
      icon: AlarmClockCheckIcon,
    });
  }
  if (canLeave) {
    tabs.push({
      section: "leave",
      href: "/me/leave" as Route,
      labelKey: "leave",
      icon: CalendarIcon,
    });
  }
  tabs.push({
    section: "work",
    href: workHref as Route,
    labelKey: "work",
    icon: Briefcase01Icon,
  });
  tabs.push({
    section: "me",
    href: "/me" as Route,
    labelKey: "me",
    icon: UserCircleIcon,
  });

  return (
    <nav
      aria-label={t("label")}
      className="fixed inset-x-0 bottom-0 z-30 border-t border-border bg-background/95 pb-[env(safe-area-inset-bottom)] backdrop-blur supports-[backdrop-filter]:bg-background/85 md:hidden"
    >
      <ul className="flex items-stretch">
        {tabs.map((tab) => {
          const Icon = tab.icon;
          const active = activeSection === tab.section;
          const showBadge = tab.section === "work" && badge !== null;

          return (
            <li key={tab.section} className="flex-1">
              <Link
                href={tab.href}
                aria-current={active ? "page" : undefined}
                className={cn(
                  "relative flex min-h-14 flex-col items-center justify-center gap-0.5 px-1 py-1.5 text-[11px] font-medium transition-colors outline-none focus-visible:bg-muted focus-visible:text-foreground focus-visible:ring-2 focus-visible:ring-ring/50 focus-visible:ring-inset",
                  active
                    ? "text-primary"
                    : "text-muted-foreground hover:text-foreground",
                )}
              >
                {active ? (
                  <span
                    aria-hidden="true"
                    className="absolute top-0 h-0.5 w-8 rounded-full bg-primary"
                  />
                ) : null}
                <span className="relative inline-flex items-center justify-center">
                  <Icon aria-hidden="true" className="size-5" />
                  {showBadge ? (
                    <span
                      aria-hidden="true"
                      className="absolute -top-1.5 -right-2.5 flex h-4 min-w-4 items-center justify-center rounded-full bg-primary px-1 text-[10px] leading-none font-semibold text-primary-foreground tabular-nums"
                    >
                      {badge}
                    </span>
                  ) : null}
                </span>
                <span>{t(tab.labelKey)}</span>
                {showBadge ? (
                  <span className="sr-only">
                    {tBell("unreadLabel", { count: badge })}
                  </span>
                ) : null}
              </Link>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}
