import { getActor } from "@/lib/identity/actor";
import { domainError, getRequestId } from "@/lib/platform/errors";
import {
  listLeaveRequests,
  submitLeave,
} from "@/lib/attendance/leave-requests";
import {
  leaveErrorResponse,
  leaveJsonResponse,
  readLeaveJsonBody,
  requireLeaveIdempotencyKey,
  requireLeaveRouteActor,
  stripLeaveClientRequestId,
} from "@/lib/attendance/leave-http";
import type { CreateLeaveRequestInput } from "@/lib/attendance/leave-request-schemas";

export const dynamic = "force-dynamic";

function parseLimit(value: string | null): number | undefined {
  if (value === null || value.trim().length === 0) return undefined;
  if (!/^\d+$/.test(value.trim())) {
    throw domainError("VALIDATION_FAILED", { limit: "invalid_limit" });
  }
  return Number(value.trim());
}

export async function GET(request: Request) {
  const requestId = getRequestId(request);
  try {
    const actor = requireLeaveRouteActor(await getActor(), requestId);
    const url = new URL(request.url);
    const result = await listLeaveRequests(actor, {
      status: url.searchParams.get("status") ?? undefined,
      employeeId: url.searchParams.get("employeeId") ?? undefined,
      leaveTypeId: url.searchParams.get("leaveTypeId") ?? undefined,
      from: url.searchParams.get("from") ?? undefined,
      to: url.searchParams.get("to") ?? undefined,
      limit: parseLimit(url.searchParams.get("limit")),
      cursor: url.searchParams.get("cursor") ?? undefined,
    });
    return leaveJsonResponse(
      { data: result.data, nextCursor: result.nextCursor },
      requestId,
    );
  } catch (error) {
    return leaveErrorResponse(error, requestId);
  }
}

export async function POST(request: Request) {
  const requestId = getRequestId(request);
  try {
    const actor = requireLeaveRouteActor(await getActor(), requestId);
    const body = await readLeaveJsonBody(request);
    const idempotencyKey = requireLeaveIdempotencyKey(request, body);
    const input = stripLeaveClientRequestId(body);
    const created = await submitLeave(actor, input as CreateLeaveRequestInput, {
      idempotencyKey,
      scopeKey: "POST /api/v1/leave/requests",
    });
    return leaveJsonResponse({ data: created }, requestId, 201);
  } catch (error) {
    return leaveErrorResponse(error, requestId);
  }
}
