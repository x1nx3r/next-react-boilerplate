// @vitest-environment jsdom
import { createElement } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  act,
  cleanup,
  fireEvent,
  render,
  screen,
  waitFor,
  within,
} from "@testing-library/react";
import {
  resolveTableColumns,
  type DataTableColumn,
  type DataTableColumnMeta,
} from "@/lib/table/columns";
import { parseTableQuery, type TableQueryState } from "@/lib/table/query";

const navigation = vi.hoisted(() => ({
  replace: vi.fn(),
  push: vi.fn(),
}));

vi.mock("next/navigation", () => ({
  useRouter: () => ({
    replace: navigation.replace,
    push: navigation.push,
  }),
  usePathname: () => "/admin/users",
}));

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
  const translate = (
    namespace: string | undefined,
    key: string,
    values?: Record<string, unknown>,
  ) => {
    const full = namespace ? `${namespace}.${key}` : key;
    if (full === "table.resultCount") return `${values?.count ?? 0} results`;
    return resolve(full).replace(/\{(\w+)\}/g, (_, name: string) =>
      String(values?.[name] ?? ""),
    );
  };
  return {
    useTranslations: (namespace?: string) => {
      return (key: string, values?: Record<string, unknown>) =>
        translate(namespace, key, values);
    },
  };
});

vi.mock("next-intl/server", async () => {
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
    getTranslations: async (namespace?: string) => {
      return (key: string, values?: Record<string, unknown>) => {
        const full = namespace ? `${namespace}.${key}` : key;
        if (full === "table.resultCount") {
          return `${values?.count ?? 0} results`;
        }
        return resolve(full).replace(/\{(\w+)\}/g, (_, name: string) =>
          String(values?.[name] ?? ""),
        );
      };
    },
  };
});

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

if (!HTMLElement.prototype.scrollIntoView) {
  HTMLElement.prototype.scrollIntoView = () => {};
}

import { DataTable } from "@/components/data-table/data-table";
import { ColumnFilterControl } from "@/components/data-table/filter-controls";

type Row = {
  id: string;
  name: string;
  status: string;
  workDate: string;
  amount: number;
  active: boolean;
};

const STATUS_OPTIONS = [
  { value: "ACTIVE", label: "Active", count: 8 },
  { value: "PENDING", label: "Pending", count: 2 },
];

const COLUMNS: DataTableColumn<Row>[] = [
  {
    key: "name",
    header: "Name",
    type: "text",
    sortKey: "name",
    render: (row) => row.name,
  },
  {
    key: "status",
    header: "Status",
    type: "enum",
    sortKey: "status",
    filter: { kind: "enum", options: STATUS_OPTIONS },
    render: (row) => row.status,
  },
  {
    key: "workDate",
    header: "Work date",
    type: "date",
    sortKey: "workDate",
    render: (row) => row.workDate,
  },
  {
    key: "amount",
    header: "Amount",
    type: "currency",
    sortKey: "amount",
    align: "right",
    filter: { kind: "number", min: 0, max: 1000 },
    render: (row) => row.amount,
  },
  {
    key: "active",
    header: "Active",
    type: "boolean",
    sortKey: "active",
    render: (row) => String(row.active),
  },
  {
    key: "secret",
    header: "Secret",
    type: "text",
    sortKey: "secret",
    masked: true,
    render: () => "••••",
  },
  {
    key: "actions",
    header: "Actions",
    type: "actions",
    sortKey: null,
    filter: false,
    render: () => createElement("button", { type: "button" }, "Open"),
  },
];

const ROWS: Row[] = [
  {
    id: "u1",
    name: "Alice",
    status: "ACTIVE",
    workDate: "2027-01-15",
    amount: 120,
    active: true,
  },
  {
    id: "u2",
    name: "Bobby",
    status: "PENDING",
    workDate: "2027-01-16",
    amount: 240,
    active: false,
  },
  {
    id: "u3",
    name: "Caroline",
    status: "ACTIVE",
    workDate: "2027-01-17",
    amount: 360,
    active: true,
  },
];

const METAS = resolveTableColumns(COLUMNS);

function setUrl(search = "") {
  window.history.replaceState(
    {},
    "",
    `/admin/users${search ? `?${search}` : ""}`,
  );
}

function queryFrom(search: string): TableQueryState {
  return parseTableQuery(new URLSearchParams(search), COLUMNS);
}

async function renderTable(
  search = "",
  options: {
    query?: TableQueryState;
    rows?: Row[];
    quickSearch?: {
      param: string;
      value: string;
      label: string;
      placeholder?: string;
    };
    rowNumberStart?: number;
    resultContextActive?: boolean;
  } = {},
) {
  setUrl(search);
  const query = options.query ?? queryFrom(search);
  const element = await DataTable({
    columns: COLUMNS,
    rows: options.rows ?? ROWS,
    rowKey: (row: Row) => row.id,
    query,
    label: "Users",
    rowHref: (row: Row) => `/admin/users/${row.id}`,
    resultCount: 3,
    quickSearch: options.quickSearch,
    rowNumberStart: options.rowNumberStart,
    resultContextActive: options.resultContextActive,
  });
  return render(element);
}

function metaFor(key: string): DataTableColumnMeta {
  const meta = METAS.find((entry) => entry.key === key);
  if (!meta) throw new Error(`missing column ${key}`);
  return meta;
}

beforeEach(() => {
  navigation.replace.mockReset();
  navigation.push.mockReset();
  setUrl();
});

afterEach(() => {
  cleanup();
  vi.useRealTimers();
});

describe("DataTable shell", () => {
  it("renders sortable headers, typed filter controls, masked columns and clickable rows", async () => {
    await renderTable();
    const table = screen.getByRole("table", { name: "Users" });
    expect(table).toBeInTheDocument();
    expect(screen.queryByText("3 results")).toBeNull();
    expect(
      screen.getByRole("columnheader", { name: "No." }),
    ).toBeInTheDocument();
    const bodyRows = within(table)
      .getAllByRole("row")
      .filter((row) => within(row).queryAllByRole("cell").length > 0);
    expect(
      bodyRows.map((row) => within(row).getAllByRole("cell")[0]?.textContent),
    ).toEqual(["1", "2", "3"]);

    const nameSort = screen.getByRole("button", { name: "Sort by Name" });
    expect(nameSort.closest("th")).toHaveAttribute("aria-sort", "none");
    expect(
      nameSort.closest("th")?.parentElement?.closest("thead"),
    ).not.toBeNull();

    expect(
      screen.getByRole("textbox", { name: "Filter by Name" }),
    ).toBeInTheDocument();
    expect(
      screen.getByRole("button", { name: "Filter by Status" }),
    ).toBeInTheDocument();
    expect(
      screen.getByRole("button", { name: "Filter by Work date" }),
    ).toBeInTheDocument();
    expect(
      screen.getByRole("button", { name: "Filter by Amount" }),
    ).toBeInTheDocument();
    expect(
      screen.getByRole("group", { name: "Filter by Active" }),
    ).toBeInTheDocument();
    expect(screen.getByRole("button", { name: /Filters/ })).toBeInTheDocument();

    const filterRow = screen
      .getByRole("textbox", { name: "Filter by Name" })
      .closest("tr");
    expect(filterRow?.className).toContain("hidden");
    expect(filterRow?.className).toContain("lg:table-row");

    expect(screen.queryByRole("button", { name: "Sort by Secret" })).toBeNull();
    expect(
      screen.queryByRole("textbox", { name: "Filter by Secret" }),
    ).toBeNull();
    expect(
      screen.queryByRole("button", { name: "Sort by Actions" }),
    ).toBeNull();
    expect(
      screen.getByRole("columnheader", { name: "Secret" }),
    ).toBeInTheDocument();

    expect(screen.getByText("Alice")).toBeInTheDocument();
    fireEvent.click(screen.getByText("Alice"));
    expect(navigation.push).toHaveBeenCalledWith("/admin/users/u1");

    navigation.push.mockReset();
    fireEvent.click(screen.getAllByRole("button", { name: "Open" })[0]);
    expect(navigation.push).not.toHaveBeenCalled();
  });

  it("shows the result count only after a search or filter is active", async () => {
    await renderTable("f.status=ACTIVE");
    expect(screen.getByText("3 results")).toHaveAttribute(
      "aria-live",
      "polite",
    );

    cleanup();
    await renderTable("", {
      quickSearch: {
        param: "q",
        value: "alice",
        label: "Search people",
      },
    });
    expect(screen.getByText("3 results")).toBeInTheDocument();

    cleanup();
    await renderTable("", { resultContextActive: true });
    expect(screen.getByText("3 results")).toBeInTheDocument();
  });

  it("continues row numbering from a supplied start number", async () => {
    await renderTable("", { rowNumberStart: 6 });
    const cells = screen.getAllByRole("cell");
    expect(cells[0]?.textContent).toBe("6");
    expect(
      screen.getByRole("columnheader", { name: "No." }),
    ).toBeInTheDocument();
  });

  it("shows the empty state when there are no rows", async () => {
    setUrl();
    const element = await DataTable({
      columns: COLUMNS,
      rows: [] as Row[],
      rowKey: (row: Row) => row.id,
      query: queryFrom(""),
      label: "Users",
    });
    render(element);
    expect(screen.getByText("No results")).toBeInTheDocument();
  });

  it("renders numeric columns right-aligned with tabular numerals", async () => {
    await renderTable();
    const amountCell = screen.getByText("120").closest("td");
    expect(amountCell?.className).toContain("text-right");
    expect(amountCell?.className).toContain("tabular-nums");
  });
});

describe("sortable headers", () => {
  it("cycles ascending, descending and default order while resetting pagination", async () => {
    await renderTable(
      "tab=staff&page=2&cursor=cur&history=hist&sort=name%3Aasc",
    );
    const header = screen
      .getByRole("button", { name: "Sort by Name" })
      .closest("th");
    expect(header).toHaveAttribute("aria-sort", "ascending");
    fireEvent.click(screen.getByRole("button", { name: "Sort by Name" }));
    expect(navigation.replace).toHaveBeenCalledWith(
      "/admin/users?tab=staff&sort=name%3Adesc",
      { scroll: false },
    );

    cleanup();
    await renderTable("tab=staff&sort=name%3Adesc");
    expect(
      screen.getByRole("button", { name: "Sort by Name" }).closest("th"),
    ).toHaveAttribute("aria-sort", "descending");
    fireEvent.click(screen.getByRole("button", { name: "Sort by Name" }));
    expect(navigation.replace).toHaveBeenLastCalledWith(
      "/admin/users?tab=staff",
      { scroll: false },
    );

    cleanup();
    await renderTable("tab=staff&page=3");
    fireEvent.click(screen.getByRole("button", { name: "Sort by Name" }));
    expect(navigation.replace).toHaveBeenLastCalledWith(
      "/admin/users?tab=staff&sort=name%3Aasc",
      { scroll: false },
    );
  });
});

describe("column filter controls", () => {
  it("debounces text filters and flushes on Enter", async () => {
    vi.useFakeTimers();
    await renderTable("tab=staff&page=2&cursor=cur&history=hist");
    const input = screen.getByRole("textbox", { name: "Filter by Name" });
    fireEvent.change(input, { target: { value: "  alice  " } });
    expect(navigation.replace).not.toHaveBeenCalled();
    act(() => {
      vi.advanceTimersByTime(299);
    });
    expect(navigation.replace).not.toHaveBeenCalled();
    act(() => {
      vi.advanceTimersByTime(1);
    });
    expect(navigation.replace).toHaveBeenCalledWith(
      "/admin/users?tab=staff&f.name=alice",
      { scroll: false },
    );

    navigation.replace.mockReset();
    fireEvent.change(input, { target: { value: "bob" } });
    fireEvent.keyDown(input, { key: "Enter" });
    expect(navigation.replace).toHaveBeenCalledWith(
      "/admin/users?tab=staff&f.name=bob",
      { scroll: false },
    );
    act(() => {
      vi.advanceTimersByTime(400);
    });
    expect(navigation.replace).toHaveBeenCalledTimes(1);
  });

  it("syncs the text input when the URL filter is cleared externally", async () => {
    setUrl("f.name=alice");
    const first = await DataTable({
      columns: COLUMNS,
      rows: ROWS,
      rowKey: (row: Row) => row.id,
      query: queryFrom("f.name=alice"),
      label: "Users",
    });
    const { rerender } = render(first);
    const input = screen.getByRole("textbox", { name: "Filter by Name" });
    expect(input).toHaveValue("alice");

    setUrl();
    const second = await DataTable({
      columns: COLUMNS,
      rows: ROWS,
      rowKey: (row: Row) => row.id,
      query: queryFrom(""),
      label: "Users",
    });
    rerender(second);
    expect(input).toHaveValue("");
  });

  it("applies boolean filters from the segmented control", async () => {
    await renderTable("tab=staff&page=2");
    const group = screen.getByRole("group", { name: "Filter by Active" });
    fireEvent.click(within(group).getByRole("button", { name: "Yes" }));
    expect(navigation.replace).toHaveBeenCalledWith(
      "/admin/users?tab=staff&f.active=true",
      { scroll: false },
    );

    cleanup();
    await renderTable("tab=staff&f.active=true");
    const selectedGroup = screen.getByRole("group", {
      name: "Filter by Active",
    });
    expect(
      within(selectedGroup).getByRole("button", { name: "Yes" }),
    ).toHaveAttribute("aria-pressed", "true");
    fireEvent.click(within(selectedGroup).getByRole("button", { name: "Any" }));
    expect(navigation.replace).toHaveBeenLastCalledWith(
      "/admin/users?tab=staff",
      { scroll: false },
    );
  });

  it("toggles multi-select enum options and clears the column filter", () => {
    setUrl("tab=staff");
    const meta = metaFor("status");
    const { getByRole, getByText } = render(
      createElement(ColumnFilterControl, {
        column: meta,
        value: undefined,
        variant: "panel",
      }),
    );
    fireEvent.click(getByRole("checkbox", { name: "Active" }));
    expect(navigation.replace).toHaveBeenLastCalledWith(
      "/admin/users?tab=staff&f.status=ACTIVE",
      { scroll: false },
    );
    fireEvent.click(getByRole("checkbox", { name: "Pending" }));
    expect(navigation.replace).toHaveBeenLastCalledWith(
      "/admin/users?tab=staff&f.status=ACTIVE&f.status=PENDING",
      { scroll: false },
    );
    expect(getByText("8")).toBeInTheDocument();

    cleanup();
    setUrl("tab=staff&f.status=ACTIVE&page=5");
    const selected = render(
      createElement(ColumnFilterControl, {
        column: meta,
        value: { kind: "enum", values: ["ACTIVE"] },
        variant: "panel",
      }),
    );
    expect(selected.getByRole("checkbox", { name: "Active" })).toBeChecked();
    fireEvent.click(selected.getByRole("button", { name: "Clear" }));
    expect(navigation.replace).toHaveBeenLastCalledWith(
      "/admin/users?tab=staff",
      { scroll: false },
    );
  });

  it("searches long option lists in the filter panel", () => {
    setUrl();
    const meta: DataTableColumnMeta = {
      key: "department",
      header: "Department",
      type: "reference",
      sortKey: "department",
      filter: {
        kind: "reference",
        options: [
          { value: "d1", label: "Finance" },
          { value: "d2", label: "People Ops" },
          { value: "d3", label: "Engineering" },
          { value: "d4", label: "Sales" },
          { value: "d5", label: "Marketing" },
          { value: "d6", label: "Legal" },
          { value: "d7", label: "Operations" },
        ],
      },
    };
    const { getByRole, queryByRole } = render(
      createElement(ColumnFilterControl, {
        column: meta,
        value: undefined,
        variant: "panel",
      }),
    );
    const search = getByRole("textbox", { name: "Search options..." });
    fireEvent.change(search, { target: { value: "legal" } });
    expect(getByRole("checkbox", { name: "Legal" })).toBeInTheDocument();
    expect(queryByRole("checkbox", { name: "Finance" })).toBeNull();
  });

  it("opens the desktop enum popover and applies a facet value", async () => {
    await renderTable("tab=staff&page=2");
    fireEvent.click(screen.getByRole("button", { name: "Filter by Status" }));
    const pending = await screen.findByRole("checkbox", { name: "Pending" });
    fireEvent.click(pending);
    expect(navigation.replace).toHaveBeenLastCalledWith(
      "/admin/users?tab=staff&f.status=PENDING",
      { scroll: false },
    );
  });

  it("applies date presets and blocks inverted date ranges", () => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date("2027-01-15T05:00:00.000Z"));
    setUrl("tab=staff");
    const meta = metaFor("workDate");
    const { getByRole, getByLabelText } = render(
      createElement(ColumnFilterControl, {
        column: meta,
        value: undefined,
        variant: "panel",
      }),
    );

    fireEvent.click(getByRole("button", { name: "Last 7 days" }));
    expect(navigation.replace).toHaveBeenLastCalledWith(
      "/admin/users?tab=staff&f.workDate.from=2027-01-09&f.workDate.to=2027-01-15",
      { scroll: false },
    );

    fireEvent.change(getByLabelText("Work date: From"), {
      target: { value: "2027-02-10" },
    });
    fireEvent.change(getByLabelText("Work date: To"), {
      target: { value: "2027-02-01" },
    });
    expect(getByRole("alert")).toHaveTextContent("End must be after start");
    expect(getByRole("button", { name: "Apply" })).toBeDisabled();

    fireEvent.change(getByLabelText("Work date: To"), {
      target: { value: "2027-02-20" },
    });
    expect(getByRole("button", { name: "Apply" })).toBeEnabled();
    navigation.replace.mockReset();
    fireEvent.click(getByRole("button", { name: "Apply" }));
    expect(navigation.replace).toHaveBeenLastCalledWith(
      "/admin/users?tab=staff&f.workDate.from=2027-02-10&f.workDate.to=2027-02-20",
      { scroll: false },
    );
  });

  it("validates number ranges and applies min/max bounds", () => {
    setUrl("tab=staff");
    const meta = metaFor("amount");
    const { getByRole, getByLabelText } = render(
      createElement(ColumnFilterControl, {
        column: meta,
        value: undefined,
        variant: "panel",
      }),
    );
    const minInput = getByLabelText("Amount: Min");
    const maxInput = getByLabelText("Amount: Max");

    fireEvent.change(minInput, { target: { value: "500" } });
    fireEvent.change(maxInput, { target: { value: "100" } });
    expect(getByRole("alert")).toHaveTextContent("End must be after start");
    expect(getByRole("button", { name: "Apply" })).toBeDisabled();

    fireEvent.change(minInput, { target: { value: "-1" } });
    expect(getByRole("alert")).toHaveTextContent(
      "Enter a valid number within range",
    );
    expect(getByRole("button", { name: "Apply" })).toBeDisabled();

    fireEvent.change(minInput, { target: { value: "100" } });
    fireEvent.change(maxInput, { target: { value: "500" } });
    expect(getByRole("button", { name: "Apply" })).toBeEnabled();
    fireEvent.click(getByRole("button", { name: "Apply" }));
    expect(navigation.replace).toHaveBeenLastCalledWith(
      "/admin/users?tab=staff&f.amount.min=100&f.amount.max=500",
      { scroll: false },
    );
  });
});

describe("quick search and custom row rendering", () => {
  it("debounces quick search changes and clears the search param with filters", async () => {
    vi.useFakeTimers();
    await renderTable("tab=staff&page=2&f.name=al", {
      quickSearch: {
        param: "q",
        value: "",
        label: "Search people",
        placeholder: "Code, name or email",
      },
    });
    const input = screen.getByRole("textbox", { name: "Search people" });
    fireEvent.change(input, { target: { value: "  alice  " } });
    expect(navigation.replace).not.toHaveBeenCalled();
    act(() => {
      vi.advanceTimersByTime(300);
    });
    expect(navigation.replace).toHaveBeenCalledWith(
      "/admin/users?tab=staff&f.name=al&q=alice",
      { scroll: false },
    );

    cleanup();
    vi.useRealTimers();
    await renderTable("tab=staff&page=2&f.name=al&q=alice", {
      quickSearch: {
        param: "q",
        value: "alice",
        label: "Search people",
      },
    });
    fireEvent.click(screen.getByRole("button", { name: "Clear filters" }));
    expect(navigation.replace).toHaveBeenLastCalledWith(
      "/admin/users?tab=staff",
      { scroll: false },
    );
  });

  it("renders custom body rows when renderRow is provided", () => {
    setUrl();
    render(
      DataTable({
        columns: COLUMNS,
        rows: ROWS.slice(0, 1),
        rowKey: (row: Row) => row.id,
        query: queryFrom(""),
        label: "Users",
        renderRow: (row: Row, rowNumber: number) =>
          createElement(
            "tr",
            null,
            createElement("td", null, rowNumber),
            createElement("td", { colSpan: 8 }, `Custom ${row.name}`),
          ),
      }),
    );
    expect(screen.getByText("Custom Alice")).toBeInTheDocument();
    expect(screen.getByText("1")).toBeInTheDocument();
    expect(
      screen.getByRole("button", { name: "Sort by Name" }),
    ).toBeInTheDocument();
  });
});

describe("table toolbar", () => {
  it("shows active filter chips and removes one filter or all filters", async () => {
    await renderTable(
      "tab=staff&sort=name%3Aasc&f.name=al&f.status=ACTIVE&f.status=PENDING&page=2&cursor=x",
    );
    const list = screen.getByRole("list", { name: "Active filters" });
    expect(within(list).getByText("Name: al")).toBeInTheDocument();
    expect(
      within(list).getByText("Status: Active, Pending"),
    ).toBeInTheDocument();
    expect(screen.getByRole("button", { name: /Filters/ })).toHaveTextContent(
      "2",
    );

    fireEvent.click(
      screen.getByRole("button", { name: "Remove filter Name: al" }),
    );
    expect(navigation.replace).toHaveBeenLastCalledWith(
      "/admin/users?tab=staff&sort=name%3Aasc&f.status=ACTIVE&f.status=PENDING",
      { scroll: false },
    );

    navigation.replace.mockReset();
    fireEvent.click(screen.getByRole("button", { name: "Clear filters" }));
    expect(navigation.replace).toHaveBeenLastCalledWith(
      "/admin/users?tab=staff&sort=name%3Aasc",
      { scroll: false },
    );
  });

  it("opens the mobile filter sheet with panel controls and closes it", async () => {
    await renderTable("tab=staff&f.status=ACTIVE");
    fireEvent.click(screen.getByRole("button", { name: /Filters/ }));
    const dialog = await screen.findByRole("dialog");
    expect(within(dialog).getByText("Filters")).toBeInTheDocument();
    expect(
      within(dialog).getByText("Filter table results"),
    ).toBeInTheDocument();
    expect(
      within(dialog).getByRole("checkbox", { name: "Active" }),
    ).toBeChecked();
    expect(
      within(dialog).getByRole("textbox", { name: "Name" }),
    ).toBeInTheDocument();

    fireEvent.click(within(dialog).getByRole("button", { name: "Done" }));
    await waitFor(() => {
      expect(screen.queryByRole("dialog")).toBeNull();
    });
  });
});
