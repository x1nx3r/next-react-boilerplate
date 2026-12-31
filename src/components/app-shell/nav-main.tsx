"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import type { Route } from "next";
import { useTranslations } from "next-intl";

import {
  SidebarGroup,
  SidebarGroupContent,
  SidebarGroupLabel,
  SidebarMenu,
  SidebarMenuButton,
  SidebarMenuItem,
} from "@/components/ui/sidebar";
import {
  activeNavHref,
  isModuleRoute,
  type NavItem,
  type NavTitleKey,
} from "@/config/navigation";

export function NavMain({
  items,
  labelKey,
}: {
  items: NavItem[];
  labelKey?: NavTitleKey;
}) {
  const pathname = usePathname();
  const t = useTranslations("nav");

  if (items.length === 0) return null;
  const currentHref = activeNavHref(pathname, items);
  const moduleRouteActive = isModuleRoute(pathname);

  return (
    <SidebarGroup>
      {labelKey ? <SidebarGroupLabel>{t(labelKey)}</SidebarGroupLabel> : null}
      <SidebarGroupContent>
        <SidebarMenu>
          {items.map((item) => {
            const Icon = item.icon;
            const active =
              item.href === currentHref ||
              (item.href === "/modules" && moduleRouteActive);

            return (
              <SidebarMenuItem key={item.href}>
                <SidebarMenuButton
                  asChild
                  isActive={active}
                  tooltip={t(item.titleKey)}
                >
                  <Link
                    href={item.href as Route}
                    className="relative"
                    aria-current={active ? "page" : undefined}
                  >
                    {active ? (
                      <span
                        aria-hidden="true"
                        className="absolute top-1/2 left-0 h-4 w-0.5 -translate-y-1/2 rounded-full bg-sidebar-primary"
                      />
                    ) : null}
                    <Icon />
                    <span>{t(item.titleKey)}</span>
                  </Link>
                </SidebarMenuButton>
              </SidebarMenuItem>
            );
          })}
        </SidebarMenu>
      </SidebarGroupContent>
    </SidebarGroup>
  );
}
