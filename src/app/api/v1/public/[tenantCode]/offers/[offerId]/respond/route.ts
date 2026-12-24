import { getRequestId } from "@/lib/platform/errors";
import {
  enforcePublicRateLimit,
  hiringErrorResponse,
  hiringJsonResponse,
  publicPortalRateLimitScope,
  PUBLIC_MUTATION_RATE_LIMIT,
  readHiringJsonBody,
  requireHiringIdempotencyKey,
  stripClientRequestId,
} from "@/lib/hiring/http";
import { respondOffer } from "@/lib/hiring/offers";
import { requirePortalCandidateSession } from "@/lib/hiring/portal-session";
export const dynamic = "force-dynamic";
export async function POST(
  request: Request,
  context: { params: Promise<{ tenantCode: string; offerId: string }> },
) {
  const requestId = getRequestId(request);
  try {
    const { tenantCode, offerId } = await context.params;
    enforcePublicRateLimit(
      request,
      publicPortalRateLimitScope("offer-respond", tenantCode),
      PUBLIC_MUTATION_RATE_LIMIT,
    );
    const session = await requirePortalCandidateSession();
    const body = await readHiringJsonBody(request);
    const key = requireHiringIdempotencyKey(request, body);
    const input = stripClientRequestId(body);
    const responded = await respondOffer(session, tenantCode, offerId, input, {
      idempotencyKey: key,
      requestId,
    });
    return hiringJsonResponse({ data: responded }, requestId);
  } catch (error) {
    return hiringErrorResponse(error, requestId);
  }
}
