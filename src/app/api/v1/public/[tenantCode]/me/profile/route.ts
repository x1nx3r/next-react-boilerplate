import { getRequestId } from "@/lib/platform/errors";
import {
  enforcePublicRateLimit,
  publicPortalRateLimitScope,
  hiringErrorResponse,
  hiringJsonResponse,
  PUBLIC_MUTATION_RATE_LIMIT,
  PUBLIC_READ_RATE_LIMIT,
  readHiringJsonBody,
  requireHiringIdempotencyKey,
  stripClientRequestId,
} from "@/lib/hiring/http";
import {
  getCandidateProfile,
  updateCandidateProfile,
} from "@/lib/hiring/candidates";
import { requirePortalCandidateSession } from "@/lib/hiring/portal-session";
export const dynamic = "force-dynamic";
export async function GET(
  request: Request,
  context: { params: Promise<{ tenantCode: string }> },
) {
  const requestId = getRequestId(request);
  try {
    const { tenantCode } = await context.params;
    enforcePublicRateLimit(
      request,
      publicPortalRateLimitScope("profile", tenantCode),
      PUBLIC_READ_RATE_LIMIT,
    );
    const session = await requirePortalCandidateSession();
    const profile = await getCandidateProfile(session, tenantCode);
    return hiringJsonResponse({ data: profile }, requestId);
  } catch (error) {
    return hiringErrorResponse(error, requestId);
  }
}
export async function PATCH(
  request: Request,
  context: { params: Promise<{ tenantCode: string }> },
) {
  const requestId = getRequestId(request);
  try {
    const { tenantCode } = await context.params;
    enforcePublicRateLimit(
      request,
      publicPortalRateLimitScope("profile-update", tenantCode),
      PUBLIC_MUTATION_RATE_LIMIT,
    );
    const session = await requirePortalCandidateSession();
    const body = await readHiringJsonBody(request);
    const key = requireHiringIdempotencyKey(request, body);
    const input = stripClientRequestId(body);
    const profile = await updateCandidateProfile(session, tenantCode, input, {
      idempotencyKey: key,
      scopeKey: `PATCH /api/v1/public/${tenantCode}/me/profile`,
      requestId,
    });
    return hiringJsonResponse({ data: profile }, requestId);
  } catch (error) {
    return hiringErrorResponse(error, requestId);
  }
}
