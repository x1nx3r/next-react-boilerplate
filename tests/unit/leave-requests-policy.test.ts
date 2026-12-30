import { describe, expect, it } from "vitest";
import {
  buildLeaveApprovalTierSteps,
  computeLeaveDateCalculation,
  formatCalendarDate,
  isCalendarDateString,
  isHalfDayValidForRange,
  isLeaveAttachmentRequired,
  isLeaveBalanceEnforced,
  isLeaveEmploymentTypeEligible,
  normalizeLeaveHolidays,
  normalizeWorkingWeek,
  parseCalendarDate,
  projectedLeaveAvailable,
  todayCalendarDateInTimeZone,
} from "@/lib/attendance/leave-request-policy";

const workingWeek = [1, 2, 3, 4, 5];

describe("leave request calendar policy", () => {
  it("parses only real YYYY-MM-DD calendar dates", () => {
    expect(parseCalendarDate("2026-02-28")?.toISOString()).toBe(
      "2026-02-28T00:00:00.000Z",
    );
    expect(parseCalendarDate("2026-02-30")).toBeNull();
    expect(parseCalendarDate("2026-13-01")).toBeNull();
    expect(parseCalendarDate("2026-1-1")).toBeNull();
    expect(parseCalendarDate(" 2026-03-01 ")?.toISOString()).toBe(
      "2026-03-01T00:00:00.000Z",
    );
    expect(isCalendarDateString("2026-04-31")).toBe(false);
    expect(isCalendarDateString("2026-04-30")).toBe(true);
  });

  it("normalizes working week and holiday configuration", () => {
    expect(normalizeWorkingWeek(undefined)).toEqual([1, 2, 3, 4, 5]);
    expect(normalizeWorkingWeek([7, 1, 1, 9, "2", null])).toEqual([1, 7]);
    expect(normalizeWorkingWeek([9, 0])).toEqual([1, 2, 3, 4, 5]);
    expect(normalizeLeaveHolidays(["2026-01-01", "bad", "2026-01-01"])).toEqual(
      ["2026-01-01"],
    );
  });

  it("counts working weekdays minus company holidays", () => {
    const start = parseCalendarDate("2026-02-02")!;
    const end = parseCalendarDate("2026-02-06")!;
    const fiveDays = computeLeaveDateCalculation({
      startDate: start,
      endDate: end,
      workingWeek,
      holidays: [],
      unit: "DAY",
    });
    expect(fiveDays.daysRequested).toBe(5);
    expect(fiveDays.leaveDates.map(formatCalendarDate)).toEqual([
      "2026-02-02",
      "2026-02-03",
      "2026-02-04",
      "2026-02-05",
      "2026-02-06",
    ]);
    const withHoliday = computeLeaveDateCalculation({
      startDate: start,
      endDate: parseCalendarDate("2026-02-09")!,
      workingWeek,
      holidays: ["2026-02-04"],
      unit: "DAY",
    });
    expect(withHoliday.daysRequested).toBe(5);
    expect(withHoliday.leaveDates.map(formatCalendarDate)).not.toContain(
      "2026-02-04",
    );
    const weekendOnly = computeLeaveDateCalculation({
      startDate: parseCalendarDate("2026-02-07")!,
      endDate: parseCalendarDate("2026-02-08")!,
      workingWeek,
      holidays: [],
      unit: "DAY",
    });
    expect(weekendOnly.daysRequested).toBe(0);
    expect(weekendOnly.leaveDates).toEqual([]);
  });

  it("splits year-crossing requests into per-year allocations", () => {
    const calc = computeLeaveDateCalculation({
      startDate: parseCalendarDate("2025-12-30")!,
      endDate: parseCalendarDate("2026-01-02")!,
      workingWeek,
      holidays: ["2026-01-01"],
      unit: "DAY",
    });
    expect(calc.daysRequested).toBe(3);
    expect(calc.perYear).toEqual([
      { periodYear: 2025, days: 2 },
      { periodYear: 2026, days: 1 },
    ]);
  });

  it("supports half-day only on one working DAY", () => {
    const day = parseCalendarDate("2026-02-02")!;
    const half = computeLeaveDateCalculation({
      startDate: day,
      endDate: day,
      workingWeek,
      holidays: [],
      unit: "DAY",
      halfDay: true,
    });
    expect(half.daysRequested).toBe(0.5);
    expect(half.perYear).toEqual([{ periodYear: 2026, days: 0.5 }]);
    const multi = computeLeaveDateCalculation({
      startDate: day,
      endDate: parseCalendarDate("2026-02-03")!,
      workingWeek,
      holidays: [],
      unit: "DAY",
      halfDay: true,
    });
    expect(multi.daysRequested).toBe(0);
    const weekend = computeLeaveDateCalculation({
      startDate: parseCalendarDate("2026-02-07")!,
      endDate: parseCalendarDate("2026-02-07")!,
      workingWeek,
      holidays: [],
      unit: "DAY",
      halfDay: true,
    });
    expect(weekend.daysRequested).toBe(0);
    expect(isHalfDayValidForRange(day, day)).toBe(true);
    expect(isHalfDayValidForRange(day, parseCalendarDate("2026-02-03")!)).toBe(
      false,
    );
  });

  it("converts HOUR leave on a single working day to days", () => {
    const calc = computeLeaveDateCalculation({
      startDate: parseCalendarDate("2026-02-02")!,
      endDate: parseCalendarDate("2026-02-02")!,
      workingWeek,
      holidays: [],
      unit: "HOUR",
      hours: 4,
    });
    expect(calc.daysRequested).toBe(0.5);
    expect(calc.leaveDates.map(formatCalendarDate)).toEqual(["2026-02-02"]);
    expect(
      computeLeaveDateCalculation({
        startDate: parseCalendarDate("2026-02-02")!,
        endDate: parseCalendarDate("2026-02-03")!,
        workingWeek,
        holidays: [],
        unit: "HOUR",
        hours: 4,
      }).daysRequested,
    ).toBe(0);
    expect(
      computeLeaveDateCalculation({
        startDate: parseCalendarDate("2026-02-02")!,
        endDate: parseCalendarDate("2026-02-02")!,
        workingWeek,
        holidays: [],
        unit: "HOUR",
        hours: 25,
      }).daysRequested,
    ).toBe(0);
  });

  it("checks eligibility, attachment thresholds and balance enforcement", () => {
    expect(isLeaveEmploymentTypeEligible([], null)).toBe(true);
    expect(isLeaveEmploymentTypeEligible(["FULL_TIME"], "full_time")).toBe(
      true,
    );
    expect(isLeaveEmploymentTypeEligible(["FULL_TIME"], "CONTRACT")).toBe(
      false,
    );
    expect(isLeaveEmploymentTypeEligible(["FULL_TIME"], null)).toBe(false);
    expect(
      isLeaveAttachmentRequired(
        {
          requiresAttachment: true,
          expiryPolicy: { attachmentRequiredOverDays: 2 },
        },
        2,
      ),
    ).toBe(false);
    expect(
      isLeaveAttachmentRequired(
        {
          requiresAttachment: true,
          expiryPolicy: { attachmentRequiredOverDays: 2 },
        },
        3,
      ),
    ).toBe(true);
    expect(isLeaveAttachmentRequired({ requiresAttachment: true }, 1)).toBe(
      true,
    );
    expect(isLeaveBalanceEnforced({ annualQuota: null })).toBe(false);
    expect(isLeaveBalanceEnforced({ annualQuota: "12" })).toBe(true);
  });

  it("maps approval tiers to workflow steps including zero-step auto approval", () => {
    const defaults = buildLeaveApprovalTierSteps(undefined);
    expect(defaults.map((step) => step.key)).toEqual(["manager", "hrd"]);
    expect(defaults[1]?.roleCode).toBe("HRIS-ROLE-003");
    expect(buildLeaveApprovalTierSteps([])).toEqual([]);
    const hrHead = buildLeaveApprovalTierSteps(["HR_HEAD", "MANAGER", "HRD"]);
    expect(hrHead.map((step) => step.key)).toEqual([
      "hr_head",
      "manager",
      "hrd",
    ]);
    expect(hrHead[0]?.roleCode).toBe("LEAVE_HR_HEAD");
    expect(() => buildLeaveApprovalTierSteps(["BOARD"])).toThrow();
  });

  it("projects future-year leave entitlement before accrual runs", () => {
    expect(
      projectedLeaveAvailable({
        periodYear: 2027,
        currentYear: 2026,
        annualQuota: 12,
        accrualMethod: "ANNUAL_GRANT",
      }),
    ).toBe(12);
    expect(
      projectedLeaveAvailable({
        periodYear: 2027,
        currentYear: 2026,
        annualQuota: 12,
        accrualMethod: "MONTHLY",
        latestLeaveDateInYear: new Date("2027-03-15T00:00:00.000Z"),
      }),
    ).toBe(3);
    expect(
      projectedLeaveAvailable({
        periodYear: 2026,
        currentYear: 2026,
        annualQuota: 12,
        accrualMethod: "ANNUAL_GRANT",
      }),
    ).toBeNull();
    expect(
      projectedLeaveAvailable({
        periodYear: 2027,
        currentYear: 2026,
        annualQuota: null,
        accrualMethod: "NONE",
      }),
    ).toBeNull();
  });

  it("resolves today in the configured timezone", () => {
    const instant = new Date("2026-03-01T18:30:00.000Z");
    expect(todayCalendarDateInTimeZone(instant, "Asia/Jakarta")).toBe(
      "2026-03-02",
    );
    expect(todayCalendarDateInTimeZone(instant, "UTC")).toBe("2026-03-01");
    expect(todayCalendarDateInTimeZone(instant, "Not/AZone")).toBe(
      "2026-03-01",
    );
  });
});
