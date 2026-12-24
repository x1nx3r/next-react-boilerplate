import { describe, expect, it } from "vitest";
import { DomainError } from "@/lib/platform/errors";
import {
  assertNoPrototypeKeys,
  parseDateOnlyValue,
  parseMoneyDecimal,
} from "@/lib/hiring/schemas";
import {
  calculateScorecardSummary,
  type NormalizedScore,
} from "@/lib/hiring/interviews";
import {
  normalizeScorecardConfig,
  type ScorecardCriterionConfig,
} from "@/lib/hiring/state";

function captureDomainError(fn: () => unknown): DomainError {
  try {
    fn();
  } catch (error) {
    if (error instanceof DomainError) return error;
    throw error;
  }
  throw new Error("Expected DomainError");
}

describe("W4.B hiring pure validators and calculations", () => {
  it("accepts valid money inputs and normalizes them to Decimal(18,2) strings", () => {
    expect(parseMoneyDecimal(5000000)).toBe("5000000");
    expect(parseMoneyDecimal(" 5000000.50 ")).toBe("5000000.50");
    expect(parseMoneyDecimal("007.5")).toBe("7.5");
    expect(parseMoneyDecimal(null)).toBeNull();
    expect(parseMoneyDecimal(undefined)).toBeUndefined();
  });

  it("rejects negative, 3-decimal, oversized and non-finite money values", () => {
    for (const bad of [
      -1,
      "-1",
      "10.123",
      "99999999999999999",
      1e309,
      Number.NaN,
      "abc",
      {},
    ]) {
      const error = captureDomainError(() => parseMoneyDecimal(bad));
      expect(error.code).toBe("VALIDATION_FAILED");
      expect(error.httpStatus).toBe(422);
      expect(error.fields?.offeredSalary).toBeDefined();
    }
  });

  it("parses calendar dates and rejects malformed or impossible ones", () => {
    const date = parseDateOnlyValue("2026-02-28", "startDate");
    expect(date.toISOString()).toBe("2026-02-28T00:00:00.000Z");
    for (const bad of ["2026-02-30", "2026-2-3", "not-a-date", 42]) {
      expect(
        captureDomainError(() => parseDateOnlyValue(bad, "startDate")).fields
          ?.startDate,
      ).toBe("invalid_date");
    }
  });

  it("rejects prototype keys recursively", () => {
    const payload = JSON.parse('{"safe":1,"__proto__":{"polluted":true}}');
    const error = captureDomainError(() =>
      assertNoPrototypeKeys(payload, "body"),
    );
    expect(error.code).toBe("VALIDATION_FAILED");
    expect(error.fields?.body).toBe("invalid_key");
  });

  it("computes weighted scorecard summary from configured weights and max scores", () => {
    const criteria = normalizeScorecardConfig([
      { key: "fit", label: "Role fit", weight: 70, maxScore: 5 },
      { key: "comm", label: "Communication", weight: 30, maxScore: 10 },
    ]) as ScorecardCriterionConfig[];
    const scores: NormalizedScore[] = [
      { key: "fit", score: 4, comment: null },
      { key: "comm", score: 8, comment: "clear" },
    ];
    const summary = calculateScorecardSummary(criteria, scores);
    // fit = 4/5 = .8 *70 = 56; comm = 8/10 = .8 *30 = 24; weighted avg = 80/100 = .8
    expect(summary.totalWeight).toBe(100);
    expect(summary.weightedScore).toBe(0.8);
    expect(summary.criteria.map((row) => row.score)).toEqual([4, 8]);
  });

  it("returns null weighted score when no criteria/weight exists", () => {
    expect(calculateScorecardSummary([], []).weightedScore).toBeNull();
  });
});
