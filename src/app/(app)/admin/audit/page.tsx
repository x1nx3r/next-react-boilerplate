import type { Route } from "next";
import { redirect } from "next/navigation";
import { getLocale, getTranslations } from "next-intl/server";
import { PageHeader } from "@/components/common/page-header";
import { DataTable } from "@/components/data-table/data-table";
import { PageSizeSelector } from "@/components/data-table/page-size-selector";
import {
  AuditEventRow,
  type AuditEventView,
} from "@/components/identity/audit-event-row";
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
  listAuditEvents,
  type ListAuditEventsFilters,
} from "@/lib/audit/queries";
import { requireActor } from "@/lib/identity/actor";
import { can } from "@/lib/identity/authorize";
import { listIdentityUserOptions } from "@/lib/identity/queries";
import {
  encodeCursorHistory,
  parseAuditSearchParams,
  popCursorHistory,
  pushCursorHistory,
} from "@/lib/identity/schemas";
import { APP_TIME_ZONE } from "@/lib/platform/datetime";
import type { DataTableColumn } from "@/lib/table/columns";
import { parseTablePageSize } from "@/lib/table/pagination";
import {
  getTableDateRangeFilter,
  getTableListFilter,
  getTableTextFilter,
  parseTableQuery,
  tableQueryParams,
  toSearchParams,
} from "@/lib/table/query";

type SearchParams = Record<string, string | string[] | undefined>;

const DEFAULT_PAGE_SIZE = 50;
const LEGACY_FILTER_KEYS = [
  "actorUserId",
  "action",
  "entityType",
  "entityId",
  "from",
  "to",
] as const;

function firstParam(value: string | string[] | undefined): string {
  if (Array.isArray(value)) return (value[0] ?? "").trim();
  return (value ?? "").trim();
}

function legacyAuditRedirect(params: SearchParams): string | null {
  const hasLegacy = LEGACY_FILTER_KEYS.some(
    (key) => firstParam(params[key]).length > 0,
  );
  if (!hasLegacy) return null;
  const search = toSearchParams(params);
  const actor = firstParam(params.actorUserId);
  const action = firstParam(params.action);
  const entityType = firstParam(params.entityType);
  const entityId = firstParam(params.entityId);
  const from = firstParam(params.from);
  const to = firstParam(params.to);
  for (const key of LEGACY_FILTER_KEYS) search.delete(key);
  if (actor && !search.has("f.actor")) search.set("f.actor", actor);
  if (action && !search.has("f.action")) search.set("f.action", action);
  const entity = entityId || entityType;
  if (entity && !search.has("f.entity")) search.set("f.entity", entity);
  const fromDate = /^\d{4}-\d{2}-\d{2}/.exec(from)?.[0];
  if (fromDate && !search.has("f.occurredAt.from")) {
    search.set("f.occurredAt.from", fromDate);
  }
  const toDate = /^\d{4}-\d{2}-\d{2}/.exec(to)?.[0];
  if (toDate && !search.has("f.occurredAt.to")) {
    search.set("f.occurredAt.to", toDate);
  }
  const query = search.toString();
  return query ? `/admin/audit?${query}` : "/admin/audit";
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
  const legacyRedirect = legacyAuditRedirect(params);
  if (legacyRedirect) redirect(legacyRedirect as Route);

  const auditParams = parseAuditSearchParams(params);
  const canReadUsers = can(actor, "hris.identity.user.read");
  const [users, t, tCommon, locale] = await Promise.all([
    canReadUsers ? listIdentityUserOptions(actor) : Promise.resolve([]),
    getTranslations("audit"),
    getTranslations("common"),
    getLocale(),
  ]);
  const actorOptions = users.map((user) => ({
    value: user.id,
    label: `${user.name} · ${user.email}`,
  }));
  const rawActorValues = (
    Array.isArray(params["f.actor"])
      ? params["f.actor"]
      : params["f.actor"] === undefined
        ? []
        : [params["f.actor"]]
  )
    .map((value) => value.trim())
    .filter((value) => /^[A-Za-z0-9_-]{1,64}$/.test(value));
  const actorOptionValues = new Set(actorOptions.map((option) => option.value));
  for (const value of rawActorValues) {
    if (!actorOptionValues.has(value)) {
      actorOptionValues.add(value);
      actorOptions.push({ value, label: value });
    }
  }
  const columns: DataTableColumn<AuditEventView>[] = [
    {
      key: "occurredAt",
      header: t("columns.occurredAt"),
      type: "datetime",
      sortKey: "occurredAt",
      filter: { kind: "date" },
      render: () => null,
    },
    {
      key: "actor",
      header: t("columns.actor"),
      type: "reference",
      sortKey: null,
      filter:
        actorOptions.length > 0
          ? { kind: "reference", options: actorOptions }
          : false,
      render: () => null,
    },
    {
      key: "action",
      header: t("columns.action"),
      type: "text",
      sortKey: null,
      render: () => null,
    },
    {
      key: "entity",
      header: t("columns.entity"),
      type: "text",
      sortKey: null,
      render: () => null,
    },
    {
      key: "details",
      header: t("columns.details"),
      type: "actions",
      sortKey: null,
      filter: false,
      align: "right",
      render: () => null,
    },
  ];
  const tableQuery = parseTableQuery(params, columns);
  const pageSize = parseTablePageSize(params.pageSize, DEFAULT_PAGE_SIZE);
  const occurredAt = getTableDateRangeFilter(tableQuery, "occurredAt");
  const actorIds = getTableListFilter(tableQuery, "actor");
  const actionSearch = getTableTextFilter(tableQuery, "action");
  const entitySearch = getTableTextFilter(tableQuery, "entity");
  const eventFilters: ListAuditEventsFilters = {
    ...(actorIds.length > 0 ? { actorUserIds: actorIds } : {}),
    ...(actionSearch ? { actionContains: actionSearch } : {}),
    ...(entitySearch ? { entityContains: entitySearch } : {}),
    ...(occurredAt?.from
      ? { from: new Date(`${occurredAt.from}T00:00:00.000Z`) }
      : {}),
    ...(occurredAt?.to
      ? { to: new Date(`${occurredAt.to}T23:59:59.999Z`) }
      : {}),
    ...(auditParams.cursor ? { cursor: auditParams.cursor } : {}),
    ...(tableQuery.sort
      ? { sort: `${tableQuery.sort.key}:${tableQuery.sort.direction}` }
      : {}),
    limit: pageSize,
  };
  let result: Awaited<ReturnType<typeof listAuditEvents>>;
  let invalidCursor = false;
  try {
    result = await listAuditEvents(actor, eventFilters);
  } catch (error) {
    if (!auditParams.cursor) throw error;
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
  const baseSearch = tableQueryParams(tableQuery);
  if (pageSize !== DEFAULT_PAGE_SIZE) {
    baseSearch.set("pageSize", String(pageSize));
  }
  function hrefFor(cursor: string | null, history: string[]) {
    const search = new URLSearchParams(baseSearch);
    if (cursor) search.set("cursor", cursor);
    const encoded = encodeCursorHistory(history);
    if (encoded) search.set("history", encoded);
    const qs = search.toString();
    return qs ? `/admin/audit?${qs}` : "/admin/audit";
  }
  const effectiveHistory = invalidCursor ? [] : auditParams.history;
  const effectiveCursor = invalidCursor ? null : auditParams.cursor;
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
    entityId: event.entityId,
    reason: event.reason,
    ip: event.ip,
    sensitive: event.sensitive,
    before: event.before,
    after: event.after,
  }));
  return (
    <div className="flex flex-col gap-6">
      <PageHeader title={t("title")} description={t("description")} />
      <p className="text-sm text-muted-foreground">{t("readOnly")}</p>
      {invalidCursor ? (
        <Alert>
          <AlertDescription>{t("invalidCursor")}</AlertDescription>
        </Alert>
      ) : null}
      <DataTable
        columns={columns}
        rows={events}
        rowKey={(event) => event.id}
        query={tableQuery}
        label={t("title")}
        resultCount={events.length}
        emptyState={t("empty")}
        renderRow={(event) => <AuditEventRow event={event} />}
      />
      {events.length > 0 ? (
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <PageSizeSelector
            pageSize={pageSize}
            defaultPageSize={DEFAULT_PAGE_SIZE}
            basePath="/admin/audit"
            baseSearch={baseSearch.toString()}
          />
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
      ) : null}
    </div>
  );
}
