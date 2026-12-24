import { describe, expect, it } from "vitest";
import {
  aggregate360,
  calibrationDelta,
  categoryScores,
  compositeRating,
  daysBetween,
  durationWeightedAchievement,
  effectiveGoalWeights,
  effectiveWeightForCriterion,
  isAllowedRatingScale,
  isValidBehavioralRef,
  isValidCalibratedRating,
  isValidPopulationFilter,
  isValidScoreValue,
  isPeriodOrdered,
  ratingBand,
  ratingDistribution,
  readCycleWeights,
  resolveFinalRating,
  roundHalfUp,
  sumWeightValues,
  weightedScore,
  weightsSumTo100,
} from "@/lib/performance/calc";

describe("weighted score", () => {
  it("rounds half-up halves and avoids float drift", () => {
    expect(roundHalfUp(1.005, 2)).toBe(1.01);
    expect(roundHalfUp(4.125, 2)).toBe(4.13);
    expect(roundHalfUp(3.33335, 4)).toBe(3.3334);
    expect(roundHalfUp(Number.NaN, 2)).toBe(0);
  });

  it("computes sum(score*weight)/sum(weight)", () => {
    expect(
      weightedScore([
        { score: 4, weight: 60 },
        { score: 2, weight: 40 },
      ]),
    ).toBeCloseTo(3.2, 6);
  });

  it("excludes zero-weight criteria from numerator and denominator", () => {
    expect(
      weightedScore([
        { score: 5, weight: 0 },
        { score: 2, weight: 100 },
      ]),
    ).toBe(2);
    expect(weightedScore([])).toBe(0);
    expect(weightedScore([{ score: 5, weight: 0 }])).toBe(0);
  });

  it("splits KPI and competency categories and composes the rating", () => {
    const criteria = [
      { score: 5, weight: 50, category: "KPI" },
      { score: 4, weight: 50, category: "KPI" },
      { score: 3, weight: 25, category: "COMPETENCY" },
      { score: 4, weight: 25, category: "COMPETENCY" },
    ];
    const categories = categoryScores(criteria);
    expect(categories.kpi).toBeCloseTo(4.5, 6);
    expect(categories.competency).toBeCloseTo(3.5, 6);
    expect(
      compositeRating(
        {
          kpiScore: categories.kpi ?? 0,
          competencyScore: categories.competency ?? 0,
        },
        { kpi: 70, competency: 30 },
      ),
    ).toBeCloseTo(4.2, 6);
    expect(categoryScores([{ score: 4, weight: 10 }]).competency).toBeNull();
  });

  it("validates that weights are non-negative and sum to 100", () => {
    expect(sumWeightValues({ kpi: 70, competency: 30 })).toBe(100);
    expect(sumWeightValues({ kpi: 70, competency: -10 })).toBeNull();
    expect(sumWeightValues({})).toBeNull();
    expect(weightsSumTo100({ kpi: 70, competency: 30 })).toBe(true);
    expect(weightsSumTo100({ kpi: 70, competency: 20 })).toBe(false);
    expect(readCycleWeights({ kpi: 70, competency: 30 })).toEqual({
      kpi: 70,
      competency: 30,
    });
    expect(readCycleWeights({ kpiWeight: 50, competencyWeight: 50 })).toEqual({
      kpi: 50,
      competency: 50,
    });
    expect(readCycleWeights({ kpi: 50 })).toBeNull();
  });
});

describe("360 aggregation", () => {
  it("normalizes per reviewer and averages with reviewer weights", () => {
    const result = aggregate360([
      {
        reviewerId: "manager",
        submitted: true,
        weight: 2,
        scores: [
          { score: 4, weight: 50 },
          { score: 2, weight: 50 },
        ],
      },
      {
        reviewerId: "peer-1",
        submitted: true,
        weight: 1,
        scores: [{ score: 4, weight: 100 }],
      },
      {
        reviewerId: "peer-2",
        submitted: false,
        scores: [{ score: 1, weight: 100 }],
      },
    ]);
    expect(result.normalizedScores.manager).toBeCloseTo(3, 6);
    expect(result.normalizedScores["peer-1"]).toBeCloseTo(4, 6);
    expect(result.overallRating).toBeCloseTo(10 / 3, 4);
    expect(result.missingReviewers).toEqual(["peer-2"]);
    expect(result.includedReviewers).toEqual(["manager", "peer-1"]);
  });

  it("excludes missing reviewers from the denominator and never counts zero", () => {
    const result = aggregate360([
      { reviewerId: "a", submitted: true, scores: [{ score: 5, weight: 1 }] },
      { reviewerId: "b", submitted: false, scores: [{ score: 1, weight: 1 }] },
    ]);
    expect(result.overallRating).toBe(5);
    expect(result.includedReviewers).toEqual(["a"]);
    expect(result.missingReviewers).toEqual(["b"]);
    expect(
      aggregate360([{ reviewerId: "c", submitted: false, scores: [] }]),
    ).toMatchObject({
      overallRating: 0,
      includedReviewers: [],
      missingReviewers: ["c"],
    });
  });
});

describe("mid-cycle target change", () => {
  it("computes duration-weighted achievement", () => {
    expect(
      durationWeightedAchievement([
        { achievement: 80, days: 10 },
        { achievement: 100, days: 20 },
      ]),
    ).toBeCloseTo(93.3333, 4);
    expect(
      durationWeightedAchievement([
        { achievement: 80, days: 0 },
        { achievement: 60, days: 5 },
      ]),
    ).toBe(60);
    expect(durationWeightedAchievement([{ achievement: 80, days: 0 }])).toBe(0);
  });

  it("duration-weights effective goal weights across versions and resolves criteria", () => {
    const weights = effectiveGoalWeights(
      [
        {
          id: "goal-1",
          versions: [
            { effectiveFrom: new Date("2026-01-01T00:00:00.000Z"), weight: 60 },
            { effectiveFrom: new Date("2026-01-16T00:00:00.000Z"), weight: 90 },
          ],
        },
      ],
      new Date("2026-01-31T00:00:00.000Z"),
    );
    expect(weights["goal-1"]).toBeCloseTo(75, 4);
    expect(
      effectiveWeightForCriterion(
        { criterionId: "goal-1", score: 4, weight: 50 },
        weights,
      ),
    ).toBeCloseTo(75, 4);
    expect(
      effectiveWeightForCriterion(
        { criterionId: "goal:goal-1", score: 4, weight: 50 },
        weights,
      ),
    ).toBeCloseTo(75, 4);
    expect(
      effectiveWeightForCriterion(
        { criterionId: "competency:1", score: 4, weight: 50 },
        weights,
      ),
    ).toBe(50);
    expect(
      effectiveWeightForCriterion(
        { criterionId: "goal-1", score: 4, weight: 0 },
        weights,
      ),
    ).toBe(0);
    expect(
      weightedScore([
        { score: 5, weight: 0 },
        { score: 2, weight: 40 },
      ]),
    ).toBe(2);
  });

  it("counts whole days between dates", () => {
    expect(
      daysBetween(
        new Date("2026-01-01T00:00:00.000Z"),
        new Date("2026-01-31T00:00:00.000Z"),
      ),
    ).toBe(30);
    expect(
      daysBetween(
        new Date("2026-01-31T00:00:00.000Z"),
        new Date("2026-01-01T00:00:00.000Z"),
      ),
    ).toBe(0);
  });
});

describe("rating scale and bands", () => {
  it("allows 1-5 by default and 1-10 only with the tenant flag", () => {
    expect(isAllowedRatingScale(5, false)).toBe(true);
    expect(isAllowedRatingScale(10, false)).toBe(false);
    expect(isAllowedRatingScale(10, true)).toBe(true);
    expect(isAllowedRatingScale(7, true)).toBe(false);
    expect(isAllowedRatingScale(4.5, true)).toBe(false);
  });

  it("accepts only integer scores within the active scale", () => {
    expect(isValidScoreValue(1, 5)).toBe(true);
    expect(isValidScoreValue(5, 5)).toBe(true);
    expect(isValidScoreValue(6, 5)).toBe(false);
    expect(isValidScoreValue(0, 5)).toBe(false);
    expect(isValidScoreValue(3.5, 5)).toBe(false);
    expect(isValidScoreValue(10, 10)).toBe(true);
  });

  it("maps ratings onto five bands relative to the scale", () => {
    expect(ratingBand(4.5, 5)).toBe("OUTSTANDING");
    expect(ratingBand(3.5, 5)).toBe("EXCEEDS_EXPECTATIONS");
    expect(ratingBand(2.5, 5)).toBe("MEETS_EXPECTATIONS");
    expect(ratingBand(1.5, 5)).toBe("NEEDS_IMPROVEMENT");
    expect(ratingBand(1, 5)).toBe("UNSATISFACTORY");
    expect(ratingBand(9, 10)).toBe("OUTSTANDING");
    expect(ratingBand(2, 10)).toBe("UNSATISFACTORY");
  });
});

describe("calibration", () => {
  it("prefers calibrated > overall > weighted", () => {
    expect(
      resolveFinalRating({
        calibratedRating: 4.5,
        overallRating: 4,
        weightedScore: 3.5,
      }),
    ).toEqual({ rating: 4.5, source: "CALIBRATED" });
    expect(
      resolveFinalRating({ overallRating: 4, weightedScore: 3.5 }),
    ).toEqual({ rating: 4, source: "OVERALL" });
    expect(resolveFinalRating({ weightedScore: 3.5 })).toEqual({
      rating: 3.5,
      source: "WEIGHTED",
    });
    expect(resolveFinalRating({})).toEqual({ rating: null, source: "NONE" });
  });

  it("validates calibrated rating bounds and computes delta", () => {
    expect(isValidCalibratedRating(4.5, 5)).toBe(true);
    expect(isValidCalibratedRating(5, 5)).toBe(true);
    expect(isValidCalibratedRating(5.5, 5)).toBe(false);
    expect(isValidCalibratedRating(0.5, 5)).toBe(false);
    expect(isValidCalibratedRating(Number.NaN, 5)).toBe(false);
    expect(calibrationDelta(3.5, 4)).toBe(0.5);
    expect(calibrationDelta(null, 4)).toBeNull();
  });

  it("builds a five-band distribution", () => {
    expect(ratingDistribution([4.5, 3.5, 3.5, 2], 5)).toEqual([
      { band: "OUTSTANDING", count: 1 },
      { band: "EXCEEDS_EXPECTATIONS", count: 2 },
      { band: "MEETS_EXPECTATIONS", count: 0 },
      { band: "NEEDS_IMPROVEMENT", count: 1 },
      { band: "UNSATISFACTORY", count: 0 },
    ]);
  });
});

describe("pure validation helpers", () => {
  it("requires a behavioral description for every scale score", () => {
    const ref = {
      "1": "Poor",
      "2": "Below",
      "3": "Meets",
      "4": "Exceeds",
      "5": "Outstanding",
    };
    expect(isValidBehavioralRef(ref, 5)).toBe(true);
    expect(isValidBehavioralRef({ ...ref, "5": "" }, 5)).toBe(false);
    expect(isValidBehavioralRef({ "1": "Poor" }, 5)).toBe(false);
    expect(isValidBehavioralRef(null, 5)).toBe(false);
  });

  it("validates the population filter shape", () => {
    expect(isValidPopulationFilter(undefined)).toBe(true);
    expect(isValidPopulationFilter(null)).toBe(true);
    expect(
      isValidPopulationFilter({
        companyIds: ["c1"],
        orgUnitIds: ["o1"],
        employmentTypeIds: ["t1"],
      }),
    ).toBe(true);
    expect(isValidPopulationFilter({ unknown: ["x"] })).toBe(false);
    expect(isValidPopulationFilter({ orgUnitIds: [] })).toBe(false);
    expect(isValidPopulationFilter({ companyId: "" })).toBe(false);
  });

  it("requires ordered period windows", () => {
    expect(
      isPeriodOrdered(
        new Date("2026-01-01T00:00:00.000Z"),
        new Date("2026-03-31T00:00:00.000Z"),
      ),
    ).toBe(true);
    expect(
      isPeriodOrdered(
        new Date("2026-03-31T00:00:00.000Z"),
        new Date("2026-01-01T00:00:00.000Z"),
      ),
    ).toBe(false);
    expect(
      isPeriodOrdered(
        new Date("2026-01-01T00:00:00.000Z"),
        new Date("2026-01-01T00:00:00.000Z"),
      ),
    ).toBe(false);
  });
});
