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
      }) as Record<string, string>
    )[key] ?? key,
}));

import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogTitle,
} from "@/components/ui/dialog";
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
});
