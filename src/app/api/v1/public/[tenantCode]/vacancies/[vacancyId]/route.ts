import { getRequestId } from "@/lib/platform/errors";
import {
  enforcePublicRateLimit,
  publicPortalRateLimitScope,
  hiringErrorResponse,
  hiringJsonResponse,
  PUBLIC_READ_RATE_LIMIT,
} from "@/lib/hiring/http";
import { getPublicVacancy } from "@/lib/hiring/vacancy-queries";
export const dynamic = "force-dynamic";
export async function GET(
  request: Request,
  context: { params: Promise<{ tenantCode: string; vacancyId: string }> },
) {
  const requestId = getRequestId(request);
  try {
    const { tenantCode, vacancyId } = await context.params;
    enforcePublicRateLimit(
      request,
      publicPortalRateLimitScope("vacancy-detail", tenantCode),
      PUBLIC_READ_RATE_LIMIT,
    );
    const vacancy = await getPublicVacancy(tenantCode, vacancyId);
    return hiringJsonResponse({ data: vacancy }, requestId);
  } catch (error) {
    return hiringErrorResponse(error, requestId);
  }
}
