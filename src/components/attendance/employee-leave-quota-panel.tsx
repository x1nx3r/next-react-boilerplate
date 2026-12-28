"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { useTranslations } from "next-intl";
import { Badge } from "@/components/ui/badge";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import type { EmployeeLeaveQuotaOverrideView } from "@/lib/attendance/employee-policies";
import { EmployeeLeaveQuotaDialog } from "./employee-leave-quota-dialog";

export type PolicyLeaveTypeOption = {
  id: string;
  code: string;
  name: string;
  annualQuota: number | null;
};

export function EmployeeLeaveQuotaPanel({
  employeeId,
  leaveTypes,
  overrides,
  currentYear,
}: {
  employeeId: string;
  leaveTypes: readonly PolicyLeaveTypeOption[];
  overrides: readonly EmployeeLeaveQuotaOverrideView[];
  currentYear: number;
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
      <div className="overflow-x-auto rounded-lg border">
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>{t("leave.table.leaveType")}</TableHead>
              <TableHead className="text-right">
                {t("leave.table.defaultQuota")}
              </TableHead>
              <TableHead className="text-right">
                {t("leave.table.effectiveQuota")}
              </TableHead>
              <TableHead>{t("leave.table.source")}</TableHead>
              <TableHead className="text-right">
                {t("leave.table.action")}
              </TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {leaveTypes.map((leaveType) => {
              const override = overrideByType.get(leaveType.id);
              const effective = override?.annualQuota ?? leaveType.annualQuota;
              return (
                <TableRow key={leaveType.id}>
                  <TableCell>
                    <div className="flex flex-col gap-0.5">
                      <span className="font-medium">{leaveType.name}</span>
                      <span className="font-mono text-xs text-muted-foreground">
                        {leaveType.code}
                      </span>
                    </div>
                  </TableCell>
                  <TableCell className="text-right tabular-nums">
                    {leaveType.annualQuota ?? "—"}
                  </TableCell>
                  <TableCell className="text-right font-medium tabular-nums">
                    {effective ?? "—"}
                  </TableCell>
                  <TableCell>
                    <Badge variant={override ? "default" : "secondary"}>
                      {override
                        ? t("leave.sourceOverride")
                        : t("leave.sourceDefault")}
                    </Badge>
                  </TableCell>
                  <TableCell className="text-right">
                    <EmployeeLeaveQuotaDialog
                      employeeId={employeeId}
                      leaveTypeId={leaveType.id}
                      leaveTypeLabel={`${leaveType.code} — ${leaveType.name}`}
                      periodYear={selectedYear}
                      override={override ?? null}
                      baseQuota={leaveType.annualQuota}
                      onSaved={() => router.refresh()}
                    />
                  </TableCell>
                </TableRow>
              );
            })}
          </TableBody>
        </Table>
      </div>
    </div>
  );
}
