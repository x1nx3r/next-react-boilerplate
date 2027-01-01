import type { DataTableColumnMeta, DataTableFilter } from "@/lib/table/columns";
import type { TableFilterValue, TableQueryState } from "@/lib/table/query";

export type FilterSummaryLabels = {
  yes: string;
  no: string;
};

export function summarizeFilterValue(
  filter: DataTableFilter,
  value: TableFilterValue,
  labels: FilterSummaryLabels,
): string {
  switch (value.kind) {
    case "text":
      return value.value;
    case "enum":
    case "reference": {
      const options =
        filter.kind === "enum" || filter.kind === "reference"
          ? filter.options
          : [];
      const optionLabels = new Map(
        options.map((option) => [option.value, option.label]),
      );
      return value.values
        .map((item) => optionLabels.get(item) ?? item)
        .join(", ");
    }
    case "date":
    case "datetime": {
      const format = (item: string) =>
        value.kind === "datetime" ? item.replace("T", " ") : item;
      if (value.from && value.to) {
        return `${format(value.from)} – ${format(value.to)}`;
      }
      if (value.from) return `≥ ${format(value.from)}`;
      if (value.to) return `≤ ${format(value.to)}`;
      return "";
    }
    case "number": {
      if (value.min !== undefined && value.max !== undefined) {
        return `${value.min} – ${value.max}`;
      }
      if (value.min !== undefined) return `≥ ${value.min}`;
      if (value.max !== undefined) return `≤ ${value.max}`;
      return "";
    }
    case "boolean":
      return value.value ? labels.yes : labels.no;
  }
}

export type ActiveTableFilter = {
  key: string;
  header: string;
  value: TableFilterValue;
  summary: string;
};

export function getActiveTableFilters(
  columns: readonly Pick<DataTableColumnMeta, "key" | "header" | "filter">[],
  query: TableQueryState,
  labels: FilterSummaryLabels,
): ActiveTableFilter[] {
  const active: ActiveTableFilter[] = [];
  for (const column of columns) {
    if (!column.filter) continue;
    const value = query.filters[column.key];
    if (!value) continue;
    const summary = summarizeFilterValue(column.filter, value, labels);
    if (!summary) continue;
    active.push({
      key: column.key,
      header: column.header,
      value,
      summary,
    });
  }
  return active;
}
