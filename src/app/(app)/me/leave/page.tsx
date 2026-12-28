import Link from "next/link";
import type { Route } from "next";
import { redirect } from "next/navigation";
import { getTranslations } from "next-intl/server";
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
  getOwnAttendanceContext,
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
  const requests = await listOwnLeaveRequests(actor, 50);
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
    <div className="flex flex-1 flex-col gap-4 max-md:pb-20 md:gap-6">
      <PageHeader
        title={t("title")}
        description={t("description")}
        hideIntroOnMobile
      />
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
