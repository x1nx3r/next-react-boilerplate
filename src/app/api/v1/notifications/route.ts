import { getActor } from "@/lib/identity/actor";
import { listNotifications } from "@/lib/notifications/queries";
import {
  errorResponse,
  jsonResponse,
  requireRouteActor,
} from "@/lib/documents/http";
import { getRequestId } from "@/lib/platform/errors";

export const dynamic = "force-dynamic";

function parseLimit(value: string | null): number | undefined {
  if (!value || !/^\d+$/.test(value)) return undefined;
  const parsed = Number(value);
  return Number.isFinite(parsed) && parsed > 0 ? parsed : undefined;
}

export async function GET(request: Request) {
  const requestId = getRequestId(request);
  try {
    const actor = {
      ...requireRouteActor(await getActor()),
      requestId,
    };
    const url = new URL(request.url);
    const result = await listNotifications(actor, {
      unreadOnly: url.searchParams.get("unreadOnly") === "true",
      limit: parseLimit(url.searchParams.get("limit")),
      cursor: url.searchParams.get("cursor") ?? undefined,
    });
    return jsonResponse(
      { data: result.data, nextCursor: result.nextCursor },
      requestId,
    );
  } catch (error) {
    return errorResponse(error, requestId);
  }
}
