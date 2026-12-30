import Link from "next/link";
import type { Route } from "next";
import { redirect } from "next/navigation";
import { getTranslations } from "next-intl/server";
import { PlusIcon } from "@x1nx3r/altics-react-icons";
import { ClickableTableRow } from "@/components/common/clickable-table-row";
import { PageHeader } from "@/components/common/page-header";
import { DirectoryFilters } from "@/components/people/directory-filters";
import { MaskedValue } from "@/components/people/masked-value";
import { Alert, AlertDescription } from "@/components/ui/alert";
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
  EmptyTitle,
} from "@/components/ui/empty";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { requireActor } from "@/lib/identity/actor";
import { can } from "@/lib/identity/authorize";
import { popCursorHistory, pushCursorHistory } from "@/lib/identity/schemas";
import { EMPLOYMENT_STATUS_VALUES } from "@/lib/people/employee-schemas";
import { listEmployees } from "@/lib/people/employee-queries";
import { DomainError } from "@/lib/platform/errors";
import {
  buildPeopleHref,
  displayFieldValue,
  isMaskedField,
  parsePeopleSearchParams,
} from "@/lib/people/ui-helpers";
import { listDirectoryOrgUnits } from "@/lib/people/ui-queries";

type SearchParams = Record<string, string | string[] | undefined>;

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
  const query = parsePeopleSearchParams(params);
  const canCreate = can(actor, "hris.employee.create");
  const filters = {
    ...(query.q ? { q: query.q } : {}),
    ...(query.orgUnitId ? { orgUnitId: query.orgUnitId } : {}),
    ...(query.status ? { status: query.status } : {}),
    ...(query.cursor ? { cursor: query.cursor } : {}),
    limit: 20,
  };
  const [orgUnits, t, tStatuses, tCommon] = await Promise.all([
    listDirectoryOrgUnits(actor),
    getTranslations("people.directory"),
    getTranslations("people.statuses"),
    getTranslations("common"),
  ]);
  let result: Awaited<ReturnType<typeof listEmployees>>;
  let invalidCursor = query.invalidCursor;
  try {
    result = await listEmployees(actor, filters);
    if (!invalidCursor && query.cursor && result.data.length === 0) {
      invalidCursor = true;
      result = await listEmployees(actor, { ...filters, cursor: undefined });
    }
  } catch (error) {
    if (
      error instanceof DomainError &&
      error.code === "VALIDATION_FAILED" &&
      query.cursor &&
      error.fields?.cursor === "invalid_cursor"
    ) {
      invalidCursor = true;
      result = await listEmployees(actor, { ...filters, cursor: undefined });
    } else {
      throw error;
    }
  }
  const orgUnitNames = new Map(orgUnits.map((unit) => [unit.id, unit.name]));
  const effectiveCursor = invalidCursor ? null : query.cursor;
  const effectiveHistory = invalidCursor ? [] : query.history;
  const nextHref = result.nextCursor
    ? buildPeopleHref({
        q: query.q,
        orgUnitId: query.orgUnitId,
        status: query.status,
        cursor: result.nextCursor,
        history: pushCursorHistory(effectiveHistory, effectiveCursor),
      })
    : null;
  const previous = popCursorHistory(effectiveHistory);
  const previousHref =
    effectiveHistory.length > 0
      ? buildPeopleHref({
          q: query.q,
          orgUnitId: query.orgUnitId,
          status: query.status,
          cursor: previous.cursor,
          history: previous.history,
        })
      : null;
  const currentPage = effectiveHistory.length + 1;
  const currentHref = buildPeopleHref({
    q: query.q,
    orgUnitId: query.orgUnitId,
    status: query.status,
    cursor: effectiveCursor,
    history: effectiveHistory,
  });
  const statusText = tStatuses as unknown as (key: string) => string;
  const rows = result.data;
  const hasMaskedFields = rows.some(
    (row) => (row.maskedFields?.length ?? 0) > 0,
  );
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
      <DirectoryFilters
        initial={{
          q: query.q,
          orgUnitId: query.orgUnitId,
          status: query.status,
        }}
        orgUnits={orgUnits}
      />
      {hasMaskedFields ? (
        <p className="text-sm text-muted-foreground">{t("maskedHint")}</p>
      ) : null}
      {invalidCursor ? (
        <Alert>
          <AlertDescription>{t("invalidCursor")}</AlertDescription>
        </Alert>
      ) : null}
      {rows.length === 0 ? (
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
          <div className="overflow-x-auto rounded-lg border">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>{t("columns.code")}</TableHead>
                  <TableHead>{t("columns.name")}</TableHead>
                  <TableHead>{t("columns.orgUnit")}</TableHead>
                  <TableHead>{t("columns.position")}</TableHead>
                  <TableHead>{t("columns.status")}</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {rows.map((row) => (
                  <ClickableTableRow
                    key={row.employeeId}
                    href={`/people/${row.employeeId}`}
                  >
                    <TableCell>
                      <MaskedAwareValue
                        value={row.employeeCode}
                        field="employeeCode"
                        maskedFields={row.maskedFields}
                      />
                    </TableCell>
                    <TableCell className="font-medium">
                      <Link
                        href={`/people/${row.employeeId}` as Route}
                        className="underline-offset-4 hover:underline"
                      >
                        <MaskedAwareValue
                          value={row.legalName}
                          field="legalName"
                          maskedFields={row.maskedFields}
                        />
                      </Link>
                    </TableCell>
                    <TableCell>
                      {isMaskedField(row.maskedFields, "orgUnitId") ? (
                        <MaskedValue />
                      ) : row.orgUnitId ? (
                        (orgUnitNames.get(row.orgUnitId) ?? "—")
                      ) : (
                        "—"
                      )}
                    </TableCell>
                    <TableCell>
                      {isMaskedField(row.maskedFields, "positionId") ||
                      isMaskedField(row.maskedFields, "positionTitle") ? (
                        <MaskedValue />
                      ) : (
                        displayFieldValue(
                          row.positionTitle,
                          row.maskedFields,
                          "positionTitle",
                        )
                      )}
                    </TableCell>
                    <TableCell>
                      {isMaskedField(row.maskedFields, "status") ? (
                        <MaskedValue />
                      ) : row.status &&
                        (
                          EMPLOYMENT_STATUS_VALUES as readonly string[]
                        ).includes(row.status) ? (
                        statusText(row.status)
                      ) : (
                        displayFieldValue(
                          row.status,
                          row.maskedFields,
                          "status",
                        )
                      )}
                    </TableCell>
                  </ClickableTableRow>
                ))}
              </TableBody>
            </Table>
          </div>
          <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            <p className="text-sm text-muted-foreground">
              {t("showingRows", { count: rows.length })}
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
