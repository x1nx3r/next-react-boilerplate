import {
  TABLE_PAGE_SIZE_DEFAULT_WIDE,
  buildTableHref,
} from "@/lib/table/pagination";

export {
  parseCursorHistory,
  popCursorHistory,
  pushCursorHistory,
} from "@/lib/table/pagination";

const UNREAD_BADGE_CAP = 99;

export const NOTIFICATIONS_PAGE_SIZE = TABLE_PAGE_SIZE_DEFAULT_WIDE;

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

export function buildNotificationsHref({
  unreadOnly,
  cursor,
  history,
  pageSize = NOTIFICATIONS_PAGE_SIZE,
}: {
  unreadOnly: boolean;
  cursor: string | null;
  history: readonly string[];
  pageSize?: number;
}): string {
  return buildTableHref({
    basePath: "/notifications",
    baseSearch: unreadOnly ? "unreadOnly=1" : "",
    pageSize,
    defaultPageSize: NOTIFICATIONS_PAGE_SIZE,
    cursor,
    history,
  });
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
