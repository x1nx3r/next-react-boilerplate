import "@testing-library/jest-dom/vitest";
// @vitest-environment jsdom
import { createElement } from "react";
import { afterEach, describe, expect, it, vi } from "vitest";
import {
  act,
  cleanup,
  fireEvent,
  render,
  screen,
  waitFor,
} from "@testing-library/react";

vi.mock("next/navigation", () => ({
  useRouter: () => ({ refresh: vi.fn(), push: vi.fn() }),
}));
const actionTokens = vi.hoisted(() => ({
  createCycleAction: { token: "createCycle" },
  updateCycleAction: { token: "updateCycle" },
  submitSelfAssessmentAction: { token: "submitSelf" },
  submitManagerAssessmentAction: { token: "submitManager" },
  submitPeerAssessmentAction: { token: "submitPeer" },
}));
const mocks = vi.hoisted(() => ({
  execute: vi.fn(),
  callbacks: new Map<
    unknown,
    {
      onSuccess?: () => void;
      onError?: (arg: { error: { serverError?: string } }) => void;
    }
  >(),
}));
vi.mock("next-safe-action/hooks", () => ({
  useAction: (
    action: unknown,
    options?: {
      onSuccess?: () => void;
      onError?: (arg: { error: { serverError?: string } }) => void;
    },
  ) => {
    if (options) mocks.callbacks.set(action, options);
    return { execute: mocks.execute, isPending: false };
  },
}));
vi.mock("next-intl", () => ({
  useTranslations: () => (key: string) => key,
}));
vi.mock("sonner", () => ({ toast: { success: vi.fn(), error: vi.fn() } }));
vi.mock("@/lib/performance/ui-actions", () => ({
  createCycleAction: actionTokens.createCycleAction,
  updateCycleAction: actionTokens.updateCycleAction,
  submitSelfAssessmentAction: actionTokens.submitSelfAssessmentAction,
  submitManagerAssessmentAction: actionTokens.submitManagerAssessmentAction,
  submitPeerAssessmentAction: actionTokens.submitPeerAssessmentAction,
}));
import { AssessmentDialog } from "@/components/performance/assessment-dialog";
import { CycleDialog } from "@/components/performance/cycle-dialog";
import { PerformanceTabs } from "@/components/performance/tabs";
import type {
  CompanyOption,
  PerformanceCycleView,
} from "@/components/performance/types";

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

const companies: CompanyOption[] = [
  { id: "c1", code: "STC", name: "STC" },
  { id: "c2", code: "TCN", name: "TCN" },
];
const cycleA: PerformanceCycleView = {
  id: "cycle-a",
  companyId: "c1",
  name: "Annual A",
  periodStart: "2026-01-01",
  periodEnd: "2026-12-31",
  frequency: "ANNUAL",
  weights: { kpi: 60, competency: 40 },
  ratingScale: 5,
  enable360: true,
  enableCalibration: false,
  population: null,
  status: "DRAFT",
  publishedAt: null,
  closedAt: null,
  createdAt: null,
  updatedAt: null,
};
const cycleB: PerformanceCycleView = {
  ...cycleA,
  id: "cycle-b",
  name: "Annual B",
  companyId: "c2",
  weights: { kpi: 80, competency: 20 },
};

afterEach(() => {
  cleanup();
  mocks.execute.mockClear();
  mocks.callbacks.clear();
});

describe("cycle dialog runtime state", () => {
  it("opens the create dialog with clean defaults and submits a cycle", async () => {
    render(createElement(CycleDialog, { mode: "create", companies }));
    fireEvent.click(screen.getByRole("button", { name: "cycles.create" }));
    const name = screen.getByLabelText("cycles.name") as HTMLInputElement;
    expect(name.value).toBe("");
    fireEvent.change(name, { target: { value: "Annual 2026" } });
    fireEvent.change(screen.getByLabelText("cycles.periodStart"), {
      target: { value: "2026-01-01" },
    });
    fireEvent.change(screen.getByLabelText("cycles.periodEnd"), {
      target: { value: "2026-12-31" },
    });
    fireEvent.click(
      screen.getByRole("button", { name: "cycles.submitCreate" }),
    );
    await waitFor(() => expect(mocks.execute).toHaveBeenCalledTimes(1));
    expect(mocks.execute).toHaveBeenCalledWith(
      expect.objectContaining({
        companyId: "c1",
        name: "Annual 2026",
        weights: { kpi: 70, competency: 30 },
        ratingScale: 5,
        client_request_id: expect.any(String),
      }),
    );
  });
  it("opens edit defaults and resets form state and errors when the target cycle changes", () => {
    const { rerender } = render(
      createElement(CycleDialog, {
        mode: "edit",
        cycle: cycleA,
        companies,
      }),
    );
    fireEvent.click(screen.getByRole("button", { name: "common.edit" }));
    const name = screen.getByLabelText("cycles.name") as HTMLInputElement;
    expect(name.value).toBe("Annual A");
    act(() => {
      mocks.callbacks
        .get(actionTokens.updateCycleAction)
        ?.onError?.({ error: { serverError: "errors.CONFLICT_STATE" } });
    });
    expect(screen.getByText("errors.CONFLICT_STATE")).toBeInTheDocument();
    rerender(
      createElement(CycleDialog, {
        mode: "edit",
        cycle: cycleB,
        companies,
      }),
    );
    expect(
      (screen.getByLabelText("cycles.name") as HTMLInputElement).value,
    ).toBe("Annual B");
    expect(screen.queryByText("errors.CONFLICT_STATE")).not.toBeInTheDocument();
  });
});

describe("assessment dialog runtime state", () => {
  const criteria = [
    { id: "g1", title: "Goal 1", weight: 60, unit: "%" },
    { id: "g2", title: "Goal 2", weight: 40, unit: null },
  ];
  it("loads existing draft scores and submits mapped criteria", async () => {
    render(
      createElement(AssessmentDialog, {
        reviewType: "SELF",
        cycleId: "cycle-a",
        employeeId: "emp-1",
        employeeLabel: "E0001 — Self",
        ratingScale: 5,
        criteria,
        existingScores: [{ criterionId: "g1", score: 4 }],
        existingComments: "draft",
        triggerLabel: "my.submitSelf",
      }),
    );
    fireEvent.click(screen.getByRole("button", { name: "my.submitSelf" }));
    const score1 = document.getElementById(
      "assessment-SELF-0",
    ) as HTMLInputElement;
    const score2 = document.getElementById(
      "assessment-SELF-1",
    ) as HTMLInputElement;
    expect(score1.value).toBe("4");
    expect(score2.value).toBe("1");
    fireEvent.change(score2, { target: { value: "5" } });
    fireEvent.click(screen.getByRole("button", { name: "assessment.submit" }));
    await waitFor(() => expect(mocks.execute).toHaveBeenCalledTimes(1));
    expect(mocks.execute).toHaveBeenCalledWith(
      expect.objectContaining({
        cycleId: "cycle-a",
        employeeId: "emp-1",
        comments: "draft",
        scores: [
          { criterionId: "g1", score: 4, weight: 60, category: "KPI" },
          { criterionId: "g2", score: 5, weight: 40, category: "KPI" },
        ],
        client_request_id: expect.any(String),
      }),
    );
  });
  it("resets scores and errors when the assessment target changes", () => {
    const { rerender } = render(
      createElement(AssessmentDialog, {
        reviewType: "MANAGER",
        cycleId: "cycle-a",
        employeeId: "emp-1",
        employeeLabel: "E0001 — One",
        ratingScale: 5,
        criteria,
        existingScores: [{ criterionId: "g1", score: 4 }],
        triggerLabel: "team.assess",
      }),
    );
    fireEvent.click(screen.getByRole("button", { name: "team.assess" }));
    act(() => {
      mocks.callbacks
        .get(actionTokens.submitManagerAssessmentAction)
        ?.onError?.({ error: { serverError: "errors.SCORE_OUT_OF_RANGE" } });
    });
    expect(screen.getByText("errors.SCORE_OUT_OF_RANGE")).toBeInTheDocument();
    expect(
      (document.getElementById("assessment-MANAGER-0") as HTMLInputElement)
        .value,
    ).toBe("4");
    rerender(
      createElement(AssessmentDialog, {
        reviewType: "MANAGER",
        cycleId: "cycle-a",
        employeeId: "emp-2",
        employeeLabel: "E0002 — Two",
        ratingScale: 5,
        criteria: [{ id: "g3", title: "Goal 3", weight: 100, unit: null }],
        triggerLabel: "team.assess",
      }),
    );
    expect(
      screen.queryByText("errors.SCORE_OUT_OF_RANGE"),
    ).not.toBeInTheDocument();
    expect(
      (document.getElementById("assessment-MANAGER-0") as HTMLInputElement)
        .value,
    ).toBe("1");
  });
});

describe("performance tabs runtime props", () => {
  it("renders serializable href entries without function props", () => {
    render(
      createElement(PerformanceTabs, {
        tab: "goals",
        tabs: [
          { value: "goals", label: "Goals", href: "/performance/my?tab=goals" },
          { value: "peers", label: "Peers", href: "/performance/my?tab=peers" },
        ],
      }),
    );
    const goals = screen.getByRole("tab", { name: "Goals" });
    const peers = screen.getByRole("tab", { name: "Peers" });
    expect(goals.getAttribute("href")).toBe("/performance/my?tab=goals");
    expect(peers.getAttribute("href")).toBe("/performance/my?tab=peers");
  });
});
