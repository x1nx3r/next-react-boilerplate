import Link from "next/link";
import type { Route } from "next";
import { redirect } from "next/navigation";
import { getLocale, getTranslations } from "next-intl/server";
import { PageHeader } from "@/components/common/page-header";
import { RouteTabs } from "@/components/common/route-tabs";
import { DataTable } from "@/components/data-table/data-table";
import type { TranslateFn } from "@/components/hiring/helpers";
import {
  formatDateOnly,
  formatDateTime,
  formatMoney,
  isFieldMasked,
  parseOfferStatusFilter,
  parseOffersTab,
} from "@/components/hiring/helpers";
import { HiringMaskedValue } from "@/components/hiring/masked-value";
import {
  CreateOfferDialog,
  OfferTemplateDialog,
  SendOfferDialog,
} from "@/components/hiring/offer-dialogs";
import { listHiringCompanies } from "@/components/hiring/queries";
import { Badge } from "@/components/ui/badge";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { requireActor } from "@/lib/identity/actor";
import { can } from "@/lib/identity/authorize";
import { listApplications } from "@/lib/hiring/application-queries";
import { listOffers, type ListOffersFilter } from "@/lib/hiring/offer-queries";
import {
  listOfferTemplates,
  type OfferTemplateView,
} from "@/lib/hiring/offer-templates";
import type { OfferView } from "@/lib/hiring/offers";
import { redirectHiringPageError } from "@/lib/hiring/ui-page";
import type { DataTableColumn } from "@/lib/table/columns";
import {
  filterAndSortTableRows,
  type InMemoryCellValue,
} from "@/lib/table/in-memory";
import {
  getTableDateRangeFilter,
  getTableListFilter,
  getTableNumberRangeFilter,
  getTableTextFilter,
  parseTableQuery,
  toSearchParams,
} from "@/lib/table/query";

type SearchParams = Record<string, string | string[] | undefined>;

const STATUS_VALUES = [
  "DRAFT",
  "READY_TO_SEND",
  "SENT",
  "ACCEPTED",
  "DECLINED",
  "EXPIRED",
] as const;
const CHANNEL_VALUES = ["EMAIL", "PORTAL", "WHATSAPP"] as const;

function statusVariant(status: string) {
  if (status === "ACCEPTED") return "default" as const;
  if (status === "SENT" || status === "READY_TO_SEND")
    return "outline" as const;
  return "secondary" as const;
}

function legacyOffersRedirect(params: SearchParams): string | null {
  if (parseOffersTab(params.tab) === "templates") return null;
  const status = parseOfferStatusFilter(params.status);
  if (!status) return null;
  const search = toSearchParams(params);
  search.delete("status");
  if (!search.has("f.status")) search.set("f.status", status);
  const query = search.toString();
  return query ? `/hiring/offers?${query}` : "/hiring/offers";
}

export default async function HiringOffersPage({
  searchParams,
}: {
  searchParams: Promise<SearchParams>;
}) {
  const [actor, params] = await Promise.all([requireActor(), searchParams]);
  const canManageOffers = can(actor, "hris.hiring.offer.manage");
  const canReadCandidates = can(actor, "hris.hiring.candidate.read");
  if (!canManageOffers && !canReadCandidates) {
    redirect("/403");
  }
  const legacyRedirect = legacyOffersRedirect(params);
  if (legacyRedirect) redirect(legacyRedirect as Route);

  const canViewSalary = can(actor, "hris.salary.view");
  const canReadTemplates =
    canManageOffers ||
    can(actor, "hris.hiring.config.manage") ||
    can(actor, "hris.hiring.vacancy.read");
  const requestedTab = parseOffersTab(params.tab);
  const tab = canReadTemplates ? requestedTab : "offers";
  const [tRaw, locale, templatesPage, offerApplications, companies] =
    await Promise.all([
      getTranslations("hiring"),
      getLocale(),
      canReadTemplates
        ? listOfferTemplates(actor, { limit: 100 }).catch(
            redirectHiringPageError,
          )
        : Promise.resolve({ data: [], nextCursor: null }),
      canManageOffers && can(actor, "hris.hiring.candidate.read")
        ? listApplications(actor, { stage: "OFFER", limit: 100 })
            .then((page) => page.data)
            .catch(() => [])
        : Promise.resolve([]),
      listHiringCompanies(actor),
    ]);
  const t = tRaw as unknown as TranslateFn;
  const templates = templatesPage.data;
  const companyTimezones = new Map(
    companies.map((company) => [company.id, company.timezone]),
  );
  const applicationOptions = offerApplications.map((application) => ({
    id: application.applicationId,
    label: `${application.candidateName} — ${application.vacancyTitle}`,
  }));

  const offerColumns: DataTableColumn<OfferView>[] = [
    {
      key: "candidate",
      header: t("offers.columns.candidate"),
      type: "text",
      sortKey: "candidate",
      render: (offer) =>
        canReadCandidates ? (
          <Link
            href={`/hiring/candidates/${offer.candidateId}` as Route}
            className="font-medium underline-offset-4 hover:underline"
          >
            {offer.candidateName}
          </Link>
        ) : (
          <span className="font-medium">{offer.candidateName}</span>
        ),
    },
    {
      key: "vacancy",
      header: t("offers.columns.vacancy"),
      type: "text",
      sortKey: "vacancy",
      render: (offer) => <span className="text-sm">{offer.vacancyTitle}</span>,
    },
    {
      key: "status",
      header: t("offers.columns.status"),
      type: "enum",
      sortKey: "status",
      filter: {
        kind: "enum",
        options: STATUS_VALUES.map((value) => ({
          value,
          label: t(`enums.offerStatus.${value}`),
        })),
      },
      render: (offer) => (
        <Badge variant={statusVariant(offer.status)}>
          {t(`enums.offerStatus.${offer.status}`)}
        </Badge>
      ),
    },
    {
      key: "salary",
      header: t("offers.columns.salary"),
      type: "currency",
      sortKey: "salary",
      masked: !canViewSalary,
      align: "right",
      render: (offer) =>
        isFieldMasked(offer.maskedFields, "offeredSalary") ? (
          <HiringMaskedValue />
        ) : (
          <span className="text-sm whitespace-nowrap">
            {formatMoney(offer.offeredSalary, locale)}
          </span>
        ),
    },
    {
      key: "startDate",
      header: t("offers.columns.startDate"),
      type: "date",
      sortKey: "startDate",
      render: (offer) => (
        <span className="text-sm whitespace-nowrap">
          {formatDateOnly(offer.proposedStartDate, locale)}
        </span>
      ),
    },
    {
      key: "expiryDate",
      header: t("offers.columns.expiryDate"),
      type: "date",
      sortKey: "expiryDate",
      render: (offer) => (
        <span className="text-sm whitespace-nowrap">
          {formatDateOnly(offer.expiryDate, locale)}
        </span>
      ),
    },
    {
      key: "channel",
      header: t("offers.columns.channel"),
      type: "enum",
      sortKey: "channel",
      filter: {
        kind: "enum",
        options: CHANNEL_VALUES.map((value) => ({
          value,
          label: t(`enums.deliveryChannel.${value}`),
        })),
      },
      render: (offer) => (
        <span className="text-sm">
          {offer.deliveryChannel
            ? t(`enums.deliveryChannel.${offer.deliveryChannel}`)
            : "—"}
        </span>
      ),
    },
    {
      key: "sentAt",
      header: t("offers.columns.sentAt"),
      type: "datetime",
      sortKey: "sentAt",
      filter: { kind: "date" },
      render: (offer) => (
        <span className="text-sm whitespace-nowrap">
          {formatDateTime(
            offer.sentAt,
            locale,
            companyTimezones.get(offer.companyId),
          )}
        </span>
      ),
    },
    {
      key: "actions",
      header: t("common.actions"),
      type: "actions",
      sortKey: null,
      filter: false,
      align: "right",
      render: (offer) => (
        <div className="flex flex-wrap justify-end gap-2">
          {canManageOffers && offer.status === "READY_TO_SEND" ? (
            <SendOfferDialog offer={offer} />
          ) : null}
        </div>
      ),
    },
  ];

  const templateColumns: DataTableColumn<OfferTemplateView>[] = [
    {
      key: "name",
      header: t("templates.columns.name"),
      type: "text",
      sortKey: "name",
      render: (template) => (
        <span className="font-medium">{template.name}</span>
      ),
    },
    {
      key: "active",
      header: t("templates.columns.active"),
      type: "boolean",
      sortKey: "active",
      render: (template) => (
        <Badge variant={template.active ? "default" : "secondary"}>
          {template.active ? t("common.enabled") : t("common.disabled")}
        </Badge>
      ),
    },
    {
      key: "updatedAt",
      header: t("templates.columns.updatedAt"),
      type: "datetime",
      sortKey: "updatedAt",
      filter: { kind: "date" },
      render: (template) => (
        <span className="text-sm whitespace-nowrap">
          {formatDateTime(template.updatedAt, locale)}
        </span>
      ),
    },
    {
      key: "actions",
      header: t("common.actions"),
      type: "actions",
      sortKey: null,
      filter: false,
      align: "right",
      render: (template) =>
        canManageOffers ? (
          <OfferTemplateDialog mode="edit" template={template} />
        ) : null,
    },
  ];

  let offerData: Awaited<ReturnType<typeof listOffers>>["data"] = [];
  let offerTableQuery = parseTableQuery({}, offerColumns);
  let templateTableQuery = parseTableQuery({}, templateColumns);
  if (tab === "offers") {
    offerTableQuery = parseTableQuery(params, offerColumns);
    const candidateName = getTableTextFilter(offerTableQuery, "candidate");
    const vacancyTitle = getTableTextFilter(offerTableQuery, "vacancy");
    const statuses = getTableListFilter(offerTableQuery, "status");
    const salary = getTableNumberRangeFilter(offerTableQuery, "salary");
    const startDate = getTableDateRangeFilter(offerTableQuery, "startDate");
    const expiryDate = getTableDateRangeFilter(offerTableQuery, "expiryDate");
    const channels = getTableListFilter(offerTableQuery, "channel");
    const sentAt = getTableDateRangeFilter(offerTableQuery, "sentAt");
    const filters: ListOffersFilter = {
      ...(candidateName ? { candidateName } : {}),
      ...(vacancyTitle ? { vacancyTitle } : {}),
      ...(statuses.length > 0
        ? { statuses: statuses as ListOffersFilter["statuses"] }
        : {}),
      ...(salary?.min !== undefined ? { salaryMin: salary.min } : {}),
      ...(salary?.max !== undefined ? { salaryMax: salary.max } : {}),
      ...(startDate?.from ? { startFrom: startDate.from } : {}),
      ...(startDate?.to ? { startTo: startDate.to } : {}),
      ...(expiryDate?.from ? { expiryFrom: expiryDate.from } : {}),
      ...(expiryDate?.to ? { expiryTo: expiryDate.to } : {}),
      ...(channels.length > 0
        ? { channels: channels as ListOffersFilter["channels"] }
        : {}),
      ...(sentAt?.from
        ? { sentFrom: new Date(`${sentAt.from}T00:00:00.000Z`) }
        : {}),
      ...(sentAt?.to ? { sentTo: new Date(`${sentAt.to}T23:59:59.999Z`) } : {}),
      ...(offerTableQuery.sort
        ? {
            sort: `${offerTableQuery.sort.key}:${offerTableQuery.sort.direction}`,
          }
        : {}),
      limit: 50,
    };
    const result = await listOffers(actor, filters).catch(
      redirectHiringPageError,
    );
    offerData = result.data;
  } else {
    templateTableQuery = parseTableQuery(params, templateColumns);
  }
  const visibleTemplates = filterAndSortTableRows(templates, {
    query: templateTableQuery,
    columns: templateColumns,
    getValue: (template, key): InMemoryCellValue => {
      switch (key) {
        case "name":
          return template.name;
        case "active":
          return template.active;
        case "updatedAt":
          return template.updatedAt;
        default:
          return null;
      }
    },
  });
  const hasMaskedSalary = offerData.some((offer) =>
    isFieldMasked(offer.maskedFields, "offeredSalary"),
  );
  return (
    <div className="flex flex-col gap-6">
      <PageHeader
        title={t("offers.title")}
        description={t("offers.description")}
        actions={
          tab === "offers" && canManageOffers ? (
            <CreateOfferDialog
              applications={applicationOptions}
              templates={templates}
            />
          ) : null
        }
      />
      {canReadTemplates ? (
        <RouteTabs
          tab={tab}
          ariaLabel={t("offers.title")}
          tabs={[
            {
              value: "offers",
              label: t("offers.title"),
              href: "/hiring/offers",
            },
            {
              value: "templates",
              label: t("templates.title"),
              href: "/hiring/offers?tab=templates",
            },
          ]}
        />
      ) : null}
      {tab === "offers" &&
      canManageOffers &&
      applicationOptions.length === 0 ? (
        <p className="text-sm text-muted-foreground">
          {t("offers.noApplicationsHint")}
        </p>
      ) : null}
      {tab === "offers" && hasMaskedSalary ? (
        <p className="text-sm text-muted-foreground">
          {t("offers.salaryMaskedHint")}
        </p>
      ) : null}
      {tab === "offers" ? (
        <DataTable
          columns={offerColumns}
          rows={offerData}
          rowKey={(offer) => offer.offerId}
          rowHref={
            canReadCandidates
              ? (offer) => `/hiring/candidates/${offer.candidateId}`
              : undefined
          }
          query={offerTableQuery}
          label={t("offers.title")}
          resultCount={offerData.length}
          emptyState={t("offers.empty")}
        />
      ) : null}
      {tab === "templates" && canReadTemplates ? (
        <Card>
          <CardHeader>
            <div className="flex flex-wrap items-start justify-between gap-2">
              <div className="flex flex-col gap-1">
                <CardTitle>{t("templates.title")}</CardTitle>
                <CardDescription>
                  {t("templates.listDescription")}
                </CardDescription>
              </div>
              {canManageOffers ? <OfferTemplateDialog mode="create" /> : null}
            </div>
          </CardHeader>
          <CardContent>
            <DataTable
              columns={templateColumns}
              rows={visibleTemplates}
              rowKey={(template) => template.templateId}
              query={templateTableQuery}
              label={t("templates.title")}
              resultCount={visibleTemplates.length}
              emptyState={t("templates.empty")}
            />
          </CardContent>
        </Card>
      ) : null}
    </div>
  );
}
