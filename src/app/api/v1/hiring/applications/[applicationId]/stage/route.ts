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
import { moveApplicationStage } from "@/lib/hiring/applications";
export const dynamic = "force-dynamic";
export async function POST(
  request: Request,
  context: { params: Promise<{ applicationId: string }> },
) {
  const requestId = getRequestId(request);
  try {
    const actor = requireHiringActor(await getActor(), requestId);
    const { applicationId } = await context.params;
    const body = await readHiringJsonBody(request);
    const key = requireHiringIdempotencyKey(request, body);
    const input = stripClientRequestId(body);
    const updated = await moveApplicationStage(actor, applicationId, input, {
      idempotencyKey: key,
      scopeKey: `POST /api/v1/hiring/applications/${applicationId}/stage`,
      requestId,
    });
    return hiringJsonResponse({ data: updated }, requestId);
  } catch (error) {
    return hiringErrorResponse(error, requestId);
  }
}
