import { getActor } from "@/lib/identity/actor";
import {
  performanceErrorResponse,
  performanceJsonResponse,
  readPerformanceJsonBody,
  requirePerformanceIdempotencyKey,
  requirePerformanceRouteActor,
  stripClientRequestId,
} from "@/lib/performance/http";
import { submitDevelopmentPlan } from "@/lib/performance/development";
import { getRequestId } from "@/lib/platform/errors";
export const dynamic = "force-dynamic";
export async function POST(
  request: Request,
  context: { params: Promise<{ planId: string }> },
) {
  const requestId = getRequestId(request);
  try {
    const actor = requirePerformanceRouteActor(await getActor(), requestId);
    const { planId } = await context.params;
    const body = await readPerformanceJsonBody(request);
    const idempotencyKey = requirePerformanceIdempotencyKey(request, body);
    const input = stripClientRequestId(body);
    const result = await submitDevelopmentPlan(actor, planId, {
      idempotencyKey,
      scopeKey: `POST /api/v1/performance/development-plans/${planId}/submit`,
    });
    void input;
    return performanceJsonResponse({ data: result }, requestId);
  } catch (error) {
    return performanceErrorResponse(error, requestId);
  }
}
