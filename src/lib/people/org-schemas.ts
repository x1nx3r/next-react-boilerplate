import { z } from "zod";
import type { Prisma } from "@/generated/prisma/client";
import type { ActorContext } from "@/lib/identity/actor-core";
import { getPlatformPrisma } from "@/lib/platform/db";
import { domainError, moduleError } from "@/lib/platform/errors";
import { assertSameOriginRequest } from "@/lib/platform/request-origin";

export const ORG_UNIT_TYPES = ["DIVISION", "DEPARTMENT", "TEAM"] as const;
export type OrgUnitTypeValue = (typeof ORG_UNIT_TYPES)[number];

export const ORG_UNIT_STATUSES = ["ACTIVE", "ARCHIVED"] as const;
export type OrgUnitStatusValue = (typeof ORG_UNIT_STATUSES)[number];

export const POSITION_STATUSES = ["ACTIVE", "INACTIVE", "ARCHIVED"] as const;
export type PositionStatusValue = (typeof POSITION_STATUSES)[number];

export const MASTER_TYPES = [
  "JOB_FAMILY",
  "ROLE_CATEGORY",
  "LEVEL",
  "GRADE",
  "EMPLOYMENT_TYPE",
  "EMPLOYMENT_STATUS",
] as const;
export type MasterTypeValue = (typeof MASTER_TYPES)[number];

export const REPORTING_TYPES = ["PRIMARY", "SECONDARY"] as const;
export type ReportingTypeValue = (typeof REPORTING_TYPES)[number];

const dateOnlyPattern = /^\d{4}-\d{2}-\d{2}$/;

export function peopleError(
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

export function formatDateOnly(date: Date): string {
  return date.toISOString().slice(0, 10);
}

export function addUtcDays(date: Date, days: number): Date {
  return new Date(date.getTime() + days * 24 * 60 * 60 * 1000);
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

export const createOrgUnitSchema = z.object({
  companyId: z.string().trim().min(1, "must_not_be_empty"),
  parentId: nullableId,
  type: z.enum(ORG_UNIT_TYPES, { error: "invalid_value" }),
  name: z.string().trim().min(1, "must_not_be_empty").max(200, "too_long"),
  code: z.string().trim().min(1, "must_not_be_empty").max(64, "too_long"),
});
export type CreateOrgUnitInput = z.infer<typeof createOrgUnitSchema>;

export const updateOrgUnitSchema = z.object({
  parentId: nullableId,
  type: z.enum(ORG_UNIT_TYPES, { error: "invalid_value" }).optional(),
  name: z
    .string()
    .trim()
    .min(1, "must_not_be_empty")
    .max(200, "too_long")
    .optional(),
  code: z
    .string()
    .trim()
    .min(1, "must_not_be_empty")
    .max(64, "too_long")
    .optional(),
  status: z.enum(ORG_UNIT_STATUSES, { error: "invalid_value" }).optional(),
});
export type UpdateOrgUnitInput = z.infer<typeof updateOrgUnitSchema>;

export const createPositionSchema = z.object({
  companyId: nullableId,
  title: z.string().trim().min(1, "must_not_be_empty").max(200, "too_long"),
  orgUnitId: nullableId,
  jobFamilyId: nullableId,
  levelId: nullableId,
  gradeId: nullableId,
  status: z.enum(POSITION_STATUSES, { error: "invalid_value" }).optional(),
});
export type CreatePositionInput = z.infer<typeof createPositionSchema>;

export const updatePositionSchema = z.object({
  title: z
    .string()
    .trim()
    .min(1, "must_not_be_empty")
    .max(200, "too_long")
    .optional(),
  orgUnitId: nullableId,
  jobFamilyId: nullableId,
  levelId: nullableId,
  gradeId: nullableId,
  status: z.enum(POSITION_STATUSES, { error: "invalid_value" }).optional(),
});
export type UpdatePositionInput = z.infer<typeof updatePositionSchema>;

export const upsertMasterValueSchema = z.object({
  type: z.enum(MASTER_TYPES, { error: "invalid_value" }),
  code: z.string().trim().min(1, "must_not_be_empty").max(64, "too_long"),
  name: z.string().trim().min(1, "must_not_be_empty").max(200, "too_long"),
  rank: z.number().int({ error: "must_be_integer" }).nullable().optional(),
  description: z.string().max(1000, "too_long").nullable().optional(),
  parentId: nullableId,
  active: z.boolean().optional(),
});
export type UpsertMasterValueInput = z.infer<typeof upsertMasterValueSchema>;

export const updateMasterValueSchema = z.object({
  name: z
    .string()
    .trim()
    .min(1, "must_not_be_empty")
    .max(200, "too_long")
    .optional(),
  rank: z.number().int({ error: "must_be_integer" }).nullable().optional(),
  description: z.string().max(1000, "too_long").nullable().optional(),
  parentId: nullableId,
  active: z.boolean().optional(),
});
export type UpdateMasterValueInput = z.infer<typeof updateMasterValueSchema>;

export const patchMasterValueSchema = updateMasterValueSchema.extend({
  action: z.enum(["archive"], { error: "invalid_value" }).optional(),
});
export type PatchMasterValueInput = z.infer<typeof patchMasterValueSchema>;

export const createReportingAssignmentSchema = z.object({
  employeeId: z.string().trim().min(1, "must_not_be_empty"),
  managerEmployeeId: z.string().trim().min(1, "must_not_be_empty"),
  type: z.enum(REPORTING_TYPES, { error: "invalid_value" }).optional(),
  effectiveFrom: dateInput,
  effectiveTo: dateInput.nullable().optional(),
  note: z.string().max(1000, "too_long").nullable().optional(),
  reason: z.string().max(1000, "too_long").nullable().optional(),
});
export type CreateReportingAssignmentInput = z.infer<
  typeof createReportingAssignmentSchema
>;

export const changeManagerSchema = z.object({
  managerEmployeeId: z.string().trim().min(1, "must_not_be_empty"),
  effectiveDate: dateInput,
  reason: z.string().trim().min(1, "must_not_be_empty").max(1000, "too_long"),
  type: z.enum(["PRIMARY"], { error: "must_be_primary" }).optional(),
  expectedEffectiveFrom: dateInput.nullable().optional(),
});
export type ChangeManagerInput = z.infer<typeof changeManagerSchema>;

export const changeManagerRequestSchema = changeManagerSchema.extend({
  employeeId: z.string().trim().min(1, "must_not_be_empty"),
});
export type ChangeManagerRequestInput = z.infer<
  typeof changeManagerRequestSchema
>;

export const endReportingAssignmentSchema = z.object({
  effectiveTo: dateInput.nullable().optional(),
  reason: z.string().max(1000, "too_long").nullable().optional(),
  expectedEffectiveFrom: dateInput.nullable().optional(),
});
export type EndReportingAssignmentInput = z.infer<
  typeof endReportingAssignmentSchema
>;
