import { XLSX_CONTENT_TYPE, createXlsxWorkbook } from "@/lib/export/xlsx";
import {
  isDatabaseIdColumnKey,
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
/** XLSX workbook with a data sheet and a metadata sheet. */
export function renderReportXlsx(input: RenderArtifactInput): Uint8Array {
  const { result, jobId, generatedAt, filters } = input;
  const columns = result.columns.filter(
    (column) => !isDatabaseIdColumnKey(column.key),
  );
  const header = columns.map((column) => column.key);
  const rows: Array<Array<string>> = [header];
  for (const row of result.rows) {
    rows.push(header.map((key) => formatCellValue(row[key])));
  }
  const metadata: Array<[string, string]> = [
    ["report", result.key],
    ["reportKey", result.key],
    ["exportJobId", jobId],
    ["generatedAt", generatedAt.toISOString()],
    ["rowCount", String(result.rows.length)],
    ["filters", JSON.stringify(filters)],
  ];
  return createXlsxWorkbook([
    { name: "Report", rows },
    {
      name: "Metadata",
      rows: [["field", "value"], ...metadata],
    },
  ]);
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
export function renderArtifactForFormat(
  input: RenderArtifactInput,
  format: "XLSX" | "HTML",
): {
  bytes: Uint8Array;
  contentType: string;
  extension: "xlsx" | "html";
  text: string;
} {
  if (format === "HTML") {
    const text = renderReportHtml(input);
    return {
      bytes: new Uint8Array(Buffer.from(text, "utf8")),
      contentType: "text/html; charset=utf-8",
      extension: "html",
      text,
    };
  }
  const bytes = renderReportXlsx(input);
  return {
    bytes,
    contentType: XLSX_CONTENT_TYPE,
    extension: "xlsx",
    text: "",
  };
}
