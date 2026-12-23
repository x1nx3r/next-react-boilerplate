import { getActor } from "@/lib/identity/actor";
import { markAllNotificationsRead } from "@/lib/notifications/queries";
import {
  errorResponse,
  jsonResponse,
  requireRouteActor,
} from "@/lib/documents/http";
import { getRequestId } from "@/lib/platform/errors";

export const dynamic = "force-dynamic";

export async function POST(request: Request) {
  const requestId = getRequestId(request);
  try {
    const actor = {
      ...requireRouteActor(await getActor()),
      requestId,
    };
    const result = await markAllNotificationsRead(actor);
    return jsonResponse({ data: result }, requestId);
  } catch (error) {
    return errorResponse(error, requestId);
  }
}
