import type { Route } from "next";
import { redirect } from "next/navigation";
import { getLocale, getTranslations } from "next-intl/server";
import { PageHeader } from "@/components/common/page-header";
import { DataTable } from "@/components/data-table/data-table";
import { TablePagination } from "@/components/data-table/table-pagination";
import {
  AuditEventRow,
  type AuditEventView,
} from "@/components/identity/audit-event-row";
import { Alert, AlertDescription } from "@/components/ui/alert";
import {
  listAuditEvents,
  type ListAuditEventsFilters,
} from "@/lib/audit/queries";
import { requireActor } from "@/lib/identity/actor";
import { can } from "@/lib/identity/authorize";
import { listIdentityUserOptions } from "@/lib/identity/queries";
import { parseAuditSearchParams } from "@/lib/identity/schemas";
import { APP_TIME_ZONE } from "@/lib/platform/datetime";
import type { DataTableColumn } from "@/lib/table/columns";
import {
  TABLE_PAGE_SIZE_DEFAULT_WIDE,
  buildCursorPagination,
  parseTablePageSize,
} from "@/lib/table/pagination";
import {
  getTableDateRangeFilter,
  getTableListFilter,
  getTableTextFilter,
  parseTableQuery,
  tableQueryParams,
  toSearchParams,
} from "@/lib/table/query";

type SearchParams = Record<string, string | string[] | undefined>;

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
  const pageSize = parseTablePageSize(
    params.pageSize,
    TABLE_PAGE_SIZE_DEFAULT_WIDE,
  );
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
  const effectiveHistory = invalidCursor ? [] : auditParams.history;
  const effectiveCursor = invalidCursor ? null : auditParams.cursor;
  const baseSearch = tableQueryParams(tableQuery);
  const { nextHref, previousHref, currentPage, currentHref } =
    buildCursorPagination({
      basePath: "/admin/audit",
      baseSearch,
      pageSize,
      defaultPageSize: TABLE_PAGE_SIZE_DEFAULT_WIDE,
      cursor: effectiveCursor,
      history: effectiveHistory,
      nextCursor: result.nextCursor,
    });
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
        rowNumberStart={(currentPage - 1) * pageSize + 1}
        emptyState={t("empty")}
        renderRow={(event, rowNumber) => (
          <AuditEventRow event={event} rowNumber={rowNumber} />
        )}
      />
      {events.length > 0 ? (
        <TablePagination
          pageSize={pageSize}
          defaultPageSize={TABLE_PAGE_SIZE_DEFAULT_WIDE}
          basePath="/admin/audit"
          baseSearch={baseSearch.toString()}
          currentPage={currentPage}
          currentHref={currentHref}
          previousHref={previousHref}
          nextHref={nextHref}
          previousLabel={tCommon("previous")}
          nextLabel={tCommon("next")}
          pageNumberLabel={tCommon("pageNumber", { page: currentPage })}
          ariaLabel={tCommon("pagination")}
        />
      ) : null}
    </div>
  );
}
