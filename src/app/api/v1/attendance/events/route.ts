import { getActor } from "@/lib/identity/actor";
import { requirePermission } from "@/lib/identity/authorize";
import {
  parseLimitParam,
  parseOptionalEnum,
  parseOptionalQueryId,
} from "@/lib/attendance/http";
import { ingestAttendanceEvents } from "@/lib/attendance/events";
import { listAttendanceEvents } from "@/lib/attendance/queries";
import {
  errorResponse,
  jsonResponse,
  readJsonBody,
  requireRouteActor,
} from "@/lib/documents/http";
import { domainError, getRequestId } from "@/lib/platform/errors";
export const dynamic = "force-dynamic";
const EVENT_TYPES = ["CLOCK_IN", "CLOCK_OUT"] as const;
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
    const result = await listAttendanceEvents(actor, {
      employeeId: parseOptionalQueryId(url, "employeeId"),
      from: parseOptionalQueryId(url, "from"),
      to: parseOptionalQueryId(url, "to"),
      eventType: parseOptionalEnum(url, "eventType", EVENT_TYPES),
      limit: parseLimitParam(url),
      cursor: parseOptionalQueryId(url, "cursor"),
    });
    return jsonResponse(result, requestId);
  } catch (error) {
    return errorResponse(error, requestId);
  }
}
export async function POST(request: Request) {
  const requestId = getRequestId(request);
  try {
    const actor = {
      ...requireRouteActor(await getActor()),
      requestId,
    };
    requirePermission(actor, "hris.attendance.event.ingest", {
      tenantId: actor.tenantId,
    });
    const body = await readJsonBody(request);
    const events = (body as { events?: unknown }).events;
    if (!Array.isArray(events)) {
      throw domainError("VALIDATION_FAILED", {
        events: "must_be_an_array",
      });
    }
    const result = await ingestAttendanceEvents(actor, { events });
    return jsonResponse({ data: result }, requestId);
  } catch (error) {
    return errorResponse(error, requestId);
  }
}
