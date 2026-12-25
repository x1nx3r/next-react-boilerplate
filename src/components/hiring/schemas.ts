import { z } from "zod";
import type { ScorecardCriterionConfig } from "@/lib/hiring/state";
import { toIsoDateTime } from "./helpers";
import type { PipelineStageFormRow, ScorecardCriterionFormRow } from "./types";

export const VACANCY_STATUS_VALUES_FORM = [
  "DRAFT",
  "OPEN",
  "ON_HOLD",
  "CLOSED",
  "ARCHIVED",
] as const;
export const INTERVIEW_MODE_VALUES = ["ONLINE", "OFFLINE"] as const;
export const SCORECARD_RECOMMENDATION_VALUES = [
  "HIRE",
  "NO_HIRE",
  "HOLD",
] as const;
export const OFFER_DELIVERY_CHANNELS = ["EMAIL", "PORTAL"] as const;
export const OFFER_CREATE_STATUS_VALUES = ["DRAFT", "READY_TO_SEND"] as const;
export const CLOSE_VACANCY_MODES = ["HOLD", "REJECT"] as const;
export const STAGE_TERMINAL_TARGETS = ["REJECTED", "WITHDRAWN"] as const;

const requiredId = z
  .string()
  .trim()
  .min(1, "validation.required")
  .max(64, "validation.maxLength");
const optionalId = z.string().trim().max(64, "validation.maxLength");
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
const moneyText = z
  .string()
  .trim()
  .refine(
    (value) => value === "" || /^\d+(?:\.\d{1,2})?$/.test(value),
    "validation.number",
  );
const clientRequestId = z
  .string()
  .trim()
  .min(1, "validation.required")
  .max(128, "validation.maxLength");
const numberInput = (message = "validation.number") =>
  z.number({ error: message }).finite(message);
const intInput = (message = "validation.integer") =>
  z
    .number({ error: "validation.number" })
    .int(message)
    .finite("validation.number");

const STAGE_KEY_PATTERN = /^[A-Z][A-Z0-9_]{0,63}$/;
const CRITERION_KEY_PATTERN = /^[A-Za-z][A-Za-z0-9_.-]{0,63}$/;

const pipelineStageFormSchema = z
  .object({
    key: z
      .string()
      .trim()
      .min(1, "validation.required")
      .max(64, "validation.maxLength")
      .refine(
        (value) => STAGE_KEY_PATTERN.test(value.toUpperCase()),
        "validation.invalid",
      ),
    label: requiredText(100),
    allowSkip: z.boolean(),
    terminal: z.boolean(),
  })
  .superRefine((stage, ctx) => {
    if (stage.key.trim().toUpperCase() === "HIRED" && !stage.terminal) {
      ctx.addIssue({
        code: "custom",
        path: ["terminal"],
        message: "validation.invalid",
      });
    }
  });

const scorecardCriterionFormSchema = z.object({
  key: z
    .string()
    .trim()
    .min(1, "validation.required")
    .max(64, "validation.maxLength")
    .refine((value) => CRITERION_KEY_PATTERN.test(value), "validation.invalid"),
  label: requiredText(100),
  weight: numberInput()
    .positive("validation.positive")
    .max(1000, "validation.max"),
  maxScore: numberInput()
    .positive("validation.positive")
    .max(1000, "validation.max"),
});

function uniqueKeys(
  rows: ReadonlyArray<{ key: string }>,
  path: "pipelineStages" | "scorecardCriteria",
  ctx: z.RefinementCtx,
) {
  const seen = new Set<string>();
  rows.forEach((row, index) => {
    const normalized = row.key.trim().toUpperCase();
    if (seen.has(normalized)) {
      ctx.addIssue({
        code: "custom",
        path: [path, index, "key"],
        message: "validation.invalid",
      });
    }
    seen.add(normalized);
  });
}

export const vacancyFormSchema = z
  .object({
    companyId: requiredId,
    title: requiredText(200),
    positionId: optionalId,
    orgUnitId: optionalId,
    employmentTypeId: optionalId,
    headcount: intInput()
      .min(1, "validation.positive")
      .max(10000, "validation.max"),
    description: requiredText(20000),
    requirements: optionalText(20000),
    hiringManagerEmployeeId: optionalId,
    pipelineStages: z
      .array(pipelineStageFormSchema)
      .min(1, "validation.atLeastOne")
      .max(50, "validation.maxLength"),
    scorecardCriteria: z
      .array(scorecardCriterionFormSchema)
      .max(50, "validation.maxLength"),
  })
  .superRefine((values, ctx) => {
    uniqueKeys(values.pipelineStages, "pipelineStages", ctx);
    uniqueKeys(values.scorecardCriteria, "scorecardCriteria", ctx);
  });
export type VacancyFormValues = z.infer<typeof vacancyFormSchema>;

export const closeVacancyFormSchema = z.object({
  reason: requiredText(1000),
  activeApplications: z.enum(CLOSE_VACANCY_MODES),
});
export type CloseVacancyFormValues = z.infer<typeof closeVacancyFormSchema>;

export function stageMoveFormSchemaFor(
  stages: ReadonlyArray<{ key: string; terminal: boolean }>,
) {
  return z
    .object({
      targetStage: requiredText(64),
      reason: optionalText(1000),
    })
    .superRefine((values, ctx) => {
      const target = values.targetStage.trim().toUpperCase();
      const isAdverse = (STAGE_TERMINAL_TARGETS as readonly string[]).includes(
        target,
      );
      const targetStage = stages.find(
        (stage) => stage.key.toUpperCase() === target,
      );
      if ((isAdverse || targetStage?.terminal) && !values.reason.trim()) {
        ctx.addIssue({
          code: "custom",
          path: ["reason"],
          message: "validation.required",
        });
      }
    });
}
export type StageMoveFormValues = z.infer<
  ReturnType<typeof stageMoveFormSchemaFor>
>;

export const interviewFormSchema = z.object({
  applicationId: requiredId,
  scheduledAt: requiredText(64),
  durationMinutes: intInput()
    .min(1, "validation.positive")
    .max(1440, "validation.max"),
  mode: z.enum(INTERVIEW_MODE_VALUES),
  locationOrUrl: optionalText(500),
  interviewerEmployeeIds: z
    .array(requiredId)
    .min(1, "validation.atLeastOne")
    .max(50, "validation.maxLength"),
});
export type InterviewFormValues = z.infer<typeof interviewFormSchema>;

export const interviewEditFormSchema = interviewFormSchema.omit({
  applicationId: true,
});
export type InterviewEditFormValues = z.infer<typeof interviewEditFormSchema>;

export const cancelInterviewFormSchema = z.object({
  reason: optionalText(1000),
});
export type CancelInterviewFormValues = z.infer<
  typeof cancelInterviewFormSchema
>;

export function scorecardFormSchemaFor(
  criteria: readonly ScorecardCriterionConfig[],
) {
  return z
    .object({
      scores: z.array(
        z.object({
          key: z.string().trim().min(1, "validation.required"),
          score: numberInput(),
          comment: optionalText(2000),
        }),
      ),
      recommendation: z.enum(SCORECARD_RECOMMENDATION_VALUES),
      notes: optionalText(5000),
    })
    .superRefine((values, ctx) => {
      for (const criterion of criteria) {
        const entry = values.scores.find(
          (row) => row.key.toUpperCase() === criterion.key.toUpperCase(),
        );
        if (!entry) {
          ctx.addIssue({
            code: "custom",
            path: ["scores"],
            message: "validation.required",
          });
          continue;
        }
        if (
          !Number.isFinite(entry.score) ||
          entry.score < 0 ||
          entry.score > criterion.maxScore
        ) {
          const index = values.scores.findIndex(
            (row) => row.key.toUpperCase() === criterion.key.toUpperCase(),
          );
          ctx.addIssue({
            code: "custom",
            path: ["scores", index < 0 ? 0 : index, "score"],
            message: "validation.scoreRange",
          });
        }
      }
      const known = new Set(criteria.map((item) => item.key.toUpperCase()));
      values.scores.forEach((entry, index) => {
        if (!known.has(entry.key.toUpperCase())) {
          ctx.addIssue({
            code: "custom",
            path: ["scores", index, "key"],
            message: "validation.invalid",
          });
        }
      });
    });
}
export type ScorecardFormValues = z.infer<
  ReturnType<typeof scorecardFormSchemaFor>
>;

export const createOfferTemplateFormSchema = z.object({
  name: requiredText(200),
  bodyTemplate: requiredText(20000),
  active: z.boolean(),
});
export type CreateOfferTemplateFormValues = z.infer<
  typeof createOfferTemplateFormSchema
>;

export const createOfferFormSchema = z.object({
  applicationId: requiredId,
  templateId: optionalId,
  offeredSalary: moneyText,
  proposedStartDate: dateOnly,
  expiryDate: optionalDateOnly,
  status: z.enum(OFFER_CREATE_STATUS_VALUES),
});
export type CreateOfferFormValues = z.infer<typeof createOfferFormSchema>;

export const sendOfferFormSchema = z.object({
  deliveryChannel: z.enum(OFFER_DELIVERY_CHANNELS),
});
export type SendOfferFormValues = z.infer<typeof sendOfferFormSchema>;

export const convertFormSchema = z.object({
  startDate: optionalDateOnly,
  employmentTypeId: optionalId,
  orgUnitId: optionalId,
  positionId: optionalId,
});
export type ConvertFormValues = z.infer<typeof convertFormSchema>;

export const candidateProfileFormSchema = z.object({
  fullName: requiredText(200),
  phone: optionalText(32),
});
export type CandidateProfileFormValues = z.infer<
  typeof candidateProfileFormSchema
>;

const nullablePayloadId = z
  .string()
  .trim()
  .min(1, "validation.required")
  .max(64, "validation.maxLength")
  .nullable()
  .optional();
const payloadStageSchema = z.object({
  key: z.string().trim().min(1).max(64),
  label: z.string().trim().max(100),
  allowSkip: z.boolean(),
  terminal: z.boolean(),
});
const payloadCriterionSchema = z.object({
  key: z.string().trim().min(1).max(64),
  label: z.string().trim().max(100),
  weight: z.number().finite(),
  maxScore: z.number().finite(),
});

export const createVacancyActionSchema = z.object({
  companyId: requiredId,
  title: requiredText(200),
  positionId: nullablePayloadId,
  orgUnitId: nullablePayloadId,
  employmentTypeId: nullablePayloadId,
  headcount: z.number().int().min(1).max(10000).optional(),
  description: requiredText(20000),
  requirements: optionalText(20000).nullable(),
  hiringManagerEmployeeId: nullablePayloadId,
  pipelineConfig: z.array(payloadStageSchema).min(1),
  scorecardConfig: z.array(payloadCriterionSchema),
  client_request_id: clientRequestId,
});

export const updateVacancyActionSchema = z.object({
  vacancyId: requiredId,
  title: requiredText(200),
  positionId: nullablePayloadId,
  orgUnitId: nullablePayloadId,
  employmentTypeId: nullablePayloadId,
  headcount: z.number().int().min(1).max(10000),
  description: requiredText(20000),
  requirements: optionalText(20000).nullable(),
  hiringManagerEmployeeId: nullablePayloadId,
  pipelineConfig: z.array(payloadStageSchema).min(1),
  scorecardConfig: z.array(payloadCriterionSchema),
  client_request_id: clientRequestId,
});

export const vacancyActionSchema = z.object({
  vacancyId: requiredId,
  client_request_id: clientRequestId,
});

export const closeVacancyActionSchema = closeVacancyFormSchema.extend({
  vacancyId: requiredId,
  client_request_id: clientRequestId,
});

export const moveStageActionSchema = z.object({
  applicationId: requiredId,
  targetStage: requiredText(64),
  reason: optionalText(1000),
  client_request_id: clientRequestId,
});

export const scheduleInterviewActionSchema = z.object({
  applicationId: requiredId,
  scheduledAt: requiredText(64),
  durationMinutes: z.number().int().min(1).max(1440),
  mode: z.enum(INTERVIEW_MODE_VALUES),
  locationOrUrl: optionalText(500).optional(),
  interviewerEmployeeIds: z.array(requiredId).min(1).max(50),
  client_request_id: clientRequestId,
});

export const updateInterviewActionSchema = z.object({
  interviewId: requiredId,
  scheduledAt: requiredText(64),
  durationMinutes: z.number().int().min(1).max(1440),
  mode: z.enum(INTERVIEW_MODE_VALUES),
  locationOrUrl: optionalText(500).nullable(),
  interviewerEmployeeIds: z.array(requiredId).min(1).max(50),
  client_request_id: clientRequestId,
});

export const cancelInterviewActionSchema = cancelInterviewFormSchema.extend({
  interviewId: requiredId,
  client_request_id: clientRequestId,
});

export const submitScorecardActionSchema = z.object({
  interviewId: requiredId,
  scores: z.array(
    z.object({
      key: requiredId,
      score: numberInput(),
      comment: optionalText(2000).optional(),
    }),
  ),
  recommendation: z.enum(SCORECARD_RECOMMENDATION_VALUES),
  notes: optionalText(5000).optional(),
  client_request_id: clientRequestId,
});

export const createOfferTemplateActionSchema =
  createOfferTemplateFormSchema.extend({
    client_request_id: clientRequestId,
  });

export const updateOfferTemplateActionSchema = z.object({
  templateId: requiredId,
  name: optionalText(200).optional(),
  bodyTemplate: optionalText(20000).optional(),
  active: z.boolean().optional(),
  client_request_id: clientRequestId,
});

export const createOfferActionSchema = z.object({
  applicationId: requiredId,
  templateId: optionalId.optional(),
  offeredSalary: optionalText(32).optional(),
  proposedStartDate: dateOnly,
  expiryDate: optionalDateOnly.optional(),
  status: z.enum(OFFER_CREATE_STATUS_VALUES).optional(),
  client_request_id: clientRequestId,
});

export const sendOfferActionSchema = z.object({
  offerId: requiredId,
  deliveryChannel: z.enum(OFFER_DELIVERY_CHANNELS),
  client_request_id: clientRequestId,
});

export const convertApplicationActionSchema = z.object({
  applicationId: requiredId,
  startDate: optionalDateOnly.optional(),
  employmentTypeId: optionalId.optional(),
  orgUnitId: optionalId.optional(),
  positionId: optionalId.optional(),
  client_request_id: clientRequestId,
});

function normalizeStages(
  rows: readonly PipelineStageFormRow[],
): PipelineStageFormRow[] {
  return rows.map((row) => ({
    key: row.key.trim().toUpperCase(),
    label: row.label.trim(),
    allowSkip: row.allowSkip,
    terminal: row.terminal || row.key.trim().toUpperCase() === "HIRED",
  }));
}

function normalizeCriteria(
  rows: readonly ScorecardCriterionFormRow[],
): ScorecardCriterionFormRow[] {
  return rows.map((row) => ({
    key: row.key.trim(),
    label: row.label.trim(),
    weight: row.weight,
    maxScore: row.maxScore,
  }));
}

function toNullableId(value: string): string | null {
  const trimmed = value.trim();
  return trimmed.length > 0 ? trimmed : null;
}

function toOptionalId(value: string): string | undefined {
  const trimmed = value.trim();
  return trimmed.length > 0 ? trimmed : undefined;
}

export function buildVacancyPayload(values: VacancyFormValues) {
  return {
    companyId: values.companyId,
    title: values.title,
    positionId: toNullableId(values.positionId),
    orgUnitId: toNullableId(values.orgUnitId),
    employmentTypeId: toNullableId(values.employmentTypeId),
    headcount: values.headcount,
    description: values.description,
    requirements: values.requirements.trim() || null,
    hiringManagerEmployeeId: toNullableId(values.hiringManagerEmployeeId),
    pipelineConfig: normalizeStages(values.pipelineStages),
    scorecardConfig: normalizeCriteria(values.scorecardCriteria),
  };
}

export function buildVacancyUpdatePayload(
  values: Omit<VacancyFormValues, "companyId">,
) {
  return {
    title: values.title,
    positionId: toNullableId(values.positionId),
    orgUnitId: toNullableId(values.orgUnitId),
    employmentTypeId: toNullableId(values.employmentTypeId),
    headcount: values.headcount,
    description: values.description,
    requirements: values.requirements.trim() || null,
    hiringManagerEmployeeId: toNullableId(values.hiringManagerEmployeeId),
    pipelineConfig: normalizeStages(values.pipelineStages),
    scorecardConfig: normalizeCriteria(values.scorecardCriteria),
  };
}

export function buildStageMovePayload(targetStage: string, reason: string) {
  const target = targetStage.trim().toUpperCase();
  const normalizedReason = reason.trim();
  if ((STAGE_TERMINAL_TARGETS as readonly string[]).includes(target)) {
    return {
      status: target as "REJECTED" | "WITHDRAWN",
      reason: normalizedReason,
    };
  }
  return {
    stage: target,
    ...(normalizedReason ? { reason: normalizedReason } : {}),
  };
}

export function buildInterviewPayload(values: InterviewFormValues) {
  const location = values.locationOrUrl.trim();
  return {
    applicationId: values.applicationId,
    scheduledAt: toIsoDateTime(values.scheduledAt),
    durationMinutes: values.durationMinutes,
    mode: values.mode,
    ...(location ? { locationOrUrl: location } : {}),
    interviewerEmployeeIds: [...values.interviewerEmployeeIds],
  };
}

export function buildInterviewUpdatePayload(values: InterviewEditFormValues) {
  const location = values.locationOrUrl.trim();
  return {
    scheduledAt: toIsoDateTime(values.scheduledAt),
    durationMinutes: values.durationMinutes,
    mode: values.mode,
    ...(location ? { locationOrUrl: location } : { locationOrUrl: null }),
    interviewerEmployeeIds: [...values.interviewerEmployeeIds],
  };
}

export function buildScorecardPayload(values: {
  scores: Array<{ key: string; score: number; comment: string }>;
  recommendation: "HIRE" | "NO_HIRE" | "HOLD";
  notes: string;
}) {
  return {
    scores: values.scores.map((entry) => ({
      key: entry.key.trim(),
      score: entry.score,
      ...(entry.comment.trim() ? { comment: entry.comment.trim() } : {}),
    })),
    recommendation: values.recommendation,
    notes: values.notes.trim() || undefined,
  };
}

export function buildCreateOfferPayload(values: CreateOfferFormValues) {
  const salary = values.offeredSalary.trim();
  const templateId = toOptionalId(values.templateId);
  const expiry = values.expiryDate.trim();
  return {
    applicationId: values.applicationId,
    ...(templateId ? { templateId } : {}),
    ...(salary ? { offeredSalary: salary } : {}),
    proposedStartDate: values.proposedStartDate,
    ...(expiry ? { expiryDate: expiry } : {}),
    status: values.status,
  };
}

export function buildConvertPayload(values: ConvertFormValues) {
  const startDate = values.startDate.trim();
  const employmentTypeId = toOptionalId(values.employmentTypeId);
  const orgUnitId = toOptionalId(values.orgUnitId);
  const positionId = toOptionalId(values.positionId);
  return {
    ...(startDate ? { startDate } : {}),
    ...(employmentTypeId ? { employmentTypeId } : {}),
    ...(orgUnitId ? { orgUnitId } : {}),
    ...(positionId ? { positionId } : {}),
  };
}

const HIRING_ERROR_CODES = new Set([
  "PIPELINE_CONFIG_INVALID",
  "VACANCY_CLOSED",
  "DUPLICATE_APPLICATION",
  "STAGE_TRANSITION_INVALID",
  "SCORECARD_INCOMPLETE",
  "TEMPLATE_NOT_FOUND",
  "CHANNEL_DISABLED",
  "IDENTITY_AMBIGUOUS",
  "CONFLICT_STATE",
  "VALIDATION_FAILED",
  "NOT_FOUND",
  "FORBIDDEN_SCOPE",
  "TENANT_SCOPE_VIOLATION",
  "IDEMPOTENCY_CONFLICT",
  "UNAUTHORIZED",
  "RATE_LIMITED",
]);

export function resolveHiringActionError(
  code: string | null | undefined,
): string {
  if (!code) return "errors.unexpected";
  if (code.startsWith("errors.")) return code;
  if (HIRING_ERROR_CODES.has(code)) return `errors.${code}`;
  return "errors.unexpected";
}
