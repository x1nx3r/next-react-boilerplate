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

function hashUserSeed(seed: string): number {
  let hash = 0x811c9dc5;
  for (let index = 0; index < seed.length; index += 1) {
    hash ^= seed.charCodeAt(index);
    hash = Math.imul(hash, 0x01000193);
  }
  return hash >>> 0;
}

/**
 * Picks a deterministic daily quote for an ISO date (YYYY-MM-DD). A user seed
 * (for example the user ID) gives each user their own daily sequence while
 * keeping the quote stable for that user throughout the day.
 */
export function dailyQuoteForDate(dateKey: string, seed?: string): DailyQuote {
  if (DAILY_QUOTES.length === 0) {
    return { text: "Make today count.", author: "Daily motivation" };
  }
  const dayNumber =
    parseDateKey(dateKey) ?? Math.floor(Date.now() / MS_PER_DAY);
  const offset = seed ? hashUserSeed(seed) : 0;
  const index =
    (((dayNumber + offset) % DAILY_QUOTES.length) + DAILY_QUOTES.length) %
    DAILY_QUOTES.length;
  return DAILY_QUOTES[index] ?? DAILY_QUOTES[0]!;
}
