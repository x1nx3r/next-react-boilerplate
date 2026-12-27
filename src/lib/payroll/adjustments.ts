import { Prisma } from "@/generated/prisma/client";
import type { PayrollAdjustment } from "@/generated/prisma/client";
import { writeAudit } from "@/lib/audit/write";
import type { ActorContext } from "@/lib/identity/actor-core";
import { requirePermission } from "@/lib/identity/authorize";
import { getPlatformPrisma } from "@/lib/platform/db";
import { domainError } from "@/lib/platform/errors";
import {
  assertCompanyAccess,
  assertPayrollWritable,
  canViewSalary,
  companyWideIds,
} from "@/lib/payroll/access";
import { decodeIdCursor, encodeIdCursor } from "@/lib/payroll/cursor";
import { payrollModuleError } from "@/lib/payroll/errors";
import { runPayrollMutation } from "@/lib/payroll/mutation";
import { loadRunForActor } from "@/lib/payroll/runs";
import {
  createAdjustmentSchema,
  parsePayrollInput,
  type CreateAdjustmentInput,
} from "@/lib/payroll/schemas";
import { startWorkflow } from "@/lib/workflow/engine";
const DEFAULT_LIMIT = 20;
const MAX_LIMIT = 100;
const ADJUSTMENT_STATUSES = [
  "PENDING_APPROVAL",
  "APPROVED",
  "REJECTED",
  "APPLIED",
];
export async function createAdjustment(
  actor: ActorContext,
  runId: string,
  input: CreateAdjustmentInput,
  options?:
    | Prisma.TransactionClient
    | {
        tx?: Prisma.TransactionClient;
        idempotencyKey?: string;
        scopeKey?: string;
      },
) {
  requirePermission(actor, "hris.payroll.adjust", {
    tenantId: actor.tenantId,
  });
  assertPayrollWritable(actor);
  const parsed = parsePayrollInput(createAdjustmentSchema, input ?? {});
  const amount = new Prisma.Decimal(parsed.amount).toDecimalPlaces(
    2,
    Prisma.Decimal.ROUND_HALF_UP,
  );
  if (amount.lessThanOrEqualTo(0)) {
    throw domainError("VALIDATION_FAILED", {
      amount: "validation.must_be_positive",
    });
  }
  const reason = parsed.reason.trim();
  const execute = async (
    db: Prisma.TransactionClient,
  ): Promise<{
    status: number;
    body: { adjustment: PayrollAdjustment; workflow: unknown };
  }> => {
    const run = await loadRunForActor(db, actor, runId);
    if (run.status !== "FINALIZED" && run.status !== "PAID") {
      throw domainError(
        "CONFLICT_STATE",
        { runId: "run_not_finalized" },
        "Adjustments require a FINALIZED or PAID payroll run.",
      );
    }
    if (run.version !== parsed.expectedVersion) {
      throw domainError(
        "CONFLICT_STATE",
        { expectedVersion: "stale_version" },
        "Payroll run was modified by another request.",
      );
    }
    const snapshot = await db.populationSnapshot.findFirst({
      where: {
        tenantId: actor.tenantId,
        runId: run.id,
        employeeId: parsed.employeeId,
      },
      select: { id: true },
    });
    if (!snapshot) {
      throw domainError("VALIDATION_FAILED", {
        employeeId: "not_in_run",
      });
    }
    if (parsed.documentId) {
      const document = await db.document.findFirst({
        where: { id: parsed.documentId, tenantId: actor.tenantId },
        select: { id: true },
      });
      if (!document) {
        throw domainError("VALIDATION_FAILED", {
          documentId: "not_found",
        });
      }
    }
    const existing = await db.payrollAdjustment.findFirst({
      where: {
        tenantId: actor.tenantId,
        runId: run.id,
        employeeId: parsed.employeeId,
        status: { in: ["PENDING_APPROVAL", "APPROVED"] },
      },
      select: { id: true },
    });
    if (existing) {
      throw payrollModuleError(
        "ADJUSTMENT_ALREADY_EXISTS",
        409,
        { employeeId: "already_exists" },
        "An open adjustment already exists for this run and employee.",
      );
    }
    const bumped = await db.payrollRun.updateMany({
      where: {
        id: run.id,
        tenantId: actor.tenantId,
        status: { in: ["FINALIZED", "PAID"] },
        version: parsed.expectedVersion,
      },
      data: { version: { increment: 1 } },
    });
    if (bumped.count !== 1) {
      throw domainError("CONFLICT_STATE", {
        expectedVersion: "stale_version",
      });
    }
    const adjustment = await db.payrollAdjustment.create({
      data: {
        tenantId: actor.tenantId,
        runId: run.id,
        employeeId: parsed.employeeId,
        adjustmentType: parsed.adjustmentType,
        amount,
        reason,
        documentId: parsed.documentId ?? null,
        status: "PENDING_APPROVAL",
        requestedBy: actor.userId,
      },
    });
    const workflow = await startWorkflow(
      actor,
      {
        type: "PAYROLL_ADJUSTMENT",
        entityType: "PayrollAdjustment",
        entityId: adjustment.id,
        companyId: run.companyId,
        payload: {
          adjustmentId: adjustment.id,
          runId: run.id,
          employeeId: adjustment.employeeId,
          adjustmentType: adjustment.adjustmentType,
          amount: amount.toFixed(2),
          reason,
        },
      },
      { tx: db },
    );
    const updated = await db.payrollAdjustment.update({
      where: { id: adjustment.id },
      data: { workflowInstanceId: workflow.id },
    });
    await writeAudit(db, {
      ctx: actor,
      companyId: run.companyId,
      action: "ADJUSTMENT_CREATED",
      entityType: "PayrollAdjustment",
      entityId: adjustment.id,
      after: {
        runId: run.id,
        employeeId: adjustment.employeeId,
        adjustmentType: adjustment.adjustmentType,
        amount: amount.toFixed(2),
        reason,
        status: updated.status,
        workflowInstanceId: workflow.id,
      },
      sensitive: true,
    });
    return {
      status: 201,
      body: { adjustment: updated, workflow },
    };
  };
  return runPayrollMutation(
    actor,
    `POST /api/v1/payroll/runs/${runId}/adjustments`,
    {
      runId,
      employeeId: parsed.employeeId,
      adjustmentType: parsed.adjustmentType,
      amount: amount.toFixed(2),
      reason,
      documentId: parsed.documentId ?? null,
      expectedVersion: parsed.expectedVersion,
    },
    options,
    execute,
  );
}
export async function listAdjustments(
  actor: ActorContext,
  filter: {
    runId?: string;
    employeeId?: string;
    companyId?: string | null;
    status?: string;
    limit?: number;
    cursor?: string;
  } = {},
  tx?: Prisma.TransactionClient,
) {
  requirePermission(actor, "hris.payroll.adjustment.read", {
    tenantId: actor.tenantId,
  });
  const db = tx ?? getPlatformPrisma();
  let companyIds = companyWideIds(actor);
  if (filter.companyId) {
    const company = await assertCompanyAccess(db, actor, filter.companyId);
    companyIds = [company.id];
  }
  if (filter.runId) {
    const run = await loadRunForActor(db, actor, filter.runId);
    companyIds = [run.companyId];
  }
  const where: Prisma.PayrollAdjustmentWhereInput = {
    tenantId: actor.tenantId,
    run: { companyId: { in: companyIds } },
  };
  if (filter.runId) where.runId = filter.runId;
  if (filter.employeeId) where.employeeId = filter.employeeId;
  if (filter.status) {
    if (!ADJUSTMENT_STATUSES.includes(filter.status)) {
      throw domainError("VALIDATION_FAILED", {
        status: "validation.invalid_status",
      });
    }
    where.status =
      filter.status as Prisma.PayrollAdjustmentWhereInput["status"];
  }
  const rawLimit = Number(filter.limit ?? DEFAULT_LIMIT);
  const limit = Number.isFinite(rawLimit)
    ? Math.min(Math.max(Math.trunc(rawLimit), 1), MAX_LIMIT)
    : DEFAULT_LIMIT;
  const cursorId = filter.cursor ? decodeIdCursor(filter.cursor) : null;
  const rows = await db.payrollAdjustment.findMany({
    where,
    orderBy: [{ createdAt: "desc" }, { id: "desc" }],
    take: limit + 1,
    ...(cursorId ? { cursor: { id: cursorId }, skip: 1 } : {}),
  });
  const hasMore = rows.length > limit;
  const page = hasMore ? rows.slice(0, limit) : rows;
  const canSeeAmounts = canViewSalary(actor);
  return {
    data: page.map((row) =>
      canSeeAmounts
        ? row
        : {
            ...row,
            amount: null,
            maskedFields: ["amount"],
          },
    ),
    nextCursor:
      hasMore && page.length > 0
        ? encodeIdCursor(page[page.length - 1].id)
        : null,
  };
}
