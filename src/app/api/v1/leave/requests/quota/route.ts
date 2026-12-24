import { getActor } from "@/lib/identity/actor";
import { domainError, getRequestId } from "@/lib/platform/errors";
import { listLeaveBalances } from "@/lib/attendance/leave-balances";
import {
  leaveErrorResponse,
  leaveJsonResponse,
  requireLeaveRouteActor,
} from "@/lib/attendance/leave-http";

export const dynamic = "force-dynamic";

function parseYear(value: string | null): number | undefined {
  if (!value || value.trim().length === 0) return undefined;
  if (!/^\d{4}$/.test(value.trim())) {
    throw domainError("VALIDATION_FAILED", { periodYear: "invalid" });
  }
  return Number(value.trim());
}

export async function GET(request: Request) {
  const requestId = getRequestId(request);
  try {
    const actor = requireLeaveRouteActor(await getActor(), requestId);
    const url = new URL(request.url);
    const result = await listLeaveBalances(actor, {
      employeeId: url.searchParams.get("employeeId") ?? undefined,
      leaveTypeId: url.searchParams.get("leaveTypeId") ?? undefined,
      periodYear: parseYear(url.searchParams.get("periodYear")),
    });
    return leaveJsonResponse(
      { data: result.data, asOf: result.asOf },
      requestId,
    );
  } catch (error) {
    return leaveErrorResponse(error, requestId);
  }
}
