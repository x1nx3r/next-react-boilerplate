import { describe, expect, it } from "vitest";
import {
  buildAttendanceHref,
  formatShiftRange,
  parseAttendanceTab,
  parseOptionalNumber,
  parseRequiredNumber,
} from "@/components/attendance/helpers";
import {
  resolveAttendanceActionError,
  scheduleFormSchema,
  shiftFormSchema,
  siteFormSchema,
} from "@/components/attendance/schemas";

describe("attendance UI helpers", () => {
  it("parses and builds tab routes", () => {
    expect(parseAttendanceTab(undefined)).toBe("sites");
    expect(parseAttendanceTab("shifts")).toBe("shifts");
    expect(parseAttendanceTab(["schedules", "sites"])).toBe("schedules");
    expect(parseAttendanceTab("unknown")).toBe("sites");
    expect(buildAttendanceHref("schedules")).toBe("/attendance?tab=schedules");
  });
  it("formats shift ranges", () => {
    expect(formatShiftRange({ startMinute: 480, endMinute: 1020 })).toBe(
      "08:00–17:00",
    );
    expect(formatShiftRange({ startMinute: 1200, endMinute: 300 })).toBe(
      "20:00–05:00",
    );
  });
  it("parses optional and required numeric inputs", () => {
    expect(parseOptionalNumber("")).toBeNull();
    expect(parseOptionalNumber(" -6.3 ")).toBe(-6.3);
    expect(Number.isNaN(parseRequiredNumber(""))).toBe(true);
    expect(parseRequiredNumber("150")).toBe(150);
  });
  it("maps attendance error codes to translation keys", () => {
    expect(resolveAttendanceActionError("SITE_IN_USE")).toBe(
      "attendance.errors.SITE_IN_USE",
    );
    expect(resolveAttendanceActionError("errors.forbidden")).toBe(
      "errors.forbidden",
    );
    expect(resolveAttendanceActionError("SOMETHING_ELSE")).toBe(
      "errors.unexpected",
    );
  });
});

describe("attendance form schemas", () => {
  it("validates site geofence pairs and radius", () => {
    expect(
      siteFormSchema.safeParse({
        companyId: "c1",
        name: "HQ",
        address: "",
        timezone: "Asia/Jakarta",
        latitude: null,
        longitude: null,
        radiusM: 150,
        active: true,
      }).success,
    ).toBe(true);
    expect(
      siteFormSchema.safeParse({
        companyId: "c1",
        name: "HQ",
        address: "",
        timezone: "Asia/Jakarta",
        latitude: -6.3,
        longitude: null,
        radiusM: 150,
        active: true,
      }).success,
    ).toBe(false);
    expect(
      siteFormSchema.safeParse({
        companyId: "c1",
        name: "HQ",
        address: "",
        timezone: "Asia/Jakarta",
        latitude: null,
        longitude: null,
        radiusM: 0,
        active: true,
      }).success,
    ).toBe(false);
  });
  it("validates shift windows", () => {
    const base = {
      code: "DAY",
      name: "Day",
      companyId: null,
      startTime: "08:00",
      endTime: "17:00",
      crossesMidnight: false,
      breakMinutes: 60,
      lateToleranceMinutes: 0,
      active: true,
    };
    expect(shiftFormSchema.safeParse(base).success).toBe(true);
    expect(
      shiftFormSchema.safeParse({
        ...base,
        startTime: "20:00",
        endTime: "05:00",
        crossesMidnight: true,
      }).success,
    ).toBe(true);
    expect(
      shiftFormSchema.safeParse({ ...base, endTime: "07:00" }).success,
    ).toBe(false);
    expect(
      shiftFormSchema.safeParse({
        ...base,
        crossesMidnight: true,
      }).success,
    ).toBe(false);
  });
  it("validates scoped schedule periods, targets and work days", () => {
    const base = {
      companyId: "c1",
      scopeType: "COMPANY" as const,
      employeeId: "",
      orgUnitIds: [] as string[],
      shiftId: null,
      effectiveFrom: "2027-01-01",
      effectiveTo: "",
      workDays: [1, 2, 3, 4, 5],
    };
    expect(scheduleFormSchema.safeParse(base).success).toBe(true);
    expect(
      scheduleFormSchema.safeParse({ ...base, scopeType: "EMPLOYEE" }).success,
    ).toBe(false);
    expect(
      scheduleFormSchema.safeParse({
        ...base,
        scopeType: "EMPLOYEE",
        employeeId: "e1",
      }).success,
    ).toBe(true);
    expect(
      scheduleFormSchema.safeParse({
        ...base,
        scopeType: "ORG_UNIT",
        orgUnitIds: ["u1", "u2"],
      }).success,
    ).toBe(true);
    expect(
      scheduleFormSchema.safeParse({
        ...base,
        scopeType: "ORG_UNIT",
        orgUnitIds: [],
      }).success,
    ).toBe(false);
    expect(
      scheduleFormSchema.safeParse({
        ...base,
        effectiveTo: "2026-12-31",
      }).success,
    ).toBe(false);
    expect(
      scheduleFormSchema.safeParse({ ...base, workDays: [] }).success,
    ).toBe(false);
  });
});
