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
