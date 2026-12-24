import { getActor } from "@/lib/identity/actor";
import { getRequestId } from "@/lib/platform/errors";
import { getLeaveRequest } from "@/lib/attendance/leave-requests";
import {
  leaveErrorResponse,
  leaveJsonResponse,
  requireLeaveRouteActor,
} from "@/lib/attendance/leave-http";

export const dynamic = "force-dynamic";

export async function GET(
  request: Request,
  context: { params: Promise<{ requestId: string }> },
) {
  const requestId = getRequestId(request);
  try {
    const actor = requireLeaveRouteActor(await getActor(), requestId);
    const params = await context.params;
    const leaveRequest = await getLeaveRequest(actor, params.requestId);
    return leaveJsonResponse({ data: leaveRequest }, requestId);
  } catch (error) {
    return leaveErrorResponse(error, requestId);
  }
}
