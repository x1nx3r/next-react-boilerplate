import {
  monthlyAccrualAmount,
  roundLeaveAmount,
} from "@/lib/attendance/leave-calc";

const DEFAULT_LEAVE_WORKING_WEEK = [1, 2, 3, 4, 5] as const;
const DEFAULT_LEAVE_APPROVAL_TIERS = ["MANAGER", "HRD"] as const;
export const MAX_LEAVE_RANGE_DAYS = 366;
const HOURS_PER_DAY = 8;

export type LeaveApprovalTierStep = {
  key: string;
  mode: "SEQUENTIAL";
  approverSource: "MANAGER" | "ROLE";
  roleCode?: string;
  slaHours?: number;
  escalateAfterHours?: number;
};

export type LeaveDateCalculationInput = {
  startDate: Date;
  endDate: Date;
  workingWeek: readonly number[];
  holidays: readonly string[];
  unit: "DAY" | "HOUR" | string;
  halfDay?: boolean;
  hours?: number;
};

export type LeaveDateCalculation = {
  daysRequested: number;
  leaveDates: Date[];
  perYear: Array<{ periodYear: number; days: number }>;
};

function pad2(value: number): string {
  return String(value).padStart(2, "0");
}

/** Formats a UTC-midnight calendar date as YYYY-MM-DD. */
export function formatCalendarDate(date: Date): string {
  return `${date.getUTCFullYear()}-${pad2(date.getUTCMonth() + 1)}-${pad2(date.getUTCDate())}`;
}

/** Returns the UTC-midnight Date for a valid YYYY-MM-DD string, else null. */
export function parseCalendarDate(value: unknown): Date | null {
  if (typeof value !== "string") return null;
  const text = value.trim();
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(text);
  if (!match) return null;
  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);
  if (year < 1900 || year > 2200 || month < 1 || month > 12) return null;
  const date = new Date(Date.UTC(year, month - 1, day));
  if (
    date.getUTCFullYear() !== year ||
    date.getUTCMonth() !== month - 1 ||
    date.getUTCDate() !== day
  ) {
    return null;
  }
  return date;
}

export function isCalendarDateString(value: unknown): boolean {
  return parseCalendarDate(value) !== null;
}

/** Normalizes a config working-week array to ISO weekdays (1=Mon..7=Sun). */
export function normalizeWorkingWeek(value: unknown): number[] {
  if (!Array.isArray(value)) return [...DEFAULT_LEAVE_WORKING_WEEK];
  const days = [
    ...new Set(
      value.filter(
        (item): item is number =>
          typeof item === "number" &&
          Number.isInteger(item) &&
          item >= 1 &&
          item <= 7,
      ),
    ),
  ].sort((a, b) => a - b);
  return days.length > 0 ? days : [...DEFAULT_LEAVE_WORKING_WEEK];
}

/** Normalizes configured holidays to canonical YYYY-MM-DD strings. */
export function normalizeLeaveHolidays(value: unknown): string[] {
  if (!Array.isArray(value)) return [];
  const holidays = new Set<string>();
  for (const item of value) {
    const parsed = parseCalendarDate(item);
    if (parsed) holidays.add(formatCalendarDate(parsed));
  }
  return [...holidays].sort();
}

/** ISO weekday: 1=Monday..7=Sunday. */
function isoWeekday(date: Date): number {
  const jsDay = date.getUTCDay();
  return jsDay === 0 ? 7 : jsDay;
}

/** Returns true when the eligible list is empty or matches the code. */
export function isLeaveEmploymentTypeEligible(
  eligibleEmploymentTypes: readonly string[],
  employmentTypeCode: string | null | undefined,
): boolean {
  if (eligibleEmploymentTypes.length === 0) return true;
  const normalized = employmentTypeCode?.trim().toUpperCase();
  if (!normalized) return false;
  return eligibleEmploymentTypes.some(
    (code) => code.trim().toUpperCase() === normalized,
  );
}

type LeaveTypeAttachmentPolicy = {
  requiresAttachment: boolean;
  expiryPolicy?: unknown;
};

/**
 * Requires an attachment when the type demands one. An explicit
 * expiryPolicy.attachmentRequiredOverDays overrides requiresAttachment and
 * only applies above that many days (seeded SICK rule: > 2 days).
 */
export function isLeaveAttachmentRequired(
  leaveType: LeaveTypeAttachmentPolicy,
  daysRequested: number,
): boolean {
  const policy =
    leaveType.expiryPolicy &&
    typeof leaveType.expiryPolicy === "object" &&
    !Array.isArray(leaveType.expiryPolicy)
      ? (leaveType.expiryPolicy as Record<string, unknown>)
      : null;
  const threshold = policy?.attachmentRequiredOverDays;
  if (
    typeof threshold === "number" &&
    Number.isInteger(threshold) &&
    threshold >= 0
  ) {
    return daysRequested > threshold;
  }
  return leaveType.requiresAttachment === true;
}

/** No annual quota means the balance check is not enforced (SICK/UNPAID). */
export function isLeaveBalanceEnforced(leaveType: {
  annualQuota?: unknown;
}): boolean {
  return leaveType.annualQuota !== null && leaveType.annualQuota !== undefined;
}

/**
 * Computes working leave dates and per-year allocations. DAY leave counts
 * working weekdays minus configured company holidays; halfDay is only valid
 * for a single working day. HOUR leave is a single day with days = hours / 8.
 */
export function computeLeaveDateCalculation(
  input: LeaveDateCalculationInput,
): LeaveDateCalculation {
  const start = input.startDate;
  const end = input.endDate;
  if (
    !(start instanceof Date) ||
    !(end instanceof Date) ||
    Number.isNaN(start.getTime()) ||
    Number.isNaN(end.getTime())
  ) {
    return { daysRequested: 0, leaveDates: [], perYear: [] };
  }
  const startDay = Date.UTC(
    start.getUTCFullYear(),
    start.getUTCMonth(),
    start.getUTCDate(),
  );
  const endDay = Date.UTC(
    end.getUTCFullYear(),
    end.getUTCMonth(),
    end.getUTCDate(),
  );
  if (endDay < startDay) {
    return { daysRequested: 0, leaveDates: [], perYear: [] };
  }
  const spanDays = Math.floor((endDay - startDay) / 86_400_000) + 1;
  if (spanDays > MAX_LEAVE_RANGE_DAYS) {
    return { daysRequested: 0, leaveDates: [], perYear: [] };
  }
  const workingWeek = normalizeWorkingWeek(input.workingWeek);
  const holidays = new Set(normalizeLeaveHolidays(input.holidays));
  const isWorkingDate = (date: Date): boolean =>
    workingWeek.includes(isoWeekday(date)) &&
    !holidays.has(formatCalendarDate(date));

  if (input.unit === "HOUR") {
    if (spanDays !== 1) {
      return { daysRequested: 0, leaveDates: [], perYear: [] };
    }
    const hours = input.hours;
    if (
      typeof hours !== "number" ||
      !Number.isFinite(hours) ||
      hours <= 0 ||
      hours > 24
    ) {
      return { daysRequested: 0, leaveDates: [], perYear: [] };
    }
    const date = new Date(startDay);
    if (!isWorkingDate(date)) {
      return { daysRequested: 0, leaveDates: [], perYear: [] };
    }
    const days = roundLeaveAmount(hours / HOURS_PER_DAY);
    if (days <= 0) {
      return { daysRequested: 0, leaveDates: [], perYear: [] };
    }
    return {
      daysRequested: days,
      leaveDates: [date],
      perYear: [{ periodYear: date.getUTCFullYear(), days }],
    };
  }

  if (input.halfDay === true) {
    if (spanDays !== 1) {
      return { daysRequested: 0, leaveDates: [], perYear: [] };
    }
    const date = new Date(startDay);
    if (!isWorkingDate(date)) {
      return { daysRequested: 0, leaveDates: [], perYear: [] };
    }
    return {
      daysRequested: 0.5,
      leaveDates: [date],
      perYear: [{ periodYear: date.getUTCFullYear(), days: 0.5 }],
    };
  }

  const leaveDates: Date[] = [];
  const perYearMap = new Map<number, number>();
  for (let offset = 0; offset < spanDays; offset += 1) {
    const date = new Date(startDay + offset * 86_400_000);
    if (!isWorkingDate(date)) continue;
    leaveDates.push(date);
    const year = date.getUTCFullYear();
    perYearMap.set(year, (perYearMap.get(year) ?? 0) + 1);
  }
  if (leaveDates.length === 0) {
    return { daysRequested: 0, leaveDates: [], perYear: [] };
  }
  const perYear = [...perYearMap.entries()]
    .sort(([a], [b]) => a - b)
    .map(([periodYear, days]) => ({
      periodYear,
      days: roundLeaveAmount(days),
    }));
  const daysRequested = roundLeaveAmount(
    perYear.reduce((total, entry) => total + entry.days, 0),
  );
  return { daysRequested, leaveDates, perYear };
}

/**
 * Projects the leave grant available for a future period year when no balance
 * row exists yet (for example, a leave request that crosses into next year
 * before the next accrual job has run). Returns null when the type has no
 * enforced quota or the year is not in the future.
 */
export function projectedLeaveAvailable(input: {
  periodYear: number;
  currentYear: number;
  annualQuota: number | null;
  accrualMethod: string | null | undefined;
  latestLeaveDateInYear?: Date | null;
}): number | null {
  if (
    input.periodYear <= input.currentYear ||
    input.annualQuota === null ||
    !Number.isFinite(input.annualQuota) ||
    input.annualQuota <= 0
  ) {
    return null;
  }
  if (input.accrualMethod === "MONTHLY") {
    const month = input.latestLeaveDateInYear
      ? input.latestLeaveDateInYear.getUTCMonth() + 1
      : 1;
    return Math.min(
      input.annualQuota,
      roundLeaveAmount(monthlyAccrualAmount(input.annualQuota) * month),
    );
  }
  return input.annualQuota;
}

/** Validates that a half-day flag is only used on a single DAY request. */
export function isHalfDayValidForRange(
  startDate: Date,
  endDate: Date,
): boolean {
  return formatCalendarDate(startDate) === formatCalendarDate(endDate);
}

/**
 * Maps configured approval tiers to WorkflowDefinition steps. Empty tiers
 * produce zero steps so the workflow engine auto-approves immediately.
 */
export function buildLeaveApprovalTierSteps(
  value: unknown,
): LeaveApprovalTierStep[] {
  let tiers: unknown[] | null = null;
  if (value === null || value === undefined) {
    tiers = [...DEFAULT_LEAVE_APPROVAL_TIERS];
  } else if (Array.isArray(value)) {
    tiers = value;
  } else {
    throw new Error("approval_tiers_invalid");
  }
  const steps: LeaveApprovalTierStep[] = [];
  const seen = new Set<string>();
  for (const raw of tiers) {
    const tier =
      typeof raw === "string" ? raw.trim().toUpperCase() : String(raw);
    if (tier === "MANAGER") {
      if (seen.has("manager")) continue;
      seen.add("manager");
      steps.push({
        key: "manager",
        mode: "SEQUENTIAL",
        approverSource: "MANAGER",
        slaHours: 48,
      });
    } else if (tier === "HRD") {
      if (seen.has("hrd")) continue;
      seen.add("hrd");
      steps.push({
        key: "hrd",
        mode: "SEQUENTIAL",
        approverSource: "ROLE",
        roleCode: "HRIS-ROLE-003",
        slaHours: 72,
        escalateAfterHours: 96,
      });
    } else if (tier === "HR_HEAD") {
      if (seen.has("hr_head")) continue;
      seen.add("hr_head");
      steps.push({
        key: "hr_head",
        mode: "SEQUENTIAL",
        approverSource: "ROLE",
        roleCode: "LEAVE_HR_HEAD",
        slaHours: 72,
      });
    } else {
      throw new Error("approval_tiers_invalid");
    }
  }
  return steps;
}

/** Calendar date (YYYY-MM-DD) for "today" in the given timezone. */
export function todayCalendarDateInTimeZone(
  now: Date,
  timeZone: string,
): string {
  let tz = timeZone && timeZone.trim().length > 0 ? timeZone.trim() : "UTC";
  let parts: Intl.DateTimeFormatPart[];
  try {
    parts = new Intl.DateTimeFormat("en-US", {
      timeZone: tz,
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
    }).formatToParts(now);
  } catch {
    tz = "UTC";
    parts = new Intl.DateTimeFormat("en-US", {
      timeZone: tz,
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
    }).formatToParts(now);
  }
  const year = parts.find((part) => part.type === "year")?.value ?? "1970";
  const month = parts.find((part) => part.type === "month")?.value ?? "01";
  const day = parts.find((part) => part.type === "day")?.value ?? "01";
  return `${year}-${month}-${day}`;
}
