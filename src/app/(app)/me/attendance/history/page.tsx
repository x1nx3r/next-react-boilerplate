import Link from "next/link";
import type { Route } from "next";
import { redirect } from "next/navigation";
import { getLocale, getTranslations } from "next-intl/server";
import {
  ArrowLeftIcon as ArrowLeft,
  ChevronLeftIcon,
  ChevronRightIcon,
} from "@x1nx3r/altics-react-icons";
import { PageHeader } from "@/components/common/page-header";
import { AttendancePunchPhoto } from "@/components/attendance/attendance-punch-photo";
import {
  getOwnAttendanceContext,
  listOwnAttendanceDaysInRange,
} from "@/components/attendance/queries";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import {
  Empty,
  EmptyDescription,
  EmptyHeader,
  EmptyTitle,
} from "@/components/ui/empty";
import { cn } from "cn";
import { getOwnAttendanceDayPhotoLinks } from "@/lib/attendance/photos";
import {
  buildAttendanceCalendar,
  formatCalendarDate,
  formatMonthLabel,
  isValidDateKey,
  monthDateRange,
  parseMonthKey,
  shiftMonthKey,
  weekdayLabels,
} from "@/lib/attendance/attendance-calendar";
import type { AttendanceDayView } from "@/components/attendance/types";
import { requireActor } from "@/lib/identity/actor";
import { can } from "@/lib/identity/authorize";

type SearchParams = Record<string, string | string[] | undefined>;

const STATUS_CELL_CLASS: Record<string, string> = {
  PRESENT: "border-success/30 bg-success/10 text-success hover:bg-success/15",
  LATE: "border-warning/30 bg-warning/10 text-warning hover:bg-warning/15",
  ABSENT:
    "border-destructive/30 bg-destructive/10 text-destructive hover:bg-destructive/15",
  LEAVE: "border-info/30 bg-info/10 text-info hover:bg-info/15",
  HOLIDAY: "border-border bg-muted text-muted-foreground hover:bg-muted/80",
  EXCEPTION: "border-warning/30 bg-warning/10 text-warning hover:bg-warning/15",
  PENDING:
    "border-border bg-secondary text-secondary-foreground hover:bg-secondary/80",
};

const STATUS_DOT_CLASS: Record<string, string> = {
  PRESENT: "bg-success",
  LATE: "bg-warning",
  ABSENT: "bg-destructive",
  LEAVE: "bg-info",
  HOLIDAY: "bg-muted-foreground/50",
  EXCEPTION: "bg-warning",
  PENDING: "bg-secondary-foreground/50",
};

const LEGEND_STATUSES = [
  "PRESENT",
  "LATE",
  "ABSENT",
  "LEAVE",
  "HOLIDAY",
  "EXCEPTION",
  "PENDING",
] as const;

function firstParam(value: string | string[] | undefined): string {
  const candidate = Array.isArray(value) ? value[0] : value;
  return (candidate ?? "").trim();
}

function formatDuration(
  minutes: number,
  t: (key: string, values?: Record<string, string | number>) => string,
): string {
  const safe = Math.max(0, Math.round(minutes));
  if (safe < 60) return t("minutes", { count: safe });
  return t("calendar.hoursMinutes", {
    hours: Math.floor(safe / 60),
    minutes: safe % 60,
  });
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
  const statusText = t as unknown as (key: string) => string;
  const text = t as unknown as (
    key: string,
    values?: Record<string, string | number>,
  ) => string;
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
  const selectedIsFuture = selectedDate > context.today;
  const selectedIsToday = selectedDate === context.today;
  const calendarCells = buildAttendanceCalendar(monthKey, context.today);
  const labels = weekdayLabels(localeTag);
  const monthLabel = formatMonthLabel(monthKey, localeTag);
  const previousMonth = shiftMonthKey(monthKey, -1);
  const nextMonth = shiftMonthKey(monthKey, 1);
  const canGoNext = nextMonth <= currentMonthKey;

  const workedDays = records.filter(
    (record) => record.dayStatus === "PRESENT" || record.dayStatus === "LATE",
  ).length;
  const totalWorked = records.reduce(
    (sum, record) => sum + record.workedMinutes,
    0,
  );
  const totalLate = records.reduce(
    (sum, record) => sum + record.lateMinutes,
    0,
  );
  const timeFormatter = new Intl.DateTimeFormat(localeTag, {
    hour: "2-digit",
    minute: "2-digit",
    timeZone: context.timezone,
  });
  const formatInstant = (value: string | null): string => {
    if (!value) return "—";
    const parsed = new Date(value);
    if (Number.isNaN(parsed.getTime())) return "—";
    return timeFormatter.format(parsed);
  };
  const selectedStatusLabel = selectedRecord
    ? statusText(`statuses.${selectedRecord.dayStatus}`)
    : selectedIsFuture
      ? t("calendar.future")
      : selectedIsToday
        ? t("notPunched")
        : t("calendar.noRecord");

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
      <div className="grid gap-4 lg:grid-cols-[minmax(0,1fr)_340px] lg:items-start">
        <Card>
          <CardHeader className="gap-3 sm:flex-row sm:items-center sm:justify-between">
            <div className="flex items-center gap-2">
              <Button
                asChild
                variant="outline"
                size="icon"
                className="size-11 sm:size-9"
              >
                <Link
                  href={historyHref(previousMonth)}
                  aria-label={t("calendar.previousMonth")}
                  scroll={false}
                >
                  <ChevronLeftIcon />
                </Link>
              </Button>
              <CardTitle className="min-w-0 flex-1 text-center text-base tabular-nums sm:min-w-44">
                {monthLabel}
              </CardTitle>
              {canGoNext ? (
                <Button
                  asChild
                  variant="outline"
                  size="icon"
                  className="size-11 sm:size-9"
                >
                  <Link
                    href={historyHref(nextMonth)}
                    aria-label={t("calendar.nextMonth")}
                    scroll={false}
                  >
                    <ChevronRightIcon />
                  </Link>
                </Button>
              ) : (
                <Button
                  type="button"
                  variant="outline"
                  size="icon"
                  className="size-11 sm:size-9"
                  disabled
                  aria-label={t("calendar.nextMonth")}
                >
                  <ChevronRightIcon />
                </Button>
              )}
            </div>
            {monthKey !== currentMonthKey ? (
              <Button
                asChild
                variant="ghost"
                size="sm"
                className="self-start sm:self-auto"
              >
                <Link
                  href={historyHref(currentMonthKey, context.today)}
                  scroll={false}
                >
                  {t("calendar.today")}
                </Link>
              </Button>
            ) : null}
          </CardHeader>
          <CardContent className="flex flex-col gap-4">
            <div
              className="grid grid-cols-7 gap-1 sm:gap-2"
              aria-label={monthLabel}
            >
              {labels.map((label) => (
                <div
                  key={label}
                  className="pb-1 text-center text-[11px] font-medium tracking-wide text-muted-foreground uppercase"
                >
                  {label}
                </div>
              ))}
              {calendarCells.map((cell) => {
                const record = recordByDate.get(cell.date);
                const selected = cell.inMonth && cell.date === selectedDate;
                const statusLabel = record
                  ? statusText(`statuses.${record.dayStatus}`)
                  : t("calendar.noRecord");
                const cellHref = cell.inMonth
                  ? historyHref(monthKey, cell.date)
                  : historyHref(cell.date.slice(0, 7), cell.date);
                return (
                  <Link
                    key={cell.date}
                    href={cellHref}
                    scroll={false}
                    aria-label={`${formatCalendarDate(cell.date, localeTag)} · ${statusLabel}`}
                    aria-current={selected ? "date" : undefined}
                    className={cn(
                      "relative flex min-h-14 flex-col items-center justify-center gap-1 rounded-nested-xl border px-1 py-1.5 text-center transition-colors outline-none focus-visible:ring-2 focus-visible:ring-ring/50 sm:min-h-16",
                      !cell.inMonth && "opacity-35",
                      record
                        ? (STATUS_CELL_CLASS[record.dayStatus] ??
                            "border-border bg-background text-foreground")
                        : cell.isFuture
                          ? "border-border/60 bg-background text-muted-foreground"
                          : "border-border/60 bg-background text-muted-foreground hover:bg-muted/50",
                      selected &&
                        "ring-2 ring-primary ring-offset-2 ring-offset-background",
                      cell.isToday && "font-semibold",
                    )}
                  >
                    <span className="text-xs tabular-nums sm:text-sm">
                      {cell.dayNumber}
                    </span>
                    {record ? (
                      <>
                        <span
                          aria-hidden="true"
                          className="size-1.5 rounded-full bg-current"
                        />
                        <span className="hidden max-w-full truncate text-[10px] leading-none sm:block">
                          {statusLabel}
                        </span>
                      </>
                    ) : cell.isToday ? (
                      <span
                        aria-hidden="true"
                        className="size-1.5 rounded-full bg-primary"
                      />
                    ) : null}
                  </Link>
                );
              })}
            </div>
            <div className="flex flex-wrap gap-x-3 gap-y-2 border-t border-border pt-3">
              <span className="sr-only">{t("calendar.legend")}</span>
              {LEGEND_STATUSES.map((status) => (
                <span
                  key={status}
                  className="inline-flex items-center gap-1.5 text-xs text-muted-foreground"
                >
                  <span
                    aria-hidden="true"
                    className={cn(
                      "size-2 rounded-full",
                      STATUS_DOT_CLASS[status] ?? "bg-muted-foreground/40",
                    )}
                  />
                  {statusText(`statuses.${status}`)}
                </span>
              ))}
            </div>
          </CardContent>
        </Card>

        <div className="flex flex-col gap-4">
          <Card>
            <CardHeader>
              <div className="flex flex-wrap items-start justify-between gap-2">
                <div className="flex flex-col gap-1">
                  <CardTitle className="text-base">
                    {formatCalendarDate(selectedDate, localeTag)}
                  </CardTitle>
                  <CardDescription>
                    {t("calendar.selectedDate")}
                  </CardDescription>
                </div>
                <Badge
                  variant={
                    selectedRecord &&
                    (selectedRecord.dayStatus === "ABSENT" ||
                      selectedRecord.dayStatus === "EXCEPTION")
                      ? "destructive"
                      : "secondary"
                  }
                >
                  {selectedStatusLabel}
                </Badge>
              </div>
            </CardHeader>
            <CardContent className="flex flex-col gap-4">
              {selectedRecord ? (
                <div className="flex flex-col gap-3">
                  <div className="grid grid-cols-2 gap-3">
                    <AttendancePunchPhoto
                      key={`in-${selectedDate}`}
                      label={t("clockIn")}
                      time={formatInstant(selectedRecord.clockInAt)}
                      photoUrl={punchPhotos.clockIn}
                    />
                    <AttendancePunchPhoto
                      key={`out-${selectedDate}`}
                      label={t("clockOut")}
                      time={formatInstant(selectedRecord.clockOutAt)}
                      photoUrl={punchPhotos.clockOut}
                    />
                  </div>
                  <dl className="grid grid-cols-2 gap-3 text-sm">
                    <div className="rounded-lg border border-border bg-muted/20 p-3">
                      <dt className="text-xs text-muted-foreground">
                        {t("worked")}
                      </dt>
                      <dd className="mt-1 font-medium tabular-nums">
                        {formatDuration(selectedRecord.workedMinutes, text)}
                      </dd>
                    </div>
                    <div className="rounded-lg border border-border bg-muted/20 p-3">
                      <dt className="text-xs text-muted-foreground">
                        {t("late")}
                      </dt>
                      <dd className="mt-1 font-medium tabular-nums">
                        {formatDuration(selectedRecord.lateMinutes, text)}
                      </dd>
                    </div>
                    {selectedRecord.workMode ? (
                      <div className="col-span-2 rounded-lg border border-border bg-muted/20 p-3">
                        <dt className="text-xs text-muted-foreground">
                          {t("workMode")}
                        </dt>
                        <dd className="mt-1 font-medium">
                          {selectedRecord.workMode}
                        </dd>
                      </div>
                    ) : null}
                  </dl>
                </div>
              ) : (
                <p className="text-sm leading-relaxed text-muted-foreground">
                  {selectedIsFuture
                    ? t("calendar.futureHint")
                    : selectedIsToday
                      ? t("historyHelper")
                      : t("calendar.noRecordHint")}
                </p>
              )}
              {!selectedIsFuture ? (
                <Button
                  asChild
                  variant="outline"
                  size="sm"
                  className="min-h-11 w-full sm:min-h-0"
                >
                  <Link href={"/me/attendance/corrections" as Route}>
                    {t("requestCorrection")}
                  </Link>
                </Button>
              ) : null}
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle className="text-base">
                {t("calendar.summaryTitle")}
              </CardTitle>
              <CardDescription>{monthLabel}</CardDescription>
            </CardHeader>
            <CardContent>
              <dl className="grid grid-cols-2 gap-3 text-sm">
                <div className="rounded-lg border border-border bg-muted/20 p-3">
                  <dt className="text-xs text-muted-foreground">
                    {t("calendar.recordedDays")}
                  </dt>
                  <dd className="mt-1 text-xl font-semibold tabular-nums">
                    {records.length}
                  </dd>
                </div>
                <div className="rounded-lg border border-border bg-muted/20 p-3">
                  <dt className="text-xs text-muted-foreground">
                    {t("calendar.workedDays")}
                  </dt>
                  <dd className="mt-1 text-xl font-semibold tabular-nums">
                    {workedDays}
                  </dd>
                </div>
                <div className="rounded-lg border border-border bg-muted/20 p-3">
                  <dt className="text-xs text-muted-foreground">
                    {t("calendar.totalWorked")}
                  </dt>
                  <dd className="mt-1 font-semibold tabular-nums">
                    {formatDuration(totalWorked, text)}
                  </dd>
                </div>
                <div className="rounded-lg border border-border bg-muted/20 p-3">
                  <dt className="text-xs text-muted-foreground">
                    {t("calendar.totalLate")}
                  </dt>
                  <dd className="mt-1 font-semibold tabular-nums">
                    {formatDuration(totalLate, text)}
                  </dd>
                </div>
              </dl>
            </CardContent>
          </Card>
        </div>
      </div>
    </div>
  );
}
