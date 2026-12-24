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
vi.mock("next-safe-action/hooks", () => ({
  useAction: () => ({ execute: vi.fn(), isPending: false }),
}));
vi.mock("next-intl", () => ({
  useTranslations: () => (key: string) => key,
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
  label: "December 2026 · STC",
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
    expect(screen.queryByLabelText("reason")).not.toBeInTheDocument();
  });

  it("opens the adjustment dialog, resets on run change and disables without employees", async () => {
    const { rerender } = render(
      createElement(AdjustmentDialog, { runs: [adjustableRun] }),
    );
    fireEvent.click(screen.getByRole("button", { name: "trigger" }));
    expect(screen.getByText("title")).toBeInTheDocument();
    const amount = screen.getByLabelText("amount") as HTMLInputElement;
    fireEvent.change(amount, { target: { value: "250000" } });
    expect(amount.value).toBe("250000");
    rerender(
      createElement(AdjustmentDialog, {
        runs: [{ ...adjustableRun, expectedVersion: 3 }],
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
