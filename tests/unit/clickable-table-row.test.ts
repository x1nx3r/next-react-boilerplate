// @vitest-environment jsdom
import { createElement, type ComponentType } from "react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";

const push = vi.hoisted(() => vi.fn());
vi.mock("next/navigation", () => ({
  useRouter: () => ({ push }),
}));

import { ClickableTableRow } from "@/components/common/clickable-table-row";

const Row = ClickableTableRow as ComponentType<{ href?: string | null }>;

afterEach(() => {
  cleanup();
  push.mockReset();
});

function renderRow(href: string | null = "/people/emp-1") {
  render(
    createElement(
      "table",
      null,
      createElement(
        "tbody",
        null,
        createElement(
          Row,
          { href },
          createElement("td", { key: "summary" }, "Summary cell"),
          createElement(
            "td",
            { key: "actions" },
            createElement("button", { type: "button" }, "Edit"),
            createElement("a", { href: "/people/other" }, "Profile link"),
          ),
        ),
      ),
    ),
  );
}

describe("ClickableTableRow", () => {
  it("navigates when a non-interactive cell is clicked", () => {
    renderRow();
    const row = screen.getByText("Summary cell").closest("tr");
    expect(row).not.toBeNull();
    expect(row?.className).toContain("cursor-pointer");
    fireEvent.click(screen.getByText("Summary cell"));
    expect(push).toHaveBeenCalledWith("/people/emp-1");
  });

  it("keeps nested links and buttons working without row navigation", () => {
    renderRow();
    fireEvent.click(screen.getByRole("button", { name: "Edit" }));
    const link = screen.getByRole("link", { name: "Profile link" });
    link.addEventListener("click", (event) => event.preventDefault());
    fireEvent.click(link);
    expect(push).not.toHaveBeenCalled();
  });

  it("ignores modifier clicks and rows without a destination", () => {
    renderRow();
    fireEvent.click(screen.getByText("Summary cell"), { ctrlKey: true });
    expect(push).not.toHaveBeenCalled();
    cleanup();
    renderRow(null);
    fireEvent.click(screen.getByText("Summary cell"));
    expect(push).not.toHaveBeenCalled();
    expect(
      screen.getByText("Summary cell").closest("tr")?.className,
    ).not.toContain("cursor-pointer");
  });
});
