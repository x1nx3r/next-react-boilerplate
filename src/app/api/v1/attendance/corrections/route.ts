import { getActor } from "@/lib/identity/actor";
import { requirePermission } from "@/lib/identity/authorize";
import {
  parseLimitParam,
  parseOptionalEnum,
  parseOptionalQueryId,
} from "@/lib/attendance/http";
import { createCorrection } from "@/lib/attendance/corrections";
import { listAttendanceCorrections } from "@/lib/attendance/queries";
import {
  createCorrectionSchema,
  parseWithSchema,
  requireIdempotencyKey,
} from "@/lib/attendance/schemas";
import {
  errorResponse,
  jsonResponse,
  readJsonBody,
  requireRouteActor,
} from "@/lib/documents/http";
import { getPlatformPrisma } from "@/lib/platform/db";
import { getRequestId } from "@/lib/platform/errors";
import { hashRequest, withIdempotency } from "@/lib/platform/idempotency";
export const dynamic = "force-dynamic";
const CORRECTION_STATUSES = [
  "PENDING",
  "APPROVED",
  "REJECTED",
  "RETURNED",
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
    const result = await listAttendanceCorrections(actor, {
      employeeId: parseOptionalQueryId(url, "employeeId"),
      from: parseOptionalQueryId(url, "from"),
      to: parseOptionalQueryId(url, "to"),
      status: parseOptionalEnum(url, "status", CORRECTION_STATUSES),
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
    const body = await readJsonBody(request);
    const key = requireIdempotencyKey(request, body);
    const input = parseWithSchema(createCorrectionSchema, body);
    const result = await withIdempotency(
      getPlatformPrisma(),
      {
        tenantId: actor.tenantId,
        scopeKey: "POST /api/v1/attendance/corrections",
        key,
        requestHash: hashRequest({ actorUserId: actor.userId, body }),
      },
      async (tx) => ({
        status: 201,
        body: { data: await createCorrection(actor, input, { tx }) },
      }),
    );
    return jsonResponse(result.body, requestId, result.status);
  } catch (error) {
    return errorResponse(error, requestId);
  }
}
