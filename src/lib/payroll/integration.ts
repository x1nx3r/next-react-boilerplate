import type { Prisma } from "@/generated/prisma/client";
import { writeAudit } from "@/lib/audit/write";
import type { ActorContext } from "@/lib/identity/actor-core";
import { requirePermission } from "@/lib/identity/authorize";
import { getConfig } from "@/lib/platform/config";
import { getPlatformPrisma } from "@/lib/platform/db";
import { domainError } from "@/lib/platform/errors";
import {
  assertCompanyAccess,
  assertPayrollWritable,
  companyWideIds,
} from "@/lib/payroll/access";
import { getPayrollProviderName } from "@/lib/payroll/provider";

const RECENT_LIMIT = 25;

/**
 * Payroll integration status (hris.payroll.integration.manage): reports the
 * configured payroll provider, payment enablement and payment-attempt counts
 * inside the actor's company-wide payroll scope.
 */
export async function getPayrollIntegrationStatus(
  actor: ActorContext,
  filter: { companyId?: string | null } = {},
  tx?: Prisma.TransactionClient,
) {
  requirePermission(actor, "hris.payroll.integration.manage", {
    tenantId: actor.tenantId,
    companyId: filter.companyId ?? null,
  });
  const db = tx ?? getPlatformPrisma();
  let companyIds = companyWideIds(actor);
  if (filter.companyId) {
    const company = await assertCompanyAccess(db, actor, filter.companyId);
    companyIds = [company.id];
  }
  const paymentEnabled = await getConfig<boolean>(
    actor.tenantId,
    companyIds.length === 1 ? companyIds[0] : null,
    "PAYROLL",
    "payment_enabled",
    db,
  );
  const where: Prisma.PaymentAttemptWhereInput = {
    tenantId: actor.tenantId,
    ...(companyIds.length > 0
      ? { run: { companyId: { in: companyIds } } }
      : { id: { in: [] } }),
  };
  const [grouped, recent] = await Promise.all([
    db.paymentAttempt.groupBy({
      by: ["status"],
      where,
      _count: { _all: true },
    }),
    db.paymentAttempt.findMany({
      where: {
        ...where,
        status: { in: ["FAILED", "RETURNED"] },
      },
      orderBy: [{ createdAt: "desc" }, { id: "desc" }],
      take: RECENT_LIMIT,
      select: {
        id: true,
        runId: true,
        amount: true,
        reference: true,
        status: true,
        createdAt: true,
        run: { select: { companyId: true, status: true } },
      },
    }),
  ]);
  const counts = {
    pending: 0,
    succeeded: 0,
    failed: 0,
    returned: 0,
  };
  for (const row of grouped) {
    const key = row.status.toLowerCase() as keyof typeof counts;
    if (key in counts) counts[key] = row._count._all;
  }
  return {
    provider: getPayrollProviderName(),
    paymentEnabled: paymentEnabled === true,
    companyIds,
    counts,
    recentFailures: recent.map((attempt) => ({
      id: attempt.id,
      runId: attempt.runId,
      companyId: attempt.run.companyId,
      runStatus: attempt.run.status,
      amount: attempt.amount.toFixed(2),
      reference: attempt.reference,
      status: attempt.status,
      createdAt: attempt.createdAt.toISOString(),
    })),
  };
}

/**
 * Requeues a FAILED/RETURNED payment attempt for the configured provider.
 * The local provider has no external transport, so retry resets the attempt
 * to PENDING and records a sensitive audit row; recording payout remains via
 * POST /api/v1/payroll/runs/{runId}/paid.
 */
export async function retryPayrollPaymentAttempt(
  actor: ActorContext,
  input: { paymentAttemptId: string; reason?: string | null },
  tx?: Prisma.TransactionClient,
) {
  requirePermission(actor, "hris.payroll.integration.manage", {
    tenantId: actor.tenantId,
  });
  assertPayrollWritable(actor);
  const paymentAttemptId =
    typeof input.paymentAttemptId === "string"
      ? input.paymentAttemptId.trim()
      : "";
  if (!paymentAttemptId) {
    throw domainError("VALIDATION_FAILED", {
      paymentAttemptId: "must_not_be_empty",
    });
  }
  const reason =
    typeof input.reason === "string" && input.reason.trim().length > 0
      ? input.reason.trim()
      : null;
  const run = async (db: Prisma.TransactionClient) => {
    const attempt = await db.paymentAttempt.findUnique({
      where: { id: paymentAttemptId },
      include: {
        run: { select: { id: true, tenantId: true, companyId: true } },
      },
    });
    if (!attempt) throw domainError("NOT_FOUND");
    if (
      attempt.tenantId !== actor.tenantId ||
      attempt.run.tenantId !== actor.tenantId
    ) {
      throw domainError("TENANT_SCOPE_VIOLATION");
    }
    if (!companyWideIds(actor).includes(attempt.run.companyId)) {
      throw domainError("FORBIDDEN_SCOPE");
    }
    if (attempt.status !== "FAILED" && attempt.status !== "RETURNED") {
      throw domainError("CONFLICT_STATE", {
        paymentAttemptId: "not_failed_or_returned",
      });
    }
    const updated = await db.paymentAttempt.update({
      where: { id: attempt.id },
      data: { status: "PENDING" },
    });
    await writeAudit(db, {
      ctx: actor,
      tenantId: actor.tenantId,
      companyId: attempt.run.companyId,
      action: "PAYROLL_INTEGRATION_RETRY",
      entityType: "PaymentAttempt",
      entityId: attempt.id,
      before: {
        status: attempt.status,
        runId: attempt.runId,
        amount: attempt.amount.toFixed(2),
        reference: attempt.reference,
      },
      after: {
        status: updated.status,
        runId: attempt.runId,
        provider: getPayrollProviderName(),
      },
      reason,
      sensitive: true,
    });
    return updated;
  };
  return tx ? run(tx) : getPlatformPrisma().$transaction(run);
}
