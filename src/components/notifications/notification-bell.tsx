import Link from "next/link";
import type { Route } from "next";
import { Bell01Icon } from "@x1nx3r/altics-react-icons";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { formatUnreadBadge } from "./helpers";

export function NotificationBell({
  unreadCount,
  label,
}: {
  unreadCount: number;
  label: string;
}) {
  const badge = formatUnreadBadge(unreadCount);
  return (
    <Button variant="ghost" size="icon" asChild>
      <Link
        href={"/notifications" as Route}
        aria-label={label}
        title={label}
        className="relative"
      >
        <Bell01Icon />
        {badge ? (
          <Badge
            aria-hidden="true"
            className="absolute -top-1 -right-1 h-4 min-w-4 rounded-full px-1 text-[10px] leading-none tabular-nums"
          >
            {badge}
          </Badge>
        ) : null}
      </Link>
    </Button>
  );
}
