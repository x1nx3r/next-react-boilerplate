import type { Prisma } from "@/generated/prisma/client";
import { generateOnboardingTasksForEmployee } from "@/lib/onboarding/tasks";
import { getPlatformPrisma } from "@/lib/platform/db";
import type { OutboxEvent } from "@/lib/platform/events/catalogue";

async function handleEmployeeCreated(
  tx: Prisma.TransactionClient,
  event: OutboxEvent,
): Promise<void> {
  const payload = event.payload as Record<string, unknown>;
  const employeeId =
    typeof payload.employeeId === "string" && payload.employeeId.trim() !== ""
      ? payload.employeeId.trim()
      : event.aggregateId;
  if (!employeeId) return;
  await generateOnboardingTasksForEmployee(tx, {
    tenantId: event.tenantId,
    employeeId,
    companyId:
      typeof payload.companyId === "string" ? payload.companyId : undefined,
    startDate:
      typeof payload.startDate === "string" ? payload.startDate : undefined,
    requestId: event.correlationId ?? undefined,
  });
}

/**
 * Outbox consumer for employee.created: idempotently generates onboarding
 * tasks for the employee from the active template. Replay is safe because
 * generation is keyed by (employeeId, taskCode).
 */
export async function handleEmployeeCreatedEvent(
  event: OutboxEvent,
): Promise<void> {
  await getPlatformPrisma().$transaction((tx) =>
    handleEmployeeCreated(tx, event),
  );
}
