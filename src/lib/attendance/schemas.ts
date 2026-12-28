import { z } from "zod";
import type { Prisma } from "@/generated/prisma/client";
import type { ActorContext } from "@/lib/identity/actor-core";
import { getPlatformPrisma } from "@/lib/platform/db";
import { domainError, moduleError } from "@/lib/platform/errors";
import { assertSameOriginRequest } from "@/lib/platform/request-origin";

const dateOnlyPattern = /^\d{4}-\d{2}-\d{2}$/;

export function attendanceError(
  code: string,
  httpStatus: number,
  fields?: Record<string, string>,
  message?: string,
) {
  return moduleError(code, httpStatus, fields, message);
}

export function isUniqueViolation(error: unknown): boolean {
  return (
    typeof error === "object" &&
    error !== null &&
    "code" in error &&
    (error as { code?: string }).code === "P2002"
  );
}

export function requireActorIdentity(actor: ActorContext): void {
  if (
    !actor ||
    typeof actor.userId !== "string" ||
    actor.userId.length === 0 ||
    typeof actor.tenantId !== "string" ||
    actor.tenantId.length === 0
  ) {
    throw domainError("UNAUTHORIZED");
  }
}

export function assertActorWritable(actor: ActorContext): void {
  if (actor.impersonation?.mode === "READ_ONLY") {
    throw domainError(
      "FORBIDDEN_SCOPE",
      undefined,
      "Read-only impersonation cannot modify records.",
    );
  }
}

export async function withOptionalTransaction<T>(
  tx: Prisma.TransactionClient | undefined,
  run: (db: Prisma.TransactionClient) => Promise<T>,
): Promise<T> {
  if (tx) return run(tx);
  return getPlatformPrisma().$transaction(run);
}

export function parseWithSchema<T>(schema: z.ZodType<T>, input: unknown): T {
  const result = schema.safeParse(input);
  if (!result.success) {
    const fields: Record<string, string> = {};
    for (const issue of result.error.issues) {
      const path = issue.path.length > 0 ? issue.path.join(".") : "input";
      if (!fields[path]) {
        fields[path] = issue.message || "invalid_value";
      }
    }
    throw domainError("VALIDATION_FAILED", fields);
  }
  return result.data;
}

export function parseDateOnly(value: unknown, field: string): Date {
  if (typeof value === "string") {
    const trimmed = value.trim();
    if (!dateOnlyPattern.test(trimmed)) {
      throw domainError("VALIDATION_FAILED", { [field]: "must_be_a_date" });
    }
    const [year, month, day] = trimmed.split("-").map(Number);
    const parsed = new Date(Date.UTC(year, month - 1, day));
    if (
      parsed.getUTCFullYear() !== year ||
      parsed.getUTCMonth() !== month - 1 ||
      parsed.getUTCDate() !== day
    ) {
      throw domainError("VALIDATION_FAILED", { [field]: "must_be_a_date" });
    }
    return parsed;
  }
  if (value instanceof Date && !Number.isNaN(value.getTime())) {
    return new Date(
      Date.UTC(value.getUTCFullYear(), value.getUTCMonth(), value.getUTCDate()),
    );
  }
  throw domainError("VALIDATION_FAILED", { [field]: "must_be_a_date" });
}

export function requireIdempotencyKey(
  request: Request,
  body: Record<string, unknown>,
): string {
  assertSameOriginRequest(request);
  const header = request.headers.get("idempotency-key")?.trim();
  const bodyKey =
    typeof body.client_request_id === "string"
      ? body.client_request_id.trim()
      : "";
  const key = header && header.length > 0 ? header : bodyKey;
  if (!key) {
    throw domainError("VALIDATION_FAILED", {
      idempotencyKey: "must_not_be_empty",
    });
  }
  return key;
}

const nullableId = z
  .string()
  .trim()
  .min(1, "must_not_be_empty")
  .nullable()
  .optional();
const dateInput = z.union([z.string(), z.date()], {
  error: "must_be_a_date",
});
const coordinate = z
  .number({ error: "must_be_a_number" })
  .nullable()
  .optional();
const workDaysSchema = z
  .array(
    z
      .number({ error: "must_be_integer" })
      .int("must_be_integer")
      .min(1, "must_be_between_1_and_7")
      .max(7, "must_be_between_1_and_7"),
    { error: "must_be_an_array" },
  )
  .min(1, "must_not_be_empty")
  .refine((days) => new Set(days).size === days.length, {
    error: "must_be_unique",
  });

const siteBaseSchema = z.object({
  companyId: z.string().trim().min(1, "must_not_be_empty"),
  name: z.string().trim().min(1, "must_not_be_empty").max(200, "too_long"),
  address: z.string().trim().max(500, "too_long").nullable().optional(),
  timezone: z
    .string()
    .trim()
    .min(1, "must_not_be_empty")
    .max(100, "too_long")
    .optional(),
  latitude: coordinate,
  longitude: coordinate,
  radiusM: z
    .number({ error: "must_be_integer" })
    .int("must_be_integer")
    .positive("must_be_positive_integer")
    .optional(),
  active: z.boolean().optional(),
});
export const createSiteSchema = siteBaseSchema;
export type CreateSiteInput = z.infer<typeof createSiteSchema>;

export const updateSiteSchema = siteBaseSchema.partial();
export type UpdateSiteInput = z.infer<typeof updateSiteSchema>;

const shiftFieldsSchema = z.object({
  code: z.string().trim().min(1, "must_not_be_empty").max(64, "too_long"),
  name: z.string().trim().min(1, "must_not_be_empty").max(200, "too_long"),
  companyId: nullableId,
  startMinute: z
    .number({ error: "must_be_integer" })
    .int("must_be_integer")
    .min(0, "must_be_between_0_and_1439")
    .max(1439, "must_be_between_0_and_1439"),
  endMinute: z
    .number({ error: "must_be_integer" })
    .int("must_be_integer")
    .min(0, "must_be_between_0_and_1439")
    .max(1439, "must_be_between_0_and_1439"),
  crossesMidnight: z.boolean().optional(),
  breakMinutes: z
    .number({ error: "must_be_integer" })
    .int("must_be_integer")
    .min(0, "must_not_be_negative")
    .optional(),
  lateToleranceMinutes: z
    .number({ error: "must_be_integer" })
    .int("must_be_integer")
    .min(0, "must_not_be_negative")
    .optional(),
  active: z.boolean().optional(),
});
export const createShiftSchema = shiftFieldsSchema;
export type CreateShiftInput = z.infer<typeof createShiftSchema>;

export const updateShiftSchema = shiftFieldsSchema.partial();
export type UpdateShiftInput = z.infer<typeof updateShiftSchema>;

const scheduleScopeTypeSchema = z.enum(["EMPLOYEE", "ORG_UNIT", "COMPANY"], {
  error: "invalid_scope_type",
});

const scheduleTargetSchema = z.object({
  scopeType: scheduleScopeTypeSchema,
  employeeId: nullableId,
  orgUnitIds: z
    .array(z.string().trim().min(1, "must_not_be_empty"))
    .max(200, "too_many_org_units")
    .optional(),
  shiftId: nullableId,
  effectiveTo: dateInput.nullable().optional(),
  workDays: workDaysSchema,
});

function validateScheduleTargets(
  values: z.infer<typeof scheduleTargetSchema>,
  ctx: z.RefinementCtx,
) {
  const orgUnitIds = values.orgUnitIds ?? [];
  if (values.scopeType === "EMPLOYEE") {
    if (!values.employeeId) {
      ctx.addIssue({
        code: "custom",
        path: ["employeeId"],
        message: "must_not_be_empty",
      });
    }
    if (orgUnitIds.length > 0) {
      ctx.addIssue({
        code: "custom",
        path: ["orgUnitIds"],
        message: "not_allowed_for_scope",
      });
    }
    return;
  }
  if (values.employeeId) {
    ctx.addIssue({
      code: "custom",
      path: ["employeeId"],
      message: "not_allowed_for_scope",
    });
  }
  if (values.scopeType === "ORG_UNIT") {
    if (orgUnitIds.length === 0) {
      ctx.addIssue({
        code: "custom",
        path: ["orgUnitIds"],
        message: "must_not_be_empty",
      });
    }
    if (new Set(orgUnitIds).size !== orgUnitIds.length) {
      ctx.addIssue({
        code: "custom",
        path: ["orgUnitIds"],
        message: "must_be_unique",
      });
    }
  } else if (orgUnitIds.length > 0) {
    ctx.addIssue({
      code: "custom",
      path: ["orgUnitIds"],
      message: "not_allowed_for_scope",
    });
  }
}

export const createScheduleSchema = scheduleTargetSchema
  .extend({
    companyId: z.string().trim().min(1, "must_not_be_empty"),
    effectiveFrom: dateInput,
  })
  .superRefine(validateScheduleTargets);
export type CreateScheduleInput = z.infer<typeof createScheduleSchema>;

export const changeScheduleSchema = scheduleTargetSchema
  .extend({ effectiveFrom: dateInput })
  .superRefine(validateScheduleTargets);
export type ChangeScheduleInput = z.infer<typeof changeScheduleSchema>;

export function parseDateTimeInput(value: unknown, field: string): Date {
  if (value instanceof Date && !Number.isNaN(value.getTime())) {
    return value;
  }
  if (typeof value === "string" && value.trim().length > 0) {
    const parsed = new Date(value);
    if (!Number.isNaN(parsed.getTime())) return parsed;
  }
  throw domainError("VALIDATION_FAILED", { [field]: "must_be_a_datetime" });
}

const dateOnlyStringSchema = z
  .string()
  .trim()
  .refine((value) => dateOnlyPattern.test(value), {
    message: "must_be_a_date",
  });

const coordinateNumber = z
  .number({ error: "must_be_a_number" })
  .refine((value) => Number.isFinite(value), { message: "must_be_a_number" });

const punchWorkModeSchema = z.enum(["WFO", "WFH"], {
  error: "invalid_work_mode",
});

export const checkPunchSchema = z.object({
  workMode: punchWorkModeSchema,
  latitude: coordinateNumber.nullable().optional(),
  longitude: coordinateNumber.nullable().optional(),
  accuracyM: z
    .number({ error: "must_be_integer" })
    .int("must_be_integer")
    .min(0, "must_not_be_negative")
    .nullable()
    .optional(),
  siteId: nullableId,
  capturedOffline: z.boolean().optional(),
});
export type CheckPunchInput = z.infer<typeof checkPunchSchema>;

const correctionTypeSchema = z.enum(
  ["MISSING_IN", "MISSING_OUT", "WRONG_TIME"],
  { error: "invalid_correction_type" },
);

const proposedTimeSchema = z.union([z.string(), z.date()], {
  error: "must_be_a_datetime",
});

export const createCorrectionSchema = z.object({
  employeeId: z.string().trim().min(1, "must_not_be_empty").optional(),
  workDate: dateOnlyStringSchema,
  correctionType: correctionTypeSchema,
  proposedTime: proposedTimeSchema,
  reason: z.string().trim().min(1, "must_not_be_empty").max(2000, "too_long"),
  attachmentDocumentId: nullableId,
  correctsEventId: nullableId,
});
export type CreateCorrectionInput = z.infer<typeof createCorrectionSchema>;

export const correctionDecisionSchema = z.object({
  action: z.enum(["APPROVE", "REJECT", "RETURN"], {
    error: "invalid_action",
  }),
  comment: z.string().trim().max(2000, "too_long").optional(),
});
export type CorrectionDecisionInput = z.infer<typeof correctionDecisionSchema>;

export const bulkCorrectionRowSchema = z.object({
  employeeId: z.string().trim().min(1, "must_not_be_empty"),
  workDate: dateOnlyStringSchema,
  correctionType: correctionTypeSchema,
  proposedTime: proposedTimeSchema,
  reason: z.string().trim().max(2000, "too_long").optional(),
  correctsEventId: nullableId,
});
export type BulkCorrectionRowInput = z.infer<typeof bulkCorrectionRowSchema>;

export const bulkCorrectionBodySchema = z.object({
  reason: z.string().trim().min(1, "must_not_be_empty").max(2000, "too_long"),
  dryRun: z.boolean().optional(),
  rows: z.array(z.unknown(), { error: "must_be_an_array" }),
});

export const manualEventSchema = z.object({
  employeeId: z.string().trim().min(1, "must_not_be_empty"),
  eventType: z.enum(["CLOCK_IN", "CLOCK_OUT"], {
    error: "invalid_event_type",
  }),
  occurredAt: proposedTimeSchema,
  workMode: punchWorkModeSchema.nullable().optional(),
  siteId: nullableId,
  correctsEventId: nullableId,
  reason: z.string().trim().max(2000, "too_long").optional(),
});
export type ManualEventInput = z.infer<typeof manualEventSchema>;

export const ingestEventItemSchema = z.object({
  event_id: z.string().trim().min(1, "must_not_be_empty"),
  employeeId: z.string().trim().min(1, "must_not_be_empty").optional(),
  employeeCode: z.string().trim().min(1, "must_not_be_empty").optional(),
  eventType: z.enum(["CLOCK_IN", "CLOCK_OUT"], {
    error: "invalid_event_type",
  }),
  sourceType: z
    .enum(["MOBILE", "BIOMETRIC", "IMPORT"], {
      error: "invalid_source_type",
    })
    .optional(),
  occurredAt: proposedTimeSchema,
  workMode: punchWorkModeSchema.nullable().optional(),
  latitude: coordinateNumber.nullable().optional(),
  longitude: coordinateNumber.nullable().optional(),
  accuracyM: z
    .number({ error: "must_be_integer" })
    .int("must_be_integer")
    .min(0, "must_not_be_negative")
    .nullable()
    .optional(),
  siteId: nullableId,
  deviceId: z.string().trim().min(1, "must_not_be_empty").optional(),
  rawPayloadRef: z.string().trim().max(500, "too_long").optional(),
  capturedOffline: z.boolean().optional(),
});
export type IngestEventItemInput = z.infer<typeof ingestEventItemSchema>;
