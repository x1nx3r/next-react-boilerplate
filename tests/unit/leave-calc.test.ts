import { describe, expect, it } from "vitest";
import {
  computeAccrualGrant,
  computeAvailable,
  computeCarryForward,
  computeCarryForwardExpiry,
  computeExpiring,
  monthlyAccrualAmount,
  roundLeaveAmount,
  toLeaveNumber,
} from "@/lib/attendance/leave-calc";
describe("leave balance pure calculations", () => {
  it("computes available with the documented formula", () => {
    expect(
      computeAvailable({
        opening: 2,
        granted: 10,
        carriedForward: 4,
        used: 5,
        pending: 1.5,
        expired: 2,
      }),
    ).toBe(7.5);
    expect(
      computeAvailable({
        opening: 0,
        granted: 12,
        carriedForward: 6,
        used: 12,
        pending: 0,
        expired: 6,
      }),
    ).toBe(0);
  });
  it("rounds and converts decimal-like values safely", () => {
    expect(roundLeaveAmount(1.005)).toBe(1.01);
    expect(roundLeaveAmount(-1.005)).toBe(-1.01);
    expect(roundLeaveAmount(-0.004)).toBe(0);
    expect(toLeaveNumber("12.50")).toBe(12.5);
    expect(toLeaveNumber({ toNumber: () => 3.25 })).toBe(3.25);
    expect(toLeaveNumber(null)).toBe(0);
  });
  it("computes monthly accrual as one twelfth of the annual quota", () => {
    expect(monthlyAccrualAmount(12)).toBe(1);
    expect(monthlyAccrualAmount(10)).toBe(0.83);
    expect(monthlyAccrualAmount(null)).toBe(0);
    expect(monthlyAccrualAmount(0)).toBe(0);
    expect(monthlyAccrualAmount(-5)).toBe(0);
  });
  it("caps accrual grants by the remaining annual quota", () => {
    expect(
      computeAccrualGrant({
        accrualMethod: "MONTHLY",
        annualQuota: 12,
        granted: 0,
      }),
    ).toBe(1);
    expect(
      computeAccrualGrant({
        accrualMethod: "MONTHLY",
        annualQuota: 12,
        granted: 11.5,
      }),
    ).toBe(0.5);
    expect(
      computeAccrualGrant({
        accrualMethod: "MONTHLY",
        annualQuota: 12,
        granted: 12,
      }),
    ).toBe(0);
    expect(
      computeAccrualGrant({
        accrualMethod: "ANNUAL_GRANT",
        annualQuota: 12,
        granted: 4,
      }),
    ).toBe(8);
    expect(
      computeAccrualGrant({
        accrualMethod: "ANNUAL_GRANT",
        annualQuota: 12,
        granted: 12,
      }),
    ).toBe(0);
    expect(
      computeAccrualGrant({
        accrualMethod: "NONE",
        annualQuota: 12,
        granted: 0,
      }),
    ).toBe(0);
    expect(
      computeAccrualGrant({
        accrualMethod: "MONTHLY",
        annualQuota: null,
        granted: 0,
      }),
    ).toBe(0);
  });
  it("carries forward a percentage capped by the absolute cap", () => {
    expect(
      computeCarryForward({
        previousAvailable: 12,
        carryForwardPct: 50,
        carryForwardCap: 6,
      }),
    ).toBe(6);
    expect(
      computeCarryForward({
        previousAvailable: 12,
        carryForwardPct: 50,
        carryForwardCap: 4,
      }),
    ).toBe(4);
    expect(
      computeCarryForward({
        previousAvailable: 5,
        carryForwardPct: 50,
        carryForwardCap: null,
      }),
    ).toBe(2.5);
    expect(
      computeCarryForward({
        previousAvailable: -3,
        carryForwardPct: 50,
        carryForwardCap: 6,
      }),
    ).toBe(0);
    expect(
      computeCarryForward({
        previousAvailable: 12,
        carryForwardPct: 0,
        carryForwardCap: 6,
      }),
    ).toBe(0);
  });
  it("expires only unused carried-forward days still available", () => {
    expect(
      computeCarryForwardExpiry({
        carriedForward: 6,
        expired: 0,
        availableBeforeExpiry: 18,
      }),
    ).toBe(6);
    expect(
      computeCarryForwardExpiry({
        carriedForward: 6,
        expired: 2,
        availableBeforeExpiry: 10,
      }),
    ).toBe(4);
    expect(
      computeCarryForwardExpiry({
        carriedForward: 6,
        expired: 0,
        availableBeforeExpiry: 3,
      }),
    ).toBe(3);
    expect(
      computeCarryForwardExpiry({
        carriedForward: 0,
        expired: 0,
        availableBeforeExpiry: 5,
      }),
    ).toBe(0);
    expect(
      computeExpiring({
        carriedForward: 6,
        expired: 1,
        available: 4,
      }),
    ).toBe(4);
  });
});
