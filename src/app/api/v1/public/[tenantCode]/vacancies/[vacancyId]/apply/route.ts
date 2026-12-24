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
import { submitApplication } from "@/lib/hiring/applications";
import { requirePortalCandidateSession } from "@/lib/hiring/portal-session";
export const dynamic = "force-dynamic";
export async function POST(
  request: Request,
  context: { params: Promise<{ tenantCode: string; vacancyId: string }> },
) {
  const requestId = getRequestId(request);
  try {
    const { tenantCode, vacancyId } = await context.params;
    enforcePublicRateLimit(
      request,
      publicPortalRateLimitScope("apply", tenantCode),
      PUBLIC_MUTATION_RATE_LIMIT,
    );
    const session = await requirePortalCandidateSession();
    const body = await readHiringJsonBody(request, { allowEmpty: true });
    const key = requireHiringIdempotencyKey(request, body);
    const input = stripClientRequestId(body);
    const application = await submitApplication(
      session,
      tenantCode,
      vacancyId,
      input,
      {
        idempotencyKey: key,
        scopeKey: `POST /api/v1/public/${tenantCode}/vacancies/${vacancyId}/apply`,
        requestId,
      },
    );
    return hiringJsonResponse({ data: application }, requestId, 201);
  } catch (error) {
    return hiringErrorResponse(error, requestId);
  }
}
