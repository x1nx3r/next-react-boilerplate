import { getActor } from "@/lib/identity/actor";
import { readAttendanceRequest } from "@/lib/attendance/http";
import { checkOut } from "@/lib/attendance/events";
import {
  checkPunchSchema,
  parseWithSchema,
  requireIdempotencyKey,
} from "@/lib/attendance/schemas";
import {
  errorResponse,
  jsonResponse,
  requireRouteActor,
} from "@/lib/documents/http";
import { getPlatformPrisma } from "@/lib/platform/db";
import { getRequestId } from "@/lib/platform/errors";
import { hashRequest, withIdempotency } from "@/lib/platform/idempotency";
export const dynamic = "force-dynamic";
export async function POST(request: Request) {
  const requestId = getRequestId(request);
  try {
    const actor = {
      ...requireRouteActor(await getActor()),
      requestId,
    };
    const { body, photo } = await readAttendanceRequest(request);
    const key = requireIdempotencyKey(request, body);
    const input = parseWithSchema(checkPunchSchema, body);
    const requestHash = hashRequest({
      actorUserId: actor.userId,
      body,
      photo: photo
        ? {
            fileName: photo.fileName,
            mimeType: photo.mimeType,
            size: photo.bytes.byteLength,
          }
        : null,
    });
    const result = await withIdempotency(
      getPlatformPrisma(),
      {
        tenantId: actor.tenantId,
        scopeKey: "POST /api/v1/attendance/check-out",
        key,
        requestHash,
      },
      async (tx) => ({
        status: 201,
        body: { data: await checkOut(actor, input, { key, photo, tx }) },
      }),
    );
    return jsonResponse(result.body, requestId, result.status);
  } catch (error) {
    return errorResponse(error, requestId);
  }
}
