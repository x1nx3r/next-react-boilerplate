import { describe, expect, it } from "vitest";
import {
  countUsedWfhDaysInPeriod,
  normalizeWfhQuotaPeriod,
  wfhQuotaWindow,
} from "@/lib/attendance/wfh-quota";

describe("WFH quota windows", () => {
  it("normalizes quota periods with monthly default", () => {
    expect(normalizeWfhQuotaPeriod("WEEKLY")).toBe("WEEKLY");
    expect(normalizeWfhQuotaPeriod("weekly")).toBe("WEEKLY");
    expect(normalizeWfhQuotaPeriod("MONTHLY")).toBe("MONTHLY");
    expect(normalizeWfhQuotaPeriod(undefined)).toBe("MONTHLY");
    expect(normalizeWfhQuotaPeriod("bogus")).toBe("MONTHLY");
  });

  it("builds monthly and Monday-first weekly windows", () => {
    expect(wfhQuotaWindow("2026-12-24", "MONTHLY")).toEqual({
      start: "2026-12-01",
      endExclusive: "2027-01-01",
    });
    expect(wfhQuotaWindow("2026-12-24", "WEEKLY")).toEqual({
      start: "2026-12-21",
      endExclusive: "2026-12-28",
    });
    expect(wfhQuotaWindow("2026-12-28", "WEEKLY")).toEqual({
      start: "2026-12-28",
      endExclusive: "2027-01-04",
    });
  });

  it("counts distinct prior WFH work dates in the period and excludes the current date", async () => {
    const events = [
      { occurredAt: new Date("2026-12-21T01:00:00.000Z") },
      { occurredAt: new Date("2026-12-21T10:00:00.000Z") },
      { occurredAt: new Date("2026-12-22T01:00:00.000Z") },
      { occurredAt: new Date("2026-12-24T01:00:00.000Z") },
    ];
    const db = {
      attendanceEvent: {
        findMany: async () => events,
      },
    };
    const count = await countUsedWfhDaysInPeriod(db, {
      tenantId: "tenant",
      employeeId: "emp",
      workDate: "2026-12-24",
      timezone: "Asia/Jakarta",
      shift: null,
      period: "WEEKLY",
    });
    // Current workDate (24th) is excluded; 21st counted once; 22nd counted.
    expect(count).toBe(2);
  });
});
