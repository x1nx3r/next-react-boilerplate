import { describe, expect, it } from "vitest";
import {
  ASSESSMENT_AUDIT_ACTIONS,
  canTransitionCycle,
  canTransitionGoal,
  canTransitionReview,
  isAssessmentWindowOpen,
  isOutstandingReviewStatus,
  isResolvedReviewStatus,
} from "@/lib/performance/state";
import {
  closeCycleSchema,
  createCycleSchema,
  parsePerformanceInput,
  submitAssessmentSchema,
} from "@/lib/performance/schemas";
import { DomainError } from "@/lib/platform/errors";

describe("performance state machines", () => {
  it("follows the cycle lifecycle and skips calibration only when disabled", () => {
    expect(canTransitionCycle("DRAFT", "PUBLISHED")).toBe(true);
    expect(canTransitionCycle("PUBLISHED", "IN_PROGRESS")).toBe(true);
    expect(
      canTransitionCycle("IN_PROGRESS", "CALIBRATION", {
        enableCalibration: false,
      }),
    ).toBe(false);
    expect(
      canTransitionCycle("IN_PROGRESS", "CALIBRATION", {
        enableCalibration: true,
      }),
    ).toBe(true);
    expect(canTransitionCycle("IN_PROGRESS", "FINALIZED")).toBe(true);
    expect(canTransitionCycle("CALIBRATION", "FINALIZED")).toBe(true);
    expect(canTransitionCycle("FINALIZED", "CLOSED")).toBe(true);
    expect(canTransitionCycle("CLOSED", "DRAFT")).toBe(false);
    expect(canTransitionCycle("DRAFT", "IN_PROGRESS")).toBe(false);
  });

  it("follows the review lifecycle without rewriting FINAL", () => {
    expect(canTransitionReview("DRAFT", "SUBMITTED")).toBe(true);
    expect(canTransitionReview("SUBMITTED", "IN_REVIEW")).toBe(true);
    expect(canTransitionReview("IN_REVIEW", "CALIBRATED")).toBe(true);
    expect(canTransitionReview("IN_REVIEW", "FINAL")).toBe(true);
    expect(canTransitionReview("CALIBRATED", "FINAL")).toBe(true);
    expect(canTransitionReview("FINAL", "CALIBRATED")).toBe(false);
    expect(canTransitionReview("DRAFT", "FINAL")).toBe(false);
  });

  it("follows the goal lifecycle", () => {
    expect(canTransitionGoal("DRAFT", "ACTIVE")).toBe(true);
    expect(canTransitionGoal("ACTIVE", "CHANGED")).toBe(true);
    expect(canTransitionGoal("ACTIVE", "CLOSED")).toBe(true);
    expect(canTransitionGoal("CHANGED", "CHANGED")).toBe(true);
    expect(canTransitionGoal("CHANGED", "CLOSED")).toBe(true);
    expect(canTransitionGoal("CLOSED", "ACTIVE")).toBe(false);
  });

  it("opens the assessment window only in IN_PROGRESS", () => {
    expect(isAssessmentWindowOpen("IN_PROGRESS")).toBe(true);
    expect(isAssessmentWindowOpen("PUBLISHED")).toBe(false);
    expect(isAssessmentWindowOpen("CALIBRATION")).toBe(false);
    expect(isAssessmentWindowOpen("CLOSED")).toBe(false);
  });

  it("classifies resolved and outstanding review states", () => {
    expect(isResolvedReviewStatus("IN_REVIEW")).toBe(true);
    expect(isResolvedReviewStatus("CALIBRATED")).toBe(true);
    expect(isResolvedReviewStatus("FINAL")).toBe(true);
    expect(isResolvedReviewStatus("SUBMITTED")).toBe(false);
    expect(isOutstandingReviewStatus("DRAFT")).toBe(true);
    expect(isOutstandingReviewStatus("SUBMITTED")).toBe(true);
    expect(isOutstandingReviewStatus("IN_REVIEW")).toBe(false);
  });

  it("maps assessment audit actions per review type", () => {
    expect(ASSESSMENT_AUDIT_ACTIONS).toEqual({
      SELF: "SELF_ASSESSMENT_SUBMITTED",
      MANAGER: "MANAGER_ASSESSMENT_SUBMITTED",
      PEER: "REVIEW_360_SUBMITTED",
    });
  });
});

describe("performance input schemas", () => {
  const validCycle = {
    companyId: "company-1",
    name: "2026 Q1",
    periodStart: "2026-01-01",
    periodEnd: "2026-03-31",
    frequency: "QUARTERLY",
    weights: { kpi: 70, competency: 30 },
  };

  it("parses valid cycle input and rejects invalid dates", () => {
    const parsed = parsePerformanceInput(createCycleSchema, validCycle);
    expect(parsed.periodStart.toISOString().slice(0, 10)).toBe("2026-01-01");
    expect(parsed.ratingScale).toBeUndefined();
    expect(() =>
      parsePerformanceInput(createCycleSchema, {
        ...validCycle,
        periodEnd: "2026-02-31",
      }),
    ).toThrow(DomainError);
  });

  it("requires integer scores and at least one criterion", () => {
    expect(() =>
      parsePerformanceInput(submitAssessmentSchema, {
        cycleId: "c1",
        employeeId: "e1",
        reviewType: "SELF",
        scores: [{ criterionId: "goal-1", score: 3.5 }],
      }),
    ).toThrow(DomainError);
    expect(() =>
      parsePerformanceInput(submitAssessmentSchema, {
        cycleId: "c1",
        employeeId: "e1",
        reviewType: "SELF",
        scores: [],
      }),
    ).toThrow(DomainError);
  });

  it("parses close waivers", () => {
    const parsed = parsePerformanceInput(closeCycleSchema, {
      waivers: [{ reviewId: "r1", reason: "employee left" }],
    });
    expect(parsed.waivers?.[0]?.reviewId).toBe("r1");
  });
});
