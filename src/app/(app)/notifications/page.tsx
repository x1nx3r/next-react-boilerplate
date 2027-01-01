import Link from "next/link";
import type { Route } from "next";
import { BellOff01Icon } from "@x1nx3r/altics-react-icons";
import { getLocale, getTranslations } from "next-intl/server";
import { PageHeader } from "@/components/common/page-header";
import { TablePagination } from "@/components/data-table/table-pagination";
import { MarkAllReadButton } from "@/components/notifications/mark-all-read-button";
import { NotificationFeed } from "@/components/notifications/notification-feed";
import {
  NOTIFICATIONS_PAGE_SIZE,
  buildNotificationsHref,
  firstSearchParam,
  parseUnreadOnlyParam,
} from "@/components/notifications/helpers";
import { getUnreadNotificationCount } from "@/components/notifications/queries";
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
import {
  buildCursorPagination,
  parseCursorHistory,
  parseTablePageSize,
} from "@/lib/table/pagination";

type SearchParams = Record<string, string | string[] | undefined>;

export default async function NotificationsPage({
  searchParams,
}: {
  searchParams: Promise<SearchParams>;
}) {
  const [actor, params] = await Promise.all([requireActor(), searchParams]);
  const unreadOnly = parseUnreadOnlyParam(params.unreadOnly);
  const pageSize = parseTablePageSize(params.pageSize, NOTIFICATIONS_PAGE_SIZE);
  const rawCursor = firstSearchParam(params.cursor).slice(0, 200) || null;
  const history = parseCursorHistory(firstSearchParam(params.history));
  const [t, tCommon, locale, unreadCount, result] = await Promise.all([
    getTranslations("notifications"),
    getTranslations("common"),
    getLocale(),
    getUnreadNotificationCount(actor),
    listNotifications(actor, {
      unreadOnly,
      limit: pageSize,
      cursor: rawCursor ?? undefined,
    }),
  ]);
  const notifications = result.data;
  const pageSizeBaseSearch = unreadOnly ? "unreadOnly=1" : "";
  const { nextHref, previousHref, currentPage, currentHref } =
    buildCursorPagination({
      basePath: "/notifications",
      baseSearch: pageSizeBaseSearch,
      pageSize,
      defaultPageSize: NOTIFICATIONS_PAGE_SIZE,
      cursor: rawCursor,
      history,
      nextCursor: result.nextCursor,
    });
  const allHref = buildNotificationsHref({
    unreadOnly: false,
    cursor: null,
    history: [],
    pageSize,
  });
  const unreadHref = buildNotificationsHref({
    unreadOnly: true,
    cursor: null,
    history: [],
    pageSize,
  });

  return (
    <div className="flex flex-col gap-6">
      <PageHeader
        title={t("title")}
        description={t("description")}
        hideIntroOnMobile
        actions={
          <div className="flex w-full flex-col gap-2 sm:w-auto sm:flex-row sm:items-center">
            <div
              role="group"
              aria-label={t("filter.label")}
              className="grid w-full grid-cols-2 gap-1 rounded-full border border-border p-1 sm:flex sm:w-auto sm:items-center"
            >
              <Button
                variant={unreadOnly ? "ghost" : "secondary"}
                size="sm"
                asChild
                className="h-11 w-full sm:h-8 sm:w-auto"
              >
                <Link
                  href={allHref as Route}
                  aria-current={unreadOnly ? undefined : "page"}
                >
                  {t("filter.all")}
                </Link>
              </Button>
              <Button
                variant={unreadOnly ? "secondary" : "ghost"}
                size="sm"
                asChild
                className="h-11 w-full sm:h-8 sm:w-auto"
              >
                <Link
                  href={unreadHref as Route}
                  aria-current={unreadOnly ? "page" : undefined}
                >
                  {t("filter.unreadOnly")}
                </Link>
              </Button>
            </div>
            <MarkAllReadButton
              disabled={unreadCount === 0}
              className="h-11 w-full sm:h-8 sm:w-auto"
            />
          </div>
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
              <Link href={(unreadOnly ? allHref : "/dashboard") as Route}>
                {unreadOnly ? t("filter.showAll") : t("empty.action")}
              </Link>
            </Button>
          </EmptyContent>
        </Empty>
      ) : (
        <>
          <NotificationFeed
            notifications={notifications}
            locale={locale}
            labels={{
              title: t("title"),
              unread: t("unread"),
              read: t("read"),
              untitled: t("untitled"),
              noBody: t("noBody"),
            }}
          />
          <TablePagination
            pageSize={pageSize}
            defaultPageSize={NOTIFICATIONS_PAGE_SIZE}
            basePath="/notifications"
            baseSearch={pageSizeBaseSearch}
            currentPage={currentPage}
            currentHref={currentHref}
            previousHref={previousHref}
            nextHref={nextHref}
            previousLabel={tCommon("previous")}
            nextLabel={tCommon("next")}
            pageNumberLabel={tCommon("pageNumber", { page: currentPage })}
            ariaLabel={tCommon("pagination")}
            summary={t("showing", { count: notifications.length })}
            touchTarget
          />
        </>
      )}
    </div>
  );
}
