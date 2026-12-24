import { z } from "zod";
import { domainError } from "@/lib/platform/errors";
const nullableId = z
  .string()
  .trim()
  .min(1, "must_not_be_empty")
  .nullable()
  .optional();
const optionalText = (max: number) =>
  z.string().trim().max(max, "too_long").nullable().optional();
export const MAX_PROFILE_BYTES = 16_000;
const MAX_PROFILE_DEPTH = 8;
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
function assertDepth(value: unknown, depth: number, maxDepth: number): boolean {
  if (depth > maxDepth) return false;
  if (Array.isArray(value)) {
    return value.every((item) => assertDepth(item, depth + 1, maxDepth));
  }
  if (value && typeof value === "object") {
    return Object.values(value as Record<string, unknown>).every((item) =>
      assertDepth(item, depth + 1, maxDepth),
    );
  }
  return true;
}
/**
 * Validates that a JSON payload is serializable, shallow enough and below the
 * profile size cap. Rejects oversized candidate profile objects with
 * VALIDATION_FAILED on the given field.
 */
export function validateJsonPayload(
  value: unknown,
  field: string,
  limits: { maxBytes?: number; maxDepth?: number } = {},
): unknown {
  const maxBytes = limits.maxBytes ?? MAX_PROFILE_BYTES;
  const maxDepth = limits.maxDepth ?? MAX_PROFILE_DEPTH;
  if (value === null || value === undefined) return value;
  if (!assertDepth(value, 0, maxDepth)) {
    throw domainError("VALIDATION_FAILED", { [field]: "too_deep" });
  }
  let serialized: string;
  try {
    serialized = JSON.stringify(value);
  } catch {
    throw domainError("VALIDATION_FAILED", {
      [field]: "must_be_json_serializable",
    });
  }
  if (serialized === undefined) {
    throw domainError("VALIDATION_FAILED", {
      [field]: "must_be_json_serializable",
    });
  }
  if (serialized.length > maxBytes) {
    throw domainError("VALIDATION_FAILED", { [field]: "too_large" });
  }
  return value;
}
export const createVacancySchema = z.object({
  companyId: z.string().trim().min(1, "must_not_be_empty"),
  title: z.string().trim().min(1, "must_not_be_empty").max(200, "too_long"),
  positionId: nullableId,
  orgUnitId: nullableId,
  employmentTypeId: nullableId,
  headcount: z
    .number({ error: "must_be_integer" })
    .int({ error: "must_be_integer" })
    .min(1, "must_be_positive")
    .max(10_000, "too_large")
    .optional(),
  description: z
    .string()
    .trim()
    .min(1, "must_not_be_empty")
    .max(20_000, "too_long"),
  requirements: optionalText(20_000),
  hiringManagerEmployeeId: nullableId,
  pipelineConfig: z.unknown().optional(),
  scorecardConfig: z.unknown().optional(),
});
export const updateVacancySchema = z.object({
  title: z
    .string()
    .trim()
    .min(1, "must_not_be_empty")
    .max(200, "too_long")
    .optional(),
  positionId: nullableId,
  orgUnitId: nullableId,
  employmentTypeId: nullableId,
  headcount: z
    .number({ error: "must_be_integer" })
    .int({ error: "must_be_integer" })
    .min(1, "must_be_positive")
    .max(10_000, "too_large")
    .optional(),
  description: z
    .string()
    .trim()
    .min(1, "must_not_be_empty")
    .max(20_000, "too_long")
    .optional(),
  requirements: optionalText(20_000),
  hiringManagerEmployeeId: nullableId,
  pipelineConfig: z.unknown().optional(),
  scorecardConfig: z.unknown().optional(),
});
export const vacancyTransitionSchema = z.object({
  reason: z.string().trim().max(1000, "too_long").nullable().optional(),
});
export const closeVacancySchema = z.object({
  reason: z.string().trim().min(1, "must_not_be_empty").max(1000, "too_long"),
  activeApplications: z
    .enum(["REJECT", "HOLD"], { error: "invalid_value" })
    .optional(),
});
export const hiringConfigUpdateSchema = z.object({
  sources: z
    .array(z.string().trim().min(1, "must_not_be_empty").max(64, "too_long"))
    .min(1, "must_not_be_empty")
    .max(50, "too_many_items")
    .optional(),
  defaultPipeline: z
    .array(z.unknown())
    .min(1, "must_not_be_empty")
    .max(50, "too_many_items")
    .optional(),
  publicStageLabels: z.record(z.string(), z.string()).optional(),
});
export const registerCandidateSchema = z.object({
  email: z.string().trim().max(254, "too_long").pipe(z.email("invalid_email")),
  password: z.string().min(8, "too_short").max(128, "too_long"),
  fullName: z.string().trim().min(1, "must_not_be_empty").max(200, "too_long"),
  phone: z.string().trim().max(32, "too_long").nullable().optional(),
  profile: z.record(z.string(), z.unknown()).nullable().optional(),
});
export const updateCandidateProfileSchema = z.object({
  fullName: z
    .string()
    .trim()
    .min(1, "must_not_be_empty")
    .max(200, "too_long")
    .optional(),
  phone: z.string().trim().max(32, "too_long").nullable().optional(),
  profile: z.record(z.string(), z.unknown()).nullable().optional(),
});
export const submitApplicationSchema = z.object({
  source: z.string().trim().max(64, "too_long").optional(),
  sourceDetail: z.string().trim().max(1000, "too_long").nullable().optional(),
});
export const moveApplicationStageSchema = z.object({
  stage: z
    .string()
    .trim()
    .min(1, "must_not_be_empty")
    .max(64, "too_long")
    .optional(),
  toStage: z
    .string()
    .trim()
    .min(1, "must_not_be_empty")
    .max(64, "too_long")
    .optional(),
  status: z
    .enum(["REJECTED", "WITHDRAWN"], { error: "invalid_value" })
    .optional(),
  reason: z.string().trim().max(1000, "too_long").nullable().optional(),
});
export function parseLimitParam(
  value: string | null | undefined,
  fallback: number,
  max: number,
): number {
  if (value === null || value === undefined || value.trim().length === 0) {
    return fallback;
  }
  const numeric = Number(value);
  if (!Number.isInteger(numeric) || numeric < 1) {
    throw domainError("VALIDATION_FAILED", {
      limit: "must_be_positive_integer",
    });
  }
  return Math.min(numeric, max);
}
export function parseCursorParam(
  value: string | null | undefined,
): string | null {
  if (value === null || value === undefined) return null;
  const trimmed = value.trim();
  if (trimmed.length === 0) return null;
  if (trimmed.length > 256) {
    throw domainError("VALIDATION_FAILED", { cursor: "invalid_cursor" });
  }
  return trimmed;
}
export function parseDateParam(
  value: string | null | undefined,
  field: string,
): Date | undefined {
  if (value === null || value === undefined || value.trim().length === 0) {
    return undefined;
  }
  const parsed = new Date(value);
  if (Number.isNaN(parsed.getTime())) {
    throw domainError("VALIDATION_FAILED", { [field]: "invalid_date" });
  }
  return parsed;
}
const BLOCKED_KEYS = new Set(["__proto__", "constructor", "prototype"]);

/**
 * Rejects prototype-polluting keys recursively in JSON-like input before it
 * reaches Prisma or object spread/merge code.
 */
export function assertNoPrototypeKeys(
  value: unknown,
  field: string,
  depth = 0,
): void {
  if (value === null || typeof value !== "object") return;
  if (depth > 16) {
    throw domainError("VALIDATION_FAILED", { [field]: "too_deep" });
  }
  if (Array.isArray(value)) {
    for (const item of value) assertNoPrototypeKeys(item, field, depth + 1);
    return;
  }
  for (const key of Object.keys(value as Record<string, unknown>)) {
    if (BLOCKED_KEYS.has(key)) {
      throw domainError("VALIDATION_FAILED", { [field]: "invalid_key" });
    }
    assertNoPrototypeKeys(
      (value as Record<string, unknown>)[key],
      field,
      depth + 1,
    );
  }
}

export function parseDateTimeValue(value: unknown, field: string): Date {
  if (value instanceof Date) {
    if (Number.isNaN(value.getTime())) {
      throw domainError("VALIDATION_FAILED", { [field]: "invalid_date" });
    }
    return value;
  }
  if (typeof value !== "string" || value.trim().length === 0) {
    throw domainError("VALIDATION_FAILED", { [field]: "invalid_date" });
  }
  const trimmed = value.trim();
  if (trimmed.length > 64) {
    throw domainError("VALIDATION_FAILED", { [field]: "too_long" });
  }
  const parsed = new Date(trimmed);
  if (Number.isNaN(parsed.getTime())) {
    throw domainError("VALIDATION_FAILED", { [field]: "invalid_date" });
  }
  return parsed;
}

export function parseDateOnlyValue(value: unknown, field: string): Date {
  let raw: string;
  if (value instanceof Date) {
    if (Number.isNaN(value.getTime())) {
      throw domainError("VALIDATION_FAILED", { [field]: "invalid_date" });
    }
    raw = value.toISOString().slice(0, 10);
  } else if (typeof value === "string") {
    raw = value.trim();
  } else {
    throw domainError("VALIDATION_FAILED", { [field]: "invalid_date" });
  }
  if (!/^\d{4}-\d{2}-\d{2}$/.test(raw)) {
    throw domainError("VALIDATION_FAILED", { [field]: "invalid_date" });
  }
  const parsed = new Date(`${raw}T00:00:00.000Z`);
  if (
    Number.isNaN(parsed.getTime()) ||
    parsed.toISOString().slice(0, 10) !== raw
  ) {
    throw domainError("VALIDATION_FAILED", { [field]: "invalid_date" });
  }
  return parsed;
}

/**
 * Validates a money input for Decimal(18,2): non-negative, at most 16 integer
 * digits and at most 2 decimal places. Accepts string or finite number and
 * returns a canonical decimal string; falsy/invalid values never reach Prisma.
 */
export function parseMoneyDecimal(
  value: unknown,
  field = "offeredSalary",
): string | null | undefined {
  if (value === undefined) return undefined;
  if (value === null) return null;
  let raw: string;
  if (typeof value === "number") {
    if (!Number.isFinite(value)) {
      throw domainError("VALIDATION_FAILED", { [field]: "invalid_money" });
    }
    raw = String(value);
  } else if (typeof value === "string") {
    raw = value.trim();
  } else {
    throw domainError("VALIDATION_FAILED", { [field]: "invalid_money" });
  }
  if (!/^\d+(?:\.\d{1,2})?$/.test(raw)) {
    throw domainError("VALIDATION_FAILED", { [field]: "invalid_money" });
  }
  const [rawInteger, fraction] = raw.split(".");
  const integer = rawInteger.replace(/^0+(?=\d)/, "");
  if (integer.length > 16) {
    throw domainError("VALIDATION_FAILED", { [field]: "too_large" });
  }
  return fraction ? `${integer}.${fraction}` : integer;
}

const dateInputSchema = z.union([
  z.string().trim().min(1, "must_not_be_empty").max(64, "too_long"),
  z.date(),
]);

const interviewerIdsSchema = z
  .array(z.string().trim().min(1, "must_not_be_empty").max(64, "too_long"))
  .min(1, "must_not_be_empty")
  .max(50, "too_many_items");

export const scheduleInterviewSchema = z.strictObject({
  applicationId: z
    .string()
    .trim()
    .min(1, "must_not_be_empty")
    .max(64, "too_long"),
  scheduledAt: dateInputSchema,
  durationMinutes: z
    .number({ error: "must_be_integer" })
    .int({ error: "must_be_integer" })
    .min(1, "must_be_positive")
    .max(1440, "too_large"),
  mode: z.enum(["ONLINE", "OFFLINE"], { error: "invalid_value" }),
  locationOrUrl: z.string().trim().max(500, "too_long").nullable().optional(),
  interviewerEmployeeIds: interviewerIdsSchema,
});

export const updateInterviewSchema = z.strictObject({
  scheduledAt: dateInputSchema.optional(),
  durationMinutes: z
    .number({ error: "must_be_integer" })
    .int({ error: "must_be_integer" })
    .min(1, "must_be_positive")
    .max(1440, "too_large")
    .optional(),
  mode: z.enum(["ONLINE", "OFFLINE"], { error: "invalid_value" }).optional(),
  locationOrUrl: z.string().trim().max(500, "too_long").nullable().optional(),
  interviewerEmployeeIds: interviewerIdsSchema.optional(),
});

export const cancelInterviewSchema = z.strictObject({
  reason: z.string().trim().max(1000, "too_long").nullable().optional(),
});

export const submitScorecardSchema = z.strictObject({
  scores: z.unknown(),
  recommendation: z.enum(["HIRE", "NO_HIRE", "HOLD"], {
    error: "invalid_value",
  }),
  notes: z.string().trim().max(5000, "too_long").nullable().optional(),
});

export const createOfferTemplateSchema = z.strictObject({
  name: z.string().trim().min(1, "must_not_be_empty").max(200, "too_long"),
  bodyTemplate: z
    .string()
    .trim()
    .min(1, "must_not_be_empty")
    .max(20_000, "too_long"),
  active: z.boolean({ error: "must_be_boolean" }).optional(),
});

export const updateOfferTemplateSchema = z.strictObject({
  name: z
    .string()
    .trim()
    .min(1, "must_not_be_empty")
    .max(200, "too_long")
    .optional(),
  bodyTemplate: z
    .string()
    .trim()
    .min(1, "must_not_be_empty")
    .max(20_000, "too_long")
    .optional(),
  active: z.boolean({ error: "must_be_boolean" }).optional(),
});

export const createOfferSchema = z.strictObject({
  applicationId: z
    .string()
    .trim()
    .min(1, "must_not_be_empty")
    .max(64, "too_long"),
  templateId: nullableId,
  fields: z.record(z.string(), z.unknown()).nullable().optional(),
  offeredSalary: z.unknown().optional(),
  proposedStartDate: dateInputSchema,
  expiryDate: dateInputSchema.nullable().optional(),
  status: z
    .enum(["DRAFT", "READY_TO_SEND"], { error: "invalid_value" })
    .optional(),
});

export const sendOfferSchema = z.strictObject({
  deliveryChannel: z.enum(["EMAIL", "PORTAL", "WHATSAPP"], {
    error: "invalid_value",
  }),
});

export const respondOfferSchema = z.strictObject({
  response: z
    .enum(["ACCEPTED", "DECLINED"], { error: "invalid_value" })
    .optional(),
  decision: z
    .enum(["ACCEPTED", "DECLINED"], { error: "invalid_value" })
    .optional(),
  status: z
    .enum(["ACCEPTED", "DECLINED"], { error: "invalid_value" })
    .optional(),
  note: z.string().trim().max(1000, "too_long").nullable().optional(),
});

export const convertApplicationSchema = z.strictObject({
  employmentTypeId: z.unknown().optional(),
  orgUnitId: z.unknown().optional(),
  positionId: z.unknown().optional(),
  startDate: z.unknown().optional(),
  probationEndDate: z.unknown().optional(),
  legalName: z.unknown().optional(),
  preferredName: z.unknown().optional(),
  dateOfBirth: z.unknown().optional(),
  gender: z.unknown().optional(),
  personalEmail: z.unknown().optional(),
  phone: z.unknown().optional(),
  address: z.unknown().optional(),
  maritalStatus: z.unknown().optional(),
  dependents: z.unknown().optional(),
  emergencyContact: z.unknown().optional(),
  education: z.unknown().optional(),
  photoDocumentId: z.unknown().optional(),
  nik: z.unknown().optional(),
  npwp: z.unknown().optional(),
  bpjsKesehatanNo: z.unknown().optional(),
  bpjsTkNo: z.unknown().optional(),
  bankName: z.unknown().optional(),
  bankAccountNumber: z.unknown().optional(),
  bankAccountHolder: z.unknown().optional(),
});
