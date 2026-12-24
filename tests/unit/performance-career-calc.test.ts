import { describe, expect, it } from "vitest";
import {
  computeCompetencyGap,
  computeTenureYears,
  evaluatePromotionReadiness,
  extractCompetencyLevel,
  isLeveledCompetency,
  isValidCareerNextRoles,
  isValidCompetencyLevels,
  isValidReadinessCriteria,
  parseReadinessCriteria,
} from "@/lib/performance/calc";
import {
  upsertCareerPathSchema,
  upsertCompetencyFrameworkSchema,
  upsertCompetencyMappingSchema,
  createDevelopmentPlanSchema,
  parsePerformanceInput,
} from "@/lib/performance/schemas";
import {
  canTransitionDevelopmentPlan,
  DEVELOPMENT_PLAN_TRANSITIONS,
} from "@/lib/performance/state";
import { DomainError } from "@/lib/platform/errors";
describe("competency gap calculation", () => {
  it("computes leveled gaps and keeps missing data incomplete", () => {
    expect(
      computeCompetencyGap({
        expectedLevel: 4,
        currentLevel: 3,
        leveled: true,
      }),
    ).toEqual({
      expectedLevel: 4,
      currentLevel: 3,
      gap: 1,
      incomplete: false,
    });
    expect(
      computeCompetencyGap({
        expectedLevel: 3,
        currentLevel: 5,
        leveled: true,
      }).gap,
    ).toBe(-2);
    expect(
      computeCompetencyGap({
        expectedLevel: 4,
        currentLevel: null,
        leveled: true,
      }),
    ).toEqual({
      expectedLevel: 4,
      currentLevel: null,
      gap: null,
      incomplete: true,
    });
    expect(
      computeCompetencyGap({
        expectedLevel: null,
        currentLevel: 2,
        leveled: true,
      }),
    ).toEqual({
      expectedLevel: null,
      currentLevel: 2,
      gap: null,
      incomplete: true,
    });
  });
  it("computes binary gaps with the required flag", () => {
    expect(
      computeCompetencyGap({
        expectedLevel: 1,
        currentLevel: 0,
        required: true,
        leveled: false,
      }),
    ).toEqual({
      expectedLevel: 1,
      currentLevel: 0,
      gap: 1,
      incomplete: false,
    });
    expect(
      computeCompetencyGap({
        expectedLevel: 1,
        currentLevel: 1,
        required: true,
        leveled: false,
      }).gap,
    ).toBe(0);
    expect(
      computeCompetencyGap({
        expectedLevel: 1,
        currentLevel: 0,
        required: false,
        leveled: false,
      }).gap,
    ).toBe(0);
    expect(
      computeCompetencyGap({
        expectedLevel: 1,
        currentLevel: null,
        required: true,
        leveled: false,
      }),
    ).toMatchObject({ gap: null, incomplete: true });
  });
  it("validates level definitions and extracts levels from assessment scores", () => {
    const levels = [
      { level: 1, label: "Basic", description: "Basic level" },
      { level: 2, label: "Proficient" },
    ];
    expect(isValidCompetencyLevels(levels)).toBe(true);
    expect(isValidCompetencyLevels([])).toBe(false);
    expect(
      isValidCompetencyLevels([
        { level: 1, label: "A" },
        { level: 1, label: "B" },
      ]),
    ).toBe(false);
    expect(isValidCompetencyLevels([{ level: 0, label: "A" }])).toBe(false);
    expect(isLeveledCompetency(levels)).toBe(true);
    expect(isLeveledCompetency(null)).toBe(false);
    expect(
      extractCompetencyLevel(
        [{ criterionId: "competency:c1", score: 4, category: "COMPETENCY" }],
        "c1",
      ),
    ).toBe(4);
    expect(
      extractCompetencyLevel([{ competencyId: "c1", score: 3 }], "c1"),
    ).toBe(3);
    expect(extractCompetencyLevel({ c1: 5 }, "c1")).toBe(5);
    expect(
      extractCompetencyLevel({ "competency:c1": { score: 2 } }, "c1"),
    ).toBe(2);
    expect(
      extractCompetencyLevel([{ criterionId: "goal-1", score: 4 }], "c1"),
    ).toBeNull();
  });
});
describe("career readiness calculation", () => {
  const now = new Date("2026-01-01T00:00:00.000Z");
  it("computes tenure years and handles invalid or future dates", () => {
    expect(computeTenureYears(new Date("2024-01-01T00:00:00.000Z"), now)).toBe(
      2,
    );
    expect(computeTenureYears(new Date("2025-07-01T00:00:00.000Z"), now)).toBe(
      0.5,
    );
    // 42 days discriminates 365.25 (0.11499 -> 0.11) from 365 (0.11507 -> 0.12).
    expect(computeTenureYears(new Date("2025-11-20T00:00:00.000Z"), now)).toBe(
      0.11,
    );
    expect(computeTenureYears(null, now)).toBeNull();
    expect(computeTenureYears("not-a-date", now)).toBeNull();
    expect(computeTenureYears(new Date("2027-01-01T00:00:00.000Z"), now)).toBe(
      0,
    );
  });
  it("returns insufficient data when rating or tenure is missing", () => {
    const result = evaluatePromotionReadiness({
      performanceRating: null,
      tenureYears: 2,
      competencyGaps: [0],
      openDevelopmentPlans: 0,
      criteria: { minPerformanceRating: 3 },
    });
    expect(result.status).toBe("INSUFFICIENT_DATA");
    expect(result.sufficientData).toBe(false);
    expect(result.summary).toBe("insufficient data");
    expect(result.missingData).toEqual(["performanceRating"]);
    const missingTenure = evaluatePromotionReadiness({
      performanceRating: 4,
      tenureYears: null,
    });
    expect(missingTenure.status).toBe("INSUFFICIENT_DATA");
    expect(missingTenure.missingData).toEqual([
      "tenureYears",
      "competencyGaps",
    ]);
    const incompleteGap = evaluatePromotionReadiness({
      performanceRating: 4,
      tenureYears: 2,
      competencyGaps: [1, null],
      openDevelopmentPlans: 0,
      criteria: { maxCompetencyGap: 5 },
    });
    expect(incompleteGap.status).toBe("INSUFFICIENT_DATA");
    expect(incompleteGap.sufficientData).toBe(false);
    expect(incompleteGap.missingData).toContain("competencyGaps");
  });
  it("evaluates readiness criteria descriptively", () => {
    const ready = evaluatePromotionReadiness({
      performanceRating: 4,
      tenureYears: 2,
      competencyGaps: [1, -1],
      openDevelopmentPlans: 0,
      criteria: {
        minPerformanceRating: 3.5,
        maxCompetencyGap: 1,
        minTenureYears: 1,
        maxOpenDevelopmentPlans: 0,
      },
    });
    expect(ready.status).toBe("READY");
    expect(ready.maxCompetencyGap).toBe(1);
    expect(ready.failedCriteria).toEqual([]);
    const notReady = evaluatePromotionReadiness({
      performanceRating: 2.5,
      tenureYears: 0.5,
      competencyGaps: [3],
      openDevelopmentPlans: 2,
      criteria: {
        minPerformanceRating: 3.5,
        maxCompetencyGap: 1,
        minTenureYears: 1,
        maxOpenDevelopmentPlans: 0,
      },
    });
    expect(notReady.status).toBe("NOT_READY");
    expect(notReady.failedCriteria).toEqual([
      "minPerformanceRating",
      "maxCompetencyGap",
      "minTenureYears",
      "maxOpenDevelopmentPlans",
    ]);
  });
  it("validates next roles and readiness criteria JSON", () => {
    expect(isValidCareerNextRoles([{ positionId: "p1", notes: "next" }])).toBe(
      true,
    );
    expect(isValidCareerNextRoles(["p1"])).toBe(true);
    expect(isValidCareerNextRoles({ p1: "next" })).toBe(true);
    expect(isValidCareerNextRoles([])).toBe(false);
    expect(isValidCareerNextRoles({})).toBe(false);
    expect(isValidCareerNextRoles([{ notes: "missing id" }])).toBe(false);
    expect(isValidReadinessCriteria({ minPerformanceRating: 3 })).toBe(true);
    expect(isValidReadinessCriteria({ minPerformanceRating: -1 })).toBe(false);
    expect(isValidReadinessCriteria({ unknown: 1 })).toBe(true);
    expect(
      parseReadinessCriteria({ minTenureYears: 2, maxOpenDevelopmentPlans: 0 }),
    ).toEqual({
      minTenureYears: 2,
      maxOpenDevelopmentPlans: 0,
    });
    expect(parseReadinessCriteria({ minRating: 4, minTenure: 1.5 })).toEqual({
      minPerformanceRating: 4,
      minTenureYears: 1.5,
    });
  });
});
describe("development plan state and schemas", () => {
  it("transitions through completed to closed", () => {
    expect(DEVELOPMENT_PLAN_TRANSITIONS.ACTIVE).toEqual(["COMPLETED"]);
    expect(canTransitionDevelopmentPlan("ACTIVE", "COMPLETED")).toBe(true);
    expect(canTransitionDevelopmentPlan("COMPLETED", "CLOSED")).toBe(true);
    expect(canTransitionDevelopmentPlan("DRAFT", "ACTIVE")).toBe(true);
    expect(canTransitionDevelopmentPlan("CLOSED", "ACTIVE")).toBe(false);
  });
  it("parses competency framework, mapping, career path and development plan input", () => {
    const framework = parsePerformanceInput(upsertCompetencyFrameworkSchema, {
      cloneTemplate: "SHINE",
    });
    expect(framework.cloneTemplate).toBe("SHINE");
    const mapping = parsePerformanceInput(upsertCompetencyMappingSchema, {
      positionId: "pos-1",
      frameworkId: "fw-1",
      competencyId: "c-1",
      expectedLevel: 3,
      required: true,
    });
    expect(mapping.expectedLevel).toBe(3);
    const plan = parsePerformanceInput(createDevelopmentPlanSchema, {
      employeeId: "emp-1",
      items: [
        {
          action: "Complete leadership course",
          type: "TRAINING",
          targetDate: "2026-06-30",
          successMeasure: "Certificate",
          competencyId: "c-1",
        },
      ],
    });
    expect(plan.items[0].targetDate).toBe("2026-06-30");
    expect(() =>
      parsePerformanceInput(createDevelopmentPlanSchema, {
        employeeId: "emp-1",
        items: [
          {
            action: "No date",
            type: "TRAINING",
            successMeasure: "Done",
          },
        ],
      }),
    ).not.toThrow();
    expect(() =>
      parsePerformanceInput(upsertCareerPathSchema, {
        fromPositionId: "pos-1",
        nextRoles: [],
      }),
    ).toThrow(DomainError);
    const path = parsePerformanceInput(upsertCareerPathSchema, {
      fromPositionId: "pos-1",
      nextRoles: [{ positionId: "pos-2", notes: "next" }],
      readinessCriteria: { minPerformanceRating: 3.5 },
    });
    expect(path.readinessCriteria).toEqual({ minPerformanceRating: 3.5 });
  });
});
