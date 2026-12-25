import Link from "next/link";
import type { Route } from "next";
import { redirect } from "next/navigation";
import { getLocale, getTranslations } from "next-intl/server";
import { FormAlert } from "@/components/auth/form-alert";
import { PageHeader } from "@/components/common/page-header";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import {
  Empty,
  EmptyDescription,
  EmptyHeader,
  EmptyTitle,
} from "@/components/ui/empty";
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
  ATTENDANCE_EXCEPTION_STATUS_VALUES,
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
import { listAttendanceExceptions } from "@/lib/attendance/queries";
import { parseDateOnlyString } from "@/lib/attendance/time";
import { requireActor } from "@/lib/identity/actor";
import { can, PermissionError } from "@/lib/identity/authorize";
import { DomainError } from "@/lib/platform/errors";

type SearchParams = Record<string, string | string[] | undefined>;

function param(params: SearchParams, key: string): string {
  const value = params[key];
  return (Array.isArray(value) ? value[0] : value)?.trim() ?? "";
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
  const [t, tAll, locale] = await Promise.all([
    getTranslations("attendance.exceptionsPage"),
    getTranslations(),
    getLocale(),
  ]);
  const localeId = locale === "id" ? "id-ID" : "en-US";
  const employeeId = param(params, "employeeId") || undefined;
  const workDateRaw = param(params, "workDate");
  const statusRaw = param(params, "status");
  let errorCode: string | null = null;
  let workDate: string | undefined;
  if (workDateRaw.length > 0) {
    if (parseDateOnlyString(workDateRaw)) {
      workDate = workDateRaw;
    } else {
      errorCode = "VALIDATION_FAILED";
    }
  }
  if (statusRaw.length > 0 && !isAttendanceExceptionStatus(statusRaw)) {
    errorCode = errorCode ?? "VALIDATION_FAILED";
  }
  let rows: Awaited<ReturnType<typeof listAttendanceExceptions>> = [];
  let employees: Awaited<ReturnType<typeof listAttendanceEmployees>> = [];
  if (!errorCode) {
    try {
      [rows, employees] = await Promise.all([
        listAttendanceExceptions(actor, {
          employeeId,
          workDate,
          status: isAttendanceExceptionStatus(statusRaw)
            ? statusRaw
            : undefined,
        }),
        listAttendanceEmployees(actor),
      ]);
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
  }
  const [timezoneContext, employeeTimezones] = await Promise.all([
    getTenantTimezoneContext(actor),
    getEmployeeTimezones(
      actor,
      rows.map((row) => row.employeeId),
    ),
  ]);
  const employeeLabels = mapEmployeeLabels(employees);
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
      <Card>
        <CardHeader>
          <CardTitle>{t("filters.apply")}</CardTitle>
        </CardHeader>
        <CardContent>
          <form method="get" className="flex flex-col gap-4">
            <FieldGroup className="grid gap-4 md:grid-cols-3">
              <Field>
                <FieldLabel htmlFor="employeeId">
                  {t("filters.employeeId")}
                </FieldLabel>
                <Input
                  id="employeeId"
                  name="employeeId"
                  defaultValue={employeeId ?? ""}
                />
              </Field>
              <Field>
                <FieldLabel htmlFor="workDate">
                  {t("filters.workDate")}
                </FieldLabel>
                <Input
                  id="workDate"
                  name="workDate"
                  type="date"
                  defaultValue={workDateRaw}
                />
              </Field>
              <Field>
                <FieldLabel htmlFor="status">{t("filters.status")}</FieldLabel>
                <select
                  id="status"
                  name="status"
                  defaultValue={statusRaw}
                  className="h-9 w-full rounded-md border border-input bg-background px-3 text-sm"
                >
                  <option value="">{t("filters.allStatuses")}</option>
                  {ATTENDANCE_EXCEPTION_STATUS_VALUES.map((value) => (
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
      {rows.length === 0 ? (
        <Empty className="border border-dashed">
          <EmptyHeader>
            <EmptyTitle>{t("empty")}</EmptyTitle>
            <EmptyDescription>{t("emptyHelper")}</EmptyDescription>
          </EmptyHeader>
        </Empty>
      ) : (
        <div className="overflow-x-auto rounded-lg border">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>{t("columns.employee")}</TableHead>
                <TableHead>{t("columns.workDate")}</TableHead>
                <TableHead>{t("columns.type")}</TableHead>
                <TableHead>{t("columns.status")}</TableHead>
                <TableHead>{t("columns.detectedAt")}</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {rows.map((row) => (
                <TableRow key={row.id}>
                  <TableCell>
                    {employeeLabels.get(row.employeeId) ?? row.employeeId}
                  </TableCell>
                  <TableCell>{row.workDate}</TableCell>
                  <TableCell>
                    {isAttendanceExceptionType(row.type)
                      ? t(`types.${row.type}`)
                      : row.type}
                  </TableCell>
                  <TableCell>
                    <Badge variant="secondary">
                      {isAttendanceExceptionStatus(row.status)
                        ? t(`statuses.${row.status}`)
                        : row.status}
                    </Badge>
                  </TableCell>
                  <TableCell>
                    {formatInstant(
                      row.detectedAt,
                      localeId,
                      employeeTimezones.get(row.employeeId) ??
                        timezoneContext.tenantDefault,
                    )}
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </div>
      )}
    </div>
  );
}
