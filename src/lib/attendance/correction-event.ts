import type {
  AttendanceCorrection,
  AttendanceEvent,
  AttendanceEventType,
  CorrectionType,
} from "@/generated/prisma/client";
import { writeAudit } from "@/lib/audit/write";
import type { ActorContext } from "@/lib/identity/actor-core";
import type { AttendanceDb } from "./context";
import { loadAttendanceEmployee } from "./context";
import { recomputeAttendanceDayForEmployee } from "./day";
import { enqueueEvent } from "@/lib/platform/outbox";
import {
  attendanceError,
  isUniqueViolation,
  parseDateTimeInput,
} from "./schemas";
import {
  serializeAttendanceCorrection,
  type AttendanceCorrectionView,
  type AttendanceDayView,
  type AttendanceEventView,
  serializeAttendanceEvent,
} from "./serialize";
import { dateOnlyStringFromUtcDate } from "./time";

export type CorrectionWorkflowPayload = {
  proposedTime?: string | Date;
  eventType?: AttendanceEventType;
  correctsEventId?: string | null;
  workDate?: string;
};

export function deriveCorrectionEventType(
  correctionType: CorrectionType,
  originalEventType?: AttendanceEventType | null,
): AttendanceEventType {
  if (correctionType === "MISSING_IN") return "CLOCK_IN";
  if (correctionType === "MISSING_OUT") return "CLOCK_OUT";
  return originalEventType ?? "CLOCK_IN";
}

function asPayloadObject(payload: unknown): CorrectionWorkflowPayload {
  if (!payload || typeof payload !== "object" || Array.isArray(payload)) {
    return {};
  }
  const record = payload as Record<string, unknown>;
  const result: CorrectionWorkflowPayload = {};
  if (
    typeof record.proposedTime === "string" ||
    record.proposedTime instanceof Date
  ) {
    result.proposedTime = record.proposedTime;
  }
  if (record.eventType === "CLOCK_IN" || record.eventType === "CLOCK_OUT") {
    result.eventType = record.eventType;
  }
  if (typeof record.correctsEventId === "string") {
    result.correctsEventId = record.correctsEventId;
  } else if (record.correctsEventId === null) {
    result.correctsEventId = null;
  }
  if (typeof record.workDate === "string") {
    result.workDate = record.workDate;
  }
  return result;
}

export type ApplyApprovedCorrectionInput = {
  correction: AttendanceCorrection;
  actor: ActorContext;
  completedAt: Date;
  payload?: unknown;
};

export type ApplyApprovedCorrectionResult = {
  correction: AttendanceCorrectionView;
  event: AttendanceEventView;
  day: AttendanceDayView;
};

/**
 * Applies an approved correction: creates a new ADMIN AttendanceEvent linked
 * with correctsEventId (never mutating the original event), marks the
 * correction APPROVED, recomputes the day, audits and enqueues
 * attendance.exception.approved. Idempotent per correction id.
 */
export async function applyApprovedCorrection(
  db: AttendanceDb,
  input: ApplyApprovedCorrectionInput,
): Promise<ApplyApprovedCorrectionResult> {
  const raw = db as unknown as { $queryRawUnsafe?: unknown };
  if (typeof raw.$queryRawUnsafe === "function") {
    await db.$queryRawUnsafe(
      "SELECT pg_advisory_xact_lock(hashtext($1), hashtext($2))::text",
      "attendance_correction",
      input.correction.id,
    );
  }
  const current = await db.attendanceCorrection.findUnique({
    where: { id: input.correction.id },
  });
  if (!current || current.tenantId !== input.correction.tenantId) {
    throw attendanceError("NOT_FOUND", 404, { correctionId: "not_found" });
  }
  const employee = await loadAttendanceEmployee(db, current.employeeId);
  if (!employee || employee.tenantId !== current.tenantId) {
    throw attendanceError("NOT_FOUND", 404, { employeeId: "not_found" });
  }
  const idempotencyKey = `correction:${current.id}`;
  const existingEvent = await db.attendanceEvent.findFirst({
    where: { tenantId: current.tenantId, idempotencyKey },
  });
  if (existingEvent) {
    const day = await recomputeAttendanceDayForEmployee(
      db,
      employee,
      current.workDate,
      input.completedAt,
    );
    return {
      correction: serializeAttendanceCorrection(current),
      event: serializeAttendanceEvent(existingEvent),
      day,
    };
  }
  const payload = asPayloadObject(input.payload);
  const rawProposedTime = payload.proposedTime ?? current.proposedTime;
  if (rawProposedTime === null || rawProposedTime === undefined) {
    throw attendanceError("VALIDATION_FAILED", 422, {
      proposedTime: "required",
    });
  }
  const proposedTime = parseDateTimeInput(rawProposedTime, "proposedTime");
  let correctsEventId: string | null = null;
  let originalEventType: AttendanceEventType | null = null;
  let originalPhotoDocumentId: string | null = null;
  if (typeof payload.correctsEventId === "string" && payload.correctsEventId) {
    const original = await db.attendanceEvent.findFirst({
      where: {
        id: payload.correctsEventId,
        tenantId: current.tenantId,
        employeeId: current.employeeId,
      },
      select: { id: true, eventType: true, photoDocumentId: true },
    });
    if (!original) {
      throw attendanceError("NOT_FOUND", 404, {
        correctsEventId: "not_found",
      });
    }
    correctsEventId = original.id;
    originalEventType = original.eventType;
    originalPhotoDocumentId = original.photoDocumentId ?? null;
  }
  const eventType =
    payload.eventType ??
    deriveCorrectionEventType(current.correctionType, originalEventType);
  const photoDocumentId =
    originalPhotoDocumentId ?? current.attachmentDocumentId ?? null;
  const uniqueWhere = {
    employeeId: current.employeeId,
    eventType,
    occurredAt: proposedTime,
    sourceType: "ADMIN" as const,
  };
  let created: AttendanceEvent | null = await db.attendanceEvent.findFirst({
    where: uniqueWhere,
  });
  if (!created) {
    await db.$executeRawUnsafe("SAVEPOINT attendance_correction_event");
    try {
      created = await db.attendanceEvent.create({
        data: {
          tenantId: current.tenantId,
          employeeId: current.employeeId,
          eventType,
          sourceType: "ADMIN",
          occurredAt: proposedTime,
          receivedAt: input.completedAt,
          photoDocumentId,
          normalizedStatus: "VALID",
          correctsEventId,
          batchId: current.batchId,
          idempotencyKey,
          createdBy: input.actor.userId,
        },
      });
      await db.$executeRawUnsafe(
        "RELEASE SAVEPOINT attendance_correction_event",
      );
    } catch (error) {
      await db.$executeRawUnsafe(
        "ROLLBACK TO SAVEPOINT attendance_correction_event",
      );
      await db.$executeRawUnsafe(
        "RELEASE SAVEPOINT attendance_correction_event",
      );
      if (isUniqueViolation(error)) {
        created = await db.attendanceEvent.findFirst({
          where: uniqueWhere,
        });
        if (!created) {
          throw attendanceError("CONFLICT_STATE", 409, {
            event: "duplicate",
          });
        }
      } else {
        throw error;
      }
    }
  }
  if (!created) {
    throw attendanceError("CONFLICT_STATE", 409, { event: "duplicate" });
  }
  const updated = await db.attendanceCorrection.update({
    where: { id: current.id },
    data: {
      status: "APPROVED",
      decidedBy: current.decidedBy ?? input.actor.userId,
      decidedAt: current.decidedAt ?? input.completedAt,
    },
  });
  if (current.exceptionId) {
    await db.attendanceException.updateMany({
      where: {
        id: current.exceptionId,
        tenantId: current.tenantId,
        status: { in: ["OPEN", "PENDING"] },
      },
      data: { status: "APPROVED" },
    });
  }
  const day = await recomputeAttendanceDayForEmployee(
    db,
    employee,
    current.workDate,
    input.completedAt,
  );
  const workDate = dateOnlyStringFromUtcDate(current.workDate);
  await writeAudit(db, {
    ctx: input.actor,
    tenantId: current.tenantId,
    companyId: employee.companyId,
    action: "ATTENDANCE_CORRECTED",
    entityType: "AttendanceCorrection",
    entityId: current.id,
    before: { status: current.status },
    after: {
      status: "APPROVED",
      eventId: created.id,
      eventType,
      occurredAt: proposedTime.toISOString(),
      correctsEventId,
      workDate,
      dayStatus: day.dayStatus,
    },
    reason: current.reason,
  });
  await enqueueEvent(db, {
    tenantId: current.tenantId,
    eventType: "attendance.exception.approved",
    aggregateType: "AttendanceCorrection",
    aggregateId: current.id,
    payload: {
      correctionId: current.id,
      employeeId: current.employeeId,
      workDate,
      eventId: created.id,
      eventType,
      dayStatus: day.dayStatus,
      proposedTime: proposedTime.toISOString(),
      correctsEventId,
    },
    occurredAt: input.completedAt,
  });
  return {
    correction: serializeAttendanceCorrection(updated),
    event: serializeAttendanceEvent(created),
    day,
  };
}
