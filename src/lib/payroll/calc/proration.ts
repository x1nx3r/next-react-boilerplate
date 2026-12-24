import { Prisma } from "@/generated/prisma/client";
import {
  decimalString,
  divideHalfUp,
  toDecimal,
  type MoneyInput,
} from "@/lib/payroll/calc/money";
import type { CalcResult, CalcTrace } from "@/lib/payroll/calc/types";

const MS_PER_DAY = 24 * 60 * 60 * 1000;
const DEFAULT_WORKING_WEEK = [1, 2, 3, 4, 5] as const;

export type DateInput = Date | string;
export type ProrationMethod = "WORKING_DAYS" | "CALENDAR_DAYS";

export function toUtcDate(value: DateInput): Date {
  if (value instanceof Date) {
    if (Number.isNaN(value.getTime())) {
      throw new RangeError("Invalid date.");
    }
    return new Date(
      Date.UTC(value.getUTCFullYear(), value.getUTCMonth(), value.getUTCDate()),
    );
  }
  const trimmed = value.trim();
  if (!/^\d{4}-\d{2}-\d{2}$/.test(trimmed)) {
    throw new RangeError(`Invalid date value: ${value}`);
  }
  const parsed = new Date(`${trimmed}T00:00:00.000Z`);
  if (
    Number.isNaN(parsed.getTime()) ||
    parsed.toISOString().slice(0, 10) !== trimmed
  ) {
    throw new RangeError(`Invalid date value: ${value}`);
  }
  return parsed;
}

export function dateKey(value: DateInput): string {
  return toUtcDate(value).toISOString().slice(0, 10);
}

/** Maps a UTC calendar date to ISO weekday numbers (1=Mon..7=Sun). */
function isoWeekday(date: Date): number {
  const day = date.getUTCDay();
  return day === 0 ? 7 : day;
}

export function countCalendarDays(start: DateInput, end: DateInput): number {
  const startDate = toUtcDate(start);
  const endDate = toUtcDate(end);
  if (endDate.getTime() < startDate.getTime()) return 0;
  return Math.round((endDate.getTime() - startDate.getTime()) / MS_PER_DAY) + 1;
}

export function countWorkingDays(input: {
  start: DateInput;
  end: DateInput;
  workingWeek?: readonly number[];
  holidays?: readonly string[];
}): number {
  const startDate = toUtcDate(input.start);
  const endDate = toUtcDate(input.end);
  if (endDate.getTime() < startDate.getTime()) return 0;
  const workingWeek = new Set(
    (input.workingWeek ?? DEFAULT_WORKING_WEEK).map((day) => Number(day)),
  );
  const holidays = new Set(
    (input.holidays ?? []).map((holiday) => {
      const trimmed = holiday.trim();
      return trimmed.length >= 10 ? trimmed.slice(0, 10) : trimmed;
    }),
  );
  let count = 0;
  for (
    let cursor = startDate.getTime();
    cursor <= endDate.getTime();
    cursor += MS_PER_DAY
  ) {
    const current = new Date(cursor);
    if (!workingWeek.has(isoWeekday(current))) continue;
    if (holidays.has(current.toISOString().slice(0, 10))) continue;
    count += 1;
  }
  return count;
}

export type ProrationInput = {
  base: MoneyInput;
  startDate: DateInput;
  endDate?: DateInput | null;
  periodStart: DateInput;
  periodEnd: DateInput;
  method?: ProrationMethod;
  workingWeek?: readonly number[];
  holidays?: readonly string[];
  unpaidLeaveDays?: MoneyInput;
};

export type ProrationResult = CalcResult & {
  prorated: boolean;
  workedDays: Prisma.Decimal;
  periodWorkingDays: Prisma.Decimal;
};

/**
 * Prorates a monthly amount over the worked portion of the period.
 * workedDays = working days in [max(startDate, periodStart), min(endDate,
 * periodEnd)] (config working week minus holidays) minus unpaid leave days.
 * CALENDAR_DAYS swaps working-day counts for inclusive calendar-day counts.
 */
export function calculateProration(input: ProrationInput): ProrationResult {
  const method: ProrationMethod = input.method ?? "WORKING_DAYS";
  const periodStart = toUtcDate(input.periodStart);
  const periodEnd = toUtcDate(input.periodEnd);
  if (periodEnd.getTime() < periodStart.getTime()) {
    throw new RangeError("periodEnd must not be before periodStart.");
  }
  const employmentStart = toUtcDate(input.startDate);
  const employmentEnd = input.endDate ? toUtcDate(input.endDate) : periodEnd;
  const effectiveStart =
    employmentStart.getTime() > periodStart.getTime()
      ? employmentStart
      : periodStart;
  const effectiveEnd =
    employmentEnd.getTime() < periodEnd.getTime() ? employmentEnd : periodEnd;
  const workingWeek = input.workingWeek ?? DEFAULT_WORKING_WEEK;
  const holidays = input.holidays ?? [];

  const periodWorkingDaysRaw =
    method === "CALENDAR_DAYS"
      ? countCalendarDays(periodStart, periodEnd)
      : countWorkingDays({
          start: periodStart,
          end: periodEnd,
          workingWeek,
          holidays,
        });
  const rawWorkedDays =
    effectiveEnd.getTime() < effectiveStart.getTime()
      ? 0
      : method === "CALENDAR_DAYS"
        ? countCalendarDays(effectiveStart, effectiveEnd)
        : countWorkingDays({
            start: effectiveStart,
            end: effectiveEnd,
            workingWeek,
            holidays,
          });

  const base = toDecimal(input.base);
  if (base.isNegative()) {
    throw new RangeError("base must not be negative.");
  }
  const unpaidLeaveDays = toDecimal(input.unpaidLeaveDays ?? 0);
  if (unpaidLeaveDays.isNegative()) {
    throw new RangeError("unpaidLeaveDays must not be negative.");
  }

  const periodWorkingDays = new Prisma.Decimal(periodWorkingDaysRaw);
  let workedDays = new Prisma.Decimal(rawWorkedDays).minus(unpaidLeaveDays);
  if (workedDays.isNegative()) workedDays = new Prisma.Decimal(0);

  const amount =
    periodWorkingDaysRaw <= 0
      ? new Prisma.Decimal(0)
      : divideHalfUp(base.mul(workedDays), periodWorkingDays, 2);
  const prorated =
    periodWorkingDaysRaw <= 0 || workedDays.lessThan(periodWorkingDays);

  const trace: CalcTrace = {
    formula: "base * workedDays / periodWorkingDays",
    inputs: {
      base: base.toFixed(2),
      startDate: dateKey(employmentStart),
      endDate: dateKey(employmentEnd),
      periodStart: dateKey(periodStart),
      periodEnd: dateKey(periodEnd),
      method,
      workedDays: workedDays.toFixed(2),
      periodWorkingDays: periodWorkingDays.toFixed(2),
      unpaidLeaveDays: unpaidLeaveDays.toFixed(2),
    },
    result: decimalString(amount),
  };

  return {
    amount,
    trace,
    prorated,
    workedDays,
    periodWorkingDays,
  };
}
