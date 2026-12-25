import { z } from "zod";
import {
  isValidCareerNextRoles,
  isValidReadinessCriteria,
} from "@/lib/performance/calc";
import {
  buildBehavioralRef,
  buildNextRolesPayload,
  buildReadinessCriteriaPayload,
  type NextRoleFormRow,
  type ReadinessCriteriaFormValues,
} from "./helpers";

const requiredId = z
  .string()
  .trim()
  .min(1, "validation.required")
  .max(64, "validation.maxLength");
const optionalId = z.string().trim().max(64, "validation.maxLength").optional();
const requiredText = (max: number) =>
  z
    .string()
    .trim()
    .min(1, "validation.required")
    .max(max, "validation.maxLength");
const optionalText = (max: number) =>
  z.string().trim().max(max, "validation.maxLength");
const dateOnly = z
  .string()
  .trim()
  .refine((value) => {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
    const parsed = new Date(`${value}T00:00:00.000Z`);
    return (
      !Number.isNaN(parsed.getTime()) &&
      parsed.toISOString().slice(0, 10) === value
    );
  }, "validation.date");
const optionalDateOnly = z
  .string()
  .trim()
  .refine(
    (value) => value === "" || dateOnly.safeParse(value).success,
    "validation.date",
  );
const numberInput = (message = "validation.number") =>
  z.number({ error: message }).finite(message);
const intInput = (message = "validation.integer") =>
  z
    .number({ error: "validation.number" })
    .int(message)
    .finite("validation.number");
const clientRequestId = z
  .string()
  .trim()
  .min(1, "validation.required")
  .max(128, "validation.maxLength");

export const FREQUENCY_VALUES = [
  "LIVE",
  "WEEKLY",
  "MONTHLY",
  "QUARTERLY",
  "SEMESTER",
  "ANNUAL",
] as const;
export type FrequencyValue = (typeof FREQUENCY_VALUES)[number];

function cycleFormSchemaFor(ratingScaleLimit?: number) {
  return z
    .object({
      companyId: requiredId,
      name: requiredText(200),
      periodStart: dateOnly,
      periodEnd: dateOnly,
      frequency: z.enum(FREQUENCY_VALUES),
      kpiWeight: numberInput(),
      competencyWeight: numberInput(),
      ratingScale: intInput()
        .min(1, "validation.scoreRange")
        .max(ratingScaleLimit ?? 10, "validation.scoreRange"),
      enable360: z.boolean(),
      enableCalibration: z.boolean(),
    })
    .superRefine((values, ctx) => {
      if (values.periodEnd <= values.periodStart) {
        ctx.addIssue({
          code: "custom",
          path: ["periodEnd"],
          message: "validation.dateRange",
        });
      }
      if (Math.abs(values.kpiWeight + values.competencyWeight - 100) > 1e-6) {
        ctx.addIssue({
          code: "custom",
          path: ["competencyWeight"],
          message: "validation.weightsSum",
        });
      }
      if (values.kpiWeight < 0 || values.competencyWeight < 0) {
        ctx.addIssue({
          code: "custom",
          path: ["kpiWeight"],
          message: "validation.positive",
        });
      }
    });
}
export const cycleFormSchema = cycleFormSchemaFor();
export type CycleFormValues = z.infer<typeof cycleFormSchema>;

export const changeGoalTargetFormSchema = z.object({
  targetValue: numberInput(),
  weight: numberInput().positive("validation.positive").nullable().optional(),
  effectiveFrom: dateOnly,
  reason: requiredText(500),
});
export type ChangeGoalTargetFormValues = z.infer<
  typeof changeGoalTargetFormSchema
>;

export function setGoalsFormSchemaFor(ratingScale: number) {
  const goalSchema = z.object({
    title: requiredText(200),
    description: optionalText(2000),
    unit: optionalText(40),
    weight: numberInput().positive("validation.positive"),
    targetValue: numberInput(),
    measurementMethod: optionalText(200),
    behavioral: z.record(
      z.string(),
      z.string().trim().max(500, "validation.maxLength"),
    ),
  });
  return z
    .object({
      employeeId: requiredId,
      goals: z.array(goalSchema).min(1, "validation.atLeastOne"),
    })
    .superRefine((values, ctx) => {
      let total = 0;
      values.goals.forEach((goal, index) => {
        total += Number.isFinite(goal.weight) ? goal.weight : 0;
        for (let score = 1; score <= ratingScale; score += 1) {
          const text = goal.behavioral[String(score)];
          if (typeof text !== "string" || text.trim().length === 0) {
            ctx.addIssue({
              code: "custom",
              path: ["goals", index, "behavioral", String(score)],
              message: "validation.required",
            });
          }
        }
      });
      if (Math.abs(total - 100) > 1e-6) {
        ctx.addIssue({
          code: "custom",
          path: ["goals"],
          message: "validation.weightsSum",
        });
      }
    });
}
export type SetGoalsFormValues = z.infer<
  ReturnType<typeof setGoalsFormSchemaFor>
>;

export function assessmentFormSchemaFor(
  ratingScale: number,
  criterionCount: number,
) {
  return z.object({
    scores: z
      .array(
        z.object({
          criterionId: requiredId,
          score: intInput()
            .min(1, "validation.scoreRange")
            .max(ratingScale, "validation.scoreRange"),
        }),
      )
      .length(criterionCount, "validation.atLeastOne"),
    comments: optionalText(2000),
  });
}
export type AssessmentFormValues = z.infer<
  ReturnType<typeof assessmentFormSchemaFor>
>;

export const assignPeerReviewersFormSchema = z.object({
  reviewerEmployeeIds: z.array(requiredId).min(1, "validation.atLeastOne"),
});
export type AssignPeerReviewersFormValues = z.infer<
  typeof assignPeerReviewersFormSchema
>;

export function calibrateFormSchemaFor(ratingScale: number) {
  return z.object({
    calibratedRating: numberInput()
      .min(1, "validation.scoreRange")
      .max(ratingScale, "validation.scoreRange"),
    calibrationNotes: optionalText(2000),
  });
}
export type CalibrateFormValues = z.infer<
  ReturnType<typeof calibrateFormSchemaFor>
>;

export const closeCycleFormSchema = z.object({
  waivers: z.record(
    z.string(),
    z.object({
      waive: z.boolean(),
      reason: optionalText(500),
    }),
  ),
});
export type CloseCycleFormValues = z.infer<typeof closeCycleFormSchema>;

export const frameworkFormSchema = z
  .object({
    name: optionalText(200),
    status: requiredText(40),
    cloneShine: z.boolean(),
  })
  .superRefine((values, ctx) => {
    if (!values.cloneShine && values.name.trim().length === 0) {
      ctx.addIssue({
        code: "custom",
        path: ["name"],
        message: "validation.required",
      });
    }
  });
export type FrameworkFormValues = z.infer<typeof frameworkFormSchema>;

export const competencyFormSchema = z.object({
  frameworkId: requiredId,
  code: requiredText(64),
  name: requiredText(200),
  category: optionalText(80),
  description: optionalText(1000),
  levelsJson: optionalText(4000).refine((value) => {
    if (value === "") return true;
    try {
      const parsed = JSON.parse(value) as unknown;
      if (parsed === null) return true;
      if (!Array.isArray(parsed) || parsed.length === 0) return false;
      return parsed.every((item) => {
        if (!item || typeof item !== "object" || Array.isArray(item)) {
          return false;
        }
        const record = item as Record<string, unknown>;
        return (
          typeof record.level === "number" &&
          Number.isInteger(record.level) &&
          record.level >= 1 &&
          typeof record.label === "string" &&
          record.label.trim().length > 0 &&
          (record.description === undefined ||
            record.description === null ||
            typeof record.description === "string")
        );
      });
    } catch {
      return false;
    }
  }, "validation.json"),
});
export type CompetencyFormValues = z.infer<typeof competencyFormSchema>;

export const mappingFormSchema = z.object({
  positionId: requiredId,
  frameworkId: requiredId,
  competencyId: requiredId,
  expectedLevel: numberInput()
    .int("validation.integer")
    .positive("validation.positive")
    .nullable(),
  required: z.boolean(),
});
export type MappingFormValues = z.infer<typeof mappingFormSchema>;

export const computeGapsFormSchema = z.object({
  cycleId: optionalId,
  employeeId: optionalId,
  positionId: optionalId,
});
export type ComputeGapsFormValues = z.infer<typeof computeGapsFormSchema>;

const developmentPlanItemFormSchema = z.object({
  action: requiredText(500),
  type: requiredText(80),
  targetDate: optionalDateOnly,
  successMeasure: requiredText(500),
  competencyId: optionalId,
});
export const developmentPlanFormSchema = z
  .object({
    employeeId: requiredId,
    cycleId: optionalId,
    items: z
      .array(developmentPlanItemFormSchema)
      .min(1, "validation.atLeastOne"),
    submit: z.boolean(),
  })
  .superRefine((values, ctx) => {
    if (!values.items.some((item) => item.targetDate.trim().length > 0)) {
      ctx.addIssue({
        code: "custom",
        path: ["items"],
        message: "performance.validation.targetDateRequired",
      });
    }
  });
export type DevelopmentPlanFormValues = z.infer<
  typeof developmentPlanFormSchema
>;

export const closeDevelopmentPlanFormSchema = z.object({
  evaluationNote: optionalText(2000),
});
export type CloseDevelopmentPlanFormValues = z.infer<
  typeof closeDevelopmentPlanFormSchema
>;

export type CareerPathFormValues = {
  fromPositionId: string;
  jobFamilyId: string;
  nextRoles: NextRoleFormRow[];
  criteria: ReadinessCriteriaFormValues;
  active: boolean;
};

export const careerPathFormSchema = z
  .object({
    fromPositionId: optionalText(64),
    jobFamilyId: optionalText(64),
    nextRoles: z
      .array(
        z.object({
          positionId: requiredId,
          notes: optionalText(200),
        }),
      )
      .min(1, "validation.atLeastOne"),
    criteria: z.object({
      minPerformanceRating: numberInput().nullable(),
      maxCompetencyGap: numberInput().nullable(),
      minTenureYears: numberInput().nullable(),
      maxOpenDevelopmentPlans: numberInput()
        .int("validation.integer")
        .nullable(),
    }),
    active: z.boolean(),
  })
  .superRefine((values, ctx) => {
    if (!values.fromPositionId && !values.jobFamilyId) {
      ctx.addIssue({
        code: "custom",
        path: ["fromPositionId"],
        message: "validation.required",
      });
    }
    if (!isValidCareerNextRoles(buildNextRolesPayload(values.nextRoles))) {
      ctx.addIssue({
        code: "custom",
        path: ["nextRoles"],
        message: "validation.atLeastOne",
      });
    }
    if (
      !isValidReadinessCriteria(buildReadinessCriteriaPayload(values.criteria))
    ) {
      ctx.addIssue({
        code: "custom",
        path: ["criteria"],
        message: "validation.invalid",
      });
    }
  });

// ---------------------------------------------------------------------------
// Action input schemas (next-safe-action). Every mutating action carries a
// client_request_id used as the idempotency key.
// ---------------------------------------------------------------------------
const actionWeightsSchema = z.strictObject({
  kpi: numberInput(),
  competency: numberInput(),
});

export const createCycleActionSchema = z.strictObject({
  companyId: requiredId,
  name: requiredText(200),
  periodStart: dateOnly,
  periodEnd: dateOnly,
  frequency: z.enum(FREQUENCY_VALUES),
  weights: actionWeightsSchema,
  ratingScale: intInput()
    .min(1, "validation.scoreRange")
    .max(10, "validation.scoreRange"),
  enable360: z.boolean(),
  enableCalibration: z.boolean(),
  client_request_id: clientRequestId,
});
export type CreateCycleActionInput = z.infer<typeof createCycleActionSchema>;

export const updateCycleActionSchema = z.strictObject({
  cycleId: requiredId,
  name: requiredText(200).optional(),
  periodStart: dateOnly.optional(),
  periodEnd: dateOnly.optional(),
  frequency: z.enum(FREQUENCY_VALUES).optional(),
  weights: actionWeightsSchema.optional(),
  ratingScale: intInput()
    .min(1, "validation.scoreRange")
    .max(10, "validation.scoreRange")
    .optional(),
  enable360: z.boolean().optional(),
  enableCalibration: z.boolean().optional(),
  client_request_id: clientRequestId,
});
export type UpdateCycleActionInput = z.infer<typeof updateCycleActionSchema>;

export const cycleActionSchema = z.strictObject({
  cycleId: requiredId,
  client_request_id: clientRequestId,
});

export const closeCycleActionSchema = z.strictObject({
  cycleId: requiredId,
  waivers: z
    .array(
      z.strictObject({
        reviewId: requiredId,
        reason: optionalText(500).optional(),
      }),
    )
    .optional(),
  client_request_id: clientRequestId,
});
export type CloseCycleActionInput = z.infer<typeof closeCycleActionSchema>;

export const reviewActionSchema = z.strictObject({
  reviewId: requiredId,
  client_request_id: clientRequestId,
});

export const calibrateReviewActionSchema = z.strictObject({
  reviewId: requiredId,
  calibratedRating: numberInput(),
  calibrationNotes: optionalText(2000).optional(),
  client_request_id: clientRequestId,
});
export type CalibrateReviewActionInput = z.infer<
  typeof calibrateReviewActionSchema
>;

const assessmentScoreInputSchema = z.strictObject({
  criterionId: requiredId,
  score: intInput(),
  weight: numberInput().min(0).optional(),
  category: z.enum(["KPI", "COMPETENCY"]).optional(),
});

export const assessmentActionSchema = z.strictObject({
  cycleId: requiredId,
  employeeId: requiredId.optional(),
  scores: z.array(assessmentScoreInputSchema).min(1, "validation.atLeastOne"),
  comments: optionalText(2000).optional(),
  draft: z.boolean().optional(),
  client_request_id: clientRequestId,
});
export type AssessmentActionInput = z.infer<typeof assessmentActionSchema>;

export const assignPeerReviewersActionSchema = z.strictObject({
  cycleId: requiredId,
  employeeId: requiredId,
  reviewerEmployeeIds: z.array(requiredId).min(1, "validation.atLeastOne"),
  client_request_id: clientRequestId,
});
export type AssignPeerReviewersActionInput = z.infer<
  typeof assignPeerReviewersActionSchema
>;

const goalInputActionSchema = z.strictObject({
  title: requiredText(200),
  description: optionalText(2000).optional(),
  unit: optionalText(40).optional(),
  weight: numberInput().positive("validation.positive"),
  measurementMethod: optionalText(200).optional(),
  behavioralRef: z.record(z.string(), z.string().trim().min(1)),
  targetValue: numberInput(),
});
export const setGoalsActionSchema = z.strictObject({
  cycleId: requiredId,
  employeeId: requiredId,
  goals: z.array(goalInputActionSchema).min(1, "validation.atLeastOne"),
  client_request_id: clientRequestId,
});
export type SetGoalsActionInput = z.infer<typeof setGoalsActionSchema>;

export const changeGoalTargetActionSchema = z.strictObject({
  goalId: requiredId,
  targetValue: numberInput(),
  weight: numberInput().positive("validation.positive").optional(),
  effectiveFrom: dateOnly,
  reason: requiredText(500),
  client_request_id: clientRequestId,
});
export type ChangeGoalTargetActionInput = z.infer<
  typeof changeGoalTargetActionSchema
>;

export const upsertFrameworkActionSchema = z.strictObject({
  id: requiredId.optional(),
  name: optionalText(200).optional(),
  status: requiredText(40).optional(),
  cloneShine: z.boolean().optional(),
  client_request_id: clientRequestId,
});
export type UpsertFrameworkActionInput = z.infer<
  typeof upsertFrameworkActionSchema
>;

const competencyLevelActionSchema = z.strictObject({
  level: intInput().min(1, "validation.positive"),
  label: requiredText(120),
  description: optionalText(500).optional(),
});

export const upsertCompetencyActionSchema = z.strictObject({
  id: requiredId.optional(),
  frameworkId: requiredId.optional(),
  code: requiredText(64).optional(),
  name: requiredText(200).optional(),
  category: optionalText(80).optional(),
  description: optionalText(1000).optional(),
  levels: z
    .union([
      z.array(competencyLevelActionSchema).min(1, "validation.atLeastOne"),
      z.null(),
    ])
    .optional(),
  client_request_id: clientRequestId,
});
export type UpsertCompetencyActionInput = z.infer<
  typeof upsertCompetencyActionSchema
>;

export const upsertMappingActionSchema = z.strictObject({
  positionId: requiredId,
  frameworkId: requiredId,
  competencyId: requiredId,
  expectedLevel: numberInput()
    .int("validation.integer")
    .positive("validation.positive")
    .nullable()
    .optional(),
  required: z.boolean().optional(),
  client_request_id: clientRequestId,
});
export type UpsertMappingActionInput = z.infer<
  typeof upsertMappingActionSchema
>;

export const computeGapsActionSchema = z.strictObject({
  cycleId: requiredId.optional(),
  employeeId: requiredId.optional(),
  positionId: requiredId.optional(),
  client_request_id: clientRequestId,
});
export type ComputeGapsActionInput = z.infer<typeof computeGapsActionSchema>;

const developmentPlanItemActionSchema = z.strictObject({
  action: requiredText(500),
  type: requiredText(80),
  targetDate: dateOnly.nullable().optional(),
  successMeasure: requiredText(500),
  competencyId: requiredId.optional(),
});

export const createDevelopmentPlanActionSchema = z.strictObject({
  employeeId: requiredId.optional(),
  cycleId: requiredId.optional(),
  items: z
    .array(developmentPlanItemActionSchema)
    .min(1, "validation.atLeastOne"),
  submit: z.boolean().optional(),
  client_request_id: clientRequestId,
});
export type CreateDevelopmentPlanActionInput = z.infer<
  typeof createDevelopmentPlanActionSchema
>;

export const updateDevelopmentPlanActionSchema = z.strictObject({
  planId: requiredId,
  items: z
    .array(developmentPlanItemActionSchema)
    .min(1, "validation.atLeastOne"),
  client_request_id: clientRequestId,
});
export type UpdateDevelopmentPlanActionInput = z.infer<
  typeof updateDevelopmentPlanActionSchema
>;

export const developmentPlanActionSchema = z.strictObject({
  planId: requiredId,
  client_request_id: clientRequestId,
});

export const closeDevelopmentPlanActionSchema = z.strictObject({
  planId: requiredId,
  evaluationNote: optionalText(2000).optional(),
  client_request_id: clientRequestId,
});
export type CloseDevelopmentPlanActionInput = z.infer<
  typeof closeDevelopmentPlanActionSchema
>;

export const upsertCareerPathActionSchema = z.strictObject({
  id: requiredId.optional(),
  fromPositionId: requiredId.nullable().optional(),
  jobFamilyId: requiredId.nullable().optional(),
  nextRoles: z.unknown().optional(),
  readinessCriteria: z.unknown().nullable().optional(),
  active: z.boolean().optional(),
  client_request_id: clientRequestId,
});
export type UpsertCareerPathActionInput = z.infer<
  typeof upsertCareerPathActionSchema
>;

const PERFORMANCE_ERROR_CODES = new Set([
  "WEIGHT_CONFIG_INVALID",
  "ASSESSMENT_WINDOW_CLOSED",
  "SCORE_OUT_OF_RANGE",
  "CALIBRATION_NOT_ENABLED",
  "CONFLICT_STATE",
  "VALIDATION_FAILED",
  "NOT_FOUND",
  "FORBIDDEN_SCOPE",
  "TENANT_SCOPE_VIOLATION",
  "IDEMPOTENCY_CONFLICT",
  "UNAUTHORIZED",
]);

export function resolvePerformanceActionError(
  code: string | null | undefined,
): string {
  if (!code) return "errors.unexpected";
  if (code.startsWith("errors.")) return code;
  if (PERFORMANCE_ERROR_CODES.has(code)) return `errors.${code}`;
  return "errors.unexpected";
}

export function buildGoalActionPayload(
  values: SetGoalsFormValues,
  ratingScale: number,
) {
  return values.goals.map((goal) => ({
    title: goal.title,
    description:
      goal.description.trim().length > 0 ? goal.description : undefined,
    unit: goal.unit.trim().length > 0 ? goal.unit : undefined,
    weight: goal.weight,
    measurementMethod:
      goal.measurementMethod.trim().length > 0
        ? goal.measurementMethod
        : undefined,
    behavioralRef: buildBehavioralRef(goal.behavioral, ratingScale),
    targetValue: goal.targetValue,
  }));
}

export function buildCycleActionPayload(values: CycleFormValues) {
  return {
    companyId: values.companyId,
    name: values.name,
    periodStart: values.periodStart,
    periodEnd: values.periodEnd,
    frequency: values.frequency,
    weights: { kpi: values.kpiWeight, competency: values.competencyWeight },
    ratingScale: values.ratingScale,
    enable360: values.enable360,
    enableCalibration: values.enableCalibration,
  };
}

export function buildCycleUpdateActionPayload(values: CycleFormValues) {
  return {
    name: values.name,
    periodStart: values.periodStart,
    periodEnd: values.periodEnd,
    frequency: values.frequency,
    weights: { kpi: values.kpiWeight, competency: values.competencyWeight },
    ratingScale: values.ratingScale,
    enable360: values.enable360,
    enableCalibration: values.enableCalibration,
  };
}

export function parseCompetencyLevelsJson(
  value: string,
): Array<{ level: number; label: string; description?: string }> | null {
  const trimmed = value.trim();
  if (trimmed === "") return null;
  const parsed = JSON.parse(trimmed) as unknown;
  if (parsed === null) return null;
  if (!Array.isArray(parsed)) return null;
  return parsed.map((item) => {
    const record = item as Record<string, unknown>;
    return {
      level: Number(record.level),
      label: String(record.label),
      ...(typeof record.description === "string" && record.description.trim()
        ? { description: record.description }
        : {}),
    };
  });
}

export function buildDevelopmentPlanItems(
  items: DevelopmentPlanFormValues["items"],
) {
  return items.map((item) => {
    const targetDate = item.targetDate.trim();
    const competencyId = item.competencyId?.trim();
    return {
      action: item.action,
      type: item.type,
      ...(targetDate ? { targetDate } : {}),
      successMeasure: item.successMeasure,
      ...(competencyId ? { competencyId } : {}),
    };
  });
}
