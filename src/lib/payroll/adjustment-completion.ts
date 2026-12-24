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
