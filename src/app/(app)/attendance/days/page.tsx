import Link from "next/link";
import type { Route } from "next";
import { redirect } from "next/navigation";
import { getLocale, getTranslations } from "next-intl/server";
import { FormAlert } from "@/components/auth/form-alert";
import {
  ATTENDANCE_DAY_STATUS_VALUES,
  type AttendanceDayStatusValue,
} from "@/components/attendance/helpers";
import {
  getEmployeeTimezones,
  getTenantTimezoneContext,
  listAttendanceEmployees,
  mapEmployeeLabels,
} from "@/components/attendance/queries";
import { PageHeader } from "@/components/common/page-header";
import { DataTable } from "@/components/data-table/data-table";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { listAttendanceDays } from "@/lib/attendance/queries";
import type { AttendanceDayView } from "@/lib/attendance/serialize";
import { requireActor } from "@/lib/identity/actor";
import { can } from "@/lib/identity/authorize";
import { DomainError } from "@/lib/platform/errors";
import type { DataTableColumn } from "@/lib/table/columns";
import {
  getTableDateRangeFilter,
  getTableListFilter,
  getTableNumberRangeFilter,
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

function legacyDaysRedirect(params: SearchParams): string | null {
  const employeeId = param(params, "employeeId");
  const from = param(params, "from");
  const to = param(params, "to");
  const status = param(params, "status");
  if (!employeeId && !from && !to && !status) return null;
  const search = toSearchParams(params);
  search.delete("employeeId");
  search.delete("from");
  search.delete("to");
  search.delete("status");
  if (employeeId && !search.has("f.employee")) {
    search.set("f.employee", employeeId);
  }
  if (from && !search.has("f.workDate.from")) {
    search.set("f.workDate.from", from);
  }
  if (to && !search.has("f.workDate.to")) {
    search.set("f.workDate.to", to);
  }
  if (status && !search.has("f.status")) {
    search.set("f.status", status);
  }
  const query = search.toString();
  return query ? `/attendance/days?${query}` : "/attendance/days";
}

function formatInstant(
  value: string | null,
  localeId: string,
  timeZone: string,
): string {
  if (!value) return "—";
  const parsed = new Date(value);
  if (Number.isNaN(parsed.getTime())) return "—";
  return new Intl.DateTimeFormat(localeId, {
    dateStyle: "medium",
    timeStyle: "short",
    timeZone,
  }).format(parsed);
}

export default async function AttendanceDaysPage({
  searchParams,
}: {
  searchParams: Promise<SearchParams>;
}) {
  const [actor, params] = await Promise.all([requireActor(), searchParams]);
  if (!can(actor, "hris.attendance.read")) {
    redirect("/403");
  }
  const legacyRedirect = legacyDaysRedirect(params);
  if (legacyRedirect) redirect(legacyRedirect as Route);

  const canOpenProfile = can(actor, "hris.employee.read");
  const [t, locale, employees, timezoneContext] = await Promise.all([
    getTranslations("attendance.daysPage"),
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
  const columns: DataTableColumn<AttendanceDayView>[] = [
    {
      key: "employee",
      header: t("columns.employee"),
      type: "reference",
      sortKey: null,
      filter:
        employeeOptions.length > 0
          ? { kind: "reference", options: employeeOptions }
          : false,
      render: (day) => {
        const label = employeeLabels.get(day.employeeId) ?? "—";
        if (!canOpenProfile) return label;
        return (
          <Link
            href={`/people/${day.employeeId}?tab=attendance` as Route}
            className="font-medium underline-offset-4 hover:underline"
          >
            {label}
          </Link>
        );
      },
    },
    {
      key: "workDate",
      header: t("columns.workDate"),
      type: "date",
      sortKey: "workDate",
      render: (day) => day.workDate,
    },
    {
      key: "clockIn",
      header: t("columns.clockIn"),
      type: "datetime",
      sortKey: "clockIn",
      filter: { kind: "date" },
      render: (day) =>
        formatInstant(
          day.clockInAt,
          localeId,
          employeeTimezones.get(day.employeeId) ??
            timezoneContext.tenantDefault,
        ),
    },
    {
      key: "clockOut",
      header: t("columns.clockOut"),
      type: "datetime",
      sortKey: "clockOut",
      filter: { kind: "date" },
      render: (day) =>
        formatInstant(
          day.clockOutAt,
          localeId,
          employeeTimezones.get(day.employeeId) ??
            timezoneContext.tenantDefault,
        ),
    },
    {
      key: "worked",
      header: t("columns.worked"),
      type: "number",
      sortKey: "worked",
      align: "right",
      render: (day) => day.workedMinutes,
    },
    {
      key: "late",
      header: t("columns.late"),
      type: "number",
      sortKey: "late",
      align: "right",
      render: (day) => day.lateMinutes,
    },
    {
      key: "status",
      header: t("columns.status"),
      type: "enum",
      sortKey: "status",
      filter: {
        kind: "enum",
        options: ATTENDANCE_DAY_STATUS_VALUES.map((value) => ({
          value,
          label: t(`statuses.${value}`),
        })),
      },
      render: (day) => (
        <Badge variant="secondary">{t(`statuses.${day.dayStatus}`)}</Badge>
      ),
    },
  ];
  const tableQuery = parseTableQuery(params, columns);
  const employeeIds = getTableListFilter(tableQuery, "employee");
  const workDate = getTableDateRangeFilter(tableQuery, "workDate");
  const clockIn = getTableDateRangeFilter(tableQuery, "clockIn");
  const clockOut = getTableDateRangeFilter(tableQuery, "clockOut");
  const statuses = getTableListFilter(tableQuery, "status");
  const worked = getTableNumberRangeFilter(tableQuery, "worked");
  const late = getTableNumberRangeFilter(tableQuery, "late");
  let rows: Awaited<ReturnType<typeof listAttendanceDays>> = {
    data: [],
    nextCursor: null,
  };
  let errorCode: string | null = null;
  try {
    rows = await listAttendanceDays(actor, {
      ...(employeeIds.length > 0 ? { employeeIds } : {}),
      ...(workDate?.from ? { from: workDate.from } : {}),
      ...(workDate?.to ? { to: workDate.to } : {}),
      ...(statuses.length > 0
        ? { statuses: statuses as AttendanceDayStatusValue[] }
        : {}),
      ...(worked?.min !== undefined ? { workedMinutesMin: worked.min } : {}),
      ...(worked?.max !== undefined ? { workedMinutesMax: worked.max } : {}),
      ...(late?.min !== undefined ? { lateMinutesMin: late.min } : {}),
      ...(late?.max !== undefined ? { lateMinutesMax: late.max } : {}),
      ...(clockIn?.from ? { clockInFrom: clockIn.from } : {}),
      ...(clockIn?.to ? { clockInTo: clockIn.to } : {}),
      ...(clockOut?.from ? { clockOutFrom: clockOut.from } : {}),
      ...(clockOut?.to ? { clockOutTo: clockOut.to } : {}),
      ...(tableQuery.sort
        ? { sort: `${tableQuery.sort.key}:${tableQuery.sort.direction}` }
        : {}),
    });
  } catch (error) {
    errorCode = error instanceof DomainError ? error.code : "INTERNAL_ERROR";
  }
  if (rows.data.length > 0) {
    employeeTimezones = await getEmployeeTimezones(
      actor,
      rows.data.map((row) => row.employeeId),
    );
  }
  return (
    <div className="flex flex-col gap-6">
      <PageHeader
        title={t("title")}
        description={t("description")}
        actions={
          <Button asChild variant="outline">
            <Link href={"/attendance/corrections" as Route}>
              {t("openCorrections")}
            </Link>
          </Button>
        }
      />
      {errorCode ? (
        <FormAlert message={t("errorCode", { code: errorCode })} />
      ) : null}
      <DataTable
        columns={columns}
        rows={rows.data}
        rowKey={(day) => day.id}
        rowHref={
          canOpenProfile
            ? (day) => `/people/${day.employeeId}?tab=attendance`
            : undefined
        }
        query={tableQuery}
        label={t("title")}
        resultCount={rows.data.length}
        emptyState={t("empty")}
      />
    </div>
  );
}
