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
const mocks = vi.hoisted(() => ({
  execute: vi.fn(),
  push: vi.fn(),
  refresh: vi.fn(),
  downloadSignedExport: vi.fn(),
  toastSuccess: vi.fn(),
  toastError: vi.fn(),
  callbacks: new Map<
    unknown,
    {
      onSuccess?: (arg: { data?: unknown }) => void | Promise<void>;
      onError?: (arg: { error: { serverError?: string } }) => void;
    }
  >(),
}));
const actionTokens = vi.hoisted(() => ({
  requestExportAction: { token: "requestExport" },
  createSavedViewAction: { token: "createSavedView" },
  updateSavedViewAction: { token: "updateSavedView" },
  deleteSavedViewAction: { token: "deleteSavedView" },
  createExportDownloadTokenAction: { token: "createExportDownloadToken" },
}));
vi.mock("next/navigation", () => ({
  useRouter: () => ({ refresh: mocks.refresh, push: mocks.push }),
}));
vi.mock("next/link", () => ({
  default: (props: Record<string, unknown>) =>
    createElement("a", props, props.children as never),
}));
vi.mock("next-safe-action/hooks", () => ({
  useAction: (
    action: unknown,
    options?: {
      onSuccess?: (arg: { data?: unknown }) => void | Promise<void>;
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
  toast: { success: mocks.toastSuccess, error: mocks.toastError },
}));
vi.mock("@/lib/reporting/ui-actions", () => ({
  requestExportAction: actionTokens.requestExportAction,
  createSavedViewAction: actionTokens.createSavedViewAction,
  updateSavedViewAction: actionTokens.updateSavedViewAction,
  deleteSavedViewAction: actionTokens.deleteSavedViewAction,
  createExportDownloadTokenAction: actionTokens.createExportDownloadTokenAction,
}));
vi.mock("@/components/reporting/signed-download", () => ({
  downloadSignedExport: mocks.downloadSignedExport,
}));
import { ExportDownloadButton } from "@/components/reporting/export-download-button";
import { ExportRequestDialog } from "@/components/reporting/export-request-dialog";
import { ReportFiltersForm } from "@/components/reporting/report-filters-form";
import {
  DeleteSavedViewButton,
  SavedViewDialog,
} from "@/components/reporting/saved-view-dialogs";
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
  mocks.push.mockClear();
  mocks.refresh.mockClear();
  mocks.downloadSignedExport.mockReset();
  mocks.toastSuccess.mockClear();
  mocks.toastError.mockClear();
  mocks.callbacks.clear();
});
describe("saved view dialog runtime state", () => {
  it("opens the create dialog with clean defaults and submits a client_request_id", async () => {
    render(
      createElement(SavedViewDialog, {
        mode: "create",
        reportKey: "employee.headcount",
        filters: { status: "ACTIVE" },
        canShare: false,
      }),
    );
    fireEvent.click(screen.getByRole("button", { name: "views.create" }));
    const name = screen.getByLabelText("views.name") as HTMLInputElement;
    expect(name.value).toBe("");
    fireEvent.change(name, { target: { value: "  Active staff  " } });
    fireEvent.click(screen.getByRole("button", { name: "views.save" }));
    await waitFor(() => expect(mocks.execute).toHaveBeenCalledTimes(1));
    expect(mocks.execute).toHaveBeenCalledWith(
      expect.objectContaining({
        reportKey: "employee.headcount",
        name: "Active staff",
        visibility: "PRIVATE",
        filters: { status: "ACTIVE" },
        client_request_id: expect.any(String),
      }),
    );
  });
  it("clears a stale server error when the target report changes", () => {
    const { rerender } = render(
      createElement(SavedViewDialog, {
        mode: "create",
        reportKey: "employee.headcount",
        filters: {},
        canShare: false,
      }),
    );
    fireEvent.click(screen.getByRole("button", { name: "views.create" }));
    act(() => {
      mocks.callbacks.get(actionTokens.createSavedViewAction)?.onError?.({
        error: { serverError: "errors.REPORT_VIEW_CONFLICT" },
      });
    });
    expect(screen.getByText("errors.REPORT_VIEW_CONFLICT")).toBeInTheDocument();
    rerender(
      createElement(SavedViewDialog, {
        mode: "create",
        reportKey: "leave.balances",
        filters: {},
        canShare: false,
      }),
    );
    expect(
      screen.queryByText("errors.REPORT_VIEW_CONFLICT"),
    ).not.toBeInTheDocument();
  });
  it("loads edit defaults and submits the nested update action", async () => {
    render(
      createElement(SavedViewDialog, {
        mode: "edit",
        reportKey: "employee.headcount",
        target: {
          id: "view-1",
          name: "Existing view",
          visibility: "PRIVATE",
          updatedAt: "2026-01-01T00:00:00.000Z",
        },
        canShare: false,
      }),
    );
    fireEvent.click(screen.getByRole("button", { name: "views.edit" }));
    const name = screen.getByLabelText("views.name") as HTMLInputElement;
    expect(name.value).toBe("Existing view");
    fireEvent.change(name, { target: { value: "Renamed view" } });
    fireEvent.click(screen.getByRole("button", { name: "views.saveChanges" }));
    await waitFor(() => expect(mocks.execute).toHaveBeenCalledTimes(1));
    expect(mocks.execute).toHaveBeenCalledWith(
      expect.objectContaining({
        reportKey: "employee.headcount",
        viewId: "view-1",
        name: "Renamed view",
        visibility: "PRIVATE",
        client_request_id: expect.any(String),
      }),
    );
  });
  it("opens the delete confirmation dialog and sends an idempotent delete", () => {
    render(
      createElement(DeleteSavedViewButton, {
        reportKey: "employee.headcount",
        viewId: "view-1",
        viewName: "Existing view",
      }),
    );
    fireEvent.click(screen.getByRole("button", { name: "views.delete" }));
    expect(screen.getByText("views.deleteTitle")).toBeInTheDocument();
    fireEvent.click(
      screen.getByRole("button", { name: "views.deleteConfirm" }),
    );
    expect(mocks.execute).toHaveBeenCalledWith(
      expect.objectContaining({
        reportKey: "employee.headcount",
        viewId: "view-1",
        client_request_id: expect.any(String),
      }),
    );
  });
});
describe("export request dialog runtime state", () => {
  it("submits the report, format, filters and client_request_id", async () => {
    render(
      createElement(ExportRequestDialog, {
        reportKey: "employee.headcount",
        reportTitle: "Headcount",
        filters: { status: "ACTIVE" },
      }),
    );
    fireEvent.click(screen.getByRole("button", { name: "export.trigger" }));
    expect(screen.getByText("Headcount")).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "export.submit" }));
    await waitFor(() => expect(mocks.execute).toHaveBeenCalledTimes(1));
    expect(mocks.execute).toHaveBeenCalledWith(
      expect.objectContaining({
        reportKey: "employee.headcount",
        format: "XLSX",
        filters: { status: "ACTIVE" },
        client_request_id: expect.any(String),
      }),
    );
  });
  it("renders a disabled trigger with a reason when unavailable", () => {
    render(
      createElement(ExportRequestDialog, {
        reportKey: "employee.headcount",
        filters: {},
        disabled: true,
        disabledReason: "export.requiresExportPermission",
      }),
    );
    const button = screen.getByRole("button", { name: "export.trigger" });
    expect(button).toBeDisabled();
    expect(button).toHaveAttribute("title", "export.requiresExportPermission");
  });
});
describe("export download button runtime state", () => {
  it("requests a signed token and downloads sessionlessly", async () => {
    mocks.downloadSignedExport.mockResolvedValue({
      ok: true,
      fileName: "report.xlsx",
    });
    render(
      createElement(ExportDownloadButton, {
        exportJobId: "job-1",
        ready: true,
      }),
    );
    fireEvent.click(screen.getByRole("button", { name: "exports.download" }));
    expect(mocks.execute).toHaveBeenCalledWith(
      expect.objectContaining({
        exportJobId: "job-1",
        client_request_id: expect.any(String),
      }),
    );
    await act(async () => {
      await mocks.callbacks
        .get(actionTokens.createExportDownloadTokenAction)
        ?.onSuccess?.({
          data: {
            url: "/api/v1/files/token-1",
            expiresAt: "2026-01-01T00:05:00.000Z",
          },
        });
    });
    await waitFor(() =>
      expect(mocks.downloadSignedExport).toHaveBeenCalledWith(
        "/api/v1/files/token-1",
      ),
    );
    expect(mocks.toastSuccess).toHaveBeenCalledWith(
      "exports.messages.downloadStarted",
    );
  });
  it("disables the button for expired or unfinished artifacts", () => {
    render(
      createElement(ExportDownloadButton, {
        exportJobId: "job-2",
        ready: false,
        disabledReason: "exports.expiredTitle",
      }),
    );
    const button = screen.getByRole("button", { name: "exports.download" });
    expect(button).toBeDisabled();
    expect(button).toHaveAttribute("title", "exports.expiredTitle");
  });
});
describe("report filters form runtime state", () => {
  it("resets when filter props change and pushes whitelisted query params", async () => {
    const { rerender } = render(
      createElement(ReportFiltersForm, {
        reportKey: "employee.headcount",
        filterKeys: ["status", "from"],
        defaultValues: { status: "ACTIVE" },
      }),
    );
    const status = screen.getByLabelText("filters.status") as HTMLInputElement;
    expect(status.value).toBe("ACTIVE");
    rerender(
      createElement(ReportFiltersForm, {
        reportKey: "employee.headcount",
        filterKeys: ["status", "from"],
        defaultValues: { status: "PROBATION", from: "2026-01-01" },
      }),
    );
    await waitFor(() =>
      expect(
        (screen.getByLabelText("filters.status") as HTMLInputElement).value,
      ).toBe("PROBATION"),
    );
    fireEvent.click(
      screen.getByRole("button", { name: "detail.applyFilters" }),
    );
    await waitFor(() =>
      expect(mocks.push).toHaveBeenCalledWith(
        "/reports/employee.headcount?status=PROBATION&from=2026-01-01",
      ),
    );
  });
  it("renders without throwing for a report with no visible filters", () => {
    render(
      createElement(ReportFiltersForm, {
        reportKey: "employee.headcount",
        filterKeys: [],
        defaultValues: {},
      }),
    );
    expect(
      screen.getByRole("button", { name: "detail.applyFilters" }),
    ).toBeInTheDocument();
  });
});
