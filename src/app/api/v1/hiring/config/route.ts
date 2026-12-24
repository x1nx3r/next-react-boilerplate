import { getActor } from "@/lib/identity/actor";
import { getRequestId } from "@/lib/platform/errors";
import {
  hiringErrorResponse,
  hiringJsonResponse,
  readHiringJsonBody,
  requireHiringActor,
  requireHiringIdempotencyKey,
  stripClientRequestId,
} from "@/lib/hiring/http";
import { getHiringConfig, updateHiringConfig } from "@/lib/hiring/config";
export const dynamic = "force-dynamic";
export async function GET(request: Request) {
  const requestId = getRequestId(request);
  try {
    const actor = requireHiringActor(await getActor(), requestId);
    const config = await getHiringConfig(actor);
    return hiringJsonResponse({ data: config }, requestId);
  } catch (error) {
    return hiringErrorResponse(error, requestId);
  }
}
export async function PATCH(request: Request) {
  const requestId = getRequestId(request);
  try {
    const actor = requireHiringActor(await getActor(), requestId);
    const body = await readHiringJsonBody(request);
    const key = requireHiringIdempotencyKey(request, body);
    const input = stripClientRequestId(body);
    const config = await updateHiringConfig(actor, input, {
      idempotencyKey: key,
      scopeKey: "PATCH /api/v1/hiring/config",
      requestId,
    });
    return hiringJsonResponse({ data: config }, requestId);
  } catch (error) {
    return hiringErrorResponse(error, requestId);
  }
}
