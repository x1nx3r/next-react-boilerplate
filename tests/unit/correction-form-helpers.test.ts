import { readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import {
  buildCorrectionDayContext,
  buildCorrectionProposedTime,
  formatTimeInTimeZone,
  normalizeCorrectionPhotoMime,
  parseTimeOfDay,
  validateCorrectionPhotoClient,
} from "@/components/attendance/correction-form-helpers";
import type {
  AttendanceDayView,
  AttendanceEventView,
} from "@/lib/attendance/serialize";
import { localDateTimeToUtc } from "@/lib/attendance/time";

const TZ = "Asia/Jakarta";
const WORK_DATE = "2026-12-23";

function day(overrides: Partial<AttendanceDayView> = {}): AttendanceDayView {
  return {
    id: "day-1",
    employeeId: "emp-1",
    workDate: WORK_DATE,
    timezone: TZ,
    clockInAt: localDateTimeToUtc(WORK_DATE, 8 * 60, TZ).toISOString(),
    clockOutAt: localDateTimeToUtc(WORK_DATE, 17 * 60, TZ).toISOString(),
    workedMinutes: 540,
    lateMinutes: 0,
    overtimeMinutes: 0,
    dayStatus: "PRESENT",
    workMode: "WFO",
    geofenceResult: "INSIDE",
    computedAt: new Date().toISOString(),
    version: 1,
    ...overrides,
  };
}

function event(
  id: string,
  eventType: "CLOCK_IN" | "CLOCK_OUT",
  hours: number,
  date = WORK_DATE,
): AttendanceEventView {
  return {
    id,
    tenantId: "tenant-1",
    employeeId: "emp-1",
    eventType,
    sourceType: "MOBILE",
    occurredAt: localDateTimeToUtc(date, hours * 60, TZ).toISOString(),
    receivedAt: new Date().toISOString(),
    workMode: "WFO",
    latitude: null,
    longitude: null,
    accuracyM: null,
    siteId: null,
    geofenceResult: "INSIDE",
    photoDocumentId: null,
    deviceId: null,
    rawPayloadRef: null,
    normalizedStatus: "VALID",
    capturedOffline: false,
    idempotencyKey: null,
    correctsEventId: null,
    batchId: null,
    createdBy: "user-1",
    createdAt: new Date().toISOString(),
  };
}

describe("correction form day context", () => {
  it("detects both punches and picks the displayed clock-in and clock-out events", () => {
    const context = buildCorrectionDayContext(day(), [
      event("out-1", "CLOCK_OUT", 12),
      event("in-1", "CLOCK_IN", 8),
      event("out-2", "CLOCK_OUT", 17),
      event("in-2", "CLOCK_IN", 9),
    ]);
    expect(context.hasBothPunches).toBe(true);
    expect(context.clockInEvent?.id).toBe("in-1");
    expect(context.clockOutEvent?.id).toBe("out-2");
  });

  it("detects a missing check-out from only the handover punch", () => {
    const context = buildCorrectionDayContext(day({ clockOutAt: null }), [
      event("in-1", "CLOCK_IN", 8),
    ]);
    expect(context.hasClockIn).toBe(true);
    expect(context.hasClockOut).toBe(false);
    expect(context.hasBothPunches).toBe(false);
    expect(context.clockOutAt).toBeNull();
  });

  it("detects no record when both day and events are empty", () => {
    const context = buildCorrectionDayContext(null, []);
    expect(context.hasClockIn).toBe(false);
    expect(context.hasClockOut).toBe(false);
    expect(context.hasBothPunches).toBe(false);
  });
});

describe("correction proposed time", () => {
  it("parses valid clock times and rejects invalid ones", () => {
    expect(parseTimeOfDay("08:30")).toBe(510);
    expect(parseTimeOfDay("17:05")).toBe(1025);
    expect(parseTimeOfDay("24:00")).toBeNull();
    expect(parseTimeOfDay("8:30")).toBeNull();
  });

  it("binds the proposed time to the selected work date", () => {
    const proposed = buildCorrectionProposedTime({
      workDate: WORK_DATE,
      time: "08:05",
      timezone: TZ,
      punch: "CLOCK_IN",
      clockInAt: null,
    });
    expect(proposed).toBe(
      localDateTimeToUtc(WORK_DATE, 8 * 60 + 5, TZ).toISOString(),
    );
  });

  it("places an overnight clock-out on the next calendar day", () => {
    const clockInAt = localDateTimeToUtc(WORK_DATE, 22 * 60, TZ).toISOString();
    const proposed = buildCorrectionProposedTime({
      workDate: WORK_DATE,
      time: "06:00",
      timezone: TZ,
      punch: "CLOCK_OUT",
      clockInAt,
    });
    const nextDate = "2026-12-24";
    expect(proposed).toBe(
      localDateTimeToUtc(nextDate, 6 * 60, TZ).toISOString(),
    );
  });

  it("formats stored times in the employee timezone", () => {
    const instant = localDateTimeToUtc(WORK_DATE, 8 * 60, TZ).toISOString();
    expect(formatTimeInTimeZone(instant, TZ, "en-US")).toMatch(/08[:.]00/);
  });
});

describe("correction photo client validation", () => {
  it("accepts JPEG and PNG files and rejects other types", () => {
    expect(
      validateCorrectionPhotoClient(
        { name: "photo.jpg", type: "image/jpeg", size: 1024 },
        1024 * 1024,
      ),
    ).toBeNull();
    expect(
      validateCorrectionPhotoClient(
        { name: "photo.png", type: "image/png", size: 1024 },
        1024 * 1024,
      ),
    ).toBeNull();
    expect(
      validateCorrectionPhotoClient(
        { name: "photo.gif", type: "image/gif", size: 1024 },
        1024 * 1024,
      ),
    ).toBe("invalid");
    expect(
      validateCorrectionPhotoClient(
        { name: "photo.pdf", type: "application/pdf", size: 1024 },
        1024 * 1024,
      ),
    ).toBe("invalid");
  });

  it("requires a file and enforces the size cap", () => {
    expect(validateCorrectionPhotoClient(null, 1024)).toBe("required");
    expect(
      validateCorrectionPhotoClient(
        { name: "huge.png", type: "image/png", size: 2048 },
        1024,
      ),
    ).toBe("too_large");
    expect(
      validateCorrectionPhotoClient(
        { name: "empty.png", type: "image/png", size: 0 },
        1024,
      ),
    ).toBe("invalid");
  });

  it("normalizes image/jpg and derives type from the extension when absent", () => {
    expect(normalizeCorrectionPhotoMime("image/jpg")).toBe("image/jpeg");
    expect(normalizeCorrectionPhotoMime("", "scan.JPEG")).toBe("image/jpeg");
    expect(normalizeCorrectionPhotoMime("", "scan.png")).toBe("image/png");
    expect(normalizeCorrectionPhotoMime("", "scan.gif")).toBeNull();
  });
});

describe("correction request form UX", () => {
  const source = readFileSync(
    path.join(process.cwd(), "src/components/attendance/correction-form.tsx"),
    "utf8",
  );
  const uploadSource = readFileSync(
    path.join(process.cwd(), "src/components/common/file-upload-field.tsx"),
    "utf8",
  );

  it("presents only two user-facing correction categories", () => {
    expect(source).toContain('t("typeOptions.MISSING")');
    expect(source).toContain('t("typeOptions.WRONG_TIME")');
    expect(source).not.toContain("CORRECTION_TYPE_VALUES.map");
  });

  it("shows the selected day's existing punches and loads event ids", () => {
    expect(source).toContain("daySummary.checkIn");
    expect(source).toContain("daySummary.checkOut");
    expect(source).toContain("/api/v1/attendance/events?employeeId=");
    expect(source).toContain("correctsEventId");
  });

  it("uses a time-only input instead of a separate datetime", () => {
    expect(source).toContain('type="time"');
    expect(source).not.toContain('type="datetime-local"');
  });

  it("makes a JPEG/PNG photo upload mandatory before submitting", () => {
    expect(source).toContain('accept="image/jpeg,image/png"');
    expect(source).toContain("FileUploadField");
    expect(uploadSource).toContain('type="file"');
    expect(source).toContain("/api/v1/attendance/corrections/attachments");
    expect(source).toContain("attachmentDocumentId");
    expect(source).toContain("photoRequired");
  });
});
