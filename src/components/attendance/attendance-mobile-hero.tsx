"use client";

import { useEffect, useState } from "react";
import { Stars01Icon } from "@x1nx3r/altics-react-icons";
import { useLocale, useTranslations } from "next-intl";

import type { DailyQuote } from "@/lib/fortune/daily";

export function AttendanceMobileHero({
  today,
  timezone,
  initialNow,
  quote,
}: {
  today: string;
  timezone: string;
  initialNow: string;
  quote: DailyQuote;
}) {
  const locale = useLocale();
  const t = useTranslations("me.attendance");
  const [now, setNow] = useState(() => new Date(initialNow));
  useEffect(() => {
    const timer = window.setInterval(() => setNow(new Date()), 1000);
    return () => window.clearInterval(timer);
  }, []);
  const localeTag = locale === "id" ? "id-ID" : "en-US";
  const timeParts = new Intl.DateTimeFormat(localeTag, {
    hour: "2-digit",
    minute: "2-digit",
    hourCycle: "h23",
    timeZone: timezone,
  }).formatToParts(now);
  const hours = timeParts.find((part) => part.type === "hour")?.value ?? "00";
  const minutes =
    timeParts.find((part) => part.type === "minute")?.value ?? "00";
  const date = new Date(`${today}T00:00:00.000Z`);
  const weekday = new Intl.DateTimeFormat(localeTag, {
    weekday: "long",
    timeZone: "UTC",
  }).format(date);
  const monthDay = new Intl.DateTimeFormat(localeTag, {
    month: "long",
    day: "numeric",
    timeZone: "UTC",
  }).format(date);
  const year = new Intl.DateTimeFormat(localeTag, {
    year: "numeric",
    timeZone: "UTC",
  }).format(date);

  return (
    <section
      aria-label={t("fortuneLabel")}
      className="flex items-start gap-4 md:hidden"
    >
      <time
        dateTime={now.toISOString()}
        className="flex shrink-0 flex-col items-start text-[5.25rem] leading-[0.8] font-semibold tracking-[-0.06em] text-foreground tabular-nums"
      >
        <span>{hours}</span>
        <span>{minutes}</span>
      </time>
      <div className="flex min-w-0 flex-1 flex-col gap-3">
        <p className="text-sm leading-snug font-semibold text-foreground">
          <span className="block">{weekday}</span>
          <span className="block">{monthDay}</span>
          <span className="block">{year}</span>
        </p>
        <figure className="flex items-start gap-2">
          <Stars01Icon
            aria-hidden="true"
            className="mt-1 size-3.5 shrink-0 text-primary"
          />
          <div className="flex min-w-0 flex-1 flex-col gap-1">
            <blockquote className="font-display text-[1.15rem] leading-snug text-foreground">
              “{quote.text}”
            </blockquote>
            <figcaption className="text-xs font-medium text-muted-foreground">
              {quote.author}
            </figcaption>
          </div>
        </figure>
      </div>
    </section>
  );
}
