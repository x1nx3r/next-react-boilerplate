import { getActor } from "@/lib/identity/actor";
import {
  performanceErrorResponse,
  performanceJsonResponse,
  readPerformanceJsonBody,
  requirePerformanceIdempotencyKey,
  requirePerformanceRouteActor,
  stripClientRequestId,
} from "@/lib/performance/http";
import { updateTalentReview } from "@/lib/performance/talent";
import { getTalentReview } from "@/lib/performance/queries";
import type { UpdateTalentReviewInput } from "@/lib/performance/schemas";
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
    const review = await getTalentReview(actor, reviewId);
    return performanceJsonResponse({ data: review }, requestId);
  } catch (error) {
    return performanceErrorResponse(error, requestId);
  }
}
export async function PATCH(
  request: Request,
  context: { params: Promise<{ reviewId: string }> },
) {
  const requestId = getRequestId(request);
  try {
    const actor = requirePerformanceRouteActor(await getActor(), requestId);
    const { reviewId } = await context.params;
    const body = await readPerformanceJsonBody(request);
    const idempotencyKey = requirePerformanceIdempotencyKey(request, body);
    const input = stripClientRequestId(body);
    const updated = await updateTalentReview(
      actor,
      reviewId,
      input as UpdateTalentReviewInput,
      {
        idempotencyKey,
        scopeKey: `PATCH /api/v1/performance/talent-reviews/${reviewId}`,
      },
    );
    return performanceJsonResponse({ data: updated }, requestId);
  } catch (error) {
    return performanceErrorResponse(error, requestId);
  }
}
