import Link from "next/link";
import type { Route } from "next";
import { redirect } from "next/navigation";
import { getLocale, getTranslations } from "next-intl/server";
import { FormAlert } from "@/components/auth/form-alert";
import { ClickableTableRow } from "@/components/common/clickable-table-row";
import { PageHeader } from "@/components/common/page-header";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Field, FieldGroup, FieldLabel } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import {
  ATTENDANCE_DAY_STATUS_VALUES,
  isAttendanceDayStatus,
} from "@/components/attendance/helpers";
import {
  getEmployeeTimezones,
  getTenantTimezoneContext,
  listAttendanceEmployees,
  mapEmployeeLabels,
} from "@/components/attendance/queries";
import { listAttendanceDays } from "@/lib/attendance/queries";
import { requireActor } from "@/lib/identity/actor";
import { can } from "@/lib/identity/authorize";
import { DomainError } from "@/lib/platform/errors";
type SearchParams = Record<string, string | string[] | undefined>;
function param(params: SearchParams, key: string): string {
  const value = params[key];
  return (Array.isArray(value) ? value[0] : value)?.trim() ?? "";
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
  const canOpenProfile = can(actor, "hris.employee.read");
  const [t, locale] = await Promise.all([
    getTranslations("attendance.daysPage"),
    getLocale(),
  ]);
  const localeId = locale === "id" ? "id-ID" : "en-US";
  const employeeId = param(params, "employeeId") || undefined;
  const from = param(params, "from") || undefined;
  const to = param(params, "to") || undefined;
  const status = param(params, "status") || undefined;
  const statuses = ATTENDANCE_DAY_STATUS_VALUES;
  let rows: Awaited<ReturnType<typeof listAttendanceDays>> = {
    data: [],
    nextCursor: null,
  };
  let errorCode: string | null = null;
  if (status && !isAttendanceDayStatus(status)) {
    errorCode = "VALIDATION_FAILED";
  } else {
    try {
      rows = await listAttendanceDays(actor, {
        employeeId,
        from,
        to,
        status: status && isAttendanceDayStatus(status) ? status : undefined,
      });
    } catch (error) {
      errorCode = error instanceof DomainError ? error.code : "INTERNAL_ERROR";
    }
  }
  const [timezoneContext, employeeTimezones, employees] = await Promise.all([
    getTenantTimezoneContext(actor),
    getEmployeeTimezones(
      actor,
      rows.data.map((row) => row.employeeId),
    ),
    listAttendanceEmployees(actor),
  ]);
  const employeeLabels = mapEmployeeLabels(employees);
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
      <Card>
        <CardHeader>
          <CardTitle>{t("filters.apply")}</CardTitle>
        </CardHeader>
        <CardContent>
          <form method="get" className="flex flex-col gap-4">
            <FieldGroup className="grid gap-4 md:grid-cols-4">
              <Field>
                <FieldLabel htmlFor="employeeId">
                  {t("filters.employeeId")}
                </FieldLabel>
                <select
                  id="employeeId"
                  name="employeeId"
                  defaultValue={employeeId ?? ""}
                  className="h-9 w-full rounded-md border border-input bg-background px-3 text-sm"
                >
                  <option value="">{t("filters.allEmployees")}</option>
                  {employees.map((employee) => (
                    <option key={employee.id} value={employee.id}>
                      {employee.label}
                    </option>
                  ))}
                </select>
              </Field>
              <Field>
                <FieldLabel htmlFor="from">{t("filters.from")}</FieldLabel>
                <Input
                  id="from"
                  name="from"
                  type="date"
                  defaultValue={from ?? ""}
                />
              </Field>
              <Field>
                <FieldLabel htmlFor="to">{t("filters.to")}</FieldLabel>
                <Input id="to" name="to" type="date" defaultValue={to ?? ""} />
              </Field>
              <Field>
                <FieldLabel htmlFor="status">{t("filters.status")}</FieldLabel>
                <select
                  id="status"
                  name="status"
                  defaultValue={status ?? ""}
                  className="h-9 w-full rounded-md border border-input bg-background px-3 text-sm"
                >
                  <option value="">{t("filters.allStatuses")}</option>
                  {statuses.map((value) => (
                    <option key={value} value={value}>
                      {t(`statuses.${value}`)}
                    </option>
                  ))}
                </select>
              </Field>
            </FieldGroup>
            <div>
              <Button type="submit">{t("filters.apply")}</Button>
            </div>
          </form>
        </CardContent>
      </Card>
      {rows.data.length === 0 ? (
        <p className="text-sm text-muted-foreground">{t("empty")}</p>
      ) : (
        <div className="overflow-x-auto rounded-lg border">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>{t("columns.employee")}</TableHead>
                <TableHead>{t("columns.workDate")}</TableHead>
                <TableHead>{t("columns.clockIn")}</TableHead>
                <TableHead>{t("columns.clockOut")}</TableHead>
                <TableHead>{t("columns.worked")}</TableHead>
                <TableHead>{t("columns.late")}</TableHead>
                <TableHead>{t("columns.status")}</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {rows.data.map((day) => (
                <ClickableTableRow
                  key={day.id}
                  href={
                    canOpenProfile
                      ? `/people/${day.employeeId}?tab=attendance`
                      : null
                  }
                >
                  <TableCell>
                    {canOpenProfile ? (
                      <Link
                        href={
                          `/people/${day.employeeId}?tab=attendance` as Route
                        }
                        className="font-medium underline-offset-4 hover:underline"
                      >
                        {employeeLabels.get(day.employeeId) ?? "—"}
                      </Link>
                    ) : (
                      (employeeLabels.get(day.employeeId) ?? "—")
                    )}
                  </TableCell>
                  <TableCell>{day.workDate}</TableCell>
                  <TableCell>
                    {formatInstant(
                      day.clockInAt,
                      localeId,
                      employeeTimezones.get(day.employeeId) ??
                        timezoneContext.tenantDefault,
                    )}
                  </TableCell>
                  <TableCell>
                    {formatInstant(
                      day.clockOutAt,
                      localeId,
                      employeeTimezones.get(day.employeeId) ??
                        timezoneContext.tenantDefault,
                    )}
                  </TableCell>
                  <TableCell>{day.workedMinutes}</TableCell>
                  <TableCell>{day.lateMinutes}</TableCell>
                  <TableCell>
                    <Badge variant="secondary">
                      {t(`statuses.${day.dayStatus}`)}
                    </Badge>
                  </TableCell>
                </ClickableTableRow>
              ))}
            </TableBody>
          </Table>
        </div>
      )}
    </div>
  );
}
