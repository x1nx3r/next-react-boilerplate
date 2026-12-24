import { ulid } from "ulid";
import type {
  AttendanceCorrection,
  AttendanceEventType,
  CorrectionType,
} from "@/generated/prisma/client";
import { writeAudit } from "@/lib/audit/write";
import type { ActorContext } from "@/lib/identity/actor-core";
import { assertTenant, requirePermission } from "@/lib/identity/authorize";
import { resolveActorEmployeeId, type ScopeDb } from "@/lib/identity/scope";
import { getConfig } from "@/lib/platform/config";
import { getPlatformPrisma } from "@/lib/platform/db";
import { DomainError, domainError } from "@/lib/platform/errors";
import { act, startWorkflow } from "@/lib/workflow/engine";
import {
  assertActorWritable,
  attendanceError,
  bulkCorrectionBodySchema,
  bulkCorrectionRowSchema,
  correctionDecisionSchema,
  createCorrectionSchema,
  parseDateOnly,
  parseDateTimeInput,
  parseWithSchema,
  requireActorIdentity,
  type BulkCorrectionRowInput,
  type CorrectionDecisionInput,
  type CreateCorrectionInput,
} from "./schemas";
import {
  assertEmployeeAccessible,
  findPunchSite,
  loadAttendanceEmployee,
  resolveAttendanceTimezone,
  resolveOwnEmployee,
  type AttendanceDb,
  type AttendanceEmployee,
} from "./context";
import {
  applyApprovedCorrection,
  deriveCorrectionEventType,
} from "./correction-event";
import {
  serializeAttendanceCorrection,
  type AttendanceCorrectionView,
} from "./serialize";
import {
  dateOnlyStringFromUtcDate,
  daysBetweenDateOnly,
  localDateString,
} from "./time";

export type CorrectionCommandOptions = {
  tx?: AttendanceDb;
  now?: Date;
};

function withOptionalDb<T>(
  tx: AttendanceDb | undefined,
  run: (db: AttendanceDb) => Promise<T>,
): Promise<T> {
  if (tx) return run(tx);
  return getPlatformPrisma().$transaction(run);
}

async function resolveCorrectionEmployee(
  db: AttendanceDb,
  actor: ActorContext,
  employeeIdInput?: string,
): Promise<AttendanceEmployee> {
  if (!employeeIdInput) {
    return resolveOwnEmployee(db, actor);
  }
  const employee = await loadAttendanceEmployee(db, employeeIdInput);
  if (!employee) {
    throw attendanceError("NOT_FOUND", 404, { employeeId: "not_found" });
  }
  assertTenant(actor, employee.tenantId);
  const ownEmployeeId = await resolveActorEmployeeId(
    actor,
    db as unknown as ScopeDb,
  );
  if (ownEmployeeId !== employee.id) {
    requirePermission(actor, "hris.attendance.correction.admin", {
      tenantId: employee.tenantId,
      companyId: employee.companyId,
    });
    await assertEmployeeAccessible(db, actor, employee.id);
  }
  return employee;
}

async function validateCorrectsEvent(
  db: AttendanceDb,
  tenantId: string,
  employeeId: string,
  correctsEventId: string | null | undefined,
): Promise<{ id: string; eventType: AttendanceEventType } | null> {
  if (!correctsEventId) return null;
  const original = await db.attendanceEvent.findFirst({
    where: { id: correctsEventId, tenantId, employeeId },
    select: { id: true, eventType: true },
  });
  if (!original) {
    throw attendanceError("NOT_FOUND", 404, {
      correctsEventId: "not_found",
    });
  }
  return original;
}

async function linkExceptionForCorrection(
  db: AttendanceDb,
  tenantId: string,
  employeeId: string,
  workDate: Date,
  correctionType: CorrectionType,
): Promise<string | null> {
  if (correctionType === "WRONG_TIME") return null;
  const exception = await db.attendanceException.findFirst({
    where: {
      tenantId,
      employeeId,
      workDate,
      type: correctionType,
      status: { in: ["OPEN", "PENDING"] },
    },
    orderBy: [{ createdAt: "desc" }],
  });
  if (!exception) return null;
  if (exception.status === "OPEN") {
    await db.attendanceException.update({
      where: { id: exception.id },
      data: { status: "PENDING" },
    });
  }
  return exception.id;
}

export async function createCorrection(
  actor: ActorContext,
  rawInput: CreateCorrectionInput,
  options: CorrectionCommandOptions = {},
): Promise<AttendanceCorrectionView> {
  requireActorIdentity(actor);
  assertActorWritable(actor);
  const input = parseWithSchema(createCorrectionSchema, rawInput);
  const now = options.now ?? new Date();
  const workDateDate = parseDateOnly(input.workDate, "workDate");
  const workDate = dateOnlyStringFromUtcDate(workDateDate);
  const proposedTime = parseDateTimeInput(input.proposedTime, "proposedTime");
  return withOptionalDb(options.tx, async (db) => {
    const employee = await resolveCorrectionEmployee(
      db,
      actor,
      input.employeeId,
    );
    const site = await findPunchSite(db, actor.tenantId, employee, null);
    const timezone = resolveAttendanceTimezone(employee, site);
    const windowDays =
      (await getConfig<number>(
        employee.tenantId,
        employee.companyId,
        "ATTENDANCE",
        "correction_window_days",
        db,
      )) ?? 7;
    const today = localDateString(now, timezone);
    const age = daysBetweenDateOnly(workDate, today);
    if (age < 0) {
      throw attendanceError("VALIDATION_FAILED", 422, {
        workDate: "must_not_be_in_future",
      });
    }
    if (age > windowDays) {
      throw attendanceError("CORRECTION_WINDOW_EXPIRED", 422, {
        workDate: "outside_correction_window",
      });
    }
    const duplicate = await db.attendanceCorrection.findFirst({
      where: {
        tenantId: employee.tenantId,
        employeeId: employee.id,
        workDate: workDateDate,
        correctionType: input.correctionType,
        status: "PENDING",
      },
      select: { id: true },
    });
    if (duplicate) {
      throw attendanceError("CORRECTION_ALREADY_EXISTS", 409, {
        correctionType: "pending_exists",
      });
    }
    const original = await validateCorrectsEvent(
      db,
      employee.tenantId,
      employee.id,
      input.correctsEventId,
    );
    const eventType = deriveCorrectionEventType(
      input.correctionType,
      original?.eventType ?? null,
    );
    const exceptionId = await linkExceptionForCorrection(
      db,
      employee.tenantId,
      employee.id,
      workDateDate,
      input.correctionType,
    );
    const created = await db.attendanceCorrection.create({
      data: {
        tenantId: employee.tenantId,
        employeeId: employee.id,
        exceptionId,
        workDate: workDateDate,
        correctionType: input.correctionType,
        proposedTime,
        reason: input.reason,
        attachmentDocumentId: input.attachmentDocumentId ?? null,
        status: "PENDING",
        requestedBy: actor.userId,
      },
    });
    const instance = await actStartCorrectionWorkflow(
      db,
      actor,
      employee,
      created,
      {
        workDate,
        proposedTime,
        eventType,
        correctsEventId: original?.id ?? null,
        now,
      },
    );
    const linked = await db.attendanceCorrection.update({
      where: { id: created.id },
      data: { workflowInstanceId: instance.id },
    });
    await writeAudit(db, {
      ctx: actor,
      tenantId: employee.tenantId,
      companyId: employee.companyId,
      action: "ATTENDANCE_CORRECTION_REQUESTED",
      entityType: "AttendanceCorrection",
      entityId: linked.id,
      after: serializeAttendanceCorrection(linked),
    });
    return serializeAttendanceCorrection(linked);
  });
}

async function actStartCorrectionWorkflow(
  db: AttendanceDb,
  actor: ActorContext,
  employee: AttendanceEmployee,
  correction: AttendanceCorrection,
  input: {
    workDate: string;
    proposedTime: Date;
    eventType: AttendanceEventType;
    correctsEventId: string | null;
    now: Date;
  },
) {
  return startWorkflow(
    actor,
    {
      type: "ATTENDANCE_CORRECTION",
      entityType: "AttendanceCorrection",
      entityId: correction.id,
      companyId: employee.companyId,
      payload: {
        employeeId: employee.id,
        workDate: input.workDate,
        correctionType: correction.correctionType,
        proposedTime: input.proposedTime.toISOString(),
        eventType: input.eventType,
        correctsEventId: input.correctsEventId,
        reason: correction.reason,
      },
    },
    { tx: db, now: input.now },
  );
}

export async function decideCorrection(
  actor: ActorContext,
  correctionId: string,
  rawInput: CorrectionDecisionInput,
  options: CorrectionCommandOptions = {},
): Promise<AttendanceCorrectionView> {
  requireActorIdentity(actor);
  assertActorWritable(actor);
  const input = parseWithSchema(correctionDecisionSchema, rawInput);
  if (typeof correctionId !== "string" || correctionId.trim().length === 0) {
    throw domainError("VALIDATION_FAILED", {
      correctionId: "must_not_be_empty",
    });
  }
  const now = options.now ?? new Date();
  return withOptionalDb(options.tx, async (db) => {
    const correction = await db.attendanceCorrection.findUnique({
      where: { id: correctionId },
    });
    if (!correction) {
      throw attendanceError("NOT_FOUND", 404, { correctionId: "not_found" });
    }
    assertTenant(actor, correction.tenantId);
    const employee = await loadAttendanceEmployee(db, correction.employeeId);
    if (!employee || employee.tenantId !== correction.tenantId) {
      throw attendanceError("NOT_FOUND", 404, { employeeId: "not_found" });
    }
    requirePermission(actor, "hris.attendance.correction.approve", {
      tenantId: correction.tenantId,
      companyId: employee.companyId,
    });
    if (correction.status !== "PENDING") {
      throw attendanceError("CONFLICT_STATE", 409, {
        status: correction.status,
      });
    }
    if (correction.requestedBy === actor.userId) {
      throw attendanceError("SELF_APPROVAL_FORBIDDEN", 403);
    }
    if (!correction.workflowInstanceId) {
      throw attendanceError("CONFLICT_STATE", 409, {
        workflowInstanceId: "missing",
      });
    }
    const tasks = await db.workflowTask.findMany({
      where: {
        tenantId: correction.tenantId,
        instanceId: correction.workflowInstanceId,
        status: "PENDING",
      },
      orderBy: [{ stepIndex: "asc" }, { createdAt: "asc" }, { id: "asc" }],
    });
    if (tasks.length === 0) {
      throw attendanceError("CONFLICT_STATE", 409, { task: "none_pending" });
    }
    const task =
      tasks.find((candidate) => candidate.assigneeUserId === actor.userId) ??
      tasks[0];
    const instance = await act(actor, task.id, input.action, input.comment, {
      instanceId: correction.workflowInstanceId,
      tx: db,
      now,
    });
    if (input.action === "REJECT") {
      const updated = await db.attendanceCorrection.update({
        where: { id: correction.id },
        data: {
          status: "REJECTED",
          decidedBy: actor.userId,
          decidedAt: now,
        },
      });
      if (correction.exceptionId) {
        await db.attendanceException.updateMany({
          where: {
            id: correction.exceptionId,
            tenantId: correction.tenantId,
            status: { in: ["OPEN", "PENDING"] },
          },
          data: { status: "REJECTED" },
        });
      }
      await writeAudit(db, {
        ctx: actor,
        tenantId: correction.tenantId,
        companyId: employee.companyId,
        action: "ATTENDANCE_CORRECTION_REJECTED",
        entityType: "AttendanceCorrection",
        entityId: correction.id,
        before: { status: correction.status },
        after: { status: "REJECTED", workflowStatus: instance.status },
        reason: input.comment ?? null,
      });
      return serializeAttendanceCorrection(updated);
    }
    if (input.action === "RETURN") {
      const updated = await db.attendanceCorrection.update({
        where: { id: correction.id },
        data: {
          status: "RETURNED",
          decidedBy: actor.userId,
          decidedAt: now,
        },
      });
      await writeAudit(db, {
        ctx: actor,
        tenantId: correction.tenantId,
        companyId: employee.companyId,
        action: "ATTENDANCE_CORRECTION_RETURNED",
        entityType: "AttendanceCorrection",
        entityId: correction.id,
        before: { status: correction.status },
        after: { status: "RETURNED", workflowStatus: instance.status },
        reason: input.comment ?? null,
      });
      return serializeAttendanceCorrection(updated);
    }
    const current = await db.attendanceCorrection.findUnique({
      where: { id: correction.id },
    });
    return serializeAttendanceCorrection(current ?? correction);
  });
}

export type BulkCorrectionRowResult = {
  employeeId: string;
  workDate: string;
  status: string;
  errorCode?: string;
  correctionId?: string;
  eventId?: string;
};

export type BulkAdminCorrectionResult = {
  batchId: string | null;
  dryRun: boolean;
  applied: number;
  failed: number;
  results: BulkCorrectionRowResult[];
};

type ValidatedRow = {
  input: BulkCorrectionRowInput;
  employee: AttendanceEmployee;
  workDateDate: Date;
  workDate: string;
  proposedTime: Date;
  eventType: AttendanceEventType;
  correctsEventId: string | null;
};

function errorCodeOf(error: unknown): string {
  if (error instanceof DomainError) return error.code;
  if (error && typeof error === "object" && "code" in error) {
    const code = (error as { code?: unknown }).code;
    if (typeof code === "string") return code;
  }
  return "VALIDATION_FAILED";
}

async function validateBulkRow(
  db: AttendanceDb,
  actor: ActorContext,
  rawRow: unknown,
): Promise<ValidatedRow> {
  const parsed = bulkCorrectionRowSchema.safeParse(rawRow);
  if (!parsed.success) {
    throw attendanceError("VALIDATION_FAILED", 422, {
      row: parsed.error.issues[0]?.message || "invalid_row",
    });
  }
  const input = parsed.data;
  const employee = await assertEmployeeAccessible(db, actor, input.employeeId);
  const workDateDate = parseDateOnly(input.workDate, "workDate");
  const workDate = dateOnlyStringFromUtcDate(workDateDate);
  const proposedTime = parseDateTimeInput(input.proposedTime, "proposedTime");
  const original = await validateCorrectsEvent(
    db,
    employee.tenantId,
    employee.id,
    input.correctsEventId,
  );
  return {
    input,
    employee,
    workDateDate,
    workDate,
    proposedTime,
    eventType: deriveCorrectionEventType(
      input.correctionType,
      original?.eventType ?? null,
    ),
    correctsEventId: original?.id ?? null,
  };
}

export async function bulkAdminCorrection(
  actor: ActorContext,
  rawInput: unknown,
  options: CorrectionCommandOptions = {},
): Promise<BulkAdminCorrectionResult> {
  requireActorIdentity(actor);
  assertActorWritable(actor);
  if (!rawInput || typeof rawInput !== "object" || Array.isArray(rawInput)) {
    throw domainError("VALIDATION_FAILED", { body: "invalid_input" });
  }
  const bodyRecord = rawInput as Record<string, unknown>;
  if (
    typeof bodyRecord.reason !== "string" ||
    bodyRecord.reason.trim().length === 0
  ) {
    throw attendanceError("REASON_REQUIRED", 422, {
      reason: "must_not_be_empty",
    });
  }
  if (!Array.isArray(bodyRecord.rows)) {
    throw domainError("VALIDATION_FAILED", { rows: "must_be_an_array" });
  }
  if (bodyRecord.rows.length > 200) {
    throw attendanceError("BATCH_LIMIT_EXCEEDED", 422, {
      rows: "max_200",
    });
  }
  const body = parseWithSchema(bulkCorrectionBodySchema, rawInput);
  const dryRun = body.dryRun === true;
  requirePermission(actor, "hris.attendance.correction.admin", {
    tenantId: actor.tenantId,
  });
  const now = options.now ?? new Date();
  return withOptionalDb(options.tx, async (db) => {
    const actualBatchId = dryRun ? null : ulid();
    const results: BulkCorrectionRowResult[] = [];
    let applied = 0;
    let failed = 0;
    for (let index = 0; index < body.rows.length; index += 1) {
      const rawRow = body.rows[index];
      const rawRecord =
        rawRow && typeof rawRow === "object" && !Array.isArray(rawRow)
          ? (rawRow as Record<string, unknown>)
          : {};
      const fallbackEmployeeId =
        typeof rawRecord.employeeId === "string" ? rawRecord.employeeId : "";
      const fallbackWorkDate =
        typeof rawRecord.workDate === "string" ? rawRecord.workDate : "";
      if (dryRun) {
        try {
          const validated = await validateBulkRow(db, actor, rawRow);
          results.push({
            employeeId: validated.employee.id,
            workDate: validated.workDate,
            status: "VALID",
          });
        } catch (error) {
          failed += 1;
          results.push({
            employeeId: fallbackEmployeeId,
            workDate: fallbackWorkDate,
            status: "INVALID",
            errorCode: errorCodeOf(error),
          });
        }
        continue;
      }
      const savepoint = `attendance_bulk_${index}`;
      await db.$executeRawUnsafe(`SAVEPOINT ${savepoint}`);
      try {
        const validated = await validateBulkRow(db, actor, rawRow);
        const rowReason = (validated.input.reason ?? "").trim() || body.reason;
        const exceptionId = await linkExceptionForCorrection(
          db,
          validated.employee.tenantId,
          validated.employee.id,
          validated.workDateDate,
          validated.input.correctionType,
        );
        const created = await db.attendanceCorrection.create({
          data: {
            tenantId: validated.employee.tenantId,
            employeeId: validated.employee.id,
            exceptionId,
            workDate: validated.workDateDate,
            correctionType: validated.input.correctionType,
            proposedTime: validated.proposedTime,
            reason: rowReason,
            status: "PENDING",
            requestedBy: actor.userId,
            decidedBy: actor.userId,
            decidedAt: now,
            batchId: actualBatchId,
          },
        });
        const appliedResult = await applyApprovedCorrection(db, {
          correction: created,
          actor,
          completedAt: now,
          payload: {
            workDate: validated.workDate,
            proposedTime: validated.proposedTime.toISOString(),
            eventType: validated.eventType,
            correctsEventId: validated.correctsEventId,
          },
        });
        await db.$executeRawUnsafe(`RELEASE SAVEPOINT ${savepoint}`);
        applied += 1;
        results.push({
          employeeId: validated.employee.id,
          workDate: validated.workDate,
          status: "APPLIED",
          correctionId: appliedResult.correction.id,
          eventId: appliedResult.event.id,
        });
      } catch (error) {
        await db.$executeRawUnsafe(`ROLLBACK TO SAVEPOINT ${savepoint}`);
        await db.$executeRawUnsafe(`RELEASE SAVEPOINT ${savepoint}`);
        failed += 1;
        results.push({
          employeeId: fallbackEmployeeId,
          workDate: fallbackWorkDate,
          status: "FAILED",
          errorCode: errorCodeOf(error),
        });
      }
    }
    if (!dryRun && actualBatchId) {
      await writeAudit(db, {
        ctx: actor,
        tenantId: actor.tenantId,
        companyId: null,
        action: "ATTENDANCE_CORRECTION_BATCH",
        entityType: "AttendanceCorrectionBatch",
        entityId: actualBatchId,
        after: {
          batchId: actualBatchId,
          total: body.rows.length,
          applied,
          failed,
          reason: body.reason,
        },
      });
    }
    return {
      batchId: actualBatchId,
      dryRun,
      applied,
      failed,
      results,
    };
  });
}
