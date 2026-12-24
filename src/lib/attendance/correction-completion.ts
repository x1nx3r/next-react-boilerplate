import type { Prisma } from "@/generated/prisma/client";
import type { ActorContext } from "@/lib/identity/actor-core";
import { domainError } from "@/lib/platform/errors";
import { applyApprovedCorrection } from "./correction-event";

export type AttendanceCorrectionCompletionContext = {
  instance: { id: string; entityId: string; tenantId: string };
  actor: ActorContext;
  tenantId: string;
  payload: unknown;
  completedAt: Date;
};

/**
 * Workflow completion handler for ATTENDANCE_CORRECTION. Creates the new
 * ADMIN event linked to the correction and recomputes the AttendanceDay.
 */
export async function handleAttendanceCorrectionCompletion(
  tx: Prisma.TransactionClient,
  context: AttendanceCorrectionCompletionContext,
): Promise<void> {
  const correction = await tx.attendanceCorrection.findFirst({
    where: {
      id: context.instance.entityId,
      tenantId: context.tenantId,
    },
  });
  if (!correction) {
    throw domainError("NOT_FOUND", { correctionId: "not_found" });
  }
  await applyApprovedCorrection(tx, {
    correction,
    actor: context.actor,
    completedAt: context.completedAt,
    payload: context.payload,
  });
}
