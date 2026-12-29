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

const actionTokens = vi.hoisted(() => ({
  decideLeaveAction: { token: "decideLeave" },
  decideCorrectionAction: { token: "decideCorrection" },
  decideWorkflowTaskAction: { token: "decideWorkflowTask" },
}));
const mocks = vi.hoisted(() => ({
  isMobile: true,
  execute: vi.fn(),
  refresh: vi.fn(),
  toastSuccess: vi.fn(),
  callbacks: new Map<
    unknown,
    {
      onSuccess?: (arg: { data?: unknown }) => void;
      onError?: (arg: { error: { serverError?: string } }) => void;
    }
  >(),
}));

vi.mock("next/navigation", () => ({
  useRouter: () => ({ refresh: mocks.refresh, push: vi.fn() }),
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
vi.mock("@/hooks/use-mobile", () => ({
  useIsMobile: () => mocks.isMobile,
}));
vi.mock("@/lib/attendance/me-actions", () => actionTokens);
vi.mock("@/lib/workflow/actions", () => ({
  decideWorkflowTaskAction: actionTokens.decideWorkflowTaskAction,
}));

import { ApprovalDecisionForm } from "@/components/attendance/approval-decision-form";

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

afterEach(() => {
  cleanup();
  mocks.isMobile = true;
  mocks.execute.mockClear();
  mocks.refresh.mockClear();
  mocks.toastSuccess.mockClear();
  mocks.callbacks.clear();
});

describe("mobile approval decision bottom sheet", () => {
  it("opens from the trigger, validates reject, submits and closes on success", async () => {
    render(
      createElement(ApprovalDecisionForm, {
        kind: "leave",
        entityId: "req-1",
      }),
    );
    expect(screen.queryByLabelText("comment")).not.toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "decisionTitle" }));

    expect(await screen.findByRole("dialog")).toBeInTheDocument();
    expect(
      screen.getByRole("heading", { name: "decisionTitle" }),
    ).toBeInTheDocument();
    expect(screen.getByText("decisionDescription")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "close" })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "approve" })).toHaveClass("h-11");
    expect(screen.getByRole("button", { name: "reject" })).toHaveClass("h-11");
    expect(screen.getByRole("button", { name: "return" })).toHaveClass("h-11");

    fireEvent.click(screen.getByRole("button", { name: "reject" }));
    expect(await screen.findByRole("alert")).toHaveTextContent(
      "commentRequired",
    );
    expect(mocks.execute).not.toHaveBeenCalled();

    const comment = screen.getByLabelText("comment") as HTMLTextAreaElement;
    fireEvent.change(comment, { target: { value: "  Missing details  " } });
    fireEvent.click(screen.getByRole("button", { name: "reject" }));
    await waitFor(() => expect(mocks.execute).toHaveBeenCalledTimes(1));
    expect(mocks.execute).toHaveBeenCalledWith({
      requestId: "req-1",
      action: "REJECT",
      comment: "Missing details",
      clientRequestId: expect.any(String),
    });

    const callbacks = mocks.callbacks.get(actionTokens.decideLeaveAction);
    expect(callbacks?.onSuccess).toBeTypeOf("function");
    act(() => callbacks?.onSuccess?.({ data: undefined }));
    expect(mocks.toastSuccess).toHaveBeenCalledWith("decided");
    expect(mocks.refresh).toHaveBeenCalledTimes(1);
    await waitFor(() =>
      expect(screen.queryByRole("dialog")).not.toBeInTheDocument(),
    );
  });

  it("routes correction decisions through the correction action payload", async () => {
    render(
      createElement(ApprovalDecisionForm, {
        kind: "correction",
        entityId: "correction-1",
      }),
    );
    fireEvent.click(screen.getByRole("button", { name: "decisionTitle" }));
    fireEvent.click(await screen.findByRole("button", { name: "approve" }));
    await waitFor(() => expect(mocks.execute).toHaveBeenCalledTimes(1));
    expect(mocks.execute).toHaveBeenCalledWith({
      correctionId: "correction-1",
      action: "APPROVE",
      comment: undefined,
      clientRequestId: expect.any(String),
    });
  });

  it("routes employment event decisions through the generic workflow task action", async () => {
    render(
      createElement(ApprovalDecisionForm, {
        kind: "employment-event",
        instanceId: "wf-1",
        taskId: "task-1",
        entityId: "event-1",
      }),
    );
    fireEvent.click(screen.getByRole("button", { name: "decisionTitle" }));
    fireEvent.click(await screen.findByRole("button", { name: "approve" }));
    await waitFor(() => expect(mocks.execute).toHaveBeenCalledTimes(1));
    expect(mocks.execute).toHaveBeenCalledWith({
      instanceId: "wf-1",
      taskId: "task-1",
      action: "APPROVE",
      comment: undefined,
    });
  });

  it("keeps the inline decision card on desktop", () => {
    mocks.isMobile = false;
    render(
      createElement(ApprovalDecisionForm, {
        kind: "leave",
        entityId: "req-1",
      }),
    );
    expect(
      screen.queryByRole("button", { name: "decisionTitle" }),
    ).not.toBeInTheDocument();
    expect(screen.getByLabelText("comment")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "approve" })).toBeInTheDocument();
  });
});
