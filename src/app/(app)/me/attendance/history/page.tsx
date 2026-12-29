import Link from "next/link";
import type { Route } from "next";
import { redirect } from "next/navigation";
import { getLocale, getTranslations } from "next-intl/server";
import { ArrowLeftIcon as ArrowLeft } from "@x1nx3r/altics-react-icons";
import { PageHeader } from "@/components/common/page-header";
import { AttendanceMonthCalendar } from "@/components/attendance/attendance-month-calendar";
import {
  getOwnAttendanceContext,
  listOwnAttendanceDaysInRange,
} from "@/components/attendance/queries";
import { Button } from "@/components/ui/button";
import {
  Empty,
  EmptyDescription,
  EmptyHeader,
  EmptyTitle,
} from "@/components/ui/empty";
import { getOwnAttendanceDayPhotoLinks } from "@/lib/attendance/photos";
import {
  isValidDateKey,
  monthDateRange,
  parseMonthKey,
} from "@/lib/attendance/attendance-calendar";
import type { AttendanceDayView } from "@/components/attendance/types";
import { requireActor } from "@/lib/identity/actor";
import { can } from "@/lib/identity/authorize";

type SearchParams = Record<string, string | string[] | undefined>;

function firstParam(value: string | string[] | undefined): string {
  const candidate = Array.isArray(value) ? value[0] : value;
  return (candidate ?? "").trim();
}

function historyHref(month: string, date?: string): Route {
  const search = new URLSearchParams({ month });
  if (date) search.set("date", date);
  return `/me/attendance/history?${search.toString()}` as Route;
}

export default async function AttendanceHistoryPage({
  searchParams,
}: {
  searchParams: Promise<SearchParams>;
}) {
  const actor = await requireActor();
  if (!can(actor, "hris.attendance.read")) {
    redirect("/403");
  }
  const [t, locale, context, params] = await Promise.all([
    getTranslations("me.attendance"),
    getLocale(),
    getOwnAttendanceContext(actor),
    searchParams,
  ]);
  const localeTag = locale === "id" ? "id-ID" : "en-US";

  if (!context) {
    return (
      <div className="flex flex-col gap-6">
        <PageHeader
          title={t("historyTitle")}
          description={t("historyDescription")}
          actions={
            <Button asChild variant="outline">
              <Link href={"/me/attendance" as Route}>
                <ArrowLeft />
                {t("calendar.backToAttendance")}
              </Link>
            </Button>
          }
        />
        <Empty className="border border-dashed">
          <EmptyHeader>
            <EmptyTitle>{t("noEmployeeTitle")}</EmptyTitle>
            <EmptyDescription>{t("noEmployeeHelper")}</EmptyDescription>
          </EmptyHeader>
        </Empty>
      </div>
    );
  }

  const rawMonth = firstParam(params.month);
  const rawDate = firstParam(params.date);
  const monthKey = parseMonthKey(rawMonth, context.today);
  const currentMonthKey = context.today.slice(0, 7);
  const range = monthDateRange(monthKey);
  const records = await listOwnAttendanceDaysInRange(
    actor,
    range.firstDate,
    range.lastDate,
  );
  const recordByDate = new Map<string, AttendanceDayView>(
    records.map((record) => [record.workDate, record]),
  );
  const requestedDate =
    isValidDateKey(rawDate) && rawDate.startsWith(`${monthKey}-`)
      ? rawDate
      : null;
  const defaultDate =
    monthKey === currentMonthKey && context.today.startsWith(monthKey)
      ? context.today
      : records.length > 0
        ? records[records.length - 1]!.workDate
        : `${monthKey}-01`;
  const selectedDate = requestedDate ?? defaultDate;
  const selectedRecord = recordByDate.get(selectedDate) ?? null;
  const punchPhotos = selectedRecord
    ? await getOwnAttendanceDayPhotoLinks(actor, {
        employeeId: context.employeeId,
        timezone: context.timezone,
        workDate: selectedDate,
      })
    : { clockIn: null, clockOut: null };

  return (
    <div className="flex flex-col gap-4 sm:gap-6">
      <PageHeader
        title={t("historyTitle")}
        description={t("historyDescription")}
        actions={
          <Button
            asChild
            variant="outline"
            className="min-h-11 w-full sm:min-h-0 sm:w-auto"
          >
            <Link href={"/me/attendance" as Route}>
              <ArrowLeft />
              {t("calendar.backToAttendance")}
            </Link>
          </Button>
        }
      />
      <AttendanceMonthCalendar
        records={records}
        monthKey={monthKey}
        selectedDate={selectedDate}
        today={context.today}
        timezone={context.timezone}
        localeTag={localeTag}
        photos={punchPhotos}
        buildHref={historyHref}
        correctionHref={"/me/attendance/corrections" as Route}
        selfService
      />
    </div>
  );
}
