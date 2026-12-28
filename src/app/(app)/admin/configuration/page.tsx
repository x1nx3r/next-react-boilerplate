import type { Route } from "next";
import { redirect } from "next/navigation";
import { getTranslations } from "next-intl/server";
import {
  DocumentsConfigForm,
  EmploymentConfigForm,
  NotificationConfigForm,
  OrganizationConfigForm,
  PerformanceConfigForm,
} from "@/components/admin/configuration-forms";
import {
  CONFIG_AREA_BY_DOMAIN,
  CONFIG_DOMAINS,
  CONFIG_KEYS_BY_DOMAIN,
  documentsFieldsFromConfig,
  employmentFieldsFromConfig,
  notificationFieldsFromConfig,
  organizationFieldsFromConfig,
  performanceFieldsFromConfig,
  type ConfigDomain,
} from "@/components/admin/configuration-settings";
import { PageHeader } from "@/components/common/page-header";
import { RouteTabs } from "@/components/common/route-tabs";
import { requireActor } from "@/lib/identity/actor";
import { can } from "@/lib/identity/authorize";
import { getConfig } from "@/lib/platform/config";
import { listConfigurationCompanies } from "@/lib/platform/configuration-settings";

type SearchParams = Record<string, string | string[] | undefined>;

function firstParam(value: string | string[] | undefined): string | null {
  const candidate = Array.isArray(value) ? value[0] : value;
  const trimmed = candidate?.trim();
  return trimmed ? trimmed : null;
}

function parseDomain(value: string | null): ConfigDomain {
  return value && (CONFIG_DOMAINS as readonly string[]).includes(value)
    ? (value as ConfigDomain)
    : "organization";
}

export default async function AdminConfigurationPage({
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
  const [t, companies] = await Promise.all([
    getTranslations("admin.configuration"),
    listConfigurationCompanies(actor),
  ]);
  const domain = parseDomain(firstParam(query.tab));
  const requestedCompanyId = firstParam(query.companyId);
  if (
    requestedCompanyId &&
    !companies.some((company) => company.id === requestedCompanyId)
  ) {
    redirect("/403");
  }
  const selectedCompanyId = requestedCompanyId;
  const effectiveFrom = new Date().toISOString().slice(0, 10);
  const area = CONFIG_AREA_BY_DOMAIN[domain];
  const entries = await Promise.all(
    CONFIG_KEYS_BY_DOMAIN[domain].map(
      async (key) =>
        [
          key,
          await getConfig<unknown>(
            actor.tenantId,
            selectedCompanyId,
            area,
            key,
          ),
        ] as const,
    ),
  );
  const raw = Object.fromEntries(entries);
  const meta = {
    companyId: selectedCompanyId,
    effectiveFrom,
    reason: "",
  };

  const tabHref = (value: ConfigDomain, companyId: string | null): Route => {
    const search = new URLSearchParams();
    search.set("tab", value);
    if (companyId) search.set("companyId", companyId);
    return `/admin/configuration?${search.toString()}` as Route;
  };

  let content: React.ReactNode;
  if (domain === "organization") {
    content = (
      <OrganizationConfigForm
        key={selectedCompanyId ?? "tenant"}
        defaultValues={{ ...organizationFieldsFromConfig(raw), ...meta }}
      />
    );
  } else if (domain === "employment") {
    content = (
      <EmploymentConfigForm
        key={selectedCompanyId ?? "tenant"}
        defaultValues={{ ...employmentFieldsFromConfig(raw), ...meta }}
      />
    );
  } else if (domain === "performance") {
    content = (
      <PerformanceConfigForm
        key={selectedCompanyId ?? "tenant"}
        defaultValues={{ ...performanceFieldsFromConfig(raw), ...meta }}
      />
    );
  } else if (domain === "documents") {
    content = (
      <DocumentsConfigForm
        key={selectedCompanyId ?? "tenant"}
        defaultValues={{ ...documentsFieldsFromConfig(raw), ...meta }}
      />
    );
  } else {
    content = (
      <NotificationConfigForm
        key={selectedCompanyId ?? "tenant"}
        defaultValues={{ ...notificationFieldsFromConfig(raw), ...meta }}
      />
    );
  }

  return (
    <div className="flex flex-col gap-6">
      <PageHeader title={t("title")} description={t("description")} />
      <RouteTabs
        tab={domain}
        tabs={CONFIG_DOMAINS.map((value) => ({
          value,
          label: t(`tabs.${value}`),
          href: tabHref(value, selectedCompanyId),
        }))}
      />
      {companies.length > 0 ? (
        <div className="flex flex-col gap-2">
          <RouteTabs
            tab={selectedCompanyId ?? "tenant"}
            ariaLabel={t("scope.label")}
            tabs={[
              {
                value: "tenant",
                label: t("scope.tenant"),
                href: tabHref(domain, null),
              },
              ...companies.map((company) => ({
                value: company.id,
                label: `${company.code} — ${company.name}`,
                href: tabHref(domain, company.id),
              })),
            ]}
          />
          <p className="text-sm text-muted-foreground">{t("scope.hint")}</p>
        </div>
      ) : null}
      {content}
    </div>
  );
}
