const UNREAD_BADGE_CAP = 99;

export function formatUnreadBadge(count: number): string | null {
  if (!Number.isFinite(count)) return null;
  const normalized = Math.floor(count);
  if (normalized <= 0) return null;
  return normalized > UNREAD_BADGE_CAP
    ? `${UNREAD_BADGE_CAP}+`
    : String(normalized);
}

export function parseUnreadOnlyParam(
  value: string | string[] | undefined,
): boolean {
  const raw = Array.isArray(value) ? value[0] : value;
  if (!raw) return false;
  const normalized = raw.trim().toLowerCase();
  return normalized === "1" || normalized === "true";
}
