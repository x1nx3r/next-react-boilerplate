import Link from "next/link";
import type { Route } from "next";
import { redirect } from "next/navigation";
import { Settings02Icon } from "@x1nx3r/altics-react-icons";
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
  getApprovalDisplayDirectory,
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

function formatDateOnly(value: string | null, localeId: string): string {
  if (!value) return "—";
  const parsed = new Date(
    /^\d{4}-\d{2}-\d{2}$/.test(value) ? `${value}T00:00:00.000Z` : value,
  );
  if (Number.isNaN(parsed.getTime())) return value;
  return new Intl.DateTimeFormat(localeId, {
    dateStyle: "medium",
    timeZone: "UTC",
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
  const supportedTasks = tasks;
  const timezoneContext = await getTenantTimezoneContext(actor);
  const uniqueTasks = [
    ...new Map(
      supportedTasks.map((task) => [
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
  const directory = await getApprovalDisplayDirectory(actor, {
    userIds: supportedTasks.flatMap((task) => {
      const key = `${task.instance.id}:${task.instance.type}:${task.instance.entityId}`;
      const detail = detailMap.get(key);
      return [
        task.instance.requestedBy,
        detail?.leave?.requestedBy,
        detail?.correction?.requestedBy,
        detail?.employmentEvent?.createdBy,
        detail?.payrollAdjustment?.requestedBy,
      ];
    }),
    employeeIds: supportedTasks.flatMap((task) => {
      const key = `${task.instance.id}:${task.instance.type}:${task.instance.entityId}`;
      const detail = detailMap.get(key);
      return [
        detail?.leave?.employeeId,
        detail?.correction?.employeeId,
        detail?.employmentEvent?.employeeId,
        detail?.payrollAdjustment?.employeeId,
        detail?.developmentPlan?.employeeId,
      ];
    }),
  });
  const items: ApprovalTaskView[] = supportedTasks.map((task) => {
    const key = `${task.instance.id}:${task.instance.type}:${task.instance.entityId}`;
    const detail = detailMap.get(key) ?? {
      leave: null,
      correction: null,
      employmentEvent: null,
      payrollAdjustment: null,
      developmentPlan: null,
    };
    const employeeId =
      detail.leave?.employeeId ??
      detail.correction?.employeeId ??
      detail.employmentEvent?.employeeId ??
      detail.payrollAdjustment?.employeeId ??
      detail.developmentPlan?.employeeId ??
      null;
    const requesterId =
      detail.leave?.requestedBy ??
      detail.correction?.requestedBy ??
      detail.employmentEvent?.createdBy ??
      detail.payrollAdjustment?.requestedBy ??
      task.instance.requestedBy;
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
      employeeLabel: employeeId
        ? (directory.employees.get(employeeId) ?? "—")
        : null,
      requesterLabel: requesterId
        ? (directory.users.get(requesterId) ?? "—")
        : null,
      leave: detail.leave,
      correction: detail.correction,
      employmentEvent: detail.employmentEvent,
      payrollAdjustment: detail.payrollAdjustment,
      developmentPlan: detail.developmentPlan,
    };
  });
  const allText = tAll as unknown as (key: string) => string;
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
        hideIntroOnMobile
        actions={
          <>
            {hasAny(actor, ["hris.workflow.config"]) ? (
              <Button
                variant="outline"
                size="sm"
                asChild
                className="h-11 w-full sm:h-8 sm:w-auto"
              >
                <Link href={"/admin/workflows" as Route}>
                  <Settings02Icon />
                  {allText("nav.workflows")}
                </Link>
              </Button>
            ) : null}
            <div
              role="group"
              aria-label={t("filter.label")}
              className="grid w-full grid-cols-2 gap-1 rounded-full border border-border p-1 sm:flex sm:w-auto sm:items-center"
            >
              <Button
                variant={status === "PENDING" ? "secondary" : "ghost"}
                size="sm"
                asChild
                className="h-11 w-full sm:h-8 sm:w-auto"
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
                className="h-11 w-full sm:h-8 sm:w-auto"
              >
                <Link
                  href={completedHref as Route}
                  aria-current={status === "COMPLETED" ? "page" : undefined}
                >
                  {t("filter.completed")}
                </Link>
              </Button>
            </div>
          </>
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
                <CardHeader className="gap-2">
                  <div className="flex items-start justify-between gap-3">
                    <div className="flex min-w-0 flex-col gap-1">
                      <CardTitle className="text-base">
                        {item.workflowType === "LEAVE_REQUEST"
                          ? t("types.LEAVE_REQUEST")
                          : item.workflowType === "ATTENDANCE_CORRECTION"
                            ? t("types.ATTENDANCE_CORRECTION")
                            : item.workflowType === "EMPLOYMENT_EVENT"
                              ? t("types.EMPLOYMENT_EVENT")
                              : item.workflowType === "PAYROLL_ADJUSTMENT"
                                ? t("types.PAYROLL_ADJUSTMENT")
                                : item.workflowType === "DEVELOPMENT_PLAN"
                                  ? t("types.DEVELOPMENT_PLAN")
                                  : item.workflowType === "VACANCY_PUBLISH"
                                    ? t("types.VACANCY_PUBLISH")
                                    : item.workflowType === "ONBOARDING_WAIVER"
                                      ? t("types.ONBOARDING_WAIVER")
                                      : item.workflowType}
                        {item.employeeLabel ? ` · ${item.employeeLabel}` : ""}
                      </CardTitle>
                      <CardDescription className="text-xs sm:text-sm">
                        {item.requesterLabel ? (
                          <span className="block">
                            {t("fields.requester")}: {item.requesterLabel}
                          </span>
                        ) : null}
                        {t("fields.dueAt")}:{" "}
                        {formatInstant(item.dueAt, localeId, item.timezone)}
                      </CardDescription>
                    </div>
                    <Badge variant="secondary" className="shrink-0">
                      {t(`workflowStatuses.${item.workflowStatus}` as never)}
                    </Badge>
                  </div>
                </CardHeader>
                <CardContent className="flex flex-col gap-4 text-sm">
                  {item.leave ? (
                    <dl className="grid gap-x-4 gap-y-2.5 sm:grid-cols-2">
                      <div className="min-w-0">
                        <dt className="text-xs text-muted-foreground sm:text-sm">
                          {t("fields.employee")}
                        </dt>
                        <dd className="break-words">
                          {item.employeeLabel ?? "—"}
                        </dd>
                      </div>
                      <div className="min-w-0">
                        <dt className="text-xs text-muted-foreground sm:text-sm">
                          {t("fields.requester")}
                        </dt>
                        <dd className="break-words">
                          {item.requesterLabel ?? "—"}
                        </dd>
                      </div>
                      <div className="min-w-0">
                        <dt className="text-xs text-muted-foreground sm:text-sm">
                          {t("fields.leaveType")}
                        </dt>
                        <dd className="break-words">
                          {item.leave.leaveType.name}
                        </dd>
                      </div>
                      <div className="min-w-0">
                        <dt className="text-xs text-muted-foreground sm:text-sm">
                          {t("fields.dates")}
                        </dt>
                        <dd className="break-words">
                          {formatDateOnly(item.leave.startDate, localeId)} →{" "}
                          {formatDateOnly(item.leave.endDate, localeId)}
                        </dd>
                      </div>
                      <div className="min-w-0">
                        <dt className="text-xs text-muted-foreground sm:text-sm">
                          {t("fields.days")}
                        </dt>
                        <dd>{item.leave.daysRequested}</dd>
                      </div>
                      <div className="min-w-0">
                        <dt className="text-xs text-muted-foreground sm:text-sm">
                          {t("fields.status")}
                        </dt>
                        <dd>
                          {isLeaveRequestStatus(item.leave.status)
                            ? t(`leaveStatuses.${item.leave.status}` as never)
                            : item.leave.status}
                        </dd>
                      </div>
                      <div className="min-w-0 sm:col-span-2">
                        <dt className="text-xs text-muted-foreground sm:text-sm">
                          {t("fields.reason")}
                        </dt>
                        <dd className="break-words">{item.leave.reason}</dd>
                      </div>
                    </dl>
                  ) : item.correction ? (
                    <dl className="grid gap-x-4 gap-y-2.5 sm:grid-cols-2">
                      <div className="min-w-0">
                        <dt className="text-xs text-muted-foreground sm:text-sm">
                          {t("fields.employee")}
                        </dt>
                        <dd className="break-words">
                          {item.employeeLabel ?? "—"}
                        </dd>
                      </div>
                      <div className="min-w-0">
                        <dt className="text-xs text-muted-foreground sm:text-sm">
                          {t("fields.requester")}
                        </dt>
                        <dd className="break-words">
                          {item.requesterLabel ?? "—"}
                        </dd>
                      </div>
                      <div className="min-w-0">
                        <dt className="text-xs text-muted-foreground sm:text-sm">
                          {t("fields.workDate")}
                        </dt>
                        <dd className="break-words">
                          {formatDateOnly(item.correction.workDate, localeId)}
                        </dd>
                      </div>
                      <div className="min-w-0">
                        <dt className="text-xs text-muted-foreground sm:text-sm">
                          {t("fields.correctionType")}
                        </dt>
                        <dd className="break-words">
                          {isCorrectionType(item.correction.correctionType)
                            ? t(
                                `correctionTypes.${item.correction.correctionType}` as never,
                              )
                            : item.correction.correctionType}
                        </dd>
                      </div>
                      <div className="min-w-0">
                        <dt className="text-xs text-muted-foreground sm:text-sm">
                          {t("fields.proposedTime")}
                        </dt>
                        <dd className="break-words">
                          {formatInstant(
                            item.correction.proposedTime,
                            localeId,
                            item.timezone,
                          )}
                        </dd>
                      </div>
                      <div className="min-w-0">
                        <dt className="text-xs text-muted-foreground sm:text-sm">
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
                      <div className="min-w-0 sm:col-span-2">
                        <dt className="text-xs text-muted-foreground sm:text-sm">
                          {t("fields.reason")}
                        </dt>
                        <dd className="break-words">
                          {item.correction.reason}
                        </dd>
                      </div>
                    </dl>
                  ) : item.employmentEvent ? (
                    <dl className="grid gap-x-4 gap-y-2.5 sm:grid-cols-2">
                      <div className="min-w-0">
                        <dt className="text-xs text-muted-foreground sm:text-sm">
                          {t("fields.employee")}
                        </dt>
                        <dd className="break-words">
                          {item.employmentEvent.employeeName}
                          {item.employmentEvent.employeeCode
                            ? ` (${item.employmentEvent.employeeCode})`
                            : ""}
                        </dd>
                      </div>
                      <div className="min-w-0">
                        <dt className="text-xs text-muted-foreground sm:text-sm">
                          {t("fields.eventType")}
                        </dt>
                        <dd className="break-words">
                          {allText(
                            `people.detail.events.types.${item.employmentEvent.eventType}`,
                          )}
                        </dd>
                      </div>
                      <div className="min-w-0">
                        <dt className="text-xs text-muted-foreground sm:text-sm">
                          {t("fields.effectiveDate")}
                        </dt>
                        <dd className="break-words">
                          {formatDateOnly(
                            item.employmentEvent.effectiveDate,
                            localeId,
                          )}
                        </dd>
                      </div>
                      <div className="min-w-0">
                        <dt className="text-xs text-muted-foreground sm:text-sm">
                          {t("fields.targetStatus")}
                        </dt>
                        <dd className="break-words">
                          {item.employmentEvent.targetStatus
                            ? allText(
                                `people.statuses.${item.employmentEvent.targetStatus}`,
                              )
                            : "—"}
                        </dd>
                      </div>
                      <div className="min-w-0 sm:col-span-2">
                        <dt className="text-xs text-muted-foreground sm:text-sm">
                          {t("fields.reason")}
                        </dt>
                        <dd className="break-words">
                          {item.employmentEvent.reason}
                        </dd>
                      </div>
                    </dl>
                  ) : item.payrollAdjustment ? (
                    <dl className="grid gap-x-4 gap-y-2.5 sm:grid-cols-2">
                      <div className="min-w-0">
                        <dt className="text-xs text-muted-foreground sm:text-sm">
                          {t("fields.employee")}
                        </dt>
                        <dd className="break-words">
                          {item.payrollAdjustment.employeeName}
                          {item.payrollAdjustment.employeeCode
                            ? ` (${item.payrollAdjustment.employeeCode})`
                            : ""}
                        </dd>
                      </div>
                      <div className="min-w-0">
                        <dt className="text-xs text-muted-foreground sm:text-sm">
                          {t("fields.adjustmentType")}
                        </dt>
                        <dd className="break-words">
                          {allText(
                            `payroll.adjustmentTypes.${item.payrollAdjustment.adjustmentType}`,
                          )}
                        </dd>
                      </div>
                      <div className="min-w-0">
                        <dt className="text-xs text-muted-foreground sm:text-sm">
                          {t("fields.amount")}
                        </dt>
                        <dd className="break-words tabular-nums">
                          {item.payrollAdjustment.amount}
                        </dd>
                      </div>
                      <div className="min-w-0">
                        <dt className="text-xs text-muted-foreground sm:text-sm">
                          {t("fields.status")}
                        </dt>
                        <dd className="break-words">
                          {allText(
                            `payroll.statuses.${item.payrollAdjustment.status}`,
                          )}
                        </dd>
                      </div>
                      <div className="min-w-0 sm:col-span-2">
                        <dt className="text-xs text-muted-foreground sm:text-sm">
                          {t("fields.reason")}
                        </dt>
                        <dd className="break-words">
                          {item.payrollAdjustment.reason}
                        </dd>
                      </div>
                    </dl>
                  ) : item.developmentPlan ? (
                    <dl className="grid gap-x-4 gap-y-2.5 sm:grid-cols-2">
                      <div className="min-w-0">
                        <dt className="text-xs text-muted-foreground sm:text-sm">
                          {t("fields.employee")}
                        </dt>
                        <dd className="break-words">
                          {item.developmentPlan.employeeName}
                          {item.developmentPlan.employeeCode
                            ? ` (${item.developmentPlan.employeeCode})`
                            : ""}
                        </dd>
                      </div>
                      <div className="min-w-0">
                        <dt className="text-xs text-muted-foreground sm:text-sm">
                          {t("fields.status")}
                        </dt>
                        <dd className="break-words">
                          {allText(
                            `performance.enums.planStatus.${item.developmentPlan.status}`,
                          )}
                        </dd>
                      </div>
                      {item.developmentPlan.cycleName ? (
                        <div className="min-w-0">
                          <dt className="text-xs text-muted-foreground sm:text-sm">
                            {t("fields.cycle")}
                          </dt>
                          <dd className="break-words">
                            {item.developmentPlan.cycleName}
                          </dd>
                        </div>
                      ) : null}
                      <div className="min-w-0 sm:col-span-2">
                        <dt className="text-xs text-muted-foreground sm:text-sm">
                          {t("fields.planItems")}
                        </dt>
                        <dd className="flex flex-col gap-1 break-words">
                          {item.developmentPlan.items.length === 0 ? (
                            <span>—</span>
                          ) : (
                            item.developmentPlan.items.map(
                              (planItem, index) => (
                                <span key={`${item.taskId}-item-${index}`}>
                                  {[
                                    planItem.action,
                                    planItem.type,
                                    planItem.targetDate,
                                  ]
                                    .filter(Boolean)
                                    .join(" · ")}
                                </span>
                              ),
                            )
                          )}
                        </dd>
                      </div>
                    </dl>
                  ) : (
                    <p className="text-muted-foreground">
                      {t("fields.entityUnavailable")}
                    </p>
                  )}
                  <div className="flex flex-col gap-3 border-t border-border/60 pt-3 sm:flex-row sm:items-center sm:justify-between">
                    <span className="text-xs text-muted-foreground">
                      {t("fields.createdAt")}:{" "}
                      {formatInstant(item.createdAt, localeId, item.timezone)}
                    </span>
                    <Button
                      asChild
                      size="sm"
                      className="h-11 w-full sm:h-8 sm:w-auto"
                    >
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
