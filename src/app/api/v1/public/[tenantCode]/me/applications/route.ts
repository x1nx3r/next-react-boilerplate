import { getRequestId } from "@/lib/platform/errors";
import {
  enforcePublicRateLimit,
  publicPortalRateLimitScope,
  hiringErrorResponse,
  hiringJsonResponse,
  PUBLIC_READ_RATE_LIMIT,
} from "@/lib/hiring/http";
import { listMyApplications } from "@/lib/hiring/application-queries";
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
      publicPortalRateLimitScope("my-applications", tenantCode),
      PUBLIC_READ_RATE_LIMIT,
    );
    const session = await requirePortalCandidateSession();
    const url = new URL(request.url);
    const result = await listMyApplications(session, tenantCode, {
      cursor: url.searchParams.get("cursor") ?? undefined,
      limit: url.searchParams.get("limit") ?? undefined,
    });
    return hiringJsonResponse(result, requestId);
  } catch (error) {
    return hiringErrorResponse(error, requestId);
  }
}
