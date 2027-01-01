import { describe, expect, it } from "vitest";
import { getReportDefinition } from "@/lib/reporting/catalog";
import { visibleReportColumns } from "@/lib/reporting/queries";
import {
  applyReportTableQuery,
  hasReportTableQuery,
  parseReportTableQuery,
  reportColumnContracts,
  translateReportColumnFilter,
} from "@/lib/reporting/table";
import { isDatabaseIdColumnKey } from "@/lib/reporting/types";
import type { ActorContext } from "@/lib/identity/actor-core";
import type { TableColumnContract } from "@/lib/table/columns";

function actorWith(permissions: string[]): ActorContext {
  return {
    userId: "user-1",
    tenantId: "tenant-1",
    companyIds: ["company-1"],
    permissions: new Set(permissions),
    scopes: [],
    impersonation: null,
    requestId: "req-report-table",
  };
}

describe("report table column contracts", () => {
  it("drops filter and sort params for permission-restricted columns", () => {
    const definition = getReportDefinition("employee.directory")!;
    const actor = actorWith(["hris.employee.read", "hris.report.view"]);
    const { columns, maskedFields } = visibleReportColumns(actor, definition);
    expect(columns.some((column) => column.key === "baseSalary")).toBe(false);
    expect(maskedFields).toContain("baseSalary");
    const contracts = reportColumnContracts(
      definition.key,
      columns.filter((column) => !isDatabaseIdColumnKey(column.key)),
    );
    const query = parseReportTableQuery(
      {
        "f.baseSalary.min": "100",
        "f.legalName": " Ayu ",
        "f.status": "ACTIVE",
        sort: "baseSalary:desc",
      },
      contracts,
    );
    expect(query.filters.baseSalary).toBeUndefined();
    expect(query.filters.legalName).toEqual({ kind: "text", value: "Ayu" });
    expect(query.filters.status).toEqual({
      kind: "enum",
      values: ["ACTIVE"],
    });
    expect(query.sort).toBeNull();
  });

  it("drops controls for row-level masked fields", () => {
    const definition = getReportDefinition("employee.directory")!;
    const actor = actorWith(["hris.employee.read", "hris.report.view"]);
    const { columns } = visibleReportColumns(actor, definition);
    const displayColumns = columns.filter(
      (column) => !isDatabaseIdColumnKey(column.key),
    );
    const contracts = reportColumnContracts(definition.key, displayColumns, [
      "legalName",
    ]);
    const query = parseReportTableQuery(
      { "f.legalName": "Ayu", sort: "legalName:asc" },
      contracts,
    );
    expect(query.filters).toEqual({});
    expect(query.sort).toBeNull();
    const legalName = contracts.find((column) => column.key === "legalName");
    expect(legalName?.masked).toBe(true);
    expect(legalName?.sortKey).toBeNull();
    expect(legalName?.filter).toBeNull();
  });

  it("accepts salary filters and sorts when the actor holds salary permission", () => {
    const definition = getReportDefinition("employee.directory")!;
    const actor = actorWith([
      "hris.employee.read",
      "hris.report.view",
      "hris.salary.view",
    ]);
    const { columns, maskedFields } = visibleReportColumns(actor, definition);
    expect(maskedFields).not.toContain("baseSalary");
    const contracts = reportColumnContracts(
      definition.key,
      columns.filter((column) => !isDatabaseIdColumnKey(column.key)),
    );
    const query = parseReportTableQuery(
      { "f.baseSalary.min": "100", sort: "baseSalary:asc" },
      contracts,
    );
    expect(query.filters.baseSalary).toEqual({
      kind: "number",
      min: 100,
    });
    expect(query.sort).toEqual({ key: "baseSalary", direction: "asc" });
  });

  it("translates enum option labels while keeping parser values", () => {
    const definition = getReportDefinition("employee.directory")!;
    const status = definition.columns.find(
      (column) => column.key === "status",
    )!;
    const filter = translateReportColumnFilter(
      definition.key,
      status,
      (key) => `T:${key}`,
    );
    expect(filter).toMatchObject({ kind: "enum" });
    if (filter && filter.kind === "enum") {
      expect(filter.options.map((option) => option.value)).toContain("ACTIVE");
      expect(
        filter.options.find((option) => option.value === "ACTIVE")?.label,
      ).toBe("T:people.statuses.ACTIVE");
    }
  });

  it("filters and sorts report rows with numeric string values", () => {
    const contracts: TableColumnContract[] = [
      { key: "name", type: "text", sortKey: "name" },
      { key: "amount", type: "currency", sortKey: "amount" },
      {
        key: "status",
        type: "enum",
        sortKey: "status",
        filter: {
          kind: "enum",
          options: [
            { value: "PAID", label: "Paid" },
            { value: "DRAFT", label: "Draft" },
          ],
        },
      },
    ];
    const rows = [
      { name: "Beta", amount: "20.50", status: "PAID" },
      { name: "Alpha", amount: "5.00", status: "DRAFT" },
      { name: "Gamma", amount: "100.00", status: "PAID" },
    ];
    const filtered = applyReportTableQuery(
      rows,
      parseReportTableQuery(
        { "f.amount.min": "10", "f.status": "PAID", sort: "amount:asc" },
        contracts,
      ),
      contracts,
    );
    expect(filtered.map((row) => row.name)).toEqual(["Beta", "Gamma"]);
    const descending = applyReportTableQuery(
      rows,
      parseReportTableQuery({ sort: "amount:desc" }, contracts),
      contracts,
    );
    expect(descending.map((row) => row.name)).toEqual([
      "Gamma",
      "Beta",
      "Alpha",
    ]);
  });

  it("detects table-controlled params on report URLs", () => {
    expect(hasReportTableQuery({ status: "ACTIVE", page: "2" })).toBe(false);
    expect(hasReportTableQuery({ "f.status": "ACTIVE" })).toBe(true);
    expect(hasReportTableQuery({ sort: "name:asc" })).toBe(true);
    expect(hasReportTableQuery(new URLSearchParams("f.name=Ayu"))).toBe(true);
  });
});
