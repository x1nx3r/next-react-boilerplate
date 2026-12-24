import { getActor } from "@/lib/identity/actor";
import { decideCorrection } from "@/lib/attendance/corrections";
import {
  correctionDecisionSchema,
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
export async function POST(
  request: Request,
  context: { params: Promise<{ correctionId: string }> },
) {
  const requestId = getRequestId(request);
  try {
    const actor = {
      ...requireRouteActor(await getActor()),
      requestId,
    };
    const { correctionId } = await context.params;
    const body = await readJsonBody(request);
    const key = requireIdempotencyKey(request, body);
    const input = parseWithSchema(correctionDecisionSchema, body);
    const result = await withIdempotency(
      getPlatformPrisma(),
      {
        tenantId: actor.tenantId,
        scopeKey: `POST /api/v1/attendance/corrections/${correctionId}/decision`,
        key,
        requestHash: hashRequest({ actorUserId: actor.userId, body }),
      },
      async (tx) => ({
        status: 200,
        body: {
          data: await decideCorrection(actor, correctionId, input, { tx }),
        },
      }),
    );
    return jsonResponse(result.body, requestId, result.status);
  } catch (error) {
    return errorResponse(error, requestId);
  }
}
