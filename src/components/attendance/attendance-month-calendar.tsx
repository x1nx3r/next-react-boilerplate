import Link from "next/link";
import type { Route } from "next";
import { getTranslations } from "next-intl/server";
import { ChevronLeftIcon, ChevronRightIcon } from "@x1nx3r/altics-react-icons";
import { cn } from "cn";
import { AttendancePunchPhoto } from "@/components/attendance/attendance-punch-photo";
import type { AttendanceDayView } from "@/components/attendance/types";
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
  buildAttendanceCalendar,
  formatCalendarDate,
  formatMonthLabel,
  shiftMonthKey,
  weekdayLabels,
} from "@/lib/attendance/attendance-calendar";
import type { AttendancePunchPhotoLinks } from "@/lib/attendance/photos";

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

export async function AttendanceMonthCalendar({
  records,
  monthKey,
  selectedDate,
  today,
  timezone,
  localeTag,
  photos,
  buildHref,
  correctionHref,
  selfService = false,
}: {
  records: readonly AttendanceDayView[];
  monthKey: string;
  selectedDate: string;
  today: string;
  timezone: string;
  localeTag: string;
  photos: AttendancePunchPhotoLinks;
  buildHref: (month: string, date?: string) => Route;
  correctionHref?: Route;
  selfService?: boolean;
}) {
  const t = await getTranslations("me.attendance");
  const statusText = t as unknown as (key: string) => string;
  const text = t as unknown as (
    key: string,
    values?: Record<string, string | number>,
  ) => string;
  const currentMonthKey = today.slice(0, 7);
  const recordByDate = new Map(
    records.map((record) => [record.workDate, record]),
  );
  const selectedRecord = recordByDate.get(selectedDate) ?? null;
  const selectedIsFuture = selectedDate > today;
  const selectedIsToday = selectedDate === today;
  const calendarCells = buildAttendanceCalendar(monthKey, today);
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
    timeZone: timezone,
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
                href={buildHref(previousMonth)}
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
                  href={buildHref(nextMonth)}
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
              <Link href={buildHref(currentMonthKey, today)} scroll={false}>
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
                ? buildHref(monthKey, cell.date)
                : buildHref(cell.date.slice(0, 7), cell.date);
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
                <CardDescription>{t("calendar.selectedDate")}</CardDescription>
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
                    photoUrl={photos.clockIn}
                  />
                  <AttendancePunchPhoto
                    key={`out-${selectedDate}`}
                    label={t("clockOut")}
                    time={formatInstant(selectedRecord.clockOutAt)}
                    photoUrl={photos.clockOut}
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
                  : selectedIsToday && selfService
                    ? t("historyHelper")
                    : t("calendar.noRecordHint")}
              </p>
            )}
            {!selectedIsFuture && correctionHref ? (
              <Button
                asChild
                variant="outline"
                size="sm"
                className="min-h-11 w-full sm:min-h-0"
              >
                <Link href={correctionHref}>{t("requestCorrection")}</Link>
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
  );
}
