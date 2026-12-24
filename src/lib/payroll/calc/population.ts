import type { PopulationEligibility } from "@/generated/prisma/client";
import { toUtcDate, type DateInput } from "@/lib/payroll/calc/proration";

export type PopulationEmploymentRecord = {
  employeeId: string;
  startDate: DateInput;
  endDate?: DateInput | null;
  status: string;
  statusEffectiveAt?: DateInput | null;
};

export type PopulationWindow = {
  periodStart: DateInput;
  periodEnd: DateInput;
  cutOffDate?: DateInput | null;
};

export type PopulationMember = {
  employeeId: string;
  eligibility: PopulationEligibility;
};

const EXCLUDED_STATUSES = new Set(["PREBOARDING", "ARCHIVED"]);

function isBefore(left: Date, right: Date): boolean {
  return left.getTime() < right.getTime();
}

function isAfter(left: Date, right: Date): boolean {
  return left.getTime() > right.getTime();
}
/**
 * Effective employment end date: explicit endDate wins, otherwise a
 * TERMINATED employment ends on statusEffectiveAt (W1.3 resignation events
 * set statusEffectiveAt and leave endDate null).
 */
export function resolveEmploymentEndDate(record: {
  endDate?: DateInput | null;
  status: string;
  statusEffectiveAt?: DateInput | null;
}): Date | null {
  if (record.endDate) return toUtcDate(record.endDate);
  if (record.status === "TERMINATED" && record.statusEffectiveAt) {
    return toUtcDate(record.statusEffectiveAt);
  }
  return null;
}
/**
 * Classifies one employment against the period window:
 * - excluded when preboarding/archived, started after cutOffDate, or
 *   terminated before the period start;
 * - RESIGNER when terminated inside the period;
 * - JOINER when the employment started inside the period;
 * - ELIGIBLE otherwise.
 */
export function classifyPopulationEligibility(
  record: PopulationEmploymentRecord,
  window: PopulationWindow,
): PopulationEligibility | null {
  if (EXCLUDED_STATUSES.has(record.status)) return null;
  const periodStart = toUtcDate(window.periodStart);
  const periodEnd = toUtcDate(window.periodEnd);
  const cutOffDate = window.cutOffDate
    ? toUtcDate(window.cutOffDate)
    : periodEnd;
  const startDate = toUtcDate(record.startDate);
  if (isAfter(startDate, cutOffDate)) return null;
  const terminationDate = resolveEmploymentEndDate(record);
  if (terminationDate && isBefore(terminationDate, periodStart)) return null;
  if (
    terminationDate &&
    !isBefore(terminationDate, periodStart) &&
    !isAfter(terminationDate, periodEnd)
  ) {
    return "RESIGNER";
  }
  if (isAfter(startDate, periodStart) && !isAfter(startDate, periodEnd)) {
    return "JOINER";
  }
  return "ELIGIBLE";
}

/** Builds a deterministically ordered population list (employeeId asc). */
export function buildPopulationList(
  records: readonly PopulationEmploymentRecord[],
  window: PopulationWindow,
): PopulationMember[] {
  const members: PopulationMember[] = [];
  for (const record of records) {
    const eligibility = classifyPopulationEligibility(record, window);
    if (!eligibility) continue;
    members.push({ employeeId: record.employeeId, eligibility });
  }
  members.sort((left, right) =>
    left.employeeId.localeCompare(right.employeeId),
  );
  return members;
}
