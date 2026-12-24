import { Prisma } from "@/generated/prisma/client";
import { describe, expect, it } from "vitest";
import {
  RUN_TRANSITIONS,
  evaluateRunSeparationOfDuties,
  formatPayslipNumber,
  isRunTransitionAllowed,
} from "@/lib/payroll/lifecycle-policy";
import {
  computeRunVarianceRows,
  normalizeVarianceThreshold,
} from "@/lib/payroll/variance";
import { monthlyizeAmount } from "@/lib/payroll/monthly-values";
import { renderPayslipHtml } from "@/lib/payroll/payslips";
describe("payroll lifecycle state machine", () => {
  it("allows only forward transitions in the run state machine", () => {
    expect(isRunTransitionAllowed("DRAFT", "CALCULATING")).toBe(true);
    expect(isRunTransitionAllowed("REVIEW", "VERIFIED")).toBe(true);
    expect(isRunTransitionAllowed("VERIFIED", "APPROVED")).toBe(true);
    expect(isRunTransitionAllowed("APPROVED", "FINALIZED")).toBe(true);
    expect(isRunTransitionAllowed("FINALIZED", "PAID")).toBe(true);
    expect(isRunTransitionAllowed("PAID", "FINALIZED")).toBe(false);
    expect(isRunTransitionAllowed("REVIEW", "APPROVED")).toBe(false);
    expect(isRunTransitionAllowed("DRAFT", "REVIEW")).toBe(false);
    expect(isRunTransitionAllowed("APPROVED", "APPROVED")).toBe(false);
    expect(RUN_TRANSITIONS.PAID).toEqual([]);
  });
});
describe("payroll run separation of duties", () => {
  const actors = {
    createdBy: "requester",
    verifiedBy: "verifier",
    approvedBy: "approver",
    financeSignOffBy: "finance",
    finalizedBy: "finalizer",
  };
  it("accepts an actor with no conflicting step", () => {
    expect(
      evaluateRunSeparationOfDuties({
        action: "VERIFY",
        actorUserId: "verifier",
        actors: { createdBy: "requester" },
      }),
    ).toBeNull();
    expect(
      evaluateRunSeparationOfDuties({
        action: "APPROVE",
        actorUserId: "approver",
        actors,
      }),
    ).toBeNull();
    expect(
      evaluateRunSeparationOfDuties({
        action: "FINANCE_SIGN_OFF",
        actorUserId: "finance",
        actors,
      }),
    ).toBeNull();
    expect(
      evaluateRunSeparationOfDuties({
        action: "FINALIZE",
        actorUserId: "finalizer",
        actors,
      }),
    ).toBeNull();
  });
  it("rejects verify and approve by the same actor", () => {
    expect(
      evaluateRunSeparationOfDuties({
        action: "APPROVE",
        actorUserId: "verifier",
        actors: { createdBy: "requester", verifiedBy: "verifier" },
      }),
    ).toBe("SEPARATION_OF_DUTIES_VIOLATION");
    expect(
      evaluateRunSeparationOfDuties({
        action: "VERIFY",
        actorUserId: "approver",
        actors: { createdBy: "requester", approvedBy: "approver" },
      }),
    ).toBe("SEPARATION_OF_DUTIES_VIOLATION");
  });
  it("rejects finance sign-off by verifier, approver or finalizer", () => {
    for (const actorUserId of ["verifier", "approver", "finalizer"]) {
      expect(
        evaluateRunSeparationOfDuties({
          action: "FINANCE_SIGN_OFF",
          actorUserId,
          actors,
        }),
      ).toBe("SEPARATION_OF_DUTIES_VIOLATION");
    }
  });
  it("rejects finalize by verifier, approver or finance, and allows a distinct finalizer", () => {
    expect(
      evaluateRunSeparationOfDuties({
        action: "FINALIZE",
        actorUserId: "verifier",
        actors,
      }),
    ).toBe("SEPARATION_OF_DUTIES_VIOLATION");
    expect(
      evaluateRunSeparationOfDuties({
        action: "FINALIZE",
        actorUserId: "finance",
        actors,
      }),
    ).toBe("SEPARATION_OF_DUTIES_VIOLATION");
    expect(
      evaluateRunSeparationOfDuties({
        action: "FINALIZE",
        actorUserId: "approver",
        actors: {
          createdBy: "requester",
          verifiedBy: "verifier",
          approvedBy: "approver",
          financeSignOffBy: "finance",
        },
      }),
    ).toBe("SEPARATION_OF_DUTIES_VIOLATION");
    expect(
      evaluateRunSeparationOfDuties({
        action: "FINALIZE",
        actorUserId: "finalizer",
        actors: {
          createdBy: "requester",
          verifiedBy: "verifier",
          approvedBy: "approver",
          financeSignOffBy: "finance",
        },
      }),
    ).toBeNull();
  });
  it("rejects self-approval when the actor created the run", () => {
    expect(
      evaluateRunSeparationOfDuties({
        action: "APPROVE",
        actorUserId: "requester",
        actors: { createdBy: "requester", verifiedBy: "verifier" },
      }),
    ).toBe("SELF_APPROVAL_FORBIDDEN");
    expect(
      evaluateRunSeparationOfDuties({
        action: "FINANCE_SIGN_OFF",
        actorUserId: "requester",
        actors: {
          createdBy: "requester",
          verifiedBy: "verifier",
          approvedBy: "approver",
        },
      }),
    ).toBe("SELF_APPROVAL_FORBIDDEN");
    expect(
      evaluateRunSeparationOfDuties({
        action: "FINALIZE",
        actorUserId: "requester",
        actors: {
          createdBy: "requester",
          verifiedBy: "verifier",
          approvedBy: "approver",
          financeSignOffBy: "finance",
        },
      }),
    ).toBe("SELF_APPROVAL_FORBIDDEN");
  });
});
describe("payslip numbering", () => {
  it("formats a period-scoped zero-padded payslip number", () => {
    expect(formatPayslipNumber("2026-02", 7)).toBe("PS-202602-00007");
    expect(formatPayslipNumber("2026-12", 123456)).toBe("PS-202612-123456");
    expect(formatPayslipNumber("2026-02", 1, 3)).toBe("PS-202602-001");
  });
});
describe("variance computation", () => {
  it("computes per employee/component deltas, percentages and flags", () => {
    const rows = computeRunVarianceRows(
      [
        { employeeId: "e1", componentCode: "BASIC", amount: "6600000" },
        { employeeId: "e1", componentCode: "NEW", amount: "100000" },
      ],
      [
        { employeeId: "e1", componentCode: "BASIC", amount: "6000000" },
        { employeeId: "e1", componentCode: "OLD", amount: "50000" },
      ],
      new Prisma.Decimal("0.1"),
    );
    const basic = rows.find((row) => row.componentCode === "BASIC");
    expect(basic).toEqual({
      employeeId: "e1",
      componentCode: "BASIC",
      current: "6600000.00",
      previous: "6000000.00",
      delta: "600000.00",
      deltaPct: 10,
      flagged: true,
    });
    const added = rows.find((row) => row.componentCode === "NEW");
    expect(added).toMatchObject({
      previous: "0.00",
      delta: "100000.00",
      deltaPct: null,
      flagged: true,
    });
    const removed = rows.find((row) => row.componentCode === "OLD");
    expect(removed).toMatchObject({
      current: "0.00",
      delta: "-50000.00",
      deltaPct: -100,
      flagged: true,
    });
  });
  it("respects a higher threshold and handles zero/zero rows", () => {
    const rows = computeRunVarianceRows(
      [{ employeeId: "e1", componentCode: "BASIC", amount: 6600000 }],
      [{ employeeId: "e1", componentCode: "BASIC", amount: 6000000 }],
      new Prisma.Decimal("0.2"),
    );
    expect(rows[0]?.flagged).toBe(false);
    const zero = computeRunVarianceRows(
      [{ employeeId: "e1", componentCode: "X", amount: 0 }],
      [],
      new Prisma.Decimal("0.1"),
    );
    expect(zero[0]).toMatchObject({
      deltaPct: 0,
      flagged: false,
    });
  });
  it("normalizes threshold config as ratio or percentage", () => {
    expect(normalizeVarianceThreshold(null).toString()).toBe("0.1");
    expect(normalizeVarianceThreshold(0.05).toString()).toBe("0.05");
    expect(normalizeVarianceThreshold(20).toString()).toBe("0.2");
    expect(normalizeVarianceThreshold("bad").toString()).toBe("0.1");
    expect(normalizeVarianceThreshold(-1).toString()).toBe("0.1");
  });
});
describe("payslip rendering", () => {
  it("escapes employee, company and adjustment values in the HTML artifact", () => {
    const html = renderPayslipHtml({
      companyName: "<b>ACME</b>",
      periodMonth: "2026-02",
      employeeName: "<script>alert(1)</script>",
      employeeCode: "E-1",
      payslipNumber: "PS-202602-00001",
      currency: "IDR",
      gross: "6500000.00",
      deductionsTotal: "500000.00",
      net: "6000000.00",
      earnings: [{ componentCode: "BASIC", amount: "6000000.00" }],
      deductions: [
        { componentCode: "TAX", amount: "500000.00" },
        { componentCode: "ADJUSTMENT_DEDUCTION", amount: "200000.00" },
      ],
      note: "Adjustment DEDUCTION: Back<p>pay",
    });
    expect(html).toContain("&lt;b&gt;ACME&lt;/b&gt;");
    expect(html).toContain("&lt;script&gt;alert(1)&lt;/script&gt;");
    expect(html).toContain("Back&lt;p&gt;pay");
    expect(html).not.toContain("<script>alert(1)</script>");
    expect(html).toContain("PS-202602-00001");
    expect(html).toContain("IDR 6000000.00");
    const deductionSection = html.split("<h2>Deductions</h2>")[1] ?? "";
    expect(deductionSection).toContain("ADJUSTMENT_DEDUCTION");
  });
});
describe("monthlyization", () => {
  it("applies monthly, annual-div-12 and annual methods with half-up rounding", () => {
    expect(
      monthlyizeAmount(new Prisma.Decimal("6000000"), "MONTHLY").toFixed(2),
    ).toBe("6000000.00");
    expect(
      monthlyizeAmount(new Prisma.Decimal("7100000"), "ANNUAL_DIV_12").toFixed(
        2,
      ),
    ).toBe("591666.67");
    expect(
      monthlyizeAmount(new Prisma.Decimal("100.05"), "ANNUAL").toFixed(2),
    ).toBe("8.34");
    expect(
      monthlyizeAmount(new Prisma.Decimal("1"), "UNKNOWN").toFixed(2),
    ).toBe("1.00");
  });
});
