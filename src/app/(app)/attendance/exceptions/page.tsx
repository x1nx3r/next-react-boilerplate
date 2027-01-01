import Link from "next/link";
import type { Route } from "next";
import { redirect } from "next/navigation";
import { getLocale, getTranslations } from "next-intl/server";
import { FormAlert } from "@/components/auth/form-alert";
import {
  ATTENDANCE_EXCEPTION_STATUS_VALUES,
  ATTENDANCE_EXCEPTION_TYPE_VALUES,
  isAttendanceExceptionStatus,
  isAttendanceExceptionType,
} from "@/components/attendance/helpers";
import {
  getEmployeeTimezones,
  getTenantTimezoneContext,
  listAttendanceEmployees,
  mapEmployeeLabels,
} from "@/components/attendance/queries";
import { resolveAttendanceActionError } from "@/components/attendance/schemas";
import { PageHeader } from "@/components/common/page-header";
import { DataTable } from "@/components/data-table/data-table";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  listAttendanceExceptions,
  type AttendanceExceptionFilter,
} from "@/lib/attendance/queries";
import type { AttendanceExceptionView } from "@/lib/attendance/serialize";
import { requireActor } from "@/lib/identity/actor";
import { can, PermissionError } from "@/lib/identity/authorize";
import { DomainError } from "@/lib/platform/errors";
import type { DataTableColumn } from "@/lib/table/columns";
import {
  getTableDateRangeFilter,
  getTableListFilter,
  parseTableQuery,
  toSearchParams,
} from "@/lib/table/query";

type SearchParams = Record<string, string | string[] | undefined>;

function param(params: SearchParams, key: string): string {
  const value = params[key];
  return (Array.isArray(value) ? value[0] : value)?.trim() ?? "";
}

function rawList(value: string | string[] | undefined): string[] {
  const values = Array.isArray(value) ? value : value ? [value] : [];
  return [...new Set(values.map((item) => item.trim()).filter(Boolean))].slice(
    0,
    50,
  );
}

function legacyExceptionsRedirect(params: SearchParams): string | null {
  const employeeId = param(params, "employeeId");
  const workDate = param(params, "workDate");
  const status = param(params, "status");
  if (!employeeId && !workDate && !status) return null;
  const search = toSearchParams(params);
  search.delete("employeeId");
  search.delete("workDate");
  search.delete("status");
  if (employeeId && !search.has("f.employee")) {
    search.set("f.employee", employeeId);
  }
  if (workDate && !search.has("f.workDate.from")) {
    search.set("f.workDate.from", workDate);
  }
  if (workDate && !search.has("f.workDate.to")) {
    search.set("f.workDate.to", workDate);
  }
  if (status && !search.has("f.status")) {
    search.set("f.status", status);
  }
  const query = search.toString();
  return query ? `/attendance/exceptions?${query}` : "/attendance/exceptions";
}

function formatInstant(
  value: string,
  localeId: string,
  timeZone: string,
): string {
  const parsed = new Date(value);
  if (Number.isNaN(parsed.getTime())) return "—";
  return new Intl.DateTimeFormat(localeId, {
    dateStyle: "medium",
    timeStyle: "short",
    timeZone,
  }).format(parsed);
}

export default async function AttendanceExceptionsPage({
  searchParams,
}: {
  searchParams: Promise<SearchParams>;
}) {
  const [actor, params] = await Promise.all([requireActor(), searchParams]);
  if (!can(actor, "hris.attendance.read")) {
    redirect("/403");
  }
  const legacyRedirect = legacyExceptionsRedirect(params);
  if (legacyRedirect) redirect(legacyRedirect as Route);

  const [t, tAll, locale, employees, timezoneContext] = await Promise.all([
    getTranslations("attendance.exceptionsPage"),
    getTranslations(),
    getLocale(),
    listAttendanceEmployees(actor),
    getTenantTimezoneContext(actor),
  ]);
  const localeId = locale === "id" ? "id-ID" : "en-US";
  const employeeLabels = mapEmployeeLabels(employees);
  const employeeOptions = employees.map((employee) => ({
    value: employee.id,
    label: employee.label,
  }));
  const knownEmployeeIds = new Set(
    employeeOptions.map((option) => option.value),
  );
  for (const value of rawList(params["f.employee"])) {
    if (!knownEmployeeIds.has(value)) {
      knownEmployeeIds.add(value);
      employeeOptions.push({ value, label: value });
    }
  }
  let employeeTimezones = new Map<string, string>();
  const columns: DataTableColumn<AttendanceExceptionView>[] = [
    {
      key: "employee",
      header: t("columns.employee"),
      type: "reference",
      sortKey: null,
      filter:
        employeeOptions.length > 0
          ? { kind: "reference", options: employeeOptions }
          : false,
      render: (row) => employeeLabels.get(row.employeeId) ?? "—",
    },
    {
      key: "workDate",
      header: t("columns.workDate"),
      type: "date",
      sortKey: "workDate",
      render: (row) => row.workDate,
    },
    {
      key: "type",
      header: t("columns.type"),
      type: "enum",
      sortKey: "type",
      filter: {
        kind: "enum",
        options: ATTENDANCE_EXCEPTION_TYPE_VALUES.map((value) => ({
          value,
          label: t(`types.${value}`),
        })),
      },
      render: (row) => (
        <span className="text-sm">
          {isAttendanceExceptionType(row.type)
            ? t(`types.${row.type}`)
            : row.type}
        </span>
      ),
    },
    {
      key: "status",
      header: t("columns.status"),
      type: "enum",
      sortKey: "status",
      filter: {
        kind: "enum",
        options: ATTENDANCE_EXCEPTION_STATUS_VALUES.map((value) => ({
          value,
          label: t(`statuses.${value}`),
        })),
      },
      render: (row) => (
        <Badge variant="secondary">
          {isAttendanceExceptionStatus(row.status)
            ? t(`statuses.${row.status}`)
            : row.status}
        </Badge>
      ),
    },
    {
      key: "detectedAt",
      header: t("columns.detectedAt"),
      type: "datetime",
      sortKey: "detectedAt",
      filter: { kind: "date" },
      render: (row) =>
        formatInstant(
          row.detectedAt,
          localeId,
          employeeTimezones.get(row.employeeId) ??
            timezoneContext.tenantDefault,
        ),
    },
  ];
  const tableQuery = parseTableQuery(params, columns);
  const employeeIds = getTableListFilter(tableQuery, "employee");
  const workDate = getTableDateRangeFilter(tableQuery, "workDate");
  const types = getTableListFilter(tableQuery, "type");
  const statuses = getTableListFilter(tableQuery, "status");
  const detectedAt = getTableDateRangeFilter(tableQuery, "detectedAt");
  const filters: AttendanceExceptionFilter = {
    ...(employeeIds.length > 0 ? { employeeIds } : {}),
    ...(workDate?.from ? { from: workDate.from } : {}),
    ...(workDate?.to ? { to: workDate.to } : {}),
    ...(types.length > 0
      ? { types: types as AttendanceExceptionFilter["types"] }
      : {}),
    ...(statuses.length > 0
      ? { statuses: statuses as AttendanceExceptionFilter["statuses"] }
      : {}),
    ...(detectedAt?.from ? { detectedFrom: detectedAt.from } : {}),
    ...(detectedAt?.to ? { detectedTo: detectedAt.to } : {}),
    ...(tableQuery.sort
      ? { sort: `${tableQuery.sort.key}:${tableQuery.sort.direction}` }
      : {}),
    limit: 200,
  };
  let rows: Awaited<ReturnType<typeof listAttendanceExceptions>> = [];
  let errorCode: string | null = null;
  try {
    rows = await listAttendanceExceptions(actor, filters);
  } catch (error) {
    if (
      error instanceof PermissionError ||
      (error instanceof DomainError &&
        (error.code === "FORBIDDEN_SCOPE" ||
          error.code === "TENANT_SCOPE_VIOLATION"))
    ) {
      redirect("/403");
    }
    errorCode = error instanceof DomainError ? error.code : "INTERNAL_ERROR";
  }
  if (rows.length > 0) {
    employeeTimezones = await getEmployeeTimezones(
      actor,
      rows.map((row) => row.employeeId),
    );
  }
  const errorMessage = errorCode
    ? (tAll as unknown as (key: string) => string)(
        resolveAttendanceActionError(
          errorCode === "INTERNAL_ERROR" ? null : errorCode,
        ),
      )
    : null;
  return (
    <div className="flex flex-col gap-6">
      <PageHeader
        title={t("title")}
        description={t("description")}
        actions={
          <div className="flex flex-wrap gap-2">
            <Button asChild variant="outline">
              <Link href={"/attendance" as Route}>{t("back")}</Link>
            </Button>
            <Button asChild variant="outline">
              <Link href={"/attendance/corrections" as Route}>
                {t("corrections")}
              </Link>
            </Button>
          </div>
        }
      />
      {errorMessage ? <FormAlert message={errorMessage} /> : null}
      <DataTable
        columns={columns}
        rows={rows}
        rowKey={(row) => row.id}
        query={tableQuery}
        label={t("title")}
        resultCount={rows.length}
        emptyState={t("empty")}
      />
    </div>
  );
}
