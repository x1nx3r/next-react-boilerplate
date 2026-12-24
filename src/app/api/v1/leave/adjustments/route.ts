import { getActor } from "@/lib/identity/actor";
import { domainError, getRequestId } from "@/lib/platform/errors";
import {
  adjustLeaveBalance,
  listLeaveAdjustments,
} from "@/lib/attendance/leave-balances";
import {
  leaveErrorResponse,
  leaveJsonResponse,
  readLeaveJsonBody,
  requireLeaveIdempotencyKey,
  requireLeaveRouteActor,
  stripLeaveClientRequestId,
} from "@/lib/attendance/leave-http";
import type { AdjustLeaveBalanceInput } from "@/lib/attendance/leave-schemas";
export const dynamic = "force-dynamic";
function parseYear(value: string | null): number | undefined {
  if (!value || value.trim().length === 0) return undefined;
  if (!/^\d{4}$/.test(value)) {
    throw domainError("VALIDATION_FAILED", { periodYear: "invalid" });
  }
  return Number(value);
}
export async function GET(request: Request) {
  const requestId = getRequestId(request);
  try {
    const actor = requireLeaveRouteActor(await getActor(), requestId);
    const url = new URL(request.url);
    const result = await listLeaveAdjustments(actor, {
      employeeId: url.searchParams.get("employeeId") ?? undefined,
      leaveTypeId: url.searchParams.get("leaveTypeId") ?? undefined,
      periodYear: parseYear(url.searchParams.get("periodYear")),
    });
    return leaveJsonResponse({ data: result.data }, requestId);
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
    const adjusted = await adjustLeaveBalance(
      actor,
      input as AdjustLeaveBalanceInput,
      { idempotencyKey, scopeKey: "POST /api/v1/leave/adjustments" },
    );
    return leaveJsonResponse({ data: adjusted }, requestId, 201);
  } catch (error) {
    return leaveErrorResponse(error, requestId);
  }
}
