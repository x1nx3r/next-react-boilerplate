import Link from "next/link";
import type { Route } from "next";
import { redirect } from "next/navigation";
import { getTranslations } from "next-intl/server";
import { ArrowLeftIcon } from "@x1nx3r/altics-react-icons";
import { PageHeader } from "@/components/common/page-header";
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
  getOwnAttendanceContext,
  listOwnLeaveBalances,
} from "@/components/attendance/queries";
import { requireActor } from "@/lib/identity/actor";
import { can } from "@/lib/identity/authorize";

export default async function MyLeaveBalancesPage() {
  const actor = await requireActor();
  if (!can(actor, "hris.leave.read")) {
    redirect("/403");
  }
  const [t, tForm, context] = await Promise.all([
    getTranslations("me.leave"),
    getTranslations("me.leave.form"),
    getOwnAttendanceContext(actor),
  ]);
  const balances = context ? await listOwnLeaveBalances(actor) : [];
  return (
    <div className="flex flex-col gap-6">
      <PageHeader
        title={t("quotaTitle")}
        description={t("quotaDescription")}
        actions={
          <Button
            asChild
            variant="outline"
            className="min-h-11 w-full sm:min-h-0 sm:w-auto"
          >
            <Link href={"/me/leave" as Route}>
              <ArrowLeftIcon />
              {tForm("back")}
            </Link>
          </Button>
        }
      />
      {!context ? (
        <Empty className="border border-dashed">
          <EmptyHeader>
            <EmptyTitle>{t("noEmployeeTitle")}</EmptyTitle>
            <EmptyDescription>{t("noEmployeeHelper")}</EmptyDescription>
          </EmptyHeader>
        </Empty>
      ) : balances.length === 0 ? (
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
    </div>
  );
}
