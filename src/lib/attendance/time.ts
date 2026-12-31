export const DEFAULT_ATTENDANCE_TIMEZONE = "Asia/Jakarta";

type LocalDateParts = {
  year: number;
  month: number;
  day: number;
  hour: number;
  minute: number;
  second: number;
};

type DateOnlyParts = { year: number; month: number; day: number };

const DATE_ONLY_PATTERN = /^(\d{4})-(\d{2})-(\d{2})$/;

export function parseDateOnlyString(value: string): DateOnlyParts | null {
  if (typeof value !== "string") return null;
  const match = DATE_ONLY_PATTERN.exec(value.trim());
  if (!match) return null;
  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);
  const probe = new Date(Date.UTC(year, month - 1, day));
  if (
    probe.getUTCFullYear() !== year ||
    probe.getUTCMonth() !== month - 1 ||
    probe.getUTCDate() !== day
  ) {
    return null;
  }
  return { year, month, day };
}

/** Converts a date-only value stored at UTC midnight into `YYYY-MM-DD`. */
export function dateOnlyStringFromUtcDate(date: Date): string {
  const year = date.getUTCFullYear();
  const month = String(date.getUTCMonth() + 1).padStart(2, "0");
  const day = String(date.getUTCDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
}

/** Converts `YYYY-MM-DD` into the UTC-midnight Date Prisma stores for @db.Date. */
export function utcDateFromDateOnly(dateOnly: string): Date {
  const parts = parseDateOnlyString(dateOnly);
  if (!parts) {
    throw new Error(`Invalid date-only value: ${dateOnly}`);
  }
  return new Date(Date.UTC(parts.year, parts.month - 1, parts.day));
}

export function addDaysToDateOnly(dateOnly: string, days: number): string {
  const parts = parseDateOnlyString(dateOnly);
  if (!parts) {
    throw new Error(`Invalid date-only value: ${dateOnly}`);
  }
  const shifted = new Date(
    Date.UTC(parts.year, parts.month - 1, parts.day + Math.trunc(days)),
  );
  return dateOnlyStringFromUtcDate(shifted);
}

/** ISO weekday for a calendar date: 1=Monday .. 7=Sunday. */
export function isoWeekdayForDateOnly(dateOnly: string): number {
  const parts = parseDateOnlyString(dateOnly);
  if (!parts) {
    throw new Error(`Invalid date-only value: ${dateOnly}`);
  }
  const day = new Date(
    Date.UTC(parts.year, parts.month - 1, parts.day),
  ).getUTCDay();
  return day === 0 ? 7 : day;
}

/** Whole calendar days from `from` to `to` (positive when to > from). */
export function daysBetweenDateOnly(from: string, to: string): number {
  const fromParts = parseDateOnlyString(from);
  const toParts = parseDateOnlyString(to);
  if (!fromParts || !toParts) {
    throw new Error("Invalid date-only value.");
  }
  const fromUtc = Date.UTC(fromParts.year, fromParts.month - 1, fromParts.day);
  const toUtc = Date.UTC(toParts.year, toParts.month - 1, toParts.day);
  return Math.round((toUtc - fromUtc) / 86_400_000);
}

const formatterCache = new Map<string, Intl.DateTimeFormat>();

function partsFormatter(timeZone: string): Intl.DateTimeFormat {
  let formatter = formatterCache.get(timeZone);
  if (!formatter) {
    formatter = new Intl.DateTimeFormat("en-US", {
      timeZone,
      hourCycle: "h23",
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
      hour: "2-digit",
      minute: "2-digit",
      second: "2-digit",
    });
    formatterCache.set(timeZone, formatter);
  }
  return formatter;
}

function localParts(instant: Date, timeZone: string): LocalDateParts {
  const parts = partsFormatter(timeZone).formatToParts(instant);
  const values: Record<string, number> = {};
  for (const part of parts) {
    if (part.type === "year") values.year = Number(part.value);
    if (part.type === "month") values.month = Number(part.value);
    if (part.type === "day") values.day = Number(part.value);
    if (part.type === "hour") values.hour = Number(part.value);
    if (part.type === "minute") values.minute = Number(part.value);
    if (part.type === "second") values.second = Number(part.value);
  }
  return {
    year: values.year ?? 0,
    month: values.month ?? 0,
    day: values.day ?? 0,
    hour: values.hour ?? 0,
    minute: values.minute ?? 0,
    second: values.second ?? 0,
  };
}

export function localDateString(instant: Date, timeZone: string): string {
  const parts = localParts(instant, timeZone);
  return `${parts.year}-${String(parts.month).padStart(2, "0")}-${String(
    parts.day,
  ).padStart(2, "0")}`;
}

export function localMinutesOfInstant(instant: Date, timeZone: string): number {
  const parts = localParts(instant, timeZone);
  return parts.hour * 60 + parts.minute;
}

function timeZoneOffsetMs(instant: Date, timeZone: string): number {
  const parts = localParts(instant, timeZone);
  const localAsUtc = Date.UTC(
    parts.year,
    parts.month - 1,
    parts.day,
    parts.hour,
    parts.minute,
    parts.second,
  );
  return localAsUtc - instant.getTime();
}

/** Resolves a local wall-clock date + minutes from midnight to a UTC instant. */
export function localDateTimeToUtc(
  dateOnly: string,
  minutesFromMidnight: number,
  timeZone: string,
): Date {
  const parts = parseDateOnlyString(dateOnly);
  if (!parts) {
    throw new Error(`Invalid date-only value: ${dateOnly}`);
  }
  const targetLocal =
    Date.UTC(parts.year, parts.month - 1, parts.day, 0, 0, 0, 0) +
    Math.trunc(minutesFromMidnight) * 60_000;
  const guessOffset = timeZoneOffsetMs(new Date(targetLocal), timeZone);
  let utc = targetLocal - guessOffset;
  const refinedOffset = timeZoneOffsetMs(new Date(utc), timeZone);
  utc = targetLocal - refinedOffset;
  return new Date(utc);
}

export function localMidnightUtc(dateOnly: string, timeZone: string): Date {
  return localDateTimeToUtc(dateOnly, 0, timeZone);
}

export function nextLocalMidnightUtc(dateOnly: string, timeZone: string): Date {
  return localMidnightUtc(addDaysToDateOnly(dateOnly, 1), timeZone);
}

type OvernightShiftWindow = {
  crossesMidnight: boolean;
  endMinute: number;
};

/**
 * Attributes a punch instant to the shift's start calendar date in the site
 * timezone. For an overnight shift, early-morning punches belong to the prior
 * calendar date (the shift's start date).
 */
export function resolveWorkDateForInstant(
  instant: Date,
  timeZone: string,
  shift: OvernightShiftWindow | null | undefined,
): string {
  const localDate = localDateString(instant, timeZone);
  if (shift?.crossesMidnight) {
    const minutes = localMinutesOfInstant(instant, timeZone);
    if (minutes <= shift.endMinute) {
      return addDaysToDateOnly(localDate, -1);
    }
  }
  return localDate;
}

export function shiftEndInstantUtc(
  workDate: string,
  shift: { startMinute: number; endMinute: number; crossesMidnight: boolean },
  timeZone: string,
): Date {
  if (shift.crossesMidnight) {
    return localDateTimeToUtc(
      addDaysToDateOnly(workDate, 1),
      shift.endMinute,
      timeZone,
    );
  }
  return localDateTimeToUtc(workDate, shift.endMinute, timeZone);
}

export function shiftStartInstantUtc(
  workDate: string,
  shift: { startMinute: number },
  timeZone: string,
): Date {
  return localDateTimeToUtc(workDate, shift.startMinute, timeZone);
}

export type PunchShiftWindow = {
  startMinute: number;
  endMinute: number;
  crossesMidnight: boolean;
};

/**
 * Returns true when a punch should ask for confirmation because it falls
 * outside the normal timing for its shift:
 * - CLOCK_IN before the shift starts or after it ends;
 * - CLOCK_OUT before the shift ends (overtime clock-outs are normal).
 */
export function needsPunchTimingConfirmation(input: {
  eventType: "CLOCK_IN" | "CLOCK_OUT";
  now: Date;
  timeZone: string;
  workDate: string;
  shift: PunchShiftWindow | null;
}): boolean {
  const { eventType, now, timeZone, workDate, shift } = input;
  if (!shift) return false;
  const start = shiftStartInstantUtc(workDate, shift, timeZone);
  const end = shiftEndInstantUtc(workDate, shift, timeZone);
  if (eventType === "CLOCK_IN") {
    return now.getTime() < start.getTime() || now.getTime() > end.getTime();
  }
  return now.getTime() < end.getTime();
}
