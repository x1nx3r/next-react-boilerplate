import type { ComponentType } from "react";
import {
  AlarmClockIcon,
  Bell01Icon,
  Briefcase01Icon,
  CalendarIcon,
  ClipboardCheckIcon,
  ReceiptIcon,
  Target03Icon,
} from "@x1nx3r/altics-react-icons";
import { cn } from "cn";
import { Badge } from "@/components/ui/badge";
import { APP_TIME_ZONE } from "@/lib/platform/datetime";
import { MarkReadButton } from "@/components/notifications/mark-read-button";
import { groupNotificationsByDay } from "@/components/notifications/helpers";

export type NotificationFeedItem = {
  id: string;
  status: string;
  templateCode: string | null;
  subject: string | null;
  body: string | null;
  createdAt: Date;
};

type IconComponent = ComponentType<{
  className?: string;
  "aria-hidden"?: boolean;
}>;

const ICON_RULES: Array<{ pattern: RegExp; icon: IconComponent }> = [
  { pattern: /^leave\./, icon: CalendarIcon },
  { pattern: /^attendance\./, icon: AlarmClockIcon },
  { pattern: /^(interview|application|offer)\./, icon: Briefcase01Icon },
  { pattern: /^onboarding\./, icon: ClipboardCheckIcon },
  { pattern: /^(performance|competency|development)\./, icon: Target03Icon },
  { pattern: /^payroll\./, icon: ReceiptIcon },
];

function notificationIcon(templateCode: string | null): IconComponent {
  if (!templateCode) return Bell01Icon;
  return (
    ICON_RULES.find((rule) => rule.pattern.test(templateCode))?.icon ??
    Bell01Icon
  );
}

export function NotificationFeed({
  notifications,
  locale,
  labels,
  timeZone = APP_TIME_ZONE,
}: {
  notifications: readonly NotificationFeedItem[];
  locale: string;
  labels: {
    title: string;
    unread: string;
    read: string;
    untitled: string;
    noBody: string;
  };
  timeZone?: string;
}) {
  const localeTag = locale === "id" ? "id-ID" : "en-US";
  const dayFormatter = new Intl.DateTimeFormat(localeTag, {
    dateStyle: "full",
    timeZone,
  });
  const timeFormatter = new Intl.DateTimeFormat(localeTag, {
    timeStyle: "short",
    timeZone,
  });
  const groups = groupNotificationsByDay(notifications, (date) =>
    dayFormatter.format(date),
  );

  return (
    <div className="flex flex-col gap-4 sm:gap-5">
      {groups.map((group) => (
        <section key={group.key} className="flex flex-col gap-2">
          <h2 className="px-1 text-xs font-medium tracking-wide text-muted-foreground uppercase">
            {group.label}
          </h2>
          <ul className="overflow-hidden rounded-xl border border-border/70 bg-card shadow-xs">
            {group.items.map((notification) => {
              const isUnread = notification.status === "SENT";
              const isRead = notification.status === "READ";
              const Icon = notificationIcon(notification.templateCode);
              const title = notification.subject?.trim() || labels.untitled;
              const body = notification.body?.trim() || labels.noBody;
              return (
                <li
                  key={notification.id}
                  className={cn(
                    "relative flex flex-col gap-3 border-b border-border/60 p-3.5 last:border-b-0 sm:flex-row sm:items-center sm:gap-4 sm:p-4",
                    isUnread && "bg-primary/[0.035]",
                  )}
                >
                  {isUnread ? (
                    <span
                      aria-hidden="true"
                      className="absolute top-3.5 bottom-3.5 left-0 w-0.5 rounded-r-full bg-primary sm:top-4 sm:bottom-4"
                    />
                  ) : null}
                  <div className="flex min-w-0 flex-1 gap-3 sm:gap-4">
                    <span
                      className={cn(
                        "mt-0.5 flex size-9 shrink-0 items-center justify-center rounded-full border",
                        isUnread
                          ? "border-primary/25 bg-primary/10 text-primary"
                          : "border-border bg-muted/60 text-muted-foreground",
                      )}
                    >
                      <Icon aria-hidden className="size-4" />
                    </span>
                    <div className="flex min-w-0 flex-1 flex-col gap-1.5">
                      <div className="flex flex-wrap items-start justify-between gap-x-3 gap-y-1">
                        <div className="flex min-w-0 flex-wrap items-center gap-2">
                          <p
                            className={cn(
                              "text-sm break-words",
                              isUnread
                                ? "font-semibold text-foreground"
                                : "font-medium text-muted-foreground",
                            )}
                          >
                            {title}
                          </p>
                          {isUnread ? (
                            <Badge>{labels.unread}</Badge>
                          ) : isRead ? (
                            <Badge variant="secondary">{labels.read}</Badge>
                          ) : null}
                        </div>
                        <time
                          dateTime={notification.createdAt.toISOString()}
                          className="shrink-0 text-xs text-muted-foreground tabular-nums"
                        >
                          {timeFormatter.format(notification.createdAt)}
                        </time>
                      </div>
                      <p className="max-w-3xl text-sm leading-relaxed break-words whitespace-pre-line text-muted-foreground">
                        {body}
                      </p>
                    </div>
                  </div>
                  {isUnread ? (
                    <div className="pl-12 sm:shrink-0 sm:self-center sm:pl-0">
                      <MarkReadButton
                        notificationId={notification.id}
                        className="h-11 w-full sm:h-8 sm:w-auto"
                      />
                    </div>
                  ) : null}
                </li>
              );
            })}
          </ul>
        </section>
      ))}
    </div>
  );
}
