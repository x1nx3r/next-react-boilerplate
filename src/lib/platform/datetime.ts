export const APP_TIME_ZONE = "Asia/Jakarta";

type DateTimeOptions = {
  dateStyle?: "full" | "long" | "medium" | "short";
  timeStyle?: "full" | "long" | "medium" | "short";
};

/** Formats an instant with an explicit timezone so server/browser locale never leaks. */
export function formatDateTimeValue(
  value: string | Date | null | undefined,
  locale: string,
  timeZone: string = APP_TIME_ZONE,
  options: DateTimeOptions = { dateStyle: "medium", timeStyle: "short" },
): string {
  if (!value) return "—";
  const date = value instanceof Date ? value : new Date(value);
  if (Number.isNaN(date.getTime())) return "—";
  try {
    return new Intl.DateTimeFormat(locale, { ...options, timeZone }).format(
      date,
    );
  } catch {
    return new Intl.DateTimeFormat(locale, {
      ...options,
      timeZone: APP_TIME_ZONE,
    }).format(date);
  }
}

/** Formats a calendar date (YYYY-MM-DD or UTC-midnight Date) without day shift. */
export function formatCalendarDateValue(
  value: string | Date | null | undefined,
  locale: string,
  options: { dateStyle?: DateTimeOptions["dateStyle"] } = {
    dateStyle: "medium",
  },
): string {
  if (!value) return "—";
  const date =
    value instanceof Date
      ? value
      : new Date(
          /^\d{4}-\d{2}-\d{2}$/.test(value) ? `${value}T00:00:00.000Z` : value,
        );
  if (Number.isNaN(date.getTime()))
    return typeof value === "string" ? value : "—";
  return new Intl.DateTimeFormat(locale, {
    ...options,
    timeZone: "UTC",
  }).format(date);
}
