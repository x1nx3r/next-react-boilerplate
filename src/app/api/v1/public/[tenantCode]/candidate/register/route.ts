import { getRequestId } from "@/lib/platform/errors";
import {
  enforcePublicRateLimit,
  publicPortalRateLimitScope,
  hiringErrorResponse,
  hiringJsonResponse,
  PUBLIC_MUTATION_RATE_LIMIT,
  readHiringJsonBody,
  requireHiringIdempotencyKey,
  stripClientRequestId,
} from "@/lib/hiring/http";
import { registerCandidate } from "@/lib/hiring/candidates";
export const dynamic = "force-dynamic";
export async function POST(
  request: Request,
  context: { params: Promise<{ tenantCode: string }> },
) {
  const requestId = getRequestId(request);
  try {
    const { tenantCode } = await context.params;
    enforcePublicRateLimit(
      request,
      publicPortalRateLimitScope("candidate-register", tenantCode),
      PUBLIC_MUTATION_RATE_LIMIT,
    );
    const body = await readHiringJsonBody(request);
    const key = requireHiringIdempotencyKey(request, body);
    const input = stripClientRequestId(body);
    const registered = await registerCandidate(tenantCode, input, {
      idempotencyKey: key,
      scopeKey: `POST /api/v1/public/${tenantCode}/candidate/register`,
      requestId,
    });
    return hiringJsonResponse({ data: registered }, requestId, 201);
  } catch (error) {
    return hiringErrorResponse(error, requestId);
  }
}
