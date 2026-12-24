import { getActor } from "@/lib/identity/actor";
import {
  performanceErrorResponse,
  performanceJsonResponse,
  requirePerformanceRouteActor,
} from "@/lib/performance/http";
import { getReview } from "@/lib/performance/queries";
import { getRequestId } from "@/lib/platform/errors";

export const dynamic = "force-dynamic";

export async function GET(
  request: Request,
  context: { params: Promise<{ reviewId: string }> },
) {
  const requestId = getRequestId(request);
  try {
    const actor = requirePerformanceRouteActor(await getActor(), requestId);
    const { reviewId } = await context.params;
    const review = await getReview(actor, reviewId);
    return performanceJsonResponse({ data: review }, requestId);
  } catch (error) {
    return performanceErrorResponse(error, requestId);
  }
}
