import type { Route } from "next";
import { notFound, redirect } from "next/navigation";
import { getLocale } from "next-intl/server";
import type { ActorContext } from "@/lib/identity/actor-core";
import { PermissionError } from "@/lib/identity/authorize";
import { DomainError } from "@/lib/platform/errors";
import { listAttendanceDays } from "@/lib/attendance/queries";
import { getOwnAttendanceDayPhotoLinks } from "@/lib/attendance/photos";
import {
  isValidDateKey,
  monthDateRange,
  parseMonthKey,
} from "@/lib/attendance/attendance-calendar";
import { localDateString } from "@/lib/attendance/time";
import { getEmployeeTimezones, getTenantTimezoneContext } from "./queries";
import { AttendanceMonthCalendar } from "./attendance-month-calendar";

function handleAccessError(error: unknown): never {
  if (error instanceof PermissionError) {
    redirect("/403");
  }
  if (error instanceof DomainError) {
    if (error.code === "NOT_FOUND") {
      notFound();
    }
    if (
      error.code === "FORBIDDEN_SCOPE" ||
      error.code === "TENANT_SCOPE_VIOLATION"
    ) {
      redirect("/403");
    }
  }
  throw error;
}

export async function EmployeeAttendanceTab({
  actor,
  employeeId,
  rawMonth,
  rawDate,
}: {
  actor: ActorContext;
  employeeId: string;
  rawMonth: string;
  rawDate: string;
}) {
  const [locale, timezoneContext, employeeTimezones] = await Promise.all([
    getLocale(),
    getTenantTimezoneContext(actor),
    getEmployeeTimezones(actor, [employeeId]),
  ]);
  const timezone =
    employeeTimezones.get(employeeId) ?? timezoneContext.tenantDefault;
  const today = localDateString(new Date(), timezone);
  const monthKey = parseMonthKey(rawMonth || undefined, today);
  const range = monthDateRange(monthKey);
  let records: Awaited<ReturnType<typeof listAttendanceDays>>["data"];
  try {
    const result = await listAttendanceDays(actor, {
      employeeId,
      from: range.firstDate,
      to: range.lastDate,
      limit: 200,
    });
    records = [...result.data].sort((left, right) =>
      left.workDate.localeCompare(right.workDate),
    );
  } catch (error) {
    handleAccessError(error);
  }
  const recordByDate = new Map(
    records.map((record) => [record.workDate, record]),
  );
  const currentMonthKey = today.slice(0, 7);
  const requestedDate =
    isValidDateKey(rawDate) && rawDate.startsWith(`${monthKey}-`)
      ? rawDate
      : null;
  const defaultDate =
    monthKey === currentMonthKey && today.startsWith(monthKey)
      ? today
      : records.length > 0
        ? records[records.length - 1]!.workDate
        : `${monthKey}-01`;
  const selectedDate = requestedDate ?? defaultDate;
  const selectedRecord = recordByDate.get(selectedDate) ?? null;
  const photos = selectedRecord
    ? await getOwnAttendanceDayPhotoLinks(actor, {
        employeeId,
        timezone,
        workDate: selectedDate,
      })
    : { clockIn: null, clockOut: null };
  const localeTag = locale === "id" ? "id-ID" : "en-US";
  const buildHref = (month: string, date?: string): Route => {
    const search = new URLSearchParams({ tab: "attendance", month });
    if (date) search.set("date", date);
    return `/people/${encodeURIComponent(employeeId)}?${search.toString()}` as Route;
  };

  return (
    <AttendanceMonthCalendar
      records={records}
      monthKey={monthKey}
      selectedDate={selectedDate}
      today={today}
      timezone={timezone}
      localeTag={localeTag}
      photos={photos}
      buildHref={buildHref}
    />
  );
}
