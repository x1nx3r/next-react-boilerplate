import { describe, expect, it } from "vitest";
import {
  MASKED_VALUE,
  currentPeriodMonth,
  formatMoney,
  formatPercentPoints,
  formatRunMoney,
  formatThreshold,
  parsePayrollRunTab,
  parsePayrollTab,
  parsePayslipDeductions,
  parseSalaryComponentStatusFilter,
  periodMonthLabel,
  resolvePayrollActionError,
  resolveRunStepAvailability,
  summarizeRunItems,
  translatePayrollFieldError,
} from "@/components/payroll/helpers";
import {
  adjustmentFormSchema,
  approveRunFormSchema,
  createRunFormSchema,
  financeSignOffFormSchema,
  openPeriodFormSchema,
  payoutFormSchema,
  salaryComponentFormSchema,
  verifyRunFormSchema,
} from "@/components/payroll/schemas";
import type { PayrollRunStepState } from "@/components/payroll/types";

const ADMIN_TIER = [
  "hris.payroll.period.read",
  "hris.payroll.run.read",
  "hris.payroll.run.execute",
  "hris.payroll.run.verify",
  "hris.payroll.adjustment.read",
  "hris.payroll.payslip.read",
  "hris.payroll.monthlyvalue.read",
  "hris.salary.view",
];
const OWNER_TIER = [
  ...ADMIN_TIER,
  "hris.payroll.run.approve",
  "hris.payroll.finalize",
  "hris.payroll.paid",
  "hris.payroll.adjust",
];
const FINANCE_TIER = [
  "hris.payroll.period.read",
  "hris.payroll.run.read",
  "hris.payroll.finance.signoff",
  "hris.payroll.paid",
  "hris.payroll.payslip.read",
  "hris.salary.view",
];

function makeRun(
  status: PayrollRunStepState["status"],
  overrides: Partial<PayrollRunStepState> = {},
): PayrollRunStepState {
  return {
    id: "run_1",
    status,
    version: 2,
    createdBy: "creator",
    verifiedBy: null,
    approvedBy: null,
    financeSignOffBy: null,
    financeSignOffAt: null,
    finalizedBy: null,
    ...overrides,
  };
}

describe("salary component form schema", () => {
  it("normalizes codes and validates amount formatting", () => {
    const valid = salaryComponentFormSchema.safeParse({
      code: " deduction_custom ",
      name: "Custom deduction",
      type: "DEDUCTION",
      taxable: false,
      defaultAmount: "125000.50",
      bpjsCategory: "NONE",
      pph21Flag: false,
      clientRequestId: "req-1",
    });
    expect(valid.success).toBe(true);
    if (valid.success) expect(valid.data.code).toBe("DEDUCTION_CUSTOM");
    const invalidCode = salaryComponentFormSchema.safeParse({
      code: "bad code!",
      name: "Custom deduction",
      type: "DEDUCTION",
      taxable: false,
      defaultAmount: "",
      bpjsCategory: "NONE",
      pph21Flag: false,
      clientRequestId: "req-2",
    });
    expect(invalidCode.success).toBe(false);
    const invalidAmount = salaryComponentFormSchema.safeParse({
      code: "DEDUCTION_OK",
      name: "Custom deduction",
      type: "DEDUCTION",
      taxable: false,
      defaultAmount: "12.345",
      bpjsCategory: "NONE",
      pph21Flag: false,
      clientRequestId: "req-3",
    });
    expect(invalidAmount.success).toBe(false);
  });
});

describe("payroll page tabs", () => {
  it("parses tab query values with safe defaults", () => {
    expect(parsePayrollTab("periods")).toBe("periods");
    expect(parsePayrollTab(["periods", "runs"])).toBe("periods");
    expect(parsePayrollTab("unknown")).toBe("runs");
    expect(parsePayrollRunTab("monthly")).toBe("monthly");
    expect(parsePayrollRunTab("adjustments")).toBe("adjustments");
    expect(parsePayrollRunTab("unknown")).toBe("review");
    expect(parseSalaryComponentStatusFilter("archived")).toBe("ARCHIVED");
    expect(parseSalaryComponentStatusFilter("all")).toBe("ALL");
    expect(parseSalaryComponentStatusFilter("unknown")).toBe("ACTIVE");
  });
});

describe("payroll run step availability", () => {
  it("lets a payroll admin calculate and verify without owner-only steps", () => {
    const draft = resolveRunStepAvailability({
      run: makeRun("DRAFT"),
      actorUserId: "admin",
      permissions: ADMIN_TIER,
    });
    expect(draft.calculate).toMatchObject({
      visible: true,
      enabled: true,
      blockedReason: null,
    });
    expect(draft.verify.visible).toBe(false);
    expect(draft.approve.visible).toBe(false);
    expect(draft.financeSignOff.visible).toBe(false);
    expect(draft.finalize.visible).toBe(false);
    expect(draft.recordPayout.visible).toBe(false);

    const review = resolveRunStepAvailability({
      run: makeRun("REVIEW"),
      actorUserId: "admin",
      permissions: ADMIN_TIER,
    });
    expect(review.verify).toMatchObject({
      visible: true,
      enabled: true,
      blockedReason: null,
    });
    expect(review.calculate.visible).toBe(false);
  });

  it("gates owner, finance and payout steps by token and run state", () => {
    const verified = resolveRunStepAvailability({
      run: makeRun("VERIFIED"),
      actorUserId: "owner",
      permissions: OWNER_TIER,
    });
    expect(verified.approve).toMatchObject({
      visible: true,
      enabled: true,
      blockedReason: null,
    });

    const approved = resolveRunStepAvailability({
      run: makeRun("APPROVED"),
      actorUserId: "finance",
      permissions: FINANCE_TIER,
    });
    expect(approved.financeSignOff).toMatchObject({
      visible: true,
      enabled: true,
      blockedReason: null,
    });
    expect(approved.finalize.visible).toBe(false);

    const signed = resolveRunStepAvailability({
      run: makeRun("APPROVED", {
        approvedBy: "approver",
        financeSignOffBy: "finance",
        financeSignOffAt: "2026-12-01T00:00:00.000Z",
      }),
      actorUserId: "owner",
      permissions: OWNER_TIER,
    });
    expect(signed.financeSignOff.visible).toBe(false);
    expect(signed.finalize).toMatchObject({
      visible: true,
      enabled: true,
      blockedReason: null,
    });

    const finalized = resolveRunStepAvailability({
      run: makeRun("FINALIZED"),
      actorUserId: "finance",
      permissions: FINANCE_TIER,
    });
    expect(finalized.recordPayout).toMatchObject({
      visible: true,
      enabled: true,
      blockedReason: null,
    });
    expect(finalized.finalize.visible).toBe(false);
  });

  it("denies every step to HRD, auditor, employee and manager roles", () => {
    const roles: Array<{ name: string; permissions: string[] }> = [
      {
        name: "HRD",
        permissions: [
          "hris.payroll.payslip.read",
          "hris.salary.view",
          "hris.payroll.monthlyvalue.read",
        ],
      },
      {
        name: "auditor",
        permissions: ["hris.payroll.payslip.read", "hris.audit.read"],
      },
      {
        name: "employee",
        permissions: ["hris.payroll.payslip.read", "hris.self.read"],
      },
      {
        name: "manager",
        permissions: [
          "hris.payroll.payslip.read",
          "hris.self.read",
          "hris.employee.read",
        ],
      },
    ];
    for (const role of roles) {
      for (const status of [
        "DRAFT",
        "REVIEW",
        "VERIFIED",
        "APPROVED",
        "FINALIZED",
      ] as const) {
        const availability = resolveRunStepAvailability({
          run: makeRun(status, {
            financeSignOffAt:
              status === "FINALIZED" ? "2026-12-01T00:00:00.000Z" : null,
          }),
          actorUserId: "actor",
          permissions: role.permissions,
        });
        for (const step of Object.values(availability)) {
          expect(step.visible, `${role.name} ${status} ${step.action}`).toBe(
            false,
          );
        }
      }
    }
  });

  it("blocks separation-of-duties and self-approval conflicts in the UI", () => {
    const verifierApproving = resolveRunStepAvailability({
      run: makeRun("VERIFIED", { verifiedBy: "owner" }),
      actorUserId: "owner",
      permissions: OWNER_TIER,
    });
    expect(verifierApproving.approve).toMatchObject({
      visible: true,
      enabled: false,
      blockedReason: "SEPARATION_OF_DUTIES_VIOLATION",
    });

    const creatorApproving = resolveRunStepAvailability({
      run: makeRun("VERIFIED", { createdBy: "owner" }),
      actorUserId: "owner",
      permissions: OWNER_TIER,
    });
    expect(creatorApproving.approve).toMatchObject({
      visible: true,
      enabled: false,
      blockedReason: "SELF_APPROVAL_FORBIDDEN",
    });

    const creatorFinance = resolveRunStepAvailability({
      run: makeRun("APPROVED", { createdBy: "finance" }),
      actorUserId: "finance",
      permissions: FINANCE_TIER,
    });
    expect(creatorFinance.financeSignOff).toMatchObject({
      visible: true,
      enabled: false,
      blockedReason: "SELF_APPROVAL_FORBIDDEN",
    });

    const approverFinalizing = resolveRunStepAvailability({
      run: makeRun("APPROVED", {
        approvedBy: "owner",
        financeSignOffBy: "finance",
        financeSignOffAt: "2026-12-01T00:00:00.000Z",
      }),
      actorUserId: "owner",
      permissions: OWNER_TIER,
    });
    expect(approverFinalizing.finalize).toMatchObject({
      visible: true,
      enabled: false,
      blockedReason: "SEPARATION_OF_DUTIES_VIOLATION",
    });
  });
});

describe("payroll display helpers and masking", () => {
  it("never returns partial totals when any item amount is masked", () => {
    const full = summarizeRunItems([
      { employeeId: "e1", type: "EARNING", amount: "8000000.00" },
      { employeeId: "e1", type: "EARNING", amount: "500000.00" },
      { employeeId: "e1", type: "DEDUCTION", amount: "200000.00" },
      { employeeId: "e1", type: "EMPLOYER_COST", amount: "800000.00" },
    ]);
    expect(full.get("e1")).toEqual({
      earnings: 8500000,
      deductions: 200000,
      employerCost: 800000,
      net: 8300000,
      masked: false,
    });
    const masked = summarizeRunItems([
      { employeeId: "e1", type: "EARNING", amount: "8000000.00" },
      { employeeId: "e1", type: "DEDUCTION", amount: null },
    ]);
    expect(masked.get("e1")).toEqual({
      earnings: null,
      deductions: null,
      employerCost: null,
      net: null,
      masked: true,
    });
  });

  it("formats money, percentages and masked values", () => {
    expect(formatMoney(null, "IDR", "id")).toBe(MASKED_VALUE);
    expect(formatMoney("8500000", "IDR", "id")).toContain("8.500.000");
    expect(formatRunMoney("8500000", "IDR", "id", false)).toBe(MASKED_VALUE);
    expect(formatRunMoney("8500000", "IDR", "id", true)).toContain("8.500.000");
    expect(formatRunMoney(null, "IDR", "id", false)).toBe("—");
    expect(formatPercentPoints(12.5, "en")).toBe("12.5%");
    expect(formatPercentPoints(null, "en")).toBe(MASKED_VALUE);
    expect(formatThreshold("0.1", "en")).toBe("10%");
    expect(formatThreshold("10", "en")).toBe("10%");
  });

  it("parses payslip deduction JSON safely", () => {
    expect(parsePayslipDeductions(null)).toBeNull();
    expect(parsePayslipDeductions("not-an-array")).toBeNull();
    expect(
      parsePayslipDeductions([
        { componentCode: "DEDUCTION_PPH21", amount: "125000.00" },
        { componentCode: 1, amount: "bad" },
        null,
      ]),
    ).toEqual([{ componentCode: "DEDUCTION_PPH21", amount: "125000.00" }]);
  });

  it("formats period months and derives the current month", () => {
    expect(currentPeriodMonth(new Date("2026-12-24T00:00:00.000Z"))).toBe(
      "2026-12",
    );
    expect(periodMonthLabel("2026-12", "en")).toContain("2026");
    expect(periodMonthLabel("not-a-month", "en")).toBe("not-a-month");
  });

  it("maps payroll error codes and field errors to translation keys", () => {
    expect(resolvePayrollActionError("FINANCE_APPROVAL_REQUIRED")).toBe(
      "errors.FINANCE_APPROVAL_REQUIRED",
    );
    expect(resolvePayrollActionError("FORBIDDEN_SCOPE")).toBe(
      "errors.forbidden",
    );
    expect(resolvePayrollActionError("TENANT_SCOPE_VIOLATION")).toBe(
      "errors.forbidden",
    );
    expect(resolvePayrollActionError("UNAUTHORIZED")).toBe(
      "errors.unauthorized",
    );
    expect(resolvePayrollActionError("SOMETHING_ELSE")).toBe(
      "errors.unexpected",
    );
    expect(resolvePayrollActionError("errors.forbidden")).toBe(
      "errors.forbidden",
    );
    expect(resolvePayrollActionError("SEPARATION_OF_DUTIES_VIOLATION")).toBe(
      "errors.SEPARATION_OF_DUTIES_VIOLATION",
    );
    expect(
      translatePayrollFieldError(
        "payroll.field.invalidMonth",
        (key) => `v:${key}`,
        (key) => `p:${key}`,
      ),
    ).toBe("p:field.invalidMonth");
    expect(
      translatePayrollFieldError(
        "validation.required",
        (key) => `v:${key}`,
        (key) => `p:${key}`,
      ),
    ).toBe("v:required");
  });
});

describe("payroll dialog schemas and idempotency fields", () => {
  it("validates period months and cut-off dates", () => {
    const valid = openPeriodFormSchema.safeParse({
      companyId: "c1",
      periodMonth: "2026-12",
      cutOffDate: "2026-12-31",
      timezone: "Asia/Jakarta",
      clientRequestId: "req-1",
    });
    expect(valid.success).toBe(true);
    expect(
      openPeriodFormSchema.safeParse({
        companyId: "c1",
        periodMonth: "2026-13",
        cutOffDate: "",
        timezone: "",
        clientRequestId: "req-1",
      }).success,
    ).toBe(false);
    expect(
      openPeriodFormSchema.safeParse({
        companyId: "c1",
        periodMonth: "2026-12",
        cutOffDate: "2026-02-31",
        timezone: "",
        clientRequestId: "req-1",
      }).success,
    ).toBe(false);
  });

  it("requires a reason for special runs and a client request id", () => {
    expect(
      createRunFormSchema.safeParse({
        periodId: "p1",
        runType: "SPECIAL",
        reason: "",
        clientRequestId: "req-1",
      }).success,
    ).toBe(false);
    expect(
      createRunFormSchema.safeParse({
        periodId: "p1",
        runType: "SPECIAL",
        reason: "Correction bonus",
        clientRequestId: "req-1",
      }).success,
    ).toBe(true);
    expect(
      createRunFormSchema.safeParse({
        periodId: "p1",
        runType: "REGULAR",
        reason: "",
        clientRequestId: "",
      }).success,
    ).toBe(false);
  });

  it("validates payout amounts, statuses and versions", () => {
    const base = {
      runId: "r1",
      paidAmount: "8300000.00",
      paymentRef: "TRX-1",
      attemptStatus: "SUCCEEDED",
      expectedVersion: 2,
      clientRequestId: "req-1",
    };
    expect(payoutFormSchema.safeParse(base).success).toBe(true);
    expect(
      payoutFormSchema.safeParse({ ...base, paidAmount: "10.123" }).success,
    ).toBe(false);
    expect(
      payoutFormSchema.safeParse({ ...base, paidAmount: "-1" }).success,
    ).toBe(false);
    expect(
      payoutFormSchema.safeParse({ ...base, paymentRef: "   " }).success,
    ).toBe(false);
    expect(
      payoutFormSchema.safeParse({ ...base, attemptStatus: "PENDING" }).success,
    ).toBe(false);
    expect(
      payoutFormSchema.safeParse({ ...base, expectedVersion: -1 }).success,
    ).toBe(false);
    const missingVersion = { ...base } as Record<string, unknown>;
    delete missingVersion.expectedVersion;
    expect(payoutFormSchema.safeParse(missingVersion).success).toBe(false);
  });

  it("requires expectedVersion on verify, approve and finance sign-off forms", () => {
    const base = { runId: "r1", clientRequestId: "req-1" };
    for (const schema of [
      verifyRunFormSchema,
      approveRunFormSchema,
      financeSignOffFormSchema,
    ]) {
      expect(schema.safeParse({ ...base, notes: "" }).success).toBe(false);
      expect(schema.safeParse({ ...base, expectedVersion: -1 }).success).toBe(
        false,
      );
      expect(
        schema.safeParse({ ...base, expectedVersion: 3, notes: "" }).success,
      ).toBe(true);
    }
  });

  it("validates adjustment amount, reason, employee and version", () => {
    const base = {
      runId: "r1",
      employeeId: "e1",
      adjustmentType: "EARNING",
      amount: "250000",
      reason: "Retro allowance",
      expectedVersion: 3,
      clientRequestId: "req-1",
    };
    expect(adjustmentFormSchema.safeParse(base).success).toBe(true);
    expect(
      adjustmentFormSchema.safeParse({ ...base, amount: "0" }).success,
    ).toBe(false);
    expect(
      adjustmentFormSchema.safeParse({ ...base, amount: "1.234" }).success,
    ).toBe(false);
    expect(
      adjustmentFormSchema.safeParse({ ...base, reason: " " }).success,
    ).toBe(false);
    expect(
      adjustmentFormSchema.safeParse({ ...base, employeeId: "" }).success,
    ).toBe(false);
  });
});
