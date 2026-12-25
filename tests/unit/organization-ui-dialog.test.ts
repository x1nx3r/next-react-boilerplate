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
  createMaster: { token: "createMaster" },
  updateMaster: { token: "updateMaster" },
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
vi.mock("@/lib/people/ui-org-actions", () => ({
  createOrgUnitAction: {},
  updateOrgUnitAction: {},
  archiveOrgUnitAction: {},
  createPositionAction: {},
  updatePositionAction: {},
  archivePositionAction: {},
  createMasterValueAction: actionTokens.createMaster,
  updateMasterValueAction: actionTokens.updateMaster,
  archiveMasterValueAction: {},
}));

import { MasterDialog } from "@/components/organization/master-dialog";
import type { MasterValueOption } from "@/components/organization/types";

const master: MasterValueOption = {
  id: "master-1",
  type: "LEVEL",
  code: "L2",
  name: "Senior",
  rank: 2,
  description: null,
  parentId: null,
  active: true,
};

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
  mocks.execute.mockClear();
});

describe("master dialog render", () => {
  it("opens the create dialog with a null rank default without throwing", () => {
    render(
      createElement(MasterDialog, {
        mode: "create",
        type: "LEVEL",
        values: [],
      }),
    );
    fireEvent.click(screen.getByRole("button", { name: "create" }));
    const rank = screen.getByLabelText("rank") as HTMLInputElement;
    expect(rank).toBeInTheDocument();
    expect(rank.value).toBe("");
    expect(screen.getByText("createTitle")).toBeInTheDocument();
  });

  it("opens the edit dialog with a numeric rank default without throwing", () => {
    render(
      createElement(MasterDialog, {
        mode: "edit",
        type: "LEVEL",
        master,
        values: [master],
      }),
    );
    fireEvent.click(screen.getByRole("button", { name: "common.edit" }));
    const rank = screen.getByLabelText("rank") as HTMLInputElement;
    expect(rank).toBeInTheDocument();
    expect(rank.value).toBe("2");
    expect(screen.getByText("editTitle")).toBeInTheDocument();
  });

  it("submits the new master type after the type prop changes", async () => {
    const { rerender } = render(
      createElement(MasterDialog, {
        mode: "create",
        type: "JOB_FAMILY",
        values: [],
      }),
    );
    rerender(
      createElement(MasterDialog, {
        mode: "create",
        type: "LEVEL",
        values: [],
      }),
    );
    fireEvent.click(screen.getByRole("button", { name: "create" }));
    fireEvent.change(screen.getByLabelText("code"), {
      target: { value: "LVL-9" },
    });
    fireEvent.change(screen.getByLabelText("name"), {
      target: { value: "Level 9" },
    });
    fireEvent.click(screen.getByRole("button", { name: "submitCreate" }));
    await waitFor(() => expect(mocks.execute).toHaveBeenCalledTimes(1));
    expect(mocks.execute).toHaveBeenCalledWith(
      expect.objectContaining({
        type: "LEVEL",
        code: "LVL-9",
        name: "Level 9",
        rank: null,
      }),
    );
  });

  it("clears a stale server error when the type prop changes", () => {
    const { rerender } = render(
      createElement(MasterDialog, {
        mode: "create",
        type: "JOB_FAMILY",
        values: [],
      }),
    );
    fireEvent.click(screen.getByRole("button", { name: "create" }));
    const callbacks = mocks.callbacks.get(actionTokens.createMaster);
    expect(callbacks?.onError).toBeDefined();
    act(() => {
      callbacks?.onError?.({
        error: { serverError: "organization.errors.MASTER_IN_USE" },
      });
    });
    expect(
      screen.getByText("organization.errors.MASTER_IN_USE"),
    ).toBeInTheDocument();
    rerender(
      createElement(MasterDialog, {
        mode: "create",
        type: "LEVEL",
        values: [],
      }),
    );
    expect(
      screen.queryByText("organization.errors.MASTER_IN_USE"),
    ).not.toBeInTheDocument();
  });

  it("resets typed form state when the values prop changes with the same type", () => {
    const { rerender } = render(
      createElement(MasterDialog, {
        mode: "create",
        type: "LEVEL",
        values: [],
      }),
    );
    fireEvent.click(screen.getByRole("button", { name: "create" }));
    fireEvent.change(screen.getByLabelText("code"), {
      target: { value: "KEEP" },
    });
    expect((screen.getByLabelText("code") as HTMLInputElement).value).toBe(
      "KEEP",
    );
    rerender(
      createElement(MasterDialog, {
        mode: "create",
        type: "LEVEL",
        values: [master],
      }),
    );
    expect((screen.getByLabelText("code") as HTMLInputElement).value).toBe("");
  });
});
