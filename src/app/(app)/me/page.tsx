import Link from "next/link";
import type { Route } from "next";
import { getTranslations } from "next-intl/server";
import {
  AlarmClockCheckIcon,
  CalendarIcon,
  ChevronRightIcon,
  Key01Icon,
  PaletteIcon,
  ReceiptIcon,
  ShieldTickIcon,
  UserCircleIcon,
} from "@x1nx3r/altics-react-icons";

import { PageHeader } from "@/components/common/page-header";
import { SignOutButton } from "@/components/me/sign-out-button";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { Badge } from "@/components/ui/badge";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { requireActor } from "@/lib/identity/actor";
import { can } from "@/lib/identity/authorize";
import { requireSession } from "@/lib/identity/session";
import { getActorProfilePhotoUrl } from "@/lib/people/profile-photo";
import type { AppIcon } from "@/types/icon";

function initials(name: string) {
  return name
    .split(/\s+/)
    .filter(Boolean)
    .map((part) => part[0])
    .join("")
    .slice(0, 2)
    .toUpperCase();
}

function HubLink({
  href,
  icon: Icon,
  title,
  description,
}: {
  href: string;
  icon: AppIcon;
  title: string;
  description: string;
}) {
  return (
    <Link
      href={href as Route}
      className="group flex min-h-14 items-center gap-3 px-3 py-3 transition-colors hover:bg-muted/60 focus-visible:bg-muted/60 focus-visible:outline-none"
    >
      <span className="flex size-10 shrink-0 items-center justify-center rounded-lg bg-primary/10 text-primary">
        <Icon aria-hidden="true" className="size-5" />
      </span>
      <span className="flex min-w-0 flex-1 flex-col gap-0.5">
        <span className="text-sm font-medium">{title}</span>
        <span className="text-xs leading-relaxed text-muted-foreground">
          {description}
        </span>
      </span>
      <ChevronRightIcon
        aria-hidden="true"
        className="size-4 shrink-0 text-muted-foreground transition-transform group-active:translate-x-0.5 motion-safe:group-hover:translate-x-0.5"
      />
    </Link>
  );
}

export default async function MePage() {
  const [session, actor] = await Promise.all([
    requireSession(),
    requireActor(),
  ]);
  const [t, tCommon, photoUrl] = await Promise.all([
    getTranslations("me.hub"),
    getTranslations("common"),
    getActorProfilePhotoUrl(actor),
  ]);

  const canOpenProfile = can(actor, "hris.self.read");
  const canOpenAttendance =
    can(actor, "hris.attendance.read") || can(actor, "hris.self.read");
  const canOpenLeave = can(actor, "hris.leave.read");
  const canOpenPayslips =
    can(actor, "hris.payroll.payslip.read") && can(actor, "hris.self.read");

  const quickLinks: Array<{
    href: string;
    icon: AppIcon;
    title: string;
    description: string;
  }> = [];
  if (canOpenProfile) {
    quickLinks.push({
      href: "/me/profile",
      icon: UserCircleIcon,
      title: t("profileTitle"),
      description: t("profileDescription"),
    });
  }
  if (canOpenAttendance) {
    quickLinks.push({
      href: "/me/attendance",
      icon: AlarmClockCheckIcon,
      title: t("attendanceTitle"),
      description: t("attendanceDescription"),
    });
  }
  if (canOpenLeave) {
    quickLinks.push({
      href: "/me/leave",
      icon: CalendarIcon,
      title: t("leaveTitle"),
      description: t("leaveDescription"),
    });
  }
  if (canOpenPayslips) {
    quickLinks.push({
      href: "/me/payslips",
      icon: ReceiptIcon,
      title: t("payslipsTitle"),
      description: t("payslipsDescription"),
    });
  }

  const settingsLinks: Array<{
    href: string;
    icon: AppIcon;
    title: string;
    description: string;
  }> = [
    {
      href: "/settings/password",
      icon: Key01Icon,
      title: t("passwordTitle"),
      description: t("passwordDescription"),
    },
    {
      href: "/settings/appearance",
      icon: PaletteIcon,
      title: t("appearanceTitle"),
      description: t("appearanceDescription"),
    },
    {
      href: "/settings/security",
      icon: ShieldTickIcon,
      title: t("securityTitle"),
      description: t("securityDescription"),
    },
  ];

  return (
    <div className="flex flex-col gap-4 sm:gap-6">
      <PageHeader
        title={t("title")}
        description={t("description")}
        hideIntroOnMobile
      />

      <Card size="sm" className="overflow-hidden rounded-2xl">
        <CardContent className="flex items-center gap-4 p-4">
          <Avatar className="size-14 shrink-0 rounded-nested-2xl ring-1 ring-border/60 sm:size-16">
            {photoUrl ? (
              <AvatarImage
                src={photoUrl}
                alt={t("avatarAlt", { name: session.user.name })}
                className="rounded-nested-2xl"
              />
            ) : null}
            <AvatarFallback className="rounded-nested-2xl bg-primary/10 text-lg text-primary">
              {initials(session.user.name)}
            </AvatarFallback>
          </Avatar>
          <div className="flex min-w-0 flex-1 flex-col gap-1">
            <p className="truncate font-medium">{session.user.name}</p>
            <p className="truncate text-sm text-muted-foreground">
              {session.user.email}
            </p>
            <div className="flex flex-wrap items-center gap-2 pt-0.5">
              <Badge variant="secondary">
                {session.user.role?.label ?? tCommon("unknown")}
              </Badge>
            </div>
          </div>
        </CardContent>
      </Card>

      <section className="flex flex-col gap-3">
        <div className="flex flex-col gap-1">
          <h2 className="text-xl font-medium tracking-tight">
            {t("quickTitle")}
          </h2>
          <p className="text-sm text-muted-foreground">
            {t("quickDescription")}
          </p>
        </div>
        {quickLinks.length > 0 ? (
          <Card className="gap-0 py-0">
            <CardContent className="p-0">
              <nav aria-label={t("quickTitle")}>
                <ul className="divide-y divide-border">
                  {quickLinks.map((link) => (
                    <li key={link.href}>
                      <HubLink {...link} />
                    </li>
                  ))}
                </ul>
              </nav>
            </CardContent>
          </Card>
        ) : (
          <Card size="sm">
            <CardHeader>
              <CardTitle className="text-base">{t("noQuickTitle")}</CardTitle>
              <CardDescription>{t("noQuickDescription")}</CardDescription>
            </CardHeader>
          </Card>
        )}
      </section>

      <section className="flex flex-col gap-3">
        <div className="flex flex-col gap-1">
          <h2 className="text-xl font-medium tracking-tight">
            {t("settingsTitle")}
          </h2>
          <p className="text-sm text-muted-foreground">
            {t("settingsDescription")}
          </p>
        </div>
        <Card className="gap-0 py-0">
          <CardContent className="p-0">
            <nav aria-label={t("settingsTitle")}>
              <ul className="divide-y divide-border">
                {settingsLinks.map((link) => (
                  <li key={link.href}>
                    <HubLink {...link} />
                  </li>
                ))}
              </ul>
            </nav>
          </CardContent>
        </Card>
      </section>

      <section className="flex flex-col gap-2">
        <SignOutButton />
        <p className="text-xs text-muted-foreground">{t("signOutHint")}</p>
      </section>
    </div>
  );
}
