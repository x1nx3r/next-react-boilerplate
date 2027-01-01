import Link from "next/link";
import type { Route } from "next";
import { redirect } from "next/navigation";
import { getTranslations } from "next-intl/server";
import { PlusIcon } from "@x1nx3r/altics-react-icons";
import { PageHeader } from "@/components/common/page-header";
import { DataTable } from "@/components/data-table/data-table";
import { PageSizeSelector } from "@/components/data-table/page-size-selector";
import { MaskedValue } from "@/components/people/masked-value";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import {
  Empty,
  EmptyContent,
  EmptyDescription,
  EmptyHeader,
  EmptyTitle,
} from "@/components/ui/empty";
import {
  Pagination,
  PaginationContent,
  PaginationItem,
  PaginationLink,
  PaginationNext,
  PaginationPrevious,
} from "@/components/ui/pagination";
import { requireActor } from "@/lib/identity/actor";
import { can } from "@/lib/identity/authorize";
import {
  encodeCursorHistory,
  popCursorHistory,
  pushCursorHistory,
} from "@/lib/identity/schemas";
import { EMPLOYMENT_STATUS_VALUES } from "@/lib/people/employee-schemas";
import {
  listEmployees,
  type ListEmployeesFilter,
} from "@/lib/people/employee-queries";
import { DomainError } from "@/lib/platform/errors";
import {
  displayFieldValue,
  isMaskedField,
  parsePeopleSearchParams,
} from "@/lib/people/ui-helpers";
import { listDirectoryOrgUnits } from "@/lib/people/ui-queries";
import type { DataTableColumn } from "@/lib/table/columns";
import { parseTablePageSize } from "@/lib/table/pagination";
import {
  getTableListFilter,
  getTableTextFilter,
  hasActiveTableFilters,
  parseTableQuery,
  tableQueryParams,
  toSearchParams,
} from "@/lib/table/query";

type SearchParams = Record<string, string | string[] | undefined>;
const DEFAULT_PAGE_SIZE = 20;
type PeopleRow = Awaited<ReturnType<typeof listEmployees>>["data"][number];

function firstParam(value: string | string[] | undefined): string {
  if (Array.isArray(value)) return (value[0] ?? "").trim();
  return (value ?? "").trim();
}

function legacyPeopleRedirect(params: SearchParams): string | null {
  const orgUnitId = firstParam(params.orgUnitId);
  const status = firstParam(params.status);
  if (!orgUnitId && !status) return null;
  const search = toSearchParams(params);
  search.delete("orgUnitId");
  search.delete("status");
  if (orgUnitId && !search.has("f.orgUnit")) {
    search.set("f.orgUnit", orgUnitId);
  }
  if (status && !search.has("f.status")) {
    search.set("f.status", status);
  }
  const query = search.toString();
  return query ? `/people?${query}` : "/people";
}

function MaskedAwareValue({
  value,
  field,
  maskedFields,
}: {
  value: unknown;
  field: string;
  maskedFields?: string[];
}) {
  if (isMaskedField(maskedFields, field)) return <MaskedValue />;
  return <>{displayFieldValue(value, maskedFields, field)}</>;
}

export default async function PeoplePage({
  searchParams,
}: {
  searchParams: Promise<SearchParams>;
}) {
  const [actor, params] = await Promise.all([requireActor(), searchParams]);
  if (!can(actor, "hris.employee.read")) {
    redirect("/403");
  }
  const legacyRedirect = legacyPeopleRedirect(params);
  if (legacyRedirect) redirect(legacyRedirect as Route);

  const canCreate = can(actor, "hris.employee.create");
  const canViewAllColumns = can(actor, "hris.employee.update");
  const canFilterMaskedColumns = !canViewAllColumns;
  const [orgUnits, t, tStatuses, tCommon] = await Promise.all([
    listDirectoryOrgUnits(actor),
    getTranslations("people.directory"),
    getTranslations("people.statuses"),
    getTranslations("common"),
  ]);
  const orgUnitOptions = orgUnits.map((unit) => ({
    value: unit.id,
    label: `${unit.code} · ${unit.name}`,
  }));
  const statusOptions = EMPLOYMENT_STATUS_VALUES.map((value) => ({
    value,
    label: tStatuses(value),
  }));
  const orgUnitNames = new Map(orgUnits.map((unit) => [unit.id, unit.name]));
  const statusText = tStatuses as unknown as (key: string) => string;
  const columns: DataTableColumn<PeopleRow>[] = [
    {
      key: "employeeCode",
      header: t("columns.code"),
      type: "code",
      sortKey: "employeeCode",
      masked: canFilterMaskedColumns,
      render: (row) => (
        <MaskedAwareValue
          value={row.employeeCode}
          field="employeeCode"
          maskedFields={row.maskedFields}
        />
      ),
    },
    {
      key: "legalName",
      header: t("columns.name"),
      type: "text",
      sortKey: "legalName",
      masked: canFilterMaskedColumns,
      render: (row) => (
        <Link
          href={`/people/${row.employeeId}` as Route}
          className="font-medium underline-offset-4 hover:underline"
        >
          <MaskedAwareValue
            value={row.legalName}
            field="legalName"
            maskedFields={row.maskedFields}
          />
        </Link>
      ),
    },
    {
      key: "orgUnit",
      header: t("columns.orgUnit"),
      type: "reference",
      sortKey: "orgUnit",
      masked: canFilterMaskedColumns,
      filter:
        canFilterMaskedColumns || orgUnitOptions.length === 0
          ? false
          : { kind: "reference", options: orgUnitOptions },
      render: (row) =>
        isMaskedField(row.maskedFields, "orgUnitId") ? (
          <MaskedValue />
        ) : row.orgUnitId ? (
          (orgUnitNames.get(row.orgUnitId) ?? "—")
        ) : (
          "—"
        ),
    },
    {
      key: "position",
      header: t("columns.position"),
      type: "text",
      sortKey: "position",
      masked: canFilterMaskedColumns,
      render: (row) =>
        isMaskedField(row.maskedFields, "positionId") ||
        isMaskedField(row.maskedFields, "positionTitle") ? (
          <MaskedValue />
        ) : (
          displayFieldValue(
            row.positionTitle,
            row.maskedFields,
            "positionTitle",
          )
        ),
    },
    {
      key: "status",
      header: t("columns.status"),
      type: "enum",
      sortKey: "status",
      masked: canFilterMaskedColumns,
      filter: { kind: "enum", options: statusOptions },
      render: (row) =>
        isMaskedField(row.maskedFields, "status") ? (
          <MaskedValue />
        ) : row.status &&
          (EMPLOYMENT_STATUS_VALUES as readonly string[]).includes(
            row.status,
          ) ? (
          statusText(row.status)
        ) : (
          displayFieldValue(row.status, row.maskedFields, "status")
        ),
    },
  ];
  const tableQuery = parseTableQuery(params, columns);
  const legacyQuery = parsePeopleSearchParams(params);
  const pageSize = parseTablePageSize(params.pageSize, DEFAULT_PAGE_SIZE);
  const employeeCodeFilter = getTableTextFilter(tableQuery, "employeeCode");
  const nameFilter = getTableTextFilter(tableQuery, "legalName");
  const positionFilter = getTableTextFilter(tableQuery, "position");
  const orgUnitFilters = getTableListFilter(tableQuery, "orgUnit");
  const statusFilters = getTableListFilter(tableQuery, "status");
  const baseFilters: ListEmployeesFilter = {
    ...(legacyQuery.q ? { q: legacyQuery.q } : {}),
    ...(employeeCodeFilter ? { employeeCode: employeeCodeFilter } : {}),
    ...(nameFilter ? { name: nameFilter } : {}),
    ...(positionFilter ? { positionTitle: positionFilter } : {}),
    ...(orgUnitFilters.length > 0 ? { orgUnitIds: orgUnitFilters } : {}),
    ...(statusFilters.length > 0 ? { statuses: statusFilters } : {}),
    ...(tableQuery.sort
      ? { sort: `${tableQuery.sort.key}:${tableQuery.sort.direction}` }
      : {}),
    ...(legacyQuery.cursor ? { cursor: legacyQuery.cursor } : {}),
    limit: pageSize,
  };
  let result: Awaited<ReturnType<typeof listEmployees>>;
  let invalidCursor = legacyQuery.invalidCursor;
  try {
    result = await listEmployees(actor, baseFilters);
    if (!invalidCursor && legacyQuery.cursor && result.data.length === 0) {
      invalidCursor = true;
      result = await listEmployees(actor, {
        ...baseFilters,
        cursor: undefined,
      });
    }
  } catch (error) {
    if (
      error instanceof DomainError &&
      error.code === "VALIDATION_FAILED" &&
      legacyQuery.cursor &&
      error.fields?.cursor === "invalid_cursor"
    ) {
      invalidCursor = true;
      result = await listEmployees(actor, {
        ...baseFilters,
        cursor: undefined,
      });
    } else {
      throw error;
    }
  }
  const effectiveCursor = invalidCursor ? null : legacyQuery.cursor;
  const effectiveHistory = invalidCursor ? [] : legacyQuery.history;
  const searchBase = tableQueryParams(tableQuery);
  if (legacyQuery.q) searchBase.set("q", legacyQuery.q);
  if (pageSize !== DEFAULT_PAGE_SIZE) {
    searchBase.set("pageSize", String(pageSize));
  }
  function hrefFor(cursor: string | null, history: string[]) {
    const search = new URLSearchParams(searchBase);
    if (cursor) search.set("cursor", cursor);
    const encoded = encodeCursorHistory(history);
    if (encoded) search.set("history", encoded);
    const query = search.toString();
    return query ? `/people?${query}` : "/people";
  }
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
  const rows = result.data;
  const hasMaskedFields = rows.some(
    (row) => (row.maskedFields?.length ?? 0) > 0,
  );
  const hasQueryControl =
    hasActiveTableFilters(tableQuery) || Boolean(legacyQuery.q);
  const showSourceEmpty =
    rows.length === 0 &&
    !hasQueryControl &&
    !legacyQuery.cursor &&
    effectiveHistory.length === 0;
  return (
    <div className="flex flex-col gap-6">
      <PageHeader
        title={t("title")}
        description={t("description")}
        actions={
          canCreate ? (
            <Button asChild size="sm">
              <Link href={"/people/new" as Route}>
                <PlusIcon />
                {t("newEmployee")}
              </Link>
            </Button>
          ) : null
        }
      />
      {hasMaskedFields ? (
        <p className="text-sm text-muted-foreground">{t("maskedHint")}</p>
      ) : null}
      {invalidCursor ? (
        <Alert>
          <AlertDescription>{t("invalidCursor")}</AlertDescription>
        </Alert>
      ) : null}
      {showSourceEmpty ? (
        <Empty className="border border-dashed">
          <EmptyHeader>
            <EmptyTitle>{t("empty")}</EmptyTitle>
            <EmptyDescription>{t("emptyHelper")}</EmptyDescription>
          </EmptyHeader>
          {canCreate ? (
            <EmptyContent>
              <Button asChild size="sm">
                <Link href={"/people/new" as Route}>
                  <PlusIcon />
                  {t("newEmployee")}
                </Link>
              </Button>
            </EmptyContent>
          ) : null}
        </Empty>
      ) : (
        <>
          <DataTable
            columns={columns}
            rows={rows}
            rowKey={(row) => row.employeeId}
            rowHref={(row) => `/people/${row.employeeId}`}
            query={tableQuery}
            label={t("title")}
            resultCount={rows.length}
            emptyState={t("empty")}
            quickSearch={{
              param: "q",
              value: legacyQuery.q,
              label: t("searchLabel"),
              placeholder: t("searchPlaceholder"),
            }}
          />
          <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            <PageSizeSelector
              pageSize={pageSize}
              defaultPageSize={DEFAULT_PAGE_SIZE}
              basePath="/people"
              baseSearch={searchBase.toString()}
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
        </>
      )}
    </div>
  );
}
