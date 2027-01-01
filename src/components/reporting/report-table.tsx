import { DataTable } from "@/components/data-table/data-table";
import type { DataTableColumn } from "@/lib/table/columns";
import type { TableQueryState } from "@/lib/table/query";
import {
  reportColumnSortKey,
  reportColumnType,
  translateReportColumnFilter,
} from "@/lib/reporting/table";
import {
  isDatabaseIdColumnKey,
  type ReportResult,
} from "@/lib/reporting/types";
import { formatCellValue, isMaskedCellValue } from "./helpers";
import { ReportingMaskedValue } from "./masked-value";

type ReportRow = Record<string, unknown> & { __tableRowKey: string };

export function ReportTable({
  reportKey,
  columns,
  rows,
  maskedFields,
  controlMaskedFields,
  columnLabels,
  caption,
  emptyValue,
  query = { filters: {}, sort: null },
  resultCount,
  rowNumberStart,
  resultContextActive = false,
  translate = (key: string) => key,
}: {
  reportKey?: string;
  columns: ReportResult["columns"];
  rows: ReportResult["rows"];
  maskedFields: readonly string[];
  controlMaskedFields?: readonly string[];
  columnLabels: Record<string, string>;
  caption: string;
  emptyValue: string;
  query?: TableQueryState;
  resultCount?: number;
  rowNumberStart?: number;
  resultContextActive?: boolean;
  translate?: (key: string) => string;
}) {
  const displayColumns = columns.filter(
    (column) => !isDatabaseIdColumnKey(column.key),
  );
  const tableColumns: DataTableColumn<ReportRow>[] = displayColumns.map(
    (column) => {
      const type = reportColumnType(column);
      const valueMasked = maskedFields.includes(column.key);
      const masked =
        valueMasked || Boolean(controlMaskedFields?.includes(column.key));
      const translateKey = (key: string) => translate(key);
      const filter = masked
        ? false
        : (translateReportColumnFilter(reportKey ?? "", column, translateKey) ??
          false);
      return {
        key: column.key,
        header: columnLabels[column.key] ?? column.key,
        type,
        sortKey: masked ? null : reportColumnSortKey(column),
        filter,
        masked,
        align: type === "number" || type === "currency" ? "right" : undefined,
        render: (row) => {
          const value = row[column.key];
          if (isMaskedCellValue(value, column.key, maskedFields)) {
            return <ReportingMaskedValue />;
          }
          const text = formatCellValue(value);
          if (text.length === 0) {
            return <span className="text-muted-foreground">{emptyValue}</span>;
          }
          return (
            <span className="block max-w-[320px] truncate" title={text}>
              {text}
            </span>
          );
        },
      };
    },
  );
  const tableRows: ReportRow[] = rows.map((row, index) => ({
    ...row,
    __tableRowKey: String(index),
  }));
  return (
    <DataTable
      columns={tableColumns}
      rows={tableRows}
      rowKey={(row) => row.__tableRowKey}
      query={query}
      label={caption}
      resultCount={resultCount ?? rows.length}
      rowNumberStart={rowNumberStart}
      resultContextActive={resultContextActive}
      filterRow={displayColumns.length <= 8}
      tableClassName="table-fixed"
    />
  );
}
