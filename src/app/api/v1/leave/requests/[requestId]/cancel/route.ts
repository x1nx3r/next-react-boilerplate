import { getActor } from "@/lib/identity/actor";
import { getRequestId } from "@/lib/platform/errors";
import { cancelLeave } from "@/lib/attendance/leave-requests";
import {
  leaveErrorResponse,
  leaveJsonResponse,
  readOptionalLeaveJsonBody,
  requireLeaveIdempotencyKey,
  requireLeaveRouteActor,
  stripLeaveClientRequestId,
} from "@/lib/attendance/leave-http";
import type { CancelLeaveRequestInput } from "@/lib/attendance/leave-request-schemas";

export const dynamic = "force-dynamic";

export async function POST(
  request: Request,
  context: { params: Promise<{ requestId: string }> },
) {
  const requestId = getRequestId(request);
  try {
    const actor = requireLeaveRouteActor(await getActor(), requestId);
    const params = await context.params;
    const body = await readOptionalLeaveJsonBody(request);
    const idempotencyKey = requireLeaveIdempotencyKey(request, body);
    const input = stripLeaveClientRequestId(body);
    const cancelled = await cancelLeave(
      actor,
      params.requestId,
      input as CancelLeaveRequestInput,
      {
        idempotencyKey,
        scopeKey: `POST /api/v1/leave/requests/${params.requestId}/cancel`,
      },
    );
    return leaveJsonResponse({ data: cancelled }, requestId);
  } catch (error) {
    return leaveErrorResponse(error, requestId);
  }
}
