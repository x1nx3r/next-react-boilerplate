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
