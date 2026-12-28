import type { Prisma, Shift } from "@/generated/prisma/client";
import { writeAudit } from "@/lib/audit/write";
import type { ActorContext } from "@/lib/identity/actor-core";
import { assertTenant, requirePermission } from "@/lib/identity/authorize";
import { domainError } from "@/lib/platform/errors";
import { shiftWindowErrors } from "./rules";
import {
  assertActorWritable,
  attendanceError,
  createShiftSchema,
  isUniqueViolation,
  parseWithSchema,
  requireActorIdentity,
  updateShiftSchema,
  withOptionalTransaction,
  type CreateShiftInput,
  type UpdateShiftInput,
} from "./schemas";
import { serializeShift } from "./serialize";
import { localDateString } from "./time";

async function assertCompanyInTenant(
  db: Prisma.TransactionClient,
  tenantId: string,
  companyId: string,
): Promise<void> {
  const company = await db.company.findFirst({
    where: { id: companyId, tenantId },
    select: { id: true },
  });
  if (!company) {
    throw domainError("TENANT_SCOPE_VIOLATION", {
      companyId: "not_in_tenant",
    });
  }
}

function assertShiftWindow(
  startMinute: number,
  endMinute: number,
  crossesMidnight: boolean,
): void {
  const errors = shiftWindowErrors(startMinute, endMinute, crossesMidnight);
  if (Object.keys(errors).length > 0) {
    throw domainError("VALIDATION_FAILED", errors);
  }
}

async function assertShiftNotInUse(
  db: Prisma.TransactionClient,
  existing: Shift,
): Promise<void> {
  const company = existing.companyId
    ? await db.company.findFirst({
        where: { id: existing.companyId, tenantId: existing.tenantId },
        select: { timezone: true },
      })
    : null;
  const todayKey = localDateString(
    new Date(),
    company?.timezone || "Asia/Jakarta",
  );
  const todayDate = new Date(`${todayKey}T00:00:00.000Z`);
  const count = await db.workSchedule.count({
    where: {
      tenantId: existing.tenantId,
      shiftId: existing.id,
      active: true,
      OR: [{ effectiveTo: null }, { effectiveTo: { gte: todayDate } }],
    },
  });
  if (count > 0) {
    throw attendanceError("SHIFT_IN_USE", 409, { shiftId: "in_use" });
  }
}

async function assertCodeAvailable(
  db: Prisma.TransactionClient,
  tenantId: string,
  code: string,
  excludeId?: string,
): Promise<void> {
  const duplicate = await db.shift.findUnique({
    where: { tenantId_code: { tenantId, code } },
    select: { id: true },
  });
  if (duplicate && duplicate.id !== excludeId) {
    throw attendanceError("SHIFT_CODE_CONFLICT", 409, {
      code: "already_exists",
    });
  }
}

export async function createShift(
  actor: ActorContext,
  input: CreateShiftInput,
  tx?: Prisma.TransactionClient,
) {
  requireActorIdentity(actor);
  assertActorWritable(actor);
  const data = parseWithSchema(createShiftSchema, input);
  requirePermission(actor, "hris.attendance.schedule.manage", {
    tenantId: actor.tenantId,
    ...(data.companyId ? { companyId: data.companyId } : {}),
  });
  const crossesMidnight = data.crossesMidnight ?? false;
  assertShiftWindow(data.startMinute, data.endMinute, crossesMidnight);
  const run = async (db: Prisma.TransactionClient) => {
    if (data.companyId) {
      await assertCompanyInTenant(db, actor.tenantId, data.companyId);
    }
    await assertCodeAvailable(db, actor.tenantId, data.code);
    try {
      const created = await db.shift.create({
        data: {
          tenantId: actor.tenantId,
          companyId: data.companyId ?? null,
          code: data.code,
          name: data.name,
          startMinute: data.startMinute,
          endMinute: data.endMinute,
          crossesMidnight,
          breakMinutes: data.breakMinutes ?? 0,
          lateToleranceMinutes: data.lateToleranceMinutes ?? 0,
          active: data.active ?? true,
        },
      });
      await writeAudit(db, {
        ctx: actor,
        tenantId: actor.tenantId,
        companyId: created.companyId,
        action: "SHIFT_CREATED",
        entityType: "Shift",
        entityId: created.id,
        after: serializeShift(created),
      });
      return serializeShift(created);
    } catch (error) {
      if (isUniqueViolation(error)) {
        throw attendanceError("SHIFT_CODE_CONFLICT", 409, {
          code: "already_exists",
        });
      }
      throw error;
    }
  };
  return withOptionalTransaction(tx, run);
}

export async function updateShift(
  actor: ActorContext,
  shiftId: string,
  patch: UpdateShiftInput,
  tx?: Prisma.TransactionClient,
) {
  requireActorIdentity(actor);
  assertActorWritable(actor);
  if (typeof shiftId !== "string" || shiftId.length === 0) {
    throw domainError("VALIDATION_FAILED", { shiftId: "must_not_be_empty" });
  }
  const data = parseWithSchema(updateShiftSchema, patch);
  if (Object.keys(data).length === 0) {
    throw domainError("VALIDATION_FAILED", { input: "must_not_be_empty" });
  }
  const run = async (db: Prisma.TransactionClient) => {
    const existing = await db.shift.findUnique({ where: { id: shiftId } });
    if (!existing) {
      throw domainError("NOT_FOUND", { shiftId: "not_found" });
    }
    assertTenant(actor, existing.tenantId);
    requirePermission(actor, "hris.attendance.schedule.manage", {
      tenantId: existing.tenantId,
      ...(existing.companyId ? { companyId: existing.companyId } : {}),
    });
    if (
      data.companyId !== undefined &&
      data.companyId !== null &&
      data.companyId !== existing.companyId
    ) {
      requirePermission(actor, "hris.attendance.schedule.manage", {
        tenantId: existing.tenantId,
        companyId: data.companyId,
      });
      await assertCompanyInTenant(db, existing.tenantId, data.companyId);
    }
    const startMinute = data.startMinute ?? existing.startMinute;
    const endMinute = data.endMinute ?? existing.endMinute;
    const crossesMidnight = data.crossesMidnight ?? existing.crossesMidnight;
    assertShiftWindow(startMinute, endMinute, crossesMidnight);
    if (data.active === false && existing.active) {
      await assertShiftNotInUse(db, existing);
    }
    if (data.code !== undefined && data.code !== existing.code) {
      await assertCodeAvailable(db, existing.tenantId, data.code, existing.id);
    }
    try {
      const updated = await db.shift.update({
        where: { id: existing.id },
        data: {
          ...(data.companyId !== undefined
            ? { companyId: data.companyId }
            : {}),
          ...(data.code !== undefined ? { code: data.code } : {}),
          ...(data.name !== undefined ? { name: data.name } : {}),
          ...(data.startMinute !== undefined
            ? { startMinute: data.startMinute }
            : {}),
          ...(data.endMinute !== undefined
            ? { endMinute: data.endMinute }
            : {}),
          ...(data.crossesMidnight !== undefined
            ? { crossesMidnight: data.crossesMidnight }
            : {}),
          ...(data.breakMinutes !== undefined
            ? { breakMinutes: data.breakMinutes }
            : {}),
          ...(data.lateToleranceMinutes !== undefined
            ? { lateToleranceMinutes: data.lateToleranceMinutes }
            : {}),
          ...(data.active !== undefined ? { active: data.active } : {}),
        },
      });
      await writeAudit(db, {
        ctx: actor,
        tenantId: existing.tenantId,
        companyId: updated.companyId,
        action: "SHIFT_UPDATED",
        entityType: "Shift",
        entityId: existing.id,
        before: serializeShift(existing),
        after: serializeShift(updated),
      });
      return serializeShift(updated);
    } catch (error) {
      if (isUniqueViolation(error)) {
        throw attendanceError("SHIFT_CODE_CONFLICT", 409, {
          code: "already_exists",
        });
      }
      throw error;
    }
  };
  return withOptionalTransaction(tx, run);
}

export async function archiveShift(
  actor: ActorContext,
  shiftId: string,
  tx?: Prisma.TransactionClient,
) {
  requireActorIdentity(actor);
  assertActorWritable(actor);
  if (typeof shiftId !== "string" || shiftId.length === 0) {
    throw domainError("VALIDATION_FAILED", { shiftId: "must_not_be_empty" });
  }
  const run = async (db: Prisma.TransactionClient) => {
    const existing = await db.shift.findUnique({ where: { id: shiftId } });
    if (!existing) {
      throw domainError("NOT_FOUND", { shiftId: "not_found" });
    }
    assertTenant(actor, existing.tenantId);
    requirePermission(actor, "hris.attendance.schedule.manage", {
      tenantId: existing.tenantId,
      ...(existing.companyId ? { companyId: existing.companyId } : {}),
    });
    if (existing.active) {
      await assertShiftNotInUse(db, existing);
    }
    const updated = await db.shift.update({
      where: { id: existing.id },
      data: { active: false },
    });
    await writeAudit(db, {
      ctx: actor,
      tenantId: existing.tenantId,
      companyId: existing.companyId,
      action: "SHIFT_ARCHIVED",
      entityType: "Shift",
      entityId: existing.id,
      before: serializeShift(existing),
      after: serializeShift(updated),
    });
    return serializeShift(updated);
  };
  return withOptionalTransaction(tx, run);
}
