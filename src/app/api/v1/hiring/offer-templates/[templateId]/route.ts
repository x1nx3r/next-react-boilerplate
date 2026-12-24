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
import {
  getOfferTemplate,
  updateOfferTemplate,
} from "@/lib/hiring/offer-templates";
export const dynamic = "force-dynamic";
export async function GET(
  request: Request,
  context: { params: Promise<{ templateId: string }> },
) {
  const requestId = getRequestId(request);
  try {
    const actor = requireHiringActor(await getActor(), requestId);
    const { templateId } = await context.params;
    const template = await getOfferTemplate(actor, templateId);
    return hiringJsonResponse({ data: template }, requestId);
  } catch (error) {
    return hiringErrorResponse(error, requestId);
  }
}
export async function PATCH(
  request: Request,
  context: { params: Promise<{ templateId: string }> },
) {
  const requestId = getRequestId(request);
  try {
    const actor = requireHiringActor(await getActor(), requestId);
    const { templateId } = await context.params;
    const body = await readHiringJsonBody(request);
    const key = requireHiringIdempotencyKey(request, body);
    const input = stripClientRequestId(body);
    const updated = await updateOfferTemplate(actor, templateId, input, {
      idempotencyKey: key,
      scopeKey: `PATCH /api/v1/hiring/offer-templates/${templateId}`,
      requestId,
    });
    return hiringJsonResponse({ data: updated }, requestId);
  } catch (error) {
    return hiringErrorResponse(error, requestId);
  }
}
