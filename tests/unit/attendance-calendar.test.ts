import { describe, expect, it } from "vitest";
import {
  buildAttendanceCalendar,
  formatCalendarDate,
  formatMonthLabel,
  isValidDateKey,
  isValidMonthKey,
  monthDateRange,
  parseMonthKey,
  shiftMonthKey,
  weekdayLabels,
} from "@/lib/attendance/attendance-calendar";

describe("attendance calendar helpers", () => {
  it("validates month/date keys and falls back to the current month", () => {
    expect(isValidMonthKey("2026-12")).toBe(true);
    expect(isValidMonthKey("2026-13")).toBe(false);
    expect(isValidMonthKey("2026-1")).toBe(false);
    expect(isValidDateKey("2026-02-28")).toBe(true);
    expect(isValidDateKey("2026-02-30")).toBe(false);
    expect(parseMonthKey("bad", "2026-12-28")).toBe("2026-12");
    expect(parseMonthKey(undefined, "2026-12-28")).toBe("2026-12");
    expect(monthDateRange("2026-02")).toEqual({
      firstDate: "2026-02-01",
      lastDate: "2026-02-28",
    });
    expect(monthDateRange("2024-02").lastDate).toBe("2024-02-29");
    expect(shiftMonthKey("2026-01", -1)).toBe("2025-12");
    expect(shiftMonthKey("2026-12", 1)).toBe("2027-01");
  });

  it("builds a Monday-first month grid with today/future flags", () => {
    const days = buildAttendanceCalendar("2026-12", "2026-12-28");
    expect(days.length % 7).toBe(0);
    expect(days[0]?.date).toBe("2026-11-30");
    expect(days[0]?.inMonth).toBe(false);
    const today = days.find((day) => day.date === "2026-12-28");
    expect(today).toMatchObject({
      dayNumber: 28,
      inMonth: true,
      isToday: true,
      isFuture: false,
    });
    expect(days.find((day) => day.date === "2026-12-29")?.isFuture).toBe(true);
    expect(days.find((day) => day.date === "2026-12-27")).toMatchObject({
      inMonth: true,
      isToday: false,
      isFuture: false,
    });
  });

  it("formats labels without timezone drift", () => {
    expect(formatMonthLabel("2026-12", "en-US")).toBe("December 2026");
    expect(formatCalendarDate("2026-12-28", "en-US")).toContain("2026");
    expect(weekdayLabels("en-US")).toHaveLength(7);
    expect(weekdayLabels("en-US")[0]).toMatch(/Mon/i);
  });
});
