import { getActor } from "@/lib/identity/actor";
import { createDownloadToken } from "@/lib/documents/download";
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
export async function POST(
  request: Request,
  context: { params: Promise<{ id: string }> },
) {
  const requestId = getRequestId(request);
  try {
    const actor = {
      ...requireRouteActor(await getActor()),
      requestId,
    };
    const { id } = await context.params;
    enforceActorRateLimit(actor, "documents:download-token");
    const body = await readOptionalJsonObject(request);
    const key = requireMutationIdempotencyKey(request, body);
    const result = await withIdempotency(
      getPlatformPrisma(),
      {
        tenantId: actor.tenantId,
        scopeKey: `POST /api/v1/documents/${id}/download-token`,
        key,
        requestHash: hashRequest({ actorUserId: actor.userId, documentId: id }),
      },
      async (tx) => ({
        status: 200,
        body: { data: await createDownloadToken(actor, id, tx) },
      }),
    );
    return jsonResponse(result.body, requestId, result.status);
  } catch (error) {
    return errorResponse(error, requestId);
  }
}
