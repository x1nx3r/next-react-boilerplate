import Link from "next/link";
import type { Route } from "next";
import { getTranslations } from "next-intl/server";
import {
  AlertCircleIcon,
  CalendarIcon,
  CalendarPlus01Icon,
} from "@x1nx3r/altics-react-icons";
import { PageHeader } from "@/components/common/page-header";
import { AttendanceMobileHero } from "@/components/attendance/attendance-mobile-hero";
import { NonWorkingDayCard } from "@/components/attendance/non-working-day-card";
import { PunchCard } from "@/components/attendance/punch-card";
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
  getOwnPunchState,
  getOwnTodayAttendanceDay,
  getOwnTodayWorkDayStatus,
  listOwnLeaveBalances,
} from "@/components/attendance/queries";
import { requireActor } from "@/lib/identity/actor";
import { can } from "@/lib/identity/authorize";
import { dailyQuoteForDate } from "@/lib/fortune/daily";
import { getConfig } from "@/lib/platform/config";

export default async function MyAttendancePage() {
  const actor = await requireActor();
  const [t, context] = await Promise.all([
    getTranslations("me.attendance"),
    getOwnAttendanceContext(actor),
  ]);
  if (!context) {
    return (
      <div className="flex flex-col gap-6">
        <PageHeader
          title={t("title")}
          description={t("description")}
          hideIntroOnMobile
        />
        <Empty className="border border-dashed">
          <EmptyHeader>
            <EmptyTitle>{t("noEmployeeTitle")}</EmptyTitle>
            <EmptyDescription>{t("noEmployeeHelper")}</EmptyDescription>
          </EmptyHeader>
        </Empty>
      </div>
    );
  }
  const canReadHistory = can(actor, "hris.attendance.read");
  const canReadLeave = can(actor, "hris.leave.read");
  const [
    todayDay,
    balances,
    punchState,
    photoRequired,
    wfhEnabled,
    workDayStatus,
  ] = await Promise.all([
    getOwnTodayAttendanceDay(actor, context),
    canReadLeave ? listOwnLeaveBalances(actor) : Promise.resolve([]),
    getOwnPunchState(actor, context),
    getConfig<boolean>(
      actor.tenantId,
      context.companyId,
      "ATTENDANCE",
      "photo_required",
    ),
    getConfig<boolean>(
      actor.tenantId,
      context.companyId,
      "ATTENDANCE",
      "wfh_enabled",
    ),
    getOwnTodayWorkDayStatus(actor, context),
  ]);
  const canRequestLeave = can(actor, "hris.leave.request");
  const quote = dailyQuoteForDate(context.today, actor.userId);
  return (
    <div className="relative isolate flex flex-1 flex-col md:gap-6">
      <div
        aria-hidden="true"
        className="pointer-events-none absolute -inset-x-4 -top-4 -bottom-[calc(env(safe-area-inset-bottom)+5.5rem)] -z-10 md:hidden"
        style={{
          backgroundColor: "var(--background)",
          backgroundImage:
            "radial-gradient(90% 70% at 100% 100%, color-mix(in oklab, var(--primary) 20%, transparent) 0%, transparent 68%)",
        }}
      />
      <PageHeader
        title={t("title")}
        description={t("description")}
        hideIntroOnMobile
      />
      <div className="flex flex-col max-md:my-auto md:contents">
        <AttendanceMobileHero
          today={context.today}
          timezone={context.timezone}
          initialNow={new Date().toISOString()}
          quote={quote}
        />
        <div className="flex flex-col max-md:mt-[clamp(2rem,8dvh,5rem)]">
          {workDayStatus && !workDayStatus.isWorkingDay ? (
            <NonWorkingDayCard today={context.today} workDay={workDayStatus} />
          ) : (
            <PunchCard
              today={context.today}
              timezone={context.timezone}
              day={todayDay}
              openCheckIn={punchState.openCheckIn}
              fallbackClockInAt={punchState.clockInAt}
              fallbackClockOutAt={punchState.clockOutAt}
              photoRequired={photoRequired ?? true}
              wfhEnabled={wfhEnabled ?? true}
            />
          )}
          <div className="mt-3 grid grid-cols-2 gap-3 md:hidden">
            {canReadHistory ? (
              <Button
                asChild
                variant="outline"
                className="h-12 rounded-2xl text-[13px] font-semibold"
              >
                <Link href={"/me/attendance/history" as Route}>
                  <CalendarIcon />
                  {t("historyAction")}
                </Link>
              </Button>
            ) : null}
            <Button
              asChild
              variant="outline"
              className="h-12 rounded-2xl text-[13px] font-semibold"
            >
              <Link href={"/me/attendance/corrections" as Route}>
                <AlertCircleIcon />
                {t("correctionsAction")}
              </Link>
            </Button>
          </div>
        </div>
      </div>
      <section className="hidden flex-col gap-3 md:flex">
        <h2 className="text-xl font-medium tracking-tight">
          {t("quickActionsTitle")}
        </h2>
        <div className="grid gap-2 sm:flex sm:flex-wrap">
          {canReadHistory ? (
            <Button
              asChild
              variant="outline"
              className="min-h-11 w-full sm:min-h-0 sm:w-auto"
            >
              <Link href={"/me/attendance/history" as Route}>
                <CalendarIcon />
                {t("historyTitle")}
              </Link>
            </Button>
          ) : null}
          <Button
            asChild
            variant="outline"
            className="min-h-11 w-full sm:min-h-0 sm:w-auto"
          >
            <Link href={"/me/attendance/corrections" as Route}>
              <AlertCircleIcon />
              {t("requestCorrection")}
            </Link>
          </Button>
          {canReadLeave ? (
            <Button asChild className="min-h-11 w-full sm:min-h-0 sm:w-auto">
              <Link href={"/me/leave" as Route}>
                <CalendarPlus01Icon />
                {t("requestLeave")}
              </Link>
            </Button>
          ) : null}
        </div>
      </section>
      {canReadLeave ? (
        <section className="hidden flex-col gap-3 md:flex">
          <div className="flex flex-wrap items-end justify-between gap-2">
            <div className="flex flex-col gap-1">
              <h2 className="text-xl font-medium tracking-tight">
                {t("quotaTitle")}
              </h2>
              <p className="text-sm text-muted-foreground">
                {t("quotaDescription")}
              </p>
            </div>
            <div className="flex w-full flex-col gap-2 sm:w-auto sm:flex-row sm:flex-wrap">
              <Button
                asChild
                variant="outline"
                size="sm"
                className="min-h-11 w-full sm:min-h-0 sm:w-auto"
              >
                <Link href={"/me/attendance/corrections" as Route}>
                  {t("openCorrections")}
                </Link>
              </Button>
              {canRequestLeave ? (
                <Button
                  asChild
                  size="sm"
                  className="min-h-11 w-full sm:min-h-0 sm:w-auto"
                >
                  <Link href={"/me/leave" as Route}>{t("openLeave")}</Link>
                </Button>
              ) : null}
            </div>
          </div>
          {balances.length === 0 ? (
            <Empty className="border border-dashed">
              <EmptyHeader>
                <EmptyTitle>{t("quotaEmpty")}</EmptyTitle>
              </EmptyHeader>
              {canReadLeave ? (
                <EmptyContent>
                  <Button
                    asChild
                    variant="outline"
                    size="sm"
                    className="min-h-11 w-full sm:min-h-0 sm:w-auto"
                  >
                    <Link href={"/me/leave" as Route}>{t("openLeave")}</Link>
                  </Button>
                </EmptyContent>
              ) : null}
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
                        {t("quotaAvailable")}
                      </span>
                      <span className="text-2xl font-semibold tabular-nums">
                        {balance.available}
                      </span>
                    </div>
                    <dl className="grid grid-cols-2 gap-x-4 gap-y-1 text-xs text-muted-foreground">
                      <div className="flex justify-between gap-2">
                        <dt>{t("quotaEntitlement")}</dt>
                        <dd className="text-foreground tabular-nums">
                          {balance.entitlement}
                        </dd>
                      </div>
                      <div className="flex justify-between gap-2">
                        <dt>{t("quotaUsed")}</dt>
                        <dd className="text-foreground tabular-nums">
                          {balance.used}
                        </dd>
                      </div>
                      <div className="flex justify-between gap-2">
                        <dt>{t("quotaPending")}</dt>
                        <dd className="text-foreground tabular-nums">
                          {balance.pending}
                        </dd>
                      </div>
                    </dl>
                  </CardContent>
                </Card>
              ))}
            </div>
          )}
        </section>
      ) : null}
    </div>
  );
}
