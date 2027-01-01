import type { ReactElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { beforeEach, describe, expect, it, vi } from "vitest";
class RedirectSignal extends Error {
  constructor(public readonly url: string) {
    super(`REDIRECT:${url}`);
    this.name = "RedirectSignal";
  }
}
class NotFoundSignal extends Error {
  constructor() {
    super("NOT_FOUND");
    this.name = "NotFoundSignal";
  }
}
const intlState = vi.hoisted(() => ({ locale: "en" }));
const mocks = vi.hoisted(() => ({
  requireActor: vi.fn(),
  redirect: vi.fn(),
  notFound: vi.fn(),
  listReportCatalog: vi.fn(),
  canViewReport: vi.fn(),
  runReport: vi.fn(),
  getReportDefinition: vi.fn(),
  listReportDefinitions: vi.fn(),
  listSavedViews: vi.fn(),
  listExports: vi.fn(),
  getReportingTimezone: vi.fn(),
}));
vi.mock("server-only", () => ({}));
vi.mock("next/navigation", () => ({
  redirect: (url: string) => mocks.redirect(url),
  notFound: () => mocks.notFound(),
  useRouter: () => ({
    push: vi.fn(),
    replace: vi.fn(),
    refresh: vi.fn(),
  }),
  usePathname: () => "/exports",
}));
vi.mock("next-intl/server", async () => {
  const fs = await import("node:fs");
  const path = await import("node:path");
  const read = (locale: string) =>
    JSON.parse(
      fs.readFileSync(
        path.join(process.cwd(), `src/messages/${locale}.json`),
        "utf8",
      ),
    ) as Record<string, unknown>;
  const catalogues: Record<string, Record<string, unknown>> = {
    en: read("en"),
    id: read("id"),
  };
  const resolve = (locale: string, key: string): string | undefined => {
    const value = key
      .split(".")
      .reduce<unknown>(
        (current, segment) =>
          current && typeof current === "object"
            ? (current as Record<string, unknown>)[segment]
            : undefined,
        catalogues[locale],
      );
    return typeof value === "string" ? value : undefined;
  };
  const translate = (
    locale: string,
    namespace: string | undefined,
    key: string,
    values?: Record<string, unknown>,
  ) => {
    const template =
      resolve(locale, namespace ? `${namespace}.${key}` : key) ?? key;
    return template.replace(/\{(\w+)\}/g, (_, name: string) =>
      String(values?.[name] ?? ""),
    );
  };
  return {
    getTranslations: async (namespace?: string) => {
      return (key: string, values?: Record<string, unknown>) =>
        translate(intlState.locale, namespace, key, values);
    },
    getLocale: async () => intlState.locale,
  };
});
vi.mock("next-intl", async () => {
  const fs = await import("node:fs");
  const path = await import("node:path");
  const read = (locale: string) =>
    JSON.parse(
      fs.readFileSync(
        path.join(process.cwd(), `src/messages/${locale}.json`),
        "utf8",
      ),
    ) as Record<string, unknown>;
  const catalogues: Record<string, Record<string, unknown>> = {
    en: read("en"),
    id: read("id"),
  };
  const resolve = (locale: string, key: string): string | undefined => {
    const value = key
      .split(".")
      .reduce<unknown>(
        (current, segment) =>
          current && typeof current === "object"
            ? (current as Record<string, unknown>)[segment]
            : undefined,
        catalogues[locale],
      );
    return typeof value === "string" ? value : undefined;
  };
  return {
    useTranslations: (namespace?: string) => (key: string) =>
      resolve(intlState.locale, namespace ? `${namespace}.${key}` : key) ?? key,
  };
});
vi.mock("@/lib/identity/actor", () => ({
  requireActor: () => mocks.requireActor(),
}));
vi.mock("@/lib/reporting/queries", () => ({
  listReportCatalog: (...args: unknown[]) => mocks.listReportCatalog(...args),
  canViewReport: (...args: unknown[]) => mocks.canViewReport(...args),
  reportQueryMaskedFields: () => [],
  runReport: (...args: unknown[]) => mocks.runReport(...args),
}));
vi.mock("@/lib/reporting/catalog", () => ({
  getReportDefinition: (...args: unknown[]) =>
    mocks.getReportDefinition(...args),
  listReportDefinitions: (...args: unknown[]) =>
    mocks.listReportDefinitions(...args),
}));
vi.mock("@/lib/reporting/saved-views", () => ({
  listSavedViews: (...args: unknown[]) => mocks.listSavedViews(...args),
}));
vi.mock("@/lib/reporting/export", () => ({
  listExports: (...args: unknown[]) => mocks.listExports(...args),
}));
vi.mock("@/components/reporting/queries", () => ({
  getReportingTimezone: (...args: unknown[]) =>
    mocks.getReportingTimezone(...args),
}));
vi.mock("@/components/reporting/report-filters-form", () => ({
  ReportFiltersForm: () => null,
}));
vi.mock("@/components/reporting/report-table", () => ({
  ReportTable: () => null,
}));
vi.mock("@/components/reporting/saved-view-dialogs", () => ({
  SavedViewDialog: () => null,
  DeleteSavedViewButton: () => null,
}));
vi.mock("@/components/reporting/export-request-dialog", () => ({
  ExportRequestDialog: () => null,
}));
vi.mock("@/components/reporting/export-download-button", () => ({
  ExportDownloadButton: () => null,
}));
import { PermissionError } from "@/lib/identity/authorize";
import { DomainError } from "@/lib/platform/errors";
import ExportsPage from "@/app/(app)/exports/page";
import ReportDetailPage from "@/app/(app)/reports/[key]/page";
import ReportsCatalogPage from "@/app/(app)/reports/page";
const definition = {
  key: "employee.headcount",
  title: "reports.catalog.employee_headcount.title",
  ownerModule: "people",
  permission: "hris.report.view",
  filters: ["orgUnitId", "status", "year"],
  columns: [
    { key: "month", label: "reports.columns.month" },
    { key: "headcount", label: "reports.columns.headcount" },
  ],
  formats: ["XLSX", "HTML"],
  exportPermission: "hris.report.export",
};
const catalogEntry = {
  ...definition,
};
const result = {
  key: definition.key,
  title: definition.title,
  columns: definition.columns,
  rows: [{ month: "2026-01", headcount: 12 }],
  total: 1,
  asOf: "2026-01-02T10:00:00.000Z",
  maskedFields: [],
  filters: { status: "ACTIVE" },
};
function actor(permissions: string[]) {
  return {
    userId: "user-1",
    tenantId: "tenant-1",
    companyIds: ["company-1"],
    permissions: new Set(permissions),
    scopes: [],
    impersonation: null,
    requestId: "req-reporting-page",
  };
}
async function capture(promise: Promise<unknown>) {
  return promise.catch((error: unknown) => error);
}
beforeEach(() => {
  vi.clearAllMocks();
  intlState.locale = "en";
  mocks.redirect.mockImplementation((url: string) => {
    throw new RedirectSignal(url);
  });
  mocks.notFound.mockImplementation(() => {
    throw new NotFoundSignal();
  });
  mocks.getReportingTimezone.mockResolvedValue("Asia/Jakarta");
  mocks.getReportDefinition.mockReturnValue(definition);
  mocks.listReportDefinitions.mockReturnValue([definition]);
  mocks.listReportCatalog.mockReturnValue([catalogEntry]);
  mocks.canViewReport.mockReturnValue(true);
  mocks.listSavedViews.mockResolvedValue([]);
  mocks.runReport.mockResolvedValue(result);
  mocks.listExports.mockResolvedValue({ data: [], nextCursor: null });
});
describe("reports catalog page guard", () => {
  it("redirects /reports to /403 without hris.report.view", async () => {
    mocks.requireActor.mockResolvedValue(actor(["hris.employee.read"]));
    const caught = await capture(ReportsCatalogPage());
    expect(caught).toBeInstanceOf(RedirectSignal);
    expect((caught as RedirectSignal).url).toBe("/403");
    expect(mocks.listReportCatalog).not.toHaveBeenCalled();
  });
  it("renders /reports for report viewers", async () => {
    mocks.requireActor.mockResolvedValue(actor(["hris.report.view"]));
    const caught = await capture(ReportsCatalogPage());
    expect(caught).not.toBeInstanceOf(Error);
    expect(mocks.listReportCatalog).toHaveBeenCalled();
  });
});
describe("report detail page guards and error mapping", () => {
  it("redirects /reports/[key] to /403 without hris.report.view", async () => {
    mocks.requireActor.mockResolvedValue(actor(["hris.employee.read"]));
    const caught = await capture(
      ReportDetailPage({
        params: Promise.resolve({ key: "employee.headcount" }),
        searchParams: Promise.resolve({}),
      }),
    );
    expect(caught).toBeInstanceOf(RedirectSignal);
    expect((caught as RedirectSignal).url).toBe("/403");
    expect(mocks.runReport).not.toHaveBeenCalled();
  });
  it("maps unknown reports to notFound and forbidden definitions to /403", async () => {
    mocks.requireActor.mockResolvedValue(actor(["hris.report.view"]));
    mocks.getReportDefinition.mockReturnValueOnce(undefined);
    const missing = await capture(
      ReportDetailPage({
        params: Promise.resolve({ key: "missing.report" }),
        searchParams: Promise.resolve({}),
      }),
    );
    expect(missing).toBeInstanceOf(NotFoundSignal);
    mocks.getReportDefinition.mockReturnValueOnce(definition);
    mocks.canViewReport.mockReturnValueOnce(false);
    const forbidden = await capture(
      ReportDetailPage({
        params: Promise.resolve({ key: definition.key }),
        searchParams: Promise.resolve({}),
      }),
    );
    expect(forbidden).toBeInstanceOf(RedirectSignal);
    expect((forbidden as RedirectSignal).url).toBe("/403");
  });
  it("maps scope/tenant command errors to /403, missing to notFound and validation to inline state", async () => {
    mocks.requireActor.mockResolvedValue(actor(["hris.report.view"]));
    for (const error of [
      new PermissionError("FORBIDDEN_SCOPE"),
      new DomainError("TENANT_SCOPE_VIOLATION"),
    ]) {
      mocks.runReport.mockRejectedValueOnce(error);
      const caught = await capture(
        ReportDetailPage({
          params: Promise.resolve({ key: definition.key }),
          searchParams: Promise.resolve({}),
        }),
      );
      expect(caught).toBeInstanceOf(RedirectSignal);
      expect((caught as RedirectSignal).url).toBe("/403");
    }
    mocks.runReport.mockRejectedValueOnce(new DomainError("REPORT_NOT_FOUND"));
    const missing = await capture(
      ReportDetailPage({
        params: Promise.resolve({ key: definition.key }),
        searchParams: Promise.resolve({}),
      }),
    );
    expect(missing).toBeInstanceOf(NotFoundSignal);
    for (const code of [
      "VALIDATION_FAILED",
      "FILTER_NOT_ALLOWED",
      "RANGE_TOO_LARGE",
    ]) {
      mocks.runReport.mockRejectedValueOnce(new DomainError(code));
      const caught = await capture(
        ReportDetailPage({
          params: Promise.resolve({ key: definition.key }),
          searchParams: Promise.resolve({ status: "BAD" }),
        }),
      );
      expect(caught).not.toBeInstanceOf(Error);
    }
    mocks.runReport.mockRejectedValueOnce(new DomainError("BOOM"));
    const unexpected = await capture(
      ReportDetailPage({
        params: Promise.resolve({ key: definition.key }),
        searchParams: Promise.resolve({}),
      }),
    );
    expect(unexpected).toBeInstanceOf(DomainError);
    expect((unexpected as DomainError).code).toBe("BOOM");
  });
  it("maps saved view scope failures to /403 and renders applied views", async () => {
    mocks.requireActor.mockResolvedValue(actor(["hris.report.view"]));
    mocks.listSavedViews.mockRejectedValueOnce(
      new PermissionError("FORBIDDEN_SCOPE"),
    );
    const caught = await capture(
      ReportDetailPage({
        params: Promise.resolve({ key: definition.key }),
        searchParams: Promise.resolve({}),
      }),
    );
    expect(caught).toBeInstanceOf(RedirectSignal);
    expect((caught as RedirectSignal).url).toBe("/403");
    mocks.listSavedViews.mockResolvedValueOnce([
      {
        id: "view-1",
        userId: "user-1",
        reportKey: definition.key,
        name: "Active",
        filters: { status: "ACTIVE" },
        sort: null,
        visibility: "PRIVATE",
        createdAt: "2026-01-01T00:00:00.000Z",
        updatedAt: "2026-01-01T00:00:00.000Z",
      },
    ]);
    const allowed = await capture(
      ReportDetailPage({
        params: Promise.resolve({ key: definition.key }),
        searchParams: Promise.resolve({ view: "view-1" }),
      }),
    );
    expect(allowed).not.toBeInstanceOf(Error);
    expect(mocks.runReport).toHaveBeenCalledWith(
      expect.any(Object),
      definition.key,
      { status: "ACTIVE" },
    );
  });
  it("requests and renders server-paginated report results with filter links", async () => {
    mocks.requireActor.mockResolvedValue(actor(["hris.report.view"]));
    mocks.runReport.mockResolvedValueOnce({
      ...result,
      rows: [{ month: "2026-01", headcount: 12 }],
      total: 120,
      limit: 50,
      offset: 0,
      nextOffset: 50,
    });
    const firstElement = await ReportDetailPage({
      params: Promise.resolve({ key: definition.key }),
      searchParams: Promise.resolve({ status: "ACTIVE" }),
    });
    const firstHtml = renderToStaticMarkup(firstElement as ReactElement);
    expect(firstHtml).toContain("Showing 1-1 of 120");
    expect(firstHtml).toContain("status=ACTIVE&amp;page=2");
    expect(firstHtml).toContain('data-testid="table-pagination"');
    expect(firstHtml).toContain('aria-label="Page 1"');
    expect(firstHtml).toMatch(/aria-current="page"[^>]*>1</);

    mocks.runReport.mockResolvedValueOnce({
      ...result,
      rows: [{ month: "2026-02", headcount: 13 }],
      total: 120,
      limit: 50,
      offset: 50,
      nextOffset: 100,
    });
    const secondElement = await ReportDetailPage({
      params: Promise.resolve({ key: definition.key }),
      searchParams: Promise.resolve({ status: "ACTIVE", page: "2" }),
    });
    expect(mocks.runReport).toHaveBeenLastCalledWith(
      expect.any(Object),
      definition.key,
      { status: "ACTIVE" },
      { pagination: { limit: 50, offset: 50 } },
    );
    const secondHtml = renderToStaticMarkup(secondElement as ReactElement);
    expect(secondHtml).toContain("Showing 51-51 of 120");
    expect(secondHtml).toContain(
      'href="/reports/employee.headcount?status=ACTIVE"',
    );
    expect(secondHtml).toContain("status=ACTIVE&amp;page=3");
    expect(secondHtml).toMatch(/aria-current="page"[^>]*>2</);
  });
  it("passes custom report page sizes to runReport and preserves them in links", async () => {
    mocks.requireActor.mockResolvedValue(actor(["hris.report.view"]));
    mocks.runReport.mockResolvedValueOnce({
      ...result,
      rows: [{ month: "2026-01", headcount: 12 }],
      total: 120,
      limit: 10,
      offset: 10,
      nextOffset: 20,
    });
    const element = await ReportDetailPage({
      params: Promise.resolve({ key: definition.key }),
      searchParams: Promise.resolve({
        status: "ACTIVE",
        page: "2",
        pageSize: "10",
      }),
    });
    expect(mocks.runReport).toHaveBeenLastCalledWith(
      expect.any(Object),
      definition.key,
      { status: "ACTIVE" },
      { pagination: { limit: 10, offset: 10 } },
    );
    const html = renderToStaticMarkup(element as ReactElement);
    expect(html).toContain("Showing 11-11 of 120");
    expect(html).toContain("status=ACTIVE&amp;pageSize=10&amp;page=3");
    expect(html).toContain('aria-current="true"');
    expect(html).toContain('value="10"');
  });
});
describe("exports page guard and error mapping", () => {
  it("redirects /exports to /403 without report.view or export/audit permission", async () => {
    mocks.requireActor.mockResolvedValue(actor(["hris.report.export"]));
    const missingView = await capture(
      ExportsPage({ searchParams: Promise.resolve({}) }),
    );
    expect(missingView).toBeInstanceOf(RedirectSignal);
    expect((missingView as RedirectSignal).url).toBe("/403");
    mocks.requireActor.mockResolvedValue(actor(["hris.report.view"]));
    const missingExport = await capture(
      ExportsPage({ searchParams: Promise.resolve({}) }),
    );
    expect(missingExport).toBeInstanceOf(RedirectSignal);
    expect((missingExport as RedirectSignal).url).toBe("/403");
    expect(mocks.listExports).not.toHaveBeenCalled();
  });
  it("renders localized pagination labels and urls on /exports", async () => {
    mocks.requireActor.mockResolvedValue(
      actor(["hris.report.view", "hris.report.export"]),
    );
    mocks.listExports.mockResolvedValue({
      data: [
        {
          id: "job-1",
          jobId: "job-1",
          reportKey: definition.key,
          format: "XLSX",
          filters: {},
          status: "DONE",
          rowCount: 2,
          artifactExpiresAt: null,
          artifactReady: true,
          error: null,
          createdAt: "2026-01-01T00:00:00.000Z",
          startedAt: null,
          finishedAt: null,
        },
      ],
      nextCursor: "next-1",
    });
    const element = await ExportsPage({
      searchParams: Promise.resolve({ cursor: "cursor-1" }),
    });
    const html = renderToStaticMarkup(element as ReactElement);
    expect(html).toContain('aria-label="Newer jobs"');
    expect(html).toContain('aria-label="Older jobs"');
    expect(html).toContain('href="/exports"');
    expect(html).toContain("cursor=next-1");
    expect(html).toContain("history=cursor-1");
    expect(html).toContain('aria-label="Page 2"');
    expect(html).toContain('aria-label="Pagination"');
    expect(html).toContain('aria-current="page"');
    expect(html).toMatch(/aria-current="page"[^>]*>2</);
  });
  it("renders page 3 from tracked history without claiming page 2 is active", async () => {
    mocks.requireActor.mockResolvedValue(
      actor(["hris.report.view", "hris.report.export"]),
    );
    mocks.listExports.mockResolvedValue({
      data: [
        {
          id: "job-1",
          jobId: "job-1",
          reportKey: definition.key,
          format: "XLSX",
          filters: {},
          status: "DONE",
          rowCount: 2,
          artifactExpiresAt: null,
          artifactReady: true,
          error: null,
          createdAt: "2026-01-01T00:00:00.000Z",
          startedAt: null,
          finishedAt: null,
        },
      ],
      nextCursor: "next-2",
    });
    const element = await ExportsPage({
      searchParams: Promise.resolve({
        cursor: "next-1",
        history: "cursor-1",
      }),
    });
    const html = renderToStaticMarkup(element as ReactElement);
    expect(html).toContain('aria-label="Page 3"');
    expect(html).toMatch(/aria-current="page"[^>]*>3</);
    expect(html).not.toMatch(/aria-current="page"[^>]*>2</);
    expect(html).toContain('href="/exports?cursor=cursor-1"');
    expect(html).toContain("cursor=next-2");
    expect(html).toContain("history=cursor-1%2Cnext-1");
  });
  it("renders Indonesian pagination landmarks and aria-current without English labels", async () => {
    intlState.locale = "id";
    mocks.requireActor.mockResolvedValue(
      actor(["hris.report.view", "hris.report.export"]),
    );
    mocks.listExports.mockResolvedValue({
      data: [
        {
          id: "job-1",
          jobId: "job-1",
          reportKey: definition.key,
          format: "XLSX",
          filters: {},
          status: "DONE",
          rowCount: 2,
          artifactExpiresAt: null,
          artifactReady: true,
          error: null,
          createdAt: "2026-01-01T00:00:00.000Z",
          startedAt: null,
          finishedAt: null,
        },
      ],
      nextCursor: "next-1",
    });
    const element = await ExportsPage({
      searchParams: Promise.resolve({ cursor: "cursor-1" }),
    });
    const html = renderToStaticMarkup(element as ReactElement);
    expect(html).toContain('data-testid="table-pagination"');
    expect(html).toContain('aria-label="Navigasi halaman"');
    expect(html).not.toContain('aria-label="pagination"');
    expect(html).not.toContain('aria-label="Pagination"');
    expect(html).not.toContain('aria-label="breadcrumb"');
    expect(html).toContain('aria-label="Pekerjaan lebih baru"');
    expect(html).toContain('aria-label="Pekerjaan lebih lama"');
    expect(html).toContain('aria-label="Halaman 2"');
    expect(html).toContain('aria-current="page"');
    expect(html).toMatch(/aria-current="page"[^>]*>2</);
  });
  it("renders jobs with export or audit permission and maps page errors", async () => {
    mocks.requireActor.mockResolvedValue(
      actor(["hris.report.view", "hris.report.export"]),
    );
    const allowed = await capture(
      ExportsPage({ searchParams: Promise.resolve({}) }),
    );
    expect(allowed).not.toBeInstanceOf(Error);
    expect(mocks.listExports).toHaveBeenCalledWith(expect.any(Object), {
      limit: 50,
      cursor: undefined,
    });
    mocks.listExports.mockRejectedValueOnce(
      new PermissionError("FORBIDDEN_SCOPE"),
    );
    const forbidden = await capture(
      ExportsPage({ searchParams: Promise.resolve({}) }),
    );
    expect(forbidden).toBeInstanceOf(RedirectSignal);
    expect((forbidden as RedirectSignal).url).toBe("/403");
    mocks.requireActor.mockResolvedValue(
      actor(["hris.report.view", "hris.audit.read"]),
    );
    mocks.listExports.mockResolvedValueOnce({ data: [], nextCursor: null });
    const auditAllowed = await capture(
      ExportsPage({ searchParams: Promise.resolve({ cursor: "cursor-1" }) }),
    );
    expect(auditAllowed).not.toBeInstanceOf(Error);
    expect(mocks.listExports).toHaveBeenLastCalledWith(expect.any(Object), {
      limit: 50,
      cursor: "cursor-1",
    });
    mocks.listExports.mockRejectedValueOnce(new DomainError("NOT_FOUND"));
    const missing = await capture(
      ExportsPage({ searchParams: Promise.resolve({}) }),
    );
    expect(missing).toBeInstanceOf(NotFoundSignal);
  });
  it("passes custom export page sizes to listExports and keeps them in links", async () => {
    mocks.requireActor.mockResolvedValue(
      actor(["hris.report.view", "hris.report.export"]),
    );
    mocks.listExports.mockResolvedValue({
      data: [
        {
          id: "job-1",
          jobId: "job-1",
          reportKey: definition.key,
          format: "XLSX",
          filters: {},
          status: "DONE",
          rowCount: 2,
          artifactExpiresAt: null,
          artifactReady: true,
          error: null,
          createdAt: "2026-01-01T00:00:00.000Z",
          startedAt: null,
          finishedAt: null,
        },
      ],
      nextCursor: "next-1",
    });
    const element = await ExportsPage({
      searchParams: Promise.resolve({ pageSize: "200", cursor: "cursor-1" }),
    });
    expect(mocks.listExports).toHaveBeenCalledWith(expect.any(Object), {
      limit: 200,
      cursor: "cursor-1",
    });
    const html = renderToStaticMarkup(element as ReactElement);
    expect(html).toContain("pageSize=200");
    expect(html).toContain("cursor=next-1");
    expect(html).toContain('value="200"');
  });
});
