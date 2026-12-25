// @vitest-environment jsdom
import { createElement } from "react";
import { afterEach, describe, expect, it, vi } from "vitest";
import {
  cleanup,
  fireEvent,
  render,
  screen,
  waitFor,
} from "@testing-library/react";

vi.mock("next/navigation", () => ({
  useRouter: () => ({ refresh: vi.fn(), push: vi.fn() }),
}));
const actionMocks = vi.hoisted(() => ({
  execute: vi.fn(),
}));
vi.mock("next-safe-action/hooks", () => ({
  useAction: () => ({ execute: actionMocks.execute, isPending: false }),
}));
vi.mock("next-intl", () => ({
  useTranslations: () => (key: string) => (key === "close" ? "Tutup" : key),
}));
vi.mock("sonner", () => ({ toast: { success: vi.fn(), error: vi.fn() } }));
vi.mock("@/lib/payroll/ui-actions", () => ({
  openPeriodAction: {},
  closePeriodAction: {},
  createRunAction: {},
  calculateRunAction: {},
  verifyRunAction: {},
  approveRunAction: {},
  financeSignOffAction: {},
  finalizeRunAction: {},
  recordPayoutAction: {},
  createAdjustmentAction: {},
}));

import { AdjustmentDialog } from "@/components/payroll/adjustment-dialog";
import { CreateRunDialog } from "@/components/payroll/create-run-dialog";
import { OpenPeriodDialog } from "@/components/payroll/open-period-dialog";
import { RunStepControls } from "@/components/payroll/run-step-controls";
import type {
  AdjustableRunOption,
  PayrollCompanyOption,
  PayrollPeriodOption,
  PayrollRunStepState,
} from "@/components/payroll/types";

if (!("ResizeObserver" in globalThis)) {
  class ResizeObserverStub {
    observe() {}
    unobserve() {}
    disconnect() {}
  }
  (
    globalThis as unknown as { ResizeObserver: typeof ResizeObserverStub }
  ).ResizeObserver = ResizeObserverStub;
}

const companyA: PayrollCompanyOption = {
  id: "company-a",
  code: "STC",
  name: "STC",
  timezone: "Asia/Jakarta",
  currency: "IDR",
};
const companyB: PayrollCompanyOption = {
  ...companyA,
  id: "company-b",
  code: "TCN",
  name: "TCN",
};
const closedPeriod: PayrollPeriodOption = {
  id: "period-1",
  companyId: "company-a",
  companyName: "STC",
  periodMonth: "2026-12",
  status: "CLOSED",
  cutOffDate: "2026-12-31",
  closedAt: "2026-12-31T17:00:00.000Z",
};
const adjustableRun: AdjustableRunOption = {
  id: "run-1",
  periodMonth: "2026-12",
  companyName: "STC",
  runType: "REGULAR",
  status: "FINALIZED",
  expectedVersion: 2,
  employees: [{ id: "emp-1", label: "STC-00001 — Employee" }],
};
const stepRun: PayrollRunStepState = {
  id: "run-1",
  status: "REVIEW",
  version: 1,
  createdBy: "creator",
  verifiedBy: null,
  approvedBy: null,
  financeSignOffBy: null,
  financeSignOffAt: null,
  finalizedBy: null,
};

const OWNER_PERMISSIONS = [
  "hris.payroll.run.execute",
  "hris.payroll.run.verify",
  "hris.payroll.run.approve",
  "hris.payroll.finance.signoff",
  "hris.payroll.finalize",
  "hris.payroll.paid",
];

afterEach(() => {
  cleanup();
  actionMocks.execute.mockClear();
});

describe("payroll dialogs runtime state", () => {
  it("opens the open-period dialog and resets typed state when companies change", async () => {
    const { rerender } = render(
      createElement(OpenPeriodDialog, { companies: [companyA] }),
    );
    fireEvent.click(screen.getByRole("button", { name: "trigger" }));
    expect(screen.getByText("title")).toBeInTheDocument();
    const monthInput = screen.getByLabelText("periodMonth") as HTMLInputElement;
    expect(monthInput.value).toMatch(/^\d{4}-\d{2}$/);
    fireEvent.change(monthInput, { target: { value: "2025-01" } });
    expect(monthInput.value).toBe("2025-01");
    rerender(createElement(OpenPeriodDialog, { companies: [companyB] }));
    await waitFor(() => {
      expect(
        (screen.getByLabelText("periodMonth") as HTMLInputElement).value,
      ).not.toBe("2025-01");
    });
  });

  it("opens the create-run dialog with defaults without throwing", () => {
    render(
      createElement(CreateRunDialog, {
        periods: [closedPeriod],
        locale: "en",
      }),
    );
    fireEvent.click(screen.getByRole("button", { name: "trigger" }));
    expect(screen.getByText("title")).toBeInTheDocument();
    expect(screen.getByLabelText("period")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Tutup" })).toBeInTheDocument();
    expect(screen.queryByLabelText("reason")).not.toBeInTheDocument();
  });

  it("opens the adjustment dialog, resets on run change and disables without employees", async () => {
    const { rerender } = render(
      createElement(AdjustmentDialog, { runs: [adjustableRun], locale: "en" }),
    );
    fireEvent.click(screen.getByRole("button", { name: "trigger" }));
    expect(screen.getByText("title")).toBeInTheDocument();
    const amount = screen.getByLabelText("amount") as HTMLInputElement;
    fireEvent.change(amount, { target: { value: "250000" } });
    expect(amount.value).toBe("250000");
    rerender(
      createElement(AdjustmentDialog, {
        runs: [{ ...adjustableRun, expectedVersion: 3 }],
        locale: "en",
      }),
    );
    await waitFor(() => {
      expect((screen.getByLabelText("amount") as HTMLInputElement).value).toBe(
        "",
      );
    });
    cleanup();
    render(
      createElement(AdjustmentDialog, {
        runs: [{ ...adjustableRun, employees: [] }],
        locale: "en",
      }),
    );
    fireEvent.click(screen.getByRole("button", { name: "trigger" }));
    expect(screen.getByRole("button", { name: "submit" })).toBeDisabled();
  });
});

describe("payroll run step controls runtime state", () => {
  it("opens the verify dialog from a review run", () => {
    render(
      createElement(RunStepControls, {
        run: stepRun,
        actorUserId: "owner",
        permissions: OWNER_PERMISSIONS,
        totalNet: null,
      }),
    );
    fireEvent.click(screen.getByRole("button", { name: "verify" }));
    expect(screen.getByText("verifyTitle")).toBeInTheDocument();
    expect(screen.getByLabelText("notes")).toBeInTheDocument();
  });

  it("sends the base run version with verify", () => {
    render(
      createElement(RunStepControls, {
        run: stepRun,
        actorUserId: "owner",
        permissions: OWNER_PERMISSIONS,
        totalNet: null,
      }),
    );
    fireEvent.click(screen.getByRole("button", { name: "verify" }));
    const submit = screen
      .getAllByRole("button", { name: "verify" })
      .find((button) => button.closest("[role='dialog']"));
    expect(submit).toBeDefined();
    if (!submit) return;
    fireEvent.click(submit);
    expect(actionMocks.execute).toHaveBeenCalledWith({
      runId: "run-1",
      notes: "",
      expectedVersion: 1,
      clientRequestId: expect.any(String),
    });
  });

  it("sends the base run version with approve and finance sign-off", () => {
    const verified: PayrollRunStepState = {
      ...stepRun,
      status: "VERIFIED",
      version: 2,
      verifiedBy: "verifier",
    };
    const { rerender } = render(
      createElement(RunStepControls, {
        run: verified,
        actorUserId: "owner",
        permissions: OWNER_PERMISSIONS,
        totalNet: null,
      }),
    );
    fireEvent.click(screen.getByRole("button", { name: "approve" }));
    const approveSubmit = screen
      .getAllByRole("button", { name: "approve" })
      .find(
        (button) =>
          button.closest("[role='alertdialog']") ||
          button.closest("[role='dialog']"),
      );
    expect(approveSubmit).toBeDefined();
    if (!approveSubmit) return;
    fireEvent.click(approveSubmit);
    expect(actionMocks.execute).toHaveBeenCalledWith({
      runId: "run-1",
      expectedVersion: 2,
      clientRequestId: expect.any(String),
    });
    fireEvent.click(screen.getByRole("button", { name: "common.cancel" }));

    actionMocks.execute.mockClear();
    const approved: PayrollRunStepState = {
      ...verified,
      status: "APPROVED",
      version: 4,
      approvedBy: "approver",
    };
    rerender(
      createElement(RunStepControls, {
        run: approved,
        actorUserId: "owner",
        permissions: OWNER_PERMISSIONS,
        totalNet: null,
      }),
    );
    fireEvent.click(screen.getByRole("button", { name: "financeSignOff" }));
    const financeSubmit = screen
      .getAllByRole("button", { name: "financeSignOff" })
      .find(
        (button) =>
          button.closest("[role='alertdialog']") ||
          button.closest("[role='dialog']"),
      );
    expect(financeSubmit).toBeDefined();
    if (!financeSubmit) return;
    fireEvent.click(financeSubmit);
    expect(actionMocks.execute).toHaveBeenCalledWith({
      runId: "run-1",
      expectedVersion: 4,
      clientRequestId: expect.any(String),
    });
  });

  it("disables a step blocked by separation of duties and explains why", () => {
    render(
      createElement(RunStepControls, {
        run: { ...stepRun, approvedBy: "owner" },
        actorUserId: "owner",
        permissions: OWNER_PERMISSIONS,
        totalNet: null,
      }),
    );
    expect(screen.getByRole("button", { name: "verify" })).toBeDisabled();
    expect(
      screen.getByText("reasons.SEPARATION_OF_DUTIES_VIOLATION"),
    ).toBeInTheDocument();
  });

  it("prefills payout and resets it when the run version changes", async () => {
    const finalized: PayrollRunStepState = {
      ...stepRun,
      status: "FINALIZED",
      version: 2,
      financeSignOffAt: "2026-12-31T17:00:00.000Z",
    };
    const { rerender } = render(
      createElement(RunStepControls, {
        run: finalized,
        actorUserId: "owner",
        permissions: OWNER_PERMISSIONS,
        totalNet: "8300000.00",
      }),
    );
    fireEvent.click(screen.getByRole("button", { name: "recordPayout" }));
    expect(screen.getByText("payoutTitle")).toBeInTheDocument();
    const paidAmount = screen.getByLabelText("paidAmount") as HTMLInputElement;
    expect(paidAmount.value).toBe("8300000.00");
    fireEvent.change(paidAmount, { target: { value: "1" } });
    rerender(
      createElement(RunStepControls, {
        run: { ...finalized, version: 3 },
        actorUserId: "owner",
        permissions: OWNER_PERMISSIONS,
        totalNet: "9000000.00",
      }),
    );
    await waitFor(() => {
      expect(
        (screen.getByLabelText("paidAmount") as HTMLInputElement).value,
      ).toBe("9000000.00");
    });
  });
});
