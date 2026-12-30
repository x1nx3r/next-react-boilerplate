import Link from "next/link";
import type { Route } from "next";
import { notFound, redirect } from "next/navigation";
import { getLocale, getTranslations } from "next-intl/server";
import { ArrowLeftIcon } from "@x1nx3r/altics-react-icons";
import { PageHeader } from "@/components/common/page-header";
import { ApprovalDecisionForm } from "@/components/attendance/approval-decision-form";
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
  approvalActionTranslationKey,
  approvalTaskStatusTranslationKey,
  isCorrectionStatus,
  isCorrectionType,
  isLeaveRequestStatus,
  workflowStepTranslationKey,
} from "@/components/attendance/helpers";
import {
  getApprovalDisplayDirectory,
  getTenantTimezoneContext,
  loadApprovalEntityDetail,
  resolveCompanyTimezone,
} from "@/components/attendance/queries";
import { requireActor } from "@/lib/identity/actor";
import { can, PermissionError } from "@/lib/identity/authorize";
import { DomainError } from "@/lib/platform/errors";
import { getWorkflowInstance, listMyApprovals } from "@/lib/workflow";

function formatInstant(
  value: string | null | undefined,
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

function formatDateOnlyValue(
  value: string | null | undefined,
  localeId: string,
): string {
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

export default async function ApprovalDetailPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const actor = await requireActor();
  const { id } = await params;
  let instance;
  try {
    instance = await getWorkflowInstance(actor, id);
  } catch (error) {
    if (
      error instanceof PermissionError ||
      (error instanceof DomainError &&
        (error.code === "FORBIDDEN_SCOPE" ||
          error.code === "TENANT_SCOPE_VIOLATION"))
    ) {
      redirect("/403");
    }
    if (error instanceof DomainError && error.code === "NOT_FOUND") {
      notFound();
    }
    throw error;
  }
  const [t, tApprovals, tRoot, locale, timezoneContext] = await Promise.all([
    getTranslations("approvals.detail"),
    getTranslations("approvals"),
    getTranslations(),
    getLocale(),
    getTenantTimezoneContext(actor),
  ]);
  const detail = await loadApprovalEntityDetail(actor, {
    instanceId: instance.id,
    type: instance.type,
    entityId: instance.entityId,
  });
  const leave = detail.leave;
  const correction = detail.correction;
  const employmentEvent = detail.employmentEvent;
  const payrollAdjustment = detail.payrollAdjustment;
  const developmentPlan = detail.developmentPlan;
  const directory = await getApprovalDisplayDirectory(actor, {
    userIds: [
      instance.requestedBy,
      ...instance.tasks.map((task) => task.assigneeUserId),
      ...instance.actions.map((action) => action.actorUserId),
      leave?.requestedBy,
      correction?.requestedBy,
      employmentEvent?.createdBy,
      payrollAdjustment?.requestedBy,
    ],
    employeeIds: [
      leave?.employeeId,
      correction?.employeeId,
      employmentEvent?.employeeId,
      payrollAdjustment?.employeeId,
      developmentPlan?.employeeId,
    ],
  });
  const userLabel = (userId: string | null | undefined): string =>
    (userId ? directory.users.get(userId) : undefined) ?? "—";
  const employeeLabel = (
    employeeId: string | null | undefined,
    fallbackName?: string | null,
    fallbackCode?: string | null,
  ): string => {
    const resolved = employeeId
      ? directory.employees.get(employeeId)
      : undefined;
    if (resolved) return resolved;
    const name = fallbackName?.trim();
    const code = fallbackCode?.trim();
    if (name && code) return `${name} (${code})`;
    return name || code || "—";
  };
  const allText = tRoot as unknown as (key: string) => string;
  const timezone = resolveCompanyTimezone(
    timezoneContext,
    instance.companyId ?? null,
  );
  const localeId = locale === "id" ? "id-ID" : "en-US";
  const format = (value: string | null | undefined): string =>
    formatInstant(value, localeId, timezone);
  const formatDateOnly = (value: string | null | undefined): string =>
    formatDateOnlyValue(value, localeId);
  const pendingTasks = instance.tasks.filter(
    (task) => task.status === "PENDING",
  );
  const myPendingTasks = await listMyApprovals(actor, { status: "PENDING" });
  const actionableTaskIds = new Set(
    myPendingTasks
      .filter((task) => task.instance.id === instance.id)
      .map((task) => task.id),
  );
  const actorPendingTask = pendingTasks.find((task) =>
    actionableTaskIds.has(task.id),
  );
  const canDecideLeave =
    leave !== null &&
    instance.status === "IN_REVIEW" &&
    actorPendingTask !== undefined &&
    can(actor, "hris.leave.approve", { tenantId: actor.tenantId });
  const canDecideCorrection =
    correction !== null &&
    instance.status === "IN_REVIEW" &&
    actorPendingTask !== undefined &&
    can(actor, "hris.attendance.correction.approve", {
      tenantId: actor.tenantId,
    });
  const canDecideWorkflow =
    instance.status === "IN_REVIEW" &&
    actorPendingTask !== undefined &&
    instance.type !== "LEAVE_REQUEST" &&
    instance.type !== "ATTENDANCE_CORRECTION";
  const showDecision =
    canDecideLeave || canDecideCorrection || canDecideWorkflow;
  return (
    <div className="flex flex-col gap-6">
      <PageHeader
        title={t("title")}
        description={t("description")}
        actions={
          <Button
            asChild
            variant="outline"
            size="sm"
            className="h-11 w-full sm:h-8 sm:w-auto"
          >
            <Link href={"/approvals" as Route}>
              <ArrowLeftIcon aria-hidden="true" />
              {t("back")}
            </Link>
          </Button>
        }
      />
      <Card>
        <CardHeader>
          <CardTitle>{t("summaryTitle")}</CardTitle>
          <CardDescription>
            {t("workflowType")}:{" "}
            {instance.type === "LEAVE_REQUEST"
              ? tApprovals("types.LEAVE_REQUEST")
              : instance.type === "ATTENDANCE_CORRECTION"
                ? tApprovals("types.ATTENDANCE_CORRECTION")
                : instance.type === "EMPLOYMENT_EVENT"
                  ? tApprovals("types.EMPLOYMENT_EVENT")
                  : instance.type === "PAYROLL_ADJUSTMENT"
                    ? tApprovals("types.PAYROLL_ADJUSTMENT")
                    : instance.type === "DEVELOPMENT_PLAN"
                      ? tApprovals("types.DEVELOPMENT_PLAN")
                      : instance.type === "VACANCY_PUBLISH"
                        ? tApprovals("types.VACANCY_PUBLISH")
                        : instance.type === "ONBOARDING_WAIVER"
                          ? tApprovals("types.ONBOARDING_WAIVER")
                          : instance.type}
          </CardDescription>
        </CardHeader>
        <CardContent>
          <dl className="grid gap-3 text-sm sm:grid-cols-2">
            <div className="min-w-0">
              <dt className="text-muted-foreground">{t("status")}</dt>
              <dd className="break-words">
                <Badge variant="secondary">
                  {t(`workflowStatuses.${instance.status}` as never)}
                </Badge>
              </dd>
            </div>
            <div className="min-w-0">
              <dt className="text-muted-foreground">{t("currentStep")}</dt>
              <dd className="break-words">
                {(() => {
                  const stepKey = workflowStepTranslationKey(
                    instance.currentStep,
                  );
                  return stepKey
                    ? tApprovals(stepKey as never)
                    : (instance.currentStep ?? "—");
                })()}
              </dd>
            </div>
            <div className="min-w-0">
              <dt className="text-muted-foreground">{t("requestedBy")}</dt>
              <dd className="break-words">{userLabel(instance.requestedBy)}</dd>
            </div>
            <div className="min-w-0">
              <dt className="text-muted-foreground">{t("startedAt")}</dt>
              <dd className="break-words">
                {format(instance.startedAt.toISOString())}
              </dd>
            </div>
            <div className="min-w-0">
              <dt className="text-muted-foreground">{t("completedAt")}</dt>
              <dd className="break-words">
                {format(instance.completedAt?.toISOString() ?? null)}
              </dd>
            </div>
            <div className="min-w-0">
              <dt className="text-muted-foreground">{t("cancelledAt")}</dt>
              <dd className="break-words">
                {format(instance.cancelledAt?.toISOString() ?? null)}
              </dd>
            </div>
          </dl>
        </CardContent>
      </Card>
      <Card>
        <CardHeader>
          <CardTitle>{t("entityTitle")}</CardTitle>
        </CardHeader>
        <CardContent>
          {leave ? (
            <dl className="grid gap-3 text-sm sm:grid-cols-2">
              <div className="min-w-0">
                <dt className="text-muted-foreground">
                  {t("labels.employee")}
                </dt>
                <dd className="break-words">
                  {employeeLabel(leave.employeeId)}
                </dd>
              </div>
              <div className="min-w-0">
                <dt className="text-muted-foreground">
                  {t("labels.leaveType")}
                </dt>
                <dd className="break-words">{leave.leaveType.name}</dd>
              </div>
              <div className="min-w-0">
                <dt className="text-muted-foreground">{t("labels.dates")}</dt>
                <dd className="break-words">
                  {formatDateOnly(leave.startDate)} →{" "}
                  {formatDateOnly(leave.endDate)}
                </dd>
              </div>
              <div className="min-w-0">
                <dt className="text-muted-foreground">{t("labels.days")}</dt>
                <dd className="break-words">{leave.daysRequested}</dd>
              </div>
              <div className="min-w-0">
                <dt className="text-muted-foreground">{t("labels.status")}</dt>
                <dd className="break-words">
                  {isLeaveRequestStatus(leave.status)
                    ? tApprovals(`leaveStatuses.${leave.status}` as never)
                    : leave.status}
                </dd>
              </div>
              <div className="min-w-0">
                <dt className="text-muted-foreground">
                  {t("labels.requestedBy")}
                </dt>
                <dd className="break-words">{userLabel(leave.requestedBy)}</dd>
              </div>
              <div className="min-w-0 sm:col-span-2">
                <dt className="text-muted-foreground">{t("labels.reason")}</dt>
                <dd className="break-words">{leave.reason}</dd>
              </div>
            </dl>
          ) : correction ? (
            <dl className="grid gap-3 text-sm sm:grid-cols-2">
              <div className="min-w-0">
                <dt className="text-muted-foreground">
                  {t("labels.employee")}
                </dt>
                <dd className="break-words">
                  {employeeLabel(correction.employeeId)}
                </dd>
              </div>
              <div className="min-w-0">
                <dt className="text-muted-foreground">
                  {t("labels.workDate")}
                </dt>
                <dd className="break-words">
                  {formatDateOnly(correction.workDate)}
                </dd>
              </div>
              <div className="min-w-0">
                <dt className="text-muted-foreground">
                  {t("labels.correctionType")}
                </dt>
                <dd className="break-words">
                  {isCorrectionType(correction.correctionType)
                    ? tApprovals(
                        `correctionTypes.${correction.correctionType}` as never,
                      )
                    : correction.correctionType}
                </dd>
              </div>
              <div className="min-w-0">
                <dt className="text-muted-foreground">
                  {t("labels.proposedTime")}
                </dt>
                <dd className="break-words">
                  {format(correction.proposedTime)}
                </dd>
              </div>
              <div className="min-w-0">
                <dt className="text-muted-foreground">{t("labels.status")}</dt>
                <dd className="break-words">
                  {isCorrectionStatus(correction.status)
                    ? tApprovals(
                        `correctionStatuses.${correction.status}` as never,
                      )
                    : correction.status}
                </dd>
              </div>
              <div className="min-w-0">
                <dt className="text-muted-foreground">
                  {t("labels.requestedBy")}
                </dt>
                <dd className="break-words">
                  {userLabel(correction.requestedBy)}
                </dd>
              </div>
              <div className="min-w-0 sm:col-span-2">
                <dt className="text-muted-foreground">{t("labels.reason")}</dt>
                <dd className="break-words">{correction.reason}</dd>
              </div>
              <div className="min-w-0 sm:col-span-2">
                <dt className="text-muted-foreground">{t("labels.photo")}</dt>
                <dd className="break-words">
                  {correction.attachmentDocumentId ? (
                    <Button asChild variant="outline" size="sm">
                      <a
                        href={`/api/v1/attendance/corrections/${encodeURIComponent(correction.id)}/attachment`}
                        target="_blank"
                        rel="noreferrer"
                      >
                        {t("labels.viewPhoto")}
                      </a>
                    </Button>
                  ) : (
                    "—"
                  )}
                </dd>
              </div>
            </dl>
          ) : employmentEvent ? (
            <dl className="grid gap-3 text-sm sm:grid-cols-2">
              <div className="min-w-0">
                <dt className="text-muted-foreground">
                  {t("labels.employee")}
                </dt>
                <dd className="break-words">
                  {employeeLabel(
                    employmentEvent.employeeId,
                    employmentEvent.employeeName,
                    employmentEvent.employeeCode,
                  )}
                </dd>
              </div>
              <div className="min-w-0">
                <dt className="text-muted-foreground">
                  {t("labels.eventType")}
                </dt>
                <dd className="break-words">
                  {allText(
                    `people.detail.events.types.${employmentEvent.eventType}`,
                  )}
                </dd>
              </div>
              <div className="min-w-0">
                <dt className="text-muted-foreground">
                  {t("labels.effectiveDate")}
                </dt>
                <dd className="break-words">
                  {formatDateOnly(employmentEvent.effectiveDate)}
                </dd>
              </div>
              <div className="min-w-0">
                <dt className="text-muted-foreground">
                  {t("labels.targetStatus")}
                </dt>
                <dd className="break-words">
                  {employmentEvent.targetStatus
                    ? allText(`people.statuses.${employmentEvent.targetStatus}`)
                    : "—"}
                </dd>
              </div>
              <div className="min-w-0">
                <dt className="text-muted-foreground">{t("labels.status")}</dt>
                <dd className="break-words">
                  {allText(
                    `people.detail.events.statuses.${employmentEvent.status}`,
                  )}
                </dd>
              </div>
              <div className="min-w-0">
                <dt className="text-muted-foreground">
                  {t("labels.requestedBy")}
                </dt>
                <dd className="break-words">
                  {userLabel(employmentEvent.createdBy)}
                </dd>
              </div>
              <div className="min-w-0 sm:col-span-2">
                <dt className="text-muted-foreground">{t("labels.reason")}</dt>
                <dd className="break-words">{employmentEvent.reason}</dd>
              </div>
            </dl>
          ) : payrollAdjustment ? (
            <dl className="grid gap-3 text-sm sm:grid-cols-2">
              <div className="min-w-0">
                <dt className="text-muted-foreground">
                  {t("labels.employee")}
                </dt>
                <dd className="break-words">
                  {employeeLabel(
                    payrollAdjustment.employeeId,
                    payrollAdjustment.employeeName,
                    payrollAdjustment.employeeCode,
                  )}
                </dd>
              </div>
              <div className="min-w-0">
                <dt className="text-muted-foreground">
                  {t("labels.adjustmentType")}
                </dt>
                <dd className="break-words">
                  {allText(
                    `payroll.adjustmentTypes.${payrollAdjustment.adjustmentType}`,
                  )}
                </dd>
              </div>
              <div className="min-w-0">
                <dt className="text-muted-foreground">{t("labels.amount")}</dt>
                <dd className="break-words tabular-nums">
                  {payrollAdjustment.amount}
                </dd>
              </div>
              <div className="min-w-0">
                <dt className="text-muted-foreground">{t("labels.status")}</dt>
                <dd className="break-words">
                  {allText(`payroll.statuses.${payrollAdjustment.status}`)}
                </dd>
              </div>
              <div className="min-w-0 sm:col-span-2">
                <dt className="text-muted-foreground">{t("labels.reason")}</dt>
                <dd className="break-words">{payrollAdjustment.reason}</dd>
              </div>
            </dl>
          ) : developmentPlan ? (
            <dl className="grid gap-3 text-sm sm:grid-cols-2">
              <div className="min-w-0">
                <dt className="text-muted-foreground">
                  {t("labels.employee")}
                </dt>
                <dd className="break-words">
                  {employeeLabel(
                    developmentPlan.employeeId,
                    developmentPlan.employeeName,
                    developmentPlan.employeeCode,
                  )}
                </dd>
              </div>
              <div className="min-w-0">
                <dt className="text-muted-foreground">{t("labels.status")}</dt>
                <dd className="break-words">
                  {allText(
                    `performance.enums.planStatus.${developmentPlan.status}`,
                  )}
                </dd>
              </div>
              {developmentPlan.cycleName ? (
                <div className="min-w-0">
                  <dt className="text-muted-foreground">{t("labels.cycle")}</dt>
                  <dd className="break-words">{developmentPlan.cycleName}</dd>
                </div>
              ) : null}
              <div className="min-w-0 sm:col-span-2">
                <dt className="text-muted-foreground">
                  {t("labels.planItems")}
                </dt>
                <dd className="flex flex-col gap-1 break-words">
                  {developmentPlan.items.length === 0 ? (
                    <span>—</span>
                  ) : (
                    developmentPlan.items.map((planItem, index) => (
                      <span key={`${developmentPlan.planId}-item-${index}`}>
                        {[planItem.action, planItem.type, planItem.targetDate]
                          .filter(Boolean)
                          .join(" · ")}
                      </span>
                    ))
                  )}
                </dd>
              </div>
            </dl>
          ) : (
            <p className="text-sm text-muted-foreground">
              {t("entityUnavailable")}
            </p>
          )}
        </CardContent>
      </Card>
      {showDecision ? (
        canDecideLeave || canDecideCorrection ? (
          <ApprovalDecisionForm
            kind={canDecideLeave ? "leave" : "correction"}
            entityId={instance.entityId}
          />
        ) : actorPendingTask ? (
          <ApprovalDecisionForm
            kind="workflow"
            instanceId={instance.id}
            taskId={actorPendingTask.id}
            entityId={instance.entityId}
          />
        ) : null
      ) : instance.status === "IN_REVIEW" ? (
        <p className="text-sm text-muted-foreground">{t("noDecision")}</p>
      ) : null}
      <Card>
        <CardHeader>
          <CardTitle>{t("timelineTitle")}</CardTitle>
        </CardHeader>
        <CardContent className="flex flex-col gap-5">
          {instance.tasks.length === 0 && instance.actions.length === 0 ? (
            <p className="text-sm text-muted-foreground">{t("noTimeline")}</p>
          ) : (
            <>
              {instance.tasks.length > 0 ? (
                <div className="flex flex-col gap-2">
                  <h2 className="text-sm font-medium">{t("tasksTitle")}</h2>
                  <ul className="flex flex-col divide-y divide-border rounded-lg border border-border">
                    {instance.tasks.map((task) => (
                      <li
                        key={task.id}
                        className="flex flex-col gap-1 p-3 text-sm sm:flex-row sm:items-center sm:justify-between"
                      >
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="font-medium">
                            {(() => {
                              const stepKey = workflowStepTranslationKey(
                                task.stepKey,
                              );
                              return stepKey
                                ? tApprovals(stepKey as never)
                                : task.stepKey;
                            })()}
                          </span>
                          <Badge variant="secondary">
                            {(() => {
                              const statusKey =
                                approvalTaskStatusTranslationKey(task.status);
                              return statusKey
                                ? tApprovals(statusKey as never)
                                : task.status;
                            })()}
                          </Badge>
                        </div>
                        <span className="break-words text-muted-foreground">
                          {t("taskAssignee")}: {userLabel(task.assigneeUserId)}{" "}
                          · {t("taskDueAt")}:{" "}
                          {format(task.dueAt?.toISOString() ?? null)}
                        </span>
                      </li>
                    ))}
                  </ul>
                </div>
              ) : null}
              {instance.actions.length > 0 ? (
                <div className="flex flex-col gap-2">
                  <h2 className="text-sm font-medium">{t("actionsTitle")}</h2>
                  <ul className="flex flex-col divide-y divide-border rounded-lg border border-border">
                    {instance.actions.map((action) => (
                      <li
                        key={action.id}
                        className="flex flex-col gap-1 p-3 text-sm"
                      >
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="font-medium">
                            {(() => {
                              const actionKey = approvalActionTranslationKey(
                                action.action,
                              );
                              return actionKey
                                ? tApprovals(actionKey as never)
                                : action.action;
                            })()}
                          </span>
                          <span className="text-muted-foreground">
                            {userLabel(action.actorUserId)}
                          </span>
                          <span className="text-xs text-muted-foreground">
                            {format(action.createdAt.toISOString())}
                          </span>
                        </div>
                        {action.comment ? (
                          <p className="break-words text-muted-foreground">
                            {action.comment}
                          </p>
                        ) : null}
                      </li>
                    ))}
                  </ul>
                </div>
              ) : null}
            </>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
