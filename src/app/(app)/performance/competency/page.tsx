import Link from "next/link";
import type { Route } from "next";
import { redirect } from "next/navigation";
import { getTranslations } from "next-intl/server";
import { cn } from "cn";
import { PageHeader } from "@/components/common/page-header";
import { RouteTabs } from "@/components/common/route-tabs";
import {
  CompetencyDialog,
  ComputeGapsDialog,
  FrameworkDialog,
  MappingDialog,
} from "@/components/performance/competency-dialogs";
import type { TranslateFn } from "@/components/performance/helpers";
import {
  COMPETENCY_TABS,
  buildPerformanceHref,
  firstSearchParam,
  parseCompetencyTab,
  type CompetencyTab,
} from "@/components/performance/helpers";
import {
  listPerformanceCycles,
  listPerformanceEmployeeLabels,
  listPerformanceEmployeeOptions,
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
import {
  listCompetencyFrameworks,
  listCompetencyGaps,
  listCompetencyMappings,
} from "@/lib/performance/queries";
import { redirectPerformancePageError } from "@/lib/performance/ui-page";

type SearchParams = Record<string, string | string[] | undefined>;

function levelsLabel(levels: unknown): string {
  if (Array.isArray(levels)) return String(levels.length);
  if (levels && typeof levels === "object") {
    return String(Object.keys(levels as Record<string, unknown>).length);
  }
  return "—";
}

export default async function PerformanceCompetencyPage({
  searchParams,
}: {
  searchParams: Promise<SearchParams>;
}) {
  const [actor, params] = await Promise.all([requireActor(), searchParams]);
  const canGaps = can(actor, "hris.competency.gap.read");
  const canFrameworks = can(actor, "hris.competency.framework.manage");
  const canMappings = can(actor, "hris.competency.mapping.manage");
  if (!canGaps && !canFrameworks && !canMappings) {
    redirect("/403");
  }
  const rawTab = firstSearchParam(params.tab);
  const requestedTab =
    rawTab && (COMPETENCY_TABS as readonly string[]).includes(rawTab)
      ? parseCompetencyTab(params.tab)
      : null;
  const tab: CompetencyTab =
    requestedTab ??
    (canGaps ? "gaps" : canFrameworks ? "frameworks" : "mappings");
  const tabAllowed =
    tab === "gaps"
      ? canGaps
      : tab === "frameworks"
        ? canFrameworks
        : canMappings;
  if (!tabAllowed) {
    redirect("/403");
  }
  const frameworkId = firstSearchParam(params.frameworkId);
  const [tRaw, tAllRaw] = await Promise.all([
    getTranslations("performance"),
    getTranslations(),
  ]);
  const t = tRaw as unknown as TranslateFn;
  const tAll = tAllRaw as unknown as TranslateFn;
  const allowedTabs: CompetencyTab[] = [
    ...(canGaps ? (["gaps"] as const) : []),
    ...(canFrameworks ? (["frameworks"] as const) : []),
    ...(canMappings ? (["mappings"] as const) : []),
  ];
  const tabLabels: Record<CompetencyTab, string> = {
    gaps: t("competency.tabs.gaps"),
    frameworks: t("competency.tabs.frameworks"),
    mappings: t("competency.tabs.mappings"),
  };
  const frameworks =
    canGaps || canFrameworks
      ? (
          await listCompetencyFrameworks(actor, { limit: 100 }).catch(
            redirectPerformancePageError,
          )
        ).data
      : [];
  const competencyById = new Map(
    frameworks
      .flatMap((framework) => framework.competencies)
      .map((competency) => [competency.id, competency]),
  );
  const frameworkById = new Map(
    frameworks.map((framework) => [framework.id, framework]),
  );
  const selectedFramework =
    frameworks.find((framework) => framework.id === frameworkId) ??
    frameworks[0] ??
    null;
  const [positions, employees, cycles] = await Promise.all([
    canMappings
      ? listPerformancePositions(actor).catch(redirectPerformancePageError)
      : Promise.resolve([]),
    listPerformanceEmployeeOptions(actor, { limit: 1000 }).catch(() => []),
    can(actor, "hris.performance.cycle.read")
      ? listPerformanceCycles(actor, { includeDraft: false }).catch(() => [])
      : Promise.resolve([]),
  ]);
  const canComputeGaps =
    canMappings || can(actor, "hris.performance.assessment.manager");
  const gaps =
    tab === "gaps"
      ? (
          await listCompetencyGaps(actor, { limit: 100 }).catch(
            redirectPerformancePageError,
          )
        ).data
      : [];
  const gapLabels: Record<string, string> =
    tab === "gaps"
      ? await listPerformanceEmployeeLabels(
          actor,
          gaps.map((gap) => gap.employeeId),
        )
      : {};
  const mappings =
    tab === "mappings"
      ? (
          await listCompetencyMappings(actor, { limit: 100 }).catch(
            redirectPerformancePageError,
          )
        ).data
      : [];
  const positionLabels: Record<string, string> =
    tab === "mappings"
      ? {
          ...Object.fromEntries(
            positions.map((position) => [position.id, position.title]),
          ),
          ...(await listPositionLabels(
            actor,
            mappings.map((mapping) => mapping.positionId),
          ).catch((): Record<string, string> => ({}))),
        }
      : {};
  return (
    <div className="flex flex-col gap-6">
      <PageHeader
        title={t("competency.title")}
        description={t("competency.description")}
        actions={
          tab === "frameworks" && canFrameworks ? (
            <FrameworkDialog mode="create" />
          ) : tab === "mappings" && canMappings ? (
            <MappingDialog positions={positions} frameworks={frameworks} />
          ) : tab === "gaps" && canComputeGaps ? (
            <ComputeGapsDialog
              cycles={cycles}
              employees={employees}
              positions={positions}
            />
          ) : null
        }
      />
      <RouteTabs
        tab={tab}
        tabs={allowedTabs.map((value) => ({
          value,
          label: tabLabels[value],
          href: buildPerformanceHref("/performance/competency", { tab: value }),
        }))}
      />
      {tab === "gaps" ? (
        <Card>
          <CardHeader>
            <CardTitle>{t("competency.gapsTitle")}</CardTitle>
            <CardDescription>{t("competency.gapsDescription")}</CardDescription>
          </CardHeader>
          <CardContent>
            {gaps.length === 0 ? (
              <Empty className="border border-border">
                <EmptyHeader>
                  <EmptyTitle>{t("gaps.empty")}</EmptyTitle>
                  <EmptyDescription>{t("gaps.emptyHelper")}</EmptyDescription>
                </EmptyHeader>
                {canComputeGaps ? (
                  <EmptyContent>
                    <ComputeGapsDialog
                      cycles={cycles}
                      employees={employees}
                      positions={positions}
                    />
                  </EmptyContent>
                ) : null}
              </Empty>
            ) : (
              <div className="overflow-x-auto rounded-lg border">
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead>{t("cycles.employee")}</TableHead>
                      <TableHead>{t("competency.competency")}</TableHead>
                      <TableHead>{t("gaps.expectedLevel")}</TableHead>
                      <TableHead>{t("gaps.currentLevel")}</TableHead>
                      <TableHead>{t("gaps.gap")}</TableHead>
                      <TableHead>{t("gaps.status")}</TableHead>
                      <TableHead>{t("gaps.computedAt")}</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {gaps.map((gap) => {
                      const competency = competencyById.get(gap.competencyId);
                      return (
                        <TableRow key={gap.id}>
                          <TableCell className="font-medium">
                            {gapLabels[gap.employeeId] ?? gap.employeeId}
                          </TableCell>
                          <TableCell className="text-sm">
                            {competency
                              ? `${competency.code} — ${competency.name}`
                              : gap.competencyId}
                          </TableCell>
                          <TableCell className="text-sm">
                            {gap.expectedLevel ?? "—"}
                          </TableCell>
                          <TableCell className="text-sm">
                            {gap.currentLevel ?? "—"}
                          </TableCell>
                          <TableCell className="text-sm">
                            {gap.gap === null ? (
                              <Badge variant="outline">
                                {t("gaps.incomplete")}
                              </Badge>
                            ) : (
                              gap.gap
                            )}
                          </TableCell>
                          <TableCell className="text-sm">
                            {t(`enums.gapStatus.${gap.status}`)}
                          </TableCell>
                          <TableCell className="text-sm">
                            {gap.computedAt ? gap.computedAt.slice(0, 10) : "—"}
                          </TableCell>
                        </TableRow>
                      );
                    })}
                  </TableBody>
                </Table>
              </div>
            )}
          </CardContent>
        </Card>
      ) : null}
      {tab === "frameworks" ? (
        <div className="flex flex-col gap-4">
          {frameworks.length === 0 ? (
            <Empty className="border border-border">
              <EmptyHeader>
                <EmptyTitle>{t("frameworks.empty")}</EmptyTitle>
                <EmptyDescription>
                  {t("frameworks.emptyHelper")}
                </EmptyDescription>
              </EmptyHeader>
              {canFrameworks ? (
                <EmptyContent>
                  <FrameworkDialog mode="create" />
                </EmptyContent>
              ) : null}
            </Empty>
          ) : (
            <div className="grid gap-4 lg:grid-cols-[18rem_minmax(0,1fr)] lg:items-start">
              <nav
                aria-label={t("competency.tabs.frameworks")}
                className="flex max-h-[32rem] flex-col gap-2 overflow-y-auto rounded-xl border border-border bg-card p-2 lg:sticky lg:top-4"
              >
                {frameworks.map((framework) => {
                  const active = framework.id === selectedFramework?.id;
                  return (
                    <Link
                      key={framework.id}
                      href={
                        buildPerformanceHref("/performance/competency", {
                          tab: "frameworks",
                          frameworkId: framework.id,
                        }) as Route
                      }
                      scroll={false}
                      aria-current={active ? "page" : undefined}
                      className={cn(
                        "flex items-center justify-between gap-2 rounded-lg border px-3 py-2.5 transition-colors outline-none focus-visible:ring-3 focus-visible:ring-ring/50",
                        active
                          ? "border-primary/40 bg-primary/5"
                          : "border-transparent hover:bg-muted/60",
                      )}
                    >
                      <span className="min-w-0 truncate text-sm font-medium">
                        {framework.name}
                      </span>
                      <Badge variant={active ? "default" : "secondary"}>
                        {t(`enums.frameworkStatus.${framework.status}`)}
                      </Badge>
                    </Link>
                  );
                })}
              </nav>
              {selectedFramework ? (
                <Card>
                  <CardHeader>
                    <CardTitle>{selectedFramework.name}</CardTitle>
                    <CardDescription>
                      <Badge variant="secondary">
                        {t(`enums.frameworkStatus.${selectedFramework.status}`)}
                      </Badge>
                    </CardDescription>
                  </CardHeader>
                  <CardContent className="flex flex-col gap-4">
                    {canFrameworks ? (
                      <div className="flex flex-wrap gap-2">
                        <FrameworkDialog
                          mode="edit"
                          framework={selectedFramework}
                        />
                        <CompetencyDialog
                          mode="create"
                          frameworks={[selectedFramework]}
                          defaultFrameworkId={selectedFramework.id}
                        />
                      </div>
                    ) : null}
                    {selectedFramework.competencies.length === 0 ? (
                      <p className="text-sm text-muted-foreground">
                        {t("competencies.empty")}
                      </p>
                    ) : (
                      <div className="overflow-x-auto rounded-lg border">
                        <Table>
                          <TableHeader>
                            <TableRow>
                              <TableHead>{t("competencies.code")}</TableHead>
                              <TableHead>{t("competencies.name")}</TableHead>
                              <TableHead>
                                {t("competencies.category")}
                              </TableHead>
                              <TableHead>{t("competencies.levels")}</TableHead>
                              <TableHead>
                                {t("competencies.description")}
                              </TableHead>
                              {canFrameworks ? (
                                <TableHead className="text-right">
                                  {tAll("common.actions")}
                                </TableHead>
                              ) : null}
                            </TableRow>
                          </TableHeader>
                          <TableBody>
                            {selectedFramework.competencies.map(
                              (competency) => (
                                <TableRow key={competency.id}>
                                  <TableCell className="font-medium">
                                    {competency.code}
                                  </TableCell>
                                  <TableCell className="text-sm">
                                    {competency.name}
                                  </TableCell>
                                  <TableCell className="text-sm">
                                    {competency.category ?? "—"}
                                  </TableCell>
                                  <TableCell className="text-sm">
                                    {levelsLabel(competency.levels)}
                                  </TableCell>
                                  <TableCell className="max-w-xs text-sm">
                                    {competency.description ?? "—"}
                                  </TableCell>
                                  {canFrameworks ? (
                                    <TableCell className="text-right">
                                      <CompetencyDialog
                                        mode="edit"
                                        competency={competency}
                                        frameworks={[selectedFramework]}
                                      />
                                    </TableCell>
                                  ) : null}
                                </TableRow>
                              ),
                            )}
                          </TableBody>
                        </Table>
                      </div>
                    )}
                  </CardContent>
                </Card>
              ) : null}
            </div>
          )}
        </div>
      ) : null}
      {tab === "mappings" ? (
        <Card>
          <CardHeader>
            <CardTitle>{t("competency.mappingsTitle")}</CardTitle>
            <CardDescription>
              {t("competency.mappingsDescription")}
            </CardDescription>
          </CardHeader>
          <CardContent>
            {mappings.length === 0 ? (
              <Empty className="border border-border">
                <EmptyHeader>
                  <EmptyTitle>{t("mappings.empty")}</EmptyTitle>
                  <EmptyDescription>
                    {t("mappings.emptyHelper")}
                  </EmptyDescription>
                </EmptyHeader>
              </Empty>
            ) : (
              <div className="overflow-x-auto rounded-lg border">
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead>{t("mappings.position")}</TableHead>
                      <TableHead>{t("mappings.framework")}</TableHead>
                      <TableHead>{t("mappings.competency")}</TableHead>
                      <TableHead>{t("mappings.expectedLevel")}</TableHead>
                      <TableHead>{t("mappings.required")}</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {mappings.map((mapping) => {
                      const framework = frameworkById.get(mapping.frameworkId);
                      const competency = competencyById.get(
                        mapping.competencyId,
                      );
                      return (
                        <TableRow key={mapping.id}>
                          <TableCell className="font-medium">
                            {positionLabels[mapping.positionId] ??
                              mapping.positionId}
                          </TableCell>
                          <TableCell className="text-sm">
                            {framework?.name ?? mapping.frameworkId}
                          </TableCell>
                          <TableCell className="text-sm">
                            {competency
                              ? `${competency.code} — ${competency.name}`
                              : mapping.competencyId}
                          </TableCell>
                          <TableCell className="text-sm">
                            {mapping.expectedLevel ?? "—"}
                          </TableCell>
                          <TableCell className="text-sm">
                            {mapping.required
                              ? t("mappings.requiredYes")
                              : t("mappings.requiredNo")}
                          </TableCell>
                        </TableRow>
                      );
                    })}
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
