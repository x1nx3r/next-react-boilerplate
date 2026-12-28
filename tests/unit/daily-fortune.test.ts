import { describe, expect, it } from "vitest";
import { dailyQuoteForDate } from "@/lib/fortune/daily";

describe("daily motivational quote", () => {
  it("is deterministic for the same date and changes the next day", () => {
    const first = dailyQuoteForDate("2026-12-28");
    expect(dailyQuoteForDate("2026-12-28")).toEqual(first);
    expect(first.text.length).toBeGreaterThan(0);
    expect(first.author.length).toBeGreaterThan(0);
    const next = dailyQuoteForDate("2026-12-29");
    expect(next).not.toEqual(first);
  });
});
