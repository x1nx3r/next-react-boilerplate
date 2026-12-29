import {
  addDaysToDateOnly,
  localDateTimeToUtc,
  localDateString,
  localMinutesOfInstant,
} from "@/lib/attendance/time";
import type {
  AttendanceDayView,
  AttendanceEventView,
} from "@/lib/attendance/serialize";

export type CorrectionCategory = "MISSING" | "WRONG_TIME";
export type CorrectionPunchKind = "MISSING_IN" | "MISSING_OUT";
export type CorrectionTargetPunch = "CLOCK_IN" | "CLOCK_OUT";
export type CorrectionPhotoClientError =
  "required" | "invalid" | "too_large" | null;

export const CORRECTION_PHOTO_MIME_TYPES = ["image/jpeg", "image/png"] as const;

/** Normalizes a browser File type, deriving it from the name when absent. */
export function normalizeCorrectionPhotoMime(
  mimeType: string,
  fileName = "",
): "image/jpeg" | "image/png" | null {
  const normalized = mimeType.trim().toLowerCase();
  if (normalized === "image/jpeg" || normalized === "image/jpg") {
    return "image/jpeg";
  }
  if (normalized === "image/png") return "image/png";
  if (normalized && normalized !== "application/octet-stream") return null;
  const lower = fileName.trim().toLowerCase();
  if (lower.endsWith(".jpg") || lower.endsWith(".jpeg")) return "image/jpeg";
  if (lower.endsWith(".png")) return "image/png";
  return null;
}

export function validateCorrectionPhotoClient(
  file: { name: string; type: string; size: number } | null | undefined,
  maxBytes: number,
): CorrectionPhotoClientError {
  if (!file) return "required";
  if (!Number.isFinite(file.size) || file.size <= 0) return "invalid";
  if (file.size > maxBytes) return "too_large";
  if (!normalizeCorrectionPhotoMime(file.type, file.name)) return "invalid";
  return null;
}

export type CorrectionDayContext = {
  day: AttendanceDayView | null;
  events: readonly AttendanceEventView[];
  clockInEvent: AttendanceEventView | null;
  clockOutEvent: AttendanceEventView | null;
  hasClockIn: boolean;
  hasClockOut: boolean;
  hasBothPunches: boolean;
  clockInAt: string | null;
  clockOutAt: string | null;
};

function sortByOccurredAt(
  events: readonly AttendanceEventView[],
): AttendanceEventView[] {
  return [...events].sort(
    (left, right) =>
      new Date(left.occurredAt).getTime() -
        new Date(right.occurredAt).getTime() || left.id.localeCompare(right.id),
  );
}

/**
 * Derives existing punch context for a work date. AttendanceDay is the
 * computed source of truth for displayed times; events supply the record ids
 * needed to link a wrong-time correction to the right punch.
 */
export function buildCorrectionDayContext(
  day: AttendanceDayView | null,
  events: readonly AttendanceEventView[],
): CorrectionDayContext {
  const clockIns = sortByOccurredAt(
    events.filter((event) => event.eventType === "CLOCK_IN"),
  );
  const clockOuts = sortByOccurredAt(
    events.filter((event) => event.eventType === "CLOCK_OUT"),
  );
  const clockInEvent = clockIns[0] ?? null;
  const clockOutEvent = clockOuts.at(-1) ?? null;
  const clockInAt = day?.clockInAt ?? clockInEvent?.occurredAt ?? null;
  const clockOutAt = day?.clockOutAt ?? clockOutEvent?.occurredAt ?? null;
  const hasClockIn = Boolean(clockInAt);
  const hasClockOut = Boolean(clockOutAt);
  return {
    day,
    events,
    clockInEvent,
    clockOutEvent,
    hasClockIn,
    hasClockOut,
    hasBothPunches: hasClockIn && hasClockOut,
    clockInAt,
    clockOutAt,
  };
}

export function parseTimeOfDay(value: string): number | null {
  const match = /^([01]\d|2[0-3]):([0-5]\d)$/.exec(value.trim());
  if (!match) return null;
  return Number(match[1]) * 60 + Number(match[2]);
}

/**
 * Turns a work date + wall-clock time into the UTC instant submitted to the
 * server. Clock-out times earlier than the existing clock-in time are treated
 * as overnight and placed on the following calendar day.
 */
export function buildCorrectionProposedTime(input: {
  workDate: string;
  time: string;
  timezone: string;
  punch: CorrectionTargetPunch;
  clockInAt: string | null;
}): string | null {
  const minutes = parseTimeOfDay(input.time);
  if (minutes === null) return null;
  let targetDate = input.workDate;
  if (input.punch === "CLOCK_OUT" && input.clockInAt) {
    const clockIn = new Date(input.clockInAt);
    if (
      !Number.isNaN(clockIn.getTime()) &&
      localDateString(clockIn, input.timezone) === input.workDate
    ) {
      const clockInMinutes = localMinutesOfInstant(clockIn, input.timezone);
      if (minutes < clockInMinutes) {
        targetDate = addDaysToDateOnly(input.workDate, 1);
      }
    }
  }
  return localDateTimeToUtc(targetDate, minutes, input.timezone).toISOString();
}

export function formatTimeInTimeZone(
  value: string | null | undefined,
  timezone: string,
  localeTag: string,
): string {
  if (!value) return "—";
  const parsed = new Date(value);
  if (Number.isNaN(parsed.getTime())) return "—";
  return new Intl.DateTimeFormat(localeTag, {
    hour: "2-digit",
    minute: "2-digit",
    timeZone: timezone,
  }).format(parsed);
}
