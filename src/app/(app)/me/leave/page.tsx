import Link from "next/link";
import type { Route } from "next";
import { redirect } from "next/navigation";
import { getLocale, getTranslations } from "next-intl/server";
import { CalendarPlus01Icon, Wallet01Icon } from "@x1nx3r/altics-react-icons";
import { PageHeader } from "@/components/common/page-header";
import { LeaveCancelButton } from "@/components/attendance/leave-cancel-button";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Empty,
  EmptyDescription,
  EmptyHeader,
  EmptyTitle,
} from "@/components/ui/empty";
import {
  getApprovalDisplayDirectory,
  getOwnAttendanceContext,
  getTenantTimezoneContext,
  listOwnLeaveRequests,
  loadApprovalEntityDetail,
  resolveCompanyTimezone,
} from "@/components/attendance/queries";
import {
  isLeaveRequestStatus,
  workflowStepTranslationKey,
} from "@/components/attendance/helpers";
import { requireActor } from "@/lib/identity/actor";
import { can } from "@/lib/identity/authorize";
import { listMyApprovals } from "@/lib/workflow";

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

export default async function MyLeavePage() {
  const actor = await requireActor();
  if (!can(actor, "hris.leave.read")) {
    redirect("/403");
  }
  const [t, context, locale] = await Promise.all([
    getTranslations("me.leave"),
    getOwnAttendanceContext(actor),
    getLocale(),
  ]);
  const [tForm, tApprovals, requests] = await Promise.all([
    getTranslations("me.leave.form"),
    getTranslations("approvals"),
    listOwnLeaveRequests(actor, 50),
  ]);
  const localeId = locale === "id" ? "id-ID" : "en-US";
  const canRequest = can(actor, "hris.leave.request");
  const canManageTypes = can(actor, "hris.leave.policy.manage");
  const canApproveLeave = can(actor, "hris.leave.approve");
  const canCancel = canRequest || can(actor, "hris.leave.override");
  const pendingLeaveTasks = canApproveLeave
    ? (await listMyApprovals(actor, { status: "PENDING" })).filter(
        (task) => task.instance.type === "LEAVE_REQUEST",
      )
    : [];
  const pendingLeaveEntries = await Promise.all(
    pendingLeaveTasks.map(async (task) => {
      const detail = await loadApprovalEntityDetail(actor, {
        instanceId: task.instance.id,
        type: task.instance.type,
        entityId: task.instance.entityId,
      });
      return { task, detail };
    }),
  );
  const directory = await getApprovalDisplayDirectory(actor, {
    userIds: [
      ...pendingLeaveEntries.flatMap(({ detail }) => [
        detail.leave?.requestedBy,
      ]),
      ...requests.flatMap((request) =>
        (request.workflow?.actions ?? []).map((action) => action.actorUserId),
      ),
    ],
    employeeIds: pendingLeaveEntries.flatMap(({ detail }) => [
      detail.leave?.employeeId,
    ]),
  });
  const timezoneContext = await getTenantTimezoneContext(actor);
  const pendingLeaveApprovals = pendingLeaveEntries
    .map(({ task, detail }) => {
      const leave = detail.leave;
      if (!leave) return null;
      const employeeLabel = directory.employees.get(leave.employeeId) ?? "—";
      const timezone = resolveCompanyTimezone(
        timezoneContext,
        task.instance.companyId ?? null,
      );
      return {
        taskId: task.id,
        instanceId: task.instance.id,
        leave,
        employeeLabel,
        timezone,
      };
    })
    .filter((entry): entry is NonNullable<typeof entry> => entry !== null);
  if (!context) {
    return (
      <div className="flex flex-col gap-6">
        <PageHeader title={t("title")} description={t("description")} />
        <Empty className="border border-dashed">
          <EmptyHeader>
            <EmptyTitle>{t("noEmployeeTitle")}</EmptyTitle>
            <EmptyDescription>{t("noEmployeeHelper")}</EmptyDescription>
          </EmptyHeader>
        </Empty>
      </div>
    );
  }
  return (
    <div className="flex flex-1 flex-col gap-4 max-md:pb-20 md:gap-6">
      <PageHeader
        title={t("title")}
        description={t("description")}
        hideIntroOnMobile
        actions={
          canManageTypes ? (
            <Button asChild variant="outline" size="sm">
              <Link href={"/leave/types" as Route}>{tForm("manageTypes")}</Link>
            </Button>
          ) : null
        }
      />
      {canApproveLeave ? (
        <section className="flex flex-col gap-3">
          <div className="flex flex-col gap-1">
            <h2 className="text-xl font-medium tracking-tight">
              {t("approvalSectionTitle")}
            </h2>
            <p className="text-sm text-muted-foreground max-md:hidden">
              {t("approvalSectionDescription")}
            </p>
          </div>
          {pendingLeaveApprovals.length === 0 ? (
            <Empty className="border border-dashed">
              <EmptyHeader>
                <EmptyTitle>{t("approvalEmpty")}</EmptyTitle>
              </EmptyHeader>
            </Empty>
          ) : (
            <ul className="flex flex-col divide-y divide-border overflow-hidden rounded-2xl border border-border bg-card shadow-sm">
              {pendingLeaveApprovals.map((entry) => (
                <li
                  key={entry.taskId}
                  className="flex flex-col gap-3 p-4 text-sm sm:flex-row sm:items-start sm:justify-between"
                >
                  <div className="flex min-w-0 flex-1 flex-col gap-1.5">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="font-medium">{entry.employeeLabel}</span>
                      <Badge variant="secondary">
                        {entry.leave.leaveType.name}
                      </Badge>
                    </div>
                    <p className="text-muted-foreground tabular-nums">
                      {formatDateOnly(entry.leave.startDate, localeId)} →{" "}
                      {formatDateOnly(entry.leave.endDate, localeId)} ·{" "}
                      {t("daysValue", {
                        count: entry.leave.daysRequested,
                      })}
                    </p>
                    <p className="max-w-xl break-words text-muted-foreground">
                      {entry.leave.reason}
                    </p>
                  </div>
                  <Button asChild size="sm" className="shrink-0">
                    <Link href={`/approvals/${entry.instanceId}` as Route}>
                      {t("approvalReview")}
                    </Link>
                  </Button>
                </li>
              ))}
            </ul>
          )}
        </section>
      ) : null}
      <section className="flex flex-1 flex-col gap-3">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="flex flex-col gap-1">
            <h2 className="text-xl font-medium tracking-tight">
              {t("requestsTitle")}
            </h2>
            <p className="text-sm text-muted-foreground max-md:hidden">
              {t("requestsDescription")}
            </p>
          </div>
          <div className="flex items-center gap-2">
            <Button
              asChild
              variant="outline"
              size="sm"
              className="min-h-11 gap-1.5 sm:min-h-0"
            >
              <Link href={"/me/leave/balances" as Route}>
                <Wallet01Icon />
                {t("quotaTitle")}
              </Link>
            </Button>
            {canRequest ? (
              <Button
                asChild
                size="sm"
                className="hidden min-h-11 gap-1.5 sm:inline-flex sm:min-h-0"
              >
                <Link href={"/me/leave/new" as Route}>
                  <CalendarPlus01Icon />
                  {t("newRequest")}
                </Link>
              </Button>
            ) : null}
          </div>
        </div>
        {requests.length === 0 ? (
          <Empty className="border border-dashed">
            <EmptyHeader>
              <EmptyTitle>{t("requestsEmpty")}</EmptyTitle>
              <EmptyDescription>{t("requestsHelper")}</EmptyDescription>
            </EmptyHeader>
          </Empty>
        ) : (
          <ul className="flex flex-col divide-y divide-border overflow-hidden rounded-2xl border border-border bg-card shadow-sm">
            {requests.map((request) => {
              const statusLabel = isLeaveRequestStatus(request.status)
                ? t(`statuses.${request.status}`)
                : request.status;
              const cancellable =
                canCancel &&
                request.status !== "CANCELLED" &&
                request.status !== "REJECTED";
              const requiresReason =
                request.status === "APPROVED" || request.status === "COMPLETED";
              return (
                <li
                  key={request.id}
                  className="flex flex-col gap-3 p-4 text-sm sm:flex-row sm:items-start sm:justify-between"
                >
                  <div className="flex min-w-0 flex-1 flex-col gap-1.5">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="font-medium">
                        {request.leaveType.name}
                      </span>
                      <Badge variant="secondary">{statusLabel}</Badge>
                    </div>
                    <p className="text-muted-foreground tabular-nums">
                      {formatDateOnly(request.startDate, localeId)} →{" "}
                      {formatDateOnly(request.endDate, localeId)} ·{" "}
                      {t("daysValue", { count: request.daysRequested })}
                    </p>
                    {request.workflow?.status === "IN_REVIEW" ? (
                      <p className="text-xs text-muted-foreground">
                        {(() => {
                          const stepKey = workflowStepTranslationKey(
                            request.workflow.currentStep,
                          );
                          return stepKey
                            ? t("approvalProgress", {
                                step: tApprovals(stepKey as never),
                              })
                            : t("approvalProgressPending");
                        })()}
                      </p>
                    ) : null}
                    {request.workflow && request.workflow.actions.length > 0 ? (
                      <ul className="flex flex-wrap gap-x-3 gap-y-1 text-xs text-muted-foreground">
                        {request.workflow.actions.map((action, index) => (
                          <li
                            key={`${action.createdAt}-${action.action}-${index}`}
                          >
                            {(tApprovals as unknown as (key: string) => string)(
                              `workflowActions.${action.action}`,
                            ) || action.action}{" "}
                            · {directory.users.get(action.actorUserId) ?? "—"} ·{" "}
                            {new Intl.DateTimeFormat(localeId, {
                              dateStyle: "medium",
                              timeStyle: "short",
                              timeZone: context.timezone,
                            }).format(new Date(action.createdAt))}
                          </li>
                        ))}
                      </ul>
                    ) : null}
                    <p className="max-w-xl break-words text-muted-foreground">
                      {request.reason}
                    </p>
                  </div>
                  {cancellable ? (
                    <LeaveCancelButton
                      requestId={request.id}
                      requiresReason={requiresReason}
                    />
                  ) : null}
                </li>
              );
            })}
          </ul>
        )}
      </section>
      {canRequest ? (
        <>
          <div
            aria-hidden="true"
            className="pointer-events-none fixed inset-x-0 bottom-[calc(env(safe-area-inset-bottom)+3.5625rem)] z-10 h-24 bg-gradient-to-t from-background via-background/90 to-transparent md:hidden"
          />
          <div className="fixed inset-x-0 bottom-[calc(env(safe-area-inset-bottom)+4.1875rem)] z-20 px-4 md:hidden">
            <Button
              asChild
              className="h-14 w-full rounded-2xl text-[15px] font-semibold shadow-lg"
            >
              <Link href={"/me/leave/new" as Route}>
                <CalendarPlus01Icon />
                {t("newRequest")}
              </Link>
            </Button>
          </div>
        </>
      ) : null}
    </div>
  );
}
