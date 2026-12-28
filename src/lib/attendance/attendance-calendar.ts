const MONTH_KEY_PATTERN = /^\d{4}-(0[1-9]|1[0-2])$/;
const DATE_KEY_PATTERN = /^\d{4}-\d{2}-\d{2}$/;

export type AttendanceCalendarCell = {
  date: string;
  dayNumber: number;
  inMonth: boolean;
  isToday: boolean;
  isFuture: boolean;
};

export function isValidMonthKey(value: string | undefined): value is string {
  return typeof value === "string" && MONTH_KEY_PATTERN.test(value);
}

export function isValidDateKey(value: string | undefined): value is string {
  if (typeof value !== "string" || !DATE_KEY_PATTERN.test(value)) return false;
  const parsed = new Date(`${value}T00:00:00.000Z`);
  return (
    !Number.isNaN(parsed.getTime()) &&
    parsed.toISOString().slice(0, 10) === value
  );
}

export function monthKeyForDate(date: string): string {
  return date.slice(0, 7);
}

export function parseMonthKey(
  value: string | undefined,
  fallbackDate: string,
): string {
  return isValidMonthKey(value) ? value : monthKeyForDate(fallbackDate);
}

export function shiftMonthKey(monthKey: string, delta: number): string {
  const [year, month] = monthKey.split("-").map(Number);
  const shifted = new Date(Date.UTC(year, month - 1 + delta, 1));
  return shifted.toISOString().slice(0, 7);
}

export function monthDateRange(monthKey: string): {
  firstDate: string;
  lastDate: string;
} {
  const [year, month] = monthKey.split("-").map(Number);
  const lastDay = new Date(Date.UTC(year, month, 0)).getUTCDate();
  return {
    firstDate: `${monthKey}-01`,
    lastDate: `${monthKey}-${String(lastDay).padStart(2, "0")}`,
  };
}

/**
 * Builds a Monday-first month grid using date-only UTC math so calendar cells
 * never shift with the server or browser timezone.
 */
export function buildAttendanceCalendar(
  monthKey: string,
  today: string,
): AttendanceCalendarCell[] {
  const [year, month] = monthKey.split("-").map(Number);
  const firstOfMonth = new Date(Date.UTC(year, month - 1, 1));
  const mondayOffset = (firstOfMonth.getUTCDay() + 6) % 7;
  const daysInMonth = new Date(Date.UTC(year, month, 0)).getUTCDate();
  const totalCells = Math.ceil((mondayOffset + daysInMonth) / 7) * 7;
  const start = Date.UTC(year, month - 1, 1 - mondayOffset);

  return Array.from({ length: totalCells }, (_, index) => {
    const date = new Date(start + index * 86_400_000);
    const dateKey = date.toISOString().slice(0, 10);
    return {
      date: dateKey,
      dayNumber: date.getUTCDate(),
      inMonth: date.getUTCMonth() === month - 1,
      isToday: dateKey === today,
      isFuture: dateKey > today,
    };
  });
}

export function weekdayLabels(localeTag: string): string[] {
  const formatter = new Intl.DateTimeFormat(localeTag, {
    weekday: "short",
    timeZone: "UTC",
  });
  return Array.from({ length: 7 }, (_, index) =>
    formatter.format(new Date(Date.UTC(2024, 0, 1 + index))),
  );
}

export function formatMonthLabel(monthKey: string, localeTag: string): string {
  const [year, month] = monthKey.split("-").map(Number);
  return new Intl.DateTimeFormat(localeTag, {
    month: "long",
    year: "numeric",
    timeZone: "UTC",
  }).format(new Date(Date.UTC(year, month - 1, 1)));
}

export function formatCalendarDate(date: string, localeTag: string): string {
  return new Intl.DateTimeFormat(localeTag, {
    weekday: "long",
    day: "numeric",
    month: "long",
    year: "numeric",
    timeZone: "UTC",
  }).format(new Date(`${date}T00:00:00.000Z`));
}
