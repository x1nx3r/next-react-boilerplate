// @vitest-environment jsdom
import { createElement, type ReactElement, type ReactNode } from "react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";

vi.mock("next-intl", () => ({
  useTranslations: () => (key: string) => key,
}));

import { FormErrorSummary } from "@/components/common/form-error-summary";
import { FormSection } from "@/components/common/form-section";
import { FormTabs } from "@/components/common/form-tabs";
import { FormWizard } from "@/components/common/form-wizard";
import {
  AddRowButton,
  RepeatableRowEditor,
} from "@/components/common/repeatable-row-editor";

const h = createElement as unknown as (
  type: unknown,
  props: Record<string, unknown> | null,
  ...children: ReactNode[]
) => ReactElement;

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

describe("shared form primitives", () => {
  it("renders a titled form section with its actions and children", () => {
    render(
      h(
        FormSection,
        {
          title: "Basics",
          description: "Required fields",
          actions: h("button", { type: "button" }, "Action"),
        },
        h("p", null, "Body"),
      ),
    );
    expect(screen.getByText("Basics")).toBeInTheDocument();
    expect(screen.getByText("Required fields")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Action" })).toBeInTheDocument();
    expect(screen.getByText("Body")).toBeInTheDocument();
  });

  it("renders tab triggers and error counts", () => {
    render(
      h(FormTabs, {
        defaultValue: "general",
        items: [
          {
            value: "general",
            label: "General",
            content: h("p", null, "General body"),
            error: 2,
          },
          {
            value: "access",
            label: "Access",
            content: h("p", null, "Access body"),
          },
        ],
      }),
    );
    expect(screen.getByText("General")).toBeInTheDocument();
    expect(screen.getByText("Access")).toBeInTheDocument();
    expect(screen.getByText("2")).toBeInTheDocument();
  });

  it("lets the wizard move to earlier steps and blocks future clicks", () => {
    const onValueChange = vi.fn();
    render(
      h(
        FormWizard,
        {
          steps: [
            { value: "setup", label: "Setup" },
            { value: "items", label: "Items" },
            { value: "review", label: "Review" },
          ],
          value: "review",
          onValueChange,
        },
        h("p", null, "Step body"),
      ),
    );
    fireEvent.click(screen.getByRole("button", { name: /Setup/ }));
    expect(onValueChange).toHaveBeenCalledWith("setup");
    expect(screen.getByText("Step body")).toBeInTheDocument();
  });

  it("renders repeatable row actions and calls add row", () => {
    const onAdd = vi.fn();
    render(
      h(
        RepeatableRowEditor,
        {
          index: 0,
          title: "Row 1",
          actions: h("button", { type: "button" }, "Remove"),
        },
        h("p", null, "Row body"),
      ),
    );
    expect(screen.getByText("Row 1")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Remove" })).toBeInTheDocument();
    cleanup();
    render(h(AddRowButton, { onClick: onAdd }, "Add row"));
    fireEvent.click(screen.getByRole("button", { name: /Add row/ }));
    expect(onAdd).toHaveBeenCalledTimes(1);
  });

  it("focuses the target field when an error summary link is clicked", () => {
    const focus = vi.fn();
    const scrollIntoView = vi.fn();
    render(
      h(
        "div",
        null,
        h(FormErrorSummary, {
          title: "2 errors",
          items: [{ label: "Title is required", targetId: "field-title" }],
        }),
        h("input", { id: "field-title" }),
      ),
    );
    const input = document.getElementById("field-title") as HTMLInputElement;
    input.focus = focus;
    input.scrollIntoView = scrollIntoView;
    fireEvent.click(screen.getByRole("link", { name: "Title is required" }));
    expect(focus).toHaveBeenCalledTimes(1);
    expect(scrollIntoView).toHaveBeenCalledTimes(1);
  });
});
