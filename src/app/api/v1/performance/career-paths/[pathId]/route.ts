import { getActor } from "@/lib/identity/actor";
import {
  performanceErrorResponse,
  performanceJsonResponse,
  readPerformanceJsonBody,
  requirePerformanceIdempotencyKey,
  requirePerformanceRouteActor,
  stripClientRequestId,
} from "@/lib/performance/http";
import { upsertCareerPath } from "@/lib/performance/career";
import { getCareerPath } from "@/lib/performance/queries";
import type { UpsertCareerPathInput } from "@/lib/performance/schemas";
import { getRequestId } from "@/lib/platform/errors";
export const dynamic = "force-dynamic";
export async function GET(
  request: Request,
  context: { params: Promise<{ pathId: string }> },
) {
  const requestId = getRequestId(request);
  try {
    const actor = requirePerformanceRouteActor(await getActor(), requestId);
    const { pathId } = await context.params;
    const path = await getCareerPath(actor, pathId);
    return performanceJsonResponse({ data: path }, requestId);
  } catch (error) {
    return performanceErrorResponse(error, requestId);
  }
}
export async function PATCH(
  request: Request,
  context: { params: Promise<{ pathId: string }> },
) {
  const requestId = getRequestId(request);
  try {
    const actor = requirePerformanceRouteActor(await getActor(), requestId);
    const { pathId } = await context.params;
    const body = await readPerformanceJsonBody(request);
    const idempotencyKey = requirePerformanceIdempotencyKey(request, body);
    const input = stripClientRequestId(body);
    const updated = await upsertCareerPath(
      actor,
      { ...(input as UpsertCareerPathInput), id: pathId },
      {
        idempotencyKey,
        scopeKey: `PATCH /api/v1/performance/career-paths/${pathId}`,
      },
    );
    return performanceJsonResponse({ data: updated }, requestId);
  } catch (error) {
    return performanceErrorResponse(error, requestId);
  }
}
