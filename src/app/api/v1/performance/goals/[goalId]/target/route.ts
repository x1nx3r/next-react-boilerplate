import { getActor } from "@/lib/identity/actor";
import {
  performanceErrorResponse,
  performanceJsonResponse,
  readPerformanceJsonBody,
  requirePerformanceIdempotencyKey,
  requirePerformanceRouteActor,
  stripClientRequestId,
} from "@/lib/performance/http";
import { changeGoalTarget } from "@/lib/performance/goals";
import type { ChangeGoalTargetInput } from "@/lib/performance/schemas";
import { getRequestId } from "@/lib/platform/errors";

export const dynamic = "force-dynamic";

export async function POST(
  request: Request,
  context: { params: Promise<{ goalId: string }> },
) {
  const requestId = getRequestId(request);
  try {
    const actor = requirePerformanceRouteActor(await getActor(), requestId);
    const { goalId } = await context.params;
    const body = await readPerformanceJsonBody(request);
    const idempotencyKey = requirePerformanceIdempotencyKey(request, body);
    const input = stripClientRequestId(body);
    const result = await changeGoalTarget(
      actor,
      goalId,
      input as ChangeGoalTargetInput,
      {
        idempotencyKey,
        scopeKey: `POST /api/v1/performance/goals/${goalId}/target`,
      },
    );
    return performanceJsonResponse({ data: result }, requestId);
  } catch (error) {
    return performanceErrorResponse(error, requestId);
  }
}
