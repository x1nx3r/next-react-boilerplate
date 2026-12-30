import Link from "next/link";
import { getLocale, getTranslations } from "next-intl/server";
import {
  AlertCircleIcon,
  CheckCircleIcon as CheckCircle2,
  ChevronRightIcon,
  ClockIcon as Clock3,
  Key01Icon as KeyRound,
  ShieldTickIcon as ShieldCheck,
  Users01Icon as Users,
} from "@x1nx3r/altics-react-icons";

import { DashboardCharts } from "@/components/dashboard/dashboard-charts";
import { PageHeader } from "@/components/common/page-header";
import { StatCard } from "@/components/common/stat-card";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardAction,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import {
  getContractExpirySummary,
  getDashboardData,
} from "@/lib/dashboard/queries";
import { APP_TIME_ZONE } from "@/lib/platform/datetime";
import { requireActor } from "@/lib/identity/actor";
import { hasPermission } from "@/lib/identity/actor-core";
import { requireSession } from "@/lib/identity/session";
import { getActorProfilePhotoUrl } from "@/lib/people/profile-photo";

function initials(name: string) {
  return name
    .split(/\s+/)
    .filter(Boolean)
    .map((part) => part[0])
    .join("")
    .slice(0, 2)
    .toUpperCase();
}

function statusVariant(status: string) {
  if (status === "ACTIVE") return "default" as const;
  if (status === "SUSPENDED" || status === "REVOKED") {
    return "destructive" as const;
  }
  return "secondary" as const;
}

function formatDateOnly(value: string, localeId: string): string {
  const parsed = new Date(`${value}T00:00:00.000Z`);
  if (Number.isNaN(parsed.getTime())) return value;
  return new Intl.DateTimeFormat(localeId, {
    dateStyle: "medium",
    timeZone: "UTC",
  }).format(parsed);
}

export default async function DashboardPage() {
  const [session, actor] = await Promise.all([
    requireSession(),
    requireActor(),
  ]);
  const [t, tCommon, tUserColumns, locale] = await Promise.all([
    getTranslations("dashboard"),
    getTranslations("common"),
    getTranslations("users.columns"),
    getLocale(),
  ]);
  const statusLabel = (status: string) => {
    if (status === "ACTIVE") return tCommon("active");
    if (status === "PENDING_ACTIVATION") return tCommon("pending");
    if (status === "SUSPENDED") return tCommon("suspended");
    return status;
  };
  const numberFormat = new Intl.NumberFormat(
    locale === "id" ? "id-ID" : "en-US",
  );
  const dateFormat = new Intl.DateTimeFormat(
    locale === "id" ? "id-ID" : "en-US",
    { dateStyle: "medium", timeZone: APP_TIME_ZONE },
  );
  const localeId = locale === "id" ? "id-ID" : "en-US";
  const contractSummary = await getContractExpirySummary(actor);
  const contractCard = contractSummary ? (
    <Card>
      <CardHeader>
        <CardTitle>{t("contracts.title")}</CardTitle>
        <CardDescription>
          {t("contracts.description", { days: contractSummary.windowDays })}
        </CardDescription>
        <CardAction>
          <Button asChild variant="ghost" size="sm">
            <Link href="/people">
              {t("contracts.viewEmployees")}
              <ChevronRightIcon data-icon="inline-end" />
            </Link>
          </Button>
        </CardAction>
      </CardHeader>
      <CardContent className="flex flex-col gap-4">
        <div className="grid gap-3 sm:grid-cols-2">
          <StatCard
            label={t("contracts.expiring")}
            value={numberFormat.format(contractSummary.expiringCount)}
            icon={Clock3}
          />
          <StatCard
            label={t("contracts.expired")}
            value={numberFormat.format(contractSummary.expiredCount)}
            icon={AlertCircleIcon}
          />
        </div>
        {contractSummary.items.length === 0 ? (
          <p className="text-sm text-muted-foreground">
            {t("contracts.empty")}
          </p>
        ) : (
          <ul className="flex flex-col divide-y divide-border overflow-hidden rounded-lg border border-border">
            {contractSummary.items.map((item) => (
              <li
                key={item.employeeId}
                className="flex flex-wrap items-center justify-between gap-2 p-3 text-sm"
              >
                <div className="flex min-w-0 flex-1 flex-col">
                  <span className="truncate font-medium">
                    {item.employeeName}
                  </span>
                  <span className="text-xs text-muted-foreground">
                    {item.employeeCode}
                    {item.companyName ? ` · ${item.companyName}` : ""}
                  </span>
                </div>
                <div className="flex shrink-0 items-center gap-2">
                  <span className="text-xs text-muted-foreground tabular-nums">
                    {formatDateOnly(item.contractEndDate, localeId)}
                  </span>
                  <Badge
                    variant={
                      item.state === "EXPIRED" ? "destructive" : "secondary"
                    }
                  >
                    {item.daysRemaining < 0
                      ? t("contracts.overdueDays", {
                          days: Math.abs(item.daysRemaining),
                        })
                      : t("contracts.daysLeft", { days: item.daysRemaining })}
                  </Badge>
                </div>
              </li>
            ))}
          </ul>
        )}
      </CardContent>
    </Card>
  ) : null;

  if (!hasPermission(actor, "hris.identity.user.read")) {
    const photoUrl = await getActorProfilePhotoUrl(actor);
    return (
      <div className="flex flex-col gap-6">
        <PageHeader
          title={t("title")}
          description={t("description")}
          actions={
            <Button asChild variant="outline">
              <Link href="/me/profile">{tCommon("profile")}</Link>
            </Button>
          }
        />
        <Card className="relative gap-0 overflow-hidden rounded-2xl">
          <div className="pointer-events-none absolute inset-0 bg-[radial-gradient(ellipse_at_top_left,color-mix(in_oklab,var(--primary)_14%,transparent),transparent_62%)]" />
          <CardContent className="relative flex flex-col gap-6 p-6 sm:flex-row sm:items-center">
            <Avatar className="size-16 rounded-nested-2xl ring-1 ring-border/60">
              {photoUrl ? (
                <AvatarImage
                  src={photoUrl}
                  alt=""
                  className="rounded-nested-2xl"
                />
              ) : null}
              <AvatarFallback className="rounded-nested-2xl bg-primary/10 text-xl text-primary">
                {initials(session.user.name)}
              </AvatarFallback>
            </Avatar>
            <div className="flex min-w-0 flex-1 flex-col gap-1">
              <p className="text-xs text-muted-foreground">
                {tCommon("profile")}
              </p>
              <p className="font-display text-3xl leading-tight tracking-tight">
                {session.user.name}
              </p>
              <p className="truncate text-sm text-muted-foreground">
                {session.user.email}
              </p>
            </div>
            <div className="flex flex-wrap gap-2">
              <Badge variant="outline">
                {session.user.role?.label ?? tCommon("unknown")}
              </Badge>
              <Badge variant={statusVariant(session.user.status)}>
                {statusLabel(session.user.status)}
              </Badge>
            </div>
          </CardContent>
          <div className="relative grid gap-4 border-t border-border/60 p-6 sm:grid-cols-2">
            <div className="flex flex-col gap-1 text-sm">
              <span className="text-muted-foreground">
                {tCommon("jobTitle")}
              </span>
              <span>{session.user.jobTitle ?? "—"}</span>
            </div>
            <div className="flex flex-col gap-1 text-sm">
              <span className="text-muted-foreground">{tCommon("phone")}</span>
              <span>{session.user.phoneNumber ?? "—"}</span>
            </div>
          </div>
        </Card>
        <div className="grid gap-4 sm:grid-cols-3">
          <StatCard
            label={tCommon("role")}
            value={session.user.role?.label ?? tCommon("unknown")}
            icon={ShieldCheck}
          />
          <StatCard
            label={tCommon("status")}
            value={statusLabel(session.user.status)}
            icon={CheckCircle2}
          />
          <StatCard
            label={tCommon("security")}
            value={
              session.user.twoFactorEnabled
                ? tCommon("enabled")
                : tCommon("disabled")
            }
            icon={KeyRound}
          />
        </div>
        <div className="flex flex-wrap gap-2">
          <Button asChild variant="outline">
            <Link href="/me/profile">{tCommon("profile")}</Link>
          </Button>
          <Button asChild variant="outline">
            <Link href="/settings/password">{tCommon("password")}</Link>
          </Button>
          <Button asChild variant="outline">
            <Link href="/settings/security">{tCommon("security")}</Link>
          </Button>
        </div>
        {contractCard}
      </div>
    );
  }

  const data = await getDashboardData(locale === "id" ? "id" : "en");

  return (
    <div className="flex flex-col gap-6">
      <PageHeader
        title={t("title")}
        description={t("description")}
        actions={
          <Button asChild>
            <Link href="/admin/users">{t("viewAll")}</Link>
          </Button>
        }
      />
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <StatCard
          label={t("stats.totalUsers")}
          value={numberFormat.format(data.totalUsers)}
          icon={Users}
        />
        <StatCard
          label={t("stats.activeUsers")}
          value={numberFormat.format(data.activeUsers)}
          icon={CheckCircle2}
        />
        <StatCard
          label={t("stats.pendingUsers")}
          value={numberFormat.format(data.pendingUsers)}
          icon={Clock3}
        />
        <StatCard
          label={t("stats.roles")}
          value={numberFormat.format(data.rolesCount)}
          icon={ShieldCheck}
        />
      </div>
      {contractCard}
      <DashboardCharts roleData={data.roleData} signupData={data.signupData} />
      <Card>
        <CardHeader>
          <CardTitle>{t("recentUsers")}</CardTitle>
          <CardAction>
            <Button asChild variant="ghost" size="sm">
              <Link href="/admin/users">
                {t("viewAll")}
                <ChevronRightIcon data-icon="inline-end" />
              </Link>
            </Button>
          </CardAction>
        </CardHeader>
        <CardContent>
          {data.recentUsers.length === 0 ? (
            <p className="text-sm text-muted-foreground">
              {t("recentUsersEmpty")}
            </p>
          ) : (
            <div className="overflow-x-auto rounded-lg border">
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>{tCommon("name")}</TableHead>
                    <TableHead>{tCommon("role")}</TableHead>
                    <TableHead>{tCommon("status")}</TableHead>
                    <TableHead className="text-right">
                      {tUserColumns("createdAt")}
                    </TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {data.recentUsers.map((user) => (
                    <TableRow key={user.id}>
                      <TableCell>
                        <div className="flex items-center gap-3">
                          <Avatar className="size-8">
                            <AvatarFallback className="bg-primary/10 text-xs text-primary">
                              {initials(user.name)}
                            </AvatarFallback>
                          </Avatar>
                          <div className="flex flex-col">
                            <span className="font-medium">{user.name}</span>
                            <span className="text-xs text-muted-foreground">
                              {user.email}
                            </span>
                          </div>
                        </div>
                      </TableCell>
                      <TableCell>
                        <Badge variant="outline">
                          {user.userRoles[0]?.role.name ?? tCommon("unknown")}
                        </Badge>
                      </TableCell>
                      <TableCell>
                        <Badge variant={statusVariant(user.status)}>
                          {statusLabel(user.status)}
                        </Badge>
                      </TableCell>
                      <TableCell className="text-right text-muted-foreground">
                        {dateFormat.format(user.createdAt)}
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </div>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
