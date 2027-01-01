// @vitest-environment jsdom
import { createElement } from "react";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  buildCursorPagination,
  buildTableHref,
  buildTablePageSizeHref,
  clampTablePageSize,
  parseTablePageSize,
} from "@/lib/table/pagination";

const navigation = vi.hoisted(() => ({ push: vi.fn() }));

vi.mock("next/navigation", () => ({
  useRouter: () => ({ push: navigation.push }),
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

vi.mock("next-intl", async () => {
  const fs = await import("node:fs");
  const path = await import("node:path");
  const messages = JSON.parse(
    fs.readFileSync(path.join(process.cwd(), "src/messages/en.json"), "utf8"),
  ) as Record<string, unknown>;
  const resolve = (key: string): string => {
    const value = key
      .split(".")
      .reduce<unknown>(
        (current, segment) =>
          current && typeof current === "object"
            ? (current as Record<string, unknown>)[segment]
            : undefined,
        messages,
      );
    return typeof value === "string" ? value : key;
  };
  return {
    useTranslations: (namespace?: string) => (key: string) =>
      resolve(namespace ? `${namespace}.${key}` : key),
  };
});

import { PageSizeSelector } from "@/components/data-table/page-size-selector";
import { TablePagination } from "@/components/data-table/table-pagination";

afterEach(cleanup);
beforeEach(() => {
  navigation.push.mockReset();
});

describe("table page-size URL helpers", () => {
  it("parses valid integer sizes and falls back for invalid values", () => {
    expect(parseTablePageSize("10", 20)).toBe(10);
    expect(parseTablePageSize(["50", "100"], 20)).toBe(50);
    expect(parseTablePageSize(" 200 ", 20)).toBe(200);
    for (const value of [
      undefined,
      "",
      "0",
      "201",
      "-10",
      "10.5",
      "ten",
      ["abc", "50"],
    ]) {
      expect(parseTablePageSize(value, 20)).toBe(20);
    }
  });

  it("clamps stepper and custom values to safe bounds", () => {
    expect(clampTablePageSize(0, 20)).toBe(1);
    expect(clampTablePageSize(12.9, 20)).toBe(12);
    expect(clampTablePageSize(999, 20)).toBe(200);
    expect(clampTablePageSize(Number.NaN, 20)).toBe(20);
  });

  it("builds page-size hrefs preserving filters while resetting pagination", () => {
    expect(
      buildTablePageSizeHref({
        basePath: "/people",
        baseSearch:
          "f.status=ACTIVE&sort=name%3Aasc&page=3&cursor=cur&history=hist&pageSize=50",
        pageSize: 10,
        defaultPageSize: 20,
      }),
    ).toBe("/people?f.status=ACTIVE&sort=name%3Aasc&pageSize=10");
    expect(
      buildTablePageSizeHref({
        basePath: "/people",
        baseSearch: "f.status=ACTIVE&page=2&pageSize=10",
        pageSize: 20,
        defaultPageSize: 20,
      }),
    ).toBe("/people?f.status=ACTIVE");
    expect(
      buildTablePageSizeHref({
        basePath: "/admin/users",
        pageSize: 20,
        defaultPageSize: 20,
      }),
    ).toBe("/admin/users");
  });
});

describe("cursor pagination helpers", () => {
  it("replaces pagination params while preserving filters and sorts", () => {
    expect(
      buildTableHref({
        basePath: "/people",
        baseSearch:
          "f.status=ACTIVE&sort=name%3Aasc&page=3&cursor=old&history=hist&pageSize=50",
        pageSize: 10,
        defaultPageSize: 20,
        cursor: "next",
        history: ["", "next"],
      }),
    ).toBe(
      "/people?f.status=ACTIVE&sort=name%3Aasc&pageSize=10&cursor=next&history=_%2Cnext",
    );
  });

  it("builds standard and exports-mode cursor links", () => {
    const standard = buildCursorPagination({
      basePath: "/people",
      baseSearch: "f.status=ACTIVE",
      pageSize: 20,
      defaultPageSize: 20,
      cursor: null,
      history: [],
      nextCursor: "cursor-1",
    });
    expect(standard.currentPage).toBe(1);
    expect(standard.previousHref).toBeNull();
    expect(standard.currentHref).toBe("/people?f.status=ACTIVE");
    expect(standard.nextHref).toBe(
      "/people?f.status=ACTIVE&cursor=cursor-1&history=_",
    );

    const second = buildCursorPagination({
      basePath: "/people",
      baseSearch: "f.status=ACTIVE",
      pageSize: 20,
      defaultPageSize: 20,
      cursor: "cursor-1",
      history: [""],
      nextCursor: "cursor-2",
    });
    expect(second.currentPage).toBe(2);
    expect(second.previousHref).toBe("/people?f.status=ACTIVE");
    expect(second.nextHref).toBe(
      "/people?f.status=ACTIVE&cursor=cursor-2&history=_%2Ccursor-1",
    );

    const exportsSecond = buildCursorPagination({
      basePath: "/exports",
      pageSize: 50,
      defaultPageSize: 50,
      cursor: "cursor-1",
      history: [],
      nextCursor: "next-1",
      pageMode: "cursor",
      includeRootInNextHistory: false,
      rootPrevious: true,
    });
    expect(exportsSecond.currentPage).toBe(2);
    expect(exportsSecond.previousHref).toBe("/exports");
    expect(exportsSecond.nextHref).toBe(
      "/exports?cursor=next-1&history=cursor-1",
    );

    const exportsThird = buildCursorPagination({
      basePath: "/exports",
      pageSize: 50,
      defaultPageSize: 50,
      cursor: "next-1",
      history: ["cursor-1"],
      nextCursor: "next-2",
      pageMode: "cursor",
      includeRootInNextHistory: false,
      rootPrevious: true,
    });
    expect(exportsThird.currentPage).toBe(3);
    expect(exportsThird.previousHref).toBe("/exports?cursor=cursor-1");
    expect(exportsThird.nextHref).toBe(
      "/exports?cursor=next-2&history=cursor-1%2Cnext-1",
    );
  });
});

describe("TablePagination", () => {
  function renderPagination(overrides: Record<string, unknown> = {}) {
    render(
      createElement(TablePagination, {
        pageSize: 50,
        defaultPageSize: 50,
        basePath: "/admin/audit",
        baseSearch: "f.action=TEST",
        currentPage: 2,
        currentHref: "/admin/audit?f.action=TEST&page=2",
        previousHref: "/admin/audit?f.action=TEST",
        nextHref: "/admin/audit?f.action=TEST&page=3",
        previousLabel: "Previous",
        nextLabel: "Next",
        pageNumberLabel: "Page 2",
        ariaLabel: "Pagination",
        summary: "10 results",
        ...overrides,
      }),
    );
  }

  it("renders the shared footer with accessible test id, links and summary", () => {
    renderPagination();
    const root = screen.getByTestId("table-pagination");
    expect(root).toBeInTheDocument();
    expect(screen.getByText("10 results")).toBeInTheDocument();
    const nav = screen.getByRole("navigation", { name: "Pagination" });
    expect(nav).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Previous" })).toHaveAttribute(
      "href",
      "/admin/audit?f.action=TEST",
    );
    const page = screen.getByRole("link", { name: "Page 2" });
    expect(page).toHaveAttribute("aria-current", "page");
    expect(page).toHaveTextContent("2");
    expect(screen.getByRole("link", { name: "Next" })).toHaveAttribute(
      "href",
      "/admin/audit?f.action=TEST&page=3",
    );
    expect(
      screen.getByRole("group", { name: "Rows per page presets" }),
    ).toBeInTheDocument();
  });

  it("can hide navigation or the page number while keeping the selector", () => {
    renderPagination({ showNavigation: false });
    expect(screen.getByTestId("table-pagination")).toBeInTheDocument();
    expect(screen.queryByRole("navigation")).toBeNull();
    cleanup();

    renderPagination({ showPageNumber: false });
    expect(screen.queryByRole("link", { name: "Page 2" })).toBeNull();
    expect(screen.getByRole("link", { name: "Previous" })).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Next" })).toBeInTheDocument();
  });
});

describe("PageSizeSelector", () => {
  function renderSelector(pageSize = 50, defaultPageSize = 50) {
    render(
      createElement(PageSizeSelector, {
        pageSize,
        defaultPageSize,
        basePath: "/admin/users",
        baseSearch: "f.status=ACTIVE&cursor=cur&history=hist&page=2",
      }),
    );
  }

  it("renders 10/50/100 presets, steppers and the custom input", () => {
    renderSelector();
    expect(screen.getByText("Rows per page")).toBeInTheDocument();
    const group = screen.getByRole("group", {
      name: "Rows per page presets",
    });
    expect(group).toBeInTheDocument();
    for (const preset of ["10", "50", "100"]) {
      expect(screen.getByRole("link", { name: preset })).toBeInTheDocument();
    }
    expect(screen.getByRole("link", { name: "50" })).toHaveAttribute(
      "aria-current",
      "true",
    );
    expect(screen.getByRole("link", { name: "10" })).toHaveAttribute(
      "href",
      "/admin/users?f.status=ACTIVE&pageSize=10",
    );
    expect(screen.getByRole("link", { name: "50" })).toHaveAttribute(
      "href",
      "/admin/users?f.status=ACTIVE",
    );
    expect(
      screen.getByRole("button", { name: "Fewer rows per page" }),
    ).toBeInTheDocument();
    expect(
      screen.getByRole("button", { name: "More rows per page" }),
    ).toBeInTheDocument();
    expect(
      screen.getByRole("textbox", { name: "Custom rows per page" }),
    ).toHaveValue("50");
    expect(screen.getByRole("button", { name: "Apply" })).toBeDisabled();
  });

  it("steps, applies a custom value and resets pagination", () => {
    renderSelector(50);
    fireEvent.click(
      screen.getByRole("button", { name: "Fewer rows per page" }),
    );
    expect(navigation.push).toHaveBeenLastCalledWith(
      "/admin/users?f.status=ACTIVE&pageSize=40",
      { scroll: false },
    );

    const input = screen.getByRole("textbox", {
      name: "Custom rows per page",
    });
    fireEvent.change(input, { target: { value: "73" } });
    fireEvent.click(screen.getByRole("button", { name: "Apply" }));
    expect(navigation.push).toHaveBeenLastCalledWith(
      "/admin/users?f.status=ACTIVE&pageSize=73",
      { scroll: false },
    );
  });

  it("marks out-of-range custom values invalid and disables apply", () => {
    renderSelector(50);
    const input = screen.getByRole("textbox", {
      name: "Custom rows per page",
    });
    fireEvent.change(input, { target: { value: "999" } });
    expect(input).toHaveAttribute("aria-invalid", "true");
    expect(screen.getByRole("button", { name: "Apply" })).toBeDisabled();
    expect(navigation.push).not.toHaveBeenCalled();
  });
});
