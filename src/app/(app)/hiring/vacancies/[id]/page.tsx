import Link from "next/link";
import type { Route } from "next";
import { redirect } from "next/navigation";
import { getLocale, getTranslations } from "next-intl/server";
import { ArrowLeftIcon } from "@x1nx3r/altics-react-icons";
import { PageHeader } from "@/components/common/page-header";
import { RouteTabs } from "@/components/common/route-tabs";
import type { TranslateFn } from "@/components/hiring/helpers";
import {
  buildHiringHref,
  formatDateTime,
  parseVacancyDetailTab,
} from "@/components/hiring/helpers";
import {
  listHiringCompanies,
  listHiringDefaultPipeline,
  listHiringEmployeeLabels,
  listHiringEmployees,
  listHiringEmploymentTypes,
  listHiringOrgUnits,
  listHiringPositions,
} from "@/components/hiring/queries";
import {
  ArchiveVacancyDialog,
  CloseVacancyDialog,
  HoldVacancyDialog,
  PublishVacancyDialog,
} from "@/components/hiring/vacancy-lifecycle-actions";
import { VacancyDialog } from "@/components/hiring/vacancy-dialog";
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
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { requireActor } from "@/lib/identity/actor";
import { can } from "@/lib/identity/authorize";
import { redirectHiringPageError } from "@/lib/hiring/ui-page";
import { getVacancy } from "@/lib/hiring/vacancy-queries";

type SearchParams = Record<string, string | string[] | undefined>;

export default async function HiringVacancyDetailPage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams?: Promise<SearchParams>;
}) {
  const [actor, { id }, query] = await Promise.all([
    requireActor(),
    params,
    searchParams ?? Promise.resolve<SearchParams>({}),
  ]);
  const tab = parseVacancyDetailTab(query.tab);
  if (!can(actor, "hris.hiring.vacancy.read")) {
    redirect("/403");
  }
  const canEdit = can(actor, "hris.hiring.vacancy.edit");
  const [tRaw, tAllRaw, locale, vacancy] = await Promise.all([
    getTranslations("hiring"),
    getTranslations(),
    getLocale(),
    getVacancy(actor, id).catch(redirectHiringPageError),
  ]);
  const [
    companies,
    employeeLabels,
    positions,
    orgUnits,
    employmentTypes,
    employees,
    defaultPipeline,
  ] = await Promise.all([
    listHiringCompanies(actor),
    vacancy.hiringManagerEmployeeId
      ? listHiringEmployeeLabels(actor, [vacancy.hiringManagerEmployeeId])
      : Promise.resolve<Record<string, string>>({}),
    listHiringPositions(actor),
    listHiringOrgUnits(actor),
    listHiringEmploymentTypes(actor),
    listHiringEmployees(actor),
    listHiringDefaultPipeline(actor),
  ]);
  const t = tRaw as unknown as TranslateFn;
  const tAll = tAllRaw as unknown as TranslateFn;
  const formOptions = {
    companies,
    positions,
    orgUnits,
    employmentTypes,
    employees,
  };
  const company = companies.find((entry) => entry.id === vacancy.companyId);
  const companyLabel = company
    ? `${company.code} — ${company.name}`
    : vacancy.companyId;
  const positionLabel =
    positions.find((entry) => entry.id === vacancy.positionId)?.title ??
    vacancy.positionId ??
    "—";
  const orgUnitLabel =
    orgUnits.find((entry) => entry.id === vacancy.orgUnitId)?.name ??
    vacancy.orgUnitId ??
    "—";
  const employmentTypeLabel =
    employmentTypes.find((entry) => entry.id === vacancy.employmentTypeId)
      ?.name ??
    vacancy.employmentTypeId ??
    "—";
  const hiringManagerLabel = vacancy.hiringManagerEmployeeId
    ? (employeeLabels[vacancy.hiringManagerEmployeeId] ??
      vacancy.hiringManagerEmployeeId)
    : "—";
  const editable = vacancy.status !== "CLOSED" && vacancy.status !== "ARCHIVED";
  const canPublish = vacancy.status === "DRAFT" || vacancy.status === "ON_HOLD";
  const canHold = vacancy.status === "OPEN";
  const canClose = vacancy.status === "OPEN" || vacancy.status === "ON_HOLD";
  const canArchive = vacancy.status === "DRAFT" || vacancy.status === "CLOSED";
  const vacancyPath = `/hiring/vacancies/${vacancy.vacancyId}`;
  return (
    <div className="flex flex-col gap-6">
      <PageHeader
        title={vacancy.title}
        description={t("vacancyDetail.description", {
          company: companyLabel,
          status: t(`enums.vacancyStatus.${vacancy.status}`),
        })}
        actions={
          <>
            <Button variant="ghost" size="sm" asChild>
              <Link href={"/hiring/vacancies" as Route}>
                <ArrowLeftIcon />
                {t("vacancyDetail.back")}
              </Link>
            </Button>
            {canEdit && editable ? (
              <VacancyDialog
                mode="edit"
                vacancy={vacancy}
                options={formOptions}
                defaultPipeline={defaultPipeline}
              />
            ) : null}
            {canEdit && canPublish ? (
              <PublishVacancyDialog vacancy={vacancy} />
            ) : null}
            {canEdit && canHold ? (
              <HoldVacancyDialog vacancy={vacancy} />
            ) : null}
            {canEdit && canClose ? (
              <CloseVacancyDialog vacancy={vacancy} />
            ) : null}
            {canEdit && canArchive ? (
              <ArchiveVacancyDialog vacancy={vacancy} />
            ) : null}
          </>
        }
      />
      <RouteTabs
        tab={tab}
        ariaLabel={vacancy.title}
        tabs={[
          {
            value: "overview",
            label: t("vacancyDetail.tabs.overview"),
            href: vacancyPath,
          },
          {
            value: "pipeline",
            label: t("vacancyDetail.tabs.pipeline"),
            href: buildHiringHref(vacancyPath, { tab: "pipeline" }),
          },
          {
            value: "scorecard",
            label: t("vacancyDetail.tabs.scorecard"),
            href: buildHiringHref(vacancyPath, { tab: "scorecard" }),
          },
        ]}
      />
      {tab === "overview" ? (
        <>
          <Card>
            <CardHeader>
              <CardTitle>{t("vacancyDetail.summaryTitle")}</CardTitle>
              <CardDescription>
                {t("vacancyDetail.summaryDescription")}
              </CardDescription>
            </CardHeader>
            <CardContent>
              <dl className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
                <div className="flex flex-col gap-1">
                  <dt className="text-xs text-muted-foreground">
                    {t("vacancyDetail.fields.status")}
                  </dt>
                  <dd>
                    <Badge
                      variant={
                        vacancy.status === "OPEN" ? "default" : "secondary"
                      }
                    >
                      {t(`enums.vacancyStatus.${vacancy.status}`)}
                    </Badge>
                  </dd>
                </div>
                <div className="flex flex-col gap-1">
                  <dt className="text-xs text-muted-foreground">
                    {t("vacancyDetail.fields.company")}
                  </dt>
                  <dd className="text-sm">{companyLabel}</dd>
                </div>
                <div className="flex flex-col gap-1">
                  <dt className="text-xs text-muted-foreground">
                    {t("vacancyDetail.fields.position")}
                  </dt>
                  <dd className="text-sm">{positionLabel}</dd>
                </div>
                <div className="flex flex-col gap-1">
                  <dt className="text-xs text-muted-foreground">
                    {t("vacancyDetail.fields.orgUnit")}
                  </dt>
                  <dd className="text-sm">{orgUnitLabel}</dd>
                </div>
                <div className="flex flex-col gap-1">
                  <dt className="text-xs text-muted-foreground">
                    {t("vacancyDetail.fields.employmentType")}
                  </dt>
                  <dd className="text-sm">{employmentTypeLabel}</dd>
                </div>
                <div className="flex flex-col gap-1">
                  <dt className="text-xs text-muted-foreground">
                    {t("vacancyDetail.fields.headcount")}
                  </dt>
                  <dd className="text-sm">{vacancy.headcount}</dd>
                </div>
                <div className="flex flex-col gap-1">
                  <dt className="text-xs text-muted-foreground">
                    {t("vacancyDetail.fields.hiringManager")}
                  </dt>
                  <dd className="text-sm">{hiringManagerLabel}</dd>
                </div>
                <div className="flex flex-col gap-1">
                  <dt className="text-xs text-muted-foreground">
                    {t("vacancyDetail.fields.publishedAt")}
                  </dt>
                  <dd className="text-sm">
                    {formatDateTime(
                      vacancy.publishedAt,
                      locale,
                      company?.timezone,
                    )}
                  </dd>
                </div>
              </dl>
            </CardContent>
          </Card>
          <div className="grid gap-6 lg:grid-cols-2">
            <Card>
              <CardHeader>
                <CardTitle>{t("vacancyDetail.descriptionTitle")}</CardTitle>
              </CardHeader>
              <CardContent className="text-sm leading-relaxed whitespace-pre-line">
                {vacancy.description}
              </CardContent>
            </Card>
            <Card>
              <CardHeader>
                <CardTitle>{t("vacancyDetail.requirementsTitle")}</CardTitle>
              </CardHeader>
              <CardContent className="text-sm leading-relaxed whitespace-pre-line">
                {vacancy.requirements ?? t("vacancyDetail.requirementsEmpty")}
              </CardContent>
            </Card>
          </div>
        </>
      ) : null}
      {tab === "pipeline" ? (
        <Card>
          <CardHeader>
            <CardTitle>{t("vacancyDetail.pipelineTitle")}</CardTitle>
            <CardDescription>
              {t("vacancyDetail.pipelineDescription")}
            </CardDescription>
          </CardHeader>
          <CardContent className="flex flex-col gap-4">
            {vacancy.pipelineConfig.length === 0 ? (
              <p className="text-sm text-muted-foreground">
                {t("vacancyDetail.notConfigured")}
              </p>
            ) : (
              <div className="overflow-x-auto rounded-lg border">
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead>{t("vacancyDetail.columns.order")}</TableHead>
                      <TableHead>
                        {t("vacancyDetail.columns.stageKey")}
                      </TableHead>
                      <TableHead>
                        {t("vacancyDetail.columns.stageLabel")}
                      </TableHead>
                      <TableHead>
                        {t("vacancyDetail.columns.allowSkip")}
                      </TableHead>
                      <TableHead>
                        {t("vacancyDetail.columns.terminal")}
                      </TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {vacancy.pipelineConfig.map((stage, index) => (
                      <TableRow key={stage.key}>
                        <TableCell className="text-sm">{index + 1}</TableCell>
                        <TableCell className="font-mono text-xs">
                          {stage.key}
                        </TableCell>
                        <TableCell className="text-sm">{stage.label}</TableCell>
                        <TableCell className="text-sm">
                          {stage.allowSkip
                            ? tAll("common.enabled")
                            : tAll("common.disabled")}
                        </TableCell>
                        <TableCell className="text-sm">
                          {stage.terminal
                            ? tAll("common.enabled")
                            : tAll("common.disabled")}
                        </TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              </div>
            )}
            <div>
              <Button variant="outline" size="sm" asChild>
                <Link
                  href={
                    `/hiring/pipeline?vacancyId=${vacancy.vacancyId}` as Route
                  }
                >
                  {t("vacancyDetail.openPipeline")}
                </Link>
              </Button>
            </div>
          </CardContent>
        </Card>
      ) : null}
      {tab === "scorecard" ? (
        <Card>
          <CardHeader>
            <CardTitle>{t("vacancyDetail.scorecardTitle")}</CardTitle>
            <CardDescription>
              {t("vacancyDetail.scorecardDescription")}
            </CardDescription>
          </CardHeader>
          <CardContent>
            {vacancy.scorecardConfig.length === 0 ? (
              <p className="text-sm text-muted-foreground">
                {t("vacancyDetail.scorecardEmpty")}
              </p>
            ) : (
              <div className="overflow-x-auto rounded-lg border">
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead>
                        {t("vacancyDetail.columns.criterionKey")}
                      </TableHead>
                      <TableHead>
                        {t("vacancyDetail.columns.criterionLabel")}
                      </TableHead>
                      <TableHead>
                        {t("vacancyDetail.columns.criterionWeight")}
                      </TableHead>
                      <TableHead>
                        {t("vacancyDetail.columns.criterionMaxScore")}
                      </TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {vacancy.scorecardConfig.map((criterion) => (
                      <TableRow key={criterion.key}>
                        <TableCell className="font-mono text-xs">
                          {criterion.key}
                        </TableCell>
                        <TableCell className="text-sm">
                          {criterion.label}
                        </TableCell>
                        <TableCell className="text-sm">
                          {criterion.weight}
                        </TableCell>
                        <TableCell className="text-sm">
                          {criterion.maxScore}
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
