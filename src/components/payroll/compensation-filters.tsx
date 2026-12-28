"use client";

import type { Route } from "next";
import { useRouter } from "next/navigation";
import { useTranslations } from "next-intl";
import { PerformanceEmployeePicker } from "@/components/performance/employee-picker";
import { Field, FieldLabel } from "@/components/ui/field";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";

const ALL_OPTION = "__all__";

export function CompensationFilters({
  employees,
  companies,
  employeeId,
  companyId,
}: {
  employees: readonly { id: string; label: string }[];
  companies: readonly { id: string; code: string; name: string }[];
  employeeId: string | null;
  companyId: string | null;
}) {
  const router = useRouter();
  const t = useTranslations("payroll.compensations");
  const tAll = useTranslations();

  function navigate(next: {
    employeeId?: string | null;
    companyId?: string | null;
  }) {
    const nextEmployee =
      next.employeeId === undefined ? employeeId : next.employeeId;
    const nextCompany =
      next.companyId === undefined ? companyId : next.companyId;
    const search = new URLSearchParams();
    if (nextEmployee) search.set("employeeId", nextEmployee);
    if (nextCompany) search.set("companyId", nextCompany);
    const query = search.toString();
    router.push(
      (query
        ? `/payroll/compensations?${query}`
        : "/payroll/compensations") as Route,
    );
  }

  const employeeOptions = [
    { id: ALL_OPTION, label: t("allEmployees") },
    ...employees,
  ];

  return (
    <div className="grid gap-4 sm:grid-cols-2 lg:max-w-3xl">
      <Field>
        <FieldLabel htmlFor="compensation-filter-employee">
          {t("filterEmployee")}
        </FieldLabel>
        <PerformanceEmployeePicker
          id="compensation-filter-employee"
          options={employeeOptions}
          value={employeeId ?? ALL_OPTION}
          onValueChange={(value) =>
            navigate({ employeeId: value === ALL_OPTION ? null : value })
          }
          placeholder={t("allEmployees")}
          searchPlaceholder={tAll("common.search")}
          emptyLabel={tAll("common.noResults")}
        />
      </Field>
      <Field>
        <FieldLabel htmlFor="compensation-filter-company">
          {t("filterCompany")}
        </FieldLabel>
        <Select
          value={companyId ?? ALL_OPTION}
          onValueChange={(value) =>
            navigate({ companyId: value === ALL_OPTION ? null : value })
          }
        >
          <SelectTrigger id="compensation-filter-company" className="w-full">
            <SelectValue placeholder={t("allCompanies")} />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value={ALL_OPTION}>{t("allCompanies")}</SelectItem>
            {companies.map((company) => (
              <SelectItem key={company.id} value={company.id}>
                {company.code} — {company.name}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      </Field>
    </div>
  );
}
