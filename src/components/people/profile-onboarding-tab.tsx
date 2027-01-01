import { getTranslations } from "next-intl/server";
import { DataTable } from "@/components/data-table/data-table";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import {
  Empty,
  EmptyDescription,
  EmptyHeader,
  EmptyTitle,
} from "@/components/ui/empty";
import {
  CompleteTaskDialog,
  GenerateTasksButton,
  WaiveTaskDialog,
} from "@/components/people/onboarding-dialogs";
import {
  activationGateStatus,
  computeOnboardingProgress,
  onboardingStatusVariant,
  onboardingTaskActionFlags,
} from "@/lib/people/ui-record-helpers";
import type { DataTableColumn } from "@/lib/table/columns";
import { filterAndSortTableRows } from "@/lib/table/in-memory";
import { parseTableQuery, type TableRawSearchParams } from "@/lib/table/query";

type OnboardingTaskView = {
  id: string;
  taskCode: string;
  title: string;
  ownerUserId: string | null;
  ownerRole: string | null;
  dueDate: Date | string | null;
  status: string;
  evidenceDocumentId: string | null;
  waiverReason: string | null;
  required: boolean;
  requiresEvidence: boolean;
};

function formatDueDate(value: Date | string | null, locale: string): string {
  if (!value) return "—";
  const date = value instanceof Date ? value : new Date(value);
  if (Number.isNaN(date.getTime())) return "—";
  return new Intl.DateTimeFormat(locale === "id" ? "id-ID" : "en-US", {
    dateStyle: "medium",
    timeZone: "UTC",
  }).format(date);
}

export async function ProfileOnboardingTab({
  employeeId,
  tasks,
  documents,
  locale,
  gateEnabled,
  employmentStatus,
  actorUserId,
  isSelf,
  canManage,
  canSelfUpdate,
  canWaive,
  tableParams = {},
}: {
  employeeId: string;
  tasks: OnboardingTaskView[];
  documents: Array<{ id: string; label: string }>;
  locale: string;
  gateEnabled: boolean;
  employmentStatus: string;
  actorUserId: string;
  isSelf: boolean;
  canManage: boolean;
  canSelfUpdate: boolean;
  canWaive: boolean;
  tableParams?: TableRawSearchParams;
}) {
  const t = await getTranslations("people.detail");
  const tText = t as unknown as (key: string) => string;
  const progress = computeOnboardingProgress(tasks);
  const gate = activationGateStatus({
    enabled: gateEnabled,
    openRequired: progress.openRequired,
    employmentStatus,
  });
  const gateVariant =
    gate === "blocked"
      ? ("destructive" as const)
      : gate === "clear"
        ? ("default" as const)
        : ("outline" as const);
  const gateDescription =
    gate === "blocked"
      ? t("onboarding.gate.blocked", {
          tasks: progress.openRequiredCodes.join(", "),
        })
      : gate === "clear"
        ? t("onboarding.gate.clear")
        : gate === "not_applicable"
          ? t("onboarding.gate.notApplicable")
          : t("onboarding.gate.disabled");
  const documentLabel = new Map(
    documents.map((document) => [document.id, document.label]),
  );
  const ownerLabel = (task: OnboardingTaskView) =>
    task.ownerUserId
      ? t("onboarding.ownerAssigned")
      : t("onboarding.ownerUnassigned");
  const evidenceText = (task: OnboardingTaskView) => {
    const label = task.evidenceDocumentId
      ? (documentLabel.get(task.evidenceDocumentId) ??
        t("onboarding.evidenceAttached"))
      : null;
    return (
      [
        label,
        task.waiverReason
          ? t("onboarding.waiverReason", {
              reason: task.waiverReason,
            })
          : null,
      ]
        .filter(Boolean)
        .join(" ") || "—"
    );
  };
  const columns: DataTableColumn<OnboardingTaskView>[] = [
    {
      key: "task",
      header: t("onboarding.columns.task"),
      type: "text",
      sortKey: "task",
      render: (task) => (
        <div className="flex flex-col gap-1">
          <span className="font-medium">{task.title}</span>
          <span className="font-mono text-xs text-muted-foreground">
            {task.taskCode}
          </span>
        </div>
      ),
    },
    {
      key: "status",
      header: t("onboarding.columns.status"),
      type: "enum",
      sortKey: "status",
      filter: {
        kind: "enum",
        options: (
          [
            "NOT_STARTED",
            "ASSIGNED",
            "IN_PROGRESS",
            "COMPLETED",
            "WAIVED",
          ] as const
        ).map((value) => ({
          value,
          label: tText(`onboarding.statuses.${value}`),
        })),
      },
      render: (task) => (
        <Badge variant={onboardingStatusVariant(task.status)}>
          {tText(`onboarding.statuses.${task.status}`)}
        </Badge>
      ),
    },
    {
      key: "dueDate",
      header: t("onboarding.columns.dueDate"),
      type: "date",
      sortKey: "dueDate",
      render: (task) => formatDueDate(task.dueDate, locale),
    },
    {
      key: "owner",
      header: t("onboarding.columns.owner"),
      type: "text",
      sortKey: "owner",
      render: (task) => ownerLabel(task),
    },
    {
      key: "requirements",
      header: t("onboarding.columns.requirements"),
      type: "longText",
      sortKey: null,
      render: (task) => (
        <div className="flex flex-wrap gap-2">
          <Badge variant={task.required ? "default" : "outline"}>
            {task.required
              ? t("onboarding.required")
              : t("onboarding.optional")}
          </Badge>
          {task.requiresEvidence ? (
            <Badge variant="outline">{t("onboarding.requiresEvidence")}</Badge>
          ) : null}
        </div>
      ),
    },
    {
      key: "evidence",
      header: t("onboarding.columns.evidence"),
      type: "longText",
      sortKey: null,
      className: "max-w-xs",
      render: (task) => {
        const label = task.evidenceDocumentId
          ? (documentLabel.get(task.evidenceDocumentId) ??
            t("onboarding.evidenceAttached"))
          : null;
        if (!label && !task.waiverReason) return "—";
        return (
          <div className="flex flex-col gap-1">
            {label ? <span>{label}</span> : null}
            {task.waiverReason ? (
              <span className="text-muted-foreground">
                {t("onboarding.waiverReason", {
                  reason: task.waiverReason,
                })}
              </span>
            ) : null}
          </div>
        );
      },
    },
  ];
  if (
    tasks.some((task) => {
      const flags = onboardingTaskActionFlags(task, {
        actorUserId,
        isSelf,
        canManage,
        canSelfUpdate,
        canWaive,
      });
      return flags.canComplete || flags.canWaive;
    })
  ) {
    columns.push({
      key: "actions",
      header: t("onboarding.columns.actions"),
      type: "actions",
      sortKey: null,
      align: "right",
      render: (task) => {
        const flags = onboardingTaskActionFlags(task, {
          actorUserId,
          isSelf,
          canManage,
          canSelfUpdate,
          canWaive,
        });
        return flags.canComplete || flags.canWaive ? (
          <div className="flex justify-end gap-2">
            {flags.canComplete ? (
              <CompleteTaskDialog
                employeeId={employeeId}
                task={{
                  id: task.id,
                  title: task.title,
                  requiresEvidence: task.requiresEvidence,
                }}
                documents={documents}
              />
            ) : null}
            {flags.canWaive ? (
              <WaiveTaskDialog
                employeeId={employeeId}
                task={{ id: task.id, title: task.title }}
              />
            ) : null}
          </div>
        ) : (
          "—"
        );
      },
    });
  }
  const tableQuery = parseTableQuery(tableParams, columns);
  const filteredTasks = filterAndSortTableRows(tasks, {
    query: tableQuery,
    columns,
    getValue: (task, key) => {
      switch (key) {
        case "task":
          return `${task.title} ${task.taskCode}`;
        case "status":
          return task.status;
        case "dueDate":
          return task.dueDate as string | Date | null;
        case "owner":
          return ownerLabel(task);
        case "requirements":
          return `${task.required ? t("onboarding.required") : t("onboarding.optional")} ${task.requiresEvidence ? t("onboarding.requiresEvidence") : ""}`;
        case "evidence":
          return evidenceText(task);
        default:
          return null;
      }
    },
  });

  return (
    <div className="flex flex-col gap-4">
      <div className="grid gap-4 md:grid-cols-2">
        <Card>
          <CardHeader>
            <CardTitle>{t("onboarding.progress.title")}</CardTitle>
          </CardHeader>
          <CardContent className="flex flex-col gap-3">
            <div className="flex items-baseline justify-between gap-4">
              <p className="text-sm text-muted-foreground">
                {t("onboarding.progress.summary", {
                  done: progress.done,
                  total: progress.total,
                })}
              </p>
              <span className="text-sm font-medium">
                {t("onboarding.progress.percent", {
                  percent: progress.percent,
                })}
              </span>
            </div>
            <div
              className="h-2 w-full overflow-hidden rounded-full bg-muted"
              role="progressbar"
              aria-valuemin={0}
              aria-valuemax={100}
              aria-valuenow={progress.percent}
            >
              <div
                className="h-full rounded-full bg-primary"
                style={{ width: `${progress.percent}%` }}
              />
            </div>
            <dl className="grid grid-cols-3 gap-2 text-sm">
              <div className="flex flex-col gap-1">
                <dt className="text-muted-foreground">
                  {t("onboarding.progress.completed")}
                </dt>
                <dd className="font-medium">{progress.completed}</dd>
              </div>
              <div className="flex flex-col gap-1">
                <dt className="text-muted-foreground">
                  {t("onboarding.progress.waived")}
                </dt>
                <dd className="font-medium">{progress.waived}</dd>
              </div>
              <div className="flex flex-col gap-1">
                <dt className="text-muted-foreground">
                  {t("onboarding.progress.openRequired")}
                </dt>
                <dd className="font-medium">{progress.openRequired}</dd>
              </div>
            </dl>
          </CardContent>
        </Card>
        <Card>
          <CardHeader>
            <CardTitle>{t("onboarding.gate.title")}</CardTitle>
          </CardHeader>
          <CardContent className="flex flex-col gap-3">
            <div>
              <Badge variant={gateVariant}>
                {tText(`onboarding.gate.statuses.${gate}`)}
              </Badge>
            </div>
            <p className="text-sm text-muted-foreground">{gateDescription}</p>
          </CardContent>
        </Card>
      </div>
      {canManage ? (
        <div className="flex justify-end">
          <GenerateTasksButton employeeId={employeeId} />
        </div>
      ) : null}
      <Card>
        <CardHeader>
          <CardTitle>{t("onboarding.tasksTitle")}</CardTitle>
        </CardHeader>
        <CardContent>
          {tasks.length === 0 ? (
            <Empty className="border border-dashed">
              <EmptyHeader>
                <EmptyTitle>{t("onboarding.emptyTitle")}</EmptyTitle>
                <EmptyDescription>
                  {t("onboarding.emptyDescription")}
                </EmptyDescription>
              </EmptyHeader>
            </Empty>
          ) : (
            <DataTable
              columns={columns}
              rows={filteredTasks}
              rowKey={(task) => task.id}
              query={tableQuery}
              label={t("onboarding.tasksTitle")}
              resultCount={filteredTasks.length}
            />
          )}
        </CardContent>
      </Card>
    </div>
  );
}
