import type { Prisma, WorkSchedule } from "@/generated/prisma/client";
import { writeAudit } from "@/lib/audit/write";
import type { ActorContext } from "@/lib/identity/actor-core";
import { assertTenant, requirePermission } from "@/lib/identity/authorize";
import { assertEmployeeInScope } from "@/lib/identity/scope";
import { domainError } from "@/lib/platform/errors";
import { periodsOverlap } from "./rules";
import {
  assertActorWritable,
  attendanceError,
  createScheduleSchema,
  parseDateOnly,
  parseWithSchema,
  requireActorIdentity,
  updateScheduleSchema,
  withOptionalTransaction,
  type CreateScheduleInput,
  type UpdateScheduleInput,
} from "./schemas";
import { serializeSchedule } from "./serialize";

async function assertShiftAvailable(
  db: Prisma.TransactionClient,
  actor: ActorContext,
  tenantId: string,
  shiftId: string | null,
): Promise<void> {
  if (!shiftId) return;
  const shift = await db.shift.findFirst({
    where: { id: shiftId, tenantId },
    select: { id: true, companyId: true },
  });
  if (!shift) {
    throw domainError("VALIDATION_FAILED", { shiftId: "invalid_shift" });
  }
  if (shift.companyId) {
    requirePermission(actor, "hris.attendance.schedule.manage", {
      tenantId,
      companyId: shift.companyId,
    });
  }
}

function assertEffectivePeriod(effectiveFrom: Date, effectiveTo: Date | null) {
  if (effectiveTo && effectiveTo.getTime() < effectiveFrom.getTime()) {
    throw domainError("VALIDATION_FAILED", {
      effectiveTo: "must_be_on_or_after_effective_from",
    });
  }
}

async function assertNoScheduleOverlap(
  db: Prisma.TransactionClient,
  input: {
    tenantId: string;
    employeeId: string;
    effectiveFrom: Date;
    effectiveTo: Date | null;
    excludeId?: string;
  },
): Promise<void> {
  const existing = await db.workSchedule.findMany({
    where: {
      tenantId: input.tenantId,
      employeeId: input.employeeId,
      active: true,
      ...(input.excludeId ? { id: { not: input.excludeId } } : {}),
    },
    select: { effectiveFrom: true, effectiveTo: true },
  });
  const overlap = existing.some((schedule) =>
    periodsOverlap(
      input.effectiveFrom,
      input.effectiveTo,
      schedule.effectiveFrom,
      schedule.effectiveTo,
    ),
  );
  if (overlap) {
    throw attendanceError("SCHEDULE_OVERLAP", 409, {
      effectiveFrom: "overlaps_existing_schedule",
    });
  }
}

export async function createSchedule(
  actor: ActorContext,
  input: CreateScheduleInput,
  tx?: Prisma.TransactionClient,
) {
  requireActorIdentity(actor);
  assertActorWritable(actor);
  const data = parseWithSchema(createScheduleSchema, input);
  requirePermission(actor, "hris.attendance.schedule.manage", {
    tenantId: actor.tenantId,
  });
  const effectiveFrom = parseDateOnly(data.effectiveFrom, "effectiveFrom");
  const effectiveTo =
    data.effectiveTo === undefined || data.effectiveTo === null
      ? null
      : parseDateOnly(data.effectiveTo, "effectiveTo");
  assertEffectivePeriod(effectiveFrom, effectiveTo);
  const active = data.active ?? true;
  const shiftId = data.shiftId ?? null;
  const run = async (db: Prisma.TransactionClient) => {
    await assertEmployeeInScope(actor, data.employeeId, db);
    await assertShiftAvailable(db, actor, actor.tenantId, shiftId);
    if (active) {
      await assertNoScheduleOverlap(db, {
        tenantId: actor.tenantId,
        employeeId: data.employeeId,
        effectiveFrom,
        effectiveTo,
      });
    }
    const created = await db.workSchedule.create({
      data: {
        tenantId: actor.tenantId,
        employeeId: data.employeeId,
        shiftId,
        effectiveFrom,
        effectiveTo,
        workDays: [...data.workDays].sort((a, b) => a - b),
        active,
      },
    });
    await writeAudit(db, {
      ctx: actor,
      tenantId: actor.tenantId,
      companyId: null,
      action: "SCHEDULE_CREATED",
      entityType: "WorkSchedule",
      entityId: created.id,
      after: serializeSchedule(created),
    });
    return serializeSchedule(created);
  };
  return withOptionalTransaction(tx, run);
}

export async function updateSchedule(
  actor: ActorContext,
  scheduleId: string,
  patch: UpdateScheduleInput,
  tx?: Prisma.TransactionClient,
) {
  requireActorIdentity(actor);
  assertActorWritable(actor);
  if (typeof scheduleId !== "string" || scheduleId.length === 0) {
    throw domainError("VALIDATION_FAILED", {
      scheduleId: "must_not_be_empty",
    });
  }
  const data = parseWithSchema(updateScheduleSchema, patch);
  if (Object.keys(data).length === 0) {
    throw domainError("VALIDATION_FAILED", { input: "must_not_be_empty" });
  }
  const run = async (db: Prisma.TransactionClient) => {
    const existing = await db.workSchedule.findUnique({
      where: { id: scheduleId },
    });
    if (!existing) {
      throw domainError("NOT_FOUND", { scheduleId: "not_found" });
    }
    assertTenant(actor, existing.tenantId);
    requirePermission(actor, "hris.attendance.schedule.manage", {
      tenantId: existing.tenantId,
    });
    await assertEmployeeInScope(actor, existing.employeeId, db);
    const effectiveFrom =
      data.effectiveFrom !== undefined
        ? parseDateOnly(data.effectiveFrom, "effectiveFrom")
        : existing.effectiveFrom;
    const effectiveTo =
      data.effectiveTo !== undefined
        ? data.effectiveTo === null
          ? null
          : parseDateOnly(data.effectiveTo, "effectiveTo")
        : existing.effectiveTo;
    assertEffectivePeriod(effectiveFrom, effectiveTo);
    const shiftId =
      data.shiftId !== undefined ? data.shiftId : existing.shiftId;
    await assertShiftAvailable(db, actor, existing.tenantId, shiftId);
    const active = data.active !== undefined ? data.active : existing.active;
    if (active) {
      await assertNoScheduleOverlap(db, {
        tenantId: existing.tenantId,
        employeeId: existing.employeeId,
        effectiveFrom,
        effectiveTo,
        excludeId: existing.id,
      });
    }
    const workDays =
      data.workDays !== undefined
        ? [...data.workDays].sort((a, b) => a - b)
        : existing.workDays;
    const updated = await db.workSchedule.update({
      where: { id: existing.id },
      data: {
        shiftId,
        effectiveFrom,
        effectiveTo,
        workDays,
        active,
      },
    });
    await writeAudit(db, {
      ctx: actor,
      tenantId: existing.tenantId,
      companyId: null,
      action: "SCHEDULE_UPDATED",
      entityType: "WorkSchedule",
      entityId: existing.id,
      before: serializeSchedule(existing),
      after: serializeSchedule(updated),
    });
    return serializeSchedule(updated);
  };
  return withOptionalTransaction(tx, run);
}

export async function archiveSchedule(
  actor: ActorContext,
  scheduleId: string,
  tx?: Prisma.TransactionClient,
) {
  requireActorIdentity(actor);
  assertActorWritable(actor);
  if (typeof scheduleId !== "string" || scheduleId.length === 0) {
    throw domainError("VALIDATION_FAILED", {
      scheduleId: "must_not_be_empty",
    });
  }
  const run = async (db: Prisma.TransactionClient) => {
    const existing: WorkSchedule | null = await db.workSchedule.findUnique({
      where: { id: scheduleId },
    });
    if (!existing) {
      throw domainError("NOT_FOUND", { scheduleId: "not_found" });
    }
    assertTenant(actor, existing.tenantId);
    requirePermission(actor, "hris.attendance.schedule.manage", {
      tenantId: existing.tenantId,
    });
    await assertEmployeeInScope(actor, existing.employeeId, db);
    const updated = await db.workSchedule.update({
      where: { id: existing.id },
      data: { active: false },
    });
    await writeAudit(db, {
      ctx: actor,
      tenantId: existing.tenantId,
      companyId: null,
      action: "SCHEDULE_ARCHIVED",
      entityType: "WorkSchedule",
      entityId: existing.id,
      before: serializeSchedule(existing),
      after: serializeSchedule(updated),
    });
    return serializeSchedule(updated);
  };
  return withOptionalTransaction(tx, run);
}
