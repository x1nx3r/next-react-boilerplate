import { z } from "zod";
import { domainError } from "@/lib/platform/errors";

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
export type ChangeGoalTargetParsed = z.output<typeof changeGoalTargetSchema>;
export type SubmitAssessmentInput = z.input<typeof submitAssessmentSchema>;
export type SubmitAssessmentParsed = z.output<typeof submitAssessmentSchema>;
export type AssignPeerReviewersInput = z.input<
  typeof assignPeerReviewersSchema
>;
export type AssignPeerReviewersParsed = z.output<
  typeof assignPeerReviewersSchema
>;
export type CalibrateReviewInput = z.input<typeof calibrateReviewSchema>;
export type CalibrateReviewParsed = z.output<typeof calibrateReviewSchema>;
export type CloseCycleInput = z.input<typeof closeCycleSchema>;
export type CloseCycleParsed = z.output<typeof closeCycleSchema>;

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
