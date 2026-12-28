import { getTranslations } from "next-intl/server";
import { NotificationBell } from "@/components/notifications/notification-bell";
import { formatUnreadBadge } from "@/components/notifications/helpers";
import { Separator } from "@/components/ui/separator";
import { SidebarTrigger } from "@/components/ui/sidebar";
import type { SessionUser } from "@/types/auth";
import { Breadcrumbs } from "./breadcrumbs";
import { LocaleSwitcher } from "./locale-switcher";
import { MobilePageTitle } from "./mobile-page-title";
import { MobileUserMenu } from "./mobile-user-menu";
import { ThemeToggle } from "./theme-toggle";

export async function AppHeader({
  user,
  unreadCount,
  permissions = [],
}: {
  user: SessionUser;
  unreadCount: number;
  permissions?: readonly string[];
}) {
  const t = await getTranslations("notifications.bell");
  const badge = formatUnreadBadge(unreadCount);
  const notificationLabel = badge
    ? t("unreadLabel", { count: badge })
    : t("label");
  return (
    <header className="sticky top-0 z-20 flex h-14 shrink-0 items-center gap-2 border-b bg-background/95 px-3 backdrop-blur supports-[backdrop-filter]:bg-background/80 md:px-4">
      <SidebarTrigger className="-ml-1" />
      <Separator
        orientation="vertical"
        className="mr-1 data-[orientation=vertical]:h-4"
      />
      <div className="hidden min-w-0 md:flex">
        <Breadcrumbs permissions={permissions} />
      </div>
      <MobilePageTitle />
      <div className="ml-auto flex items-center gap-1">
        <NotificationBell unreadCount={unreadCount} label={notificationLabel} />
        <div className="hidden items-center gap-1 md:flex">
          <LocaleSwitcher />
          <ThemeToggle />
        </div>
        <MobileUserMenu user={user} />
      </div>
    </header>
  );
}
