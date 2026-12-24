import type { Prisma } from "@/generated/prisma/client";
import { writeAudit } from "@/lib/audit/write";
import type { ActorContext } from "@/lib/identity/actor-core";

export type AttendanceCorrectionWorkflowOutcome =
  "REJECTED" | "RETURNED" | "CANCELLED";

type SyncInstance = {
  id: string;
  type: string;
  entityId: string;
  tenantId: string;
  companyId: string | null;
  payload: Prisma.JsonValue | null;
};

/**
 * Projects generic workflow reject/return/cancel outcomes onto the linked
 * AttendanceCorrection and AttendanceException so corrections never remain
 * stuck PENDING when they are decided outside decideCorrection.
 */
export async function syncAttendanceCorrectionWorkflowOutcome(
  tx: Prisma.TransactionClient,
  input: {
    instance: SyncInstance;
    actor: ActorContext;
    outcome: AttendanceCorrectionWorkflowOutcome;
    reason?: string | null;
    decidedAt?: Date;
  },
): Promise<void> {
  if (input.instance.type !== "ATTENDANCE_CORRECTION") return;
  const payload =
    input.instance.payload &&
    typeof input.instance.payload === "object" &&
    !Array.isArray(input.instance.payload)
      ? (input.instance.payload as Record<string, unknown>)
      : {};
  const correctionId =
    input.instance.entityId ||
    (typeof payload.correctionId === "string" ? payload.correctionId : "");
  if (!correctionId) return;
  const correction = await tx.attendanceCorrection.findUnique({
    where: { id: correctionId },
  });
  if (!correction || correction.tenantId !== input.instance.tenantId) return;
  if (correction.status !== "PENDING") return;
  const nextStatus =
    input.outcome === "REJECTED"
      ? "REJECTED"
      : input.outcome === "RETURNED"
        ? "RETURNED"
        : "CANCELLED";
  const updated = await tx.attendanceCorrection.update({
    where: { id: correction.id },
    data: {
      status: nextStatus,
      decidedBy: input.actor.userId,
      decidedAt: input.decidedAt ?? new Date(),
    },
  });
  if (correction.exceptionId) {
    if (nextStatus === "RETURNED") {
      await tx.attendanceException.updateMany({
        where: {
          id: correction.exceptionId,
          tenantId: correction.tenantId,
          status: "PENDING",
        },
        data: { status: "OPEN" },
      });
    } else {
      await tx.attendanceException.updateMany({
        where: {
          id: correction.exceptionId,
          tenantId: correction.tenantId,
          status: { in: ["OPEN", "PENDING"] },
        },
        data: { status: nextStatus },
      });
    }
  }
  await writeAudit(tx, {
    ctx: input.actor,
    tenantId: correction.tenantId,
    companyId: input.instance.companyId,
    action: `ATTENDANCE_CORRECTION_${nextStatus}`,
    entityType: "AttendanceCorrection",
    entityId: correction.id,
    before: { status: correction.status },
    after: {
      status: updated.status,
      workflowInstanceId: input.instance.id,
      outcome: input.outcome,
    },
    reason: input.reason ?? null,
  });
}

export async function syncAttendanceCorrectionWorkflowResubmitted(
  tx: Prisma.TransactionClient,
  input: {
    instance: SyncInstance;
    actor: ActorContext;
    decidedAt?: Date;
  },
): Promise<void> {
  if (input.instance.type !== "ATTENDANCE_CORRECTION") return;
  const payload =
    input.instance.payload &&
    typeof input.instance.payload === "object" &&
    !Array.isArray(input.instance.payload)
      ? (input.instance.payload as Record<string, unknown>)
      : {};
  const correctionId =
    input.instance.entityId ||
    (typeof payload.correctionId === "string" ? payload.correctionId : "");
  if (!correctionId) return;
  const correction = await tx.attendanceCorrection.findUnique({
    where: { id: correctionId },
  });
  if (!correction || correction.tenantId !== input.instance.tenantId) return;
  if (correction.status !== "RETURNED") return;
  const updated = await tx.attendanceCorrection.update({
    where: { id: correction.id },
    data: {
      status: "PENDING",
      decidedBy: null,
      decidedAt: null,
    },
  });
  if (correction.exceptionId) {
    await tx.attendanceException.updateMany({
      where: {
        id: correction.exceptionId,
        tenantId: correction.tenantId,
        status: { in: ["OPEN", "PENDING"] },
      },
      data: { status: "PENDING" },
    });
  }
  await writeAudit(tx, {
    ctx: input.actor,
    tenantId: correction.tenantId,
    companyId: input.instance.companyId,
    action: "ATTENDANCE_CORRECTION_RESUBMITTED",
    entityType: "AttendanceCorrection",
    entityId: correction.id,
    before: { status: correction.status },
    after: {
      status: updated.status,
      workflowInstanceId: input.instance.id,
    },
    reason: null,
  });
}
