import type { Route } from "next";
import { redirect } from "next/navigation";
import { getTranslations } from "next-intl/server";
import { PageHeader } from "@/components/common/page-header";
import { RouteTabs } from "@/components/common/route-tabs";
import { handlePayrollPageError } from "@/components/payroll/page-errors";
import { getPayrollCompanyMap } from "@/components/payroll/queries";
import { PayrollSettingsForm } from "@/components/payroll/settings-form";
import {
  PAYROLL_SETTING_KEYS,
  payrollSettingsFieldsFromConfig,
  type PayrollSettingKey,
  type PayrollSettingsFormValues,
} from "@/components/payroll/settings";
import { requireActor } from "@/lib/identity/actor";
import { can } from "@/lib/identity/authorize";
import { getConfig } from "@/lib/platform/config";

type SearchParams = Record<string, string | string[] | undefined>;

function firstParam(value: string | string[] | undefined): string | null {
  const candidate = Array.isArray(value) ? value[0] : value;
  const trimmed = candidate?.trim();
  return trimmed ? trimmed : null;
}

export default async function PayrollSettingsPage({
  searchParams,
}: {
  searchParams?: Promise<SearchParams>;
} = {}) {
  const [actor, query] = await Promise.all([
    requireActor(),
    searchParams ?? Promise.resolve<SearchParams>({}),
  ]);
  if (!can(actor, "hris.config.manage")) {
    redirect("/403");
  }
  const [t, companyMap] = await Promise.all([
    getTranslations("payroll.settings"),
    getPayrollCompanyMap(actor),
  ]);
  const companies = [...companyMap.values()].sort((left, right) =>
    left.code.localeCompare(right.code),
  );
  const requestedCompanyId = firstParam(query.companyId);
  if (requestedCompanyId && !companyMap.has(requestedCompanyId)) {
    redirect("/403");
  }
  const selectedCompanyId = requestedCompanyId;
  let raw: Partial<Record<PayrollSettingKey, unknown>>;
  try {
    const entries = await Promise.all(
      PAYROLL_SETTING_KEYS.map(
        async (key) =>
          [
            key,
            await getConfig<unknown>(
              actor.tenantId,
              selectedCompanyId,
              "PAYROLL",
              key,
            ),
          ] as const,
      ),
    );
    raw = Object.fromEntries(entries) as Partial<
      Record<PayrollSettingKey, unknown>
    >;
  } catch (error) {
    handlePayrollPageError(error);
  }
  const defaultValues: PayrollSettingsFormValues = {
    ...payrollSettingsFieldsFromConfig(raw),
    companyId: selectedCompanyId,
    effectiveFrom: new Date().toISOString().slice(0, 10),
    reason: "",
  };
  const scopeTabs = [
    {
      value: "tenant",
      label: t("scope.tenant"),
      href: "/payroll/settings" as Route,
    },
    ...companies.map((company) => ({
      value: company.id,
      label: `${company.code} — ${company.name}`,
      href: `/payroll/settings?companyId=${encodeURIComponent(company.id)}` as Route,
    })),
  ];
  return (
    <div className="flex flex-col gap-6">
      <PageHeader title={t("title")} description={t("description")} />
      {companies.length > 0 ? (
        <div className="flex flex-col gap-2">
          <RouteTabs
            tab={selectedCompanyId ?? "tenant"}
            ariaLabel={t("scope.label")}
            tabs={scopeTabs}
          />
          <p className="text-sm text-muted-foreground">{t("scope.hint")}</p>
        </div>
      ) : null}
      <PayrollSettingsForm
        key={selectedCompanyId ?? "tenant"}
        defaultValues={defaultValues}
      />
    </div>
  );
}
