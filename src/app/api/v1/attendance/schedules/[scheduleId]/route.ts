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
import { readOptionalJsonBody } from "@/lib/attendance/http";
import { getSchedule } from "@/lib/attendance/queries";
import {
  parseWithSchema,
  requireIdempotencyKey,
  updateScheduleSchema,
} from "@/lib/attendance/schemas";
import { archiveSchedule, updateSchedule } from "@/lib/attendance/schedules";
export const dynamic = "force-dynamic";
export async function GET(
  request: Request,
  context: { params: Promise<{ scheduleId: string }> },
) {
  const requestId = getRequestId(request);
  try {
    const actor = {
      ...requireRouteActor(await getActor()),
      requestId,
    };
    requirePermission(actor, "hris.attendance.read", {
      tenantId: actor.tenantId,
    });
    const { scheduleId } = await context.params;
    const schedule = await getSchedule(actor, scheduleId);
    return jsonResponse({ data: schedule }, requestId);
  } catch (error) {
    return errorResponse(error, requestId);
  }
}
export async function PATCH(
  request: Request,
  context: { params: Promise<{ scheduleId: string }> },
) {
  const requestId = getRequestId(request);
  try {
    const actor = {
      ...requireRouteActor(await getActor()),
      requestId,
    };
    requirePermission(actor, "hris.attendance.schedule.manage", {
      tenantId: actor.tenantId,
    });
    const { scheduleId } = await context.params;
    const body = await readJsonBody(request);
    const key = requireIdempotencyKey(request, body);
    const input = parseWithSchema(updateScheduleSchema, body);
    const result = await withIdempotency(
      getPlatformPrisma(),
      {
        tenantId: actor.tenantId,
        scopeKey: `PATCH /api/v1/attendance/schedules/${scheduleId}`,
        key,
        requestHash: hashRequest(body),
      },
      async (tx) => {
        const schedule = await updateSchedule(actor, scheduleId, input, tx);
        return { status: 200, body: { data: schedule } };
      },
    );
    return jsonResponse(result.body, requestId, result.status);
  } catch (error) {
    return errorResponse(error, requestId);
  }
}
export async function DELETE(
  request: Request,
  context: { params: Promise<{ scheduleId: string }> },
) {
  const requestId = getRequestId(request);
  try {
    const actor = {
      ...requireRouteActor(await getActor()),
      requestId,
    };
    requirePermission(actor, "hris.attendance.schedule.manage", {
      tenantId: actor.tenantId,
    });
    const { scheduleId } = await context.params;
    const body = await readOptionalJsonBody(request);
    const key = requireIdempotencyKey(request, body);
    const result = await withIdempotency(
      getPlatformPrisma(),
      {
        tenantId: actor.tenantId,
        scopeKey: `DELETE /api/v1/attendance/schedules/${scheduleId}`,
        key,
        requestHash: hashRequest(body),
      },
      async (tx) => {
        const schedule = await archiveSchedule(actor, scheduleId, tx);
        return { status: 200, body: { data: schedule } };
      },
    );
    return jsonResponse(result.body, requestId, result.status);
  } catch (error) {
    return errorResponse(error, requestId);
  }
}
