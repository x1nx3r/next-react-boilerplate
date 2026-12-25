import Link from "next/link";
import type { Route } from "next";
import { redirect } from "next/navigation";
import { getLocale, getTranslations } from "next-intl/server";
import { PageHeader } from "@/components/common/page-header";
import type { TranslateFn } from "@/components/hiring/helpers";
import { firstSearchParam, formatDateTime } from "@/components/hiring/helpers";
import { PipelineVacancySelect } from "@/components/hiring/pipeline-vacancy-select";
import {
  StageMoveDialog,
  type StageMoveApplication,
} from "@/components/hiring/stage-move-dialog";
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
  EmptyContent,
  EmptyDescription,
  EmptyHeader,
  EmptyTitle,
} from "@/components/ui/empty";
import { requireActor } from "@/lib/identity/actor";
import { can } from "@/lib/identity/authorize";
import { resolveActorEmployeeId } from "@/lib/identity/scope";
import { redirectHiringPageError } from "@/lib/hiring/ui-page";
import {
  getPipeline,
  getVacancy,
  listVacancies,
} from "@/lib/hiring/vacancy-queries";

type SearchParams = Record<string, string | string[] | undefined>;

function statusVariant(status: string) {
  if (status === "IN_PROGRESS") return "outline" as const;
  if (status === "HIRED") return "default" as const;
  return "secondary" as const;
}

export default async function HiringPipelinePage({
  searchParams,
}: {
  searchParams: Promise<SearchParams>;
}) {
  const [actor, params] = await Promise.all([requireActor(), searchParams]);
  if (!can(actor, "hris.hiring.vacancy.read")) {
    redirect("/403");
  }
  const requestedVacancyId = firstSearchParam(params.vacancyId);
  const [tRaw, locale, vacanciesResult] = await Promise.all([
    getTranslations("hiring"),
    getLocale(),
    listVacancies(actor, { limit: 100 }).catch(redirectHiringPageError),
  ]);
  const t = tRaw as unknown as TranslateFn;
  const vacancies = vacanciesResult.data;
  const selectedVacancyId =
    requestedVacancyId ??
    vacancies.find((vacancy) => vacancy.status === "OPEN")?.vacancyId ??
    vacancies[0]?.vacancyId ??
    null;
  if (!selectedVacancyId) {
    return (
      <div className="flex flex-col gap-6">
        <PageHeader
          title={t("pipeline.title")}
          description={t("pipeline.description")}
        />
        <Empty className="border border-border">
          <EmptyHeader>
            <EmptyTitle>{t("pipeline.empty")}</EmptyTitle>
            <EmptyDescription>{t("pipeline.emptyHelper")}</EmptyDescription>
          </EmptyHeader>
          <EmptyContent>
            <Button asChild size="sm">
              <Link href={"/hiring/vacancies" as Route}>
                {t("pipeline.createVacancy")}
              </Link>
            </Button>
          </EmptyContent>
        </Empty>
      </div>
    );
  }
  const [pipeline, vacancy, actorEmployeeId] = await Promise.all([
    getPipeline(actor, selectedVacancyId).catch(redirectHiringPageError),
    getVacancy(actor, selectedVacancyId).catch(redirectHiringPageError),
    resolveActorEmployeeId(actor),
  ]);
  const canManageApplications = can(actor, "hris.hiring.application.manage");
  const canReadCandidates = can(actor, "hris.hiring.candidate.read");
  const isAssignedManager =
    Boolean(actorEmployeeId) &&
    vacancy.hiringManagerEmployeeId === actorEmployeeId;
  const canMove = canManageApplications || isAssignedManager;
  const baselineStages = vacancy.pipelineConfig.map((stage) => ({
    key: stage.key,
    label: stage.label,
    terminal: stage.terminal,
  }));
  const stageOptionsForMove = baselineStages;
  return (
    <div className="flex flex-col gap-6">
      <PageHeader
        title={t("pipeline.title")}
        description={t("pipeline.description")}
        actions={
          <Button variant="outline" size="sm" asChild>
            <Link href={"/hiring/vacancies" as Route}>
              {t("pipeline.vacanciesLink")}
            </Link>
          </Button>
        }
      />
      <div className="flex flex-col gap-2">
        <p className="text-sm text-muted-foreground">
          {t("pipeline.vacancyLabel")}
        </p>
        <PipelineVacancySelect
          vacancies={vacancies.map((entry) => ({
            id: entry.vacancyId,
            title: entry.title,
            status: entry.status,
          }))}
          value={selectedVacancyId}
        />
      </div>
      <Card>
        <CardHeader>
          <CardTitle>{vacancy.title}</CardTitle>
          <CardDescription>
            {t("pipeline.summary", {
              status: t(`enums.vacancyStatus.${vacancy.status}`),
              total: pipeline.totals.total,
              inProgress: pipeline.totals.inProgress,
              hired: pipeline.totals.hired,
              rejected: pipeline.totals.rejected,
              withdrawn: pipeline.totals.withdrawn,
            })}
          </CardDescription>
        </CardHeader>
        <CardContent>
          <div
            role="group"
            className="flex gap-4 overflow-x-auto pb-2"
            aria-label={t("pipeline.boardLabel")}
          >
            {pipeline.stages.map((stage) => {
              return (
                <section
                  key={stage.key}
                  className="flex min-w-64 flex-1 flex-col gap-3 rounded-lg border border-border p-3"
                  aria-label={stage.label}
                >
                  <header className="flex items-center justify-between gap-2">
                    <h2 className="text-sm font-medium">{stage.label}</h2>
                    <Badge variant="secondary">
                      {stage.applications.length}
                    </Badge>
                  </header>
                  {stage.applications.length === 0 ? (
                    <p className="text-xs text-muted-foreground">
                      {t("pipeline.noApplications")}
                    </p>
                  ) : (
                    stage.applications.map((application) => (
                      <article
                        key={application.applicationId}
                        className="flex flex-col gap-2 rounded-md border border-border bg-card p-3"
                      >
                        {canReadCandidates ? (
                          <Link
                            href={
                              `/hiring/candidates/${application.candidateId}` as Route
                            }
                            className="text-sm font-medium underline-offset-4 hover:underline"
                          >
                            {application.candidateName}
                          </Link>
                        ) : (
                          <span className="text-sm font-medium">
                            {application.candidateName}
                          </span>
                        )}
                        <div className="flex flex-wrap items-center gap-2">
                          <Badge variant={statusVariant(application.status)}>
                            {t(`enums.applicationStatus.${application.status}`)}
                          </Badge>
                          {application.source ? (
                            <span className="text-xs text-muted-foreground">
                              {application.source}
                            </span>
                          ) : null}
                        </div>
                        <p className="text-xs text-muted-foreground">
                          {formatDateTime(application.appliedAt, locale)}
                        </p>
                        {canMove && application.status === "IN_PROGRESS" ? (
                          <div>
                            <StageMoveDialog
                              application={
                                {
                                  applicationId: application.applicationId,
                                  candidateName: application.candidateName,
                                  currentStage: stage.key,
                                  status: application.status,
                                } satisfies StageMoveApplication
                              }
                              stages={stageOptionsForMove}
                            />
                          </div>
                        ) : null}
                      </article>
                    ))
                  )}
                </section>
              );
            })}
          </div>
        </CardContent>
      </Card>
    </div>
  );
}
