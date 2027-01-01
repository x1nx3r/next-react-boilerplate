import Link from "next/link";
import type { Route } from "next";
import { redirect } from "next/navigation";
import { getTranslations } from "next-intl/server";
import { PageHeader } from "@/components/common/page-header";
import { DataTable } from "@/components/data-table/data-table";
import type { TranslateFn } from "@/components/performance/helpers";
import {
  buildPerformanceHref,
  firstSearchParam,
  formatPeriod,
  selectDefaultCycle,
} from "@/components/performance/helpers";
import {
  listPerformanceCycles,
  listPerformanceEmployeeLabels,
  listPerformanceEmployeeOptions,
} from "@/components/performance/queries";
import { TeamRosterRow } from "@/components/performance/team-roster-row";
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
import { can, hasAny } from "@/lib/identity/authorize";
import { listGoals, listReviews } from "@/lib/performance/queries";
import {
  isAssessmentWindowOpen,
  type CycleState,
} from "@/lib/performance/state";
import { redirectPerformancePageError } from "@/lib/performance/ui-page";
import type { DataTableColumn } from "@/lib/table/columns";
import { filterAndSortTableRows } from "@/lib/table/in-memory";
import { parseTableQuery } from "@/lib/table/query";

type SearchParams = Record<string, string | string[] | undefined>;

export default async function PerformanceTeamPage({
  searchParams,
}: {
  searchParams: Promise<SearchParams>;
}) {
  const [actor, params] = await Promise.all([requireActor(), searchParams]);
  if (
    !can(actor, "hris.performance.cycle.read") ||
    !hasAny(actor, [
      "hris.performance.assessment.manager",
      "hris.performance.goal.manage",
    ])
  ) {
    redirect("/403");
  }
  const canManageGoals = can(actor, "hris.performance.goal.manage");
  const canAssessManager = can(actor, "hris.performance.assessment.manager");
  const canAssignPeers =
    can(actor, "hris.performance.cycle.manage") || canAssessManager;
  const [tRaw, tAllRaw, cycles] = await Promise.all([
    getTranslations("performance"),
    getTranslations(),
    listPerformanceCycles(actor, { includeDraft: false }).catch(
      redirectPerformancePageError,
    ),
  ]);
  const t = tRaw as unknown as TranslateFn;
  const tAll = tAllRaw as unknown as TranslateFn;
  const requestedCycleId = firstSearchParam(params.cycleId);
  const selectedCycle = requestedCycleId
    ? cycles.find((cycle) => cycle.id === requestedCycleId)
    : selectDefaultCycle(cycles);
  if (requestedCycleId && !selectedCycle) {
    redirect("/403");
  }
  let employees: Array<{ id: string; label: string }> = [];
  const labelById = new Map<string, string>();
  let goals: Awaited<ReturnType<typeof listGoals>>["data"] = [];
  let reviews: Awaited<ReturnType<typeof listReviews>>["data"] = [];
  if (selectedCycle) {
    const [employeeOptions, goalsPage, reviewsPage] = await Promise.all([
      listPerformanceEmployeeOptions(actor, {
        companyId: selectedCycle.companyId,
        limit: 1000,
      }),
      listGoals(actor, { cycleId: selectedCycle.id, limit: 100 }).catch(
        redirectPerformancePageError,
      ),
      listReviews(actor, { cycleId: selectedCycle.id, limit: 100 }).catch(
        redirectPerformancePageError,
      ),
    ]);
    goals = goalsPage.data;
    reviews = reviewsPage.data;
    const labelIds = new Set<string>(
      employeeOptions.map((option) => option.id),
    );
    goals.forEach((goal) => labelIds.add(goal.employeeId));
    reviews.forEach((review) => labelIds.add(review.employeeId));
    const labels = await listPerformanceEmployeeLabels(actor, [...labelIds]);
    for (const [id, label] of Object.entries(labels)) labelById.set(id, label);
    for (const option of employeeOptions) {
      labelById.set(option.id, option.label);
    }
    // Rows come from the actor's scoped employee options; reviewers never add rows.
    employees = employeeOptions
      .map((option) => ({
        id: option.id,
        label: labelById.get(option.id) ?? option.label,
      }))
      .sort((left, right) => left.label.localeCompare(right.label));
  }
  const windowOpen = selectedCycle
    ? isAssessmentWindowOpen(selectedCycle.status as CycleState)
    : false;
  const goalsEditable =
    selectedCycle?.status === "PUBLISHED" ||
    selectedCycle?.status === "IN_PROGRESS";
  const peerAssignable = Boolean(
    selectedCycle &&
    selectedCycle.enable360 &&
    (selectedCycle.status === "PUBLISHED" ||
      selectedCycle.status === "IN_PROGRESS"),
  );
  type TeamRosterTableRow = {
    id: string;
    label: string;
    goalCount: number;
    selfStatus: string | null;
    managerStatus: string | null;
    peerCount: number;
    goals: typeof goals;
    reviews: typeof reviews;
  };
  const teamRows: TeamRosterTableRow[] = employees.map((employee) => {
    const employeeGoals = goals.filter(
      (goal) => goal.employeeId === employee.id,
    );
    const employeeReviews = reviews.filter(
      (review) => review.employeeId === employee.id,
    );
    return {
      id: employee.id,
      label: employee.label,
      goalCount: employeeGoals.length,
      selfStatus:
        employeeReviews.find((review) => review.reviewType === "SELF")
          ?.status ?? null,
      managerStatus:
        employeeReviews.find((review) => review.reviewType === "MANAGER")
          ?.status ?? null,
      peerCount: employeeReviews.filter(
        (review) => review.reviewType === "PEER",
      ).length,
      goals: employeeGoals,
      reviews: employeeReviews,
    };
  });
  const reviewStatuses = [
    "DRAFT",
    "SUBMITTED",
    "IN_REVIEW",
    "CALIBRATED",
    "FINAL",
  ] as const;
  const teamColumns: DataTableColumn<TeamRosterTableRow>[] = [
    {
      key: "employee",
      header: t("cycles.employee"),
      type: "text",
      sortKey: "employee",
      className: "font-medium",
      render: (row) => row.label,
    },
    {
      key: "goals",
      header: t("team.goals"),
      type: "number",
      sortKey: "goalCount",
      render: (row) => row.goalCount,
    },
    {
      key: "selfAssessment",
      header: t("team.selfAssessment"),
      type: "enum",
      sortKey: "selfStatus",
      filter: {
        kind: "enum",
        options: reviewStatuses.map((value) => ({
          value,
          label: t(`enums.reviewStatus.${value}`),
        })),
      },
      render: (row) => row.selfStatus ?? "—",
    },
    {
      key: "managerAssessment",
      header: t("team.managerAssessment"),
      type: "enum",
      sortKey: "managerStatus",
      filter: {
        kind: "enum",
        options: reviewStatuses.map((value) => ({
          value,
          label: t(`enums.reviewStatus.${value}`),
        })),
      },
      render: (row) => row.managerStatus ?? "—",
    },
    {
      key: "peers",
      header: t("team.peers"),
      type: "number",
      sortKey: "peerCount",
      render: (row) => row.peerCount,
    },
    {
      key: "actions",
      header: tAll("common.actions"),
      type: "actions",
      sortKey: null,
      align: "right",
      render: () => null,
    },
  ];
  const teamQuery = parseTableQuery(params, teamColumns);
  const filteredTeamRows = filterAndSortTableRows(teamRows, {
    query: teamQuery,
    columns: teamColumns,
    getValue: (row, key) => {
      switch (key) {
        case "employee":
          return row.label;
        case "goals":
        case "goalCount":
          return row.goalCount;
        case "selfAssessment":
        case "selfStatus":
          return row.selfStatus;
        case "managerAssessment":
        case "managerStatus":
          return row.managerStatus;
        case "peers":
        case "peerCount":
          return row.peerCount;
        default:
          return null;
      }
    },
  });
  return (
    <div className="flex flex-col gap-6">
      <PageHeader
        title={t("team.title")}
        description={t("team.description")}
        actions={
          selectedCycle &&
          canManageGoals &&
          goalsEditable &&
          employees.length > 0 ? (
            <Button asChild size="sm">
              <Link
                href={
                  `/performance/team/goals?cycleId=${encodeURIComponent(selectedCycle.id)}` as Route
                }
              >
                {t("goals.set")}
              </Link>
            </Button>
          ) : null
        }
      />
      {cycles.length === 0 || !selectedCycle ? (
        <Empty className="border border-border">
          <EmptyHeader>
            <EmptyTitle>{t("my.noCycles")}</EmptyTitle>
            <EmptyDescription>{t("my.noCyclesHelper")}</EmptyDescription>
          </EmptyHeader>
        </Empty>
      ) : (
        <>
          <div
            role="group"
            className="flex flex-wrap gap-2"
            aria-label={t("my.cycleSelector")}
          >
            {cycles.map((cycle) => (
              <Button
                key={cycle.id}
                variant={cycle.id === selectedCycle.id ? "outline" : "ghost"}
                size="sm"
                asChild
              >
                <Link
                  href={
                    buildPerformanceHref("/performance/team", {
                      cycleId: cycle.id,
                    }) as Route
                  }
                  aria-current={
                    cycle.id === selectedCycle.id ? "page" : undefined
                  }
                >
                  {cycle.name} ·{" "}
                  {formatPeriod(cycle.periodStart, cycle.periodEnd)}
                </Link>
              </Button>
            ))}
          </div>
          <Card>
            <CardHeader>
              <CardTitle>{t("team.reportsTitle")}</CardTitle>
              <CardDescription>{t("team.reportsDescription")}</CardDescription>
            </CardHeader>
            <CardContent>
              {employees.length === 0 ? (
                <Empty className="border border-border">
                  <EmptyHeader>
                    <EmptyTitle>{t("team.empty")}</EmptyTitle>
                    <EmptyDescription>{t("team.emptyHelper")}</EmptyDescription>
                  </EmptyHeader>
                </Empty>
              ) : (
                <DataTable
                  columns={teamColumns}
                  rows={filteredTeamRows}
                  rowKey={(row) => row.id}
                  query={teamQuery}
                  label={t("team.reportsTitle")}
                  resultCount={filteredTeamRows.length}
                  renderRow={(row, rowNumber) => (
                    <TeamRosterRow
                      cycleId={selectedCycle.id}
                      ratingScale={selectedCycle.ratingScale}
                      rowNumber={rowNumber}
                      employee={{ id: row.id, label: row.label }}
                      employees={employees}
                      goals={row.goals}
                      reviews={row.reviews}
                      canManageGoals={canManageGoals}
                      canAssessManager={canAssessManager}
                      canAssignPeers={canAssignPeers}
                      goalsEditable={goalsEditable}
                      windowOpen={windowOpen}
                      peerAssignable={peerAssignable}
                    />
                  )}
                />
              )}
            </CardContent>
          </Card>
        </>
      )}
    </div>
  );
}
