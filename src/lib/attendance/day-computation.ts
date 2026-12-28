import type {
  AttendanceDayStatus,
  AttendanceEventType,
  WorkMode,
  GeofenceResult,
} from "@/generated/prisma/client";
import {
  isoWeekdayForDateOnly,
  nextLocalMidnightUtc,
  shiftEndInstantUtc,
  shiftStartInstantUtc,
} from "./time";

export type ShiftComputationInput = {
  startMinute: number;
  endMinute: number;
  crossesMidnight: boolean;
  breakMinutes: number;
  lateToleranceMinutes: number;
};

export type DayEventInput = {
  eventType: AttendanceEventType;
  occurredAt: Date;
  workMode?: WorkMode | null;
  geofenceResult?: GeofenceResult | null;
  normalizedStatus?: string | null;
};

export type ComputeAttendanceDayInput = {
  workDate: string;
  timeZone: string;
  shift: ShiftComputationInput | null;
  hasSchedule: boolean;
  workDays: readonly number[];
  isHoliday: boolean;
  hasApprovedLeave: boolean;
  events: readonly DayEventInput[];
  now: Date;
};

export type NonWorkingDayKind = "PUBLIC_HOLIDAY" | "WEEKLY_OFF" | "LEAVE";

export type WorkDayStatus = {
  isWorkingDay: boolean;
  nonWorkingKind: NonWorkingDayKind | null;
  leaveTypeName: string | null;
};

export function classifyNonWorkingDayKind(input: {
  hasApprovedLeave: boolean;
  isHoliday: boolean;
  isWorkingWeekday: boolean;
}): NonWorkingDayKind | null {
  if (input.hasApprovedLeave) return "LEAVE";
  if (input.isHoliday) return "PUBLIC_HOLIDAY";
  if (!input.isWorkingWeekday) return "WEEKLY_OFF";
  return null;
}

export type ComputedAttendanceDay = {
  workDate: string;
  timezone: string;
  clockInAt: Date | null;
  clockOutAt: Date | null;
  workedMinutes: number;
  lateMinutes: number;
  overtimeMinutes: number;
  dayStatus: AttendanceDayStatus;
  workMode: WorkMode | null;
  geofenceResult: GeofenceResult | null;
};

const VALID_EVENT_STATUSES = new Set(["VALID", "EXCEPTION"]);

function isUsableEvent(event: DayEventInput): boolean {
  if (!event?.occurredAt || Number.isNaN(event.occurredAt.getTime())) {
    return false;
  }
  if (!event.normalizedStatus) return true;
  return VALID_EVENT_STATUSES.has(event.normalizedStatus);
}

function isWorkingDayFor(
  workDate: string,
  workDays: readonly number[],
): boolean {
  if (workDays.length === 0) return false;
  return workDays.includes(isoWeekdayForDateOnly(workDate));
}

/**
 * Pure attendance day calculation per docs/hris/11 §4. Overtime is never
 * computed (BR-070); `overtimeMinutes` is always 0.
 */
export function computeAttendanceDay(
  input: ComputeAttendanceDayInput,
): ComputedAttendanceDay {
  const events = input.events.filter(isUsableEvent);
  const clockIns = events
    .filter((event) => event.eventType === "CLOCK_IN")
    .map((event) => event.occurredAt)
    .sort((a, b) => a.getTime() - b.getTime());
  const clockOuts = events
    .filter((event) => event.eventType === "CLOCK_OUT")
    .map((event) => event.occurredAt)
    .sort((a, b) => a.getTime() - b.getTime());
  const clockInAt = clockIns.length > 0 ? clockIns[0] : null;
  const clockOutAt =
    clockOuts.length > 0 ? clockOuts[clockOuts.length - 1] : null;
  const decidingEvent =
    events.find((event) => event.eventType === "CLOCK_IN") ??
    events.find((event) => event.eventType === "CLOCK_OUT") ??
    null;
  const workMode = decidingEvent?.workMode ?? null;
  const geofenceResult = decidingEvent?.geofenceResult ?? null;
  const base: ComputedAttendanceDay = {
    workDate: input.workDate,
    timezone: input.timeZone,
    clockInAt,
    clockOutAt,
    workedMinutes: 0,
    lateMinutes: 0,
    overtimeMinutes: 0,
    dayStatus: "PENDING",
    workMode,
    geofenceResult,
  };

  if (input.hasApprovedLeave) {
    const workedMinutes =
      clockInAt && clockOutAt
        ? computeWorkedMinutes(clockInAt, clockOutAt, input.shift)
        : 0;
    return {
      ...base,
      workedMinutes,
      dayStatus: "LEAVE",
    };
  }

  if (events.length === 0) {
    if (input.isHoliday || !isWorkingDayFor(input.workDate, input.workDays)) {
      return { ...base, dayStatus: "HOLIDAY" };
    }
    const dayClosedAt = input.shift
      ? shiftEndInstantUtc(input.workDate, input.shift, input.timeZone)
      : nextLocalMidnightUtc(input.workDate, input.timeZone);
    return {
      ...base,
      dayStatus:
        input.now.getTime() >= dayClosedAt.getTime() ? "ABSENT" : "PENDING",
    };
  }

  if (!input.hasSchedule) {
    return {
      ...base,
      workedMinutes:
        clockInAt && clockOutAt
          ? computeWorkedMinutes(clockInAt, clockOutAt, input.shift)
          : 0,
      dayStatus: "EXCEPTION",
    };
  }

  if (!clockInAt || !clockOutAt) {
    if (clockInAt && !clockOutAt) {
      const dayClosedAt = input.shift
        ? shiftEndInstantUtc(input.workDate, input.shift, input.timeZone)
        : nextLocalMidnightUtc(input.workDate, input.timeZone);
      if (input.now.getTime() < dayClosedAt.getTime()) {
        const lateMinutes = computeLateMinutes(
          clockInAt,
          input.workDate,
          input.shift,
          input.timeZone,
        );
        return {
          ...base,
          lateMinutes,
          dayStatus: lateMinutes > 0 ? "LATE" : "PRESENT",
        };
      }
    }
    return { ...base, dayStatus: "EXCEPTION" };
  }

  const workedMinutes = computeWorkedMinutes(
    clockInAt,
    clockOutAt,
    input.shift,
  );
  const lateMinutes = computeLateMinutes(
    clockInAt,
    input.workDate,
    input.shift,
    input.timeZone,
  );
  return {
    ...base,
    workedMinutes,
    lateMinutes,
    dayStatus: lateMinutes > 0 ? "LATE" : "PRESENT",
  };
}

function computeWorkedMinutes(
  clockInAt: Date,
  clockOutAt: Date,
  shift: ShiftComputationInput | null,
): number {
  const rawMinutes = Math.floor(
    (clockOutAt.getTime() - clockInAt.getTime()) / 60_000,
  );
  const breakMinutes = shift?.breakMinutes ?? 0;
  return Math.max(0, rawMinutes - breakMinutes);
}

function computeLateMinutes(
  clockInAt: Date,
  workDate: string,
  shift: ShiftComputationInput | null,
  timeZone: string,
): number {
  if (!shift) return 0;
  const shiftStart = shiftStartInstantUtc(
    workDate,
    { startMinute: shift.startMinute },
    timeZone,
  );
  const toleranceMs = Math.max(0, shift.lateToleranceMinutes) * 60_000;
  const diffMinutes = Math.floor(
    (clockInAt.getTime() - (shiftStart.getTime() + toleranceMs)) / 60_000,
  );
  return Math.max(0, diffMinutes);
}
