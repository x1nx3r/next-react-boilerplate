import Link from "next/link";
import type { Route } from "next";
import { BellOff01Icon } from "@x1nx3r/altics-react-icons";
import { getLocale, getTranslations } from "next-intl/server";
import { PageHeader } from "@/components/common/page-header";
import { PageSizeSelector } from "@/components/data-table/page-size-selector";
import { MarkAllReadButton } from "@/components/notifications/mark-all-read-button";
import { NotificationFeed } from "@/components/notifications/notification-feed";
import {
  NOTIFICATIONS_PAGE_SIZE,
  buildNotificationsHref,
  firstSearchParam,
  parseCursorHistory,
  parseUnreadOnlyParam,
  popCursorHistory,
  pushCursorHistory,
} from "@/components/notifications/helpers";
import { getUnreadNotificationCount } from "@/components/notifications/queries";
import { Button } from "@/components/ui/button";
import {
  Pagination,
  PaginationContent,
  PaginationItem,
  PaginationLink,
  PaginationNext,
  PaginationPrevious,
} from "@/components/ui/pagination";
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
import { parseTablePageSize } from "@/lib/table/pagination";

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
  const nextHref = result.nextCursor
    ? buildNotificationsHref({
        unreadOnly,
        cursor: result.nextCursor,
        history: pushCursorHistory(history, rawCursor),
        pageSize,
      })
    : null;
  const previous = popCursorHistory(history);
  const previousHref =
    history.length > 0
      ? buildNotificationsHref({
          unreadOnly,
          cursor: previous.cursor,
          history: previous.history,
          pageSize,
        })
      : null;
  const currentPage = history.length + 1;
  const currentHref = buildNotificationsHref({
    unreadOnly,
    cursor: rawCursor,
    history,
    pageSize,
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
  const pageSizeBaseSearch = unreadOnly ? "unreadOnly=1" : "";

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
          <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            <div className="flex flex-wrap items-center gap-3">
              <p className="text-sm text-muted-foreground">
                {t("showing", { count: notifications.length })}
              </p>
              <PageSizeSelector
                pageSize={pageSize}
                defaultPageSize={NOTIFICATIONS_PAGE_SIZE}
                basePath="/notifications"
                baseSearch={pageSizeBaseSearch}
              />
            </div>
            <Pagination className="mx-0 w-auto justify-start sm:justify-end">
              <PaginationContent>
                <PaginationItem>
                  <PaginationPrevious
                    href={previousHref ?? undefined}
                    text={tCommon("previous")}
                    variant="outline"
                    size="sm"
                    className="h-11 min-w-11 sm:h-8 sm:min-w-0"
                  />
                </PaginationItem>
                <PaginationItem>
                  <PaginationLink
                    href={currentHref}
                    isActive
                    aria-label={tCommon("pageNumber", { page: currentPage })}
                    className="size-11 sm:size-9"
                  >
                    {currentPage}
                  </PaginationLink>
                </PaginationItem>
                <PaginationItem>
                  <PaginationNext
                    href={nextHref ?? undefined}
                    text={tCommon("next")}
                    variant="outline"
                    size="sm"
                    className="h-11 min-w-11 sm:h-8 sm:min-w-0"
                  />
                </PaginationItem>
              </PaginationContent>
            </Pagination>
          </div>
        </>
      )}
    </div>
  );
}
