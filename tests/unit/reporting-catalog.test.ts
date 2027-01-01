import { afterEach, describe, expect, it } from "vitest";
import { DomainError } from "@/lib/platform/errors";
import { REPORT_CATALOG, getReportDefinition } from "@/lib/reporting/catalog";
import {
  EXPORT_DOWNLOAD_TOKEN_TTL_SECONDS,
  signExportDownloadToken,
  verifyExportDownloadToken,
} from "@/lib/reporting/download";
import {
  normalizeReportFilters,
  parseReportFormat,
} from "@/lib/reporting/filters";
import {
  renderArtifactForFormat,
  renderReportHtml,
  renderReportXlsx,
} from "@/lib/reporting/render";
import {
  readXlsxMetadata,
  readXlsxSheetStrings,
  readZipEntries,
} from "./xlsx-test-helper";
const previousSecret = process.env.BETTER_AUTH_SECRET;
function restoreSecret() {
  if (previousSecret === undefined) {
    delete process.env.BETTER_AUTH_SECRET;
  } else {
    process.env.BETTER_AUTH_SECRET = previousSecret;
  }
}
const EXPECTED_KEYS = [
  "employee.directory",
  "employee.headcount",
  "attendance.recap",
  "leave.balances",
  "leave.recap",
  "payroll.summary",
  "payroll.variance",
  "hiring.pipeline",
  "hiring.candidates",
  "performance.rating_distribution",
  "performance.competency_gap",
  "identity.access_review",
  "audit.events",
];
async function capture(fn: () => unknown): Promise<unknown> {
  try {
    await fn();
  } catch (error) {
    return error;
  }
  throw new Error("Expected an error.");
}
afterEach(() => {
  restoreSecret();
});
describe("W6.A report catalog", () => {
  it("defines every v1 report key with XLSX and HTML formats", () => {
    expect(REPORT_CATALOG.map((definition) => definition.key).sort()).toEqual(
      [...EXPECTED_KEYS].sort(),
    );
    for (const definition of REPORT_CATALOG) {
      expect(definition.title.length).toBeGreaterThan(0);
      expect(definition.ownerModule.length).toBeGreaterThan(0);
      expect(definition.permission.length).toBeGreaterThan(0);
      expect(definition.formats).toEqual(["XLSX", "HTML"]);
      expect(definition.columns.length).toBeGreaterThan(0);
      const keys = definition.columns.map((column) => column.key);
      expect(new Set(keys).size).toBe(keys.length);
      expect(new Set(definition.filters).size).toBe(definition.filters.length);
      for (const column of definition.columns) {
        if (column.sensitive) {
          expect(typeof column.permission).toBe("string");
        }
      }
    }
    expect(getReportDefinition("employee.directory")?.ownerModule).toBe(
      "people",
    );
    expect(getReportDefinition("missing.report")).toBeUndefined();
  });
  it("rejects unknown and prototype filters and oversized ranges", async () => {
    const definition = getReportDefinition("employee.directory")!;
    const unknown = await capture(() =>
      normalizeReportFilters(definition, { salary: "15000000" }),
    );
    expect(unknown).toBeInstanceOf(DomainError);
    expect((unknown as DomainError).code).toBe("FILTER_NOT_ALLOWED");
    expect((unknown as DomainError).httpStatus).toBe(422);
    expect((unknown as DomainError).fields).toEqual({
      salary: "filter_not_allowed",
    });
    const proto = await capture(() =>
      normalizeReportFilters(definition, JSON.parse('{"__proto__":{"x":1}}')),
    );
    expect(proto).toBeInstanceOf(DomainError);
    expect((proto as DomainError).code).toBe("VALIDATION_FAILED");
    const attendance = getReportDefinition("attendance.recap")!;
    const large = await capture(() =>
      normalizeReportFilters(attendance, {
        from: "2020-01-01",
        to: "2026-01-01",
      }),
    );
    expect(large).toBeInstanceOf(DomainError);
    expect((large as DomainError).code).toBe("RANGE_TOO_LARGE");
    expect((large as DomainError).httpStatus).toBe(422);
    const badDate = await capture(() =>
      normalizeReportFilters(attendance, { from: "2026-02-30" }),
    );
    expect((badDate as DomainError).code).toBe("VALIDATION_FAILED");
    const badYear = await capture(() =>
      normalizeReportFilters(getReportDefinition("leave.balances")!, {
        year: "abc",
      }),
    );
    expect((badYear as DomainError).code).toBe("VALIDATION_FAILED");
  });
  it("parses XLSX/HTML formats and rejects CSV and other formats", async () => {
    expect(parseReportFormat(undefined)).toBe("XLSX");
    expect(parseReportFormat("html")).toBe("HTML");
    expect(parseReportFormat(" xlsx ")).toBe("XLSX");
    for (const rejected of ["CSV", "PDF"]) {
      const unsupported = await capture(() => parseReportFormat(rejected));
      expect(unsupported).toBeInstanceOf(DomainError);
      expect((unsupported as DomainError).code).toBe(
        "EXPORT_FORMAT_UNSUPPORTED",
      );
      expect((unsupported as DomainError).httpStatus).toBe(422);
    }
  });
});
describe("W6.A report artifact rendering", () => {
  const result = {
    key: "employee.directory",
    title: "reports.catalog.employee_directory.title",
    columns: [
      { key: "employeeCode", label: "reports.columns.employeeCode" },
      { key: "legalName", label: "reports.columns.legalName" },
    ],
    rows: [
      { employeeCode: "EMP-1", legalName: 'A, "B" <script>' },
      { employeeCode: "EMP-2", legalName: null },
    ],
    total: 2,
    asOf: "2026-06-01T10:00:00.000Z",
    maskedFields: [],
    filters: { orgUnitId: "org-1" },
  };
  const generatedAt = new Date("2026-06-01T10:00:00.000Z");
  it("renders an XLSX workbook with data rows and metadata sheet", async () => {
    const bytes = await renderReportXlsx({
      result,
      jobId: "job-1",
      generatedAt,
      filters: result.filters,
    });
    const entries = readZipEntries(bytes);
    for (const required of [
      "[Content_Types].xml",
      "_rels/.rels",
      "xl/workbook.xml",
      "xl/_rels/workbook.xml.rels",
      "xl/worksheets/sheet1.xml",
      "xl/worksheets/sheet2.xml",
    ]) {
      expect(entries.has(required), required).toBe(true);
    }
    const rows = readXlsxSheetStrings(bytes, "Report");
    expect(rows[0]).toEqual(["employeeCode", "legalName"]);
    expect(rows[1]).toEqual(["EMP-1", 'A, "B" <script>']);
    expect(rows[2]).toEqual(["EMP-2", ""]);
    const metadata = readXlsxMetadata(bytes);
    expect(metadata.report).toBe("employee.directory");
    expect(metadata.reportKey).toBe("employee.directory");
    expect(metadata.exportJobId).toBe("job-1");
    expect(metadata.generatedAt).toBe(generatedAt.toISOString());
    expect(metadata.rowCount).toBe("2");
    expect(JSON.parse(metadata.filters ?? "{}")).toEqual({
      orgUnitId: "org-1",
    });
  });
  it("renders print-friendly HTML with company, title, period, timestamp and CONFIDENTIAL banner", () => {
    const html = renderReportHtml({
      result,
      jobId: "job-1",
      generatedAt,
      filters: { from: "2026-01-01", to: "2026-06-30" },
      sensitive: true,
      companyName: "PT Example",
      tenantName: "STC",
    });
    expect(html).toContain("PT Example");
    expect(html).toContain("STC");
    expect(html).toContain("CONFIDENTIAL");
    expect(html).toContain("2026-01-01 to 2026-06-30");
    expect(html).toContain(generatedAt.toISOString());
    expect(html).toContain("reports.catalog.employee_directory.title");
    expect(html).toContain("&lt;script&gt;");
    expect(html).not.toContain("<script>");
    const nonSensitive = renderReportHtml({
      result,
      jobId: "job-1",
      generatedAt,
      filters: {},
      sensitive: false,
    });
    expect(nonSensitive).not.toContain("CONFIDENTIAL");
  });
  it("renders both formats through the artifact helper", async () => {
    const xlsx = await renderArtifactForFormat(
      { result, jobId: "j", generatedAt, filters: {} },
      "XLSX",
    );
    expect(xlsx.extension).toBe("xlsx");
    expect(xlsx.contentType).toBe(
      "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
    );
    expect(readXlsxSheetStrings(xlsx.bytes, "Report")[0]).toEqual([
      "employeeCode",
      "legalName",
    ]);
    const html = await renderArtifactForFormat(
      { result, jobId: "j", generatedAt, filters: {} },
      "HTML",
    );
    expect(html.extension).toBe("html");
    expect(html.contentType).toContain("text/html");
  });
});
describe("W6.A signed export download tokens", () => {
  const now = new Date("2026-06-01T10:00:00.000Z");
  function payload(overrides = {}) {
    return {
      type: "export" as const,
      exportJobId: "job-1",
      userId: "user-1",
      tenantId: "tenant-1",
      expiresAt: new Date(
        now.getTime() + EXPORT_DOWNLOAD_TOKEN_TTL_SECONDS * 1000,
      ).toISOString(),
      ...overrides,
    };
  }
  it("signs and verifies a round-trip with the shared HMAC secret", () => {
    process.env.BETTER_AUTH_SECRET = "test-secret-value-1234567890";
    const value = payload();
    const token = signExportDownloadToken(value);
    expect(token.split(".")).toHaveLength(2);
    expect(verifyExportDownloadToken(token, now)).toEqual(value);
  });
  it("rejects tampering and expired tokens", async () => {
    process.env.BETTER_AUTH_SECRET = "test-secret-value-1234567890";
    const token = signExportDownloadToken(payload());
    const [encoded, signature] = token.split(".");
    const flipped =
      signature!.slice(0, -1) + (signature!.endsWith("A") ? "B" : "A");
    const tampered = await capture(() =>
      verifyExportDownloadToken(`${encoded}.${flipped}`, now),
    );
    expect(tampered).toBeInstanceOf(DomainError);
    expect((tampered as DomainError).code).toBe("UNAUTHORIZED");
    const expiredToken = signExportDownloadToken(
      payload({
        expiresAt: new Date(now.getTime() - 1000).toISOString(),
      }),
    );
    const expired = await capture(() =>
      verifyExportDownloadToken(expiredToken, now),
    );
    expect(expired).toBeInstanceOf(DomainError);
    expect((expired as DomainError).code).toBe("URL_EXPIRED");
    expect((expired as DomainError).httpStatus).toBe(403);
  });
});
