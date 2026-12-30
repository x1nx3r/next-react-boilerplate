import { redirect } from "next/navigation";
import { getLocale, getTranslations } from "next-intl/server";
import { PageHeader } from "@/components/common/page-header";
import {
  AuditEventRow,
  type AuditEventView,
} from "@/components/identity/audit-event-row";
import {
  AuditFilters,
  type AuditFilterValues,
} from "@/components/identity/audit-filters";
import { Alert, AlertDescription } from "@/components/ui/alert";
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
  EmptyDescription,
  EmptyHeader,
  EmptyTitle,
} from "@/components/ui/empty";
import {
  Table,
  TableBody,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { listAuditEvents } from "@/lib/audit/queries";
import { requireActor } from "@/lib/identity/actor";
import { can } from "@/lib/identity/authorize";
import { listIdentityUserOptions } from "@/lib/identity/queries";
import { APP_TIME_ZONE } from "@/lib/platform/datetime";
import {
  encodeCursorHistory,
  parseAuditSearchParams,
  popCursorHistory,
  pushCursorHistory,
} from "@/lib/identity/schemas";

type SearchParams = Record<string, string | string[] | undefined>;

function firstParam(value: string | string[] | undefined): string {
  if (Array.isArray(value)) return (value[0] ?? "").trim();
  return (value ?? "").trim();
}

export default async function AuditPage({
  searchParams,
}: {
  searchParams: Promise<SearchParams>;
}) {
  const [actor, params] = await Promise.all([requireActor(), searchParams]);
  if (!can(actor, "hris.audit.read")) {
    redirect("/403");
  }
  const query = parseAuditSearchParams(params);
  const eventFilters = {
    ...(query.actorUserId ? { actorUserId: query.actorUserId } : {}),
    ...(query.action ? { action: query.action } : {}),
    ...(query.entityType ? { entityType: query.entityType } : {}),
    ...(query.entityId ? { entityId: query.entityId } : {}),
    ...(query.from ? { from: query.from } : {}),
    ...(query.to ? { to: query.to } : {}),
    ...(query.cursor ? { cursor: query.cursor } : {}),
    limit: 50,
  };
  const canReadUsers = can(actor, "hris.identity.user.read");
  const [users, t, tCommon, locale] = await Promise.all([
    canReadUsers ? listIdentityUserOptions(actor) : Promise.resolve([]),
    getTranslations("audit"),
    getTranslations("common"),
    getLocale(),
  ]);
  let result: Awaited<ReturnType<typeof listAuditEvents>>;
  let invalidCursor = false;
  try {
    result = await listAuditEvents(actor, eventFilters);
  } catch (error) {
    if (!query.cursor) throw error;
    invalidCursor = true;
    result = await listAuditEvents(actor, {
      ...eventFilters,
      cursor: undefined,
    });
  }
  const userLabels = new Map(
    users.map((user) => [user.id, `${user.name} · ${user.email}`]),
  );
  const dateFormatter = new Intl.DateTimeFormat(
    locale === "id" ? "id-ID" : "en-US",
    { dateStyle: "medium", timeStyle: "medium", timeZone: APP_TIME_ZONE },
  );
  const rawFrom = firstParam(params.from);
  const rawTo = firstParam(params.to);
  function hrefFor(cursor: string | null, history: string[]) {
    const search = new URLSearchParams();
    if (query.actorUserId) search.set("actorUserId", query.actorUserId);
    if (query.action) search.set("action", query.action);
    if (query.entityType) search.set("entityType", query.entityType);
    if (query.entityId) search.set("entityId", query.entityId);
    if (rawFrom) search.set("from", rawFrom);
    if (rawTo) search.set("to", rawTo);
    if (cursor) search.set("cursor", cursor);
    const encoded = encodeCursorHistory(history);
    if (encoded) search.set("history", encoded);
    const qs = search.toString();
    return qs ? `/admin/audit?${qs}` : "/admin/audit";
  }
  const effectiveHistory = invalidCursor ? [] : query.history;
  const effectiveCursor = invalidCursor ? null : query.cursor;
  const nextHref = result.nextCursor
    ? hrefFor(
        result.nextCursor,
        pushCursorHistory(effectiveHistory, effectiveCursor),
      )
    : null;
  const previous = popCursorHistory(effectiveHistory);
  const previousHref =
    effectiveHistory.length > 0
      ? hrefFor(previous.cursor, previous.history)
      : null;
  const currentPage = effectiveHistory.length + 1;
  const currentHref = hrefFor(effectiveCursor, effectiveHistory);
  const events: AuditEventView[] = result.data.map((event) => ({
    id: event.id,
    occurredAt: event.occurredAt.toISOString(),
    occurredAtLabel: dateFormatter.format(event.occurredAt),
    actorLabel: event.actorUserId
      ? (userLabels.get(event.actorUserId) ?? "—")
      : "—",
    action: event.action,
    entityType: event.entityType,
    reason: event.reason,
    ip: event.ip,
    sensitive: event.sensitive,
    before: event.before,
    after: event.after,
  }));
  const initialFilters: AuditFilterValues = {
    actorUserId: query.actorUserId,
    action: query.action,
    entityType: query.entityType,
    entityId: query.entityId,
    from: rawFrom,
    to: rawTo,
  };
  return (
    <div className="flex flex-col gap-6">
      <PageHeader title={t("title")} description={t("description")} />
      <p className="text-sm text-muted-foreground">{t("readOnly")}</p>
      <AuditFilters
        initial={initialFilters}
        users={users.map((user) => ({
          id: user.id,
          name: user.name,
          email: user.email,
        }))}
      />
      {invalidCursor ? (
        <Alert>
          <AlertDescription>{t("invalidCursor")}</AlertDescription>
        </Alert>
      ) : null}
      {events.length === 0 ? (
        <Empty className="border border-dashed">
          <EmptyHeader>
            <EmptyTitle>{t("empty")}</EmptyTitle>
            <EmptyDescription>{t("emptyHelper")}</EmptyDescription>
          </EmptyHeader>
        </Empty>
      ) : (
        <>
          <div className="overflow-x-auto rounded-lg border">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>{t("columns.occurredAt")}</TableHead>
                  <TableHead>{t("columns.actor")}</TableHead>
                  <TableHead>{t("columns.action")}</TableHead>
                  <TableHead>{t("columns.entity")}</TableHead>
                  <TableHead className="text-right">
                    {t("columns.details")}
                  </TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {events.map((event) => (
                  <AuditEventRow key={event.id} event={event} />
                ))}
              </TableBody>
            </Table>
          </div>
          <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            <p className="text-sm text-muted-foreground">
              {t("showing", { count: events.length })}
            </p>
            <Pagination className="mx-0 w-auto justify-start sm:justify-end">
              <PaginationContent>
                <PaginationItem>
                  <PaginationPrevious
                    href={previousHref ?? undefined}
                    text={tCommon("previous")}
                    variant="outline"
                    size="sm"
                  />
                </PaginationItem>
                <PaginationItem>
                  <PaginationLink
                    href={currentHref}
                    isActive
                    aria-label={tCommon("pageNumber", { page: currentPage })}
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
