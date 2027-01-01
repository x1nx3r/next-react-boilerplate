import { Workbook } from "exceljs";
import { describe, expect, it } from "vitest";
import { renderReportXlsx } from "@/lib/reporting/render";
import { readXlsxSheetStrings, xlsxSheetNames } from "./xlsx-test-helper";

const generatedAt = new Date("2026-06-01T10:00:00.000Z");

function sampleResult() {
  return {
    key: "employee.headcount",
    title: "reports.catalog.employee_headcount.title",
    columns: [
      {
        key: "month",
        label: "reports.columns.month",
        type: "code" as const,
      },
      {
        key: "orgUnitName",
        label: "reports.columns.orgUnitName",
        type: "text" as const,
      },
      {
        key: "headcount",
        label: "reports.columns.headcount",
        type: "number" as const,
      },
      {
        key: "status",
        label: "reports.columns.status",
        type: "enum" as const,
        sensitive: true,
      },
      {
        key: "note",
        label: "reports.columns.note",
        type: "longText" as const,
      },
    ],
    rows: [
      {
        month: "2027-01",
        orgUnitName: "Engineering",
        headcount: 12,
        status: "ACTIVE",
        note: "  A, \"B\" <script> & 'apos'\nline 2  ",
      },
      {
        month: "2027-01",
        orgUnitName: null,
        headcount: 3,
        status: "TERMINATED",
        note: "=SUM(A1:A2)",
      },
    ],
    total: 2,
    asOf: generatedAt.toISOString(),
    maskedFields: [],
    filters: {
      orgUnitId: "org-1",
      from: "2027-01-01",
      status: "ACTIVE",
    },
    limit: 50,
    offset: 0,
    nextOffset: null,
  };
}

describe("professional report XLSX", () => {
  it("builds Summary, Report and Metadata sheets with branding and metadata", async () => {
    const bytes = await renderReportXlsx({
      result: sampleResult(),
      jobId: "job-1",
      generatedAt,
      filters: sampleResult().filters,
      sensitive: true,
      companyName: "PT Example",
      tenantName: "STC",
    });
    expect(xlsxSheetNames(bytes)).toEqual(["Summary", "Report", "Metadata"]);
    const summary = readXlsxSheetStrings(bytes, "Summary");
    const summaryText = summary.flat().join(" | ");
    expect(summaryText).toContain("Employee Headcount");
    expect(summaryText).toContain("PT Example  ·  STC");
    expect(summaryText).toContain("CONFIDENTIAL");
    expect(summaryText).toContain("Rows exported");
    expect(summaryText).toContain("Headcount");
    expect(summaryText).toContain("Status");
    expect(summaryText).toContain("Sensitive");
    expect(readXlsxSheetStrings(bytes, "Report")[0]).toEqual([
      "month",
      "orgUnitName",
      "headcount",
      "status",
      "note",
    ]);
    expect(readXlsxSheetStrings(bytes, "Metadata")[0]).toEqual([
      "field",
      "value",
    ]);
  });

  it("applies frozen panes, autofilter, print setup, widths and styled cells", async () => {
    const bytes = await renderReportXlsx({
      result: sampleResult(),
      jobId: "job-1",
      generatedAt,
      filters: sampleResult().filters,
      sensitive: true,
      companyName: "PT Example",
      tenantName: "STC",
    });
    const workbook = new Workbook();
    type ExcelJsLoadInput = Parameters<typeof workbook.xlsx.load>[0];
    await workbook.xlsx.load(bytes as unknown as ExcelJsLoadInput);
    const summary = workbook.getWorksheet("Summary")!;
    expect(summary.views[0]).toMatchObject({ showGridLines: false });
    expect(summary.getCell("A1").value).toBe("Employee Headcount");
    expect(summary.getCell("A1").font).toMatchObject({
      bold: true,
      size: 20,
      color: { argb: "FFFFFFFF" },
    });
    expect(summary.getCell("A1").fill).toMatchObject({
      type: "pattern",
      pattern: "solid",
      fgColor: { argb: "FF0D253D" },
    });

    const report = workbook.getWorksheet("Report")!;
    expect(report.views[0]).toMatchObject({
      state: "frozen",
      xSplit: 1,
      ySplit: 1,
      showGridLines: false,
    });
    expect(report.autoFilter).toBe("A1:E1");
    expect(report.pageSetup).toMatchObject({
      orientation: "landscape",
      fitToPage: true,
      fitToWidth: 1,
      printTitlesRow: "1:1",
    });
    expect(report.headerFooter.oddFooter).toContain("CONFIDENTIAL");
    expect(report.getColumn(2).width).toBeGreaterThanOrEqual(12);
    expect(report.getCell("A1").font).toMatchObject({ bold: true });
    expect(report.getCell("A1").fill).toMatchObject({
      fgColor: { argb: "FF0D253D" },
    });
    expect(report.getCell("A1").note).toContain("Display label");
    expect(report.getCell("C2").value).toBe(12);
    expect(report.getCell("C2").alignment?.horizontal).toBe("right");
    expect(report.getCell("C2").numFmt).toBe("#,##0.##");
    expect(report.getCell("D2").fill).toMatchObject({
      fgColor: { argb: "FFE8F5EE" },
    });
    expect(report.getCell("D3").fill).toMatchObject({
      fgColor: { argb: "FFFEE4E2" },
    });
    expect(report.getCell("B3").fill).toMatchObject({
      fgColor: { argb: "FFF8FAFC" },
    });
    expect(report.getCell("E2").value).toBe(
      "  A, \"B\" <script> & 'apos'\nline 2  ",
    );
    expect(report.getCell("E3").value).toBe("=SUM(A1:A2)");

    const metadata = workbook.getWorksheet("Metadata")!;
    expect(metadata.views[0]).toMatchObject({ showGridLines: false });
    expect(metadata.getCell("A1").font).toMatchObject({ bold: true });
    expect(readXlsxSheetStrings(bytes, "Report")[2]?.[4]).toBe("=SUM(A1:A2)");
  });
});
