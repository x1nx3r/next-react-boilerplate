import { getRequestId } from "@/lib/platform/errors";
import {
  enforcePublicRateLimit,
  publicPortalRateLimitScope,
  hiringErrorResponse,
  hiringJsonResponse,
  PUBLIC_READ_RATE_LIMIT,
} from "@/lib/hiring/http";
import { listPublicVacancies } from "@/lib/hiring/vacancy-queries";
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
      publicPortalRateLimitScope("vacancies", tenantCode),
      PUBLIC_READ_RATE_LIMIT,
    );
    const url = new URL(request.url);
    const result = await listPublicVacancies(tenantCode, {
      q: url.searchParams.get("q") ?? undefined,
      cursor: url.searchParams.get("cursor") ?? undefined,
      limit: url.searchParams.get("limit") ?? undefined,
    });
    return hiringJsonResponse(result, requestId);
  } catch (error) {
    return hiringErrorResponse(error, requestId);
  }
}
