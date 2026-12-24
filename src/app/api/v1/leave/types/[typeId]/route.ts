import { getActor } from "@/lib/identity/actor";
import { getRequestId } from "@/lib/platform/errors";
import {
  deactivateLeaveType,
  getLeaveType,
  updateLeaveType,
} from "@/lib/attendance/leave-types";
import {
  leaveErrorResponse,
  leaveJsonResponse,
  readLeaveJsonBody,
  readOptionalLeaveJsonBody,
  requireLeaveIdempotencyKey,
  requireLeaveRouteActor,
  stripLeaveClientRequestId,
} from "@/lib/attendance/leave-http";
import type { UpdateLeaveTypeInput } from "@/lib/attendance/leave-schemas";
export const dynamic = "force-dynamic";
export async function GET(
  request: Request,
  context: { params: Promise<{ typeId: string }> },
) {
  const requestId = getRequestId(request);
  try {
    const actor = requireLeaveRouteActor(await getActor(), requestId);
    const { typeId } = await context.params;
    const leaveType = await getLeaveType(actor, typeId);
    return leaveJsonResponse({ data: leaveType }, requestId);
  } catch (error) {
    return leaveErrorResponse(error, requestId);
  }
}
export async function PATCH(
  request: Request,
  context: { params: Promise<{ typeId: string }> },
) {
  const requestId = getRequestId(request);
  try {
    const actor = requireLeaveRouteActor(await getActor(), requestId);
    const { typeId } = await context.params;
    const body = await readLeaveJsonBody(request);
    const idempotencyKey = requireLeaveIdempotencyKey(request, body);
    const input = stripLeaveClientRequestId(body);
    const updated = await updateLeaveType(
      actor,
      typeId,
      input as UpdateLeaveTypeInput,
      { idempotencyKey, scopeKey: `PATCH /api/v1/leave/types/${typeId}` },
    );
    return leaveJsonResponse({ data: updated }, requestId);
  } catch (error) {
    return leaveErrorResponse(error, requestId);
  }
}
export async function DELETE(
  request: Request,
  context: { params: Promise<{ typeId: string }> },
) {
  const requestId = getRequestId(request);
  try {
    const actor = requireLeaveRouteActor(await getActor(), requestId);
    const { typeId } = await context.params;
    const body = await readOptionalLeaveJsonBody(request);
    const idempotencyKey = requireLeaveIdempotencyKey(request, body);
    const requestBody = stripLeaveClientRequestId(body);
    const deactivated = await deactivateLeaveType(actor, typeId, {
      idempotencyKey,
      scopeKey: `DELETE /api/v1/leave/types/${typeId}`,
      requestBody,
    });
    return leaveJsonResponse({ data: deactivated }, requestId);
  } catch (error) {
    return leaveErrorResponse(error, requestId);
  }
}
