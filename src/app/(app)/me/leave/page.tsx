import Link from "next/link";
import type { Route } from "next";
import { redirect } from "next/navigation";
import { getTranslations } from "next-intl/server";
import { CalendarPlus01Icon } from "@x1nx3r/altics-react-icons";
import { PageHeader } from "@/components/common/page-header";
import { LeaveCancelButton } from "@/components/attendance/leave-cancel-button";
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
  EmptyContent,
  EmptyDescription,
  EmptyHeader,
  EmptyTitle,
} from "@/components/ui/empty";
import {
  getOwnAttendanceContext,
  listOwnLeaveBalances,
  listOwnLeaveRequests,
} from "@/components/attendance/queries";
import { isLeaveRequestStatus } from "@/components/attendance/helpers";
import { requireActor } from "@/lib/identity/actor";
import { can } from "@/lib/identity/authorize";

export default async function MyLeavePage() {
  const actor = await requireActor();
  if (!can(actor, "hris.leave.read")) {
    redirect("/403");
  }
  const [t, context] = await Promise.all([
    getTranslations("me.leave"),
    getOwnAttendanceContext(actor),
  ]);
  const [balances, requests] = await Promise.all([
    listOwnLeaveBalances(actor),
    listOwnLeaveRequests(actor, 50),
  ]);
  const canRequest = can(actor, "hris.leave.request");
  const canCancel = canRequest || can(actor, "hris.leave.override");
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
    <div className="flex flex-col gap-6">
      <PageHeader
        title={t("title")}
        description={t("description")}
        hideIntroOnMobile
        actions={
          canRequest ? (
            <Button asChild className="min-h-11 w-full sm:min-h-0 sm:w-auto">
              <Link href={"/me/leave/new" as Route}>
                <CalendarPlus01Icon />
                {t("newRequest")}
              </Link>
            </Button>
          ) : null
        }
      />
      <section className="flex flex-col gap-3">
        <div className="flex flex-col gap-1">
          <h2 className="text-xl font-medium tracking-tight">
            {t("quotaTitle")}
          </h2>
          <p className="text-sm text-muted-foreground">
            {t("quotaDescription")}
          </p>
        </div>
        {balances.length === 0 ? (
          <Empty className="border border-dashed">
            <EmptyHeader>
              <EmptyTitle>{t("quotaEmpty")}</EmptyTitle>
            </EmptyHeader>
          </Empty>
        ) : (
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
            {balances.map((balance) => (
              <Card key={balance.id} size="sm">
                <CardHeader>
                  <CardTitle className="text-base">
                    {balance.leaveType.name}
                  </CardTitle>
                  <CardDescription>
                    {t("period", { year: balance.periodYear })}
                  </CardDescription>
                </CardHeader>
                <CardContent className="flex flex-col gap-3 text-sm">
                  <div className="flex items-baseline justify-between gap-2">
                    <span className="text-muted-foreground">
                      {t("available")}
                    </span>
                    <span className="text-3xl font-semibold tabular-nums">
                      {balance.available}
                    </span>
                  </div>
                  <dl className="grid grid-cols-2 gap-x-4 gap-y-1.5 text-xs text-muted-foreground">
                    <div className="flex justify-between gap-2">
                      <dt>{t("entitlement")}</dt>
                      <dd className="text-foreground tabular-nums">
                        {balance.entitlement}
                      </dd>
                    </div>
                    <div className="flex justify-between gap-2">
                      <dt>{t("used")}</dt>
                      <dd className="text-foreground tabular-nums">
                        {balance.used}
                      </dd>
                    </div>
                    <div className="flex justify-between gap-2">
                      <dt>{t("pending")}</dt>
                      <dd className="text-foreground tabular-nums">
                        {balance.pending}
                      </dd>
                    </div>
                    {balance.carriedForward > 0 ? (
                      <div className="flex justify-between gap-2">
                        <dt>{t("carriedForward")}</dt>
                        <dd className="text-foreground tabular-nums">
                          {balance.carriedForward}
                        </dd>
                      </div>
                    ) : null}
                    {balance.expiring > 0 ? (
                      <div className="flex justify-between gap-2">
                        <dt>{t("expiring")}</dt>
                        <dd className="text-foreground tabular-nums">
                          {balance.expiring}
                        </dd>
                      </div>
                    ) : null}
                  </dl>
                </CardContent>
              </Card>
            ))}
          </div>
        )}
      </section>
      <section className="flex flex-col gap-3">
        <div className="flex flex-col gap-1">
          <h2 className="text-xl font-medium tracking-tight">
            {t("requestsTitle")}
          </h2>
          <p className="text-sm text-muted-foreground">
            {t("requestsDescription")}
          </p>
        </div>
        {requests.length === 0 ? (
          <Empty className="border border-dashed">
            <EmptyHeader>
              <EmptyTitle>{t("requestsEmpty")}</EmptyTitle>
              <EmptyDescription>{t("requestsHelper")}</EmptyDescription>
            </EmptyHeader>
            {canRequest ? (
              <EmptyContent>
                <Button
                  asChild
                  variant="outline"
                  size="sm"
                  className="min-h-11 w-full sm:min-h-0 sm:w-auto"
                >
                  <Link href={"/me/leave/new" as Route}>{t("newRequest")}</Link>
                </Button>
              </EmptyContent>
            ) : null}
          </Empty>
        ) : (
          <ul className="flex flex-col divide-y divide-border overflow-hidden rounded-lg border border-border">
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
                      {request.startDate} → {request.endDate} ·{" "}
                      {t("daysValue", { count: request.daysRequested })}
                    </p>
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
    </div>
  );
}
