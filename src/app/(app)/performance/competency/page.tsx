import Link from "next/link";
import type { Route } from "next";
import { redirect } from "next/navigation";
import { getTranslations } from "next-intl/server";
import { cn } from "cn";
import { PageHeader } from "@/components/common/page-header";
import { RouteTabs } from "@/components/common/route-tabs";
import { DataTable } from "@/components/data-table/data-table";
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
import { requireActor } from "@/lib/identity/actor";
import { can } from "@/lib/identity/authorize";
import {
  listCompetencyFrameworks,
  listCompetencyGaps,
  listCompetencyMappings,
} from "@/lib/performance/queries";
import { redirectPerformancePageError } from "@/lib/performance/ui-page";
import type { DataTableColumn } from "@/lib/table/columns";
import { filterAndSortTableRows } from "@/lib/table/in-memory";
import { parseTableQuery } from "@/lib/table/query";

type SearchParams = Record<string, string | string[] | undefined>;

function levelsCount(levels: unknown): number | null {
  if (Array.isArray(levels)) return levels.length;
  if (levels && typeof levels === "object") {
    return Object.keys(levels as Record<string, unknown>).length;
  }
  return null;
}

function levelsLabel(levels: unknown): string {
  const count = levelsCount(levels);
  return count === null ? "—" : String(count);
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

  const gapCompetencyLabel = (competencyId: string): string => {
    const competency = competencyById.get(competencyId);
    return competency ? `${competency.code} — ${competency.name}` : "—";
  };
  const gapColumns: DataTableColumn<(typeof gaps)[number]>[] = [
    {
      key: "employee",
      header: t("cycles.employee"),
      type: "text",
      sortKey: "employee",
      className: "font-medium",
      render: (row) => gapLabels[row.employeeId] ?? "—",
    },
    {
      key: "competency",
      header: t("competency.competency"),
      type: "text",
      sortKey: "competency",
      render: (row) => gapCompetencyLabel(row.competencyId),
    },
    {
      key: "expectedLevel",
      header: t("gaps.expectedLevel"),
      type: "number",
      sortKey: "expectedLevel",
      render: (row) => row.expectedLevel ?? "—",
    },
    {
      key: "currentLevel",
      header: t("gaps.currentLevel"),
      type: "number",
      sortKey: "currentLevel",
      render: (row) => row.currentLevel ?? "—",
    },
    {
      key: "gap",
      header: t("gaps.gap"),
      type: "number",
      sortKey: "gap",
      render: (row) =>
        row.gap === null ? (
          <Badge variant="outline">{t("gaps.incomplete")}</Badge>
        ) : (
          row.gap
        ),
    },
    {
      key: "status",
      header: t("gaps.status"),
      type: "enum",
      sortKey: "status",
      filter: {
        kind: "enum",
        options: (["OPEN", "ACKNOWLEDGED", "RESOLVED"] as const).map(
          (value) => ({
            value,
            label: t(`enums.gapStatus.${value}`),
          }),
        ),
      },
      render: (row) => t(`enums.gapStatus.${row.status}`),
    },
    {
      key: "computedAt",
      header: t("gaps.computedAt"),
      type: "date",
      sortKey: "computedAt",
      render: (row) => (row.computedAt ? row.computedAt.slice(0, 10) : "—"),
    },
  ];
  const gapQuery = parseTableQuery(params, gapColumns);
  const filteredGaps = filterAndSortTableRows(gaps, {
    query: gapQuery,
    columns: gapColumns,
    getValue: (row, key) => {
      switch (key) {
        case "employee":
          return gapLabels[row.employeeId] ?? "—";
        case "competency":
          return gapCompetencyLabel(row.competencyId);
        case "expectedLevel":
          return row.expectedLevel;
        case "currentLevel":
          return row.currentLevel;
        case "gap":
          return row.gap;
        case "status":
          return row.status;
        case "computedAt":
          return row.computedAt;
        default:
          return null;
      }
    },
  });

  const competencyRows = selectedFramework?.competencies ?? [];
  const competencyColumns: DataTableColumn<(typeof competencyRows)[number]>[] =
    [
      {
        key: "code",
        header: t("competencies.code"),
        type: "code",
        sortKey: "code",
        className: "font-medium",
        render: (competency) => competency.code,
      },
      {
        key: "name",
        header: t("competencies.name"),
        type: "text",
        sortKey: "name",
        render: (competency) => competency.name,
      },
      {
        key: "category",
        header: t("competencies.category"),
        type: "text",
        sortKey: "category",
        render: (competency) => competency.category ?? "—",
      },
      {
        key: "levels",
        header: t("competencies.levels"),
        type: "number",
        sortKey: "levelsCount",
        render: (competency) => levelsLabel(competency.levels),
      },
      {
        key: "description",
        header: t("competencies.description"),
        type: "longText",
        sortKey: null,
        className: "max-w-xs",
        render: (competency) => competency.description ?? "—",
      },
    ];
  if (canFrameworks) {
    competencyColumns.push({
      key: "actions",
      header: tAll("common.actions"),
      type: "actions",
      sortKey: null,
      align: "right",
      render: (competency) => (
        <CompetencyDialog
          mode="edit"
          competency={competency}
          frameworks={selectedFramework ? [selectedFramework] : []}
        />
      ),
    });
  }
  const competencyQuery = parseTableQuery(params, competencyColumns);
  const filteredCompetencies = filterAndSortTableRows(competencyRows, {
    query: competencyQuery,
    columns: competencyColumns,
    getValue: (row, key) => {
      switch (key) {
        case "code":
          return row.code;
        case "name":
          return row.name;
        case "category":
          return row.category;
        case "levels":
        case "levelsCount":
          return levelsCount(row.levels);
        case "description":
          return row.description ?? "";
        default:
          return null;
      }
    },
  });

  const mappingColumns: DataTableColumn<(typeof mappings)[number]>[] = [
    {
      key: "position",
      header: t("mappings.position"),
      type: "text",
      sortKey: "position",
      className: "font-medium",
      render: (row) => positionLabels[row.positionId] ?? "—",
    },
    {
      key: "framework",
      header: t("mappings.framework"),
      type: "text",
      sortKey: "framework",
      render: (row) => frameworkById.get(row.frameworkId)?.name ?? "—",
    },
    {
      key: "competency",
      header: t("mappings.competency"),
      type: "text",
      sortKey: "competency",
      render: (row) => gapCompetencyLabel(row.competencyId),
    },
    {
      key: "expectedLevel",
      header: t("mappings.expectedLevel"),
      type: "number",
      sortKey: "expectedLevel",
      render: (row) => row.expectedLevel ?? "—",
    },
    {
      key: "required",
      header: t("mappings.required"),
      type: "boolean",
      sortKey: "required",
      render: (row) =>
        row.required ? t("mappings.requiredYes") : t("mappings.requiredNo"),
    },
  ];
  const mappingQuery = parseTableQuery(params, mappingColumns);
  const filteredMappings = filterAndSortTableRows(mappings, {
    query: mappingQuery,
    columns: mappingColumns,
    getValue: (row, key) => {
      switch (key) {
        case "position":
          return positionLabels[row.positionId] ?? "—";
        case "framework":
          return frameworkById.get(row.frameworkId)?.name ?? "—";
        case "competency":
          return gapCompetencyLabel(row.competencyId);
        case "expectedLevel":
          return row.expectedLevel;
        case "required":
          return row.required;
        default:
          return null;
      }
    },
  });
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
              <DataTable
                columns={gapColumns}
                rows={filteredGaps}
                rowKey={(row) => row.id}
                query={gapQuery}
                label={t("competency.gapsTitle")}
                resultCount={filteredGaps.length}
              />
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
                      <DataTable
                        columns={competencyColumns}
                        rows={filteredCompetencies}
                        rowKey={(competency) => competency.id}
                        query={competencyQuery}
                        label={selectedFramework.name}
                        resultCount={filteredCompetencies.length}
                      />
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
              <DataTable
                columns={mappingColumns}
                rows={filteredMappings}
                rowKey={(row) => row.id}
                query={mappingQuery}
                label={t("competency.mappingsTitle")}
                resultCount={filteredMappings.length}
              />
            )}
          </CardContent>
        </Card>
      ) : null}
    </div>
  );
}
