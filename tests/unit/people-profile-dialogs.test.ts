import "@testing-library/jest-dom/vitest";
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
const actionTokens = vi.hoisted(() => ({
  createEvent: { token: "createEvent" },
  cancelEvent: { token: "cancelEvent" },
  completeTask: { token: "completeTask" },
  waiveTask: { token: "waiveTask" },
  generateTasks: { token: "generateTasks" },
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
vi.mock("sonner", () => ({ toast: { success: vi.fn(), error: vi.fn() } }));
vi.mock("@/lib/people/ui-record-actions", () => ({
  createEmploymentEventAction: actionTokens.createEvent,
  cancelEmploymentEventAction: actionTokens.cancelEvent,
  completeOnboardingTaskAction: actionTokens.completeTask,
  waiveOnboardingTaskAction: actionTokens.waiveTask,
  generateOnboardingTasksAction: actionTokens.generateTasks,
}));

import {
  EventCancelDialog,
  EventCreateDialog,
  type EventFormOptions,
} from "@/components/people/event-dialogs";
import {
  CompleteTaskDialog,
  WaiveTaskDialog,
} from "@/components/people/onboarding-dialogs";
import { DocumentUploadDialog } from "@/components/people/document-dialogs";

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

const eventOptions: EventFormOptions = {
  positions: [{ id: "pos-1", label: "Engineer" }],
  orgUnits: [{ id: "unit-1", label: "Engineering", companyId: "company-1" }],
  managers: [{ id: "emp-2", label: "Budi" }],
  companies: [{ id: "company-1", label: "STC" }],
  employmentTypes: [{ id: "type-1", label: "Full time" }],
  documents: [{ id: "doc-1", label: "Contract" }],
};

afterEach(() => {
  cleanup();
  mocks.execute.mockClear();
  mocks.callbacks.clear();
  vi.restoreAllMocks();
});

describe("event dialogs", () => {
  it("opens the create dialog with empty defaults without throwing", () => {
    render(
      createElement(EventCreateDialog, {
        employeeId: "emp-1",
        options: eventOptions,
      }),
    );
    fireEvent.click(screen.getByRole("button", { name: "trigger" }));
    expect(screen.getByText("title")).toBeInTheDocument();
    expect(
      (screen.getByLabelText("effectiveDate") as HTMLInputElement).value,
    ).toBe("");
    expect((screen.getByLabelText("reason") as HTMLTextAreaElement).value).toBe(
      "",
    );
  });

  it("blocks submitting a promotion without required fields or document", async () => {
    render(
      createElement(EventCreateDialog, {
        employeeId: "emp-1",
        options: eventOptions,
      }),
    );
    fireEvent.click(screen.getByRole("button", { name: "trigger" }));
    fireEvent.click(screen.getByRole("button", { name: "createSubmit" }));
    await waitFor(() =>
      expect(screen.getAllByText("required").length).toBeGreaterThan(0),
    );
    expect(mocks.execute).not.toHaveBeenCalled();
  });

  it("resets typed form state when the target props change", () => {
    const { rerender } = render(
      createElement(EventCreateDialog, {
        employeeId: "emp-1",
        options: eventOptions,
      }),
    );
    fireEvent.click(screen.getByRole("button", { name: "trigger" }));
    fireEvent.change(screen.getByLabelText("reason"), {
      target: { value: "Keep me" },
    });
    expect((screen.getByLabelText("reason") as HTMLTextAreaElement).value).toBe(
      "Keep me",
    );
    rerender(
      createElement(EventCreateDialog, {
        employeeId: "emp-1",
        options: { ...eventOptions, documents: [] },
      }),
    );
    expect((screen.getByLabelText("reason") as HTMLTextAreaElement).value).toBe(
      "",
    );
  });

  it("opens the cancel dialog and submits without an optional reason", async () => {
    render(
      createElement(EventCancelDialog, {
        employeeId: "emp-1",
        eventId: "event-1",
        eventLabel: "Promotion",
        effectiveDate: "15 Jun 2026",
      }),
    );
    fireEvent.click(screen.getByRole("button", { name: "cancelTrigger" }));
    expect(screen.getByText("cancelTitle")).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "cancelConfirm" }));
    await waitFor(() =>
      expect(mocks.execute).toHaveBeenCalledWith({
        employeeId: "emp-1",
        eventId: "event-1",
      }),
    );
  });
});

describe("onboarding task dialogs", () => {
  it("requires evidence for evidence-required tasks and resets on task change", async () => {
    const { rerender } = render(
      createElement(CompleteTaskDialog, {
        employeeId: "emp-1",
        task: { id: "task-1", title: "Sign contract", requiresEvidence: true },
        documents: [],
      }),
    );
    fireEvent.click(screen.getByRole("button", { name: "completeTrigger" }));
    fireEvent.click(screen.getByRole("button", { name: "completeSubmit" }));
    await waitFor(() =>
      expect(screen.getByText("evidenceRequired")).toBeInTheDocument(),
    );
    expect(mocks.execute).not.toHaveBeenCalled();
    rerender(
      createElement(CompleteTaskDialog, {
        employeeId: "emp-1",
        task: { id: "task-2", title: "Policy", requiresEvidence: false },
        documents: [],
      }),
    );
    expect(screen.queryByText("evidenceRequired")).not.toBeInTheDocument();
  });

  it("requires a waiver reason and submits a valid reason", async () => {
    render(
      createElement(WaiveTaskDialog, {
        employeeId: "emp-1",
        task: { id: "task-1", title: "Policy" },
      }),
    );
    fireEvent.click(screen.getByRole("button", { name: "waiveTrigger" }));
    fireEvent.click(screen.getByRole("button", { name: "waiveSubmit" }));
    await waitFor(() =>
      expect(screen.getByText("validation.required")).toBeInTheDocument(),
    );
    expect(mocks.execute).not.toHaveBeenCalled();
    fireEvent.change(screen.getByLabelText("waiveReason"), {
      target: { value: "Not applicable" },
    });
    fireEvent.click(screen.getByRole("button", { name: "waiveSubmit" }));
    await waitFor(() =>
      expect(mocks.execute).toHaveBeenCalledWith({
        employeeId: "emp-1",
        taskId: "task-1",
        reason: "Not applicable",
      }),
    );
  });
});

describe("document upload dialog", () => {
  it("requires a file and resets state when document types change", () => {
    globalThis.fetch = vi.fn();
    const types = [
      { id: "dt-1", code: "CONTRACT", name: "Contract", sensitive: true },
    ];
    const { rerender } = render(
      createElement(DocumentUploadDialog, {
        employeeId: "emp-1",
        documentTypes: types,
      }),
    );
    fireEvent.click(screen.getByRole("button", { name: "uploadTrigger" }));
    expect(screen.getByText("uploadTitle")).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "uploadSubmit" }));
    expect(screen.getByText("fileRequired")).toBeInTheDocument();
    expect(globalThis.fetch).not.toHaveBeenCalled();
    fireEvent.change(screen.getByLabelText("title"), {
      target: { value: "Contract draft" },
    });
    rerender(
      createElement(DocumentUploadDialog, {
        employeeId: "emp-1",
        documentTypes: [
          { id: "dt-2", code: "OTHER", name: "Other", sensitive: false },
        ],
      }),
    );
    expect((screen.getByLabelText("title") as HTMLInputElement).value).toBe("");
  });
});
