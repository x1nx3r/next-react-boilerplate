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
import { getShift } from "@/lib/attendance/queries";
import {
  parseWithSchema,
  requireIdempotencyKey,
  updateShiftSchema,
} from "@/lib/attendance/schemas";
import { archiveShift, updateShift } from "@/lib/attendance/shifts";
export const dynamic = "force-dynamic";
export async function GET(
  request: Request,
  context: { params: Promise<{ shiftId: string }> },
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
    const { shiftId } = await context.params;
    const shift = await getShift(actor, shiftId);
    return jsonResponse({ data: shift }, requestId);
  } catch (error) {
    return errorResponse(error, requestId);
  }
}
export async function PATCH(
  request: Request,
  context: { params: Promise<{ shiftId: string }> },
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
    const { shiftId } = await context.params;
    const body = await readJsonBody(request);
    const key = requireIdempotencyKey(request, body);
    const input = parseWithSchema(updateShiftSchema, body);
    const result = await withIdempotency(
      getPlatformPrisma(),
      {
        tenantId: actor.tenantId,
        scopeKey: `PATCH /api/v1/attendance/shifts/${shiftId}`,
        key,
        requestHash: hashRequest(body),
      },
      async (tx) => {
        const shift = await updateShift(actor, shiftId, input, tx);
        return { status: 200, body: { data: shift } };
      },
    );
    return jsonResponse(result.body, requestId, result.status);
  } catch (error) {
    return errorResponse(error, requestId);
  }
}
export async function DELETE(
  request: Request,
  context: { params: Promise<{ shiftId: string }> },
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
    const { shiftId } = await context.params;
    const body = await readOptionalJsonBody(request);
    const key = requireIdempotencyKey(request, body);
    const result = await withIdempotency(
      getPlatformPrisma(),
      {
        tenantId: actor.tenantId,
        scopeKey: `DELETE /api/v1/attendance/shifts/${shiftId}`,
        key,
        requestHash: hashRequest(body),
      },
      async (tx) => {
        const shift = await archiveShift(actor, shiftId, tx);
        return { status: 200, body: { data: shift } };
      },
    );
    return jsonResponse(result.body, requestId, result.status);
  } catch (error) {
    return errorResponse(error, requestId);
  }
}
