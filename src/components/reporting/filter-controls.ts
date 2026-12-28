export type ReportFilterSelectOption = {
  value: string;
  labelKey: string;
};

const EMPLOYMENT_STATUSES = [
  "PREBOARDING",
  "PROBATION",
  "ACTIVE",
  "NOTICE_PERIOD",
  "TERMINATED",
  "ARCHIVED",
] as const;

const ATTENDANCE_DAY_STATUSES = [
  "PRESENT",
  "LATE",
  "ABSENT",
  "LEAVE",
  "HOLIDAY",
  "EXCEPTION",
  "PENDING",
] as const;

const LEAVE_REQUEST_STATUSES = [
  "DRAFT",
  "SUBMITTED",
  "IN_REVIEW",
  "APPROVED",
  "REJECTED",
  "RETURNED",
  "COMPLETED",
  "CANCELLED",
] as const;

const APPLICATION_STATUSES = [
  "IN_PROGRESS",
  "HIRED",
  "REJECTED",
  "WITHDRAWN",
] as const;

const CANDIDATE_STATUSES = ["ACTIVE", "ARCHIVED"] as const;
const GAP_STATUSES = ["OPEN", "ACKNOWLEDGED", "RESOLVED"] as const;
const PAYROLL_RUN_STATUSES = ["FINALIZED", "PAID"] as const;

function options(
  values: readonly string[],
  labelPrefix: string,
): ReportFilterSelectOption[] {
  return values.map((value) => ({
    value,
    labelKey: `${labelPrefix}.${value}`,
  }));
}

/**
 * Report-specific enum filters rendered as selects instead of free-text
 * inputs. Returns null when the filter is not a bounded enum for the report.
 */
export function reportFilterSelectOptions(
  reportKey: string,
  filterKey: string,
): ReportFilterSelectOption[] | null {
  if (filterKey === "status") {
    if (
      reportKey === "employee.directory" ||
      reportKey === "employee.headcount"
    ) {
      return options(EMPLOYMENT_STATUSES, "people.statuses");
    }
    if (reportKey === "attendance.recap") {
      return options(ATTENDANCE_DAY_STATUSES, "attendance.daysPage.statuses");
    }
    if (reportKey === "leave.recap") {
      return options(LEAVE_REQUEST_STATUSES, "me.leave.statuses");
    }
    if (reportKey === "payroll.summary") {
      return options(PAYROLL_RUN_STATUSES, "payroll.statuses");
    }
    if (reportKey === "hiring.pipeline") {
      return options(APPLICATION_STATUSES, "hiring.enums.applicationStatus");
    }
    if (reportKey === "hiring.candidates") {
      return [
        ...options(CANDIDATE_STATUSES, "hiring.enums.candidateStatus"),
        ...options(APPLICATION_STATUSES, "hiring.enums.applicationStatus"),
      ];
    }
    if (reportKey === "performance.competency_gap") {
      return options(GAP_STATUSES, "performance.enums.gapStatus");
    }
  }
  return null;
}
