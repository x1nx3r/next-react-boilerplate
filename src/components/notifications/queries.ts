import "server-only";
import type { ActorContext } from "@/lib/identity/actor-core";
import { listNotifications } from "@/lib/notifications/queries";

const UNREAD_COUNT_LIMIT = 100;

/**
 * The notifications module exposes no dedicated unread-count export, so derive
 * the count from its list query. Anything at or above the 100-row ceiling is
 * enough to render the capped "99+" badge.
 */
export async function getUnreadNotificationCount(
  actor: ActorContext,
): Promise<number> {
  const result = await listNotifications(actor, {
    unreadOnly: true,
    limit: UNREAD_COUNT_LIMIT,
  });
  if (result.nextCursor) return UNREAD_COUNT_LIMIT;
  return result.data.length;
}
