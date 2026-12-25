import { getActor } from "@/lib/identity/actor";
import { requirePermission } from "@/lib/identity/authorize";
import {
  parseLimitParam,
  parseOptionalEnum,
  parseOptionalQueryId,
} from "@/lib/attendance/http";
import { ingestAttendanceEvents } from "@/lib/attendance/events";
import { listAttendanceEvents } from "@/lib/attendance/queries";
import { requireIdempotencyKey } from "@/lib/attendance/schemas";
import {
  errorResponse,
  jsonResponse,
  readJsonBody,
  requireRouteActor,
} from "@/lib/documents/http";
import { getPlatformPrisma } from "@/lib/platform/db";
import { domainError, getRequestId } from "@/lib/platform/errors";
import { hashRequest, withIdempotency } from "@/lib/platform/idempotency";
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
    // Attendance ingestion hashes the full payload including any own
    // __proto__ key so a changed payload conflicts instead of replaying; the
    // command only reads `events` and never merges the body object.
    const body = await readJsonBody(request, { allowPrototypeKeys: true });
    const key = requireIdempotencyKey(request, body);
    const events = (body as { events?: unknown }).events;
    if (!Array.isArray(events)) {
      throw domainError("VALIDATION_FAILED", {
        events: "must_be_an_array",
      });
    }
    const result = await withIdempotency(
      getPlatformPrisma(),
      {
        tenantId: actor.tenantId,
        scopeKey: "POST /api/v1/attendance/events",
        key,
        requestHash: hashRequest({ actorUserId: actor.userId, body }),
      },
      async (tx) => ({
        status: 200,
        body: {
          data: await ingestAttendanceEvents(actor, { events }, { tx }),
        },
      }),
    );
    return jsonResponse(result.body, requestId, result.status);
  } catch (error) {
    return errorResponse(error, requestId);
  }
}
