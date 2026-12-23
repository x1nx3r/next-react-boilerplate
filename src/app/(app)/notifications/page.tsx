import Link from "next/link";
import type { Route } from "next";
import { BellOff01Icon } from "@x1nx3r/altics-react-icons";
import { getLocale, getTranslations } from "next-intl/server";
import { cn } from "cn";
import { PageHeader } from "@/components/common/page-header";
import { MarkAllReadButton } from "@/components/notifications/mark-all-read-button";
import { MarkReadButton } from "@/components/notifications/mark-read-button";
import { parseUnreadOnlyParam } from "@/components/notifications/helpers";
import { getUnreadNotificationCount } from "@/components/notifications/queries";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Empty,
  EmptyContent,
  EmptyDescription,
  EmptyHeader,
  EmptyMedia,
  EmptyTitle,
} from "@/components/ui/empty";
import { requireActor } from "@/lib/identity/actor";
import { listNotifications } from "@/lib/notifications/queries";

type SearchParams = Record<string, string | string[] | undefined>;

const LIST_LIMIT = 50;

export default async function NotificationsPage({
  searchParams,
}: {
  searchParams: Promise<SearchParams>;
}) {
  const [actor, params] = await Promise.all([requireActor(), searchParams]);
  const unreadOnly = parseUnreadOnlyParam(params.unreadOnly);
  const [t, locale, unreadCount, result] = await Promise.all([
    getTranslations("notifications"),
    getLocale(),
    getUnreadNotificationCount(actor),
    listNotifications(actor, { unreadOnly, limit: LIST_LIMIT }),
  ]);
  const dateFormatter = new Intl.DateTimeFormat(
    locale === "id" ? "id-ID" : "en-US",
    { dateStyle: "medium", timeStyle: "short" },
  );
  const notifications = result.data;

  return (
    <div className="flex flex-col gap-6">
      <PageHeader
        title={t("title")}
        description={t("description")}
        actions={
          <>
            <div
              role="group"
              aria-label={t("filter.label")}
              className="flex items-center gap-1 rounded-full border border-border p-1"
            >
              <Button
                variant={unreadOnly ? "ghost" : "secondary"}
                size="sm"
                asChild
              >
                <Link
                  href={"/notifications" as Route}
                  aria-current={unreadOnly ? undefined : "page"}
                >
                  {t("filter.all")}
                </Link>
              </Button>
              <Button
                variant={unreadOnly ? "secondary" : "ghost"}
                size="sm"
                asChild
              >
                <Link
                  href={"/notifications?unreadOnly=1" as Route}
                  aria-current={unreadOnly ? "page" : undefined}
                >
                  {t("filter.unreadOnly")}
                </Link>
              </Button>
            </div>
            <MarkAllReadButton disabled={unreadCount === 0} />
          </>
        }
      />
      {notifications.length === 0 ? (
        <Empty className="border border-dashed">
          <EmptyHeader>
            <EmptyMedia variant="icon">
              <BellOff01Icon />
            </EmptyMedia>
            <EmptyTitle>
              {unreadOnly ? t("empty.unreadTitle") : t("empty.title")}
            </EmptyTitle>
            <EmptyDescription>
              {unreadOnly
                ? t("empty.unreadDescription")
                : t("empty.description")}
            </EmptyDescription>
          </EmptyHeader>
          <EmptyContent>
            <Button variant="outline" size="sm" asChild>
              <Link
                href={(unreadOnly ? "/notifications" : "/dashboard") as Route}
              >
                {unreadOnly ? t("filter.showAll") : t("empty.action")}
              </Link>
            </Button>
          </EmptyContent>
        </Empty>
      ) : (
        <ul className="flex flex-col divide-y divide-border overflow-hidden rounded-lg border border-border">
          {notifications.map((notification) => {
            const isUnread = notification.status === "SENT";
            const isRead = notification.status === "READ";
            const title = notification.subject?.trim() || t("untitled");
            const body = notification.body?.trim() || t("noBody");
            return (
              <li
                key={notification.id}
                className={cn(
                  "flex flex-col gap-3 p-4 sm:flex-row sm:items-start sm:justify-between",
                  isUnread && "border-l-2 border-l-primary bg-muted/40",
                )}
              >
                <div className="flex min-w-0 flex-col gap-1.5">
                  <div className="flex flex-wrap items-center gap-2">
                    <h2
                      className={cn(
                        "text-sm",
                        isUnread
                          ? "font-semibold text-foreground"
                          : "font-medium text-muted-foreground",
                      )}
                    >
                      {title}
                    </h2>
                    {isUnread ? <Badge>{t("unread")}</Badge> : null}
                    {isRead ? (
                      <Badge variant="secondary">{t("read")}</Badge>
                    ) : null}
                  </div>
                  <p className="text-sm leading-relaxed whitespace-pre-line text-muted-foreground">
                    {body}
                  </p>
                  <time
                    dateTime={notification.createdAt.toISOString()}
                    className="text-xs text-muted-foreground tabular-nums"
                  >
                    {dateFormatter.format(notification.createdAt)}
                  </time>
                </div>
                {isUnread ? (
                  <div className="shrink-0">
                    <MarkReadButton notificationId={notification.id} />
                  </div>
                ) : null}
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}
