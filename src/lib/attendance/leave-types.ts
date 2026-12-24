import type { Prisma } from "@/generated/prisma/client";
import { writeAudit } from "@/lib/audit/write";
import type { ActorContext } from "@/lib/identity/actor-core";
import { getPlatformPrisma } from "@/lib/platform/db";
import { domainError } from "@/lib/platform/errors";
import { hashRequest, withIdempotency } from "@/lib/platform/idempotency";
import { toJsonValue } from "@/lib/platform/json";
import { toLeaveNumber } from "@/lib/attendance/leave-calc";
import {
  assertLeaveWritable,
  leaveError,
  requireLeavePermission,
} from "@/lib/attendance/leave-errors";
import {
  createLeaveTypeSchema,
  normalizeExpiryPolicy,
  updateLeaveTypeSchema,
  zodValidationFields,
  type CreateLeaveTypeInput,
  type UpdateLeaveTypeInput,
} from "@/lib/attendance/leave-schemas";
type LeaveTypeMutationOptions = {
  tx?: Prisma.TransactionClient;
  idempotencyKey?: string;
  scopeKey?: string;
  requestBody?: Record<string, unknown>;
};
type ListLeaveTypesFilter = {
  active?: boolean;
  q?: string;
  limit?: number;
  cursor?: string;
};
type LeaveTypeLike = {
  id: string;
  tenantId: string;
  code: string;
  name: string;
  unit: string;
  paid: boolean;
  accrualMethod: string;
  annualQuota: unknown;
  carryForwardCap: unknown;
  expiryPolicy: unknown;
  requiresAttachment: boolean;
  payrollImpact: boolean;
  eligibleEmploymentTypes: string[];
  active: boolean;
};
function leaveTypeSnapshot(row: LeaveTypeLike) {
  return {
    id: row.id,
    code: row.code,
    name: row.name,
    unit: row.unit,
    paid: row.paid,
    accrualMethod: row.accrualMethod,
    annualQuota:
      row.annualQuota === null || row.annualQuota === undefined
        ? null
        : toLeaveNumber(row.annualQuota),
    carryForwardCap:
      row.carryForwardCap === null || row.carryForwardCap === undefined
        ? null
        : toLeaveNumber(row.carryForwardCap),
    expiryPolicy: row.expiryPolicy ?? null,
    requiresAttachment: row.requiresAttachment,
    payrollImpact: row.payrollImpact,
    eligibleEmploymentTypes: row.eligibleEmploymentTypes,
    active: row.active,
  };
}
function assertPolicyCombination(input: {
  accrualMethod: string;
  annualQuota: number | null;
  expiryPolicy: Record<string, unknown> | null;
}): void {
  const fields: Record<string, string> = {};
  if (
    input.accrualMethod !== "NONE" &&
    (input.annualQuota === null || input.annualQuota <= 0)
  ) {
    fields.annualQuota = "required_for_accrual_method";
  }
  if (
    input.expiryPolicy &&
    input.expiryPolicy.expiry !== undefined &&
    (typeof input.expiryPolicy.expiry !== "string" ||
      input.expiryPolicy.expiry.length !== 5)
  ) {
    fields.expiryPolicy = "expiry_must_be_MM-DD";
  }
  if (Object.keys(fields).length > 0) {
    throw domainError("VALIDATION_FAILED", fields);
  }
}
function isUniqueViolation(error: unknown): boolean {
  return (
    typeof error === "object" &&
    error !== null &&
    (error as { code?: unknown }).code === "P2002"
  );
}
async function runLeaveTypeMutation<T>(
  actor: ActorContext,
  scopeKey: string,
  payload: unknown,
  options: LeaveTypeMutationOptions | undefined,
  status: number,
  run: (tx: Prisma.TransactionClient) => Promise<T>,
): Promise<T> {
  if (options?.tx) return run(options.tx);
  const prisma = getPlatformPrisma();
  if (options?.idempotencyKey !== undefined) {
    const key = options.idempotencyKey.trim();
    if (!key) {
      throw domainError("VALIDATION_FAILED", {
        idempotencyKey: "must_not_be_empty",
      });
    }
    const result = await withIdempotency(
      prisma,
      {
        tenantId: actor.tenantId,
        scopeKey: options.scopeKey ?? scopeKey,
        key,
        requestHash: hashRequest(payload),
      },
      async (tx) => ({ status, body: await run(tx) }),
    );
    return result.body;
  }
  return prisma.$transaction(run);
}
export async function listLeaveTypes(
  actor: ActorContext,
  filter: ListLeaveTypesFilter = {},
  tx?: Prisma.TransactionClient,
): Promise<{
  data: Array<LeaveTypeLike>;
  nextCursor: string | null;
}> {
  requireLeavePermission(
    actor,
    ["hris.leave.read", "hris.leave.policy.manage"],
    { tenantId: actor?.tenantId ?? undefined },
  );
  if (!actor.tenantId) throw domainError("UNAUTHORIZED");
  const db = tx ?? getPlatformPrisma();
  const limit = Math.min(Math.max(filter.limit ?? 100, 1), 200);
  const where: Prisma.LeaveTypeWhereInput = { tenantId: actor.tenantId };
  if (filter.active !== undefined) where.active = filter.active;
  if (filter.q && filter.q.trim().length > 0) {
    const needle = filter.q.trim();
    where.OR = [
      { code: { contains: needle, mode: "insensitive" } },
      { name: { contains: needle, mode: "insensitive" } },
    ];
  }
  const rows = await db.leaveType.findMany({
    where,
    orderBy: [{ code: "asc" }, { id: "asc" }],
    take: limit + 1,
    ...(filter.cursor ? { cursor: { id: filter.cursor }, skip: 1 } : {}),
  });
  const hasMore = rows.length > limit;
  const data = hasMore ? rows.slice(0, limit) : rows;
  return {
    data,
    nextCursor: hasMore ? (data[data.length - 1]?.id ?? null) : null,
  };
}
export async function getLeaveType(
  actor: ActorContext,
  typeId: string,
  tx?: Prisma.TransactionClient,
): Promise<LeaveTypeLike> {
  requireLeavePermission(
    actor,
    ["hris.leave.read", "hris.leave.policy.manage"],
    { tenantId: actor?.tenantId ?? undefined },
  );
  if (typeof typeId !== "string" || typeId.trim().length === 0) {
    throw domainError("VALIDATION_FAILED", { typeId: "must_not_be_empty" });
  }
  const db = tx ?? getPlatformPrisma();
  const row = await db.leaveType.findUnique({ where: { id: typeId } });
  if (!row) throw domainError("NOT_FOUND");
  if (row.tenantId !== actor.tenantId) {
    throw domainError("TENANT_SCOPE_VIOLATION");
  }
  return row;
}
export async function createLeaveType(
  actor: ActorContext,
  input: CreateLeaveTypeInput,
  options?: LeaveTypeMutationOptions,
): Promise<LeaveTypeLike> {
  requireLeavePermission(actor, ["hris.leave.policy.manage"], {
    tenantId: actor?.tenantId ?? undefined,
  });
  if (!actor.tenantId) throw domainError("UNAUTHORIZED");
  assertLeaveWritable(actor);
  const parsed = createLeaveTypeSchema.safeParse(input);
  if (!parsed.success) {
    throw domainError(
      "VALIDATION_FAILED",
      zodValidationFields(parsed.error.issues, "body"),
    );
  }
  const expiryPolicy = normalizeExpiryPolicy(parsed.data.expiryPolicy);
  assertPolicyCombination({
    accrualMethod: parsed.data.accrualMethod,
    annualQuota: parsed.data.annualQuota,
    expiryPolicy,
  });
  return runLeaveTypeMutation(
    actor,
    "POST /api/v1/leave/types",
    input,
    options,
    201,
    async (tx) => {
      const duplicate = await tx.leaveType.findUnique({
        where: {
          tenantId_code: { tenantId: actor.tenantId, code: parsed.data.code },
        },
        select: { id: true },
      });
      if (duplicate) {
        throw leaveError("DUPLICATE_LEAVE_TYPE", 409, { code: "duplicate" });
      }
      let created;
      try {
        created = await tx.leaveType.create({
          data: {
            tenantId: actor.tenantId,
            code: parsed.data.code,
            name: parsed.data.name,
            unit: parsed.data.unit,
            paid: parsed.data.paid,
            accrualMethod: parsed.data.accrualMethod,
            annualQuota: parsed.data.annualQuota,
            carryForwardCap: parsed.data.carryForwardCap,
            expiryPolicy: toJsonValue(expiryPolicy),
            requiresAttachment: parsed.data.requiresAttachment,
            payrollImpact: parsed.data.payrollImpact,
            eligibleEmploymentTypes: parsed.data.eligibleEmploymentTypes,
            active: parsed.data.active,
          },
        });
      } catch (error) {
        if (isUniqueViolation(error)) {
          throw leaveError("DUPLICATE_LEAVE_TYPE", 409, { code: "duplicate" });
        }
        throw error;
      }
      const snapshot = leaveTypeSnapshot(created);
      await writeAudit(tx, {
        ctx: actor,
        action: "LEAVE_TYPE_CREATED",
        entityType: "LeaveType",
        entityId: created.id,
        after: snapshot,
      });
      return created;
    },
  );
}
export async function updateLeaveType(
  actor: ActorContext,
  typeId: string,
  input: UpdateLeaveTypeInput,
  options?: LeaveTypeMutationOptions,
): Promise<LeaveTypeLike> {
  requireLeavePermission(actor, ["hris.leave.policy.manage"], {
    tenantId: actor?.tenantId ?? undefined,
  });
  if (!actor.tenantId) throw domainError("UNAUTHORIZED");
  assertLeaveWritable(actor);
  if (typeof typeId !== "string" || typeId.trim().length === 0) {
    throw domainError("VALIDATION_FAILED", { typeId: "must_not_be_empty" });
  }
  const parsed = updateLeaveTypeSchema.safeParse(input);
  if (!parsed.success) {
    throw domainError(
      "VALIDATION_FAILED",
      zodValidationFields(parsed.error.issues, "body"),
    );
  }
  const update = parsed.data;
  const parsedPolicy =
    update.expiryPolicy !== undefined
      ? normalizeExpiryPolicy(update.expiryPolicy)
      : undefined;
  return runLeaveTypeMutation(
    actor,
    `PATCH /api/v1/leave/types/${typeId}`,
    { typeId, ...input },
    options,
    200,
    async (tx) => {
      const existing = await tx.leaveType.findUnique({
        where: { id: typeId },
      });
      if (!existing) throw domainError("NOT_FOUND");
      if (existing.tenantId !== actor.tenantId) {
        throw domainError("TENANT_SCOPE_VIOLATION");
      }
      const nextAccrualMethod = update.accrualMethod ?? existing.accrualMethod;
      const nextAnnualQuota =
        update.annualQuota !== undefined
          ? update.annualQuota
          : existing.annualQuota === null
            ? null
            : toLeaveNumber(existing.annualQuota);
      const nextExpiryPolicy =
        parsedPolicy !== undefined
          ? parsedPolicy
          : existing.expiryPolicy &&
              typeof existing.expiryPolicy === "object" &&
              !Array.isArray(existing.expiryPolicy)
            ? (existing.expiryPolicy as Record<string, unknown>)
            : null;
      assertPolicyCombination({
        accrualMethod: nextAccrualMethod,
        annualQuota: nextAnnualQuota,
        expiryPolicy: nextExpiryPolicy,
      });
      if (update.code !== undefined && update.code !== existing.code) {
        const duplicate = await tx.leaveType.findUnique({
          where: {
            tenantId_code: { tenantId: actor.tenantId, code: update.code },
          },
          select: { id: true },
        });
        if (duplicate && duplicate.id !== existing.id) {
          throw leaveError("DUPLICATE_LEAVE_TYPE", 409, { code: "duplicate" });
        }
      }
      const data: Prisma.LeaveTypeUpdateInput = {};
      if (update.code !== undefined) data.code = update.code;
      if (update.name !== undefined) data.name = update.name;
      if (update.unit !== undefined) data.unit = update.unit;
      if (update.paid !== undefined) data.paid = update.paid;
      if (update.accrualMethod !== undefined) {
        data.accrualMethod = update.accrualMethod;
      }
      if (update.annualQuota !== undefined) {
        data.annualQuota = update.annualQuota;
      }
      if (update.carryForwardCap !== undefined) {
        data.carryForwardCap = update.carryForwardCap;
      }
      if (parsedPolicy !== undefined) {
        data.expiryPolicy = toJsonValue(parsedPolicy);
      }
      if (update.requiresAttachment !== undefined) {
        data.requiresAttachment = update.requiresAttachment;
      }
      if (update.payrollImpact !== undefined) {
        data.payrollImpact = update.payrollImpact;
      }
      if (update.eligibleEmploymentTypes !== undefined) {
        data.eligibleEmploymentTypes = update.eligibleEmploymentTypes;
      }
      if (update.active !== undefined) data.active = update.active;
      let updated;
      try {
        updated = await tx.leaveType.update({
          where: { id: existing.id },
          data,
        });
      } catch (error) {
        if (isUniqueViolation(error)) {
          throw leaveError("DUPLICATE_LEAVE_TYPE", 409, { code: "duplicate" });
        }
        throw error;
      }
      await writeAudit(tx, {
        ctx: actor,
        action: "LEAVE_TYPE_UPDATED",
        entityType: "LeaveType",
        entityId: existing.id,
        before: leaveTypeSnapshot(existing),
        after: leaveTypeSnapshot(updated),
      });
      return updated;
    },
  );
}
export async function deactivateLeaveType(
  actor: ActorContext,
  typeId: string,
  options?: LeaveTypeMutationOptions,
): Promise<LeaveTypeLike> {
  requireLeavePermission(actor, ["hris.leave.policy.manage"], {
    tenantId: actor?.tenantId ?? undefined,
  });
  if (!actor.tenantId) throw domainError("UNAUTHORIZED");
  assertLeaveWritable(actor);
  if (typeof typeId !== "string" || typeId.trim().length === 0) {
    throw domainError("VALIDATION_FAILED", { typeId: "must_not_be_empty" });
  }
  const payload =
    options?.requestBody && Object.keys(options.requestBody).length > 0
      ? { typeId, body: options.requestBody }
      : { typeId };
  return runLeaveTypeMutation(
    actor,
    `DELETE /api/v1/leave/types/${typeId}`,
    payload,
    options,
    200,
    async (tx) => {
      const existing = await tx.leaveType.findUnique({
        where: { id: typeId },
      });
      if (!existing) throw domainError("NOT_FOUND");
      if (existing.tenantId !== actor.tenantId) {
        throw domainError("TENANT_SCOPE_VIOLATION");
      }
      if (!existing.active) return existing;
      const updated = await tx.leaveType.update({
        where: { id: existing.id },
        data: { active: false },
      });
      await writeAudit(tx, {
        ctx: actor,
        action: "LEAVE_TYPE_DEACTIVATED",
        entityType: "LeaveType",
        entityId: existing.id,
        before: leaveTypeSnapshot(existing),
        after: leaveTypeSnapshot(updated),
      });
      return updated;
    },
  );
}
