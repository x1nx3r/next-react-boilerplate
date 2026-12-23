import { describe, expect, it } from "vitest";
import {
  formatUnreadBadge,
  parseUnreadOnlyParam,
} from "@/components/notifications/helpers";

describe("formatUnreadBadge", () => {
  it("returns null for zero, negative and non-finite counts", () => {
    expect(formatUnreadBadge(0)).toBeNull();
    expect(formatUnreadBadge(-5)).toBeNull();
    expect(formatUnreadBadge(Number.NaN)).toBeNull();
    expect(formatUnreadBadge(Number.POSITIVE_INFINITY)).toBeNull();
    expect(formatUnreadBadge(0.9)).toBeNull();
  });

  it("renders exact counts up to 99", () => {
    expect(formatUnreadBadge(1)).toBe("1");
    expect(formatUnreadBadge(42)).toBe("42");
    expect(formatUnreadBadge(99)).toBe("99");
  });

  it("caps counts above 99 at 99+", () => {
    expect(formatUnreadBadge(100)).toBe("99+");
    expect(formatUnreadBadge(12345)).toBe("99+");
  });
});

describe("parseUnreadOnlyParam", () => {
  it("enables the filter for truthy search values", () => {
    expect(parseUnreadOnlyParam("1")).toBe(true);
    expect(parseUnreadOnlyParam("true")).toBe(true);
    expect(parseUnreadOnlyParam(" TRUE ")).toBe(true);
    expect(parseUnreadOnlyParam(["1", "0"])).toBe(true);
  });

  it("disables the filter for missing or false values", () => {
    expect(parseUnreadOnlyParam(undefined)).toBe(false);
    expect(parseUnreadOnlyParam("")).toBe(false);
    expect(parseUnreadOnlyParam("0")).toBe(false);
    expect(parseUnreadOnlyParam("false")).toBe(false);
    expect(parseUnreadOnlyParam([])).toBe(false);
  });
});
