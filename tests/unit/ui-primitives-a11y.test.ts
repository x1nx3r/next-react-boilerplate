// @vitest-environment jsdom
import { createElement } from "react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { cleanup, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";

vi.mock("next-intl", () => ({
  useTranslations: () => (key: string) =>
    (
      ({
        close: "Tutup",
        loading: "Memuat...",
        toggleSidebar: "Alih sidebar",
        openMenu: "Buka menu",
        previous: "Sebelumnya",
        next: "Berikutnya",
        pagination: "Navigasi halaman",
        breadcrumb: "Jejak navigasi",
        pageNumber: "Halaman {page}",
      }) as Record<string, string>
    )[key] ?? key,
}));
vi.mock("next/link", async () => {
  const React = await import("react");
  return {
    default: ({
      href,
      children,
      ...props
    }: {
      href?: string;
      children?: React.ReactNode;
      [key: string]: unknown;
    }) => React.createElement("a", { href: href ?? "", ...props }, children),
  };
});

import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogTitle,
} from "@/components/ui/dialog";
import { Breadcrumb } from "@/components/ui/breadcrumb";
import {
  Pagination,
  PaginationContent,
  PaginationItem,
  PaginationLink,
  PaginationNext,
  PaginationPrevious,
} from "@/components/ui/pagination";
import { Spinner } from "@/components/ui/spinner";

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

afterEach(cleanup);

function renderDialog() {
  return render(
    createElement(
      Dialog,
      { open: true, onOpenChange: () => {} },
      createElement(
        DialogContent,
        { showCloseButton: true },
        createElement(DialogTitle, null, "Judul"),
        createElement(DialogDescription, null, "Deskripsi"),
        createElement("button", { type: "button" }, "Aksi satu"),
        createElement("button", { type: "button" }, "Aksi dua"),
      ),
    ),
  );
}

describe("W8.D dialog and spinner accessibility", () => {
  it("labels the dialog close button through i18n", () => {
    renderDialog();
    expect(screen.getByRole("dialog")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Tutup" })).toBeInTheDocument();
    expect(screen.getByRole("heading", { name: "Judul" })).toBeInTheDocument();
  });

  it("keeps keyboard focus trapped inside the dialog while tabbing", async () => {
    const user = userEvent.setup();
    renderDialog();
    const dialog = screen.getByRole("dialog");
    expect(dialog.contains(document.activeElement)).toBe(true);
    for (let index = 0; index < 6; index += 1) {
      await user.tab();
      expect(dialog.contains(document.activeElement)).toBe(true);
    }
    await user.tab({ shift: true });
    expect(dialog.contains(document.activeElement)).toBe(true);
  });

  it("announces the spinner with the localized loading label", () => {
    render(createElement(Spinner));
    const status = screen.getByRole("status");
    expect(status).toHaveAttribute("aria-label", "Memuat...");
    expect(status.querySelector("svg")).toHaveAttribute("aria-hidden", "true");
  });

  it("renders localized pagination link labels and current-page aria-current", () => {
    render(
      createElement(
        Pagination,
        null,
        createElement(
          PaginationContent,
          null,
          createElement(
            PaginationItem,
            null,
            createElement(PaginationPrevious, { href: "/exports?cursor=prev" }),
          ),
          createElement(
            PaginationItem,
            null,
            createElement(
              PaginationLink,
              {
                href: "/exports?page=2",
                isActive: true,
                "aria-label": "Halaman 2",
              },
              "2",
            ),
          ),
          createElement(
            PaginationItem,
            null,
            createElement(PaginationNext, { href: "/exports?cursor=next" }),
          ),
        ),
      ),
    );
    const previous = screen.getByRole("link", { name: "Sebelumnya" });
    expect(previous).toHaveAttribute("href", "/exports?cursor=prev");
    expect(previous).toHaveTextContent("Sebelumnya");
    const next = screen.getByRole("link", { name: "Berikutnya" });
    expect(next).toHaveAttribute("href", "/exports?cursor=next");
    expect(next).toHaveTextContent("Berikutnya");
    expect(screen.getByRole("link", { name: "Halaman 2" })).toHaveAttribute(
      "aria-current",
      "page",
    );
    expect(
      screen.getByRole("navigation", { name: "Navigasi halaman" }),
    ).toBeInTheDocument();
  });

  it("labels the breadcrumb landmark from i18n, not English", () => {
    render(createElement(Breadcrumb));
    expect(
      screen.getByRole("navigation", { name: "Jejak navigasi" }),
    ).toBeInTheDocument();
    expect(screen.queryByRole("navigation", { name: "breadcrumb" })).toBeNull();
  });

  it("renders disabled pagination controls without links when no href exists", () => {
    render(
      createElement(
        Pagination,
        null,
        createElement(
          PaginationContent,
          null,
          createElement(
            PaginationItem,
            null,
            createElement(PaginationPrevious, {
              "aria-label": "disabled prev",
            }),
          ),
          createElement(
            PaginationItem,
            null,
            createElement(PaginationNext, { "aria-label": "disabled next" }),
          ),
        ),
      ),
    );
    expect(
      screen.getByRole("button", { name: "disabled prev" }),
    ).toBeDisabled();
    expect(
      screen.getByRole("button", { name: "disabled next" }),
    ).toBeDisabled();
    expect(screen.queryAllByRole("link")).toHaveLength(0);
  });
});
