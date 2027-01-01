import { Workbook, type Cell, type Fill } from "exceljs";
import { XLSX_CONTENT_TYPE } from "@/lib/export/xlsx";
import { reportColumnType } from "@/lib/reporting/table";
import {
  isDatabaseIdColumnKey,
  type ReportColumn,
  type ReportResult,
} from "@/lib/reporting/types";
export type RenderArtifactInput = {
  result: ReportResult;
  jobId: string;
  generatedAt: Date;
  filters: Record<string, unknown>;
  sensitive?: boolean;
  companyName?: string;
  tenantName?: string;
};
export function formatCellValue(value: unknown): string {
  if (value === null || value === undefined) return "";
  if (value instanceof Date) {
    return value.toISOString().endsWith("T00:00:00.000Z")
      ? value.toISOString().slice(0, 10)
      : value.toISOString();
  }
  if (typeof value === "object") {
    try {
      return JSON.stringify(value);
    } catch {
      return String(value);
    }
  }
  return String(value);
}

const BRAND = {
  navy: "FF0D253D",
  navySoft: "FFEEF2F7",
  purple: "FF533AFD",
  purpleSoft: "FFF1EEFF",
  white: "FFFFFFFF",
  canvas: "FFF8FAFC",
  border: "FFE3E8EE",
  text: "FF0D253D",
  muted: "FF5B6B7C",
  successFill: "FFE8F5EE",
  successText: "FF05603A",
  dangerFill: "FFFEE4E2",
  dangerText: "FFB42318",
  warningFill: "FFFEF0C7",
  warningText: "FFB54708",
  neutralFill: "FFEEF2F7",
  neutralText: "FF344054",
} as const;

const FONT_FAMILY = "Calibri";

const THIN_BORDER = {
  top: { style: "thin" as const, color: { argb: BRAND.border } },
  left: { style: "thin" as const, color: { argb: BRAND.border } },
  bottom: { style: "thin" as const, color: { argb: BRAND.border } },
  right: { style: "thin" as const, color: { argb: BRAND.border } },
};

const HEADER_BORDER = {
  top: { style: "thin" as const, color: { argb: BRAND.navy } },
  left: { style: "thin" as const, color: { argb: BRAND.navy } },
  bottom: { style: "medium" as const, color: { argb: BRAND.purple } },
  right: { style: "thin" as const, color: { argb: BRAND.navy } },
};

const FILL_WHITE = {
  type: "pattern" as const,
  pattern: "solid" as const,
  fgColor: { argb: BRAND.white },
};
const FILL_CANVAS = {
  type: "pattern" as const,
  pattern: "solid" as const,
  fgColor: { argb: BRAND.canvas },
};
const FILL_NAVY = {
  type: "pattern" as const,
  pattern: "solid" as const,
  fgColor: { argb: BRAND.navy },
};
const FILL_PURPLE_SOFT = {
  type: "pattern" as const,
  pattern: "solid" as const,
  fgColor: { argb: BRAND.purpleSoft },
};
const FILL_NAVY_SOFT = {
  type: "pattern" as const,
  pattern: "solid" as const,
  fgColor: { argb: BRAND.navySoft },
};
const FILL_DANGER = {
  type: "pattern" as const,
  pattern: "solid" as const,
  fgColor: { argb: BRAND.dangerFill },
};
const FILL_SUCCESS = {
  type: "pattern" as const,
  pattern: "solid" as const,
  fgColor: { argb: BRAND.successFill },
};
const FILL_WARNING = {
  type: "pattern" as const,
  pattern: "solid" as const,
  fgColor: { argb: BRAND.warningFill },
};
const FILL_NEUTRAL = {
  type: "pattern" as const,
  pattern: "solid" as const,
  fgColor: { argb: BRAND.neutralFill },
};

const STATUS_ICON_ACRONYMS: Record<string, string> = {
  id: "ID",
  ids: "IDs",
  nik: "NIK",
  npwp: "NPWP",
  bpjs: "BPJS",
  pph21: "PPh 21",
  kpi: "KPI",
  pkwt: "PKWT",
  ptkp: "PTKP",
  ter: "TER",
  wfh: "WFH",
  hris: "HRIS",
  at: "At",
  q: "Search",
};

function humanizeIdentifier(value: string): string {
  const stripped = value
    .replace(/^reports\.catalog\./, "")
    .replace(/^reports\.columns\./, "")
    .replace(/\.title$/, "");
  const spaced = stripped
    .replace(/([a-z0-9])([A-Z])/g, "$1 $2")
    .replace(/[._/-]+/g, " ")
    .replace(/\s+/g, " ")
    .trim();
  if (!spaced) return value;
  return spaced
    .split(" ")
    .map((part) => {
      const lower = part.toLowerCase();
      if (STATUS_ICON_ACRONYMS[lower]) return STATUS_ICON_ACRONYMS[lower];
      if (part.length <= 3 && part === part.toUpperCase()) return part;
      return `${part.charAt(0).toUpperCase()}${part.slice(1)}`;
    })
    .join(" ");
}

function displayReportTitle(result: Pick<ReportResult, "key" | "title">) {
  if (result.title && !result.title.startsWith("reports.")) return result.title;
  return humanizeIdentifier(result.key);
}

function displayColumnLabel(column: ReportColumn): string {
  if (column.label && !column.label.startsWith("reports.")) return column.label;
  return humanizeIdentifier(column.key);
}

function filterValueText(value: unknown): string {
  if (value === null || value === undefined) return "";
  if (value instanceof Date) return value.toISOString();
  if (typeof value === "object") {
    try {
      return JSON.stringify(value);
    } catch {
      return String(value);
    }
  }
  return String(value);
}

function headerFooterText(value: string): string {
  return value
    .replace(/[\u0000-\u001F]/g, " ")
    .replace(/&/g, "&&")
    .slice(0, 120);
}

function excelCellValue(
  raw: unknown,
  type: ReturnType<typeof reportColumnType>,
): string | number | boolean | Date | null {
  if (raw === null || raw === undefined) return null;
  if (raw instanceof Date) return Number.isNaN(raw.getTime()) ? null : raw;
  if (typeof raw === "number") return Number.isFinite(raw) ? raw : String(raw);
  if (typeof raw === "boolean") return raw;
  if (typeof raw === "object") return formatCellValue(raw);
  if (type === "number" || type === "currency" || type === "boolean") {
    return String(raw);
  }
  return String(raw);
}

function isNumericColumn(type: ReturnType<typeof reportColumnType>) {
  return type === "number" || type === "currency";
}

function isCenteredColumn(type: ReturnType<typeof reportColumnType>) {
  return type === "date" || type === "datetime" || type === "boolean";
}

function columnWidthFor(
  column: ReportColumn,
  type: ReturnType<typeof reportColumnType>,
  rows: ReadonlyArray<Record<string, unknown>>,
): number {
  const label = displayColumnLabel(column);
  let longest = Math.max(column.key.length, label.length);
  for (const row of rows.slice(0, 150)) {
    const text = formatCellValue(row[column.key]);
    if (text.length > longest) longest = Math.min(text.length, 80);
  }
  const min = isNumericColumn(type)
    ? 11
    : type === "date"
      ? 12
      : type === "datetime"
        ? 20
        : type === "longText"
          ? 26
          : 12;
  const max = isNumericColumn(type)
    ? 20
    : type === "date"
      ? 14
      : type === "datetime"
        ? 24
        : type === "longText"
          ? 48
          : type === "code"
            ? 28
            : 36;
  return Math.max(min, Math.min(max, longest + 3));
}

type StatusPalette = {
  fill: Fill;
  color: string;
};

const POSITIVE_STATUSES = new Set([
  "ACTIVE",
  "APPROVED",
  "CALIBRATED",
  "COMPLETED",
  "DONE",
  "ENABLED",
  "FINAL",
  "FINALIZED",
  "HIRED",
  "ISSUED",
  "PAID",
  "PRESENT",
  "READY",
  "RESOLVED",
  "RESOLVED",
  "SUCCESS",
  "SUCCEEDED",
  "VERIFIED",
  "YES",
]);

const NEGATIVE_STATUSES = new Set([
  "ABSENT",
  "CANCELLED",
  "CANCELED",
  "DECLINED",
  "EXCLUDED",
  "EXPIRED",
  "FAILED",
  "FLAGGED",
  "NO_SHOW",
  "NOT_READY",
  "OVERDUE",
  "REJECTED",
  "REVOKED",
  "SUSPENDED",
  "TERMINATED",
  "UNSATISFACTORY",
  "NO",
]);

const NEUTRAL_STATUSES = new Set([
  "ARCHIVED",
  "ASSIGNED",
  "CALCULATING",
  "CALIBRATION",
  "DRAFT",
  "IN_PROGRESS",
  "IN_REVIEW",
  "INACTIVE",
  "NOT_STARTED",
  "ON_HOLD",
  "PARTIAL",
  "PENDING",
  "PENDING_APPROVAL",
  "QUEUED",
  "RETURNED",
  "REVIEW",
  "RUNNING",
  "SCHEDULED",
  "SUBMITTED",
]);

function statusPalette(
  columnKey: string,
  value: unknown,
): StatusPalette | null {
  const key = columnKey.toLowerCase();
  const isStatusColumn =
    /status|stage|state/.test(key) || key === "flagged" || key === "sensitive";
  if (!isStatusColumn) return null;
  if (typeof value === "boolean") {
    if (key === "flagged" || key === "sensitive") {
      return value
        ? { fill: FILL_DANGER, color: BRAND.dangerText }
        : { fill: FILL_SUCCESS, color: BRAND.successText };
    }
    return null;
  }
  if (typeof value !== "string") return null;
  const normalized = value.trim().toUpperCase();
  if (!normalized) return null;
  if (POSITIVE_STATUSES.has(normalized)) {
    return { fill: FILL_SUCCESS, color: BRAND.successText };
  }
  if (NEGATIVE_STATUSES.has(normalized)) {
    return { fill: FILL_DANGER, color: BRAND.dangerText };
  }
  if (NEUTRAL_STATUSES.has(normalized)) {
    return { fill: FILL_NEUTRAL, color: BRAND.neutralText };
  }
  if (normalized.includes("PENDING") || normalized.includes("WARN")) {
    return { fill: FILL_WARNING, color: BRAND.warningText };
  }
  return null;
}

function styleReportCell(
  cell: Cell,
  column: ReportColumn,
  type: ReturnType<typeof reportColumnType>,
  rowIndex: number,
  value: unknown,
): void {
  const banded = rowIndex % 2 === 1;
  const palette =
    typeof value === "string" || typeof value === "boolean"
      ? statusPalette(column.key, value)
      : null;
  cell.font = {
    name: FONT_FAMILY,
    size: 10,
    color: { argb: palette?.color ?? BRAND.text },
    bold: Boolean(palette),
  };
  cell.fill = palette?.fill ?? (banded ? FILL_CANVAS : FILL_WHITE);
  cell.border = THIN_BORDER;
  cell.alignment = {
    vertical: "top",
    horizontal: isNumericColumn(type)
      ? "right"
      : isCenteredColumn(type)
        ? "center"
        : "left",
    wrapText: type === "longText" || type === "text" || type === "code",
  };
  if (type === "currency") cell.numFmt = "#,##0.00";
  else if (type === "number") cell.numFmt = "#,##0.##";
  else if (type === "date") cell.numFmt = "yyyy-mm-dd";
  else if (type === "datetime") cell.numFmt = "yyyy-mm-dd hh:mm";
}

function styleHeaderCell(
  cell: Cell,
  column: ReportColumn,
  type: ReturnType<typeof reportColumnType>,
): void {
  cell.value = column.key;
  cell.note = `Display label: ${displayColumnLabel(column)}`;
  cell.font = {
    name: FONT_FAMILY,
    size: 10,
    bold: true,
    color: { argb: BRAND.white },
  };
  cell.fill = FILL_NAVY;
  cell.border = HEADER_BORDER;
  cell.alignment = {
    vertical: "middle",
    horizontal: isNumericColumn(type)
      ? "right"
      : isCenteredColumn(type)
        ? "center"
        : "left",
    wrapText: true,
  };
}

function styleSectionHeader(cell: Cell, text: string): void {
  cell.value = text;
  cell.font = {
    name: FONT_FAMILY,
    size: 10,
    bold: true,
    color: { argb: BRAND.navy },
  };
  cell.fill = FILL_PURPLE_SOFT;
  cell.border = THIN_BORDER;
  cell.alignment = { vertical: "middle", horizontal: "left" };
}

function styleSummaryLabel(cell: Cell): void {
  cell.font = {
    name: FONT_FAMILY,
    size: 10,
    bold: true,
    color: { argb: BRAND.navy },
  };
  cell.fill = FILL_NAVY_SOFT;
  cell.border = THIN_BORDER;
  cell.alignment = { vertical: "top", horizontal: "left", wrapText: true };
}

function styleSummaryValue(cell: Cell, banded = false): void {
  cell.font = { name: FONT_FAMILY, size: 10, color: { argb: BRAND.text } };
  cell.fill = banded ? FILL_CANVAS : FILL_WHITE;
  cell.border = THIN_BORDER;
  cell.alignment = { vertical: "top", horizontal: "left", wrapText: true };
}

function buildSummarySheet(
  workbook: Workbook,
  input: RenderArtifactInput,
  columns: ReportColumn[],
): void {
  const {
    result,
    jobId,
    generatedAt,
    filters,
    sensitive,
    companyName,
    tenantName,
  } = input;
  const worksheet = workbook.addWorksheet("Summary", {
    views: [{ showGridLines: false }],
    pageSetup: {
      orientation: "portrait",
      fitToPage: true,
      fitToWidth: 1,
      fitToHeight: 0,
      paperSize: 9,
      margins: {
        left: 0.5,
        right: 0.5,
        top: 0.6,
        bottom: 0.6,
        header: 0.3,
        footer: 0.3,
      },
    },
  });
  worksheet.columns = [
    { width: 28 },
    { width: 34 },
    { width: 24 },
    { width: 22 },
  ];

  const title = displayReportTitle(result);
  const company = companyName?.trim() || "Company";
  const tenant = tenantName?.trim() ?? "";

  worksheet.mergeCells("A1:D1");
  const titleCell = worksheet.getCell("A1");
  titleCell.value = title;
  titleCell.font = {
    name: FONT_FAMILY,
    size: 20,
    bold: true,
    color: { argb: BRAND.white },
  };
  titleCell.fill = FILL_NAVY;
  titleCell.alignment = { vertical: "middle", horizontal: "left" };
  worksheet.getRow(1).height = 36;

  worksheet.mergeCells("A2:D2");
  const companyCell = worksheet.getCell("A2");
  companyCell.value = tenant ? `${company}  ·  ${tenant}` : company;
  companyCell.font = {
    name: FONT_FAMILY,
    size: 11,
    bold: true,
    color: { argb: BRAND.text },
  };
  companyCell.fill = FILL_NAVY_SOFT;
  companyCell.alignment = { vertical: "middle", horizontal: "left" };
  worksheet.getRow(2).height = 24;

  worksheet.mergeCells("A3:D3");
  const keyCell = worksheet.getCell("A3");
  keyCell.value = `Report key: ${result.key}`;
  keyCell.font = { name: FONT_FAMILY, size: 9, color: { argb: BRAND.muted } };
  keyCell.alignment = { vertical: "middle", horizontal: "left" };
  worksheet.getRow(3).height = 18;

  let rowIndex = 5;
  if (sensitive) {
    worksheet.mergeCells(rowIndex, 1, rowIndex, 4);
    const confidentialCell = worksheet.getCell(rowIndex, 1);
    confidentialCell.value =
      "CONFIDENTIAL — Restricted distribution. Handle according to company policy.";
    confidentialCell.font = {
      name: FONT_FAMILY,
      size: 10,
      bold: true,
      color: { argb: BRAND.white },
    };
    confidentialCell.fill = {
      type: "pattern",
      pattern: "solid",
      fgColor: { argb: BRAND.dangerText },
    };
    confidentialCell.alignment = {
      vertical: "middle",
      horizontal: "center",
      wrapText: true,
    };
    for (let column = 1; column <= 4; column += 1) {
      worksheet.getCell(rowIndex, column).border = THIN_BORDER;
    }
    worksheet.getRow(rowIndex).height = 24;
    rowIndex += 2;
  }

  worksheet.mergeCells(rowIndex, 1, rowIndex, 4);
  styleSectionHeader(worksheet.getCell(rowIndex, 1), "Report Information");
  rowIndex += 1;

  const infoRows: Array<[string, string]> = [
    ["Report", title],
    ["Report key", result.key],
    ["Period", periodLabel(filters)],
    [
      "Generated",
      generatedAt
        .toISOString()
        .replace("T", " ")
        .replace(/\.\d{3}Z$/, " UTC"),
    ],
    ["Rows exported", String(result.rows.length)],
    ["Export job ID", jobId],
    ["Classification", sensitive ? "Confidential" : "Internal"],
  ];
  infoRows.forEach(([label, value], index) => {
    const labelCell = worksheet.getCell(rowIndex, 1);
    styleSummaryLabel(labelCell);
    labelCell.value = label;
    worksheet.mergeCells(rowIndex, 2, rowIndex, 4);
    const valueCell = worksheet.getCell(rowIndex, 2);
    styleSummaryValue(valueCell, index % 2 === 1);
    valueCell.value = value;
    for (let column = 2; column <= 4; column += 1) {
      const cell = worksheet.getCell(rowIndex, column);
      cell.fill = index % 2 === 1 ? FILL_CANVAS : FILL_WHITE;
      cell.border = THIN_BORDER;
    }
    rowIndex += 1;
  });
  rowIndex += 1;

  worksheet.mergeCells(rowIndex, 1, rowIndex, 4);
  styleSectionHeader(worksheet.getCell(rowIndex, 1), "Active Filters");
  rowIndex += 1;
  const filterEntries = Object.entries(filters)
    .filter(
      ([, value]) => value !== undefined && value !== null && value !== "",
    )
    .sort(([left], [right]) => left.localeCompare(right));
  if (filterEntries.length === 0) {
    worksheet.mergeCells(rowIndex, 1, rowIndex, 4);
    const noFiltersCell = worksheet.getCell(rowIndex, 1);
    styleSummaryValue(noFiltersCell);
    noFiltersCell.value = "No additional filters applied";
    rowIndex += 1;
  } else {
    const headerCells = ["Filter", "Value"];
    styleSectionHeader(worksheet.getCell(rowIndex, 1), headerCells[0]!);
    worksheet.mergeCells(rowIndex, 2, rowIndex, 4);
    styleSectionHeader(worksheet.getCell(rowIndex, 2), "Value");
    for (let column = 2; column <= 4; column += 1) {
      const cell = worksheet.getCell(rowIndex, column);
      cell.fill = FILL_PURPLE_SOFT;
      cell.border = THIN_BORDER;
    }
    rowIndex += 1;
    filterEntries.forEach(([key, value], index) => {
      const labelCell = worksheet.getCell(rowIndex, 1);
      styleSummaryLabel(labelCell);
      labelCell.value = humanizeIdentifier(key);
      worksheet.mergeCells(rowIndex, 2, rowIndex, 4);
      const valueCell = worksheet.getCell(rowIndex, 2);
      styleSummaryValue(valueCell, index % 2 === 1);
      valueCell.value = filterValueText(value);
      for (let column = 2; column <= 4; column += 1) {
        const cell = worksheet.getCell(rowIndex, column);
        cell.fill = index % 2 === 1 ? FILL_CANVAS : FILL_WHITE;
        cell.border = THIN_BORDER;
      }
      rowIndex += 1;
    });
  }
  rowIndex += 1;

  worksheet.mergeCells(rowIndex, 1, rowIndex, 4);
  styleSectionHeader(worksheet.getCell(rowIndex, 1), "Columns Included");
  rowIndex += 1;
  const tableHeader = ["Column", "Field key", "Type", "Classification"];
  tableHeader.forEach((text, index) => {
    const cell = worksheet.getCell(rowIndex, index + 1);
    cell.value = text;
    cell.font = {
      name: FONT_FAMILY,
      size: 10,
      bold: true,
      color: { argb: BRAND.white },
    };
    cell.fill = FILL_NAVY;
    cell.border = HEADER_BORDER;
    cell.alignment = { vertical: "middle", horizontal: "left" };
  });
  rowIndex += 1;
  columns.forEach((column, index) => {
    const type = reportColumnType(column);
    const cells = [
      displayColumnLabel(column),
      column.key,
      type,
      column.sensitive ? "Sensitive" : "Standard",
    ];
    cells.forEach((value, cellIndex) => {
      const cell = worksheet.getCell(rowIndex, cellIndex + 1);
      styleSummaryValue(cell, index % 2 === 1);
      cell.value = value;
      if (cellIndex === 3 && column.sensitive) {
        cell.fill = FILL_WARNING;
        cell.font = {
          name: FONT_FAMILY,
          size: 10,
          color: { argb: BRAND.warningText },
          bold: true,
        };
      }
    });
    rowIndex += 1;
  });

  worksheet.headerFooter = {
    oddFooter: "&LGenerated by HRIS&RPage &P of &N",
  };
}

function buildReportSheet(
  workbook: Workbook,
  input: RenderArtifactInput,
  columns: ReportColumn[],
): void {
  const { result, generatedAt, sensitive, companyName } = input;
  const worksheet = workbook.addWorksheet("Report", {
    views: [
      {
        state: "frozen",
        xSplit: 1,
        ySplit: 1,
        topLeftCell: "B2",
        activeCell: "B2",
        showGridLines: false,
      },
    ],
    pageSetup: {
      orientation: "landscape",
      fitToPage: true,
      fitToWidth: 1,
      fitToHeight: 0,
      paperSize: 9,
      printTitlesRow: "1:1",
      margins: {
        left: 0.35,
        right: 0.35,
        top: 0.55,
        bottom: 0.55,
        header: 0.25,
        footer: 0.25,
      },
    },
  });
  if (columns.length === 0) return;
  worksheet.columns = columns.map((column) => ({
    width: columnWidthFor(column, reportColumnType(column), result.rows),
  }));
  const headerRow = worksheet.getRow(1);
  headerRow.height = 30;
  columns.forEach((column, index) => {
    const type = reportColumnType(column);
    styleHeaderCell(headerRow.getCell(index + 1), column, type);
  });
  result.rows.forEach((row, rowIndex) => {
    const excelRow = worksheet.getRow(rowIndex + 2);
    columns.forEach((column, columnIndex) => {
      const type = reportColumnType(column);
      const raw = row[column.key];
      const value = excelCellValue(raw, type);
      const cell = excelRow.getCell(columnIndex + 1);
      if (value !== null && value !== undefined) {
        cell.value = value;
      }
      styleReportCell(cell, column, type, rowIndex, value ?? raw);
    });
  });
  worksheet.autoFilter = {
    from: { row: 1, column: 1 },
    to: { row: 1, column: columns.length },
  };
  const title = displayReportTitle(result);
  const company = companyName?.trim() || "Company";
  worksheet.headerFooter = {
    oddHeader: `&L${headerFooterText(company)}&R${headerFooterText(title)}`,
    oddFooter: `&LGenerated ${headerFooterText(generatedAt.toISOString())}&C${sensitive ? "CONFIDENTIAL" : "Internal"}&RPage &P of &N`,
  };
}

function buildMetadataSheet(
  workbook: Workbook,
  input: RenderArtifactInput,
): void {
  const {
    result,
    jobId,
    generatedAt,
    filters,
    sensitive,
    companyName,
    tenantName,
  } = input;
  const metadata: Array<[string, string]> = [
    ["report", result.key],
    ["reportKey", result.key],
    ["exportJobId", jobId],
    ["generatedAt", generatedAt.toISOString()],
    ["rowCount", String(result.rows.length)],
    ["filters", JSON.stringify(filters)],
    ["companyName", companyName ?? ""],
    ["tenantName", tenantName ?? ""],
    ["sensitive", sensitive ? "true" : "false"],
  ];
  const worksheet = workbook.addWorksheet("Metadata", {
    views: [
      { state: "frozen", ySplit: 1, topLeftCell: "A2", showGridLines: false },
    ],
    pageSetup: {
      orientation: "landscape",
      fitToPage: true,
      fitToWidth: 1,
      fitToHeight: 0,
      paperSize: 9,
    },
  });
  worksheet.columns = [{ width: 24 }, { width: 92 }];
  const headerRow = worksheet.getRow(1);
  headerRow.height = 24;
  const headerCells = ["field", "value"];
  headerCells.forEach((value, index) => {
    const cell = headerRow.getCell(index + 1);
    cell.value = value;
    cell.font = {
      name: FONT_FAMILY,
      size: 10,
      bold: true,
      color: { argb: BRAND.white },
    };
    cell.fill = FILL_NAVY;
    cell.border = HEADER_BORDER;
    cell.alignment = { vertical: "middle", horizontal: "left" };
  });
  metadata.forEach(([field, value], index) => {
    const row = worksheet.getRow(index + 2);
    const fieldCell = row.getCell(1);
    const valueCell = row.getCell(2);
    fieldCell.value = field;
    valueCell.value = value;
    fieldCell.font = {
      name: FONT_FAMILY,
      size: 10,
      bold: true,
      color: { argb: BRAND.navy },
    };
    fieldCell.fill = FILL_NAVY_SOFT;
    fieldCell.border = THIN_BORDER;
    fieldCell.alignment = { vertical: "top", horizontal: "left" };
    valueCell.font = {
      name: FONT_FAMILY,
      size: 10,
      color: { argb: BRAND.text },
    };
    valueCell.fill = index % 2 === 1 ? FILL_CANVAS : FILL_WHITE;
    valueCell.border = THIN_BORDER;
    valueCell.alignment = {
      vertical: "top",
      horizontal: "left",
      wrapText: true,
    };
  });
  worksheet.autoFilter = {
    from: { row: 1, column: 1 },
    to: { row: 1, column: 2 },
  };
}

/** Professional XLSX workbook with summary, data and metadata sheets. */
export async function renderReportXlsx(
  input: RenderArtifactInput,
): Promise<Uint8Array> {
  const { result, generatedAt, sensitive, companyName } = input;
  const workbook = new Workbook();
  workbook.creator = companyName?.trim() || "HRIS";
  workbook.lastModifiedBy = companyName?.trim() || "HRIS";
  workbook.created = generatedAt;
  workbook.modified = generatedAt;
  workbook.title = displayReportTitle(result);
  workbook.subject = `Report export: ${result.key}`;
  workbook.company = companyName?.trim() || "";
  workbook.keywords = sensitive ? "hris, report, confidential" : "hris, report";
  workbook.description = `${displayReportTitle(result)} exported from HRIS`;

  const columns = result.columns.filter(
    (column) => !isDatabaseIdColumnKey(column.key),
  );
  buildSummarySheet(workbook, input, columns);
  buildReportSheet(workbook, input, columns);
  buildMetadataSheet(workbook, input);
  const buffer = await workbook.xlsx.writeBuffer();
  return new Uint8Array(buffer as ArrayBuffer);
}
export function escapeHtml(value: string): string {
  return value
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}
function periodLabel(filters: Record<string, unknown>): string {
  const from = filters.from ?? filters.startDate ?? filters.dateFrom;
  const to = filters.to ?? filters.endDate ?? filters.dateTo;
  if (from || to) {
    return `${from ? String(from) : "start"} to ${to ? String(to) : "now"}`;
  }
  const date = filters.date ?? filters.asOfDate;
  if (date) return String(date);
  if (filters.periodMonth) return String(filters.periodMonth);
  if (filters.year ?? filters.periodYear) {
    return `Year ${String(filters.year ?? filters.periodYear)}`;
  }
  return "All time";
}
/** Print-friendly HTML artifact with company header, title, period and banner. */
export function renderReportHtml(input: RenderArtifactInput): string {
  const { result, generatedAt, filters, sensitive, companyName, tenantName } =
    input;
  const title = result.title || result.key;
  const columns = result.columns.filter(
    (column) => !isDatabaseIdColumnKey(column.key),
  );
  const headers = columns
    .map(
      (column) =>
        `<th data-key="${escapeHtml(column.key)}">${escapeHtml(column.label)}</th>`,
    )
    .join("");
  const bodyRows = result.rows
    .map((row) => {
      const cells = columns
        .map((column) => {
          const raw = row[column.key];
          const value =
            raw !== null && raw !== undefined && typeof raw === "object"
              ? formatCellValue(raw)
              : raw;
          return `<td data-key="${escapeHtml(column.key)}">${escapeHtml(formatCellValue(value))}</td>`;
        })
        .join("");
      return `<tr>${cells}</tr>`;
    })
    .join("");
  return `<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="utf-8" />
<meta name="report-key" content="${escapeHtml(result.key)}" />
<title>${escapeHtml(title)} — ${escapeHtml(companyName ?? "Company")}</title>
<style>
body { font-family: Inter, Arial, sans-serif; color: #111; margin: 2rem; }
header { border-bottom: 1px solid #ccc; margin-bottom: 1rem; padding-bottom: 0.5rem; }
.company { font-size: 1.1rem; font-weight: 600; }
.tenant { color: #555; font-size: 0.85rem; }
.banner { border: 2px solid #b00; color: #b00; font-weight: 700; padding: 0.5rem; margin: 0.75rem 0; text-align: center; }
.meta { color: #444; font-size: 0.85rem; margin: 0.25rem 0; }
table { border-collapse: collapse; width: 100%; font-size: 0.85rem; }
th, td { border: 1px solid #bbb; padding: 0.35rem 0.5rem; text-align: left; vertical-align: top; }
th { background: #f2f2f2; }
@media print { body { margin: 0; } .banner { break-inside: avoid; } table { font-size: 0.75rem; } }
</style>
</head>
<body>
<header>
<div class="company">${escapeHtml(companyName ?? "Company")}</div>
<div class="tenant">${escapeHtml(tenantName ?? "")}</div>
</header>
${sensitive ? '<div class="banner confidential">CONFIDENTIAL</div>' : ""}
<h1>${escapeHtml(title)}</h1>
<div class="meta">Report: ${escapeHtml(result.key)}</div>
<div class="meta period">Period: ${escapeHtml(periodLabel(filters))}</div>
<div class="meta generated">Generated: ${escapeHtml(generatedAt.toISOString())}</div>
<table>
<thead><tr>${headers}</tr></thead>
<tbody>${bodyRows}</tbody>
</table>
</body>
</html>
`;
}
export async function renderArtifactForFormat(
  input: RenderArtifactInput,
  format: "XLSX" | "HTML",
): Promise<{
  bytes: Uint8Array;
  contentType: string;
  extension: "xlsx" | "html";
  text: string;
}> {
  if (format === "HTML") {
    const text = renderReportHtml(input);
    return {
      bytes: new Uint8Array(Buffer.from(text, "utf8")),
      contentType: "text/html; charset=utf-8",
      extension: "html",
      text,
    };
  }
  const bytes = await renderReportXlsx(input);
  return {
    bytes,
    contentType: XLSX_CONTENT_TYPE,
    extension: "xlsx",
    text: "",
  };
}
