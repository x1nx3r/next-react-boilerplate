import { Prisma } from "@/generated/prisma/client";
import { writeAudit } from "@/lib/audit/write";
import { enqueueEvent } from "@/lib/platform/outbox";
import { domainError } from "@/lib/platform/errors";
import { roundHalfUp } from "@/lib/payroll/calc/money";
import { payrollModuleError } from "@/lib/payroll/errors";
import { generateAdjustmentDocument } from "@/lib/payroll/payslips";
import type { CompletionHandlerContext } from "@/lib/workflow/completion";
export async function applyPayrollAdjustmentCompletion(
  tx: Prisma.TransactionClient,
  context: CompletionHandlerContext,
): Promise<void> {
  const payload = (context.payload ?? {}) as Record<string, unknown>;
  const adjustmentId =
    context.instance.entityId ||
    (typeof payload.adjustmentId === "string" ? payload.adjustmentId : "");
  if (!adjustmentId) {
    throw domainError("VALIDATION_FAILED", {
      adjustmentId: "must_not_be_empty",
    });
  }
  const adjustment = await tx.payrollAdjustment.findUnique({
    where: { id: adjustmentId },
  });
  if (!adjustment) throw domainError("NOT_FOUND");
  if (adjustment.tenantId !== context.tenantId) {
    throw domainError("TENANT_SCOPE_VIOLATION");
  }
  if (adjustment.status === "APPLIED") return;
  if (
    adjustment.status !== "PENDING_APPROVAL" &&
    adjustment.status !== "APPROVED"
  ) {
    throw domainError("CONFLICT_STATE", {
      adjustmentId: "invalid_status",
    });
  }
  const run = await tx.payrollRun.findUnique({
    where: { id: adjustment.runId },
    include: {
      period: {
        include: {
          company: {
            select: {
              id: true,
              tenantId: true,
              currency: true,
              name: true,
            },
          },
        },
      },
    },
  });
  if (!run) throw domainError("NOT_FOUND");
  if (run.tenantId !== context.tenantId) {
    throw domainError("TENANT_SCOPE_VIOLATION");
  }
  if (run.status !== "FINALIZED" && run.status !== "PAID") {
    throw domainError("CONFLICT_STATE", {
      runId: "run_not_finalized",
    });
  }
  const original = await tx.payslip.findUnique({
    where: {
      runId_employeeId: {
        runId: run.id,
        employeeId: adjustment.employeeId,
      },
    },
  });
  if (!original) {
    throw domainError("CONFLICT_STATE", {
      payslip: "missing",
    });
  }
  const employee = await tx.employee.findUnique({
    where: { id: adjustment.employeeId },
    select: {
      id: true,
      employeeCode: true,
      person: { select: { legalName: true } },
    },
  });
  if (!employee) throw domainError("NOT_FOUND");
  const amount = roundHalfUp(new Prisma.Decimal(adjustment.amount), 2);
  if (amount.lessThanOrEqualTo(0)) {
    throw payrollModuleError(
      "VALIDATION_FAILED",
      422,
      { amount: "validation.must_be_positive" },
      "Adjustment amount must be positive.",
    );
  }
  const bumped = await tx.payrollRun.updateMany({
    where: {
      id: run.id,
      tenantId: context.tenantId,
      status: { in: ["FINALIZED", "PAID"] },
      version: run.version,
    },
    data: { version: { increment: 1 } },
  });
  if (bumped.count !== 1) {
    throw domainError("CONFLICT_STATE", {
      expectedVersion: "stale_version",
    });
  }
  const originalItems = await tx.payrollItem.findMany({
    where: {
      tenantId: context.tenantId,
      runId: run.id,
      employeeId: adjustment.employeeId,
    },
    orderBy: [{ createdAt: "asc" }, { id: "asc" }],
    select: { componentCode: true, type: true, amount: true },
  });
  const baseItems = originalItems.filter(
    (item) => !item.componentCode.startsWith("ADJUSTMENT_"),
  );
  const originalEarnings = baseItems
    .filter((item) => item.type === "EARNING")
    .map((item) => ({
      componentCode: item.componentCode,
      amount: item.amount.toFixed(2),
    }));
  const originalDeductions = baseItems
    .filter((item) => item.type === "DEDUCTION")
    .map((item) => ({
      componentCode: item.componentCode,
      amount: item.amount.toFixed(2),
    }));
  const documentId = await generateAdjustmentDocument(tx, {
    tenantId: context.tenantId,
    companyId: run.companyId,
    employeeId: adjustment.employeeId,
    runId: run.id,
    periodMonth: run.period.periodMonth,
    payslipNumber: original.payslipNumber,
    companyName: run.period.company.name,
    currency: run.period.company.currency,
    employeeName: employee.person.legalName,
    employeeCode: employee.employeeCode,
    original: {
      gross: original.gross,
      net: original.net,
      deductions: original.deductions,
    },
    originalEarnings,
    originalDeductions,
    adjustmentType: adjustment.adjustmentType,
    amount,
    reason: adjustment.reason,
    uploadedBy: context.actor.userId,
  });
  const componentCode = `ADJUSTMENT_${adjustment.adjustmentType}`;
  await tx.payrollItem.create({
    data: {
      tenantId: context.tenantId,
      runId: run.id,
      employeeId: adjustment.employeeId,
      componentId: null,
      componentCode,
      type: adjustment.adjustmentType,
      amount,
      taxable: false,
      prorationFlag: false,
      trace: {
        formula: "post-final adjustment",
        inputs: {
          adjustmentId: adjustment.id,
          runId: run.id,
          adjustmentType: adjustment.adjustmentType,
          reason: adjustment.reason,
          workflowInstanceId: context.instance.id,
          requestedBy: adjustment.requestedBy,
          originalPayslipId: original.id,
        },
        result: amount.toFixed(2),
      },
      status: "FROZEN",
    },
  });
  const appliedAt = context.completedAt ?? new Date();
  await tx.payrollAdjustment.update({
    where: { id: adjustment.id },
    data: {
      status: "APPLIED",
      appliedAt,
      documentId,
    },
  });
  await writeAudit(tx, {
    ctx: context.actor,
    companyId: run.companyId,
    action: "ADJUSTMENT_APPLIED",
    entityType: "PayrollAdjustment",
    entityId: adjustment.id,
    before: { status: adjustment.status },
    after: {
      status: "APPLIED",
      runId: run.id,
      employeeId: adjustment.employeeId,
      adjustmentType: adjustment.adjustmentType,
      amount: amount.toFixed(2),
      reason: adjustment.reason,
      documentId,
      workflowInstanceId: context.instance.id,
      originalPayslipId: original.id,
    },
    sensitive: true,
  });
  await enqueueEvent(tx, {
    tenantId: context.tenantId,
    eventType: "payroll.adjustment.applied",
    aggregateType: "PayrollAdjustment",
    aggregateId: adjustment.id,
    payload: {
      adjustmentId: adjustment.id,
      runId: run.id,
      companyId: run.companyId,
      employeeId: adjustment.employeeId,
      adjustmentType: adjustment.adjustmentType,
      amount: amount.toFixed(2),
      status: "APPLIED",
    },
  });
}
export type PayrollAdjustmentWorkflowOutcome = "REJECTED" | "CANCELLED";

/**
 * Syncs a terminal workflow outcome back to the adjustment. Rejection frees
 * the run+employee slot because REJECTED is not an open adjustment.
 */
export async function syncPayrollAdjustmentWorkflowOutcome(
  tx: Prisma.TransactionClient,
  input: {
    instance: {
      id: string;
      type: string;
      entityId: string;
      tenantId: string;
      companyId: string | null;
      payload: Prisma.JsonValue | null;
    };
    actor: {
      userId: string;
      tenantId: string;
      companyId?: string | null;
      companyIds?: string[];
      permissions?: ReadonlySet<string> | Set<string>;
      scopes?: unknown;
      impersonation?: unknown;
      requestId?: string;
    };
    outcome: PayrollAdjustmentWorkflowOutcome;
    reason?: string | null;
  },
): Promise<void> {
  if (input.instance.type !== "PAYROLL_ADJUSTMENT") return;
  const payload = (input.instance.payload ?? {}) as Record<string, unknown>;
  const adjustmentId =
    input.instance.entityId ||
    (typeof payload.adjustmentId === "string" ? payload.adjustmentId : "");
  if (!adjustmentId) return;
  const adjustment = await tx.payrollAdjustment.findUnique({
    where: { id: adjustmentId },
  });
  if (!adjustment) return;
  if (adjustment.tenantId !== input.instance.tenantId) return;
  if (
    adjustment.status !== "PENDING_APPROVAL" &&
    adjustment.status !== "APPROVED"
  ) {
    return;
  }
  const nextStatus = "REJECTED" as const;
  const updated = await tx.payrollAdjustment.update({
    where: { id: adjustment.id },
    data: { status: nextStatus },
  });
  await writeAudit(tx, {
    ctx: {
      tenantId: input.instance.tenantId,
      userId: input.actor.userId,
      companyId: input.actor.companyId ?? input.instance.companyId,
      companyIds: input.actor.companyIds ?? [],
      permissions: input.actor.permissions ?? new Set<string>(),
      scopes: input.actor.scopes ?? null,
      impersonation: input.actor.impersonation ?? null,
      requestId: input.actor.requestId ?? "",
    },
    companyId: input.instance.companyId,
    action: "ADJUSTMENT_REJECTED",
    entityType: "PayrollAdjustment",
    entityId: adjustment.id,
    before: { status: adjustment.status },
    after: {
      status: updated.status,
      runId: adjustment.runId,
      employeeId: adjustment.employeeId,
      workflowInstanceId: input.instance.id,
      outcome: input.outcome,
    },
    reason: input.reason ?? null,
    sensitive: true,
  });
}
