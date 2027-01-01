import { describe, expect, it } from "vitest";
import { resolveTableColumns, type DataTableColumn } from "@/lib/table/columns";
import {
  filterAndSortTableRows,
  matchesInMemoryFilter,
} from "@/lib/table/in-memory";
import { parseTableQuery } from "@/lib/table/query";

type TestRow = {
  id: string;
  name: string;
  code: string;
  status: string;
  tags: string[];
  active: boolean;
  amount: number | null;
  date: string;
  createdAt: string;
};

const ROWS: TestRow[] = [
  {
    id: "r1",
    name: "Alpha",
    code: "B-01",
    status: "ACTIVE",
    tags: ["core", "ops"],
    active: true,
    amount: 20,
    date: "2027-01-15",
    createdAt: "2027-01-15T10:00:00.000Z",
  },
  {
    id: "r2",
    name: "beta",
    code: "A-02",
    status: "ARCHIVED",
    tags: ["ops"],
    active: false,
    amount: null,
    date: "2027-01-10",
    createdAt: "2027-01-10T08:00:00.000Z",
  },
  {
    id: "r3",
    name: "Gamma",
    code: "C-03",
    status: "ACTIVE",
    tags: ["finance"],
    active: true,
    amount: 120,
    date: "2027-02-09",
    createdAt: "2027-02-09T12:00:00.000Z",
  },
];

const columns: DataTableColumn<TestRow>[] = [
  {
    key: "name",
    header: "Name",
    type: "text",
    sortKey: "name",
    render: () => null,
  },
  {
    key: "code",
    header: "Code",
    type: "code",
    sortKey: "code",
    render: () => null,
  },
  {
    key: "status",
    header: "Status",
    type: "enum",
    sortKey: "status",
    filter: {
      kind: "enum",
      options: [
        { value: "ACTIVE", label: "Active" },
        { value: "ARCHIVED", label: "Archived" },
      ],
    },
    render: () => null,
  },
  {
    key: "tags",
    header: "Tags",
    type: "reference",
    sortKey: null,
    filter: {
      kind: "reference",
      options: [
        { value: "core", label: "Core" },
        { value: "ops", label: "Ops" },
        { value: "finance", label: "Finance" },
      ],
    },
    render: () => null,
  },
  {
    key: "active",
    header: "Active",
    type: "boolean",
    sortKey: "active",
    render: () => null,
  },
  {
    key: "amount",
    header: "Amount",
    type: "number",
    sortKey: "amount",
    render: () => null,
  },
  {
    key: "date",
    header: "Date",
    type: "date",
    sortKey: "date",
    render: () => null,
  },
  {
    key: "createdAt",
    header: "Created",
    type: "datetime",
    sortKey: "createdAt",
    render: () => null,
  },
  {
    key: "secret",
    header: "Secret",
    type: "text",
    sortKey: "secret",
    masked: true,
    render: () => null,
  },
  {
    key: "actions",
    header: "Actions",
    type: "actions",
    sortKey: null,
    filter: false,
    render: () => null,
  },
];

const METAS = resolveTableColumns(columns);

function run(search: string) {
  const params = new URLSearchParams(search);
  const query = parseTableQuery(params, METAS);
  return filterAndSortTableRows(ROWS, {
    query,
    columns: METAS,
    getValue: (row, key) => {
      switch (key) {
        case "name":
          return row.name;
        case "code":
          return row.code;
        case "status":
          return row.status;
        case "tags":
          return row.tags;
        case "active":
          return row.active;
        case "amount":
          return row.amount;
        case "date":
          return row.date;
        case "createdAt":
          return row.createdAt;
        case "secret":
          return "hidden";
        default:
          return null;
      }
    },
  }).map((row) => row.id);
}

describe("in-memory table filtering and sorting", () => {
  it("filters text, enum, reference arrays and booleans", () => {
    expect(run("f.name=alp")).toEqual(["r1"]);
    expect(run("f.code=01")).toEqual(["r1"]);
    expect(run("f.status=ACTIVE&f.status=ARCHIVED")).toEqual([
      "r1",
      "r2",
      "r3",
    ]);
    expect(run("f.status=ARCHIVED")).toEqual(["r2"]);
    expect(run("f.tags=ops")).toEqual(["r1", "r2"]);
    expect(run("f.tags=finance")).toEqual(["r3"]);
    expect(run("f.active=false")).toEqual(["r2"]);
  });

  it("filters number and date ranges with nulls excluded", () => {
    expect(run("f.amount.min=10&f.amount.max=100")).toEqual(["r1"]);
    expect(run("f.amount.max=20")).toEqual(["r1"]);
    expect(run("f.date.from=2027-01-12")).toEqual(["r1", "r3"]);
    expect(run("f.date.to=2027-01-15")).toEqual(["r1", "r2"]);
    expect(run("f.createdAt.from=2027-02-01T00:00")).toEqual(["r3"]);
  });

  it("ignores filters on masked and action columns", () => {
    expect(run("f.secret=hidden&f.actions=edit")).toEqual(["r1", "r2", "r3"]);
  });

  it("sorts strings, numbers, dates and booleans with nulls last", () => {
    expect(run("sort=name:asc")).toEqual(["r1", "r2", "r3"]);
    expect(run("sort=name:desc")).toEqual(["r3", "r2", "r1"]);
    expect(run("sort=code:asc")).toEqual(["r2", "r1", "r3"]);
    expect(run("sort=amount:asc")).toEqual(["r1", "r3", "r2"]);
    expect(run("sort=amount:desc")).toEqual(["r3", "r1", "r2"]);
    expect(run("sort=date:asc")).toEqual(["r2", "r1", "r3"]);
    expect(run("sort=createdAt:desc")).toEqual(["r3", "r1", "r2"]);
    expect(run("sort=active:asc")).toEqual(["r2", "r1", "r3"]);
    expect(run("sort=active:desc")).toEqual(["r1", "r3", "r2"]);
  });

  it("exposes direct filter matching helpers", () => {
    expect(
      matchesInMemoryFilter("Hello World", { kind: "text", value: "world" }),
    ).toBe(true);
    expect(
      matchesInMemoryFilter(["a", "b"], { kind: "enum", values: ["b"] }),
    ).toBe(true);
    expect(matchesInMemoryFilter(null, { kind: "number", min: 1 })).toBe(false);
    expect(
      matchesInMemoryFilter("2027-01-15T10:00:00.000Z", {
        kind: "datetime",
        from: "2027-01-15T09:00",
      }),
    ).toBe(true);
  });
});
