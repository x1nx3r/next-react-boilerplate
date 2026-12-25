import { getActor } from "@/lib/identity/actor";
import { markAllNotificationsRead } from "@/lib/notifications/queries";
import {
  errorResponse,
  jsonResponse,
  requireRouteActor,
} from "@/lib/documents/http";
import { getPlatformPrisma } from "@/lib/platform/db";
import { getRequestId } from "@/lib/platform/errors";
import {
  hashRequest,
  requireMutationIdempotencyKey,
  withIdempotency,
} from "@/lib/platform/idempotency";
import { enforceActorRateLimit } from "@/lib/platform/rate-limit";
import { readOptionalJsonObject } from "@/lib/platform/request-body";
export const dynamic = "force-dynamic";
export async function POST(request: Request) {
  const requestId = getRequestId(request);
  try {
    const actor = {
      ...requireRouteActor(await getActor()),
      requestId,
    };
    enforceActorRateLimit(actor, "notifications:read-all");
    const body = await readOptionalJsonObject(request);
    const key = requireMutationIdempotencyKey(request, body);
    const result = await withIdempotency(
      getPlatformPrisma(),
      {
        tenantId: actor.tenantId,
        scopeKey: "POST /api/v1/notifications/read-all",
        key,
        requestHash: hashRequest({ actorUserId: actor.userId }),
      },
      async (tx) => ({
        status: 200,
        body: { data: await markAllNotificationsRead(actor, tx) },
      }),
    );
    return jsonResponse(result.body, requestId, result.status);
  } catch (error) {
    return errorResponse(error, requestId);
  }
}
