import Link from "next/link";
import type { Route } from "next";
import { getLocale, getTranslations } from "next-intl/server";
import {
  AlarmClockCheckIcon,
  AlertCircleIcon,
  CalendarPlus01Icon,
} from "@x1nx3r/altics-react-icons";
import { PageHeader } from "@/components/common/page-header";
import { PunchCard } from "@/components/attendance/punch-card";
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
  getOwnPunchState,
  getOwnTodayAttendanceDay,
  listOwnAttendanceDays,
  listOwnLeaveBalances,
} from "@/components/attendance/queries";
import { requireActor } from "@/lib/identity/actor";
import { can } from "@/lib/identity/authorize";
import { getConfig } from "@/lib/platform/config";

export default async function MyAttendancePage() {
  const actor = await requireActor();
  const [t, locale, context] = await Promise.all([
    getTranslations("me.attendance"),
    getLocale(),
    getOwnAttendanceContext(actor),
  ]);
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
  const canReadHistory = can(actor, "hris.attendance.read");
  const canReadLeave = can(actor, "hris.leave.read");
  const [days, todayDay, balances, punchState, photoRequired, wfhEnabled] =
    await Promise.all([
      canReadHistory ? listOwnAttendanceDays(actor, 30) : Promise.resolve([]),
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
    ]);
  const timeFormatter = new Intl.DateTimeFormat(
    locale === "id" ? "id-ID" : "en-US",
    { hour: "2-digit", minute: "2-digit", timeZone: context.timezone },
  );
  const formatInstant = (value: string | null): string => {
    if (!value) return "—";
    const parsed = new Date(value);
    if (Number.isNaN(parsed.getTime())) return "—";
    return timeFormatter.format(parsed);
  };
  const canRequestLeave = can(actor, "hris.leave.request");
  return (
    <div className="flex flex-col gap-6">
      <PageHeader title={t("title")} description={t("description")} />
      <PunchCard
        today={context.today}
        timezone={context.timezone}
        day={todayDay}
        openCheckIn={punchState.openCheckIn}
        fallbackClockInAt={punchState.clockInAt}
        fallbackClockOutAt={punchState.clockOutAt}
        hasTodayEvents={punchState.hasTodayEvents}
        photoRequired={photoRequired ?? true}
        wfhEnabled={wfhEnabled ?? true}
      />
      <section className="flex flex-col gap-3">
        <h2 className="text-xl font-medium tracking-tight">
          {t("quickActionsTitle")}
        </h2>
        <div className="grid gap-2 sm:flex sm:flex-wrap">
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
      {canReadHistory ? (
        <section className="flex flex-col gap-3">
          <div className="flex flex-wrap items-end justify-between gap-2">
            <div className="flex flex-col gap-1">
              <h2 className="text-xl font-medium tracking-tight">
                {t("historyTitle")}
              </h2>
              <p className="text-sm text-muted-foreground">
                {t("historyDescription")}
              </p>
            </div>
          </div>
          {days.length === 0 ? (
            <Empty className="border border-dashed">
              <EmptyHeader>
                <EmptyTitle>{t("historyEmpty")}</EmptyTitle>
                <EmptyDescription>{t("historyHelper")}</EmptyDescription>
              </EmptyHeader>
            </Empty>
          ) : (
            <ul className="flex flex-col divide-y divide-border overflow-hidden rounded-lg border border-border">
              {days.map((day) => (
                <li
                  key={day.id}
                  className="flex flex-col gap-3 p-3 text-sm sm:flex-row sm:items-center sm:justify-between"
                >
                  <div className="flex items-center justify-between gap-2 sm:justify-start">
                    <div className="flex items-center gap-2">
                      <AlarmClockCheckIcon
                        aria-hidden="true"
                        className="size-4 text-muted-foreground"
                      />
                      <span className="font-medium">{day.workDate}</span>
                    </div>
                    <Badge variant="secondary">
                      {t(`statuses.${day.dayStatus}`)}
                    </Badge>
                  </div>
                  <dl className="grid grid-cols-3 gap-2 rounded-md bg-muted/30 p-2 text-xs sm:flex sm:items-center sm:gap-4 sm:bg-transparent sm:p-0 sm:text-sm">
                    <div className="flex flex-col gap-0.5 sm:flex-row sm:gap-1">
                      <dt className="text-muted-foreground">{t("clockIn")}</dt>
                      <dd className="font-medium tabular-nums sm:font-normal">
                        {formatInstant(day.clockInAt)}
                      </dd>
                    </div>
                    <div className="flex flex-col gap-0.5 sm:flex-row sm:gap-1">
                      <dt className="text-muted-foreground">{t("clockOut")}</dt>
                      <dd className="font-medium tabular-nums sm:font-normal">
                        {formatInstant(day.clockOutAt)}
                      </dd>
                    </div>
                    <div className="flex flex-col gap-0.5 sm:flex-row sm:gap-1">
                      <dt className="text-muted-foreground">{t("worked")}</dt>
                      <dd className="font-medium tabular-nums sm:font-normal">
                        {t("minutes", { count: day.workedMinutes })}
                      </dd>
                    </div>
                  </dl>
                </li>
              ))}
            </ul>
          )}
        </section>
      ) : null}
      {canReadLeave ? (
        <section className="flex flex-col gap-3">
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
