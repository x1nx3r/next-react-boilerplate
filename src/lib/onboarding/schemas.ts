import { z } from "zod";
import { domainError } from "@/lib/platform/errors";

export const ONBOARDING_TASK_STATUSES = [
  "NOT_STARTED",
  "ASSIGNED",
  "IN_PROGRESS",
  "COMPLETED",
  "WAIVED",
] as const;

const nullableId = z
  .string()
  .trim()
  .min(1, "must_not_be_empty")
  .max(64, "too_long")
  .nullable()
  .optional();

const ownerRole = z
  .string()
  .trim()
  .min(1, "must_not_be_empty")
  .max(64, "too_long")
  .nullable()
  .optional();

const templateTaskSchema = z.strictObject({
  code: z.string().trim().min(1, "must_not_be_empty").max(64, "too_long"),
  title: z.string().trim().min(1, "must_not_be_empty").max(200, "too_long"),
  ownerRole,
  dueOffsetDays: z
    .number()
    .int("must_be_integer")
    .min(-3650, "out_of_range")
    .max(3650, "out_of_range")
    .nullable()
    .optional(),
  required: z.boolean().optional(),
  requiresEvidence: z.boolean().optional(),
});

function hasUniqueTaskCodes(tasks: ReadonlyArray<{ code: string }>): boolean {
  const seen = new Set<string>();
  for (const task of tasks) {
    const key = task.code.toUpperCase();
    if (seen.has(key)) return false;
    seen.add(key);
  }
  return true;
}

export const upsertOnboardingTemplateSchema = z.strictObject({
  templateId: z.string().trim().min(1, "must_not_be_empty").max(64).optional(),
  name: z
    .string()
    .trim()
    .min(1, "must_not_be_empty")
    .max(200, "too_long")
    .optional(),
  companyId: nullableId,
  employmentTypeId: nullableId,
  active: z.boolean().optional(),
  tasks: z
    .array(templateTaskSchema)
    .max(100, "too_many")
    .refine(hasUniqueTaskCodes, { message: "duplicate_task_code" })
    .optional(),
});
export type UpsertOnboardingTemplateInput = z.input<
  typeof upsertOnboardingTemplateSchema
>;
export type UpsertOnboardingTemplateParsed = z.output<
  typeof upsertOnboardingTemplateSchema
>;

const nullableReason = z
  .string()
  .trim()
  .min(1, "must_not_be_empty")
  .max(1000, "too_long")
  .nullable()
  .optional();

export const updateOnboardingTaskSchema = z
  .strictObject({
    status: z
      .enum(ONBOARDING_TASK_STATUSES, { message: "invalid_status" })
      .optional(),
    evidenceDocumentId: nullableId,
    documentId: nullableId,
    waiverReason: nullableReason,
    reason: nullableReason,
  })
  .refine(
    (value) =>
      value.status !== undefined ||
      value.evidenceDocumentId !== undefined ||
      value.documentId !== undefined ||
      value.waiverReason !== undefined ||
      value.reason !== undefined,
    { message: "validation.required" },
  );
export type UpdateOnboardingTaskInput = z.input<
  typeof updateOnboardingTaskSchema
>;

export const completeOnboardingTaskSchema = z.strictObject({
  evidenceDocumentId: nullableId,
  documentId: nullableId,
});
export type CompleteOnboardingTaskInput = z.input<
  typeof completeOnboardingTaskSchema
>;

export const waiveOnboardingTaskSchema = z
  .strictObject({
    reason: z
      .string()
      .trim()
      .min(1, "must_not_be_empty")
      .max(1000, "too_long")
      .optional(),
    waiverReason: z
      .string()
      .trim()
      .min(1, "must_not_be_empty")
      .max(1000, "too_long")
      .optional(),
    evidenceDocumentId: nullableId,
  })
  .refine(
    (value) => value.reason !== undefined || value.waiverReason !== undefined,
    {
      message: "validation.required",
    },
  );
export type WaiveOnboardingTaskInput = z.input<
  typeof waiveOnboardingTaskSchema
>;

export function parseOnboardingInput<T>(
  schema: z.ZodType<T>,
  input: unknown,
): T {
  const result = schema.safeParse(input);
  if (!result.success) {
    const fields: Record<string, string> = {};
    for (const issue of result.error.issues) {
      const path = issue.path.length > 0 ? issue.path.join(".") : "body";
      if (fields[path]) continue;
      fields[path] = issue.message.startsWith("validation.")
        ? issue.message
        : issue.message || "invalid_value";
    }
    throw domainError("VALIDATION_FAILED", fields);
  }
  return result.data;
}
