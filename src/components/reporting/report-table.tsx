import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import {
  isDatabaseIdColumnKey,
  type ReportResult,
} from "@/lib/reporting/types";
import { formatCellValue, isMaskedCellValue } from "./helpers";
import { ReportingMaskedValue } from "./masked-value";
export function ReportTable({
  columns,
  rows,
  maskedFields,
  columnLabels,
  caption,
  emptyValue,
}: {
  columns: ReportResult["columns"];
  rows: ReportResult["rows"];
  maskedFields: readonly string[];
  columnLabels: Record<string, string>;
  caption: string;
  emptyValue: string;
}) {
  const displayColumns = columns.filter(
    (column) => !isDatabaseIdColumnKey(column.key),
  );
  return (
    <div className="overflow-x-auto rounded-lg border">
      <Table>
        <caption className="sr-only">{caption}</caption>
        <TableHeader>
          <TableRow>
            {displayColumns.map((column) => (
              <TableHead key={column.key}>
                {columnLabels[column.key] ?? column.key}
              </TableHead>
            ))}
          </TableRow>
        </TableHeader>
        <TableBody>
          {rows.map((row, rowIndex) => (
            <TableRow key={rowIndex}>
              {displayColumns.map((column) => {
                const value = row[column.key];
                const text = formatCellValue(value);
                if (isMaskedCellValue(value, column.key, maskedFields)) {
                  return (
                    <TableCell key={column.key} className="align-top">
                      <ReportingMaskedValue />
                    </TableCell>
                  );
                }
                return (
                  <TableCell
                    key={column.key}
                    className="align-top tabular-nums"
                  >
                    {text.length === 0 ? (
                      <span className="text-muted-foreground">
                        {emptyValue}
                      </span>
                    ) : (
                      <span
                        className="block max-w-[320px] truncate"
                        title={text}
                      >
                        {text}
                      </span>
                    )}
                  </TableCell>
                );
              })}
            </TableRow>
          ))}
        </TableBody>
      </Table>
    </div>
  );
}
