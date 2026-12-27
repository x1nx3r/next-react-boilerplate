import { describe, expect, it } from "vitest";
import { createXlsxWorkbook } from "@/lib/export/xlsx";
import {
  readXlsxMetadata,
  readXlsxSheetCells,
  readXlsxSheetStrings,
  readZipEntries,
  xlsxSheetNames,
} from "./xlsx-test-helper";

const XML_ESCAPES: Array<[string, string]> = [
  ["<", "&lt;"],
  [">", "&gt;"],
  ["&", "&amp;"],
  ['"', "&quot;"],
  ["'", "&apos;"],
];

describe("minimal XLSX writer", () => {
  it("writes a valid OOXML ZIP package with required parts", () => {
    const bytes = createXlsxWorkbook([
      {
        name: "Report",
        rows: [
          ["name", "note"],
          ["Ani", "ok"],
        ],
      },
      {
        name: "Metadata",
        rows: [
          ["field", "value"],
          ["report", "x"],
        ],
      },
    ]);
    expect(bytes[0]).toBe(0x50);
    expect(bytes[1]).toBe(0x4b);
    const entries = readZipEntries(bytes);
    for (const part of [
      "[Content_Types].xml",
      "_rels/.rels",
      "xl/workbook.xml",
      "xl/_rels/workbook.xml.rels",
      "xl/worksheets/sheet1.xml",
      "xl/worksheets/sheet2.xml",
      "xl/styles.xml",
    ]) {
      expect(entries.has(part), part).toBe(true);
    }
    const contentTypes = Buffer.from(
      entries.get("[Content_Types].xml")!,
    ).toString("utf8");
    expect(contentTypes).toContain(
      "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml",
    );
    expect(contentTypes).toContain('PartName="/xl/worksheets/sheet2.xml"');
    const rootRels = Buffer.from(entries.get("_rels/.rels")!).toString("utf8");
    expect(rootRels).toContain('Target="xl/workbook.xml"');
    const workbook = Buffer.from(entries.get("xl/workbook.xml")!).toString(
      "utf8",
    );
    expect(workbook).toContain('name="Report"');
    expect(workbook).toContain('name="Metadata"');
    expect(workbook).toContain('r:id="rId2"');
    const workbookRels = Buffer.from(
      entries.get("xl/_rels/workbook.xml.rels")!,
    ).toString("utf8");
    expect(workbookRels).toContain('Target="worksheets/sheet1.xml"');
    expect(workbookRels).toContain('Target="styles.xml"');
    expect(xlsxSheetNames(bytes)).toEqual(["Report", "Metadata"]);
    expect(readXlsxSheetStrings(bytes, "Report")).toEqual([
      ["name", "note"],
      ["Ani", "ok"],
    ]);
    expect(readXlsxMetadata(bytes).report).toBe("x");
  });

  it("escapes XML and preserves commas, quotes, newlines and whitespace", () => {
    const tricky = `  A, "B" <script> & 'apos'\nline2  `;
    const bytes = createXlsxWorkbook([
      {
        name: "Data",
        rows: [
          ["heading", "tricky"],
          ["EMP-1", tricky],
          ["blank", ""],
          ["empty-next", null],
          ["", null],
        ],
      },
    ]);
    const entries = readZipEntries(bytes);
    const sheetXml = Buffer.from(
      entries.get("xl/worksheets/sheet1.xml")!,
    ).toString("utf8");
    for (const [raw, escaped] of XML_ESCAPES) {
      expect(tricky.includes(raw)).toBe(true);
      expect(sheetXml).not.toContain(`>${raw}<`);
      expect(sheetXml).toContain(escaped.slice(0, 4));
    }
    expect(sheetXml).toContain('xml:space="preserve"');
    expect(sheetXml).not.toContain("<script>");
    const rows = readXlsxSheetStrings(bytes, "Data");
    expect(rows[1]).toEqual(["EMP-1", tricky]);
    expect(rows[2]).toEqual(["blank", ""]);
    expect(rows[3]).toEqual(["empty-next", ""]);
    expect(rows).toHaveLength(5);
    expect(rows[4]).toEqual(["", ""]);
  });

  it("writes numbers, booleans and dates as typed cells with styles", () => {
    const generated = new Date("2026-06-01T10:00:00.000Z");
    const bytes = createXlsxWorkbook([
      {
        name: "Types",
        rows: [
          ["count", "active", "inactive", "date", "missing", "text"],
          [42.5, true, false, generated, null, "123"],
        ],
      },
    ]);
    const rows = readXlsxSheetCells(bytes, "Types");
    const cells = rows[1]!.cells;
    expect(cells.find((cell) => cell.ref === "A2")).toMatchObject({
      type: "number",
      value: 42.5,
    });
    expect(cells.find((cell) => cell.ref === "B2")).toMatchObject({
      type: "boolean",
      value: true,
    });
    expect(cells.find((cell) => cell.ref === "C2")).toMatchObject({
      type: "boolean",
      value: false,
    });
    const dateCell = cells.find((cell) => cell.ref === "D2");
    expect(dateCell).toMatchObject({ type: "number", style: "1" });
    expect(dateCell?.value).toBeCloseTo(
      (generated.getTime() - Date.UTC(1899, 11, 30)) / 86_400_000,
      6,
    );
    expect(cells.find((cell) => cell.ref === "E2")).toBeUndefined();
    expect(cells.find((cell) => cell.ref === "F2")).toMatchObject({
      type: "string",
      value: "123",
    });
  });

  it("normalizes sheet names and column widths", () => {
    const bytes = createXlsxWorkbook([
      {
        name: "Bad/Sheet:Name*?[]",
        rows: [["a"], ["long value"]],
        columnWidths: [24],
      },
      {
        name: "Bad/Sheet:Name*?[]",
        rows: [["b"]],
      },
      {
        name: "x".repeat(40),
        rows: [["c"]],
      },
    ]);
    const names = xlsxSheetNames(bytes);
    expect(names).toHaveLength(3);
    expect(names[0]).toBe("Bad Sheet Name");
    expect(names[1]).toBe("Bad Sheet Name (2)");
    expect(names[2]?.length).toBeLessThanOrEqual(31);
    const entries = readZipEntries(bytes);
    const sheetXml = Buffer.from(
      entries.get("xl/worksheets/sheet1.xml")!,
    ).toString("utf8");
    expect(sheetXml).toContain('<col min="1" max="1" width="24"');
  });

  it("rejects an empty workbook and corrupt ZIP bytes", () => {
    expect(() => createXlsxWorkbook([])).toThrow();
    const bytes = createXlsxWorkbook([{ name: "Sheet", rows: [["value"]] }]);
    const corrupt = new Uint8Array(bytes);
    corrupt[60] ^= 0xff;
    expect(() => readZipEntries(corrupt)).toThrow();
  });
});
