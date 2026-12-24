import { getActor } from "@/lib/identity/actor";
import { manualEvent } from "@/lib/attendance/events";
import {
  manualEventSchema,
  parseWithSchema,
  requireIdempotencyKey,
} from "@/lib/attendance/schemas";
import {
  errorResponse,
  jsonResponse,
  readJsonBody,
  requireRouteActor,
} from "@/lib/documents/http";
import { getPlatformPrisma } from "@/lib/platform/db";
import { getRequestId } from "@/lib/platform/errors";
import { hashRequest, withIdempotency } from "@/lib/platform/idempotency";
export const dynamic = "force-dynamic";
export async function POST(request: Request) {
  const requestId = getRequestId(request);
  try {
    const actor = {
      ...requireRouteActor(await getActor()),
      requestId,
    };
    const body = await readJsonBody(request);
    const key = requireIdempotencyKey(request, body);
    const input = parseWithSchema(manualEventSchema, body);
    const result = await withIdempotency(
      getPlatformPrisma(),
      {
        tenantId: actor.tenantId,
        scopeKey: "POST /api/v1/attendance/events/manual",
        key,
        requestHash: hashRequest({ actorUserId: actor.userId, body }),
      },
      async (tx) => ({
        status: 201,
        body: {
          data: await manualEvent(actor, input, { key, tx }),
        },
      }),
    );
    return jsonResponse(result.body, requestId, result.status);
  } catch (error) {
    return errorResponse(error, requestId);
  }
}
