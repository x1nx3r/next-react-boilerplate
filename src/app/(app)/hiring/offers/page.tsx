import Link from "next/link";
import type { Route } from "next";
import { redirect } from "next/navigation";
import { getLocale, getTranslations } from "next-intl/server";
import { ClickableTableRow } from "@/components/common/clickable-table-row";
import { PageHeader } from "@/components/common/page-header";
import { RouteTabs } from "@/components/common/route-tabs";
import type { TranslateFn } from "@/components/hiring/helpers";
import {
  buildHiringHref,
  firstSearchParam,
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
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import {
  Empty,
  EmptyDescription,
  EmptyHeader,
  EmptyTitle,
} from "@/components/ui/empty";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { requireActor } from "@/lib/identity/actor";
import { can } from "@/lib/identity/authorize";
import { listApplications } from "@/lib/hiring/application-queries";
import { listOfferTemplates } from "@/lib/hiring/offer-templates";
import { listOffers } from "@/lib/hiring/offer-queries";
import { redirectHiringPageError } from "@/lib/hiring/ui-page";

type SearchParams = Record<string, string | string[] | undefined>;

const STATUS_VALUES = [
  "DRAFT",
  "READY_TO_SEND",
  "SENT",
  "ACCEPTED",
  "DECLINED",
  "EXPIRED",
] as const;

function statusVariant(status: string) {
  if (status === "ACCEPTED") return "default" as const;
  if (status === "SENT" || status === "READY_TO_SEND")
    return "outline" as const;
  return "secondary" as const;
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
  const statusFilter = parseOfferStatusFilter(firstSearchParam(params.status));
  const canReadTemplates =
    canManageOffers ||
    can(actor, "hris.hiring.config.manage") ||
    can(actor, "hris.hiring.vacancy.read");
  const requestedTab = parseOffersTab(params.tab);
  const tab = canReadTemplates ? requestedTab : "offers";
  const [tRaw, locale, result, templatesPage, offerApplications] =
    await Promise.all([
      getTranslations("hiring"),
      getLocale(),
      listOffers(actor, {
        ...(statusFilter ? { status: statusFilter } : {}),
        limit: 50,
      }).catch(redirectHiringPageError),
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
    ]);
  const [companies] = await Promise.all([listHiringCompanies(actor)]);
  const t = tRaw as unknown as TranslateFn;
  const templates = templatesPage.data;
  const companyTimezones = new Map(
    companies.map((company) => [company.id, company.timezone]),
  );
  const applicationOptions = offerApplications.map((application) => ({
    id: application.applicationId,
    label: `${application.candidateName} — ${application.vacancyTitle}`,
  }));
  const hasMaskedSalary = result.data.some((offer) =>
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
      {tab === "offers" ? (
        <div
          role="group"
          className="flex flex-wrap gap-2"
          aria-label={t("offers.statusFilter")}
        >
          <Button
            variant={statusFilter ? "ghost" : "outline"}
            size="sm"
            asChild
          >
            <Link
              href={"/hiring/offers" as Route}
              aria-current={!statusFilter ? "page" : undefined}
            >
              {t("offers.allStatuses")}
            </Link>
          </Button>
          {STATUS_VALUES.map((status) => (
            <Button
              key={status}
              variant={statusFilter === status ? "outline" : "ghost"}
              size="sm"
              asChild
            >
              <Link
                href={buildHiringHref("/hiring/offers", { status }) as Route}
                aria-current={statusFilter === status ? "page" : undefined}
              >
                {t(`enums.offerStatus.${status}`)}
              </Link>
            </Button>
          ))}
        </div>
      ) : null}
      {tab === "offers" && hasMaskedSalary ? (
        <p className="text-sm text-muted-foreground">
          {t("offers.salaryMaskedHint")}
        </p>
      ) : null}
      {tab === "offers" ? (
        result.data.length === 0 ? (
          <Empty className="border border-border">
            <EmptyHeader>
              <EmptyTitle>{t("offers.empty")}</EmptyTitle>
              <EmptyDescription>{t("offers.emptyHelper")}</EmptyDescription>
            </EmptyHeader>
          </Empty>
        ) : (
          <div className="overflow-x-auto rounded-lg border">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>{t("offers.columns.candidate")}</TableHead>
                  <TableHead>{t("offers.columns.vacancy")}</TableHead>
                  <TableHead>{t("offers.columns.status")}</TableHead>
                  <TableHead>{t("offers.columns.salary")}</TableHead>
                  <TableHead>{t("offers.columns.startDate")}</TableHead>
                  <TableHead>{t("offers.columns.expiryDate")}</TableHead>
                  <TableHead>{t("offers.columns.channel")}</TableHead>
                  <TableHead>{t("offers.columns.sentAt")}</TableHead>
                  <TableHead className="text-right">
                    {t("common.actions")}
                  </TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {result.data.map((offer) => {
                  const salaryMasked = isFieldMasked(
                    offer.maskedFields,
                    "offeredSalary",
                  );
                  return (
                    <ClickableTableRow
                      key={offer.offerId}
                      href={
                        canReadCandidates
                          ? `/hiring/candidates/${offer.candidateId}`
                          : null
                      }
                    >
                      <TableCell className="font-medium">
                        {canReadCandidates ? (
                          <Link
                            href={
                              `/hiring/candidates/${offer.candidateId}` as Route
                            }
                            className="underline-offset-4 hover:underline"
                          >
                            {offer.candidateName}
                          </Link>
                        ) : (
                          <span>{offer.candidateName}</span>
                        )}
                      </TableCell>
                      <TableCell className="text-sm">
                        {offer.vacancyTitle}
                      </TableCell>
                      <TableCell>
                        <Badge variant={statusVariant(offer.status)}>
                          {t(`enums.offerStatus.${offer.status}`)}
                        </Badge>
                      </TableCell>
                      <TableCell className="text-sm whitespace-nowrap">
                        {salaryMasked ? (
                          <HiringMaskedValue />
                        ) : (
                          formatMoney(offer.offeredSalary, locale)
                        )}
                      </TableCell>
                      <TableCell className="text-sm whitespace-nowrap">
                        {formatDateOnly(offer.proposedStartDate, locale)}
                      </TableCell>
                      <TableCell className="text-sm whitespace-nowrap">
                        {formatDateOnly(offer.expiryDate, locale)}
                      </TableCell>
                      <TableCell className="text-sm">
                        {offer.deliveryChannel
                          ? t(`enums.deliveryChannel.${offer.deliveryChannel}`)
                          : "—"}
                      </TableCell>
                      <TableCell className="text-sm whitespace-nowrap">
                        {formatDateTime(
                          offer.sentAt,
                          locale,
                          companyTimezones.get(offer.companyId),
                        )}
                      </TableCell>
                      <TableCell className="text-right">
                        <div className="flex flex-wrap justify-end gap-2">
                          {canManageOffers &&
                          offer.status === "READY_TO_SEND" ? (
                            <SendOfferDialog offer={offer} />
                          ) : null}
                        </div>
                      </TableCell>
                    </ClickableTableRow>
                  );
                })}
              </TableBody>
            </Table>
          </div>
        )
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
            {templates.length === 0 ? (
              <p className="text-sm text-muted-foreground">
                {t("templates.empty")}
              </p>
            ) : (
              <div className="overflow-x-auto rounded-lg border">
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead>{t("templates.columns.name")}</TableHead>
                      <TableHead>{t("templates.columns.active")}</TableHead>
                      <TableHead>{t("templates.columns.updatedAt")}</TableHead>
                      <TableHead className="text-right">
                        {t("common.actions")}
                      </TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {templates.map((template) => (
                      <TableRow key={template.templateId}>
                        <TableCell className="font-medium">
                          {template.name}
                        </TableCell>
                        <TableCell>
                          <Badge
                            variant={template.active ? "default" : "secondary"}
                          >
                            {template.active
                              ? t("common.enabled")
                              : t("common.disabled")}
                          </Badge>
                        </TableCell>
                        <TableCell className="text-sm whitespace-nowrap">
                          {formatDateTime(template.updatedAt, locale)}
                        </TableCell>
                        <TableCell className="text-right">
                          {canManageOffers ? (
                            <OfferTemplateDialog
                              mode="edit"
                              template={template}
                            />
                          ) : null}
                        </TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              </div>
            )}
          </CardContent>
        </Card>
      ) : null}
    </div>
  );
}
