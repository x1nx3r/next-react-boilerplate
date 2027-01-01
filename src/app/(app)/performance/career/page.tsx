import { redirect } from "next/navigation";
import { getTranslations } from "next-intl/server";
import { PageHeader } from "@/components/common/page-header";
import { RouteTabs } from "@/components/common/route-tabs";
import { DataTable } from "@/components/data-table/data-table";
import { CareerPathDialog } from "@/components/performance/career-path-dialog";
import { PerformanceEmployeePicker } from "@/components/performance/employee-picker";
import {
  buildPerformanceHref,
  careerPathSummary,
  criterionLabelKey,
  firstSearchParam,
  formatRating,
  missingDataLabelKey,
  nextRolesPositionIds,
  nextRolesRows,
  parseCareerTab,
  readinessBadgeKey,
} from "@/components/performance/helpers";
import type { TranslateFn } from "@/components/performance/helpers";
import {
  getPerformanceSelfEmployee,
  listJobFamilyLabels,
  listPerformanceEmployeeLabels,
  listPerformanceEmployeeOptions,
  listPerformanceJobFamilies,
  listPerformancePositions,
  listPositionLabels,
} from "@/components/performance/queries";
import { Badge } from "@/components/ui/badge";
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
import { getPromotionReadiness } from "@/lib/performance/career";
import { listCareerPaths, listCompetencies } from "@/lib/performance/queries";
import { redirectPerformancePageError } from "@/lib/performance/ui-page";
import type { DataTableColumn } from "@/lib/table/columns";
import { filterAndSortTableRows } from "@/lib/table/in-memory";
import { parseTableQuery } from "@/lib/table/query";

type SearchParams = Record<string, string | string[] | undefined>;

function readinessVariant(status: string) {
  if (status === "READY") return "default" as const;
  if (status === "NOT_READY") return "secondary" as const;
  return "outline" as const;
}

export default async function PerformanceCareerPage({
  searchParams,
}: {
  searchParams: Promise<SearchParams>;
}) {
  const [actor, params] = await Promise.all([requireActor(), searchParams]);
  const canManageCareer = can(actor, "hris.careerpath.manage");
  if (!canManageCareer && !can(actor, "hris.performance.cycle.read")) {
    redirect("/403");
  }
  const [tRaw, tAllRaw, self, options, pathsPage] = await Promise.all([
    getTranslations("performance"),
    getTranslations(),
    getPerformanceSelfEmployee(actor),
    listPerformanceEmployeeOptions(actor, { limit: 1000 }).catch(() => []),
    listCareerPaths(actor, { limit: 100 }).catch(redirectPerformancePageError),
  ]);
  const t = tRaw as unknown as TranslateFn;
  const tAll = tAllRaw as unknown as TranslateFn;
  const careerPaths = pathsPage.data;
  const employees = [
    ...(self ? [self] : []),
    ...options.filter((option) => !self || option.id !== self.id),
  ].sort((left, right) => left.label.localeCompare(right.label));
  const tab = parseCareerTab(params.tab);
  const requestedEmployeeId = firstSearchParam(params.employeeId);
  const targetEmployeeId =
    requestedEmployeeId ?? self?.id ?? employees[0]?.id ?? null;
  let readiness: Awaited<ReturnType<typeof getPromotionReadiness>> | null =
    null;
  if (targetEmployeeId) {
    readiness = await getPromotionReadiness(actor, targetEmployeeId).catch(
      redirectPerformancePageError,
    );
  }
  const extraLabs = await listPerformanceEmployeeLabels(
    actor,
    [targetEmployeeId, ...(readiness ? [readiness.employeeId] : [])].filter(
      (id): id is string => Boolean(id),
    ),
  );
  const employeeLabels = new Map<string, string>(Object.entries(extraLabs));
  for (const employee of employees)
    employeeLabels.set(employee.id, employee.label);
  const positionIds = new Set<string>();
  if (readiness?.positionId) positionIds.add(readiness.positionId);
  const familyIds = new Set<string>();
  if (readiness?.jobFamilyId) familyIds.add(readiness.jobFamilyId);
  for (const path of careerPaths) {
    if (path.fromPositionId) positionIds.add(path.fromPositionId);
    for (const id of nextRolesPositionIds(path.nextRoles)) positionIds.add(id);
    if (path.jobFamilyId) familyIds.add(path.jobFamilyId);
  }
  const [positions, jobFamilies, positionLabels, familyLabels, competencies] =
    await Promise.all([
      canManageCareer
        ? listPerformancePositions(actor).catch(() => [])
        : Promise.resolve([]),
      canManageCareer
        ? listPerformanceJobFamilies(actor).catch(() => [])
        : Promise.resolve([]),
      listPositionLabels(actor, [...positionIds]).catch(
        (): Record<string, string> => ({}),
      ),
      listJobFamilyLabels(actor, [...familyIds]).catch(
        (): Record<string, string> => ({}),
      ),
      can(actor, "hris.competency.gap.read")
        ? listCompetencies(actor, { limit: 100 }).catch(() => ({ data: [] }))
        : Promise.resolve({ data: [] }),
    ]);
  const competencyName = new Map(
    competencies.data.map((competency) => [
      competency.id,
      `${competency.code} — ${competency.name}`,
    ]),
  );
  const targetLabel = targetEmployeeId
    ? (employeeLabels.get(targetEmployeeId) ?? "—")
    : null;
  const pickerEmployees =
    targetEmployeeId &&
    targetLabel &&
    !employees.some((employee) => employee.id === targetEmployeeId)
      ? [...employees, { id: targetEmployeeId, label: targetLabel }].sort(
          (left, right) => left.label.localeCompare(right.label),
        )
      : employees;
  const criteriaEntries = readiness
    ? Object.entries(readiness.criteria).filter(
        ([, value]) => typeof value === "number",
      )
    : [];
  const pathRows = careerPaths;
  const pathColumns: DataTableColumn<(typeof pathRows)[number]>[] = [
    {
      key: "fromPosition",
      header: t("career.fromPosition"),
      type: "text",
      sortKey: "fromPosition",
      className: "font-medium",
      render: (path) =>
        path.fromPositionId
          ? (positionLabels[path.fromPositionId] ?? "—")
          : "—",
    },
    {
      key: "jobFamily",
      header: t("career.jobFamily"),
      type: "text",
      sortKey: "jobFamily",
      render: (path) =>
        path.jobFamilyId ? (familyLabels[path.jobFamilyId] ?? "—") : "—",
    },
    {
      key: "nextRoles",
      header: t("career.nextRoles"),
      type: "longText",
      sortKey: null,
      render: (path) => {
        const roles = nextRolesRows(path.nextRoles);
        return (
          <ul className="flex flex-col gap-1">
            {roles.map((role) => (
              <li key={role.positionId}>
                {positionLabels[role.positionId] ?? "—"}
                {role.notes ? ` — ${role.notes}` : ""}
              </li>
            ))}
          </ul>
        );
      },
    },
    {
      key: "criteria",
      header: t("career.criteriaTitle"),
      type: "longText",
      sortKey: null,
      render: (path) => {
        const summary = careerPathSummary(path);
        const entries = Object.entries(summary.criteria).filter(
          ([, value]) => typeof value === "number",
        );
        return entries.length === 0 ? (
          "—"
        ) : (
          <ul className="flex flex-col gap-1">
            {entries.map(([key, value]) => (
              <li key={key}>
                {t(criterionLabelKey(key))}: {value}
              </li>
            ))}
          </ul>
        );
      },
    },
    {
      key: "active",
      header: t("career.active"),
      type: "boolean",
      sortKey: "active",
      render: (path) =>
        path.active ? t("career.activeYes") : t("career.activeNo"),
    },
  ];
  if (canManageCareer) {
    pathColumns.push({
      key: "actions",
      header: tAll("common.actions"),
      type: "actions",
      sortKey: null,
      align: "right",
      render: (path) => (
        <CareerPathDialog
          mode="edit"
          path={path}
          positions={positions}
          jobFamilies={jobFamilies}
        />
      ),
    });
  }
  const pathQuery = parseTableQuery(params, pathColumns);
  const filteredPaths = filterAndSortTableRows(pathRows, {
    query: pathQuery,
    columns: pathColumns,
    getValue: (path, key) => {
      switch (key) {
        case "fromPosition":
          return path.fromPositionId
            ? (positionLabels[path.fromPositionId] ?? "—")
            : "—";
        case "jobFamily":
          return path.jobFamilyId
            ? (familyLabels[path.jobFamilyId] ?? "—")
            : "—";
        case "nextRoles":
          return nextRolesRows(path.nextRoles)
            .map(
              (role) =>
                `${positionLabels[role.positionId] ?? "—"} ${role.notes}`,
            )
            .join(" ");
        case "criteria": {
          const summary = careerPathSummary(path);
          return Object.entries(summary.criteria)
            .filter(([, value]) => typeof value === "number")
            .map(
              ([criterion, value]) =>
                `${t(criterionLabelKey(criterion))} ${value}`,
            )
            .join(" ");
        }
        case "active":
          return path.active;
        default:
          return null;
      }
    },
  });
  return (
    <div className="flex flex-col gap-6">
      <PageHeader
        title={t("career.title")}
        description={t("career.description")}
        actions={
          tab === "paths" && canManageCareer && positions.length > 0 ? (
            <CareerPathDialog
              mode="create"
              positions={positions}
              jobFamilies={jobFamilies}
            />
          ) : null
        }
      />
      <RouteTabs
        tab={tab}
        tabs={[
          {
            value: "readiness",
            label: t("career.tabReadiness"),
            href: buildPerformanceHref("/performance/career", {
              tab: "readiness",
              employeeId: targetEmployeeId ?? undefined,
            }),
          },
          {
            value: "paths",
            label: t("career.tabPaths"),
            href: buildPerformanceHref("/performance/career", {
              tab: "paths",
            }),
          },
        ]}
      />
      {tab === "readiness" && pickerEmployees.length > 1 && targetEmployeeId ? (
        <div role="group" aria-label={t("career.employeeSelector")}>
          <PerformanceEmployeePicker
            options={pickerEmployees}
            value={targetEmployeeId}
            basePath="/performance/career"
            label={t("career.employeeSelector")}
            placeholder={t("career.employeeSelector")}
            searchPlaceholder={tAll("common.search")}
            emptyLabel={tAll("common.noResults")}
            triggerClassName="sm:w-96"
          />
        </div>
      ) : null}
      {tab === "readiness" ? (
        <Card>
          <CardHeader>
            <CardTitle>{t("career.readinessTitle")}</CardTitle>
            <CardDescription>
              {targetLabel
                ? t("career.readinessDescription", { name: targetLabel })
                : t("career.readinessDescriptionSelf")}
            </CardDescription>
          </CardHeader>
          <CardContent>
            {!readiness ? (
              <Empty className="border border-border">
                <EmptyHeader>
                  <EmptyTitle>{t("career.noEmployee")}</EmptyTitle>
                  <EmptyDescription>
                    {t("career.noEmployeeHelper")}
                  </EmptyDescription>
                </EmptyHeader>
              </Empty>
            ) : (
              <div className="flex flex-col gap-5">
                <div className="flex flex-wrap items-center gap-3">
                  <Badge variant={readinessVariant(readiness.status)}>
                    {t(
                      `career.readiness.${readinessBadgeKey(readiness.status)}`,
                    )}
                  </Badge>
                  <span className="text-sm text-muted-foreground">
                    {t("career.descriptiveOnly")}
                  </span>
                </div>
                <dl className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
                  <div className="flex flex-col gap-1">
                    <dt className="text-xs text-muted-foreground">
                      {t("career.position")}
                    </dt>
                    <dd className="text-sm">
                      {readiness.positionTitle ??
                        (readiness.positionId
                          ? (positionLabels[readiness.positionId] ??
                            readiness.positionId)
                          : "—")}
                    </dd>
                  </div>
                  <div className="flex flex-col gap-1">
                    <dt className="text-xs text-muted-foreground">
                      {t("career.performanceRating")}
                    </dt>
                    <dd className="text-sm">
                      {formatRating(
                        readiness.performanceRating,
                        readiness.ratingScale,
                      )}
                      {readiness.performanceRatingSource !== "NONE"
                        ? ` · ${t(`enums.ratingSource.${readiness.performanceRatingSource}`)}`
                        : ""}
                    </dd>
                  </div>
                  <div className="flex flex-col gap-1">
                    <dt className="text-xs text-muted-foreground">
                      {t("career.tenureYears")}
                    </dt>
                    <dd className="text-sm">
                      {readiness.tenureYears !== null
                        ? `${readiness.tenureYears}`
                        : t("career.insufficient")}
                    </dd>
                  </div>
                  <div className="flex flex-col gap-1">
                    <dt className="text-xs text-muted-foreground">
                      {t("career.openPlans")}
                    </dt>
                    <dd className="text-sm">
                      {readiness.openDevelopmentPlans}
                    </dd>
                  </div>
                </dl>
                {criteriaEntries.length > 0 ? (
                  <div className="flex flex-col gap-2">
                    <p className="text-sm font-medium">
                      {t("career.criteriaTitle")}
                    </p>
                    <ul className="flex flex-wrap gap-2 text-sm">
                      {criteriaEntries.map(([key, value]) => (
                        <li key={key} className="rounded-md border px-2 py-1">
                          {t(criterionLabelKey(key))}: {value}
                        </li>
                      ))}
                    </ul>
                  </div>
                ) : null}
                {readiness.failedCriteria.length > 0 ? (
                  <div className="flex flex-col gap-2">
                    <p className="text-sm font-medium">
                      {t("career.failedCriteria")}
                    </p>
                    <ul className="list-disc pl-5 text-sm text-muted-foreground">
                      {readiness.failedCriteria.map((criterion) => (
                        <li key={criterion}>
                          {t(criterionLabelKey(criterion))}
                        </li>
                      ))}
                    </ul>
                  </div>
                ) : null}
                {readiness.missingData.length > 0 ? (
                  <div className="flex flex-col gap-2">
                    <p className="text-sm font-medium">
                      {t("career.missingData")}
                    </p>
                    <ul className="list-disc pl-5 text-sm text-muted-foreground">
                      {readiness.missingData.map((item) => (
                        <li key={item}>{t(missingDataLabelKey(item))}</li>
                      ))}
                    </ul>
                  </div>
                ) : null}
                <div className="flex flex-col gap-2">
                  <p className="text-sm font-medium">
                    {t("career.competencyGaps")}
                  </p>
                  {readiness.competencyGaps.length === 0 ? (
                    <p className="text-sm text-muted-foreground">
                      {t("gaps.empty")}
                    </p>
                  ) : (
                    <ul className="flex flex-col divide-y divide-border overflow-hidden rounded-lg border">
                      {readiness.competencyGaps.map((gap) => (
                        <li
                          key={gap.id}
                          className="flex flex-col gap-3 p-3 sm:flex-row sm:items-center sm:justify-between"
                        >
                          <div className="min-w-0">
                            <p className="text-sm font-medium">
                              {competencyName.get(gap.competencyId) ??
                                gap.competencyId}
                            </p>
                          </div>
                          <div className="flex flex-wrap items-center gap-x-4 gap-y-2 text-sm">
                            <span>
                              <span className="text-muted-foreground">
                                {t("gaps.expectedLevel")}:
                              </span>{" "}
                              {gap.expectedLevel ?? "—"}
                            </span>
                            <span>
                              <span className="text-muted-foreground">
                                {t("gaps.currentLevel")}:
                              </span>{" "}
                              {gap.currentLevel ?? "—"}
                            </span>
                            <span>
                              <span className="text-muted-foreground">
                                {t("gaps.gap")}:
                              </span>{" "}
                              {gap.gap === null ? (
                                <Badge variant="outline">
                                  {t("gaps.incomplete")}
                                </Badge>
                              ) : (
                                gap.gap
                              )}
                            </span>
                            <Badge variant="secondary">
                              {t(`enums.gapStatus.${gap.status}`)}
                            </Badge>
                          </div>
                        </li>
                      ))}
                    </ul>
                  )}
                </div>
              </div>
            )}
          </CardContent>
        </Card>
      ) : null}
      {tab === "paths" ? (
        <Card>
          <CardHeader>
            <CardTitle>{t("career.pathsTitle")}</CardTitle>
            <CardDescription>{t("career.pathsDescription")}</CardDescription>
          </CardHeader>
          <CardContent>
            {careerPaths.length === 0 ? (
              <Empty className="border border-border">
                <EmptyHeader>
                  <EmptyTitle>{t("career.empty")}</EmptyTitle>
                  <EmptyDescription>{t("career.emptyHelper")}</EmptyDescription>
                </EmptyHeader>
                {canManageCareer && positions.length > 0 ? (
                  <EmptyContent>
                    <CareerPathDialog
                      mode="create"
                      positions={positions}
                      jobFamilies={jobFamilies}
                    />
                  </EmptyContent>
                ) : null}
              </Empty>
            ) : (
              <DataTable
                columns={pathColumns}
                rows={filteredPaths}
                rowKey={(path) => path.id}
                query={pathQuery}
                label={t("career.pathsTitle")}
                resultCount={filteredPaths.length}
              />
            )}
          </CardContent>
        </Card>
      ) : null}
    </div>
  );
}
