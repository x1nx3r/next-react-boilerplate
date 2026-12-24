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
import { sendOffer } from "@/lib/hiring/offers";
export const dynamic = "force-dynamic";
export async function POST(
  request: Request,
  context: { params: Promise<{ offerId: string }> },
) {
  const requestId = getRequestId(request);
  try {
    const actor = requireHiringActor(await getActor(), requestId);
    const { offerId } = await context.params;
    const body = await readHiringJsonBody(request);
    const key = requireHiringIdempotencyKey(request, body);
    const input = stripClientRequestId(body);
    const sent = await sendOffer(actor, offerId, input, {
      idempotencyKey: key,
      scopeKey: `POST /api/v1/hiring/offers/${offerId}/send`,
      requestId,
    });
    return hiringJsonResponse({ data: sent }, requestId);
  } catch (error) {
    return hiringErrorResponse(error, requestId);
  }
}
