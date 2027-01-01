export type DatePreset = "today" | "last7Days" | "last30Days" | "thisMonth";

export type DatePresetKind = "date" | "datetime";

export const DATE_PRESETS = [
  { value: "today", labelKey: "presetToday" },
  { value: "last7Days", labelKey: "presetLast7Days" },
  { value: "last30Days", labelKey: "presetLast30Days" },
  { value: "thisMonth", labelKey: "presetThisMonth" },
] as const satisfies readonly {
  value: DatePreset;
  labelKey:
    "presetToday" | "presetLast7Days" | "presetLast30Days" | "presetThisMonth";
}[];

export const DEFAULT_TIME_ZONE = "Asia/Jakarta";

const DATE_PATTERN = /^(\d{4})-(\d{2})-(\d{2})$/;
const DATETIME_PATTERN =
  /^(\d{4}-\d{2}-\d{2})T(\d{2}):(\d{2})(?::(\d{2})(?:\.(\d{1,3}))?)?(?:Z|[+-]\d{2}:\d{2})?$/;

export function isValidDateString(value: string): boolean {
  const match = DATE_PATTERN.exec(value);
  if (!match) return false;
  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);
  if (month < 1 || month > 12 || day < 1 || day > 31) return false;
  const date = new Date(Date.UTC(year, month - 1, day));
  return (
    date.getUTCFullYear() === year &&
    date.getUTCMonth() === month - 1 &&
    date.getUTCDate() === day
  );
}

export function isValidDateTimeString(value: string): boolean {
  const match = DATETIME_PATTERN.exec(value);
  if (!match) return false;
  if (!isValidDateString(match[1])) return false;
  const hours = Number(match[2]);
  const minutes = Number(match[3]);
  const seconds = match[4] ? Number(match[4]) : 0;
  return hours <= 23 && minutes <= 59 && seconds <= 59;
}

export function isValidTemporalValue(
  value: string,
  kind: DatePresetKind,
): boolean {
  return kind === "date"
    ? isValidDateString(value)
    : isValidDateTimeString(value);
}

export function compareTemporalValues(left: string, right: string): number {
  const leftTime = Date.parse(left);
  const rightTime = Date.parse(right);
  if (Number.isNaN(leftTime) || Number.isNaN(rightTime)) {
    return left.localeCompare(right);
  }
  return leftTime - rightTime;
}

export function isRangeOrdered(
  from: string | undefined,
  to: string | undefined,
  kind: DatePresetKind,
): boolean {
  if (!from || !to) return true;
  if (!isValidTemporalValue(from, kind) || !isValidTemporalValue(to, kind)) {
    return false;
  }
  return compareTemporalValues(from, to) <= 0;
}

/**
 * Returns the calendar date in the business time zone as YYYY-MM-DD.
 */
export function todayDateString(
  now: Date = new Date(),
  timeZone: string = DEFAULT_TIME_ZONE,
): string {
  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).formatToParts(now);
  const part = (type: Intl.DateTimeFormatPartTypes) =>
    parts.find((entry) => entry.type === type)?.value ?? "";
  const year = part("year");
  const month = part("month");
  const day = part("day");
  if (year && month && day) return `${year}-${month}-${day}`;
  return new Intl.DateTimeFormat("en-CA", { timeZone }).format(now);
}

function addDays(dateString: string, days: number): string {
  const date = new Date(`${dateString}T00:00:00.000Z`);
  date.setUTCDate(date.getUTCDate() + days);
  return date.toISOString().slice(0, 10);
}

export function applyDatePreset(
  preset: DatePreset,
  today: string,
): { from: string; to: string } {
  if (!isValidDateString(today)) return { from: today, to: today };
  switch (preset) {
    case "today":
      return { from: today, to: today };
    case "last7Days":
      return { from: addDays(today, -6), to: today };
    case "last30Days":
      return { from: addDays(today, -29), to: today };
    case "thisMonth": {
      const [year, month] = today.split("-").map(Number);
      const firstDay = `${String(year).padStart(4, "0")}-${String(month).padStart(2, "0")}-01`;
      const lastDay = new Date(Date.UTC(year, month, 0))
        .toISOString()
        .slice(0, 10);
      return { from: firstDay, to: lastDay };
    }
  }
}
