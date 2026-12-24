import { getActor } from "@/lib/identity/actor";
import { getRequestId } from "@/lib/platform/errors";
import {
  hiringErrorResponse,
  hiringJsonResponse,
  requireHiringActor,
} from "@/lib/hiring/http";
import { getOffer } from "@/lib/hiring/offer-queries";
export const dynamic = "force-dynamic";
export async function GET(
  request: Request,
  context: { params: Promise<{ offerId: string }> },
) {
  const requestId = getRequestId(request);
  try {
    const actor = requireHiringActor(await getActor(), requestId);
    const { offerId } = await context.params;
    const offer = await getOffer(actor, offerId);
    return hiringJsonResponse({ data: offer }, requestId);
  } catch (error) {
    return hiringErrorResponse(error, requestId);
  }
}
