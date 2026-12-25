import { minutesToTime } from "@/lib/attendance/rules";
import type { AttendanceTab, ShiftView } from "./types";

export const ATTENDANCE_DAY_STATUS_VALUES = [
  "PRESENT",
  "LATE",
  "ABSENT",
  "LEAVE",
  "HOLIDAY",
  "EXCEPTION",
  "PENDING",
] as const;
export type AttendanceDayStatusValue =
  (typeof ATTENDANCE_DAY_STATUS_VALUES)[number];
export function isAttendanceDayStatus(
  value: string,
): value is AttendanceDayStatusValue {
  return (ATTENDANCE_DAY_STATUS_VALUES as readonly string[]).includes(value);
}
export const CORRECTION_STATUS_VALUES = [
  "PENDING",
  "APPROVED",
  "REJECTED",
  "RETURNED",
  "CANCELLED",
] as const;
export type CorrectionStatusValue = (typeof CORRECTION_STATUS_VALUES)[number];
export function isCorrectionStatus(
  value: string,
): value is CorrectionStatusValue {
  return (CORRECTION_STATUS_VALUES as readonly string[]).includes(value);
}
export function parseAttendanceTab(
  value: string | string[] | undefined,
): AttendanceTab {
  const candidate = Array.isArray(value) ? value[0] : value;
  if (
    candidate === "sites" ||
    candidate === "shifts" ||
    candidate === "schedules"
  ) {
    return candidate;
  }
  return "sites";
}

export function buildAttendanceHref(tab: AttendanceTab): string {
  return `/attendance?tab=${tab}`;
}

export function formatShiftRange(
  shift: Pick<ShiftView, "startMinute" | "endMinute">,
): string {
  return `${minutesToTime(shift.startMinute)}–${minutesToTime(shift.endMinute)}`;
}

export function parseOptionalNumber(value: unknown): number | null {
  if (value === null || value === undefined) return null;
  const trimmed = String(value).trim();
  if (trimmed === "") return null;
  return Number(trimmed);
}

export function parseRequiredNumber(value: unknown): number {
  if (value === null || value === undefined) return Number.NaN;
  const trimmed = String(value).trim();
  if (trimmed === "") return Number.NaN;
  return Number(trimmed);
}

type AttendanceDayKey = "1" | "2" | "3" | "4" | "5" | "6" | "7";

export function attendanceDayKey(day: number): AttendanceDayKey {
  const normalized = day >= 1 && day <= 7 ? Math.trunc(day) : 1;
  return String(normalized) as AttendanceDayKey;
}

export function translateAttendanceFieldError(
  message: string | undefined,
  translateValidation: (key: string) => string,
  translateAttendance: (key: string) => string,
): string | undefined {
  if (!message) return undefined;
  if (message.startsWith("validation.")) {
    return translateValidation(message.slice("validation.".length));
  }
  if (message.startsWith("attendance.")) {
    return translateAttendance(message.slice("attendance.".length));
  }
  return message;
}
export const LEAVE_REQUEST_STATUS_VALUES = [
  "DRAFT",
  "SUBMITTED",
  "IN_REVIEW",
  "APPROVED",
  "REJECTED",
  "RETURNED",
  "COMPLETED",
  "CANCELLED",
] as const;
export type LeaveRequestStatusValue =
  (typeof LEAVE_REQUEST_STATUS_VALUES)[number];
export function isLeaveRequestStatus(
  value: string,
): value is LeaveRequestStatusValue {
  return (LEAVE_REQUEST_STATUS_VALUES as readonly string[]).includes(value);
}
export const ATTENDANCE_EXCEPTION_STATUS_VALUES = [
  "OPEN",
  "PENDING",
  "APPROVED",
  "REJECTED",
  "CANCELLED",
] as const;
export type AttendanceExceptionStatusValue =
  (typeof ATTENDANCE_EXCEPTION_STATUS_VALUES)[number];
export function isAttendanceExceptionStatus(
  value: string,
): value is AttendanceExceptionStatusValue {
  return (ATTENDANCE_EXCEPTION_STATUS_VALUES as readonly string[]).includes(
    value,
  );
}
export const ATTENDANCE_EXCEPTION_TYPE_VALUES = [
  "MISSING_IN",
  "MISSING_OUT",
] as const;
export function isAttendanceExceptionType(
  value: string,
): value is (typeof ATTENDANCE_EXCEPTION_TYPE_VALUES)[number] {
  return (ATTENDANCE_EXCEPTION_TYPE_VALUES as readonly string[]).includes(
    value,
  );
}
export const CORRECTION_TYPE_VALUES = [
  "MISSING_IN",
  "MISSING_OUT",
  "WRONG_TIME",
] as const;
export type CorrectionTypeValue = (typeof CORRECTION_TYPE_VALUES)[number];
export function isCorrectionType(value: string): value is CorrectionTypeValue {
  return (CORRECTION_TYPE_VALUES as readonly string[]).includes(value);
}
export const WORKFLOW_TASK_STATUS_VALUES = [
  "PENDING",
  "COMPLETED",
  "SKIPPED",
  "EXPIRED",
  "CANCELLED",
] as const;
export type WorkflowTaskStatusValue =
  (typeof WORKFLOW_TASK_STATUS_VALUES)[number];
export function isWorkflowTaskStatus(
  value: string,
): value is WorkflowTaskStatusValue {
  return (WORKFLOW_TASK_STATUS_VALUES as readonly string[]).includes(value);
}

export function generateClientRequestId(prefix = "attendance"): string {
  const cryptoApi = globalThis.crypto;
  if (cryptoApi && typeof cryptoApi.randomUUID === "function") {
    return cryptoApi.randomUUID();
  }
  return `${prefix}-${Date.now()}-${Math.random().toString(36).slice(2, 12)}`;
}
export const WORKFLOW_ACTION_TYPE_VALUES = [
  "SUBMIT",
  "APPROVE",
  "REJECT",
  "RETURN",
  "RESUBMIT",
  "CANCEL",
  "DELEGATE",
  "COMPLETE",
  "FORCE_CLOSE",
] as const;
export type WorkflowActionTypeValue =
  (typeof WORKFLOW_ACTION_TYPE_VALUES)[number];
export function isWorkflowActionType(
  value: string,
): value is WorkflowActionTypeValue {
  return (WORKFLOW_ACTION_TYPE_VALUES as readonly string[]).includes(value);
}
export function approvalTaskStatusTranslationKey(value: string): string | null {
  return isWorkflowTaskStatus(value) ? `taskStatuses.${value}` : null;
}
export function approvalActionTranslationKey(value: string): string | null {
  return isWorkflowActionType(value) ? `workflowActions.${value}` : null;
}
export function correctionStatusTranslationKey(value: string): string | null {
  return isCorrectionStatus(value) ? `correctionStatuses.${value}` : null;
}
export const WORKFLOW_STEP_KEYS = ["manager", "hrd", "hr_head"] as const;
export function workflowStepTranslationKey(
  value: string | null | undefined,
): string | null {
  if (typeof value !== "string") return null;
  const normalized = value.trim();
  if (!normalized) return null;
  return (WORKFLOW_STEP_KEYS as readonly string[]).includes(normalized)
    ? `stepKeys.${normalized}`
    : null;
}
