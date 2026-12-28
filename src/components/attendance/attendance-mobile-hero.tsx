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
  const timeLabel = new Intl.DateTimeFormat(localeTag, {
    hour: "2-digit",
    minute: "2-digit",
    hourCycle: "h23",
    timeZone: timezone,
  }).format(now);
  const dateLabel = new Intl.DateTimeFormat(localeTag, {
    weekday: "long",
    day: "numeric",
    month: "long",
    year: "numeric",
    timeZone: "UTC",
  }).format(new Date(`${today}T00:00:00.000Z`));

  return (
    <section
      aria-label={t("fortuneLabel")}
      className="flex flex-col gap-5 rounded-2xl border border-border/70 bg-card p-5 shadow-sm md:hidden"
    >
      <div className="flex flex-col gap-1">
        <time
          dateTime={now.toISOString()}
          className="text-[3.25rem] leading-none font-semibold tracking-[-0.04em] text-foreground tabular-nums"
        >
          {timeLabel}
        </time>
        <p className="text-sm font-medium text-muted-foreground">{dateLabel}</p>
      </div>
      <figure className="flex items-start gap-3 border-t border-border/60 pt-4">
        <Stars01Icon
          aria-hidden="true"
          className="mt-0.5 size-4 shrink-0 text-primary"
        />
        <div className="flex min-w-0 flex-1 flex-col gap-1.5">
          <blockquote className="text-sm leading-relaxed text-foreground">
            “{quote.text}”
          </blockquote>
          <figcaption className="text-xs font-medium text-muted-foreground">
            {quote.author}
          </figcaption>
        </div>
      </figure>
    </section>
  );
}
