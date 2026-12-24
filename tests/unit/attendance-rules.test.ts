import { describe, expect, it } from "vitest";
import {
  geofenceValidationErrors,
  isValidLatitude,
  isValidLongitude,
  isValidTimezone,
  minutesToTime,
  periodsOverlap,
  shiftWindowErrors,
  timeToMinutes,
} from "@/lib/attendance/rules";

describe("attendance geofence rules", () => {
  it("accepts complete valid coordinates and optional empty geofence", () => {
    expect(
      geofenceValidationErrors({
        latitude: -6.3047,
        longitude: 107.3,
        radiusM: 150,
      }),
    ).toEqual({});
    expect(
      geofenceValidationErrors({
        latitude: null,
        longitude: null,
        radiusM: 1,
      }),
    ).toEqual({});
  });
  it("rejects incomplete or out-of-range coordinates and bad radius", () => {
    expect(
      geofenceValidationErrors({
        latitude: -6.3,
        longitude: null,
        radiusM: 10,
      }),
    ).toHaveProperty("latitude");
    expect(
      geofenceValidationErrors({ latitude: 95, longitude: 10, radiusM: 10 }),
    ).toHaveProperty("latitude");
    expect(
      geofenceValidationErrors({ latitude: 10, longitude: -181, radiusM: 10 }),
    ).toHaveProperty("longitude");
    expect(
      geofenceValidationErrors({ latitude: null, longitude: null, radiusM: 0 }),
    ).toHaveProperty("radiusM");
    expect(
      geofenceValidationErrors({
        latitude: null,
        longitude: null,
        radiusM: 1.5,
      }),
    ).toHaveProperty("radiusM");
    expect(isValidLatitude(-90)).toBe(true);
    expect(isValidLatitude(90.1)).toBe(false);
    expect(isValidLongitude(180)).toBe(true);
    expect(isValidLongitude(-180.1)).toBe(false);
  });
  it("validates timezone names", () => {
    expect(isValidTimezone("Asia/Jakarta")).toBe(true);
    expect(isValidTimezone("")).toBe(false);
    expect(isValidTimezone("Mars/Olympus")).toBe(false);
  });
});

describe("attendance shift window rules", () => {
  it("accepts day and overnight shifts", () => {
    expect(shiftWindowErrors(8 * 60, 17 * 60, false)).toEqual({});
    expect(shiftWindowErrors(20 * 60, 5 * 60, true)).toEqual({});
  });
  it("rejects mismatched windows and out-of-range minutes", () => {
    expect(shiftWindowErrors(17 * 60, 8 * 60, false)).toHaveProperty(
      "endMinute",
    );
    expect(shiftWindowErrors(8 * 60, 8 * 60, false)).toHaveProperty(
      "endMinute",
    );
    expect(shiftWindowErrors(8 * 60, 17 * 60, true)).toHaveProperty(
      "crossesMidnight",
    );
    expect(shiftWindowErrors(1440, 60, true)).toHaveProperty("startMinute");
    expect(shiftWindowErrors(-1, 60, true)).toHaveProperty("startMinute");
  });
  it("formats and parses HH:MM", () => {
    expect(timeToMinutes("08:05")).toBe(485);
    expect(timeToMinutes("20:00")).toBe(1200);
    expect(timeToMinutes("24:00")).toBeNull();
    expect(timeToMinutes("8:05")).toBeNull();
    expect(minutesToTime(485)).toBe("08:05");
    expect(minutesToTime(0)).toBe("00:00");
    expect(minutesToTime(1439)).toBe("23:59");
  });
});

describe("schedule effective period overlap", () => {
  const day = (value: string) => new Date(`${value}T00:00:00.000Z`);
  it("detects overlapping and boundary-touching periods", () => {
    expect(
      periodsOverlap(
        day("2025-01-01"),
        day("2025-01-31"),
        day("2025-01-15"),
        day("2025-02-15"),
      ),
    ).toBe(true);
    expect(
      periodsOverlap(
        day("2025-01-01"),
        day("2025-01-31"),
        day("2025-01-31"),
        day("2025-02-28"),
      ),
    ).toBe(true);
  });
  it("allows adjacent and open-ended non-overlapping periods", () => {
    expect(
      periodsOverlap(
        day("2025-01-01"),
        day("2025-01-31"),
        day("2025-02-01"),
        null,
      ),
    ).toBe(false);
    expect(
      periodsOverlap(
        day("2025-01-01"),
        null,
        day("2025-02-01"),
        day("2025-02-28"),
      ),
    ).toBe(true);
    expect(
      periodsOverlap(day("2025-01-01"), null, day("2026-01-01"), null),
    ).toBe(true);
  });
});
