import {
  addDaysToDateOnly,
  dateOnlyStringFromUtcDate,
  isoWeekdayForDateOnly,
  localMidnightUtc,
  resolveWorkDateForInstant,
} from "./time";

export const WFH_QUOTA_PERIODS = ["MONTHLY", "WEEKLY"] as const;
export type WfhQuotaPeriodValue = (typeof WFH_QUOTA_PERIODS)[number];

export function normalizeWfhQuotaPeriod(value: unknown): WfhQuotaPeriodValue {
  return typeof value === "string" && value.trim().toUpperCase() === "WEEKLY"
    ? "WEEKLY"
    : "MONTHLY";
}

/**
 * Calendar window for WFH quota counting: calendar month or Monday-first
 * calendar week. Quotas reset each window (no carry-forward).
 */
export function wfhQuotaWindow(
  workDate: string,
  period: WfhQuotaPeriodValue,
): { start: string; endExclusive: string } {
  if (period === "WEEKLY") {
    const weekday = isoWeekdayForDateOnly(workDate);
    const start = addDaysToDateOnly(workDate, -(weekday - 1));
    return { start, endExclusive: addDaysToDateOnly(start, 7) };
  }
  const parts = workDate.split("-").map(Number);
  const year = parts[0] ?? 1970;
  const month = parts[1] ?? 1;
  const start = `${String(year).padStart(4, "0")}-${String(month).padStart(2, "0")}-01`;
  const nextMonth = new Date(Date.UTC(year, month, 1));
  return {
    start,
    endExclusive: dateOnlyStringFromUtcDate(nextMonth),
  };
}

export async function countUsedWfhDaysInPeriod(
  db: {
    attendanceEvent: {
      findMany(args: {
        where: Record<string, unknown>;
        select: { occurredAt: true };
      }): Promise<Array<{ occurredAt: Date }>>;
    };
  },
  input: {
    tenantId: string;
    employeeId: string;
    workDate: string;
    timezone: string;
    shift: { crossesMidnight: boolean; endMinute: number } | null;
    period: WfhQuotaPeriodValue;
  },
): Promise<number> {
  const window = wfhQuotaWindow(input.workDate, input.period);
  const events = await db.attendanceEvent.findMany({
    where: {
      tenantId: input.tenantId,
      employeeId: input.employeeId,
      workMode: "WFH",
      normalizedStatus: "VALID",
      occurredAt: {
        gte: localMidnightUtc(window.start, input.timezone),
        lt: localMidnightUtc(window.endExclusive, input.timezone),
      },
    },
    select: { occurredAt: true },
  });
  const dates = new Set<string>();
  for (const event of events) {
    const resolved = resolveWorkDateForInstant(
      event.occurredAt,
      input.timezone,
      input.shift,
    );
    if (
      resolved >= window.start &&
      resolved < window.endExclusive &&
      resolved !== input.workDate
    ) {
      dates.add(resolved);
    }
  }
  return dates.size;
}
