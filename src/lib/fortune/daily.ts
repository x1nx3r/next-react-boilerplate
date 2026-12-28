import { getAllQuotes } from "success-motivational-quotes";

export type DailyQuote = {
  text: string;
  author: string;
};

const MS_PER_DAY = 86_400_000;
const MAX_QUOTE_LENGTH = 170;
const DAILY_QUOTES = (() => {
  const seen = new Set<string>();
  const quotes: DailyQuote[] = [];
  for (const quote of getAllQuotes()) {
    const text = quote.body?.trim();
    const author = quote.by?.trim();
    if (!text || !author || text.length > MAX_QUOTE_LENGTH) continue;
    if (seen.has(text)) continue;
    seen.add(text);
    quotes.push({ text, author });
  }
  return quotes;
})();

function parseDateKey(dateKey: string): number | null {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(dateKey);
  if (!match) return null;
  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);
  const timestamp = Date.UTC(year, month - 1, day);
  return Number.isNaN(timestamp) ? null : Math.floor(timestamp / MS_PER_DAY);
}

/** Picks a deterministic motivational quote for an ISO date (YYYY-MM-DD). */
export function dailyQuoteForDate(dateKey: string): DailyQuote {
  if (DAILY_QUOTES.length === 0) {
    return { text: "Make today count.", author: "Daily motivation" };
  }
  const dayNumber =
    parseDateKey(dateKey) ?? Math.floor(Date.now() / MS_PER_DAY);
  const index =
    ((dayNumber % DAILY_QUOTES.length) + DAILY_QUOTES.length) %
    DAILY_QUOTES.length;
  return DAILY_QUOTES[index] ?? DAILY_QUOTES[0]!;
}
