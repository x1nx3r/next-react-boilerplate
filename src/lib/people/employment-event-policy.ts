import { domainError } from "@/lib/platform/errors";
import { employeeModuleError } from "@/lib/people/employee-errors";
import { addUtcDays } from "@/lib/people/org-schemas";

export const CREATE_EMPLOYMENT_EVENT_TYPES = [
  "PROMOTION",
  "TRANSFER",
  "MANAGER_CHANGE",
  "COMPANY_CHANGE",
  "CONTRACT_CHANGE",
  "STATUS_CHANGE",
  "PROBATION_CONFIRM",
  "RESIGNATION",
] as const;
export const EMPLOYMENT_STATUS_VALUES = [
  "PREBOARDING",
  "PROBATION",
  "ACTIVE",
  "NOTICE_PERIOD",
  "TERMINATED",
  "ARCHIVED",
] as const;
export type EmploymentStatusValue = (typeof EMPLOYMENT_STATUS_VALUES)[number];

const DOCUMENT_REQUIRED_TYPES: ReadonlySet<string> = new Set([
  "PROMOTION",
  "TRANSFER",
  "COMPANY_CHANGE",
]);

const EFFECTIVE_DATE_MAX_BACKDATE_DAYS = 30;

const TRANSITIONS: Record<
  EmploymentStatusValue,
  readonly EmploymentStatusValue[]
> = {
  PREBOARDING: ["PROBATION", "ACTIVE"],
  PROBATION: ["ACTIVE", "NOTICE_PERIOD", "TERMINATED"],
  ACTIVE: ["NOTICE_PERIOD", "TERMINATED"],
  NOTICE_PERIOD: ["TERMINATED", "ACTIVE"],
  TERMINATED: ["ARCHIVED"],
  ARCHIVED: [],
};

export function utcDateOnly(date: Date): Date {
  return new Date(
    Date.UTC(date.getUTCFullYear(), date.getUTCMonth(), date.getUTCDate()),
  );
}

function localDateOnly(date: Date, timeZone?: string | null): Date {
  if (!timeZone) return utcDateOnly(date);
  try {
    const parts = new Intl.DateTimeFormat("en-US", {
      timeZone,
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
    }).formatToParts(date);
    const value = (type: string): number => {
      const part = parts.find((entry) => entry.type === type)?.value;
      return part ? Number(part) : Number.NaN;
    };
    const year = value("year");
    const month = value("month");
    const day = value("day");
    if (
      Number.isFinite(year) &&
      Number.isFinite(month) &&
      Number.isFinite(day)
    ) {
      return new Date(Date.UTC(year, month - 1, day));
    }
  } catch {
    // Unknown or invalid time zones fall back to UTC.
  }
  return utcDateOnly(date);
}

/**
 * Effective dates may be today or future. Dates older than 30 days before
 * today are rejected with EFFECTIVE_DATE_INVALID. Returns the UTC midnight
 * calendar date. "Today" is evaluated in the supplied tenant/company
 * timezone when provided, falling back to UTC.
 */
export function validateEffectiveDate(
  effectiveDate: Date,
  now: Date = new Date(),
  timeZone?: string | null,
): Date {
  if (
    !(effectiveDate instanceof Date) ||
    Number.isNaN(effectiveDate.getTime())
  ) {
    throw employeeModuleError(
      "EFFECTIVE_DATE_INVALID",
      422,
      { effectiveDate: "invalid_date" },
      "Effective date is invalid.",
    );
  }
  const dateOnly = utcDateOnly(effectiveDate);
  const today = localDateOnly(now, timeZone);
  const earliest = addUtcDays(today, -EFFECTIVE_DATE_MAX_BACKDATE_DAYS);
  if (dateOnly.getTime() < earliest.getTime()) {
    throw employeeModuleError(
      "EFFECTIVE_DATE_INVALID",
      422,
      { effectiveDate: "too_old" },
      "Effective date cannot be more than 30 days in the past.",
    );
  }
  return dateOnly;
}

export function isEffectiveDateDue(
  effectiveDate: Date,
  now: Date = new Date(),
  timeZone?: string | null,
): boolean {
  return (
    utcDateOnly(effectiveDate).getTime() <=
    localDateOnly(now, timeZone).getTime()
  );
}

export function requiresEventDocument(eventType: string): boolean {
  return DOCUMENT_REQUIRED_TYPES.has(eventType);
}

export function assertEventDocument(
  eventType: string,
  documentId: string | null | undefined,
): void {
  if (!requiresEventDocument(eventType)) return;
  if (typeof documentId !== "string" || documentId.trim().length === 0) {
    throw employeeModuleError(
      "EVENT_DOCUMENT_REQUIRED",
      422,
      { documentId: "required" },
      "A supporting document is required for this event type.",
    );
  }
}

export function assertEmploymentTransition(
  from: EmploymentStatusValue,
  to: EmploymentStatusValue,
): void {
  if (from === to || !TRANSITIONS[from]?.includes(to)) {
    throw employeeModuleError(
      "CONFLICT_STATE",
      409,
      { status: "invalid_transition" },
      "State transition is not allowed.",
    );
  }
}

export function resolveResignationStatus(
  status: string | null | undefined,
): EmploymentStatusValue {
  if (status === undefined || status === null || status === "") {
    return "NOTICE_PERIOD";
  }
  if (status !== "NOTICE_PERIOD" && status !== "TERMINATED") {
    throw domainError("VALIDATION_FAILED", {
      status: "must_be_notice_period_or_terminated",
    });
  }
  return status;
}
