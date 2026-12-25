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
  createVacancyAction: { token: "createVacancy" },
  updateVacancyAction: { token: "updateVacancy" },
  moveApplicationStageAction: { token: "moveStage" },
  submitScorecardAction: { token: "submitScorecard" },
  convertApplicationAction: { token: "convertApplication" },
}));
const mocks = vi.hoisted(() => ({
  execute: vi.fn(),
  callbacks: new Map<
    unknown,
    {
      onSuccess?: (arg: { data?: unknown }) => void;
      onError?: (arg: { error: { serverError?: string } }) => void;
    }
  >(),
  toastSuccess: vi.fn(),
}));
vi.mock("next-safe-action/hooks", () => ({
  useAction: (
    action: unknown,
    options?: {
      onSuccess?: (arg: { data?: unknown }) => void;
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
vi.mock("sonner", () => ({
  toast: { success: mocks.toastSuccess, error: vi.fn() },
}));
vi.mock("@/lib/hiring/ui-actions", () => ({
  createVacancyAction: actionTokens.createVacancyAction,
  updateVacancyAction: actionTokens.updateVacancyAction,
  moveApplicationStageAction: actionTokens.moveApplicationStageAction,
  submitScorecardAction: actionTokens.submitScorecardAction,
  convertApplicationAction: actionTokens.convertApplicationAction,
}));

import { ConvertApplicationDialog } from "@/components/hiring/convert-dialog";
import { ScorecardDialog } from "@/components/hiring/scorecard-dialog";
import { StageMoveDialog } from "@/components/hiring/stage-move-dialog";
import { VacancyDialog } from "@/components/hiring/vacancy-dialog";
import type { InterviewView } from "@/lib/hiring/interviews";
import type { VacancyView } from "@/lib/hiring/vacancies";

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

const options = {
  companies: [
    { id: "c1", code: "STC", name: "STC", timezone: "Asia/Jakarta" },
    { id: "c2", code: "TCN", name: "TCN", timezone: "Asia/Jakarta" },
  ],
  positions: [],
  orgUnits: [],
  employmentTypes: [],
  employees: [],
};
const defaultPipeline = [
  { key: "APPLIED", label: "Applied", terminal: false },
  { key: "HIRED", label: "Hired", terminal: true },
];

const vacancyA: VacancyView = {
  vacancyId: "v1",
  tenantId: "t1",
  companyId: "c1",
  title: "Engineer A",
  positionId: null,
  orgUnitId: null,
  employmentTypeId: null,
  headcount: 1,
  description: "Description A",
  requirements: null,
  hiringManagerEmployeeId: null,
  pipelineConfig: [
    { key: "APPLIED", label: "Applied", allowSkip: false, terminal: false },
    { key: "HIRED", label: "Hired", allowSkip: false, terminal: true },
  ],
  scorecardConfig: [],
  status: "DRAFT",
  publishedAt: null,
  createdBy: "u1",
  createdAt: "2026-01-01T00:00:00.000Z",
  updatedAt: "2026-01-01T00:00:00.000Z",
};
const vacancyB: VacancyView = {
  ...vacancyA,
  vacancyId: "v2",
  companyId: "c2",
  title: "Engineer B",
  description: "Description B",
  updatedAt: "2026-01-02T00:00:00.000Z",
};

const interviewBase: InterviewView = {
  interviewId: "i1",
  tenantId: "t1",
  applicationId: "a1",
  vacancyId: "v1",
  vacancyTitle: "Engineer A",
  companyId: "c1",
  candidateId: "cand-1",
  candidateName: "Candidate A",
  scheduledAt: "2026-06-01T03:00:00.000Z",
  durationMinutes: 60,
  mode: "ONLINE",
  locationOrUrl: null,
  status: "SCHEDULED",
  createdBy: "u1",
  createdAt: "2026-01-01T00:00:00.000Z",
  updatedAt: "2026-01-01T00:00:00.000Z",
  interviewerEmployeeIds: ["e1"],
};
const criteria = [
  { key: "tech", label: "Technical", weight: 60, maxScore: 5 },
  { key: "comm", label: "Communication", weight: 40, maxScore: 5 },
];

afterEach(() => {
  cleanup();
  mocks.execute.mockClear();
  mocks.callbacks.clear();
  mocks.toastSuccess.mockClear();
});

describe("vacancy dialog runtime state", () => {
  it("opens create with clean defaults and submits a normalized vacancy payload", async () => {
    render(
      createElement(VacancyDialog, {
        mode: "create",
        options,
        defaultPipeline,
      }),
    );
    fireEvent.click(screen.getByRole("button", { name: "vacancies.create" }));
    const title = screen.getByLabelText(
      "vacancies.fields.title",
    ) as HTMLInputElement;
    expect(title.value).toBe("");
    const description = screen.getByLabelText(
      "vacancies.fields.description",
    ) as HTMLTextAreaElement;
    expect(description.value).toBe("");
    fireEvent.change(title, { target: { value: "Engineer New" } });
    fireEvent.change(description, { target: { value: "Build things" } });
    fireEvent.click(
      screen.getByRole("button", { name: "vacancies.submitCreate" }),
    );
    await waitFor(() => expect(mocks.execute).toHaveBeenCalledTimes(1));
    const payload = mocks.execute.mock.calls[0][0] as Record<string, unknown>;
    expect(payload).toMatchObject({
      companyId: "c1",
      title: "Engineer New",
      description: "Build things",
      requirements: null,
      headcount: 1,
      scorecardConfig: [],
      client_request_id: expect.any(String),
    });
    expect(payload.pipelineConfig).toEqual([
      { key: "APPLIED", label: "Applied", allowSkip: false, terminal: false },
      { key: "HIRED", label: "Hired", allowSkip: false, terminal: true },
    ]);
  });

  it("blocks submission when required fields are empty", async () => {
    render(
      createElement(VacancyDialog, {
        mode: "create",
        options,
        defaultPipeline,
      }),
    );
    fireEvent.click(screen.getByRole("button", { name: "vacancies.create" }));
    fireEvent.click(
      screen.getByRole("button", { name: "vacancies.submitCreate" }),
    );
    await waitFor(() =>
      expect(screen.getAllByText("required").length).toBeGreaterThan(0),
    );
    expect(mocks.execute).not.toHaveBeenCalled();
  });

  it("resets edit defaults and errors when the target vacancy changes", async () => {
    const { rerender } = render(
      createElement(VacancyDialog, {
        mode: "edit",
        vacancy: vacancyA,
        options,
        defaultPipeline,
      }),
    );
    fireEvent.click(screen.getByRole("button", { name: "common.edit" }));
    expect(
      (screen.getByLabelText("vacancies.fields.title") as HTMLInputElement)
        .value,
    ).toBe("Engineer A");
    act(() => {
      mocks.callbacks
        .get(actionTokens.updateVacancyAction)
        ?.onError?.({ error: { serverError: "CONFLICT_STATE" } });
    });
    expect(screen.getByText("errors.CONFLICT_STATE")).toBeInTheDocument();
    rerender(
      createElement(VacancyDialog, {
        mode: "edit",
        vacancy: vacancyB,
        options,
        defaultPipeline,
      }),
    );
    expect(
      (screen.getByLabelText("vacancies.fields.title") as HTMLInputElement)
        .value,
    ).toBe("Engineer B");
    expect(screen.queryByText("errors.CONFLICT_STATE")).not.toBeInTheDocument();
    fireEvent.click(
      screen.getByRole("button", { name: "vacancies.submitSave" }),
    );
    await waitFor(() => expect(mocks.execute).toHaveBeenCalledTimes(1));
    const payload = mocks.execute.mock.calls[0][0] as Record<string, unknown>;
    expect(payload).toMatchObject({ vacancyId: "v2", title: "Engineer B" });
    expect(payload.companyId).toBeUndefined();
  });
});

describe("stage move dialog runtime state", () => {
  const stages = [
    { key: "APPLIED", label: "Applied", terminal: false },
    { key: "SCREENING", label: "Screening", terminal: false },
    { key: "HIRED", label: "Hired", terminal: true },
  ];
  const applicationA = {
    applicationId: "app-1",
    candidateName: "Candidate A",
    currentStage: "APPLIED",
    status: "IN_PROGRESS",
  };
  const applicationB = {
    applicationId: "app-2",
    candidateName: "Candidate B",
    currentStage: "SCREENING",
    status: "IN_PROGRESS",
  };

  it("submits the target stage with an idempotency key and resets on target change", async () => {
    const { rerender } = render(
      createElement(StageMoveDialog, {
        application: applicationA,
        stages,
      }),
    );
    fireEvent.click(screen.getByRole("button", { name: "pipeline.move" }));
    const reason = document.getElementById(
      "stage-move-reason",
    ) as HTMLTextAreaElement;
    expect(reason.value).toBe("");
    fireEvent.change(reason, { target: { value: "Strong profile" } });
    fireEvent.click(
      screen.getByRole("button", { name: "pipeline.moveConfirm" }),
    );
    await waitFor(() => expect(mocks.execute).toHaveBeenCalledTimes(1));
    expect(mocks.execute).toHaveBeenCalledWith(
      expect.objectContaining({
        applicationId: "app-1",
        targetStage: "SCREENING",
        reason: "Strong profile",
        client_request_id: expect.any(String),
      }),
    );
    act(() => {
      mocks.callbacks
        .get(actionTokens.moveApplicationStageAction)
        ?.onError?.({ error: { serverError: "STAGE_TRANSITION_INVALID" } });
    });
    expect(
      screen.getByText("errors.STAGE_TRANSITION_INVALID"),
    ).toBeInTheDocument();
    rerender(
      createElement(StageMoveDialog, {
        application: applicationB,
        stages,
      }),
    );
    expect(
      (document.getElementById("stage-move-reason") as HTMLTextAreaElement)
        .value,
    ).toBe("");
    expect(
      screen.queryByText("errors.STAGE_TRANSITION_INVALID"),
    ).not.toBeInTheDocument();
    mocks.execute.mockClear();
    fireEvent.change(document.getElementById("stage-move-reason")!, {
      target: { value: "Next round" },
    });
    fireEvent.click(
      screen.getByRole("button", { name: "pipeline.moveConfirm" }),
    );
    await waitFor(() => expect(mocks.execute).toHaveBeenCalledTimes(1));
    expect(mocks.execute).toHaveBeenCalledWith(
      expect.objectContaining({
        applicationId: "app-2",
        targetStage: "HIRED",
        reason: "Next round",
      }),
    );
  });
});

describe("scorecard dialog runtime state", () => {
  it("submits all criterion scores and resets when the interview changes", async () => {
    const { rerender } = render(
      createElement(ScorecardDialog, {
        interview: interviewBase,
        criteria,
      }),
    );
    fireEvent.click(
      screen.getByRole("button", { name: "interviews.scorecard" }),
    );
    const tech = document.getElementById(
      "scorecard-tech-score",
    ) as HTMLInputElement;
    const comm = document.getElementById(
      "scorecard-comm-score",
    ) as HTMLInputElement;
    expect(tech.value).toBe("0");
    expect(comm.value).toBe("0");
    fireEvent.change(tech, { target: { value: "4" } });
    fireEvent.change(comm, { target: { value: "5" } });
    fireEvent.change(screen.getByLabelText("interviews.fields.notes"), {
      target: { value: "Strong candidate" },
    });
    fireEvent.click(
      screen.getByRole("button", { name: "interviews.scorecardSubmit" }),
    );
    await waitFor(() => expect(mocks.execute).toHaveBeenCalledTimes(1));
    expect(mocks.execute).toHaveBeenCalledWith(
      expect.objectContaining({
        interviewId: "i1",
        scores: [
          { key: "tech", score: 4 },
          { key: "comm", score: 5 },
        ],
        recommendation: "HOLD",
        notes: "Strong candidate",
        client_request_id: expect.any(String),
      }),
    );
    act(() => {
      mocks.callbacks
        .get(actionTokens.submitScorecardAction)
        ?.onError?.({ error: { serverError: "SCORECARD_INCOMPLETE" } });
    });
    expect(screen.getByText("errors.SCORECARD_INCOMPLETE")).toBeInTheDocument();
    rerender(
      createElement(ScorecardDialog, {
        interview: { ...interviewBase, interviewId: "i2" },
        criteria,
      }),
    );
    expect(
      (document.getElementById("scorecard-tech-score") as HTMLInputElement)
        .value,
    ).toBe("0");
    expect(
      screen.queryByText("errors.SCORECARD_INCOMPLETE"),
    ).not.toBeInTheDocument();
  });

  it("disables scorecard submission when the vacancy has no criteria", () => {
    render(
      createElement(ScorecardDialog, {
        interview: interviewBase,
        criteria: [],
      }),
    );
    expect(
      screen.getByRole("button", { name: "interviews.scorecard" }),
    ).toBeDisabled();
  });
});

describe("convert application dialog runtime state", () => {
  const convertOptions = {
    employmentTypes: [{ id: "et1", code: "FT", name: "Full time" }],
    orgUnits: [],
    positions: [],
  };

  it("submits conversion options and shows the already-converted message", async () => {
    const { rerender } = render(
      createElement(ConvertApplicationDialog, {
        applicationId: "app-1",
        candidateName: "Candidate A",
        vacancyTitle: "Engineer A",
        options: convertOptions,
      }),
    );
    fireEvent.click(
      screen.getByRole("button", { name: "candidates.actions.convert" }),
    );
    fireEvent.change(document.getElementById("convert-start-date")!, {
      target: { value: "2026-07-01" },
    });
    fireEvent.click(
      screen.getByRole("button", { name: "candidates.convertConfirm" }),
    );
    await waitFor(() => expect(mocks.execute).toHaveBeenCalledTimes(1));
    const payload = mocks.execute.mock.calls[0][0] as Record<string, unknown>;
    expect(payload).toMatchObject({
      applicationId: "app-1",
      startDate: "2026-07-01",
      client_request_id: expect.any(String),
    });
    expect(payload.employmentTypeId).toBeUndefined();
    act(() => {
      mocks.callbacks
        .get(actionTokens.convertApplicationAction)
        ?.onError?.({ error: { serverError: "IDENTITY_AMBIGUOUS" } });
    });
    expect(screen.getByText("errors.IDENTITY_AMBIGUOUS")).toBeInTheDocument();
    rerender(
      createElement(ConvertApplicationDialog, {
        applicationId: "app-2",
        candidateName: "Candidate B",
        vacancyTitle: "Engineer B",
        options: convertOptions,
      }),
    );
    expect(
      screen.queryByText("errors.IDENTITY_AMBIGUOUS"),
    ).not.toBeInTheDocument();
    act(() => {
      mocks.callbacks.get(actionTokens.convertApplicationAction)?.onSuccess?.({
        data: { alreadyConverted: true, employeeCode: "E0002" },
      });
    });
    expect(mocks.toastSuccess).toHaveBeenCalledWith(
      "messages.alreadyConverted",
    );
  });
});
