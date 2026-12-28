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
  compensationFormSchema,
  payoutFormSchema,
  runActionFormSchema,
  salaryComponentFormSchema,
  setSalaryComponentStatusFormSchema,
  updateSalaryComponentFormSchema,
  verifyRunFormSchema,
} from "@/components/payroll/schemas";
import { resolvePayrollActionError } from "@/components/payroll/helpers";
import { payrollSettingsFormSchema } from "@/components/payroll/settings";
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
import {
  updateSalaryComponent,
  upsertSalaryComponent,
} from "./salary-components";
import { createCompensation } from "./compensations";
import { savePayrollSettings } from "./settings";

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

function salaryComponentPayload(values: {
  name: string;
  type: "EARNING" | "DEDUCTION" | "EMPLOYER_COST";
  taxable: boolean;
  defaultAmount: string;
  bpjsCategory: "NONE" | "KESEHATAN" | "JHT" | "JP";
  pph21Flag: boolean;
}) {
  return {
    name: values.name,
    type: values.type,
    taxable: values.taxable,
    defaultAmount:
      values.defaultAmount.trim() === "" ? null : values.defaultAmount.trim(),
    bpjsCategory:
      values.type === "EARNING" || values.bpjsCategory === "NONE"
        ? null
        : values.bpjsCategory,
    pph21Flag: values.type === "DEDUCTION" ? values.pph21Flag : false,
  };
}

export const createSalaryComponentAction = permissionActionClient(
  "hris.payroll.component.manage",
)
  .inputSchema(salaryComponentFormSchema)
  .action(async ({ parsedInput, ctx }) => {
    const { clientRequestId, code, ...values } = parsedInput;
    try {
      await upsertSalaryComponent(
        ctx.actor,
        {
          code,
          ...salaryComponentPayload(values),
        },
        {
          idempotencyKey: clientRequestId,
          scopeKey: "POST /api/v1/payroll/salary-components",
        },
      );
    } catch (error) {
      rethrowPayrollActionError(error);
    }
    revalidatePath("/payroll/components");
    return { ok: true };
  });

export const updateSalaryComponentAction = permissionActionClient(
  "hris.payroll.component.manage",
)
  .inputSchema(updateSalaryComponentFormSchema)
  .action(async ({ parsedInput, ctx }) => {
    const { clientRequestId, componentId, ...values } = parsedInput;
    try {
      await updateSalaryComponent(
        ctx.actor,
        componentId,
        salaryComponentPayload(values),
        {
          idempotencyKey: clientRequestId,
          scopeKey: `PATCH /api/v1/payroll/salary-components/${componentId}`,
        },
      );
    } catch (error) {
      rethrowPayrollActionError(error);
    }
    revalidatePath("/payroll/components");
    return { ok: true };
  });

export const setSalaryComponentStatusAction = permissionActionClient(
  "hris.payroll.component.manage",
)
  .inputSchema(setSalaryComponentStatusFormSchema)
  .action(async ({ parsedInput, ctx }) => {
    try {
      await updateSalaryComponent(
        ctx.actor,
        parsedInput.componentId,
        { status: parsedInput.status },
        {
          idempotencyKey: parsedInput.clientRequestId,
          scopeKey: `PATCH /api/v1/payroll/salary-components/${parsedInput.componentId}`,
        },
      );
    } catch (error) {
      rethrowPayrollActionError(error);
    }
    revalidatePath("/payroll/components");
    return { ok: true };
  });

export const updatePayrollSettingsAction = permissionActionClient(
  "hris.config.manage",
)
  .inputSchema(payrollSettingsFormSchema)
  .action(async ({ parsedInput, ctx }) => {
    try {
      const result = await savePayrollSettings(ctx.actor, parsedInput);
      revalidatePath("/payroll/settings");
      return { ok: true, ...result };
    } catch (error) {
      rethrowPayrollActionError(error);
    }
  });

export const createCompensationAction = permissionActionClient(
  "hris.payroll.compensation.manage",
)
  .inputSchema(compensationFormSchema)
  .action(async ({ parsedInput, ctx }) => {
    const allowances = parsedInput.allowances.reduce<Record<string, string>>(
      (result, row) => {
        result[row.code.trim()] = row.amount.trim();
        return result;
      },
      {},
    );
    try {
      await createCompensation(
        ctx.actor,
        {
          employeeId: parsedInput.employeeId,
          effectiveDate: parsedInput.effectiveDate,
          baseSalary: parsedInput.baseSalary,
          allowances: Object.keys(allowances).length > 0 ? allowances : null,
        },
        {
          idempotencyKey: parsedInput.clientRequestId,
          scopeKey: "POST /api/v1/payroll/compensations",
        },
      );
    } catch (error) {
      rethrowPayrollActionError(error);
    }
    revalidatePath("/payroll/compensations");
    revalidatePath(`/people/${parsedInput.employeeId}`);
    return { ok: true };
  });
