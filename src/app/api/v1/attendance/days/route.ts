import { getActor } from "@/lib/identity/actor";
import { requirePermission } from "@/lib/identity/authorize";
import {
  parseLimitParam,
  parseOptionalEnum,
  parseOptionalQueryId,
} from "@/lib/attendance/http";
import { listAttendanceDays } from "@/lib/attendance/queries";
import {
  errorResponse,
  jsonResponse,
  requireRouteActor,
} from "@/lib/documents/http";
import { getRequestId } from "@/lib/platform/errors";
export const dynamic = "force-dynamic";
const DAY_STATUSES = [
  "PRESENT",
  "LATE",
  "ABSENT",
  "LEAVE",
  "HOLIDAY",
  "EXCEPTION",
  "PENDING",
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
    const result = await listAttendanceDays(actor, {
      employeeId: parseOptionalQueryId(url, "employeeId"),
      from: parseOptionalQueryId(url, "from"),
      to: parseOptionalQueryId(url, "to"),
      status: parseOptionalEnum(url, "status", DAY_STATUSES),
      limit: parseLimitParam(url),
      cursor: parseOptionalQueryId(url, "cursor"),
    });
    return jsonResponse(result, requestId);
  } catch (error) {
    return errorResponse(error, requestId);
  }
}
