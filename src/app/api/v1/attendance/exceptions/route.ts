import { getActor } from "@/lib/identity/actor";
import { requirePermission } from "@/lib/identity/authorize";
import { parseOptionalEnum, parseOptionalQueryId } from "@/lib/attendance/http";
import { listAttendanceExceptions } from "@/lib/attendance/queries";
import {
  errorResponse,
  jsonResponse,
  requireRouteActor,
} from "@/lib/documents/http";
import { getRequestId } from "@/lib/platform/errors";
export const dynamic = "force-dynamic";
const EXCEPTION_STATUSES = [
  "OPEN",
  "PENDING",
  "APPROVED",
  "REJECTED",
  "CANCELLED",
] as const;
export async function GET(request: Request) {
  const requestId = getRequestId(request);
  try {
    const actor = {
      ...requireRouteActor(await getActor()),
      requestId,
    };
    requirePermission(actor, "hris.attendance.read", {
      tenantId: actor.tenantId,
    });
    const url = new URL(request.url);
    const exceptions = await listAttendanceExceptions(actor, {
      employeeId: parseOptionalQueryId(url, "employeeId"),
      workDate: parseOptionalQueryId(url, "workDate"),
      status: parseOptionalEnum(url, "status", EXCEPTION_STATUSES),
    });
    return jsonResponse({ data: exceptions, nextCursor: null }, requestId);
  } catch (error) {
    return errorResponse(error, requestId);
  }
}
