import Link from "next/link";
import type { Route } from "next";
import { redirect } from "next/navigation";
import { getLocale, getTranslations } from "next-intl/server";
import { FormAlert } from "@/components/auth/form-alert";
import { PageHeader } from "@/components/common/page-header";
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
  correctionStatusTranslationKey,
  isCorrectionType,
  isLeaveRequestStatus,
  isWorkflowTaskStatus,
} from "@/components/attendance/helpers";
import { resolveAttendanceActionError } from "@/components/attendance/schemas";
import {
  getTenantTimezoneContext,
  loadApprovalEntityDetail,
  resolveCompanyTimezone,
} from "@/components/attendance/queries";
import type { ApprovalTaskView } from "@/components/attendance/types";
import { APPROVAL_PERMISSIONS } from "@/config/navigation";
import { requireActor } from "@/lib/identity/actor";
import { hasAny } from "@/lib/identity/authorize";
import { listMyApprovals } from "@/lib/workflow";

type SearchParams = Record<string, string | string[] | undefined>;

function param(params: SearchParams, key: string): string {
  const value = params[key];
  return (Array.isArray(value) ? value[0] : value)?.trim() ?? "";
}

function formatInstant(
  value: string | null,
  localeId: string,
  timeZone: string,
): string {
  if (!value) return "—";
  const parsed = new Date(value);
  if (Number.isNaN(parsed.getTime())) return "—";
  return new Intl.DateTimeFormat(localeId, {
    dateStyle: "medium",
    timeStyle: "short",
    timeZone,
  }).format(parsed);
}

export default async function ApprovalsPage({
  searchParams,
}: {
  searchParams: Promise<SearchParams>;
}) {
  const [actor, params] = await Promise.all([requireActor(), searchParams]);
  if (!hasAny(actor, APPROVAL_PERMISSIONS)) {
    redirect("/403");
  }
  const [t, tAll, locale] = await Promise.all([
    getTranslations("approvals"),
    getTranslations(),
    getLocale(),
  ]);
  const statusRaw = param(params, "status");
  let errorCode: string | null = null;
  if (statusRaw.length > 0 && !isWorkflowTaskStatus(statusRaw)) {
    errorCode = "VALIDATION_FAILED";
  }
  const status = isWorkflowTaskStatus(statusRaw) ? statusRaw : "PENDING";
  const tasks = await listMyApprovals(actor, { status });
  const w2Tasks = tasks.filter(
    (task) =>
      task.instance.type === "LEAVE_REQUEST" ||
      task.instance.type === "ATTENDANCE_CORRECTION",
  );
  const timezoneContext = await getTenantTimezoneContext(actor);
  const uniqueTasks = [
    ...new Map(
      w2Tasks.map((task) => [
        `${task.instance.id}:${task.instance.type}:${task.instance.entityId}`,
        task,
      ]),
    ).values(),
  ];
  const detailEntries = await Promise.all(
    uniqueTasks.map(async (task) => {
      const key = `${task.instance.id}:${task.instance.type}:${task.instance.entityId}`;
      const detail = await loadApprovalEntityDetail(actor, {
        instanceId: task.instance.id,
        type: task.instance.type,
        entityId: task.instance.entityId,
      });
      return [key, detail] as const;
    }),
  );
  const detailMap = new Map(detailEntries);
  const items: ApprovalTaskView[] = w2Tasks.map((task) => {
    const key = `${task.instance.id}:${task.instance.type}:${task.instance.entityId}`;
    const detail = detailMap.get(key) ?? { leave: null, correction: null };
    return {
      taskId: task.id,
      instanceId: task.instance.id,
      timezone: resolveCompanyTimezone(
        timezoneContext,
        task.instance.companyId ?? null,
      ),
      workflowType: task.instance.type,
      workflowStatus: task.instance.status,
      currentStep: task.instance.currentStep,
      dueAt: task.dueAt ? task.dueAt.toISOString() : null,
      createdAt: task.createdAt.toISOString(),
      entityId: task.instance.entityId,
      stepKey: task.stepKey,
      leave: detail.leave,
      correction: detail.correction,
    };
  });
  const errorMessage = errorCode
    ? (tAll as unknown as (key: string) => string)(
        resolveAttendanceActionError(errorCode),
      )
    : null;
  const localeId = locale === "id" ? "id-ID" : "en-US";
  const pendingHref = "/approvals?status=PENDING";
  const completedHref = "/approvals?status=COMPLETED";
  return (
    <div className="flex flex-col gap-6">
      <PageHeader
        title={t("title")}
        description={t("description")}
        actions={
          <div
            role="group"
            aria-label={t("filter.label")}
            className="flex items-center gap-1 rounded-full border border-border p-1"
          >
            <Button
              variant={status === "PENDING" ? "secondary" : "ghost"}
              size="sm"
              asChild
            >
              <Link
                href={pendingHref as Route}
                aria-current={status === "PENDING" ? "page" : undefined}
              >
                {t("filter.pending")}
              </Link>
            </Button>
            <Button
              variant={status === "COMPLETED" ? "secondary" : "ghost"}
              size="sm"
              asChild
            >
              <Link
                href={completedHref as Route}
                aria-current={status === "COMPLETED" ? "page" : undefined}
              >
                {t("filter.completed")}
              </Link>
            </Button>
          </div>
        }
      />
      {errorMessage ? <FormAlert message={errorMessage} /> : null}
      {items.length === 0 ? (
        <Empty className="border border-dashed">
          <EmptyHeader>
            <EmptyTitle>{t("empty")}</EmptyTitle>
            <EmptyDescription>{t("emptyHelper")}</EmptyDescription>
          </EmptyHeader>
        </Empty>
      ) : (
        <ul className="flex flex-col gap-3">
          {items.map((item) => (
            <li key={item.taskId}>
              <Card>
                <CardHeader>
                  <div className="flex flex-wrap items-start justify-between gap-2">
                    <div className="flex flex-col gap-1">
                      <CardTitle className="text-base">
                        {item.workflowType === "LEAVE_REQUEST"
                          ? t("types.LEAVE_REQUEST")
                          : item.workflowType === "ATTENDANCE_CORRECTION"
                            ? t("types.ATTENDANCE_CORRECTION")
                            : item.workflowType}
                      </CardTitle>
                      <CardDescription>
                        {t("fields.dueAt")}:{" "}
                        {formatInstant(item.dueAt, localeId, item.timezone)}
                      </CardDescription>
                    </div>
                    <Badge variant="secondary">
                      {t(`workflowStatuses.${item.workflowStatus}` as never)}
                    </Badge>
                  </div>
                </CardHeader>
                <CardContent className="flex flex-col gap-3 text-sm">
                  {item.leave ? (
                    <dl className="grid gap-2 sm:grid-cols-2">
                      <div>
                        <dt className="text-muted-foreground">
                          {t("fields.leaveType")}
                        </dt>
                        <dd>{item.leave.leaveType.name}</dd>
                      </div>
                      <div>
                        <dt className="text-muted-foreground">
                          {t("fields.dates")}
                        </dt>
                        <dd>
                          {item.leave.startDate} → {item.leave.endDate}
                        </dd>
                      </div>
                      <div>
                        <dt className="text-muted-foreground">
                          {t("fields.days")}
                        </dt>
                        <dd>{item.leave.daysRequested}</dd>
                      </div>
                      <div>
                        <dt className="text-muted-foreground">
                          {t("fields.status")}
                        </dt>
                        <dd>
                          {isLeaveRequestStatus(item.leave.status)
                            ? t(`leaveStatuses.${item.leave.status}` as never)
                            : item.leave.status}
                        </dd>
                      </div>
                      <div className="sm:col-span-2">
                        <dt className="text-muted-foreground">
                          {t("fields.reason")}
                        </dt>
                        <dd>{item.leave.reason}</dd>
                      </div>
                    </dl>
                  ) : item.correction ? (
                    <dl className="grid gap-2 sm:grid-cols-2">
                      <div>
                        <dt className="text-muted-foreground">
                          {t("fields.workDate")}
                        </dt>
                        <dd>{item.correction.workDate}</dd>
                      </div>
                      <div>
                        <dt className="text-muted-foreground">
                          {t("fields.correctionType")}
                        </dt>
                        <dd>
                          {isCorrectionType(item.correction.correctionType)
                            ? t(
                                `correctionTypes.${item.correction.correctionType}` as never,
                              )
                            : item.correction.correctionType}
                        </dd>
                      </div>
                      <div>
                        <dt className="text-muted-foreground">
                          {t("fields.proposedTime")}
                        </dt>
                        <dd>
                          {formatInstant(
                            item.correction.proposedTime,
                            localeId,
                            item.timezone,
                          )}
                        </dd>
                      </div>
                      <div>
                        <dt className="text-muted-foreground">
                          {t("fields.status")}
                        </dt>
                        <dd>
                          {(() => {
                            const statusKey = correctionStatusTranslationKey(
                              item.correction.status,
                            );
                            return statusKey
                              ? t(statusKey as never)
                              : item.correction.status;
                          })()}
                        </dd>
                      </div>
                      <div className="sm:col-span-2">
                        <dt className="text-muted-foreground">
                          {t("fields.reason")}
                        </dt>
                        <dd>{item.correction.reason}</dd>
                      </div>
                    </dl>
                  ) : (
                    <p className="text-muted-foreground">
                      {t("fields.entityUnavailable")}
                    </p>
                  )}
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="text-xs text-muted-foreground">
                      {t("fields.createdAt")}:{" "}
                      {formatInstant(item.createdAt, localeId, item.timezone)}
                    </span>
                    <Button asChild size="sm">
                      <Link href={`/approvals/${item.instanceId}` as Route}>
                        {t("review")}
                      </Link>
                    </Button>
                  </div>
                </CardContent>
              </Card>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
