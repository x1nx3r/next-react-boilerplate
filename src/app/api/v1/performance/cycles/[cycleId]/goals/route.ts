import { getActor } from "@/lib/identity/actor";
import {
  performanceErrorResponse,
  performanceJsonResponse,
  readPerformanceJsonBody,
  requirePerformanceIdempotencyKey,
  requirePerformanceRouteActor,
  stripClientRequestId,
} from "@/lib/performance/http";
import { setGoals } from "@/lib/performance/goals";
import { listGoals } from "@/lib/performance/queries";
import type { SetGoalsInput } from "@/lib/performance/schemas";
import { getRequestId } from "@/lib/platform/errors";

export const dynamic = "force-dynamic";

function parseLimit(value: string | null): number | undefined {
  if (!value || !/^\d+$/.test(value)) return undefined;
  const parsed = Number(value);
  return Number.isFinite(parsed) && parsed > 0 ? parsed : undefined;
}

export async function GET(
  request: Request,
  context: { params: Promise<{ cycleId: string }> },
) {
  const requestId = getRequestId(request);
  try {
    const actor = requirePerformanceRouteActor(await getActor(), requestId);
    const { cycleId } = await context.params;
    const url = new URL(request.url);
    const result = await listGoals(actor, {
      cycleId,
      employeeId: url.searchParams.get("employeeId") ?? undefined,
      cursor: url.searchParams.get("cursor") ?? undefined,
      limit: parseLimit(url.searchParams.get("limit")),
    });
    return performanceJsonResponse(
      { data: result.data, nextCursor: result.nextCursor },
      requestId,
    );
  } catch (error) {
    return performanceErrorResponse(error, requestId);
  }
}

export async function POST(
  request: Request,
  context: { params: Promise<{ cycleId: string }> },
) {
  const requestId = getRequestId(request);
  try {
    const actor = requirePerformanceRouteActor(await getActor(), requestId);
    const { cycleId } = await context.params;
    const body = await readPerformanceJsonBody(request);
    const idempotencyKey = requirePerformanceIdempotencyKey(request, body);
    const input = { ...stripClientRequestId(body), cycleId };
    const result = await setGoals(actor, input as SetGoalsInput, {
      idempotencyKey,
      scopeKey: `POST /api/v1/performance/cycles/${cycleId}/goals`,
    });
    return performanceJsonResponse({ data: result }, requestId, 201);
  } catch (error) {
    return performanceErrorResponse(error, requestId);
  }
}
