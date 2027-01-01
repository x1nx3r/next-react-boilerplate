import { describe, expect, it } from "vitest";
import {
  resolveColumnFilter,
  resolveColumnMeta,
  resolveColumnSortKey,
  resolveTableColumns,
  type DataTableColumn,
} from "@/lib/table/columns";
import {
  applyTableQuery,
  clearAllTableFilterParams,
  clearTableFilterParam,
  countActiveTableFilters,
  getTableBooleanFilter,
  getTableDateRangeFilter,
  getTableListFilter,
  getTableNumberRangeFilter,
  getTableTextFilter,
  hasActiveTableFilters,
  parseTableQuery,
  resetTablePaginationParams,
  setTableFilterParam,
  setTableSortParam,
  tableQueryString,
  type TableQueryState,
} from "@/lib/table/query";
import {
  getActiveTableFilters,
  summarizeFilterValue,
} from "@/lib/table/summary";
import {
  applyDatePreset,
  DATE_PRESETS,
  isValidDateTimeString,
  isValidDateString,
  isRangeOrdered,
  todayDateString,
} from "@/lib/table/temporal";

type Row = { id: string };

const STATUS_OPTIONS = [
  { value: "ACTIVE", label: "Active", count: 8 },
  { value: "PENDING", label: "Pending", count: 2 },
] as const;

const COLUMNS: DataTableColumn<Row>[] = [
  {
    key: "name",
    header: "Name",
    type: "text",
    sortKey: "name",
    render: (row) => row.id,
  },
  {
    key: "code",
    header: "Code",
    type: "code",
    sortKey: "code",
    render: (row) => row.id,
  },
  {
    key: "status",
    header: "Status",
    type: "enum",
    sortKey: "status",
    filter: { kind: "enum", options: STATUS_OPTIONS },
    render: (row) => row.id,
  },
  {
    key: "department",
    header: "Department",
    type: "reference",
    sortKey: "department",
    filter: {
      kind: "reference",
      options: [
        { value: "dept-1", label: "People Ops" },
        { value: "dept-2", label: "Finance" },
      ],
    },
    render: (row) => row.id,
  },
  {
    key: "workDate",
    header: "Work date",
    type: "date",
    sortKey: "workDate",
    render: (row) => row.id,
  },
  {
    key: "clockIn",
    header: "Clock in",
    type: "datetime",
    sortKey: "clockIn",
    render: (row) => row.id,
  },
  {
    key: "amount",
    header: "Amount",
    type: "currency",
    sortKey: "amount",
    filter: { kind: "number", min: 0, max: 1000 },
    render: (row) => row.id,
  },
  {
    key: "active",
    header: "Active",
    type: "boolean",
    sortKey: "active",
    render: (row) => row.id,
  },
  {
    key: "notes",
    header: "Notes",
    type: "longText",
    sortKey: null,
    render: (row) => row.id,
  },
  {
    key: "score",
    header: "Score",
    type: "computed",
    sortKey: "score",
    filter: { kind: "number" },
    render: (row) => row.id,
  },
  {
    key: "secret",
    header: "Secret",
    type: "text",
    sortKey: "secret",
    masked: true,
    render: (row) => row.id,
  },
  {
    key: "actions",
    header: "Actions",
    type: "actions",
    sortKey: "id",
    filter: false,
    render: (row) => row.id,
  },
  {
    key: "rawMasked",
    header: "Raw",
    type: "masked",
    sortKey: "raw",
    render: (row) => row.id,
  },
];

const METAS = resolveTableColumns(COLUMNS);

function queryFrom(search: string): TableQueryState {
  return parseTableQuery(new URLSearchParams(search), COLUMNS);
}

describe("typed table column contract", () => {
  it("derives default filters from column types and strips renderers from metadata", () => {
    const metaByKey = new Map(METAS.map((meta) => [meta.key, meta]));
    expect(metaByKey.get("name")?.filter).toEqual({ kind: "text" });
    expect(metaByKey.get("code")?.filter).toEqual({ kind: "text" });
    expect(metaByKey.get("status")?.filter).toEqual({
      kind: "enum",
      options: STATUS_OPTIONS,
    });
    expect(metaByKey.get("workDate")?.filter).toEqual({ kind: "date" });
    expect(metaByKey.get("clockIn")?.filter).toEqual({ kind: "datetime" });
    expect(metaByKey.get("amount")?.filter).toEqual({
      kind: "number",
      min: 0,
      max: 1000,
    });
    expect(metaByKey.get("active")?.filter).toEqual({ kind: "boolean" });
    expect(metaByKey.get("notes")?.filter).toEqual({ kind: "text" });
    expect(metaByKey.get("score")?.filter).toEqual({ kind: "number" });
    expect(metaByKey.get("actions")?.filter).toBeNull();
    expect(metaByKey.get("rawMasked")?.filter).toBeNull();
    expect(metaByKey.get("secret")?.filter).toBeNull();
    expect("render" in (METAS[0] as Record<string, unknown>)).toBe(false);
  });

  it("requires explicit filters for enum/reference/computed and respects disabled or masked columns", () => {
    expect(
      resolveColumnFilter({
        type: "enum",
        filter: { kind: "enum", options: STATUS_OPTIONS },
      }),
    ).toEqual({ kind: "enum", options: STATUS_OPTIONS });
    expect(resolveColumnFilter({ type: "enum" })).toBeNull();
    expect(resolveColumnFilter({ type: "reference" })).toBeNull();
    expect(resolveColumnFilter({ type: "computed" })).toBeNull();
    expect(resolveColumnFilter({ type: "text", filter: false })).toBeNull();
    expect(
      resolveColumnFilter({
        type: "text",
        filter: { kind: "text" },
        masked: true,
      }),
    ).toBeNull();
    expect(
      resolveColumnFilter({ type: "computed", filter: { kind: "number" } }),
    ).toEqual({ kind: "number" });
  });

  it("forces masked and action columns to have no sort key", () => {
    expect(resolveColumnSortKey({ type: "text", sortKey: "name" })).toBe(
      "name",
    );
    expect(resolveColumnSortKey({ type: "text", sortKey: "  " })).toBeNull();
    expect(
      resolveColumnSortKey({ type: "text", sortKey: "secret", masked: true }),
    ).toBeNull();
    expect(resolveColumnSortKey({ type: "masked", sortKey: "raw" })).toBeNull();
    expect(resolveColumnSortKey({ type: "actions", sortKey: "id" })).toBeNull();
    const metaByKey = new Map(METAS.map((meta) => [meta.key, meta]));
    expect(metaByKey.get("secret")?.sortKey).toBeNull();
    expect(metaByKey.get("actions")?.sortKey).toBeNull();
    expect(metaByKey.get("rawMasked")?.sortKey).toBeNull();
    expect(metaByKey.get("score")?.sortKey).toBe("score");
  });

  it("keeps alignment and class metadata while resolving a single column", () => {
    const meta = resolveColumnMeta({
      key: "amount",
      header: "Amount",
      type: "currency",
      sortKey: "amount",
      align: "right",
      className: "w-32",
      render: () => null,
    });
    expect(meta).toEqual({
      key: "amount",
      header: "Amount",
      type: "currency",
      sortKey: "amount",
      filter: { kind: "number" },
      align: "right",
      className: "w-32",
    });
  });
});

describe("parseTableQuery", () => {
  it("parses typed filters, trims text and drops unknown values", () => {
    const query = parseTableQuery(
      {
        "f.name": "  Alice  ",
        "f.status": ["ACTIVE", "UNKNOWN", "PENDING", "ACTIVE"],
        "f.department": ["dept-2", "dept-9"],
        "f.workDate.from": "2027-01-01",
        "f.workDate.to": "2027-02-01",
        "f.clockIn.from": "2027-01-15T09:00",
        "f.clockIn.to": "2027-01-15T17:30:00",
        "f.amount.min": "100.5",
        "f.amount.max": "900",
        "f.active": "true",
        "f.score.min": "3",
        "f.secret": "leaked",
        "f.actions": "edit",
        "f.unknown": "ignored",
      },
      COLUMNS,
    );
    expect(query.filters).toEqual({
      name: { kind: "text", value: "Alice" },
      status: { kind: "enum", values: ["ACTIVE", "PENDING"] },
      department: { kind: "reference", values: ["dept-2"] },
      workDate: { kind: "date", from: "2027-01-01", to: "2027-02-01" },
      clockIn: {
        kind: "datetime",
        from: "2027-01-15T09:00",
        to: "2027-01-15T17:30:00",
      },
      amount: { kind: "number", min: 100.5, max: 900 },
      active: { kind: "boolean", value: true },
      score: { kind: "number", min: 3 },
    });
    expect(query.filters.secret).toBeUndefined();
    expect(query.filters.actions).toBeUndefined();
    expect(query.filters.unknown).toBeUndefined();
  });

  it("accepts URLSearchParams and enforces text length caps", () => {
    const params = new URLSearchParams();
    params.set("f.name", `  ${"a".repeat(150)}  `);
    const query = parseTableQuery(params, COLUMNS);
    expect(getTableTextFilter(query, "name")).toHaveLength(120);
    expect(
      parseTableQuery(new URLSearchParams("f.name=x"), [
        {
          key: "name",
          type: "text",
          sortKey: "name",
          filter: { kind: "text", maxLength: 1 },
        },
      ]).filters.name,
    ).toEqual({ kind: "text", value: "x" });
  });

  it("drops malformed, inverted and out-of-bounds filter values", () => {
    const query = queryFrom(
      [
        "f.workDate.from=2027-02-30",
        "f.clockIn.from=2027-01-15T25:00",
        "f.amount.min=-5",
        "f.amount.max=1001",
        "f.active=maybe",
      ].join("&"),
    );
    expect(query.filters).toEqual({});

    expect(
      queryFrom("f.workDate.from=2027-02-01&f.workDate.to=2027-01-01").filters,
    ).toEqual({});
    expect(
      queryFrom("f.clockIn.from=2027-01-15T18:00&f.clockIn.to=2027-01-15T09:00")
        .filters,
    ).toEqual({});
    expect(queryFrom("f.amount.min=500&f.amount.max=100").filters).toEqual({});
    expect(queryFrom("f.amount.min=1e3").filters).toEqual({});
    expect(
      queryFrom("f.workDate.from=garbage&f.workDate.to=2027-01-31").filters,
    ).toEqual({
      workDate: { kind: "date", to: "2027-01-31" },
    });
    expect(queryFrom("f.status=UNKNOWN").filters).toEqual({});
    expect(queryFrom("f.name=%20%20").filters).toEqual({});
  });

  it("parses and validates sort keys against visible sortable columns", () => {
    expect(queryFrom("sort=name:asc").sort).toEqual({
      key: "name",
      direction: "asc",
    });
    expect(queryFrom("sort=amount:desc").sort).toEqual({
      key: "amount",
      direction: "desc",
    });
    expect(queryFrom("sort=name").sort).toBeNull();
    expect(queryFrom("sort=name:sideways").sort).toBeNull();
    expect(queryFrom("sort=unknown:asc").sort).toBeNull();
    expect(queryFrom("sort=notes:asc").sort).toBeNull();
    expect(queryFrom("sort=secret:asc").sort).toBeNull();
    expect(queryFrom("sort=raw:asc").sort).toBeNull();
    expect(queryFrom("sort=id:asc").sort).toBeNull();
  });
});

describe("table query URL codec", () => {
  it("sets and replaces typed filter params without touching other params", () => {
    const params = new URLSearchParams("tab=staff&f.name=old&page=4");
    setTableFilterParam(params, "name", { kind: "text", value: "  new  " });
    expect(params.get("f.name")).toBe("new");
    expect(params.get("tab")).toBe("staff");

    setTableFilterParam(params, "status", {
      kind: "enum",
      values: ["ACTIVE", "PENDING", "ACTIVE"],
    });
    expect(params.getAll("f.status")).toEqual(["ACTIVE", "PENDING"]);
    setTableFilterParam(params, "status", {
      kind: "enum",
      values: ["PENDING"],
    });
    expect(params.getAll("f.status")).toEqual(["PENDING"]);

    setTableFilterParam(params, "workDate", {
      kind: "date",
      from: "2027-01-01",
      to: "2027-01-31",
    });
    setTableFilterParam(params, "workDate", {
      kind: "date",
      from: "2027-01-02",
    });
    expect(params.get("f.workDate.from")).toBe("2027-01-02");
    expect(params.has("f.workDate.to")).toBe(false);

    setTableFilterParam(params, "amount", {
      kind: "number",
      min: 10,
      max: 20,
    });
    setTableFilterParam(params, "amount", { kind: "number", max: 30 });
    expect(params.has("f.amount.min")).toBe(false);
    expect(params.get("f.amount.max")).toBe("30");

    setTableFilterParam(params, "active", { kind: "boolean", value: false });
    expect(params.get("f.active")).toBe("false");
    setTableFilterParam(params, "active", null);
    expect(params.has("f.active")).toBe(false);
    expect(params.get("tab")).toBe("staff");
  });

  it("clears a single column filter or all filters while keeping sort and route params", () => {
    const params = new URLSearchParams(
      "tab=staff&sort=name%3Aasc&f.name=al&f.workDate.from=2027-01-01&f.workDate.to=2027-01-31&f.status=ACTIVE",
    );
    clearTableFilterParam(params, "workDate");
    expect(params.has("f.workDate.from")).toBe(false);
    expect(params.has("f.workDate.to")).toBe(false);
    expect(params.get("f.name")).toBe("al");
    expect(params.get("f.status")).toBe("ACTIVE");

    clearAllTableFilterParams(params);
    expect(params.get("tab")).toBe("staff");
    expect(params.get("sort")).toBe("name:asc");
    expect([...params.keys()].some((key) => key.startsWith("f."))).toBe(false);
  });

  it("encodes and removes sort and resets all pagination styles", () => {
    const params = new URLSearchParams(
      "tab=staff&page=3&cursor=abc&history=xyz",
    );
    setTableSortParam(params, { key: "name", direction: "asc" });
    expect(params.toString()).toContain("sort=name%3Aasc");
    expect(params.get("sort")).toBe("name:asc");
    setTableSortParam(params, { key: "name", direction: "desc" });
    expect(params.get("sort")).toBe("name:desc");
    setTableSortParam(params, null);
    expect(params.has("sort")).toBe(false);

    resetTablePaginationParams(params);
    expect(params.toString()).toBe("tab=staff");
  });

  it("merges a query on top of base params and resets pagination when asked", () => {
    const base = new URLSearchParams(
      "tab=staff&page=3&cursor=abc&f.old=x&sort=old%3Aasc&q=keep",
    );
    const query: TableQueryState = {
      filters: {
        status: { kind: "enum", values: ["ACTIVE"] },
        amount: { kind: "number", min: 5 },
        active: { kind: "boolean", value: true },
      },
      sort: { key: "name", direction: "desc" },
    };
    const kept = applyTableQuery(base, query);
    expect(kept.has("f.old")).toBe(false);
    expect(kept.get("page")).toBe("3");
    expect(kept.get("cursor")).toBe("abc");
    expect(kept.get("q")).toBe("keep");
    expect(kept.get("sort")).toBe("name:desc");
    expect(kept.getAll("f.status")).toEqual(["ACTIVE"]);
    expect(kept.get("f.amount.min")).toBe("5");
    expect(kept.get("f.active")).toBe("true");

    const reset = applyTableQuery(base, query, { resetPagination: true });
    expect(reset.has("page")).toBe(false);
    expect(reset.has("cursor")).toBe(false);
    expect(reset.get("q")).toBe("keep");
  });

  it("round-trips valid typed filters and sort through the URL", () => {
    const original: TableQueryState = {
      filters: {
        name: { kind: "text", value: "Alice" },
        status: { kind: "enum", values: ["ACTIVE", "PENDING"] },
        department: { kind: "reference", values: ["dept-1"] },
        workDate: { kind: "date", from: "2027-01-01", to: "2027-01-31" },
        clockIn: { kind: "datetime", from: "2027-01-15T09:00" },
        amount: { kind: "number", min: 100, max: 900 },
        active: { kind: "boolean", value: true },
        score: { kind: "number", max: 5 },
      },
      sort: { key: "name", direction: "desc" },
    };
    const search = tableQueryString(original);
    const parsed = parseTableQuery(new URLSearchParams(search), COLUMNS);
    expect(parsed).toEqual(original);
  });

  it("exposes typed getters and active-filter helpers", () => {
    const query = queryFrom(
      "f.name=al&f.status=ACTIVE&f.workDate.from=2027-01-01&f.amount.max=50&f.active=false",
    );
    expect(getTableTextFilter(query, "name")).toBe("al");
    expect(getTableListFilter(query, "status")).toEqual(["ACTIVE"]);
    expect(getTableListFilter(query, "name")).toEqual([]);
    expect(getTableDateRangeFilter(query, "workDate")).toEqual({
      from: "2027-01-01",
    });
    expect(getTableNumberRangeFilter(query, "amount")).toEqual({
      max: 50,
    });
    expect(getTableBooleanFilter(query, "active")).toBe(false);
    expect(hasActiveTableFilters(query)).toBe(true);
    expect(countActiveTableFilters(query)).toBe(5);
    expect(hasActiveTableFilters(parseTableQuery({}, COLUMNS))).toBe(false);
  });
});

describe("filter summaries and active chips", () => {
  const labels = { yes: "Yes", no: "No" };

  it("summarizes every filter kind with option labels", () => {
    const metaByKey = new Map(METAS.map((meta) => [meta.key, meta]));
    expect(
      summarizeFilterValue(
        metaByKey.get("name")!.filter!,
        { kind: "text", value: "Alice" },
        labels,
      ),
    ).toBe("Alice");
    expect(
      summarizeFilterValue(
        metaByKey.get("status")!.filter!,
        { kind: "enum", values: ["ACTIVE", "PENDING"] },
        labels,
      ),
    ).toBe("Active, Pending");
    expect(
      summarizeFilterValue(
        metaByKey.get("department")!.filter!,
        { kind: "reference", values: ["dept-2", "missing"] },
        labels,
      ),
    ).toBe("Finance, missing");
    expect(
      summarizeFilterValue(
        metaByKey.get("workDate")!.filter!,
        { kind: "date", from: "2027-01-01", to: "2027-01-31" },
        labels,
      ),
    ).toBe("2027-01-01 – 2027-01-31");
    expect(
      summarizeFilterValue(
        metaByKey.get("workDate")!.filter!,
        { kind: "date", from: "2027-01-01" },
        labels,
      ),
    ).toBe("≥ 2027-01-01");
    expect(
      summarizeFilterValue(
        metaByKey.get("workDate")!.filter!,
        { kind: "date", to: "2027-01-31" },
        labels,
      ),
    ).toBe("≤ 2027-01-31");
    expect(
      summarizeFilterValue(
        metaByKey.get("clockIn")!.filter!,
        { kind: "datetime", from: "2027-01-15T09:00", to: "2027-01-15T17:00" },
        labels,
      ),
    ).toBe("2027-01-15 09:00 – 2027-01-15 17:00");
    expect(
      summarizeFilterValue(
        metaByKey.get("amount")!.filter!,
        { kind: "number", min: 100, max: 900 },
        labels,
      ),
    ).toBe("100 – 900");
    expect(
      summarizeFilterValue(
        metaByKey.get("amount")!.filter!,
        { kind: "number", max: 900 },
        labels,
      ),
    ).toBe("≤ 900");
    expect(
      summarizeFilterValue(
        metaByKey.get("active")!.filter!,
        { kind: "boolean", value: true },
        labels,
      ),
    ).toBe("Yes");
    expect(
      summarizeFilterValue(
        metaByKey.get("active")!.filter!,
        { kind: "boolean", value: false },
        labels,
      ),
    ).toBe("No");
  });

  it("lists active filters in column order with their headers", () => {
    const query = queryFrom(
      "f.status=ACTIVE&f.unknown=1&f.name=al&f.active=false",
    );
    expect(getActiveTableFilters(METAS, query, labels)).toEqual([
      {
        key: "name",
        header: "Name",
        value: { kind: "text", value: "al" },
        summary: "al",
      },
      {
        key: "status",
        header: "Status",
        value: { kind: "enum", values: ["ACTIVE"] },
        summary: "Active",
      },
      {
        key: "active",
        header: "Active",
        value: { kind: "boolean", value: false },
        summary: "No",
      },
    ]);
  });
});

describe("temporal helpers", () => {
  it("validates calendar dates and datetimes strictly", () => {
    expect(isValidDateString("2027-01-15")).toBe(true);
    expect(isValidDateString("2028-02-29")).toBe(true);
    expect(isValidDateString("2027-02-29")).toBe(false);
    expect(isValidDateString("2027-13-01")).toBe(false);
    expect(isValidDateString("15-01-2027")).toBe(false);
    expect(isValidDateTimeString("2027-01-15T09:00")).toBe(true);
    expect(isValidDateTimeString("2027-01-15T09:00:59")).toBe(true);
    expect(isValidDateTimeString("2027-01-15T09:00:00.000Z")).toBe(true);
    expect(isValidDateTimeString("2027-01-15T24:00")).toBe(false);
    expect(isValidDateTimeString("2027-02-30T09:00")).toBe(false);
    expect(isRangeOrdered("2027-01-01", "2027-01-31", "date")).toBe(true);
    expect(isRangeOrdered("2027-01-31", "2027-01-01", "date")).toBe(false);
    expect(isRangeOrdered("2027-01-15T10:00", undefined, "datetime")).toBe(
      true,
    );
  });

  it("computes business-timezone today and preset ranges", () => {
    expect(
      todayDateString(new Date("2027-01-15T18:30:00.000Z"), "Asia/Jakarta"),
    ).toBe("2027-01-16");
    expect(applyDatePreset("today", "2027-01-15")).toEqual({
      from: "2027-01-15",
      to: "2027-01-15",
    });
    expect(applyDatePreset("last7Days", "2027-01-15")).toEqual({
      from: "2027-01-09",
      to: "2027-01-15",
    });
    expect(applyDatePreset("last30Days", "2027-01-15")).toEqual({
      from: "2026-12-17",
      to: "2027-01-15",
    });
    expect(applyDatePreset("thisMonth", "2027-01-15")).toEqual({
      from: "2027-01-01",
      to: "2027-01-31",
    });
    expect(applyDatePreset("thisMonth", "2028-02-10")).toEqual({
      from: "2028-02-01",
      to: "2028-02-29",
    });
    expect(DATE_PRESETS.map((preset) => preset.value)).toEqual([
      "today",
      "last7Days",
      "last30Days",
      "thisMonth",
    ]);
  });
});
