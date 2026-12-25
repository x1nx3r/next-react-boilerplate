import { beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  services: {
    openPeriod: vi.fn(),
    closePeriod: vi.fn(),
    createRun: vi.fn(),
    calculateRun: vi.fn(),
    verifyRun: vi.fn(),
    approveRun: vi.fn(),
    financeSignOff: vi.fn(),
    finalizeRun: vi.fn(),
    recordPayout: vi.fn(),
    createAdjustment: vi.fn(),
  },
  revalidatePath: vi.fn(),
}));

vi.mock("next/cache", () => ({
  revalidatePath: mocks.revalidatePath,
}));
vi.mock("@/lib/safe-action", () => {
  class ActionError extends Error {
    constructor(public code: string) {
      super(code);
      this.name = "ActionError";
    }
  }
  return {
    ActionError,
    permissionActionClient: (permission: string) => ({
      inputSchema: (schema: { parse: (value: unknown) => unknown }) => ({
        action: (
          handler: (args: {
            parsedInput: unknown;
            ctx: { actor: unknown };
          }) => Promise<unknown>,
        ) => ({ permission, schema, handler }),
      }),
    }),
  };
});
vi.mock("@/lib/payroll/periods", () => ({
  openPeriod: mocks.services.openPeriod,
  closePeriod: mocks.services.closePeriod,
}));
vi.mock("@/lib/payroll/runs", () => ({
  createRun: mocks.services.createRun,
  calculateRun: mocks.services.calculateRun,
}));
vi.mock("@/lib/payroll/lifecycle", () => ({
  verifyRun: mocks.services.verifyRun,
  approveRun: mocks.services.approveRun,
  financeSignOff: mocks.services.financeSignOff,
  finalizeRun: mocks.services.finalizeRun,
  recordPayout: mocks.services.recordPayout,
}));
vi.mock("@/lib/payroll/adjustments", () => ({
  createAdjustment: mocks.services.createAdjustment,
}));

import { PermissionError } from "@/lib/identity/authorize";
import { DomainError } from "@/lib/platform/errors";
import {
  approveRunAction,
  calculateRunAction,
  closePeriodAction,
  createAdjustmentAction,
  createRunAction,
  finalizeRunAction,
  financeSignOffAction,
  openPeriodAction,
  recordPayoutAction,
  verifyRunAction,
} from "@/lib/payroll/ui-actions";

type CapturedAction = {
  permission: string;
  schema: { parse: (value: unknown) => unknown };
  handler: (args: {
    parsedInput: unknown;
    ctx: { actor: unknown };
  }) => Promise<unknown>;
};

const actor = { userId: "payroll-owner", tenantId: "tenant-1" };

async function runAction(action: unknown, input: unknown) {
  const captured = action as CapturedAction;
  const parsedInput = captured.schema.parse(input);
  return captured.handler({ parsedInput, ctx: { actor } });
}

beforeEach(() => {
  vi.clearAllMocks();
});

describe("payroll ui actions idempotency and options", () => {
  it("forwards period open/close through the services with idempotency keys", async () => {
    mocks.services.openPeriod.mockResolvedValue({
      status: 201,
      body: { period: { id: "period-1" } },
    });
    mocks.services.closePeriod.mockResolvedValue({
      status: 200,
      body: { period: { id: "period-1" }, populationCount: 7 },
    });
    const openResult = await runAction(openPeriodAction, {
      companyId: "company-1",
      periodMonth: "2026-12",
      cutOffDate: "2026-12-31",
      timezone: "Asia/Jakarta",
      clientRequestId: "req-open",
    });
    expect(openResult).toEqual({ ok: true });
    expect(mocks.services.openPeriod).toHaveBeenCalledWith(
      actor,
      {
        companyId: "company-1",
        periodMonth: "2026-12",
        cutOffDate: "2026-12-31",
        timezone: "Asia/Jakarta",
      },
      {
        idempotencyKey: "req-open",
        scopeKey: "POST /api/v1/payroll/periods",
      },
    );
    const closeResult = await runAction(closePeriodAction, {
      periodId: "period-1",
      clientRequestId: "req-close",
    });
    expect(closeResult).toEqual({ ok: true, populationCount: 7 });
    expect(mocks.services.closePeriod).toHaveBeenCalledWith(actor, "period-1", {
      idempotencyKey: "req-close",
      scopeKey: "POST /api/v1/payroll/periods/period-1/close",
    });
    expect(mocks.revalidatePath).toHaveBeenCalledWith("/payroll");
  });

  it("creates REGULAR and SPECIAL runs and calculates with run-scoped keys", async () => {
    mocks.services.createRun.mockResolvedValue({
      status: 201,
      body: { run: { id: "run-9" } },
    });
    const created = await runAction(createRunAction, {
      periodId: "period-1",
      runType: "SPECIAL",
      reason: "Bonus correction",
      clientRequestId: "req-run",
    });
    expect(created).toEqual({ ok: true, runId: "run-9" });
    expect(mocks.services.createRun).toHaveBeenCalledWith(
      actor,
      {
        periodId: "period-1",
        runType: "SPECIAL",
        reason: "Bonus correction",
      },
      {
        idempotencyKey: "req-run",
        scopeKey: "POST /api/v1/payroll/runs",
      },
    );
    await runAction(calculateRunAction, {
      runId: "run-9",
      clientRequestId: "req-calc",
    });
    expect(mocks.services.calculateRun).toHaveBeenCalledWith(actor, "run-9", {
      idempotencyKey: "req-calc",
      scopeKey: "POST /api/v1/payroll/runs/run-9/calculate",
    });
    expect(mocks.revalidatePath).toHaveBeenCalledWith("/payroll/runs/run-9");
  });

  it("forwards verify, approve, finance sign-off and finalize versions", async () => {
    mocks.services.verifyRun.mockResolvedValue({
      status: 200,
      body: { run: { id: "run-1" } },
    });
    mocks.services.approveRun.mockResolvedValue({
      status: 200,
      body: { run: { id: "run-1" } },
    });
    mocks.services.financeSignOff.mockResolvedValue({
      status: 200,
      body: { run: { id: "run-1" } },
    });
    mocks.services.finalizeRun.mockResolvedValue({
      status: 200,
      body: { run: { id: "run-1" }, payslips: [], payslipCount: 3 },
    });
    await runAction(verifyRunAction, {
      runId: "run-1",
      notes: "",
      expectedVersion: 3,
      clientRequestId: "req-verify",
    });
    expect(mocks.services.verifyRun).toHaveBeenCalledWith(
      actor,
      "run-1",
      { notes: null, expectedVersion: 3 },
      {
        idempotencyKey: "req-verify",
        scopeKey: "POST /api/v1/payroll/runs/run-1/verify",
      },
    );
    await runAction(approveRunAction, {
      runId: "run-1",
      expectedVersion: 4,
      clientRequestId: "req-approve",
    });
    expect(mocks.services.approveRun).toHaveBeenCalledWith(
      actor,
      "run-1",
      { expectedVersion: 4 },
      {
        idempotencyKey: "req-approve",
        scopeKey: "POST /api/v1/payroll/runs/run-1/approve",
      },
    );
    await runAction(financeSignOffAction, {
      runId: "run-1",
      expectedVersion: 5,
      clientRequestId: "req-finance",
    });
    expect(mocks.services.financeSignOff).toHaveBeenCalledWith(
      actor,
      "run-1",
      { expectedVersion: 5 },
      {
        idempotencyKey: "req-finance",
        scopeKey: "POST /api/v1/payroll/runs/run-1/finance-sign-off",
      },
    );
    const finalized = await runAction(finalizeRunAction, {
      runId: "run-1",
      expectedVersion: 4,
      clientRequestId: "req-final",
    });
    expect(finalized).toEqual({ ok: true, payslipCount: 3 });
    expect(mocks.services.finalizeRun).toHaveBeenCalledWith(
      actor,
      "run-1",
      { expectedVersion: 4 },
      {
        idempotencyKey: "req-final",
        scopeKey: "POST /api/v1/payroll/runs/run-1/finalize",
      },
    );
  });

  it("forwards payout and adjustment payloads with expected versions", async () => {
    mocks.services.recordPayout.mockResolvedValue({
      status: 200,
      body: { run: { id: "run-1" } },
    });
    mocks.services.createAdjustment.mockResolvedValue({
      status: 201,
      body: { adjustment: { id: "adj-1" } },
    });
    await runAction(recordPayoutAction, {
      runId: "run-1",
      paidAmount: "8300000.00",
      paymentRef: "TRX-1",
      attemptStatus: "SUCCEEDED",
      expectedVersion: 5,
      clientRequestId: "req-payout",
    });
    expect(mocks.services.recordPayout).toHaveBeenCalledWith(
      actor,
      "run-1",
      {
        paidAmount: "8300000.00",
        paymentRef: "TRX-1",
        attemptStatus: "SUCCEEDED",
        expectedVersion: 5,
      },
      {
        idempotencyKey: "req-payout",
        scopeKey: "POST /api/v1/payroll/runs/run-1/paid",
      },
    );
    const adjusted = await runAction(createAdjustmentAction, {
      runId: "run-1",
      employeeId: "emp-1",
      adjustmentType: "DEDUCTION",
      amount: "125000",
      reason: "Overpayment recovery",
      expectedVersion: 6,
      clientRequestId: "req-adjust",
    });
    expect(adjusted).toEqual({ ok: true, adjustmentId: "adj-1" });
    expect(mocks.services.createAdjustment).toHaveBeenCalledWith(
      actor,
      "run-1",
      {
        employeeId: "emp-1",
        adjustmentType: "DEDUCTION",
        amount: "125000",
        reason: "Overpayment recovery",
        expectedVersion: 6,
      },
      {
        idempotencyKey: "req-adjust",
        scopeKey: "POST /api/v1/payroll/runs/run-1/adjustments",
      },
    );
    expect(mocks.revalidatePath).toHaveBeenCalledWith("/payroll/adjustments");
  });

  it("rejects missing client request ids before calling services", async () => {
    await expect(
      runAction(approveRunAction, {
        runId: "run-1",
        expectedVersion: 1,
        clientRequestId: "",
      }),
    ).rejects.toThrow();
    expect(mocks.services.approveRun).not.toHaveBeenCalled();
  });
  it("rejects missing expectedVersion for verify, approve and finance sign-off", async () => {
    await expect(
      runAction(verifyRunAction, {
        runId: "run-1",
        notes: "",
        clientRequestId: "req-missing-version",
      }),
    ).rejects.toThrow();
    await expect(
      runAction(approveRunAction, {
        runId: "run-1",
        clientRequestId: "req-missing-version",
      }),
    ).rejects.toThrow();
    await expect(
      runAction(financeSignOffAction, {
        runId: "run-1",
        clientRequestId: "req-missing-version",
      }),
    ).rejects.toThrow();
    await expect(
      runAction(recordPayoutAction, {
        runId: "run-1",
        paidAmount: "8300000.00",
        paymentRef: "TRX-MISSING",
        clientRequestId: "req-missing-version",
      }),
    ).rejects.toThrow();
    expect(mocks.services.verifyRun).not.toHaveBeenCalled();
    expect(mocks.services.approveRun).not.toHaveBeenCalled();
    expect(mocks.services.financeSignOff).not.toHaveBeenCalled();
    expect(mocks.services.recordPayout).not.toHaveBeenCalled();
  });
});

describe("payroll ui action error mapping", () => {
  it("maps SoD, conflict, permission and unexpected failures", async () => {
    const cases: Array<{ error: unknown; code: string }> = [
      {
        error: new DomainError("SEPARATION_OF_DUTIES_VIOLATION"),
        code: "errors.SEPARATION_OF_DUTIES_VIOLATION",
      },
      {
        error: new DomainError("SELF_APPROVAL_FORBIDDEN"),
        code: "errors.SELF_APPROVAL_FORBIDDEN",
      },
      {
        error: new DomainError("CONFLICT_STATE"),
        code: "errors.CONFLICT_STATE",
      },
      {
        error: new DomainError("FINANCE_APPROVAL_REQUIRED"),
        code: "errors.FINANCE_APPROVAL_REQUIRED",
      },
      {
        error: new DomainError("AMOUNT_MISMATCH"),
        code: "errors.AMOUNT_MISMATCH",
      },
      {
        error: new DomainError("ADJUSTMENT_ALREADY_EXISTS"),
        code: "errors.ADJUSTMENT_ALREADY_EXISTS",
      },
      {
        error: new PermissionError("FORBIDDEN_SCOPE"),
        code: "errors.forbidden",
      },
      {
        error: new DomainError("TENANT_SCOPE_VIOLATION"),
        code: "errors.forbidden",
      },
      {
        error: new DomainError("UNAUTHORIZED"),
        code: "errors.unauthorized",
      },
      {
        error: new Error("boom"),
        code: "errors.unexpected",
      },
    ];
    for (const testCase of cases) {
      mocks.services.approveRun.mockRejectedValueOnce(testCase.error);
      await expect(
        runAction(approveRunAction, {
          runId: "run-1",
          expectedVersion: 1,
          clientRequestId: "req-error",
        }),
      ).rejects.toMatchObject({ code: testCase.code });
    }
  });
});
