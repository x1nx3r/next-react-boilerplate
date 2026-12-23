// @vitest-environment jsdom
import { createElement } from "react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";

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
vi.mock("@/lib/people/ui-org-actions", () => ({
  createOrgUnitAction: {},
  updateOrgUnitAction: {},
  archiveOrgUnitAction: {},
  createPositionAction: {},
  updatePositionAction: {},
  archivePositionAction: {},
  createMasterValueAction: {},
  updateMasterValueAction: {},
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
});
