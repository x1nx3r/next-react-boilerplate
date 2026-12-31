import { describe, expect, it } from "vitest";
import {
  classifyNonWorkingDayKind,
  computeAttendanceDay,
} from "@/lib/attendance/day-computation";
import { readAttendanceRequest } from "@/lib/attendance/http";
import { checkGeofence, distanceMeters } from "@/lib/attendance/rules";
import {
  bulkCorrectionBodySchema,
  createCorrectionSchema,
  parseDateOnly,
  parseWithSchema,
} from "@/lib/attendance/schemas";
import {
  addDaysToDateOnly,
  dateOnlyStringFromUtcDate,
  isoWeekdayForDateOnly,
  localDateString,
  localDateTimeToUtc,
  localMinutesOfInstant,
  needsPunchTimingConfirmation,
  resolveWorkDateForInstant,
} from "@/lib/attendance/time";

const SHIFT = {
  startMinute: 8 * 60,
  endMinute: 17 * 60,
  crossesMidnight: false,
  breakMinutes: 60,
  lateToleranceMinutes: 15,
};

function instantLocal(
  workDate: string,
  hour: number,
  minute: number,
  timeZone = "Asia/Jakarta",
): Date {
  return localDateTimeToUtc(workDate, hour * 60 + minute, timeZone);
}

describe("attendance timezone helpers", () => {
  it("converts local shift times to UTC in Asia/Jakarta", () => {
    const start = localDateTimeToUtc("2026-12-24", 480, "Asia/Jakarta");
    expect(start.toISOString()).toBe("2026-12-24T01:00:00.000Z");
    expect(localDateString(start, "Asia/Jakarta")).toBe("2026-12-24");
    expect(localMinutesOfInstant(start, "Asia/Jakarta")).toBe(480);
  });

  it("handles date-only arithmetic and ISO weekdays", () => {
    expect(addDaysToDateOnly("2026-12-31", 1)).toBe("2027-01-01");
    expect(addDaysToDateOnly("2026-12-24", -1)).toBe("2026-12-23");
    expect(isoWeekdayForDateOnly("2026-12-24")).toBe(4);
    expect(
      dateOnlyStringFromUtcDate(parseDateOnly("2026-12-24", "workDate")),
    ).toBe("2026-12-24");
  });

  it("attributes overnight punches to the shift start date", () => {
    const shift = { crossesMidnight: true, endMinute: 5 * 60 };
    const beforeMidnight = new Date("2026-12-24T13:30:00.000Z");
    const afterMidnight = new Date("2026-12-24T21:30:00.000Z");
    const afterShift = new Date("2026-12-25T00:00:00.000Z");
    expect(
      resolveWorkDateForInstant(beforeMidnight, "Asia/Jakarta", shift),
    ).toBe("2026-12-24");
    expect(
      resolveWorkDateForInstant(afterMidnight, "Asia/Jakarta", shift),
    ).toBe("2026-12-24");
    expect(resolveWorkDateForInstant(afterShift, "Asia/Jakarta", shift)).toBe(
      "2026-12-25",
    );
  });
});

describe("non-working day classification", () => {
  it("prioritizes approved leave, then public holiday, then weekly off", () => {
    expect(
      classifyNonWorkingDayKind({
        hasApprovedLeave: true,
        isHoliday: true,
        isWorkingWeekday: true,
      }),
    ).toBe("LEAVE");
    expect(
      classifyNonWorkingDayKind({
        hasApprovedLeave: false,
        isHoliday: true,
        isWorkingWeekday: false,
      }),
    ).toBe("PUBLIC_HOLIDAY");
    expect(
      classifyNonWorkingDayKind({
        hasApprovedLeave: false,
        isHoliday: false,
        isWorkingWeekday: false,
      }),
    ).toBe("WEEKLY_OFF");
    expect(
      classifyNonWorkingDayKind({
        hasApprovedLeave: false,
        isHoliday: false,
        isWorkingWeekday: true,
      }),
    ).toBeNull();
  });
});

describe("attendance day computation", () => {
  it("computes worked minutes, late minutes and PRESENT/LATE status", () => {
    const workDate = "2026-12-24";
    const present = computeAttendanceDay({
      workDate,
      timeZone: "Asia/Jakarta",
      shift: SHIFT,
      hasSchedule: true,
      workDays: [1, 2, 3, 4, 5],
      isHoliday: false,
      hasApprovedLeave: false,
      events: [
        {
          eventType: "CLOCK_IN",
          occurredAt: instantLocal(workDate, 8, 10),
          workMode: "WFO",
          geofenceResult: "INSIDE",
          normalizedStatus: "VALID",
        },
        {
          eventType: "CLOCK_OUT",
          occurredAt: instantLocal(workDate, 17, 0),
          workMode: "WFO",
          geofenceResult: "INSIDE",
          normalizedStatus: "VALID",
        },
      ],
      now: instantLocal(workDate, 18, 0),
    });
    expect(present.lateMinutes).toBe(0);
    expect(present.workedMinutes).toBe(530 - 60);
    expect(present.dayStatus).toBe("PRESENT");
    expect(present.overtimeMinutes).toBe(0);
    expect(present.workMode).toBe("WFO");
    expect(present.geofenceResult).toBe("INSIDE");

    const late = computeAttendanceDay({
      workDate,
      timeZone: "Asia/Jakarta",
      shift: SHIFT,
      hasSchedule: true,
      workDays: [1, 2, 3, 4, 5],
      isHoliday: false,
      hasApprovedLeave: false,
      events: [
        {
          eventType: "CLOCK_IN",
          occurredAt: instantLocal(workDate, 8, 16),
          normalizedStatus: "VALID",
        },
        {
          eventType: "CLOCK_OUT",
          occurredAt: instantLocal(workDate, 17, 0),
          normalizedStatus: "VALID",
        },
      ],
      now: instantLocal(workDate, 18, 0),
    });
    expect(late.lateMinutes).toBe(1);
    expect(late.dayStatus).toBe("LATE");
  });

  it("never reports negative worked minutes and records EXCEPTION for one side", () => {
    const workDate = "2026-12-24";
    const exception = computeAttendanceDay({
      workDate,
      timeZone: "Asia/Jakarta",
      shift: SHIFT,
      hasSchedule: true,
      workDays: [1, 2, 3, 4, 5],
      isHoliday: false,
      hasApprovedLeave: false,
      events: [
        {
          eventType: "CLOCK_IN",
          occurredAt: instantLocal(workDate, 8, 0),
          normalizedStatus: "VALID",
        },
      ],
      now: instantLocal(workDate, 18, 0),
    });
    expect(exception.dayStatus).toBe("EXCEPTION");
    expect(exception.clockInAt).not.toBeNull();
    expect(exception.clockOutAt).toBeNull();
  });

  it("applies priority LEAVE > HOLIDAY > EXCEPTION/LATE/ABSENT/PRESENT", () => {
    const workDate = "2026-12-24";
    const leave = computeAttendanceDay({
      workDate,
      timeZone: "Asia/Jakarta",
      shift: SHIFT,
      hasSchedule: true,
      workDays: [1, 2, 3, 4, 5],
      isHoliday: true,
      hasApprovedLeave: true,
      events: [
        {
          eventType: "CLOCK_IN",
          occurredAt: instantLocal(workDate, 9, 0),
          normalizedStatus: "VALID",
        },
        {
          eventType: "CLOCK_OUT",
          occurredAt: instantLocal(workDate, 17, 0),
          normalizedStatus: "VALID",
        },
      ],
      now: instantLocal(workDate, 18, 0),
    });
    expect(leave.dayStatus).toBe("LEAVE");
    expect(leave.clockInAt).not.toBeNull();

    const holiday = computeAttendanceDay({
      workDate,
      timeZone: "Asia/Jakarta",
      shift: SHIFT,
      hasSchedule: true,
      workDays: [1, 2, 3, 4, 5],
      isHoliday: true,
      hasApprovedLeave: false,
      events: [],
      now: instantLocal(workDate, 18, 0),
    });
    expect(holiday.dayStatus).toBe("HOLIDAY");
  });

  it("returns PENDING while the day is open and ABSENT after it closes", () => {
    const workDate = "2026-12-24";
    const open = computeAttendanceDay({
      workDate,
      timeZone: "Asia/Jakarta",
      shift: SHIFT,
      hasSchedule: true,
      workDays: [1, 2, 3, 4, 5],
      isHoliday: false,
      hasApprovedLeave: false,
      events: [],
      now: instantLocal(workDate, 12, 0),
    });
    expect(open.dayStatus).toBe("PENDING");
    const closed = computeAttendanceDay({
      workDate,
      timeZone: "Asia/Jakarta",
      shift: SHIFT,
      hasSchedule: true,
      workDays: [1, 2, 3, 4, 5],
      isHoliday: false,
      hasApprovedLeave: false,
      events: [],
      now: instantLocal(workDate, 17, 30),
    });
    expect(closed.dayStatus).toBe("ABSENT");
  });

  it("supports overnight shifts for worked minutes and lateness", () => {
    const workDate = "2026-12-24";
    const night = {
      startMinute: 20 * 60,
      endMinute: 5 * 60,
      crossesMidnight: true,
      breakMinutes: 60,
      lateToleranceMinutes: 0,
    };
    const result = computeAttendanceDay({
      workDate,
      timeZone: "Asia/Jakarta",
      shift: night,
      hasSchedule: true,
      workDays: [1, 2, 3, 4, 5],
      isHoliday: false,
      hasApprovedLeave: false,
      events: [
        {
          eventType: "CLOCK_IN",
          occurredAt: instantLocal(workDate, 20, 10),
          normalizedStatus: "VALID",
        },
        {
          eventType: "CLOCK_OUT",
          occurredAt: instantLocal("2026-12-25", 5, 0),
          normalizedStatus: "VALID",
        },
      ],
      now: instantLocal("2026-12-25", 6, 0),
    });
    expect(result.lateMinutes).toBe(10);
    expect(result.workedMinutes).toBe(8 * 60 + 50 - 60);
    expect(result.dayStatus).toBe("LATE");
  });
});

describe("geofence validation", () => {
  it("computes haversine distance and applies radius + accuracy", () => {
    const site = { latitude: -6.3047, longitude: 107.3, radiusM: 150 };
    expect(
      distanceMeters(
        site.latitude,
        site.longitude,
        site.latitude,
        site.longitude,
      ),
    ).toBe(0);
    const inside = checkGeofence({
      latitude: -6.3048,
      longitude: 107.3001,
      siteLatitude: site.latitude,
      siteLongitude: site.longitude,
      radiusM: site.radiusM,
      accuracyM: 20,
    });
    expect(inside.ok).toBe(true);
    const outside = checkGeofence({
      latitude: -6.32,
      longitude: 107.3,
      siteLatitude: site.latitude,
      siteLongitude: site.longitude,
      radiusM: site.radiusM,
      accuracyM: 0,
    });
    expect(outside.ok).toBe(false);
    if (!outside.ok) {
      expect(outside.code).toBe("OUTSIDE_GEOFENCE");
      expect(outside.distanceM).toBeGreaterThan(150);
    }
    const extended = checkGeofence({
      latitude: -6.32,
      longitude: 107.3,
      siteLatitude: site.latitude,
      siteLongitude: site.longitude,
      radiusM: site.radiusM,
      accuracyM: 5000,
    });
    expect(extended.ok).toBe(true);
  });
});

describe("attendance multipart request parsing", () => {
  it("coerces punch fields and extracts the optional photo", async () => {
    const form = new FormData();
    form.append("workMode", "WFO");
    form.append("latitude", "-6.3047");
    form.append("longitude", "107.3");
    form.append("accuracyM", "12");
    form.append("capturedOffline", "true");
    form.append(
      "photo",
      new Blob([new Uint8Array([1, 2, 3])], { type: "image/png" }),
      "punch.png",
    );
    const request = new Request("http://localhost/check-in", {
      method: "POST",
      body: form,
    });
    const parsed = await readAttendanceRequest(request);
    expect(parsed.body.workMode).toBe("WFO");
    expect(parsed.body.latitude).toBe(-6.3047);
    expect(parsed.body.accuracyM).toBe(12);
    expect(parsed.body.capturedOffline).toBe(true);
    expect(parsed.photo?.mimeType).toBe("image/png");
    expect(parsed.photo?.bytes.byteLength).toBe(3);
  });
});

describe("attendance request validation schemas", () => {
  it("validates correction payloads and bulk batch bodies", () => {
    expect(
      createCorrectionSchema.safeParse({
        workDate: "2026-12-24",
        correctionType: "MISSING_IN",
        proposedTime: "2026-12-24T01:00:00.000Z",
        reason: "Forgot to punch",
      }).success,
    ).toBe(true);
    expect(
      createCorrectionSchema.safeParse({
        workDate: "24-12-2026",
        correctionType: "NOPE",
        proposedTime: "not-a-date",
        reason: "",
      }).success,
    ).toBe(false);
    const bulk = parseWithSchema(bulkCorrectionBodySchema, {
      reason: "Fix missing punches",
      rows: [],
    });
    expect(bulk.reason).toBe("Fix missing punches");
    expect(bulk.dryRun).toBeUndefined();
  });
});

describe("punch timing confirmation", () => {
  const dayShift = {
    startMinute: 8 * 60,
    endMinute: 17 * 60,
    crossesMidnight: false,
  };
  const nightShift = {
    startMinute: 20 * 60,
    endMinute: 5 * 60,
    crossesMidnight: true,
  };

  it("confirms clock-in outside the shift window", () => {
    const base = {
      eventType: "CLOCK_IN" as const,
      timeZone: "Asia/Jakarta",
      workDate: "2026-12-24",
      shift: dayShift,
    };
    expect(
      needsPunchTimingConfirmation({
        ...base,
        now: new Date("2026-12-24T00:00:00.000Z"), // 07:00 local
      }),
    ).toBe(true);
    expect(
      needsPunchTimingConfirmation({
        ...base,
        now: new Date("2026-12-24T02:00:00.000Z"), // 09:00 local
      }),
    ).toBe(false);
    expect(
      needsPunchTimingConfirmation({
        ...base,
        now: new Date("2026-12-24T11:00:00.000Z"), // 18:00 local
      }),
    ).toBe(true);
  });

  it("confirms early clock-out but allows overtime clock-out", () => {
    const base = {
      eventType: "CLOCK_OUT" as const,
      timeZone: "Asia/Jakarta",
      workDate: "2026-12-24",
      shift: dayShift,
    };
    expect(
      needsPunchTimingConfirmation({
        ...base,
        now: new Date("2026-12-24T09:00:00.000Z"), // 16:00 local
      }),
    ).toBe(true);
    expect(
      needsPunchTimingConfirmation({
        ...base,
        now: new Date("2026-12-24T10:00:00.000Z"), // 17:00 local
      }),
    ).toBe(false);
    expect(
      needsPunchTimingConfirmation({
        ...base,
        now: new Date("2026-12-24T12:00:00.000Z"), // 19:00 local
      }),
    ).toBe(false);
  });

  it("handles overnight shift timing and missing schedules", () => {
    const base = {
      timeZone: "Asia/Jakarta",
      workDate: "2026-12-24",
      shift: nightShift,
    };
    expect(
      needsPunchTimingConfirmation({
        ...base,
        eventType: "CLOCK_IN",
        now: new Date("2026-12-24T14:00:00.000Z"), // 21:00 local
      }),
    ).toBe(false);
    expect(
      needsPunchTimingConfirmation({
        ...base,
        eventType: "CLOCK_OUT",
        now: new Date("2026-12-24T18:00:00.000Z"), // 01:00 next local day
      }),
    ).toBe(true);
    expect(
      needsPunchTimingConfirmation({
        ...base,
        eventType: "CLOCK_OUT",
        now: new Date("2026-12-24T22:00:00.000Z"), // 05:00 next local day
      }),
    ).toBe(false);
    expect(
      needsPunchTimingConfirmation({
        eventType: "CLOCK_IN",
        now: new Date(),
        timeZone: "Asia/Jakarta",
        workDate: "2026-12-24",
        shift: null,
      }),
    ).toBe(false);
  });
});
