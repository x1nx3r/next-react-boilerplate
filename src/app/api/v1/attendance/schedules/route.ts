import { getActor } from "@/lib/identity/actor";
import { requirePermission } from "@/lib/identity/authorize";
import {
  errorResponse,
  jsonResponse,
  readJsonBody,
  requireRouteActor,
} from "@/lib/documents/http";
import { getPlatformPrisma } from "@/lib/platform/db";
import { getRequestId } from "@/lib/platform/errors";
import { hashRequest, withIdempotency } from "@/lib/platform/idempotency";
import {
  parseActiveParam,
  parseOptionalEnum,
  parseOptionalQueryId,
} from "@/lib/attendance/http";
import { listSchedules } from "@/lib/attendance/queries";
import {
  createScheduleSchema,
  parseWithSchema,
  requireIdempotencyKey,
} from "@/lib/attendance/schemas";
import { createSchedule } from "@/lib/attendance/schedules";
export const dynamic = "force-dynamic";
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
    const scopeType = parseOptionalEnum(url, "scopeType", [
      "EMPLOYEE",
      "ORG_UNIT",
      "COMPANY",
    ]);
    const schedules = await listSchedules(actor, {
      companyId: parseOptionalQueryId(url, "companyId"),
      employeeId: parseOptionalQueryId(url, "employeeId"),
      orgUnitId: parseOptionalQueryId(url, "orgUnitId"),
      shiftId: parseOptionalQueryId(url, "shiftId"),
      scopeType,
      active: parseActiveParam(url),
    });
    return jsonResponse({ data: schedules, nextCursor: null }, requestId);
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
    requirePermission(actor, "hris.attendance.schedule.manage", {
      tenantId: actor.tenantId,
    });
    const body = await readJsonBody(request);
    const key = requireIdempotencyKey(request, body);
    const input = parseWithSchema(createScheduleSchema, body);
    const result = await withIdempotency(
      getPlatformPrisma(),
      {
        tenantId: actor.tenantId,
        scopeKey: "POST /api/v1/attendance/schedules",
        key,
        requestHash: hashRequest(body),
      },
      async (tx) => {
        const schedule = await createSchedule(actor, input, tx);
        return { status: 201, body: { data: schedule } };
      },
    );
    return jsonResponse(result.body, requestId, result.status);
  } catch (error) {
    return errorResponse(error, requestId);
  }
}
