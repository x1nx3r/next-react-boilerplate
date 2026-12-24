import { getActor } from "@/lib/identity/actor";
import {
  performanceErrorResponse,
  performanceJsonResponse,
  readPerformanceJsonBody,
  requirePerformanceIdempotencyKey,
  requirePerformanceRouteActor,
  stripClientRequestId,
} from "@/lib/performance/http";
import { updateDevelopmentPlan } from "@/lib/performance/development";
import { getDevelopmentPlan } from "@/lib/performance/queries";
import type { UpdateDevelopmentPlanInput } from "@/lib/performance/schemas";
import { getRequestId } from "@/lib/platform/errors";
export const dynamic = "force-dynamic";
export async function GET(
  request: Request,
  context: { params: Promise<{ planId: string }> },
) {
  const requestId = getRequestId(request);
  try {
    const actor = requirePerformanceRouteActor(await getActor(), requestId);
    const { planId } = await context.params;
    const plan = await getDevelopmentPlan(actor, planId);
    return performanceJsonResponse({ data: plan }, requestId);
  } catch (error) {
    return performanceErrorResponse(error, requestId);
  }
}
export async function PATCH(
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
    const updated = await updateDevelopmentPlan(
      actor,
      planId,
      input as UpdateDevelopmentPlanInput,
      {
        idempotencyKey,
        scopeKey: `PATCH /api/v1/performance/development-plans/${planId}`,
      },
    );
    return performanceJsonResponse({ data: updated }, requestId);
  } catch (error) {
    return performanceErrorResponse(error, requestId);
  }
}
