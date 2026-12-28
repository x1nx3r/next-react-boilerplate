import { describe, expect, it } from "vitest";
import {
  buildBehavioralRef,
  buildNextRolesPayload,
  buildPerformanceHref,
  buildReadinessCriteriaPayload,
  careerPathSummary,
  criterionLabelKey,
  cycleFormDefaults,
  firstSearchParam,
  filterEmployeeOptions,
  formatPeriod,
  formatRating,
  isFieldMasked,
  latestGoalVersion,
  missingDataLabelKey,
  newClientRequestId,
  nextRolesPositionIds,
  nextRolesRows,
  parseCareerTab,
  parseCompetencyTab,
  parseCycleDetailTab,
  parseCycleStatusFilter,
  parseDevelopmentPlanItems,
  parseMyTab,
  parseOptionalIntegerInput,
  parseOptionalNumberInput,
  parseRequiredNumberInput,
  parseScoreRecords,
  readinessBadgeKey,
  selectDefaultCycle,
  summarizeCycleReviews,
  visiblePeerReviews,
  sumWeights,
} from "@/components/performance/helpers";
import {
  assessmentFormSchemaFor,
  assessmentActionSchema,
  buildCycleActionPayload,
  buildCycleUpdateActionPayload,
  buildDevelopmentPlanItems,
  buildGoalActionPayload,
  careerPathFormSchema,
  changeGoalTargetFormSchema,
  closeCycleFormSchema,
  competencyFormSchema,
  createCycleActionSchema,
  cycleFormSchema,
  developmentPlanFormSchema,
  mappingFormSchema,
  parseCompetencyLevelsJson,
  resolvePerformanceActionError as resolveFromSchemas,
  setGoalsFormSchemaFor,
  updateCycleActionSchema,
  upsertCareerPathActionSchema,
  upsertFrameworkActionSchema,
} from "@/components/performance/schemas";
import type { GoalView, ReviewView } from "@/components/performance/types";

const goal: GoalView = {
  id: "goal-1",
  cycleId: "cycle-1",
  employeeId: "emp-1",
  title: "Ship feature",
  description: null,
  unit: "%",
  weight: 60,
  measurementMethod: null,
  behavioralRef: { "1": "a", "2": "b", "3": "c", "4": "d", "5": "e" },
  status: "ACTIVE",
  versions: [
    {
      id: "v1",
      goalId: "goal-1",
      effectiveFrom: "2026-01-01",
      targetValue: 10,
      weight: 60,
      reason: "INITIAL",
      createdBy: "u1",
      createdAt: null,
    },
    {
      id: "v2",
      goalId: "goal-1",
      effectiveFrom: "2026-04-01",
      targetValue: 20,
      weight: 60,
      reason: "replan",
      createdBy: "u1",
      createdAt: null,
    },
  ],
};

function review(overrides: Partial<ReviewView>): ReviewView {
  return {
    id: `review-${Math.random()}`,
    cycleId: "cycle-1",
    employeeId: "emp-1",
    reviewType: "SELF",
    reviewerEmployeeId: null,
    status: "SUBMITTED",
    scores: null,
    comments: null,
    overallRating: null,
    weightedScore: null,
    calibratedRating: null,
    calibrationNotes: null,
    submittedAt: null,
    maskedFields: [],
    ...overrides,
  };
}

describe("performance UI navigation and query helpers", () => {
  it("parses tabs with safe fallbacks and builds hrefs", () => {
    expect(parseMyTab("peers")).toBe("peers");
    expect(parseMyTab(["self", "goals"])).toBe("self");
    expect(parseMyTab("unknown")).toBe("goals");
    expect(parseCompetencyTab(undefined)).toBe("gaps");
    expect(parseCompetencyTab("mappings")).toBe("mappings");
    expect(parseCompetencyTab("bogus")).toBe("gaps");
    expect(parseCareerTab("paths")).toBe("paths");
    expect(parseCareerTab("unknown")).toBe("readiness");
    expect(parseCycleDetailTab("goals")).toBe("goals");
    expect(parseCycleDetailTab(["participants"])).toBe("participants");
    expect(parseCycleDetailTab("unknown")).toBe("reviews");
    expect(parseCycleStatusFilter("CLOSED")).toBe("CLOSED");
    expect(parseCycleStatusFilter("bogus")).toBeUndefined();
    expect(firstSearchParam(["a", "b"])).toBe("a");
    expect(firstSearchParam("  trimmed ")).toBe("trimmed");
    expect(firstSearchParam("")).toBeUndefined();
    expect(
      buildPerformanceHref("/performance/my", { cycleId: "c1", tab: "peers" }),
    ).toBe("/performance/my?cycleId=c1&tab=peers");
    expect(
      buildPerformanceHref("/performance/career", { employeeId: undefined }),
    ).toBe("/performance/career");
  });
  it("filters employee choices case-insensitively and bounds the result", () => {
    const options = [
      { id: "emp-1", label: "STC-00001 — Alice" },
      { id: "emp-2", label: "STC-00002 — Bob" },
    ];
    expect(filterEmployeeOptions(options, "alice")).toEqual([options[0]]);
    expect(filterEmployeeOptions(options, "EMP-2")).toEqual([options[1]]);
    expect(filterEmployeeOptions(options, "", 1)).toEqual([options[0]]);
    expect(filterEmployeeOptions(options, "nobody")).toEqual([]);
  });
  it("formats ratings, periods and masked fields", () => {
    expect(formatRating(4.256, 5)).toBe("4.26 / 5");
    expect(formatRating(null)).toBe("—");
    expect(formatPeriod("2026-01-01", "2026-12-31")).toBe(
      "2026-01-01 – 2026-12-31",
    );
    expect(formatPeriod(null, null)).toBe("—");
    expect(isFieldMasked(["scores"], "scores")).toBe(true);
    expect(isFieldMasked([], "scores")).toBe(false);
    expect(latestGoalVersion(goal)?.targetValue).toBe(20);
    expect(latestGoalVersion({ ...goal, versions: [] })).toBeNull();
  });
  it("handles numeric inputs and weights with clear validation", () => {
    expect(parseOptionalNumberInput("")).toBeNull();
    expect(parseOptionalNumberInput(" -6.3 ")).toBe(-6.3);
    expect(parseOptionalIntegerInput("4")).toBe(4);
    expect(Number.isNaN(parseOptionalIntegerInput("4.5"))).toBe(true);
    expect(Number.isNaN(parseRequiredNumberInput(""))).toBe(true);
    expect(parseRequiredNumberInput("150")).toBe(150);
    expect(sumWeights([70, 30])).toBe(100);
    expect(sumWeights([70, 20])).toBe(90);
    const defaults = cycleFormDefaults(null, "company-1");
    expect(defaults.companyId).toBe("company-1");
    expect(defaults.frequency).toBe("ANNUAL");
    expect(defaults.kpiWeight + defaults.competencyWeight).toBe(100);
    const editDefaults = cycleFormDefaults(
      {
        companyId: "c2",
        name: "Annual",
        periodStart: "2026-01-01",
        periodEnd: "2026-12-31",
        frequency: "ANNUAL",
        weights: { kpi: 80, competency: 20 },
        ratingScale: 5,
        enable360: true,
        enableCalibration: false,
      },
      "ignored",
    );
    expect(editDefaults.companyId).toBe("c2");
    expect(editDefaults.kpiWeight).toBe(80);
    expect(editDefaults.enable360).toBe(true);
  });
  it("builds behavioral definitions per scale score", () => {
    const ref = buildBehavioralRef({ "1": " a ", "2": "b", "3": "c" }, 3);
    expect(ref).toEqual({ "1": "a", "2": "b", "3": "c" });
  });
  it("parses score records safely", () => {
    expect(
      parseScoreRecords([
        { criterionId: "g1", score: 4 },
        { criterionId: "g2", score: "4" },
        null,
        { criterionId: "g3", score: 5, weight: 2 },
      ]),
    ).toEqual([
      { criterionId: "g1", score: 4 },
      { criterionId: "g3", score: 5 },
    ]);
    expect(parseScoreRecords(null)).toEqual([]);
  });
  it("summarizes review progress and distribution deterministically", () => {
    const reviews = [
      review({
        id: "r1",
        employeeId: "e1",
        reviewType: "SELF",
        status: "SUBMITTED",
      }),
      review({
        id: "r2",
        employeeId: "e1",
        reviewType: "MANAGER",
        status: "IN_REVIEW",
        overallRating: 4,
        weightedScore: 3.5,
      }),
      review({
        id: "r3",
        employeeId: "e2",
        reviewType: "MANAGER",
        status: "CALIBRATED",
        overallRating: 2,
        calibratedRating: 1.5,
      }),
      review({
        id: "r4",
        employeeId: "e3",
        reviewType: "PEER",
        status: "DRAFT",
      }),
    ];
    const summary = summarizeCycleReviews(reviews, 5);
    expect(summary.progress).toEqual({
      total: 4,
      draft: 1,
      submitted: 1,
      inReview: 1,
      calibrated: 1,
      final: 0,
      resolved: 2,
      outstanding: 2,
    });
    const e1 = summary.results.find((result) => result.employeeId === "e1");
    expect(e1?.rating).toBe(4);
    expect(e1?.band).toBe("EXCEEDS_EXPECTATIONS");
    expect(e1?.source).toBe("OVERALL");
    const e2 = summary.results.find((result) => result.employeeId === "e2");
    expect(e2?.rating).toBe(1.5);
    expect(e2?.source).toBe("CALIBRATED");
    expect(
      summary.distribution.find((row) => row.band === "OUTSTANDING")?.count,
    ).toBe(0);
    expect(
      summary.distribution.reduce((total, row) => total + row.count, 0),
    ).toBe(2);
  });
  it("handles career path next roles and readiness criteria forms", () => {
    expect(nextRolesRows(null)).toEqual([]);
    expect(
      nextRolesRows(["p1", { positionId: "p2", notes: "stretch" }]),
    ).toEqual([
      { positionId: "p1", notes: "" },
      { positionId: "p2", notes: "stretch" },
    ]);
    expect(nextRolesRows({ p1: "next", p2: null })).toEqual([
      { positionId: "p1", notes: "next" },
      { positionId: "p2", notes: "" },
    ]);
    expect(
      buildNextRolesPayload([
        { positionId: " p1 ", notes: " lead " },
        { positionId: "", notes: "ignored" },
        { positionId: "p1", notes: "duplicate" },
      ]),
    ).toEqual([{ positionId: "p1", notes: "lead" }]);
    expect(nextRolesPositionIds({ p1: "x", p2: null })).toEqual(["p1", "p2"]);
    const criteria = careerPathSummary({
      id: "path-criteria",
      fromPositionId: null,
      jobFamilyId: "family-1",
      nextRoles: ["p1"],
      readinessCriteria: {
        minPerformanceRating: 3.5,
        maxGap: 2,
        minTenure: 1,
        maxOpenPlans: 0,
      },
      active: true,
    }).criteria;
    expect(criteria).toEqual({
      minPerformanceRating: 3.5,
      maxCompetencyGap: 2,
      minTenureYears: 1,
      maxOpenDevelopmentPlans: 0,
    });
    expect(buildReadinessCriteriaPayload(criteria)).toEqual({
      minPerformanceRating: 3.5,
      maxCompetencyGap: 2,
      minTenureYears: 1,
      maxOpenDevelopmentPlans: 0,
    });
    expect(
      buildReadinessCriteriaPayload({
        minPerformanceRating: null,
        maxCompetencyGap: null,
        minTenureYears: null,
        maxOpenDevelopmentPlans: null,
      }),
    ).toBeNull();
    expect(
      careerPathSummary({
        id: "path-1",
        fromPositionId: "p1",
        jobFamilyId: null,
        nextRoles: [{ positionId: "p2", notes: "grow" }],
        readinessCriteria: { minTenureYears: 2 },
        active: true,
      }).nextRoles,
    ).toEqual([{ positionId: "p2", notes: "grow" }]);
    expect(readinessBadgeKey("READY")).toBe("ready");
    expect(readinessBadgeKey("NOT_READY")).toBe("notReady");
    expect(readinessBadgeKey("OTHER")).toBe("insufficientData");
    expect(criterionLabelKey("minTenureYears")).toBe("criteria.minTenureYears");
    expect(criterionLabelKey("custom")).toBe("career.unknown");
    expect(missingDataLabelKey("tenureYears")).toBe("missing.tenureYears");
    expect(missingDataLabelKey("competencyGaps")).toBe(
      "missing.competencyGaps",
    );
    expect(missingDataLabelKey("unknown")).toBe("career.unknown");
  });
  it("parses development plan items and generates request ids", () => {
    expect(
      parseDevelopmentPlanItems([
        {
          action: "Mentor",
          type: "COACHING",
          targetDate: "2026-06-01",
          successMeasure: "2 sessions",
          competencyId: "c1",
        },
        null,
        { action: "Read" },
      ]),
    ).toEqual([
      {
        action: "Mentor",
        type: "COACHING",
        targetDate: "2026-06-01",
        successMeasure: "2 sessions",
        competencyId: "c1",
      },
      {
        action: "Read",
        type: "",
        targetDate: null,
        successMeasure: "",
        competencyId: null,
      },
    ]);
    expect(parseDevelopmentPlanItems(null)).toEqual([]);
    const first = newClientRequestId();
    const second = newClientRequestId();
    expect(first.length).toBeGreaterThan(8);
    expect(first).not.toBe(second);
  });
  it("maps action error codes to message keys", () => {
    expect(resolveFromSchemas("WEIGHT_CONFIG_INVALID")).toBe(
      "errors.WEIGHT_CONFIG_INVALID",
    );
    expect(resolveFromSchemas("errors.forbidden")).toBe("errors.forbidden");
    expect(resolveFromSchemas(null)).toBe("errors.unexpected");
    expect(resolveFromSchemas("SOMETHING_ELSE")).toBe("errors.unexpected");
    expect(resolveFromSchemas("IDEMPOTENCY_CONFLICT")).toBe(
      "errors.IDEMPOTENCY_CONFLICT",
    );
  });
});

describe("performance form and action schemas", () => {
  const validCycle = {
    companyId: "c1",
    name: "Annual 2026",
    periodStart: "2026-01-01",
    periodEnd: "2026-12-31",
    frequency: "ANNUAL" as const,
    kpiWeight: 70,
    competencyWeight: 30,
    ratingScale: 5,
    enable360: true,
    enableCalibration: false,
  };
  it("validates cycle weights, dates and payload mapping", () => {
    expect(cycleFormSchema.safeParse(validCycle).success).toBe(true);
    expect(
      cycleFormSchema.safeParse({ ...validCycle, competencyWeight: 20 })
        .success,
    ).toBe(false);
    expect(
      cycleFormSchema.safeParse({
        ...validCycle,
        periodEnd: "2025-12-31",
      }).success,
    ).toBe(false);
    expect(
      cycleFormSchema.safeParse({ ...validCycle, ratingScale: 11 }).success,
    ).toBe(false);
    expect(buildCycleActionPayload(cycleFormSchema.parse(validCycle))).toEqual({
      companyId: "c1",
      name: "Annual 2026",
      periodStart: "2026-01-01",
      periodEnd: "2026-12-31",
      frequency: "ANNUAL",
      weights: { kpi: 70, competency: 30 },
      ratingScale: 5,
      enable360: true,
      enableCalibration: false,
    });
    const updatePayload = buildCycleUpdateActionPayload(
      cycleFormSchema.parse(validCycle),
    );
    expect(updatePayload).not.toHaveProperty("companyId");
    expect(
      updateCycleActionSchema.safeParse({
        cycleId: "cycle-1",
        ...updatePayload,
        client_request_id: "req-update",
      }).success,
    ).toBe(true);
  });
  it("requires an idempotent client_request_id on cycle and meta actions", () => {
    expect(
      createCycleActionSchema.safeParse({
        companyId: "c1",
        name: "Cycle",
        periodStart: "2026-01-01",
        periodEnd: "2026-12-31",
        frequency: "ANNUAL",
        weights: { kpi: 70, competency: 30 },
        ratingScale: 5,
        enable360: false,
        enableCalibration: false,
      }).success,
    ).toBe(false);
    expect(
      createCycleActionSchema.safeParse({
        companyId: "c1",
        name: "Cycle",
        periodStart: "2026-01-01",
        periodEnd: "2026-12-31",
        frequency: "ANNUAL",
        weights: { kpi: 70, competency: 30 },
        ratingScale: 5,
        enable360: false,
        enableCalibration: false,
        client_request_id: "req-1",
      }).success,
    ).toBe(true);
    expect(
      createCycleActionSchema.safeParse({
        companyId: "c1",
        name: "Cycle",
        periodStart: "2026-01-01",
        periodEnd: "2026-12-31",
        frequency: "ANNUAL",
        weights: { kpi: 70, competency: 30 },
        ratingScale: 5,
        enable360: false,
        enableCalibration: false,
        client_request_id: "req-1",
        __proto__: { polluted: true },
      }).success,
    ).toBe(false);
    expect(
      upsertFrameworkActionSchema.safeParse({
        name: "Framework",
        client_request_id: "req-2",
      }).success,
    ).toBe(true);
    expect(
      upsertCareerPathActionSchema.safeParse({
        nextRoles: [{ positionId: "p1" }],
        client_request_id: "req-3",
      }).success,
    ).toBe(true);
  });
  it("validates goals weights and behavioral definitions", () => {
    const schema = setGoalsFormSchemaFor(3);
    const behavioral = { "1": "low", "2": "mid", "3": "high" };
    const values = {
      employeeId: "e1",
      goals: [
        {
          title: "Goal A",
          description: "",
          unit: "%",
          weight: 60,
          targetValue: 100,
          measurementMethod: "",
          behavioral,
        },
        {
          title: "Goal B",
          description: "",
          unit: "",
          weight: 40,
          targetValue: 5,
          measurementMethod: "",
          behavioral,
        },
      ],
    };
    expect(schema.safeParse(values).success).toBe(true);
    expect(
      schema.safeParse({
        ...values,
        goals: [{ ...values.goals[0], weight: 100 }],
      }).success,
    ).toBe(true);
    expect(
      schema.safeParse({
        ...values,
        goals: [values.goals[0]],
      }).success,
    ).toBe(false);
    expect(
      schema.safeParse({
        ...values,
        goals: [
          { ...values.goals[0], behavioral: { "1": "low", "2": "mid" } },
          values.goals[1],
        ],
      }).success,
    ).toBe(false);
    const parsed = schema.parse(values);
    expect(buildGoalActionPayload(parsed, 3)[0]).toMatchObject({
      title: "Goal A",
      weight: 60,
      targetValue: 100,
      behavioralRef: behavioral,
    });
    expect(
      changeGoalTargetFormSchema.safeParse({
        targetValue: 12,
        weight: null,
        effectiveFrom: "2026-02-01",
        reason: "replan",
      }).success,
    ).toBe(true);
  });
  it("validates assessment scores against the rating scale", () => {
    const schema = assessmentFormSchemaFor(5, 2);
    expect(
      schema.safeParse({
        scores: [
          { criterionId: "g1", score: 4 },
          { criterionId: "g2", score: 5 },
        ],
        comments: "",
      }).success,
    ).toBe(true);
    expect(
      schema.safeParse({
        scores: [
          { criterionId: "g1", score: 6 },
          { criterionId: "g2", score: 5 },
        ],
        comments: "",
      }).success,
    ).toBe(false);
    expect(
      schema.safeParse({
        scores: [
          { criterionId: "g1", score: 4.5 },
          { criterionId: "g2", score: 5 },
        ],
        comments: "",
      }).success,
    ).toBe(false);
    expect(
      assessmentActionSchema.safeParse({
        cycleId: "c1",
        scores: [{ criterionId: "g1", score: 4 }],
        client_request_id: "req-4",
      }).success,
    ).toBe(true);
  });
  it("validates competency, mapping, development and career payloads", () => {
    expect(
      competencyFormSchema.safeParse({
        frameworkId: "f1",
        code: "C1",
        name: "Competency",
        category: "",
        description: "",
        levelsJson: '[{"level":1,"label":"Basic"}]',
      }).success,
    ).toBe(true);
    expect(
      competencyFormSchema.safeParse({
        frameworkId: "f1",
        code: "C1",
        name: "Competency",
        category: "",
        description: "",
        levelsJson: "{bad",
      }).success,
    ).toBe(false);
    expect(
      parseCompetencyLevelsJson('[{"level":2,"label":"Advanced"}]'),
    ).toEqual([{ level: 2, label: "Advanced" }]);
    expect(parseCompetencyLevelsJson("")).toBeNull();
    expect(
      mappingFormSchema.safeParse({
        positionId: "p1",
        frameworkId: "f1",
        competencyId: "c1",
        expectedLevel: null,
        required: true,
      }).success,
    ).toBe(true);
    const planSchema = developmentPlanFormSchema;
    const basePlan = {
      employeeId: "e1",
      cycleId: "",
      submit: false,
      items: [
        {
          action: "Mentor",
          type: "COACHING",
          targetDate: "2026-06-01",
          successMeasure: "2 sessions",
          competencyId: "",
        },
      ],
    };
    expect(planSchema.safeParse(basePlan).success).toBe(true);
    expect(
      planSchema.safeParse({
        ...basePlan,
        items: [{ ...basePlan.items[0], targetDate: "" }],
      }).success,
    ).toBe(false);
    expect(buildDevelopmentPlanItems(planSchema.parse(basePlan).items)).toEqual(
      [
        {
          action: "Mentor",
          type: "COACHING",
          targetDate: "2026-06-01",
          successMeasure: "2 sessions",
        },
      ],
    );
    expect(
      careerPathFormSchema.safeParse({
        fromPositionId: "",
        jobFamilyId: "",
        nextRoles: [{ positionId: "p1", notes: "" }],
        criteria: {
          minPerformanceRating: null,
          maxCompetencyGap: null,
          minTenureYears: null,
          maxOpenDevelopmentPlans: null,
        },
        active: true,
      }).success,
    ).toBe(false);
    expect(
      careerPathFormSchema.safeParse({
        fromPositionId: "p1",
        jobFamilyId: "",
        nextRoles: [{ positionId: "p2", notes: "stretch" }],
        criteria: {
          minPerformanceRating: 3.5,
          maxCompetencyGap: null,
          minTenureYears: 1,
          maxOpenDevelopmentPlans: null,
        },
        active: true,
      }).success,
    ).toBe(true);
    expect(
      closeCycleFormSchema.safeParse({
        waivers: { r1: { waive: true, reason: "left" } },
      }).success,
    ).toBe(true);
  });
});

describe("performance default cycle and peer visibility helpers", () => {
  it("prefers an IN_PROGRESS cycle over PUBLISHED and any other status", () => {
    const cycles = [
      { id: "closed", status: "CLOSED" },
      { id: "published", status: "PUBLISHED" },
      { id: "active", status: "IN_PROGRESS" },
    ];
    expect(selectDefaultCycle(cycles)?.id).toBe("active");
    expect(
      selectDefaultCycle([
        { id: "closed", status: "CLOSED" },
        { id: "published", status: "PUBLISHED" },
      ])?.id,
    ).toBe("published");
    expect(selectDefaultCycle([{ id: "closed", status: "CLOSED" }])?.id).toBe(
      "closed",
    );
    expect(selectDefaultCycle([])).toBeUndefined();
  });
  it("hides DRAFT peer reviews from received peer feedback", () => {
    const peerDraft = review({
      id: "p1",
      reviewType: "PEER",
      status: "DRAFT",
      comments: "not submitted",
    });
    const peerSubmitted = review({
      id: "p2",
      reviewType: "PEER",
      status: "SUBMITTED",
      comments: "anonymous praise",
    });
    const selfReview = review({
      id: "s1",
      reviewType: "SELF",
      status: "SUBMITTED",
    });
    expect(
      visiblePeerReviews([peerDraft, peerSubmitted, selfReview]).map(
        (entry) => entry.id,
      ),
    ).toEqual(["p2"]);
  });
});
