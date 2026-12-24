import { z } from "zod";
import { domainError } from "@/lib/platform/errors";
import {
  isValidCareerNextRoles,
  isValidReadinessCriteria,
} from "@/lib/performance/calc";

const dateOnlyString = z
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

const dateOnlySchema = z.union([
  dateOnlyString.transform((value) => new Date(`${value}T00:00:00.000Z`)),
  z
    .date()
    .transform(
      (value) =>
        new Date(
          Date.UTC(
            value.getUTCFullYear(),
            value.getUTCMonth(),
            value.getUTCDate(),
          ),
        ),
    ),
]);

const requiredString = (max: number) =>
  z.string().trim().min(1, "validation.required").max(max, "validation.max");

const optionalString = (max: number) =>
  z.string().trim().max(max, "validation.max").nullable().optional();

const populationSchema = z.strictObject({
  companyId: requiredString(64).optional(),
  companyIds: z.array(requiredString(64)).min(1).optional(),
  orgUnitIds: z.array(requiredString(64)).min(1).optional(),
  employmentTypeIds: z.array(requiredString(64)).min(1).optional(),
});

const frequencySchema = z.enum([
  "LIVE",
  "WEEKLY",
  "MONTHLY",
  "QUARTERLY",
  "SEMESTER",
  "ANNUAL",
]);

const weightsSchema = z.record(z.string(), z.number().finite().min(0));

export const createCycleSchema = z.strictObject({
  companyId: requiredString(64),
  name: requiredString(200),
  periodStart: dateOnlySchema,
  periodEnd: dateOnlySchema,
  frequency: frequencySchema,
  weights: weightsSchema,
  ratingScale: z.number().int().min(1).max(10).optional(),
  enable360: z.boolean().optional(),
  enableCalibration: z.boolean().optional(),
  population: populationSchema.nullable().optional(),
});

export const updateCycleSchema = z
  .strictObject({
    name: requiredString(200).optional(),
    periodStart: dateOnlySchema.optional(),
    periodEnd: dateOnlySchema.optional(),
    frequency: frequencySchema.optional(),
    weights: weightsSchema.optional(),
    ratingScale: z.number().int().min(1).max(10).optional(),
    enable360: z.boolean().optional(),
    enableCalibration: z.boolean().optional(),
    population: populationSchema.nullable().optional(),
  })
  .refine((value) => Object.keys(value).length > 0, {
    message: "validation.required",
  });

export const goalInputSchema = z.strictObject({
  title: requiredString(200),
  description: optionalString(2000),
  unit: optionalString(40),
  weight: z.number().finite().positive("validation.positive"),
  measurementMethod: optionalString(200),
  behavioralRef: z.json(),
  targetValue: z.number().finite(),
});

export const setGoalsSchema = z.strictObject({
  cycleId: requiredString(64),
  employeeId: requiredString(64),
  goals: z.array(goalInputSchema).min(1, "validation.required"),
});

export const changeGoalTargetSchema = z.strictObject({
  targetValue: z.number().finite(),
  weight: z.number().finite().positive("validation.positive").optional(),
  effectiveFrom: dateOnlySchema,
  reason: requiredString(500),
});

export const scoreCriterionSchema = z.strictObject({
  criterionId: requiredString(128),
  score: z.number().int("validation.integer"),
  weight: z.number().finite().min(0).optional(),
  category: z.enum(["KPI", "COMPETENCY"]).optional(),
});

export const submitAssessmentSchema = z.strictObject({
  cycleId: requiredString(64),
  employeeId: requiredString(64).optional(),
  reviewType: z.enum(["SELF", "MANAGER", "PEER"]),
  reviewerEmployeeId: requiredString(64).optional(),
  scores: z.array(scoreCriterionSchema).min(1, "validation.required"),
  comments: optionalString(2000),
  draft: z.boolean().optional(),
});

export const assignPeerReviewersSchema = z.strictObject({
  cycleId: requiredString(64),
  employeeId: requiredString(64),
  reviewerEmployeeIds: z
    .array(requiredString(64))
    .min(1, "validation.required"),
});

export const calibrateReviewSchema = z.strictObject({
  calibratedRating: z.number().finite(),
  calibrationNotes: optionalString(2000),
});

export const closeCycleSchema = z.strictObject({
  waivers: z
    .array(
      z.strictObject({
        reviewId: requiredString(64),
        reason: optionalString(500),
      }),
    )
    .optional(),
});

export type CreateCycleInput = z.input<typeof createCycleSchema>;
export type CreateCycleParsed = z.output<typeof createCycleSchema>;
export type UpdateCycleInput = z.input<typeof updateCycleSchema>;
export type UpdateCycleParsed = z.output<typeof updateCycleSchema>;
export type SetGoalsInput = z.input<typeof setGoalsSchema>;
export type SetGoalsParsed = z.output<typeof setGoalsSchema>;
export type ChangeGoalTargetInput = z.input<typeof changeGoalTargetSchema>;
export type SubmitAssessmentInput = z.input<typeof submitAssessmentSchema>;
export type SubmitAssessmentParsed = z.output<typeof submitAssessmentSchema>;
export type AssignPeerReviewersInput = z.input<
  typeof assignPeerReviewersSchema
>;
export type AssignPeerReviewersParsed = z.output<
  typeof assignPeerReviewersSchema
>;
export type CalibrateReviewInput = z.input<typeof calibrateReviewSchema>;
export type CloseCycleInput = z.input<typeof closeCycleSchema>;

function zodFields(
  issues: ReadonlyArray<{ path: PropertyKey[]; message: string }>,
  fallbackKey: string,
): Record<string, string> {
  const fields: Record<string, string> = {};
  for (const issue of issues) {
    const key =
      issue.path.length > 0
        ? issue.path.map((part) => String(part)).join(".")
        : fallbackKey;
    if (fields[key]) continue;
    fields[key] = issue.message.startsWith("validation.")
      ? issue.message
      : "validation.invalid";
  }
  return fields;
}

export function parsePerformanceInput<Schema extends z.ZodType>(
  schema: Schema,
  input: unknown,
  fallbackKey = "body",
): z.output<Schema> {
  const parsed = schema.safeParse(input);
  if (!parsed.success) {
    throw domainError(
      "VALIDATION_FAILED",
      zodFields(parsed.error.issues, fallbackKey),
    );
  }
  return parsed.data;
}

const competencyLevelSchema = z.strictObject({
  level: z.number().int("validation.integer").min(1, "validation.positive"),
  label: requiredString(120),
  description: optionalString(500),
});
const competencyLevelsSchema = z
  .union([
    z.array(competencyLevelSchema).min(1, "validation.required"),
    z.null(),
  ])
  .optional();
const frameworkCompetencySchema = z.strictObject({
  id: requiredString(64).optional(),
  code: requiredString(64),
  name: requiredString(200),
  category: optionalString(80),
  description: optionalString(1000),
  levels: competencyLevelsSchema,
});
const frameworkTemplateSchema = z
  .union([z.literal("SHINE"), z.boolean()])
  .optional();
export const upsertCompetencyFrameworkSchema = z.strictObject({
  id: requiredString(64).optional(),
  name: requiredString(200).optional(),
  status: requiredString(40).optional(),
  cloneTemplate: frameworkTemplateSchema,
  template: frameworkTemplateSchema,
  clone: frameworkTemplateSchema,
  cloneFromTemplate: frameworkTemplateSchema,
  templateCode: frameworkTemplateSchema,
  cloneShine: z.boolean().optional(),
  cloneShineTemplate: z.boolean().optional(),
  competencies: z.array(frameworkCompetencySchema).min(1).optional(),
});
export const upsertCompetencySchema = z.strictObject({
  id: requiredString(64).optional(),
  frameworkId: requiredString(64).optional(),
  code: requiredString(64).optional(),
  name: requiredString(200).optional(),
  category: optionalString(80),
  description: optionalString(1000),
  levels: competencyLevelsSchema,
});
export const upsertCompetencyMappingSchema = z.strictObject({
  positionId: requiredString(64),
  frameworkId: requiredString(64),
  competencyId: requiredString(64),
  expectedLevel: z
    .number()
    .int("validation.integer")
    .min(1, "validation.positive")
    .nullable()
    .optional(),
  required: z.boolean().optional(),
});
export const computeCompetencyGapsSchema = z.strictObject({
  cycleId: requiredString(64).optional(),
  employeeId: requiredString(64).optional(),
  positionId: requiredString(64).optional(),
});
const developmentPlanItemSchema = z.strictObject({
  action: requiredString(500),
  type: requiredString(80),
  targetDate: dateOnlyString.nullable().optional(),
  successMeasure: requiredString(500),
  competencyId: requiredString(64).optional(),
});
export const createDevelopmentPlanSchema = z.strictObject({
  employeeId: requiredString(64).optional(),
  cycleId: requiredString(64).optional(),
  items: z.array(developmentPlanItemSchema).min(1, "validation.required"),
  submit: z.boolean().optional(),
});
export const updateDevelopmentPlanSchema = z
  .strictObject({
    items: z
      .array(developmentPlanItemSchema)
      .min(1, "validation.required")
      .optional(),
  })
  .refine((value) => Object.keys(value).length > 0, {
    message: "validation.required",
  });
export const closeDevelopmentPlanSchema = z.strictObject({
  evaluationNote: optionalString(2000),
});
export const upsertCareerPathSchema = z
  .strictObject({
    id: requiredString(64).optional(),
    fromPositionId: requiredString(64).nullable().optional(),
    jobFamilyId: requiredString(64).nullable().optional(),
    nextRoles: z.json().optional(),
    readinessCriteria: z.json().nullable().optional(),
    active: z.boolean().optional(),
  })
  .superRefine((value, ctx) => {
    if (!value.id && !value.fromPositionId && !value.jobFamilyId) {
      ctx.addIssue({
        code: "custom",
        path: ["fromPositionId"],
        message: "validation.required",
      });
    }
    if (
      value.nextRoles !== undefined &&
      !isValidCareerNextRoles(value.nextRoles)
    ) {
      ctx.addIssue({
        code: "custom",
        path: ["nextRoles"],
        message: "validation.invalid",
      });
    }
    if (
      value.readinessCriteria !== undefined &&
      !isValidReadinessCriteria(value.readinessCriteria)
    ) {
      ctx.addIssue({
        code: "custom",
        path: ["readinessCriteria"],
        message: "validation.invalid",
      });
    }
  });
export const createTalentReviewSchema = z.strictObject({
  cycleId: requiredString(64).optional(),
  name: requiredString(200),
  placements: z.json().optional(),
});
export const updateTalentReviewSchema = z
  .strictObject({
    name: requiredString(200).optional(),
    status: z.enum(["DRAFT", "FINALIZED"]).optional(),
    placements: z.json().optional(),
  })
  .refine((value) => Object.keys(value).length > 0, {
    message: "validation.required",
  });
export type UpsertCompetencyFrameworkInput = z.input<
  typeof upsertCompetencyFrameworkSchema
>;
export type UpsertCompetencyFrameworkParsed = z.output<
  typeof upsertCompetencyFrameworkSchema
>;
export type UpsertCompetencyInput = z.input<typeof upsertCompetencySchema>;
export type UpsertCompetencyParsed = z.output<typeof upsertCompetencySchema>;
export type UpsertCompetencyMappingInput = z.input<
  typeof upsertCompetencyMappingSchema
>;
export type UpsertCompetencyMappingParsed = z.output<
  typeof upsertCompetencyMappingSchema
>;
export type ComputeCompetencyGapsInput = z.input<
  typeof computeCompetencyGapsSchema
>;
export type ComputeCompetencyGapsParsed = z.output<
  typeof computeCompetencyGapsSchema
>;
export type CreateDevelopmentPlanInput = z.input<
  typeof createDevelopmentPlanSchema
>;
export type UpdateDevelopmentPlanInput = z.input<
  typeof updateDevelopmentPlanSchema
>;
export type CloseDevelopmentPlanInput = z.input<
  typeof closeDevelopmentPlanSchema
>;
export type UpsertCareerPathInput = z.input<typeof upsertCareerPathSchema>;
export type UpsertCareerPathParsed = z.output<typeof upsertCareerPathSchema>;
export type CreateTalentReviewInput = z.input<typeof createTalentReviewSchema>;
export type UpdateTalentReviewInput = z.input<typeof updateTalentReviewSchema>;
