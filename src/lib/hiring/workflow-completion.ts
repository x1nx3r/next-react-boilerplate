import type { Prisma } from "@/generated/prisma/client";
import { writeAudit } from "@/lib/audit/write";
import { domainError } from "@/lib/platform/errors";
import { assertPublishableVacancyConfig } from "@/lib/hiring/state";
import type { CompletionHandlerContext } from "@/lib/workflow/completion";

/**
 * Workflow completion projection for VACANCY_PUBLISH: publishes the linked
 * vacancy once the approval workflow reaches APPROVED/COMPLETED. Idempotent
 * when the vacancy is already OPEN and fails closed on archived/closed rows.
 */
export async function applyVacancyPublishFromCompletion(
  tx: Prisma.TransactionClient,
  context: CompletionHandlerContext,
): Promise<void> {
  const payload =
    context.payload &&
    typeof context.payload === "object" &&
    !Array.isArray(context.payload)
      ? (context.payload as Record<string, unknown>)
      : {};
  const vacancyId =
    typeof payload.vacancyId === "string" && payload.vacancyId.trim().length > 0
      ? payload.vacancyId.trim()
      : context.instance.entityId;
  if (!vacancyId) return;
  const vacancy = await tx.vacancy.findFirst({
    where: { id: vacancyId, tenantId: context.tenantId },
  });
  if (!vacancy) return;
  if (vacancy.status === "OPEN") return;
  if (vacancy.status !== "DRAFT" && vacancy.status !== "ON_HOLD") {
    throw domainError("CONFLICT_STATE", {
      status: `cannot_publish_from_${vacancy.status.toLowerCase()}`,
    });
  }
  assertPublishableVacancyConfig(
    vacancy.pipelineConfig,
    vacancy.scorecardConfig,
  );
  const updated = await tx.vacancy.update({
    where: { id: vacancy.id },
    data: {
      status: "OPEN",
      publishedAt: vacancy.publishedAt ?? context.completedAt,
    },
  });
  await writeAudit(tx, {
    ctx: context.actor,
    tenantId: context.tenantId,
    companyId: vacancy.companyId,
    action: "VACANCY_PUBLISHED",
    entityType: "Vacancy",
    entityId: vacancy.id,
    before: { status: vacancy.status },
    after: {
      status: updated.status,
      publishedAt: updated.publishedAt
        ? updated.publishedAt.toISOString()
        : null,
      workflowInstanceId: context.instance.id,
    },
    reason: "workflow_completion",
  });
}
