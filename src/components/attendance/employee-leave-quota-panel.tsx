"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { useTranslations } from "next-intl";
import { DataTable } from "@/components/data-table/data-table";
import { Badge } from "@/components/ui/badge";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import type { EmployeeLeaveQuotaOverrideView } from "@/lib/attendance/employee-policies";
import type { DataTableColumn } from "@/lib/table/columns";
import { filterAndSortTableRows } from "@/lib/table/in-memory";
import { parseTableQuery, type TableRawSearchParams } from "@/lib/table/query";
import { EmployeeLeaveQuotaDialog } from "./employee-leave-quota-dialog";

export type PolicyLeaveTypeOption = {
  id: string;
  code: string;
  name: string;
  annualQuota: number | null;
};

type QuotaRow = {
  leaveType: PolicyLeaveTypeOption;
  override: EmployeeLeaveQuotaOverrideView | undefined;
  effective: number | null;
  source: "default" | "override";
};

export function EmployeeLeaveQuotaPanel({
  employeeId,
  leaveTypes,
  overrides,
  currentYear,
  tableParams = {},
}: {
  employeeId: string;
  leaveTypes: readonly PolicyLeaveTypeOption[];
  overrides: readonly EmployeeLeaveQuotaOverrideView[];
  currentYear: number;
  tableParams?: TableRawSearchParams;
}) {
  const t = useTranslations("attendance.employeePolicy");
  const router = useRouter();
  const years = Array.from(
    new Set([
      currentYear,
      currentYear + 1,
      ...overrides.map((row) => row.periodYear),
    ]),
  ).sort((a, b) => b - a);
  const [year, setYear] = useState(String(currentYear));
  const selectedYear = Number(year);
  const overrideByType = new Map(
    overrides
      .filter((row) => row.periodYear === selectedYear)
      .map((row) => [row.leaveTypeId, row]),
  );
  const rows: QuotaRow[] = leaveTypes.map((leaveType) => {
    const override = overrideByType.get(leaveType.id);
    return {
      leaveType,
      override,
      effective: override?.annualQuota ?? leaveType.annualQuota,
      source: override ? "override" : "default",
    };
  });
  const columns: DataTableColumn<QuotaRow>[] = [
    {
      key: "leaveType",
      header: t("leave.table.leaveType"),
      type: "text",
      sortKey: "leaveType",
      render: (row) => (
        <div className="flex flex-col gap-0.5">
          <span className="font-medium">{row.leaveType.name}</span>
          <span className="font-mono text-xs text-muted-foreground">
            {row.leaveType.code}
          </span>
        </div>
      ),
    },
    {
      key: "defaultQuota",
      header: t("leave.table.defaultQuota"),
      type: "number",
      sortKey: "defaultQuota",
      align: "right",
      render: (row) => row.leaveType.annualQuota ?? "—",
    },
    {
      key: "effectiveQuota",
      header: t("leave.table.effectiveQuota"),
      type: "number",
      sortKey: "effectiveQuota",
      align: "right",
      className: "font-medium",
      render: (row) => row.effective ?? "—",
    },
    {
      key: "source",
      header: t("leave.table.source"),
      type: "enum",
      sortKey: "source",
      filter: {
        kind: "enum",
        options: [
          { value: "default", label: t("leave.sourceDefault") },
          { value: "override", label: t("leave.sourceOverride") },
        ],
      },
      render: (row) => (
        <Badge variant={row.override ? "default" : "secondary"}>
          {row.override ? t("leave.sourceOverride") : t("leave.sourceDefault")}
        </Badge>
      ),
    },
    {
      key: "action",
      header: t("leave.table.action"),
      type: "actions",
      sortKey: null,
      align: "right",
      render: (row) => (
        <EmployeeLeaveQuotaDialog
          employeeId={employeeId}
          leaveTypeId={row.leaveType.id}
          leaveTypeLabel={`${row.leaveType.code} — ${row.leaveType.name}`}
          periodYear={selectedYear}
          override={row.override ?? null}
          baseQuota={row.leaveType.annualQuota}
          onSaved={() => router.refresh()}
        />
      ),
    },
  ];
  const tableQuery = parseTableQuery(tableParams, columns);
  const filteredRows = filterAndSortTableRows(rows, {
    query: tableQuery,
    columns,
    getValue: (row, key) => {
      switch (key) {
        case "leaveType":
          return `${row.leaveType.name} ${row.leaveType.code}`;
        case "defaultQuota":
          return row.leaveType.annualQuota;
        case "effectiveQuota":
          return row.effective;
        case "source":
          return row.source;
        default:
          return null;
      }
    },
  });

  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <p className="text-sm text-muted-foreground">
          {t("leave.description")}
        </p>
        <div className="flex items-center gap-2">
          <label
            htmlFor="employee-leave-quota-year"
            className="text-xs font-medium text-muted-foreground"
          >
            {t("leave.year")}
          </label>
          <Select value={year} onValueChange={setYear}>
            <SelectTrigger id="employee-leave-quota-year" className="w-32">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {years.map((value) => (
                <SelectItem key={value} value={String(value)}>
                  {value}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>
      </div>
      <DataTable
        columns={columns}
        rows={filteredRows}
        rowKey={(row) => row.leaveType.id}
        query={tableQuery}
        label={t("leave.cardTitle")}
        resultCount={filteredRows.length}
      />
    </div>
  );
}
