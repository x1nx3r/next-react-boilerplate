import { getActor } from "@/lib/identity/actor";
import { relinkIdentityLink } from "@/lib/identity/relink";
import type { RelinkIdentityLinkInput } from "@/lib/identity/schemas";
import {
  errorResponse,
  jsonResponse,
  readJsonBody,
  requireRouteActor,
} from "@/lib/documents/http";
import { stripClientRequestId } from "@/lib/onboarding/http";
import { getPlatformPrisma } from "@/lib/platform/db";
import { getRequestId } from "@/lib/platform/errors";
import { hashRequest, withIdempotency } from "@/lib/platform/idempotency";
import { assertSameOriginRequest } from "@/lib/platform/request-origin";

export const dynamic = "force-dynamic";

export async function POST(
  request: Request,
  context: { params: Promise<{ userId: string }> },
) {
  const requestId = getRequestId(request);
  try {
    const actor = { ...requireRouteActor(await getActor()), requestId };
    const { userId } = await context.params;
    const body = await readJsonBody(request);
    const input = { ...stripClientRequestId(body), userId };
    assertSameOriginRequest(request);
    const headerKey = request.headers.get("idempotency-key")?.trim();
    const bodyKey =
      typeof body.client_request_id === "string"
        ? body.client_request_id.trim()
        : "";
    const key = headerKey || bodyKey;
    if (!key) {
      const result = await getPlatformPrisma().$transaction(
        (tx) => relinkIdentityLink(actor, input as RelinkIdentityLinkInput, tx),
        { timeout: 20_000 },
      );
      return jsonResponse({ data: result }, requestId);
    }
    const result = await withIdempotency(
      getPlatformPrisma(),
      {
        tenantId: actor.tenantId,
        scopeKey: `POST /api/v1/users/${userId}/relink`,
        key,
        requestHash: hashRequest({ userId, body }),
      },
      async (tx) => ({
        status: 200,
        body: {
          data: await relinkIdentityLink(
            actor,
            input as RelinkIdentityLinkInput,
            tx,
          ),
        },
      }),
    );
    return jsonResponse(result.body, requestId, result.status);
  } catch (error) {
    return errorResponse(error, requestId);
  }
}
