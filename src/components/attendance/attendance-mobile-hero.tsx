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
      className="flex flex-col items-center text-center md:hidden"
    >
      <time
        dateTime={now.toISOString()}
        className="w-full text-center text-[length:calc((100vw-2rem)/2.6)] leading-[0.85] font-semibold tracking-[-0.06em] whitespace-nowrap text-foreground tabular-nums"
      >
        {hours}:{minutes}
      </time>
      <p className="mt-[clamp(0.65rem,2.5vw,1rem)] text-[clamp(1rem,4vw,1.2rem)] leading-snug font-medium text-muted-foreground">
        <span className="block">
          {weekday} {monthDay}
        </span>
        <span className="block">{year}</span>
      </p>
      <figure className="mt-[clamp(1rem,4vw,1.5rem)] flex max-w-[min(25rem,100%)] flex-col items-center gap-2">
        <Stars01Icon
          aria-hidden="true"
          className="size-4 shrink-0 text-primary"
        />
        <blockquote className="font-display text-[clamp(1.35rem,5.4vw,1.85rem)] leading-snug text-balance text-foreground">
          “{quote.text}”
        </blockquote>
        <figcaption className="text-[clamp(0.75rem,2.8vw,0.875rem)] font-medium text-muted-foreground">
          {quote.author}
        </figcaption>
      </figure>
    </section>
  );
}
