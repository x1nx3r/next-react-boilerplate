import { existsSync, readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { reportFilterSelectOptions } from "@/components/reporting/filter-controls";
import {
  coerceFilterRecord,
  collectMaskedFieldLabels,
  exportStatusBadgeVariant,
  exportStatusKey,
  filterInputType,
  formatCellValue,
  formatDateTime,
  groupCatalogByModule,
  isExportExpired,
  isMaskedCellValue,
  isMaskedField,
  parseReportFiltersFromSearchParams,
  parseReportPageFromSearchParams,
  parseReportPageSizeFromSearchParams,
  reportHref,
  reportPageHref,
  reportViewHref,
  resolveReportingActionError,
  sanitizeFiltersForClient,
  stripReportsPrefix,
} from "@/components/reporting/helpers";
import {
  createExportDownloadTokenActionSchema,
  createSavedViewActionSchema,
  deleteSavedViewActionSchema,
  exportRequestFormSchema,
  reportFiltersFormSchema,
  requestExportActionSchema,
  savedViewFormSchema,
  savedViewFormSchemaFor,
  updateSavedViewActionSchema,
} from "@/components/reporting/schemas";
import {
  extractErrorCode,
  parseContentDispositionFilename,
} from "@/components/reporting/signed-download";
import {
  filterNavGroups,
  filterNavItems,
  navGroups,
  reportsNavItems,
} from "@/config/navigation";
import { listReportDefinitions } from "@/lib/reporting/catalog";
const root = process.cwd();
function read(relative: string): string {
  return readFileSync(path.join(root, relative), "utf8");
}
function flattenKeys(value: unknown, prefix = ""): string[] {
  if (!value || typeof value !== "object" || Array.isArray(value)) {
    return [prefix];
  }
  return Object.entries(value as Record<string, unknown>).flatMap(
    ([key, child]) => flattenKeys(child, prefix ? `${prefix}.${key}` : key),
  );
}
describe("reporting UI filter and formatting helpers", () => {
  it("parses search params, view ids and JSON filters with prototype rejection", () => {
    const parsed = parseReportFiltersFromSearchParams({
      view: " view-1 ",
      status: " ACTIVE ",
      filters: JSON.stringify({ year: 2026, q: "Ani" }),
    });
    expect(parsed).toEqual({
      filters: { status: "ACTIVE", year: "2026", q: "Ani" },
      viewId: "view-1",
      error: null,
    });
    const malformed = parseReportFiltersFromSearchParams({ filters: "{" });
    expect(malformed.error).toBe("VALIDATION_FAILED");
    const prototype = parseReportFiltersFromSearchParams({
      filters: '{"__proto__":{"polluted":true}}',
    });
    expect(prototype.error).toBe("VALIDATION_FAILED");
    const pollutedKeys = parseReportFiltersFromSearchParams({
      constructor: "x",
    });
    expect(pollutedKeys.error).toBe("VALIDATION_FAILED");
    expect(Object.getPrototypeOf(pollutedKeys.filters)).toBe(Object.prototype);
    const arrayValued = parseReportFiltersFromSearchParams({
      status: ["ACTIVE", "PROBATION"],
      page: "2",
    });
    expect(arrayValued.filters).toEqual({ status: "ACTIVE" });
    expect(
      parseReportFiltersFromSearchParams({ pageSize: "10" }).filters,
    ).toEqual({});
    expect(parseReportPageFromSearchParams({})).toEqual({
      page: 1,
      error: null,
    });
    expect(parseReportPageFromSearchParams({ page: "3" })).toEqual({
      page: 3,
      error: null,
    });
    expect(parseReportPageFromSearchParams({ page: "0" })).toEqual({
      page: 1,
      error: "VALIDATION_FAILED",
    });
    expect(parseReportPageFromSearchParams({ page: "abc" }).error).toBe(
      "VALIDATION_FAILED",
    );
    expect(parseReportPageSizeFromSearchParams({})).toEqual({
      pageSize: 50,
      error: null,
    });
    expect(parseReportPageSizeFromSearchParams({ pageSize: "10" })).toEqual({
      pageSize: 10,
      error: null,
    });
    expect(parseReportPageSizeFromSearchParams({ pageSize: "200" })).toEqual({
      pageSize: 200,
      error: null,
    });
    for (const pageSize of ["0", "-1", "201", "1.5", "many"]) {
      expect(parseReportPageSizeFromSearchParams({ pageSize }).error).toBe(
        "VALIDATION_FAILED",
      );
    }
  });
  it("coerces, sanitizes and serializes scalar filters only", () => {
    expect(
      coerceFilterRecord({
        year: 2026,
        active: true,
        empty: "  ",
        nested: { a: 1 },
      }),
    ).toEqual({ year: "2026", active: "true" });
    expect(
      sanitizeFiltersForClient({
        q: "Ani",
        year: 2026,
        flag: false,
        blank: "",
        arr: [],
      }),
    ).toEqual({ q: "Ani", year: 2026, flag: false });
  });
  it("groups the catalog by module and builds report/view hrefs", () => {
    const groups = groupCatalogByModule(listReportDefinitions());
    expect(groups.map((group) => group.module)).toEqual([
      "people",
      "attendance",
      "payroll",
      "hiring",
      "performance",
      "identity",
      "audit",
    ]);
    expect(
      groups.reduce((total, group) => total + group.entries.length, 0),
    ).toBe(13);
    expect(reportHref("employee.directory")).toBe(
      "/reports/employee.directory",
    );
    expect(reportViewHref("employee.directory", "v 1")).toBe(
      "/reports/employee.directory?view=v%201",
    );
    expect(
      reportPageHref(
        "employee.directory",
        { status: "ACTIVE", year: 2026 },
        "v 1",
        2,
      ),
    ).toBe(
      "/reports/employee.directory?view=v+1&status=ACTIVE&year=2026&page=2",
    );
    expect(reportPageHref("employee.directory", {}, null, 1)).toBe(
      "/reports/employee.directory",
    );
    expect(
      reportPageHref(
        "employee.directory",
        { status: "ACTIVE", pageSize: "999" },
        null,
        2,
        undefined,
        10,
      ),
    ).toBe("/reports/employee.directory?status=ACTIVE&pageSize=10&page=2");
  });
  it("uses enum options for bounded report status filters", () => {
    expect(
      reportFilterSelectOptions("employee.directory", "status")?.map(
        (option) => option.value,
      ),
    ).toContain("ACTIVE");
    expect(
      reportFilterSelectOptions("leave.recap", "status")?.map(
        (option) => option.labelKey,
      ),
    ).toContain("me.leave.statuses.APPROVED");
    expect(
      reportFilterSelectOptions("performance.competency_gap", "status"),
    ).toHaveLength(3);
    expect(reportFilterSelectOptions("employee.directory", "q")).toBeNull();
    expect(reportFilterSelectOptions("audit.events", "status")).toBeNull();
  });
  it("maps filter input types, column labels and masked field labels", () => {
    expect(filterInputType("from")).toBe("date");
    expect(filterInputType("limit")).toBe("number");
    expect(filterInputType("status")).toBe("text");
    expect(stripReportsPrefix("reports.columns.employeeId")).toBe(
      "columns.employeeId",
    );
    expect(isMaskedField(["nik"], "nik")).toBe(true);
    expect(isMaskedField(["nik"], "npwp")).toBe(false);
    expect(isMaskedCellValue(null, "nik", ["nik"])).toBe(true);
    expect(isMaskedCellValue("", "nik", ["nik"])).toBe(true);
    expect(isMaskedCellValue("3171", "nik", ["nik"])).toBe(false);
    expect(isMaskedCellValue(null, "npwp", ["nik"])).toBe(false);
    const labels = collectMaskedFieldLabels(
      [
        { key: "nik", label: "reports.columns.nik" },
        { key: "npwp", label: "reports.columns.npwp" },
      ],
      ["nik", "unknownField"],
      (key) => `T:${key}`,
    );
    expect(labels).toEqual(["T:columns.nik", "unknownField"]);
  });
  it("formats cell values, dates and export status/expiry", () => {
    expect(formatCellValue(null)).toBe("");
    expect(formatCellValue(false)).toBe("false");
    expect(formatCellValue({ a: 1 })).toBe('{"a":1}');
    expect(formatDateTime("2026-01-02T10:00:00.000Z", "en", "UTC")).toContain(
      "2026",
    );
    expect(formatDateTime("not-a-date", "en")).toBe("—");
    expect(
      isExportExpired(
        "2026-01-01T00:00:00.000Z",
        Date.parse("2026-01-02T00:00:00.000Z"),
      ),
    ).toBe(true);
    expect(isExportExpired(null)).toBe(false);
    const now = Date.parse("2026-01-02T00:00:00.000Z");
    expect(exportStatusKey("DONE", "2026-01-01T00:00:00.000Z", now)).toBe(
      "EXPIRED",
    );
    expect(exportStatusKey("DONE", "2026-01-03T00:00:00.000Z", now)).toBe(
      "DONE",
    );
    expect(exportStatusKey("RUNNING", null, now)).toBe("RUNNING");
    expect(exportStatusBadgeVariant("DONE")).toBe("default");
    expect(exportStatusBadgeVariant("FAILED")).toBe("destructive");
    expect(exportStatusBadgeVariant("EXPIRED")).toBe("destructive");
    expect(exportStatusBadgeVariant("RUNNING")).toBe("secondary");
    expect(exportStatusBadgeVariant("QUEUED")).toBe("outline");
  });
  it("maps every reporting error code to a translated key", () => {
    expect(resolveReportingActionError(null)).toBe("errors.unexpected");
    expect(resolveReportingActionError("errors.custom")).toBe("errors.custom");
    expect(resolveReportingActionError("FORBIDDEN_SCOPE")).toBe(
      "errors.forbidden",
    );
    expect(resolveReportingActionError("TENANT_SCOPE_VIOLATION")).toBe(
      "errors.forbidden",
    );
    expect(resolveReportingActionError("REPORT_NOT_FOUND")).toBe(
      "errors.REPORT_NOT_FOUND",
    );
    expect(resolveReportingActionError("FILTER_NOT_ALLOWED")).toBe(
      "errors.FILTER_NOT_ALLOWED",
    );
    expect(resolveReportingActionError("RANGE_TOO_LARGE")).toBe(
      "errors.RANGE_TOO_LARGE",
    );
    expect(resolveReportingActionError("REPORT_VIEW_CONFLICT")).toBe(
      "errors.REPORT_VIEW_CONFLICT",
    );
    expect(resolveReportingActionError("IDEMPOTENCY_CONFLICT")).toBe(
      "errors.IDEMPOTENCY_CONFLICT",
    );
    expect(resolveReportingActionError("URL_EXPIRED")).toBe(
      "errors.URL_EXPIRED",
    );
    expect(resolveReportingActionError("EXPORT_FORMAT_UNSUPPORTED")).toBe(
      "errors.EXPORT_FORMAT_UNSUPPORTED",
    );
    expect(resolveReportingActionError("SOMETHING_NEW")).toBe(
      "errors.unexpected",
    );
  });
});
describe("reporting UI Zod schemas", () => {
  it("validates saved view form fields and shared visibility permission", () => {
    expect(
      savedViewFormSchema.parse({ name: "  Mine  ", visibility: "PRIVATE" }),
    ).toEqual({ name: "Mine", visibility: "PRIVATE" });
    expect(
      savedViewFormSchema.safeParse({ name: "   ", visibility: "PRIVATE" })
        .success,
    ).toBe(false);
    expect(
      savedViewFormSchema.safeParse({
        name: "x".repeat(121),
        visibility: "PRIVATE",
      }).success,
    ).toBe(false);
    expect(
      savedViewFormSchema.safeParse({ name: "Mine", visibility: "PUBLIC" })
        .success,
    ).toBe(false);
    expect(
      savedViewFormSchemaFor(true).safeParse({
        name: "Shared",
        visibility: "SHARED",
      }).success,
    ).toBe(true);
    expect(
      savedViewFormSchemaFor(false).safeParse({
        name: "Shared",
        visibility: "SHARED",
      }).success,
    ).toBe(false);
    expect(
      savedViewFormSchemaFor(false).safeParse({
        name: "Private",
        visibility: "PRIVATE",
      }).success,
    ).toBe(true);
  });
  it("requires client_request_id and rejects prototype filter keys", () => {
    const base = {
      reportKey: "employee.headcount",
      name: "View A",
      visibility: "PRIVATE",
      filters: { status: "ACTIVE" },
      client_request_id: "req-1",
    };
    expect(createSavedViewActionSchema.safeParse(base).success).toBe(true);
    expect(
      createSavedViewActionSchema.safeParse({ ...base, client_request_id: "" })
        .success,
    ).toBe(false);
    expect(
      createSavedViewActionSchema.safeParse({
        ...base,
        filters: JSON.parse('{"__proto__":"bad"}'),
      }).success,
    ).toBe(false);
    expect(
      createSavedViewActionSchema.safeParse({
        ...base,
        filters: { nested: { bad: true } },
      }).success,
    ).toBe(false);
    expect(
      updateSavedViewActionSchema.safeParse({
        reportKey: "employee.headcount",
        viewId: "v1",
        name: "Renamed",
        visibility: "SHARED",
        client_request_id: "req-2",
      }).success,
    ).toBe(true);
    expect(
      deleteSavedViewActionSchema.safeParse({
        reportKey: "employee.headcount",
        viewId: "v1",
        client_request_id: "req-3",
      }).success,
    ).toBe(true);
    expect(
      deleteSavedViewActionSchema.safeParse({
        reportKey: "employee.headcount",
        viewId: "v1",
      }).success,
    ).toBe(false);
  });
  it("validates export requests and download tokens", () => {
    expect(
      requestExportActionSchema.safeParse({
        reportKey: "payroll.summary",
        format: "HTML",
        filters: { year: 2026 },
        client_request_id: "req-export",
      }).success,
    ).toBe(true);
    expect(
      requestExportActionSchema.safeParse({
        reportKey: "payroll.summary",
        format: "XLSX",
        filters: {},
        client_request_id: "req-export",
      }).success,
    ).toBe(true);
    expect(
      requestExportActionSchema.safeParse({
        reportKey: "payroll.summary",
        format: "CSV",
        client_request_id: "req-export",
      }).success,
    ).toBe(false);
    expect(
      exportRequestFormSchema.safeParse({
        reportKey: "",
        format: "XLSX",
      }).success,
    ).toBe(false);
    expect(
      exportRequestFormSchema.safeParse({
        reportKey: "audit.events",
        format: "HTML",
      }).success,
    ).toBe(true);
    expect(
      createExportDownloadTokenActionSchema.safeParse({
        exportJobId: "job-1",
        client_request_id: "req-token",
      }).success,
    ).toBe(true);
    expect(
      createExportDownloadTokenActionSchema.safeParse({
        exportJobId: "job-1",
      }).success,
    ).toBe(false);
  });
  it("builds a filter form schema from whitelisted keys and ignores prototype names", () => {
    const schema = reportFiltersFormSchema(["status", "from", "__proto__"]);
    expect(
      schema.safeParse({ status: "ACTIVE", from: "2026-01-01" }).success,
    ).toBe(true);
    expect(schema.safeParse({ status: "x".repeat(501) }).success).toBe(false);
    expect(Object.keys(schema.shape)).toEqual(["status", "from"]);
  });
});
describe("reporting signed download helpers", () => {
  it("parses filename headers and error envelopes", () => {
    expect(
      parseContentDispositionFilename(
        "attachment; filename=\"report-a.xlsx\"; filename*=UTF-8''report-b.xlsx",
      ),
    ).toBe("report-b.xlsx");
    expect(
      parseContentDispositionFilename('attachment; filename="report a.xlsx"'),
    ).toBe("report a.xlsx");
    expect(parseContentDispositionFilename("inline")).toBeNull();
    expect(parseContentDispositionFilename(null)).toBeNull();
    expect(extractErrorCode({ error: { code: "EXPORT_EXPIRED" } })).toBe(
      "EXPORT_EXPIRED",
    );
    expect(extractErrorCode({ code: "URL_EXPIRED" })).toBe("URL_EXPIRED");
    expect(extractErrorCode(null)).toBeNull();
  });
});
describe("reporting UI navigation, boundaries and source contract", () => {
  it("orders Reports then Exports under the Reports group with permission gating", () => {
    expect(reportsNavItems.map((item) => item.href)).toEqual([
      "/reports",
      "/exports",
    ]);
    expect(reportsNavItems.map((item) => item.titleKey)).toEqual([
      "reports",
      "exports",
    ]);
    const reportsGroup = navGroups.find((group) => group.key === "reports");
    expect(reportsGroup?.items).toBe(reportsNavItems);
    expect(reportsGroup?.permissions).toContain("hris.report.view");
    expect(
      filterNavItems(reportsNavItems, {
        permissions: ["hris.report.view"],
      }).map((item) => item.href),
    ).toEqual(["/reports"]);
    expect(
      filterNavItems(reportsNavItems, {
        permissions: ["hris.report.view", "hris.report.export"],
      }).map((item) => item.href),
    ).toEqual(["/reports", "/exports"]);
    expect(
      filterNavItems(reportsNavItems, {
        permissions: ["hris.report.view", "hris.audit.read"],
      }).map((item) => item.href),
    ).toEqual(["/reports", "/exports"]);
    expect(
      filterNavItems(reportsNavItems, {
        permissions: ["hris.report.export", "hris.audit.read"],
      }),
    ).toEqual([]);
    expect(filterNavItems(reportsNavItems, { permissions: [] })).toEqual([]);
    expect(
      filterNavGroups({ permissions: [] }).some(
        (group) => group.key === "reports",
      ),
    ).toBe(false);
  });
  it("guards report pages, renders one h1 via PageHeader and keeps boundaries", () => {
    const pages = [
      {
        path: "src/app/(app)/reports/page.tsx",
        tokens: ["hris.report.view"],
        contents: ["PageHeader", "listReportCatalog"],
      },
      {
        path: "src/app/(app)/reports/[key]/page.tsx",
        tokens: ["hris.report.view", "canViewReport"],
        contents: [
          "PageHeader",
          "ReportFiltersForm",
          "ReportTable",
          "SavedViewDialog",
          "DeleteSavedViewButton",
          "ExportRequestDialog",
        ],
      },
      {
        path: "src/app/(app)/exports/page.tsx",
        tokens: ["hris.report.view", "hris.report.export", "hris.audit.read"],
        contents: [
          "PageHeader",
          "listExports",
          "ExportDownloadButton",
          "ExportRequestDialog",
        ],
      },
    ];
    for (const page of pages) {
      const source = read(page.path);
      expect(source, page.path).toContain("requireActor()");
      expect(source, page.path).toContain('redirect("/403")');
      expect(source, page.path).toContain("PageHeader");
      expect(source, page.path).not.toMatch(/<h1[\s>]/);
      for (const token of page.tokens) {
        expect(source, `${page.path} ${token}`).toContain(token);
      }
      for (const component of page.contents) {
        expect(source, `${page.path} ${component}`).toContain(component);
      }
    }
    for (const route of [
      "src/app/(app)/reports",
      "src/app/(app)/reports/[key]",
      "src/app/(app)/exports",
    ]) {
      expect(existsSync(path.join(root, route, "loading.tsx")), route).toBe(
        true,
      );
      expect(existsSync(path.join(root, route, "error.tsx")), route).toBe(true);
    }
    const uiPage = read("src/lib/reporting/ui-page.ts");
    expect(uiPage).toContain("FORBIDDEN_SCOPE");
    expect(uiPage).toContain("TENANT_SCOPE_VIOLATION");
    expect(uiPage).toContain('redirect("/403")');
    expect(uiPage).toContain("notFound()");
  });
  it("keeps en/id catalogues at parity with all main keys and reporting keys", () => {
    const en = JSON.parse(read("src/messages/en.json")) as Record<
      string,
      unknown
    >;
    const idn = JSON.parse(read("src/messages/id.json")) as Record<
      string,
      unknown
    >;
    const enKeys = flattenKeys(en).sort();
    const idKeys = flattenKeys(idn).sort();
    expect(enKeys.length).toBeGreaterThanOrEqual(2568);
    expect(idKeys).toEqual(enKeys);
    expect(flattenKeys(en.reports).sort()).toEqual(
      flattenKeys(idn.reports).sort(),
    );
    for (const key of [
      "reports.index.title",
      "reports.detail.maskedTitle",
      "reports.filters.employeeId",
      "reports.views.messages.created",
      "reports.export.queued",
      "reports.exports.statuses.EXPIRED",
      "reports.exports.messages.downloadStarted",
      "nav.exports",
    ]) {
      expect(enKeys, key).toContain(key);
    }
    expect(
      (en.errors as Record<string, string>).EXPORT_FORMAT_UNSUPPORTED,
    ).toContain("HTML");
    expect(
      (idn.errors as Record<string, string>).EXPORT_FORMAT_UNSUPPORTED,
    ).toContain("HTML");
  });
  it("keeps icon, token and test hygiene in reporting UI sources", () => {
    const files = [
      "src/app/(app)/reports/page.tsx",
      "src/app/(app)/reports/[key]/page.tsx",
      "src/app/(app)/exports/page.tsx",
      "src/components/reporting/export-download-button.tsx",
      "src/components/reporting/export-request-dialog.tsx",
      "src/components/reporting/report-filters-form.tsx",
      "src/components/reporting/report-table.tsx",
      "src/components/reporting/saved-view-dialogs.tsx",
      "src/components/reporting/masked-value.tsx",
    ];
    for (const file of files) {
      const source = read(file);
      expect(source, file).not.toContain("lucide-react");
    }
    const nav = read("src/config/navigation.ts");
    expect(nav).toContain("@x1nx3r/altics-react-icons");
    expect(nav).toContain("hris.report.view");
    expect(nav).toContain("hris.report.export");
    expect(nav).toContain("hris.audit.read");
    const actions = read("src/lib/reporting/ui-actions.ts");
    for (const token of [
      "client_request_id",
      "idempotencyKey",
      "POST /api/v1/reports/${payload.reportKey}/export",
      "POST /api/v1/reports/${payload.reportKey}/views",
      "PATCH /api/v1/reports/${reportKey}/views/${viewId}",
      "DELETE /api/v1/reports/${reportKey}/views/${viewId}",
      "POST /api/v1/exports/${exportJobId}/download-token",
    ]) {
      expect(actions, token).toContain(token);
    }
  });
});
