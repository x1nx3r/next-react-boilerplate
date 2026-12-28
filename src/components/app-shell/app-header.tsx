import { getTranslations } from "next-intl/server";
import { NotificationBell } from "@/components/notifications/notification-bell";
import { formatUnreadBadge } from "@/components/notifications/helpers";
import { Separator } from "@/components/ui/separator";
import { SidebarTrigger } from "@/components/ui/sidebar";
import { Breadcrumbs } from "./breadcrumbs";
import { LocaleSwitcher } from "./locale-switcher";
import { ThemeToggle } from "./theme-toggle";

export async function AppHeader({
  unreadCount,
  permissions = [],
}: {
  unreadCount: number;
  permissions?: readonly string[];
}) {
  const t = await getTranslations("notifications.bell");
  const badge = formatUnreadBadge(unreadCount);
  const notificationLabel = badge
    ? t("unreadLabel", { count: badge })
    : t("label");
  return (
    <header className="sticky top-0 z-20 flex h-14 shrink-0 items-center gap-2 border-b bg-background/95 px-4 backdrop-blur supports-[backdrop-filter]:bg-background/80">
      <SidebarTrigger className="-ml-1" />
      <Separator
        orientation="vertical"
        className="mr-1 data-[orientation=vertical]:h-4"
      />
      <Breadcrumbs permissions={permissions} />
      <div className="ml-auto flex items-center gap-1">
        <NotificationBell unreadCount={unreadCount} label={notificationLabel} />
        <LocaleSwitcher />
        <ThemeToggle />
      </div>
    </header>
  );
}
