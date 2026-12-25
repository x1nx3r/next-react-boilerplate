import Link from "next/link";
import type { Route } from "next";
import { redirect } from "next/navigation";
import { getLocale, getTranslations } from "next-intl/server";
import { ArrowLeftIcon } from "@x1nx3r/altics-react-icons";
import { PageHeader } from "@/components/common/page-header";
import { ConvertApplicationDialog } from "@/components/hiring/convert-dialog";
import type { TranslateFn } from "@/components/hiring/helpers";
import {
  formatDateTime,
  humanizeStageKey,
  parseProfileEntries,
  stageLabel,
} from "@/components/hiring/helpers";
import {
  listHiringEmploymentTypes,
  listHiringOrgUnits,
  listHiringPositions,
} from "@/components/hiring/queries";
import { StageMoveDialog } from "@/components/hiring/stage-move-dialog";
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
import { requireActor } from "@/lib/identity/actor";
import { can } from "@/lib/identity/authorize";
import { resolveActorEmployeeId } from "@/lib/identity/scope";
import { redirectHiringPageError } from "@/lib/hiring/ui-page";
import { getApplication } from "@/lib/hiring/application-queries";
import { getCandidate } from "@/lib/hiring/candidate-queries";
import { getVacancy } from "@/lib/hiring/vacancy-queries";

type StageRecord = Record<string, unknown> | null;

function recordValue(record: StageRecord, key: string): string | null {
  if (!record) return null;
  const value = record[key];
  return typeof value === "string" && value.length > 0 ? value : null;
}

export default async function HiringCandidateDetailPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const [actor, { id }] = await Promise.all([requireActor(), params]);
  if (!can(actor, "hris.hiring.candidate.read")) {
    redirect("/403");
  }
  const [tRaw, locale, candidate, actorEmployeeId] = await Promise.all([
    getTranslations("hiring"),
    getLocale(),
    getCandidate(actor, id).catch(redirectHiringPageError),
    resolveActorEmployeeId(actor),
  ]);
  const t = tRaw as unknown as TranslateFn;
  const canMoveApplications = can(actor, "hris.hiring.application.manage");
  const canConvert = can(actor, "hris.hiring.convert");
  const canReadVacancies = can(actor, "hris.hiring.vacancy.read");
  const [applicationDetails, vacancyEntries, convertOptions] =
    await Promise.all([
      Promise.all(
        candidate.applications.map((application) =>
          getApplication(actor, application.applicationId).catch(
            redirectHiringPageError,
          ),
        ),
      ),
      canReadVacancies
        ? Promise.all(
            [
              ...new Set(
                candidate.applications.map(
                  (application) => application.vacancyId,
                ),
              ),
            ].map((vacancyId) =>
              getVacancy(actor, vacancyId).catch(redirectHiringPageError),
            ),
          )
        : Promise.resolve([]),
      canConvert
        ? Promise.all([
            listHiringEmploymentTypes(actor),
            listHiringOrgUnits(actor),
            listHiringPositions(actor),
          ])
        : Promise.resolve([[], [], []] as const),
    ]);
  const vacancyById = new Map(
    vacancyEntries.map((vacancy) => [vacancy.vacancyId, vacancy]),
  );
  const [employmentTypes, orgUnits, positions] = convertOptions as [
    Awaited<ReturnType<typeof listHiringEmploymentTypes>>,
    Awaited<ReturnType<typeof listHiringOrgUnits>>,
    Awaited<ReturnType<typeof listHiringPositions>>,
  ];
  const profileEntries = parseProfileEntries(candidate.profile);
  return (
    <div className="flex flex-col gap-6">
      <PageHeader
        title={candidate.fullName}
        description={t("candidateDetail.description", {
          email: candidate.email,
        })}
        actions={
          <Button variant="ghost" size="sm" asChild>
            <Link href={"/hiring/candidates" as Route}>
              <ArrowLeftIcon />
              {t("candidateDetail.back")}
            </Link>
          </Button>
        }
      />
      <Card>
        <CardHeader>
          <CardTitle>{t("candidateDetail.profileTitle")}</CardTitle>
          <CardDescription>
            {t("candidateDetail.profileDescription")}
          </CardDescription>
        </CardHeader>
        <CardContent className="flex flex-col gap-4">
          <dl className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            <div className="flex flex-col gap-1">
              <dt className="text-xs text-muted-foreground">
                {t("candidateDetail.fields.email")}
              </dt>
              <dd className="text-sm">{candidate.email}</dd>
            </div>
            <div className="flex flex-col gap-1">
              <dt className="text-xs text-muted-foreground">
                {t("candidateDetail.fields.phone")}
              </dt>
              <dd className="text-sm">{candidate.phone ?? "—"}</dd>
            </div>
            <div className="flex flex-col gap-1">
              <dt className="text-xs text-muted-foreground">
                {t("candidateDetail.fields.status")}
              </dt>
              <dd>
                <Badge variant="secondary">
                  {t(`enums.candidateStatus.${candidate.status}`)}
                </Badge>
              </dd>
            </div>
            <div className="flex flex-col gap-1">
              <dt className="text-xs text-muted-foreground">
                {t("candidateDetail.fields.createdAt")}
              </dt>
              <dd className="text-sm">
                {formatDateTime(candidate.createdAt, locale)}
              </dd>
            </div>
          </dl>
          {profileEntries.length > 0 ? (
            <div className="flex flex-col gap-2">
              <h2 className="text-sm font-medium">
                {t("candidateDetail.profileEntriesTitle")}
              </h2>
              <dl className="grid gap-3 rounded-lg border border-border p-3 sm:grid-cols-2">
                {profileEntries.map((entry) => (
                  <div key={entry.key} className="flex flex-col gap-0.5">
                    <dt className="font-mono text-xs text-muted-foreground">
                      {entry.key}
                    </dt>
                    <dd className="text-sm break-words">{entry.value}</dd>
                  </div>
                ))}
              </dl>
            </div>
          ) : null}
        </CardContent>
      </Card>
      <Card>
        <CardHeader>
          <CardTitle>{t("candidateDetail.applicationsTitle")}</CardTitle>
          <CardDescription>
            {t("candidateDetail.applicationsDescription")}
          </CardDescription>
        </CardHeader>
        <CardContent className="flex flex-col gap-4">
          {applicationDetails.length === 0 ? (
            <Empty className="border border-border">
              <EmptyHeader>
                <EmptyTitle>
                  {t("candidateDetail.applicationsEmpty")}
                </EmptyTitle>
                <EmptyDescription>
                  {t("candidateDetail.applicationsEmptyHelper")}
                </EmptyDescription>
              </EmptyHeader>
            </Empty>
          ) : (
            applicationDetails.map((application) => {
              const vacancy = vacancyById.get(application.vacancyId);
              const stages =
                vacancy?.pipelineConfig.map((stage) => ({
                  key: stage.key,
                  label: stage.label,
                  terminal: stage.terminal,
                })) ?? [];
              const stageText =
                stages.length > 0
                  ? stageLabel(stages, application.currentStage)
                  : humanizeStageKey(application.currentStage);
              const isAssignedManager =
                Boolean(actorEmployeeId) &&
                vacancy?.hiringManagerEmployeeId === actorEmployeeId;
              const canMove =
                couldMove(canMoveApplications, isAssignedManager) &&
                application.status === "IN_PROGRESS" &&
                stages.length > 0;
              return (
                <article
                  key={application.applicationId}
                  className="flex flex-col gap-3 rounded-lg border border-border p-4"
                >
                  <header className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex flex-col gap-1">
                      {canReadVacancies ? (
                        <Link
                          href={
                            `/hiring/vacancies/${application.vacancyId}` as Route
                          }
                          className="text-base font-medium underline-offset-4 hover:underline"
                        >
                          {application.vacancyTitle}
                        </Link>
                      ) : (
                        <span className="text-base font-medium">
                          {application.vacancyTitle}
                        </span>
                      )}
                      <div className="flex flex-wrap items-center gap-2 text-xs text-muted-foreground">
                        <span>{stageText}</span>
                        <span>·</span>
                        <span>
                          {formatDateTime(application.appliedAt, locale)}
                        </span>
                        {application.source ? (
                          <>
                            <span>·</span>
                            <span>{application.source}</span>
                          </>
                        ) : null}
                      </div>
                    </div>
                    <div className="flex flex-wrap items-center gap-2">
                      <Badge variant="outline">{stageText}</Badge>
                      <Badge
                        variant={
                          application.status === "HIRED"
                            ? "default"
                            : "secondary"
                        }
                      >
                        {t(`enums.applicationStatus.${application.status}`)}
                      </Badge>
                      {canMove ? (
                        <StageMoveDialog
                          application={{
                            applicationId: application.applicationId,
                            candidateName: candidate.fullName,
                            currentStage: application.currentStage,
                            status: application.status,
                          }}
                          stages={stages}
                        />
                      ) : null}
                      {canConvert && application.status === "HIRED" ? (
                        <ConvertApplicationDialog
                          applicationId={application.applicationId}
                          candidateName={candidate.fullName}
                          vacancyTitle={application.vacancyTitle}
                          options={{
                            employmentTypes,
                            orgUnits,
                            positions,
                          }}
                        />
                      ) : null}
                    </div>
                  </header>
                  <div className="flex flex-col gap-2">
                    <h2 className="text-sm font-medium">
                      {t("candidateDetail.timelineTitle")}
                    </h2>
                    {application.stageHistory.length === 0 ? (
                      <p className="text-sm text-muted-foreground">
                        {t("candidateDetail.timelineEmpty")}
                      </p>
                    ) : (
                      <ol className="flex flex-col gap-2">
                        {application.stageHistory.map((entry, index) => {
                          const fromStage = recordValue(entry.from, "stage");
                          const toStage = recordValue(entry.to, "stage");
                          const toStatus = recordValue(entry.to, "status");
                          const fromText =
                            stages.length > 0 && fromStage
                              ? stageLabel(stages, fromStage)
                              : fromStage
                                ? humanizeStageKey(fromStage)
                                : "—";
                          const toText =
                            stages.length > 0 && toStage
                              ? stageLabel(stages, toStage)
                              : toStage
                                ? humanizeStageKey(toStage)
                                : "—";
                          return (
                            <li
                              key={`${application.applicationId}-${index}`}
                              className="flex flex-col gap-1 border-l-2 border-border pl-3 text-sm"
                            >
                              <div className="flex flex-wrap items-center gap-2">
                                <span>
                                  {t("candidateDetail.timelineEntry", {
                                    from: fromText,
                                    to: toText,
                                  })}
                                </span>
                                {toStatus ? (
                                  <Badge variant="secondary">
                                    {t(`enums.applicationStatus.${toStatus}`)}
                                  </Badge>
                                ) : null}
                              </div>
                              {entry.reason ? (
                                <p className="text-xs text-muted-foreground">
                                  {entry.reason}
                                </p>
                              ) : null}
                              <p className="text-xs text-muted-foreground">
                                {formatDateTime(entry.occurredAt, locale)}
                              </p>
                            </li>
                          );
                        })}
                      </ol>
                    )}
                  </div>
                </article>
              );
            })
          )}
        </CardContent>
      </Card>
    </div>
  );
}

function couldMove(tokenAllowed: boolean, isAssignedManager: boolean): boolean {
  return tokenAllowed || isAssignedManager;
}
