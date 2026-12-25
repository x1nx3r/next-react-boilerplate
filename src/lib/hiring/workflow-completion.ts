import type { Prisma } from "@/generated/prisma/client";
import { writeAudit } from "@/lib/audit/write";
import { domainError } from "@/lib/platform/errors";
import { requirePermission } from "@/lib/identity/authorize";
import { assertActorWritable, requireActorIdentity } from "@/lib/hiring/access";
import { assertPublishableVacancyConfig } from "@/lib/hiring/state";
import type { CompletionHandlerContext } from "@/lib/workflow/completion";

/**
 * Workflow completion projection for VACANCY_PUBLISH: publishes the vacancy
 * linked by the workflow instance (`instance.entityId`), never a payload-
 * supplied id. Direct callers enforce the same actor/permission/company-scope
 * checks as the publish command and fail closed on cross-company or
 * cross-tenant links; the trusted internal retry job skips only the human
 * permission check while still enforcing tenant/company scope. Idempotent
 * when the linked vacancy is already OPEN.
 */
export async function applyVacancyPublishFromCompletion(
  tx: Prisma.TransactionClient,
  context: CompletionHandlerContext,
): Promise<void> {
  requireActorIdentity(context.actor);
  assertActorWritable(context.actor);
  const entityType =
    typeof context.instance.entityType === "string"
      ? context.instance.entityType.trim().toLowerCase()
      : "";
  if (entityType !== "vacancy") {
    throw domainError("CONFLICT_STATE", {
      entityType: "must_be_vacancy",
    });
  }
  const vacancyId =
    typeof context.instance.entityId === "string"
      ? context.instance.entityId.trim()
      : "";
  if (!vacancyId) {
    throw domainError("VALIDATION_FAILED", {
      vacancyId: "must_not_be_empty",
    });
  }
  const vacancy = await tx.vacancy.findUnique({
    where: { id: vacancyId },
  });
  if (!vacancy) throw domainError("NOT_FOUND");
  if (vacancy.tenantId !== context.tenantId) {
    throw domainError("TENANT_SCOPE_VIOLATION", {
      vacancyId: "not_in_tenant",
    });
  }
  if (!context.companyId) {
    throw domainError("FORBIDDEN_SCOPE", {
      companyId: "workflow_company_required",
    });
  }
  if (vacancy.companyId !== context.companyId) {
    throw domainError("FORBIDDEN_SCOPE", {
      companyId: "workflow_company_mismatch",
    });
  }
  if (!context.trustedSystem) {
    requirePermission(context.actor, "hris.hiring.vacancy.edit", {
      tenantId: vacancy.tenantId,
      companyId: vacancy.companyId,
    });
  }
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
  const publishedAt = vacancy.publishedAt ?? context.completedAt;
  const updateResult = await tx.vacancy.updateMany({
    where: {
      id: vacancy.id,
      tenantId: context.tenantId,
      companyId: vacancy.companyId,
      status: { in: ["DRAFT", "ON_HOLD"] },
    },
    data: { status: "OPEN", publishedAt },
  });
  if (updateResult.count === 0) {
    throw domainError("CONFLICT_STATE", {
      status: "vacancy_not_publishable",
    });
  }
  await writeAudit(tx, {
    ctx: context.actor,
    tenantId: context.tenantId,
    companyId: vacancy.companyId,
    action: "VACANCY_PUBLISHED",
    entityType: "Vacancy",
    entityId: vacancy.id,
    before: { status: vacancy.status },
    after: {
      status: "OPEN",
      publishedAt: publishedAt.toISOString(),
      workflowInstanceId: context.instance.id,
    },
    reason: "workflow_completion",
  });
}
