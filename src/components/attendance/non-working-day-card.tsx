"use client";

import { CalendarMinus01Icon } from "@x1nx3r/altics-react-icons";
import { useLocale, useTranslations } from "next-intl";

import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import type { WorkDayStatus } from "./types";

export function NonWorkingDayCard({
  today,
  workDay,
}: {
  today: string;
  workDay: WorkDayStatus;
}) {
  const locale = useLocale();
  const tToday = useTranslations("me.attendance");
  const t = useTranslations("me.attendance.nonWorking");
  const localeTag = locale === "id" ? "id-ID" : "en-US";
  const dateLabel = new Intl.DateTimeFormat(localeTag, {
    weekday: "long",
    day: "numeric",
    month: "long",
    year: "numeric",
    timeZone: "UTC",
  }).format(new Date(`${today}T00:00:00.000Z`));
  const kind = workDay.nonWorkingKind ?? "WEEKLY_OFF";
  const title =
    kind === "PUBLIC_HOLIDAY"
      ? t("publicHoliday")
      : kind === "WEEKLY_OFF"
        ? t("weeklyOff")
        : t("leave");
  const detail =
    kind === "LEAVE"
      ? workDay.leaveTypeName
        ? t("leaveDetailWithType", { type: workDay.leaveTypeName })
        : t("leaveDetail")
      : kind === "PUBLIC_HOLIDAY"
        ? t("publicHolidayDetail")
        : t("weeklyOffDetail");

  return (
    <Card
      className="overflow-hidden rounded-2xl border-border/70 shadow-sm"
      data-state="non-working"
    >
      <CardHeader className="gap-2 max-md:gap-0 max-md:px-4 max-md:pt-4 max-md:pb-0">
        <p className="text-xs font-medium text-muted-foreground max-md:hidden">
          {tToday("todayTitle")}
        </p>
        <p className="text-sm font-semibold text-foreground md:hidden">
          {tToday("todayTitle")}
        </p>
        <CardTitle className="font-heading text-2xl leading-tight font-medium tracking-tight text-foreground max-md:hidden sm:text-[1.75rem]">
          {dateLabel}
        </CardTitle>
      </CardHeader>
      <CardContent className="max-md:px-4 max-md:pt-3 max-md:pb-4">
        <div className="flex flex-col gap-3 rounded-xl border border-border/60 bg-muted/30 p-4 max-md:p-3.5 sm:flex-row sm:items-center">
          <span className="grid size-11 shrink-0 place-items-center rounded-xl bg-background text-muted-foreground ring-1 ring-border/60">
            <CalendarMinus01Icon aria-hidden="true" className="size-5" />
          </span>
          <div className="flex min-w-0 flex-1 flex-col gap-1">
            <p className="text-base font-medium">{title}</p>
            <p className="text-sm leading-relaxed text-muted-foreground">
              {detail}
            </p>
          </div>
        </div>
      </CardContent>
    </Card>
  );
}
