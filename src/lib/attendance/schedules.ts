import type { Prisma, ScheduleScopeType } from "@/generated/prisma/client";
import { writeAudit } from "@/lib/audit/write";
import type { ActorContext } from "@/lib/identity/actor-core";
import { assertTenant, requirePermission } from "@/lib/identity/authorize";
import { assertEmployeeInScope } from "@/lib/identity/scope";
import { domainError } from "@/lib/platform/errors";
import { periodsOverlap } from "./rules";
import {
  assertActorWritable,
  attendanceError,
  changeScheduleSchema,
  createScheduleSchema,
  parseDateOnly,
  parseWithSchema,
  requireActorIdentity,
  withOptionalTransaction,
  type ChangeScheduleInput,
  type CreateScheduleInput,
} from "./schemas";
import { serializeSchedule } from "./serialize";
import {
  addDaysToDateOnly,
  dateOnlyStringFromUtcDate,
  localDateString,
} from "./time";

const SCHEDULE_INCLUDE = {
  targets: {
    include: {
      orgUnit: {
        select: { id: true, code: true, name: true, type: true },
      },
    },
  },
} satisfies Prisma.WorkScheduleInclude;

type ScheduleWithTargets = Prisma.WorkScheduleGetPayload<{
  include: typeof SCHEDULE_INCLUDE;
}>;

function assertEffectivePeriod(effectiveFrom: Date, effectiveTo: Date | null) {
  if (effectiveTo && effectiveTo.getTime() < effectiveFrom.getTime()) {
    throw domainError("VALIDATION_FAILED", {
      effectiveTo: "must_be_on_or_after_effective_from",
    });
  }
}

async function loadScheduleWithTargets(
  db: Prisma.TransactionClient,
  scheduleId: string,
): Promise<ScheduleWithTargets> {
  const schedule = await db.workSchedule.findUnique({
    where: { id: scheduleId },
    include: SCHEDULE_INCLUDE,
  });
  if (!schedule) throw domainError("NOT_FOUND", { scheduleId: "not_found" });
  return schedule;
}

export type ScheduleTargetInput = {
  scopeType: ScheduleScopeType;
  employeeId?: string | null;
  orgUnitIds?: readonly string[];
};

async function validateScheduleTargets(
  db: Prisma.TransactionClient,
  actor: ActorContext,
  input: {
    tenantId: string;
    companyId: string;
    scopeType: ScheduleScopeType;
    employeeId?: string | null;
    orgUnitIds?: readonly string[];
    shiftId?: string | null;
  },
): Promise<{ employeeId: string | null; orgUnitIds: string[] }> {
  const company = await db.company.findFirst({
    where: { id: input.companyId, tenantId: input.tenantId },
    select: { id: true, timezone: true },
  });
  if (!company) {
    throw domainError("NOT_FOUND", { companyId: "not_found" });
  }
  requirePermission(actor, "hris.attendance.schedule.manage", {
    tenantId: input.tenantId,
    companyId: company.id,
  });
  if (input.shiftId) {
    const shift = await db.shift.findFirst({
      where: { id: input.shiftId, tenantId: input.tenantId },
      select: { id: true, companyId: true },
    });
    if (!shift) {
      throw domainError("VALIDATION_FAILED", { shiftId: "invalid_shift" });
    }
    if (shift.companyId && shift.companyId !== company.id) {
      throw domainError("VALIDATION_FAILED", {
        shiftId: "shift_company_mismatch",
      });
    }
  }
  if (input.scopeType === "EMPLOYEE") {
    const employeeId = input.employeeId ?? "";
    const employee = await db.employee.findFirst({
      where: { id: employeeId, tenantId: input.tenantId },
      select: { id: true, companyId: true },
    });
    if (!employee || employee.companyId !== company.id) {
      throw domainError("VALIDATION_FAILED", {
        employeeId: "invalid_employee",
      });
    }
    await assertEmployeeInScope(actor, employee.id, db);
    return { employeeId: employee.id, orgUnitIds: [] };
  }
  if (input.scopeType === "ORG_UNIT") {
    const orgUnitIds = [...new Set(input.orgUnitIds ?? [])];
    if (orgUnitIds.length === 0) {
      throw domainError("VALIDATION_FAILED", {
        orgUnitIds: "must_not_be_empty",
      });
    }
    const units = await db.organizationUnit.findMany({
      where: {
        tenantId: input.tenantId,
        companyId: company.id,
        id: { in: orgUnitIds },
        status: "ACTIVE",
      },
      select: { id: true },
    });
    if (units.length !== orgUnitIds.length) {
      throw domainError("VALIDATION_FAILED", {
        orgUnitIds: "invalid_org_unit",
      });
    }
    return { employeeId: null, orgUnitIds };
  }
  return { employeeId: null, orgUnitIds: [] };
}

async function assertNoScheduleOverlap(
  db: Prisma.TransactionClient,
  input: {
    tenantId: string;
    companyId: string;
    scopeType: ScheduleScopeType;
    employeeId: string | null;
    orgUnitIds: readonly string[];
    effectiveFrom: Date;
    effectiveTo: Date | null;
    excludeId?: string;
  },
): Promise<void> {
  const scopeWhere: Prisma.WorkScheduleWhereInput =
    input.scopeType === "EMPLOYEE"
      ? { scopeType: "EMPLOYEE", employeeId: input.employeeId }
      : input.scopeType === "ORG_UNIT"
        ? {
            scopeType: "ORG_UNIT",
            targets: { some: { orgUnitId: { in: [...input.orgUnitIds] } } },
          }
        : { scopeType: "COMPANY" };
  const existing = await db.workSchedule.findMany({
    where: {
      tenantId: input.tenantId,
      companyId: input.companyId,
      active: true,
      ...(input.excludeId ? { id: { not: input.excludeId } } : {}),
      AND: [
        scopeWhere,
        {
          OR: [
            { effectiveTo: null },
            { effectiveTo: { gte: input.effectiveFrom } },
          ],
        },
        ...(input.effectiveTo
          ? [{ effectiveFrom: { lte: input.effectiveTo } }]
          : []),
      ],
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

async function companyToday(
  db: Prisma.TransactionClient,
  tenantId: string,
  companyId: string,
): Promise<string> {
  const company = await db.company.findFirst({
    where: { id: companyId, tenantId },
    select: { timezone: true },
  });
  return localDateString(new Date(), company?.timezone || "Asia/Jakarta");
}

async function createScheduleRow(
  db: Prisma.TransactionClient,
  input: {
    tenantId: string;
    companyId: string;
    scopeType: ScheduleScopeType;
    employeeId: string | null;
    orgUnitIds: readonly string[];
    shiftId: string | null;
    effectiveFrom: Date;
    effectiveTo: Date | null;
    workDays: number[];
  },
): Promise<ScheduleWithTargets> {
  const created = await db.workSchedule.create({
    data: {
      tenantId: input.tenantId,
      companyId: input.companyId,
      scopeType: input.scopeType,
      employeeId: input.employeeId,
      shiftId: input.shiftId,
      effectiveFrom: input.effectiveFrom,
      effectiveTo: input.effectiveTo,
      workDays: [...input.workDays].sort((a, b) => a - b),
      active: true,
    },
  });
  if (input.orgUnitIds.length > 0) {
    await db.workScheduleOrgUnit.createMany({
      data: input.orgUnitIds.map((orgUnitId) => ({
        scheduleId: created.id,
        orgUnitId,
      })),
    });
  }
  return loadScheduleWithTargets(db, created.id);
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
  const shiftId = data.shiftId ?? null;
  const run = async (db: Prisma.TransactionClient) => {
    const targets = await validateScheduleTargets(db, actor, {
      tenantId: actor.tenantId,
      companyId: data.companyId,
      scopeType: data.scopeType,
      employeeId: data.employeeId,
      orgUnitIds: data.orgUnitIds,
      shiftId,
    });
    const today = await companyToday(db, actor.tenantId, data.companyId);
    if (dateOnlyStringFromUtcDate(effectiveFrom) < today) {
      throw domainError("VALIDATION_FAILED", {
        effectiveFrom: "cannot_be_in_the_past",
      });
    }
    await assertNoScheduleOverlap(db, {
      tenantId: actor.tenantId,
      companyId: data.companyId,
      scopeType: data.scopeType,
      employeeId: targets.employeeId,
      orgUnitIds: targets.orgUnitIds,
      effectiveFrom,
      effectiveTo,
    });
    const created = await createScheduleRow(db, {
      tenantId: actor.tenantId,
      companyId: data.companyId,
      scopeType: data.scopeType,
      employeeId: targets.employeeId,
      orgUnitIds: targets.orgUnitIds,
      shiftId,
      effectiveFrom,
      effectiveTo,
      workDays: data.workDays,
    });
    await writeAudit(db, {
      ctx: actor,
      tenantId: actor.tenantId,
      companyId: data.companyId,
      action: "SCHEDULE_CREATED",
      entityType: "WorkSchedule",
      entityId: created.id,
      after: serializeSchedule(created),
    });
    return serializeSchedule(created);
  };
  return withOptionalTransaction(tx, run);
}

export async function changeSchedule(
  actor: ActorContext,
  scheduleId: string,
  input: ChangeScheduleInput,
  tx?: Prisma.TransactionClient,
) {
  requireActorIdentity(actor);
  assertActorWritable(actor);
  if (typeof scheduleId !== "string" || scheduleId.length === 0) {
    throw domainError("VALIDATION_FAILED", {
      scheduleId: "must_not_be_empty",
    });
  }
  const data = parseWithSchema(changeScheduleSchema, input);
  const effectiveFrom = parseDateOnly(data.effectiveFrom, "effectiveFrom");
  const run = async (db: Prisma.TransactionClient) => {
    const existing = await db.workSchedule.findUnique({
      where: { id: scheduleId },
      include: SCHEDULE_INCLUDE,
    });
    if (!existing) {
      throw domainError("NOT_FOUND", { scheduleId: "not_found" });
    }
    assertTenant(actor, existing.tenantId);
    requirePermission(actor, "hris.attendance.schedule.manage", {
      tenantId: existing.tenantId,
      companyId: existing.companyId,
    });
    const targets = await validateScheduleTargets(db, actor, {
      tenantId: existing.tenantId,
      companyId: existing.companyId,
      scopeType: data.scopeType,
      employeeId: data.employeeId,
      orgUnitIds: data.orgUnitIds,
      shiftId: data.shiftId ?? null,
    });
    const today = await companyToday(db, existing.tenantId, existing.companyId);
    const newFromKey = dateOnlyStringFromUtcDate(effectiveFrom);
    if (newFromKey <= today) {
      throw domainError("VALIDATION_FAILED", {
        effectiveFrom: "must_be_in_the_future",
      });
    }
    if (newFromKey <= dateOnlyStringFromUtcDate(existing.effectiveFrom)) {
      throw domainError("VALIDATION_FAILED", {
        effectiveFrom: "must_be_after_current_effective_from",
      });
    }
    if (
      existing.effectiveTo &&
      newFromKey > dateOnlyStringFromUtcDate(existing.effectiveTo)
    ) {
      throw domainError("VALIDATION_FAILED", {
        effectiveFrom: "must_be_on_or_before_current_effective_to",
      });
    }
    const effectiveTo =
      data.effectiveTo === undefined
        ? existing.effectiveTo
        : data.effectiveTo === null
          ? null
          : parseDateOnly(data.effectiveTo, "effectiveTo");
    assertEffectivePeriod(effectiveFrom, effectiveTo);
    await assertNoScheduleOverlap(db, {
      tenantId: existing.tenantId,
      companyId: existing.companyId,
      scopeType: data.scopeType,
      employeeId: targets.employeeId,
      orgUnitIds: targets.orgUnitIds,
      effectiveFrom,
      effectiveTo,
      excludeId: existing.id,
    });
    const endDate = parseDateOnly(
      addDaysToDateOnly(newFromKey, -1),
      "effectiveTo",
    );
    const endDateKey = dateOnlyStringFromUtcDate(endDate);
    if (endDateKey < dateOnlyStringFromUtcDate(existing.effectiveFrom)) {
      throw domainError("VALIDATION_FAILED", {
        effectiveFrom: "must_be_after_current_effective_from",
      });
    }
    const updatedOld = await db.workSchedule.update({
      where: { id: existing.id },
      data: { effectiveTo: endDate },
      include: SCHEDULE_INCLUDE,
    });
    const created = await createScheduleRow(db, {
      tenantId: existing.tenantId,
      companyId: existing.companyId,
      scopeType: data.scopeType,
      employeeId: targets.employeeId,
      orgUnitIds: targets.orgUnitIds,
      shiftId: data.shiftId ?? null,
      effectiveFrom,
      effectiveTo,
      workDays: data.workDays,
    });
    await writeAudit(db, {
      ctx: actor,
      tenantId: existing.tenantId,
      companyId: existing.companyId,
      action: "SCHEDULE_END_DATED",
      entityType: "WorkSchedule",
      entityId: existing.id,
      before: serializeSchedule(existing),
      after: serializeSchedule(updatedOld),
    });
    await writeAudit(db, {
      ctx: actor,
      tenantId: existing.tenantId,
      companyId: existing.companyId,
      action: "SCHEDULE_CHANGED",
      entityType: "WorkSchedule",
      entityId: created.id,
      before: serializeSchedule(existing),
      after: serializeSchedule(created),
    });
    return serializeSchedule(created);
  };
  return withOptionalTransaction(tx, run);
}
