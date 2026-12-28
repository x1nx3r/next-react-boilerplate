// @vitest-environment jsdom
import { createElement } from "react";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";

const push = vi.hoisted(() => vi.fn());
vi.mock("next/navigation", () => ({
  useRouter: () => ({ push }),
}));

import { PerformanceEmployeePicker } from "@/components/performance/employee-picker";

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

const options = [
  { id: "emp-1", label: "STC-00001 — Alice" },
  { id: "emp-2", label: "STC-00002 — Bob" },
];

afterEach(() => {
  cleanup();
  push.mockClear();
});

describe("performance employee picker", () => {
  it("searches and reports controlled selections", () => {
    const onValueChange = vi.fn();
    render(
      createElement(PerformanceEmployeePicker, {
        options,
        value: "emp-1",
        onValueChange,
        placeholder: "Select employee",
        searchPlaceholder: "Search",
        emptyLabel: "No results",
      }),
    );
    const trigger = screen.getByRole("combobox");
    expect(trigger.textContent).toContain("Alice");
    fireEvent.click(trigger);
    const search = screen.getByPlaceholderText("Search");
    fireEvent.change(search, { target: { value: "bob" } });
    expect(
      screen.queryByRole("option", { name: /Alice/ }),
    ).not.toBeInTheDocument();
    fireEvent.click(screen.getByRole("option", { name: /Bob/ }));
    expect(onValueChange).toHaveBeenCalledWith("emp-2");
    expect(push).not.toHaveBeenCalled();
  });

  it("navigates when used as a route picker", () => {
    render(
      createElement(PerformanceEmployeePicker, {
        options,
        value: "emp-1",
        basePath: "/performance/career",
        label: "Select employee",
        placeholder: "Select employee",
        searchPlaceholder: "Search",
        emptyLabel: "No results",
      }),
    );
    fireEvent.click(screen.getByRole("combobox"));
    fireEvent.click(screen.getByRole("option", { name: /Bob/ }));
    expect(push).toHaveBeenCalledWith("/performance/career?employeeId=emp-2");
  });
});
