import { TABLE_PAGE_SIZE_PARAM } from "@/lib/table/pagination";

const UNREAD_BADGE_CAP = 99;
const CURSOR_HISTORY_ROOT = "_";
const MAX_CURSOR_HISTORY = 50;

export const NOTIFICATIONS_PAGE_SIZE = 50;

export function formatUnreadBadge(count: number): string | null {
  if (!Number.isFinite(count)) return null;
  const normalized = Math.floor(count);
  if (normalized <= 0) return null;
  return normalized > UNREAD_BADGE_CAP
    ? `${UNREAD_BADGE_CAP}+`
    : String(normalized);
}

export function firstSearchParam(value: string | string[] | undefined): string {
  const raw = Array.isArray(value) ? value[0] : value;
  return (raw ?? "").trim();
}

export function parseUnreadOnlyParam(
  value: string | string[] | undefined,
): boolean {
  const normalized = firstSearchParam(value).toLowerCase();
  return normalized === "1" || normalized === "true";
}

export function parseCursorHistory(value?: string | null): string[] {
  if (!value) return [];
  return value
    .split(",")
    .map((entry) => entry.trim())
    .filter((entry) => entry.length > 0)
    .map((entry) => (entry === CURSOR_HISTORY_ROOT ? "" : entry))
    .slice(-MAX_CURSOR_HISTORY);
}

function encodeCursorHistory(history: readonly string[]): string {
  return history
    .map((entry) => (entry === "" ? CURSOR_HISTORY_ROOT : entry))
    .join(",");
}

export function pushCursorHistory(
  history: readonly string[],
  currentCursor: string | null,
): string[] {
  return [...history, currentCursor ?? ""];
}

export function popCursorHistory(history: readonly string[]): {
  history: string[];
  cursor: string | null;
} {
  if (history.length === 0) return { history: [], cursor: null };
  const last = history[history.length - 1];
  return {
    history: history.slice(0, -1),
    cursor: last === "" ? null : last,
  };
}

export function buildNotificationsHref({
  unreadOnly,
  cursor,
  history,
  pageSize,
}: {
  unreadOnly: boolean;
  cursor: string | null;
  history: readonly string[];
  pageSize?: number;
}): string {
  const search = new URLSearchParams();
  if (unreadOnly) search.set("unreadOnly", "1");
  if (cursor) search.set("cursor", cursor);
  const encodedHistory = encodeCursorHistory(history);
  if (encodedHistory) search.set("history", encodedHistory);
  if (pageSize !== undefined && pageSize !== NOTIFICATIONS_PAGE_SIZE) {
    search.set(TABLE_PAGE_SIZE_PARAM, String(pageSize));
  }
  const query = search.toString();
  return query ? `/notifications?${query}` : "/notifications";
}

export function groupNotificationsByDay<T extends { createdAt: Date | string }>(
  notifications: readonly T[],
  formatDay: (date: Date) => string,
): Array<{ key: string; label: string; items: T[] }> {
  const groups: Array<{ key: string; label: string; items: T[] }> = [];
  for (const item of notifications) {
    const date =
      item.createdAt instanceof Date
        ? item.createdAt
        : new Date(item.createdAt);
    const label = formatDay(date);
    const existing = groups[groups.length - 1];
    if (existing && existing.key === label) {
      existing.items.push(item);
    } else {
      groups.push({ key: label, label, items: [item] });
    }
  }
  return groups;
}
