import { getActor } from "@/lib/identity/actor";
import { getRequestId } from "@/lib/platform/errors";
import { decideLeave } from "@/lib/attendance/leave-requests";
import {
  leaveErrorResponse,
  leaveJsonResponse,
  readLeaveJsonBody,
  requireLeaveIdempotencyKey,
  requireLeaveRouteActor,
  stripLeaveClientRequestId,
} from "@/lib/attendance/leave-http";
import type { DecideLeaveRequestInput } from "@/lib/attendance/leave-request-schemas";

export const dynamic = "force-dynamic";

async function handleDecision(
  request: Request,
  context: { params: Promise<{ requestId: string }> },
) {
  const requestId = getRequestId(request);
  try {
    const actor = requireLeaveRouteActor(await getActor(), requestId);
    const params = await context.params;
    const body = await readLeaveJsonBody(request);
    const idempotencyKey = requireLeaveIdempotencyKey(request, body);
    const input = stripLeaveClientRequestId(body);
    const decided = await decideLeave(
      actor,
      params.requestId,
      input as DecideLeaveRequestInput,
      {
        idempotencyKey,
        scopeKey: `PATCH /api/v1/leave/requests/${params.requestId}/decision`,
      },
    );
    return leaveJsonResponse({ data: decided }, requestId);
  } catch (error) {
    return leaveErrorResponse(error, requestId);
  }
}

export const PATCH = handleDecision;
export const POST = handleDecision;
