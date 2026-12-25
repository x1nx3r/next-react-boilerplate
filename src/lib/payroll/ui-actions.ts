"use server";
import { revalidatePath } from "next/cache";
import {
  adjustmentFormSchema,
  approveRunFormSchema,
  closePeriodFormSchema,
  createRunFormSchema,
  finalizeRunFormSchema,
  financeSignOffFormSchema,
  openPeriodFormSchema,
  payoutFormSchema,
  runActionFormSchema,
  verifyRunFormSchema,
} from "@/components/payroll/schemas";
import { resolvePayrollActionError } from "@/components/payroll/helpers";
import { PermissionError } from "@/lib/identity/authorize";
import { DomainError } from "@/lib/platform/errors";
import {
  ActionError,
  actionKeyForDomainCode,
  permissionActionClient,
} from "@/lib/safe-action";
import { createAdjustment } from "./adjustments";
import {
  approveRun,
  finalizeRun,
  financeSignOff,
  recordPayout,
  verifyRun,
} from "./lifecycle";
import { closePeriod, openPeriod } from "./periods";
import { calculateRun, createRun } from "./runs";

function rethrowPayrollActionError(error: unknown): never {
  if (error instanceof PermissionError) {
    throw new ActionError("errors.forbidden");
  }
  if (error instanceof DomainError) {
    const mapped = resolvePayrollActionError(error.code);
    if (mapped !== "errors.unexpected") {
      throw new ActionError(mapped, error.fields);
    }
    throw new ActionError(actionKeyForDomainCode(error.code), error.fields);
  }
  throw new ActionError("errors.unexpected");
}

function revalidateRun(runId: string) {
  revalidatePath("/payroll");
  revalidatePath(`/payroll/runs/${runId}`);
  revalidatePath("/payroll/adjustments");
  revalidatePath("/payroll/payslips");
}

export const openPeriodAction = permissionActionClient(
  "hris.payroll.period.manage",
)
  .inputSchema(openPeriodFormSchema)
  .action(async ({ parsedInput, ctx }) => {
    try {
      await openPeriod(
        ctx.actor,
        {
          companyId: parsedInput.companyId,
          periodMonth: parsedInput.periodMonth,
          cutOffDate: parsedInput.cutOffDate || undefined,
          timezone: parsedInput.timezone || null,
        },
        {
          idempotencyKey: parsedInput.clientRequestId,
          scopeKey: "POST /api/v1/payroll/periods",
        },
      );
    } catch (error) {
      rethrowPayrollActionError(error);
    }
    revalidatePath("/payroll");
    return { ok: true };
  });

export const closePeriodAction = permissionActionClient(
  "hris.payroll.period.manage",
)
  .inputSchema(closePeriodFormSchema)
  .action(async ({ parsedInput, ctx }) => {
    let populationCount = 0;
    try {
      const result = await closePeriod(ctx.actor, parsedInput.periodId, {
        idempotencyKey: parsedInput.clientRequestId,
        scopeKey: `POST /api/v1/payroll/periods/${parsedInput.periodId}/close`,
      });
      populationCount = result.body.populationCount;
    } catch (error) {
      rethrowPayrollActionError(error);
    }
    revalidatePath("/payroll");
    return { ok: true, populationCount };
  });

export const createRunAction = permissionActionClient(
  "hris.payroll.run.execute",
)
  .inputSchema(createRunFormSchema)
  .action(async ({ parsedInput, ctx }) => {
    let runId = "";
    try {
      const result = await createRun(
        ctx.actor,
        {
          periodId: parsedInput.periodId,
          runType: parsedInput.runType,
          reason: parsedInput.runType === "SPECIAL" ? parsedInput.reason : null,
        },
        {
          idempotencyKey: parsedInput.clientRequestId,
          scopeKey: "POST /api/v1/payroll/runs",
        },
      );
      runId = result.body.run.id;
    } catch (error) {
      rethrowPayrollActionError(error);
    }
    revalidatePath("/payroll");
    return { ok: true, runId };
  });

export const calculateRunAction = permissionActionClient(
  "hris.payroll.run.execute",
)
  .inputSchema(runActionFormSchema)
  .action(async ({ parsedInput, ctx }) => {
    try {
      await calculateRun(ctx.actor, parsedInput.runId, {
        idempotencyKey: parsedInput.clientRequestId,
        scopeKey: `POST /api/v1/payroll/runs/${parsedInput.runId}/calculate`,
      });
    } catch (error) {
      rethrowPayrollActionError(error);
    }
    revalidateRun(parsedInput.runId);
    return { ok: true };
  });

export const verifyRunAction = permissionActionClient("hris.payroll.run.verify")
  .inputSchema(verifyRunFormSchema)
  .action(async ({ parsedInput, ctx }) => {
    try {
      await verifyRun(
        ctx.actor,
        parsedInput.runId,
        {
          notes: parsedInput.notes || null,
          expectedVersion: parsedInput.expectedVersion,
        },
        {
          idempotencyKey: parsedInput.clientRequestId,
          scopeKey: `POST /api/v1/payroll/runs/${parsedInput.runId}/verify`,
        },
      );
    } catch (error) {
      rethrowPayrollActionError(error);
    }
    revalidateRun(parsedInput.runId);
    return { ok: true };
  });

export const approveRunAction = permissionActionClient(
  "hris.payroll.run.approve",
)
  .inputSchema(approveRunFormSchema)
  .action(async ({ parsedInput, ctx }) => {
    try {
      await approveRun(
        ctx.actor,
        parsedInput.runId,
        { expectedVersion: parsedInput.expectedVersion },
        {
          idempotencyKey: parsedInput.clientRequestId,
          scopeKey: `POST /api/v1/payroll/runs/${parsedInput.runId}/approve`,
        },
      );
    } catch (error) {
      rethrowPayrollActionError(error);
    }
    revalidateRun(parsedInput.runId);
    return { ok: true };
  });

export const financeSignOffAction = permissionActionClient(
  "hris.payroll.finance.signoff",
)
  .inputSchema(financeSignOffFormSchema)
  .action(async ({ parsedInput, ctx }) => {
    try {
      await financeSignOff(
        ctx.actor,
        parsedInput.runId,
        { expectedVersion: parsedInput.expectedVersion },
        {
          idempotencyKey: parsedInput.clientRequestId,
          scopeKey: `POST /api/v1/payroll/runs/${parsedInput.runId}/finance-sign-off`,
        },
      );
    } catch (error) {
      rethrowPayrollActionError(error);
    }
    revalidateRun(parsedInput.runId);
    return { ok: true };
  });

export const finalizeRunAction = permissionActionClient("hris.payroll.finalize")
  .inputSchema(finalizeRunFormSchema)
  .action(async ({ parsedInput, ctx }) => {
    let payslipCount = 0;
    try {
      const result = await finalizeRun(
        ctx.actor,
        parsedInput.runId,
        { expectedVersion: parsedInput.expectedVersion },
        {
          idempotencyKey: parsedInput.clientRequestId,
          scopeKey: `POST /api/v1/payroll/runs/${parsedInput.runId}/finalize`,
        },
      );
      payslipCount = result.body.payslipCount;
    } catch (error) {
      rethrowPayrollActionError(error);
    }
    revalidateRun(parsedInput.runId);
    return { ok: true, payslipCount };
  });

export const recordPayoutAction = permissionActionClient("hris.payroll.paid")
  .inputSchema(payoutFormSchema)
  .action(async ({ parsedInput, ctx }) => {
    try {
      await recordPayout(
        ctx.actor,
        parsedInput.runId,
        {
          paidAmount: parsedInput.paidAmount,
          paymentRef: parsedInput.paymentRef,
          attemptStatus: parsedInput.attemptStatus,
          expectedVersion: parsedInput.expectedVersion,
        },
        {
          idempotencyKey: parsedInput.clientRequestId,
          scopeKey: `POST /api/v1/payroll/runs/${parsedInput.runId}/paid`,
        },
      );
    } catch (error) {
      rethrowPayrollActionError(error);
    }
    revalidateRun(parsedInput.runId);
    return { ok: true };
  });

export const createAdjustmentAction = permissionActionClient(
  "hris.payroll.adjust",
)
  .inputSchema(adjustmentFormSchema)
  .action(async ({ parsedInput, ctx }) => {
    let adjustmentId = "";
    try {
      const result = await createAdjustment(
        ctx.actor,
        parsedInput.runId,
        {
          employeeId: parsedInput.employeeId,
          adjustmentType: parsedInput.adjustmentType,
          amount: parsedInput.amount,
          reason: parsedInput.reason,
          expectedVersion: parsedInput.expectedVersion,
        },
        {
          idempotencyKey: parsedInput.clientRequestId,
          scopeKey: `POST /api/v1/payroll/runs/${parsedInput.runId}/adjustments`,
        },
      );
      adjustmentId = result.body.adjustment.id;
    } catch (error) {
      rethrowPayrollActionError(error);
    }
    revalidatePath("/payroll/adjustments");
    revalidateRun(parsedInput.runId);
    return { ok: true, adjustmentId };
  });
