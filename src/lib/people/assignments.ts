import type { Prisma } from "@/generated/prisma/client";
import { writeAudit } from "@/lib/audit/write";
import type { ActorContext } from "@/lib/identity/actor-core";
import { assertTenant, requirePermission } from "@/lib/identity/authorize";
import { getPlatformPrisma } from "@/lib/platform/db";
import { domainError } from "@/lib/platform/errors";
import { dispatchEvents, enqueueEvent } from "@/lib/platform/outbox";
import {
  addUtcDays,
  assertActorWritable,
  changeManagerSchema,
  createReportingAssignmentSchema,
  endReportingAssignmentSchema,
  formatDateOnly,
  parseDateOnly,
  parseWithSchema,
  peopleError,
  requireActorIdentity,
  type ChangeManagerInput,
  type CreateReportingAssignmentInput,
  type EndReportingAssignmentInput,
} from "./org-schemas";

export type EffectiveRange = { start: Date; end: Date | null };

export type EndReportingAssignmentArg =
  EndReportingAssignmentInput | Date | string | undefined;

/** Inclusive calendar-date overlap: both ends count as part of the range. */
export function effectiveRangesOverlap(
  a: EffectiveRange,
  b: EffectiveRange,
): boolean {
  if (a.end && a.end.getTime() < b.start.getTime()) return false;
  if (b.end && b.end.getTime() < a.start.getTime()) return false;
  return true;
}

function serializeAssignment(row: {
  id: string;
  tenantId: string;
  employeeId: string;
  managerEmployeeId: string;
  type: string;
  effectiveFrom: Date;
  effectiveTo: Date | null;
  note: string | null;
}) {
  return {
    assignmentId: row.id,
    employeeId: row.employeeId,
    managerEmployeeId: row.managerEmployeeId,
    type: row.type,
    effectiveFrom: formatDateOnly(row.effectiveFrom),
    effectiveTo: row.effectiveTo ? formatDateOnly(row.effectiveTo) : null,
    note: row.note,
  };
}

async function requireEmployeeInTenant(
  db: Prisma.TransactionClient,
  tenantId: string,
  employeeId: string,
  field: string,
) {
  const employee = await db.employee.findFirst({
    where: { id: employeeId, tenantId },
    select: { id: true, companyId: true },
  });
  if (!employee) {
    throw domainError("VALIDATION_FAILED", { [field]: "not_found" });
  }
  return employee;
}

async function assertManagerEligible(
  db: Prisma.TransactionClient,
  tenantId: string,
  employeeId: string,
  managerEmployeeId: string,
): Promise<void> {
  if (managerEmployeeId === employeeId) {
    throw peopleError("SELF_MANAGER_INVALID", 422, {
      managerEmployeeId: "self_manager_invalid",
    });
  }
  const manager = await requireEmployeeInTenant(
    db,
    tenantId,
    managerEmployeeId,
    "managerEmployeeId",
  );
  const employment = await db.employment.findUnique({
    where: { employeeId: manager.id },
    select: { status: true, tenantId: true },
  });
  if (
    !employment ||
    employment.tenantId !== tenantId ||
    employment.status === "TERMINATED" ||
    employment.status === "ARCHIVED"
  ) {
    throw peopleError("MANAGER_INACTIVE", 409, {
      managerEmployeeId: "manager_inactive",
    });
  }
}

async function enqueueAssignmentEvent(
  db: Prisma.TransactionClient,
  actor: ActorContext,
  assignment: {
    id: string;
    tenantId: string;
    employeeId: string;
    managerEmployeeId: string;
    type: string;
    effectiveFrom: Date;
    effectiveTo: Date | null;
  },
  reason: string | null,
): Promise<void> {
  await enqueueEvent(db, {
    tenantId: assignment.tenantId,
    eventType: "employment.assignment.changed",
    aggregateType: "ReportingAssignment",
    aggregateId: assignment.id,
    payload: {
      employeeId: assignment.employeeId,
      managerEmployeeId: assignment.managerEmployeeId,
      type: assignment.type,
      effectiveFrom: formatDateOnly(assignment.effectiveFrom),
      effectiveTo: assignment.effectiveTo
        ? formatDateOnly(assignment.effectiveTo)
        : null,
      reason,
    },
    correlationId: actor.requestId ?? null,
  });
}

async function runAssignmentCommand<T>(
  tx: Prisma.TransactionClient | undefined,
  run: (db: Prisma.TransactionClient) => Promise<T>,
): Promise<T> {
  if (tx) return run(tx);
  const result = await getPlatformPrisma().$transaction(run);
  void dispatchEvents().catch(() => undefined);
  return result;
}

export async function createReportingAssignment(
  actor: ActorContext,
  input: CreateReportingAssignmentInput,
  tx?: Prisma.TransactionClient,
) {
  requireActorIdentity(actor);
  assertActorWritable(actor);
  const data = parseWithSchema(createReportingAssignmentSchema, input);
  const type = data.type ?? "PRIMARY";
  const effectiveFrom = parseDateOnly(data.effectiveFrom, "effectiveFrom");
  const effectiveTo =
    data.effectiveTo === undefined || data.effectiveTo === null
      ? null
      : parseDateOnly(data.effectiveTo, "effectiveTo");
  if (effectiveTo && effectiveTo.getTime() < effectiveFrom.getTime()) {
    throw domainError("VALIDATION_FAILED", {
      effectiveTo: "must_be_on_or_after_effective_from",
    });
  }
  requirePermission(actor, "hris.assignment.manage", {
    tenantId: actor.tenantId,
  });
  const run = async (db: Prisma.TransactionClient) => {
    const employee = await requireEmployeeInTenant(
      db,
      actor.tenantId,
      data.employeeId,
      "employeeId",
    );
    requirePermission(actor, "hris.assignment.manage", {
      tenantId: actor.tenantId,
      companyId: employee.companyId,
    });
    await assertManagerEligible(
      db,
      actor.tenantId,
      employee.id,
      data.managerEmployeeId,
    );
    if (type === "PRIMARY") {
      const existing = await db.reportingAssignment.findMany({
        where: {
          tenantId: actor.tenantId,
          employeeId: employee.id,
          type: "PRIMARY",
        },
        select: { id: true, effectiveFrom: true, effectiveTo: true },
      });
      const conflict = existing.some((row) =>
        effectiveRangesOverlap(
          { start: effectiveFrom, end: effectiveTo },
          { start: row.effectiveFrom, end: row.effectiveTo },
        ),
      );
      if (conflict) {
        throw peopleError("ASSIGNMENT_CONFLICT", 409, {
          employeeId: "primary_overlap",
        });
      }
    }
    const created = await db.reportingAssignment.create({
      data: {
        tenantId: actor.tenantId,
        employeeId: employee.id,
        managerEmployeeId: data.managerEmployeeId,
        type,
        effectiveFrom,
        effectiveTo,
        note: data.note ?? data.reason ?? null,
      },
    });
    await writeAudit(db, {
      ctx: actor,
      tenantId: actor.tenantId,
      companyId: employee.companyId,
      action: "REPORTING_ASSIGNMENT_CREATED",
      entityType: "ReportingAssignment",
      entityId: created.id,
      after: serializeAssignment(created),
    });
    await enqueueAssignmentEvent(
      db,
      actor,
      created,
      data.reason ?? data.note ?? null,
    );
    return created;
  };
  return runAssignmentCommand(tx, run);
}

export async function changeManager(
  actor: ActorContext,
  employeeId: string,
  input: ChangeManagerInput,
  tx?: Prisma.TransactionClient,
) {
  requireActorIdentity(actor);
  assertActorWritable(actor);
  if (typeof employeeId !== "string" || employeeId.length === 0) {
    throw domainError("VALIDATION_FAILED", { employeeId: "must_not_be_empty" });
  }
  const data = parseWithSchema(changeManagerSchema, input);
  const effectiveDate = parseDateOnly(data.effectiveDate, "effectiveDate");
  if (data.type !== undefined && data.type !== "PRIMARY") {
    throw domainError("VALIDATION_FAILED", { type: "must_be_primary" });
  }
  requirePermission(actor, "hris.assignment.manage", {
    tenantId: actor.tenantId,
  });
  const run = async (db: Prisma.TransactionClient) => {
    const employee = await requireEmployeeInTenant(
      db,
      actor.tenantId,
      employeeId,
      "employeeId",
    );
    requirePermission(actor, "hris.assignment.manage", {
      tenantId: actor.tenantId,
      companyId: employee.companyId,
    });
    await assertManagerEligible(
      db,
      actor.tenantId,
      employee.id,
      data.managerEmployeeId,
    );
    const current = await db.reportingAssignment.findFirst({
      where: {
        tenantId: actor.tenantId,
        employeeId: employee.id,
        type: "PRIMARY",
        effectiveFrom: { lte: effectiveDate },
        OR: [{ effectiveTo: null }, { effectiveTo: { gte: effectiveDate } }],
      },
      orderBy: [{ effectiveFrom: "desc" }],
    });
    if (
      data.expectedEffectiveFrom !== undefined &&
      data.expectedEffectiveFrom !== null
    ) {
      const expected = parseDateOnly(
        data.expectedEffectiveFrom,
        "expectedEffectiveFrom",
      );
      if (
        !current ||
        formatDateOnly(current.effectiveFrom) !== formatDateOnly(expected)
      ) {
        throw peopleError("CONFLICT_STATE", 409, {
          expectedEffectiveFrom: "stale",
        });
      }
    }
    const closedDate = addUtcDays(effectiveDate, -1);
    if (current && current.effectiveFrom.getTime() > closedDate.getTime()) {
      throw domainError("VALIDATION_FAILED", {
        effectiveDate: "must_be_after_current_effective_from",
      });
    }
    const existing = await db.reportingAssignment.findMany({
      where: {
        tenantId: actor.tenantId,
        employeeId: employee.id,
        type: "PRIMARY",
      },
      select: { id: true, effectiveFrom: true, effectiveTo: true },
    });
    const conflict = existing.some((row) => {
      const range =
        current && row.id === current.id
          ? { start: row.effectiveFrom, end: closedDate }
          : { start: row.effectiveFrom, end: row.effectiveTo };
      return effectiveRangesOverlap({ start: effectiveDate, end: null }, range);
    });
    if (conflict) {
      throw peopleError("ASSIGNMENT_CONFLICT", 409, {
        employeeId: "primary_overlap",
      });
    }
    if (current) {
      const closed = await db.reportingAssignment.update({
        where: { id: current.id },
        data: { effectiveTo: closedDate },
      });
      await writeAudit(db, {
        ctx: actor,
        tenantId: actor.tenantId,
        companyId: employee.companyId,
        action: "REPORTING_ASSIGNMENT_UPDATED",
        entityType: "ReportingAssignment",
        entityId: current.id,
        before: serializeAssignment(current),
        after: serializeAssignment(closed),
        reason: data.reason,
      });
    }
    const created = await db.reportingAssignment.create({
      data: {
        tenantId: actor.tenantId,
        employeeId: employee.id,
        managerEmployeeId: data.managerEmployeeId,
        type: "PRIMARY",
        effectiveFrom: effectiveDate,
        effectiveTo: null,
        note: data.reason,
      },
    });
    await writeAudit(db, {
      ctx: actor,
      tenantId: actor.tenantId,
      companyId: employee.companyId,
      action: "REPORTING_ASSIGNMENT_CREATED",
      entityType: "ReportingAssignment",
      entityId: created.id,
      after: serializeAssignment(created),
      reason: data.reason,
    });
    await enqueueAssignmentEvent(db, actor, created, data.reason);
    return created;
  };
  return runAssignmentCommand(tx, run);
}

function normalizeEndInput(input: EndReportingAssignmentArg): unknown {
  if (input === undefined) return {};
  if (typeof input === "string" || input instanceof Date) {
    return { effectiveTo: input };
  }
  return input;
}

export async function endReportingAssignment(
  actor: ActorContext,
  assignmentId: string,
  input?: EndReportingAssignmentArg,
  tx?: Prisma.TransactionClient,
) {
  requireActorIdentity(actor);
  assertActorWritable(actor);
  if (typeof assignmentId !== "string" || assignmentId.length === 0) {
    throw domainError("VALIDATION_FAILED", {
      assignmentId: "must_not_be_empty",
    });
  }
  const data = parseWithSchema(
    endReportingAssignmentSchema,
    normalizeEndInput(input),
  );
  requirePermission(actor, "hris.assignment.manage", {
    tenantId: actor.tenantId,
  });
  const run = async (db: Prisma.TransactionClient) => {
    const existing = await db.reportingAssignment.findUnique({
      where: { id: assignmentId },
    });
    if (!existing) {
      throw domainError("NOT_FOUND", { assignmentId: "not_found" });
    }
    assertTenant(actor, existing.tenantId);
    const employee = await requireEmployeeInTenant(
      db,
      existing.tenantId,
      existing.employeeId,
      "employeeId",
    );
    requirePermission(actor, "hris.assignment.manage", {
      tenantId: existing.tenantId,
      companyId: employee.companyId,
    });
    if (
      data.expectedEffectiveFrom !== undefined &&
      data.expectedEffectiveFrom !== null
    ) {
      const expected = parseDateOnly(
        data.expectedEffectiveFrom,
        "expectedEffectiveFrom",
      );
      if (formatDateOnly(existing.effectiveFrom) !== formatDateOnly(expected)) {
        throw peopleError("CONFLICT_STATE", 409, {
          expectedEffectiveFrom: "stale",
        });
      }
    }
    const effectiveTo =
      data.effectiveTo === undefined || data.effectiveTo === null
        ? parseDateOnly(new Date(), "effectiveTo")
        : parseDateOnly(data.effectiveTo, "effectiveTo");
    if (effectiveTo.getTime() < existing.effectiveFrom.getTime()) {
      throw domainError("VALIDATION_FAILED", {
        effectiveTo: "must_be_on_or_after_effective_from",
      });
    }
    if (existing.type === "PRIMARY") {
      const others = await db.reportingAssignment.findMany({
        where: {
          tenantId: existing.tenantId,
          employeeId: existing.employeeId,
          type: "PRIMARY",
          id: { not: existing.id },
        },
        select: { id: true, effectiveFrom: true, effectiveTo: true },
      });
      const conflict = others.some((row) =>
        effectiveRangesOverlap(
          { start: existing.effectiveFrom, end: effectiveTo },
          { start: row.effectiveFrom, end: row.effectiveTo },
        ),
      );
      if (conflict) {
        throw peopleError("ASSIGNMENT_CONFLICT", 409, {
          employeeId: "primary_overlap",
        });
      }
    }
    const updated = await db.reportingAssignment.update({
      where: { id: existing.id },
      data: { effectiveTo },
    });
    await writeAudit(db, {
      ctx: actor,
      tenantId: existing.tenantId,
      companyId: employee.companyId,
      action: "REPORTING_ASSIGNMENT_ENDED",
      entityType: "ReportingAssignment",
      entityId: existing.id,
      before: serializeAssignment(existing),
      after: serializeAssignment(updated),
      reason: data.reason ?? null,
    });
    await enqueueAssignmentEvent(db, actor, updated, data.reason ?? null);
    return updated;
  };
  return runAssignmentCommand(tx, run);
}
