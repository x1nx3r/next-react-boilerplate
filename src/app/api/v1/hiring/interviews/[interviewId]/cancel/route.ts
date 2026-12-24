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
import { cancelInterview } from "@/lib/hiring/interviews";
export const dynamic = "force-dynamic";
export async function POST(
  request: Request,
  context: { params: Promise<{ interviewId: string }> },
) {
  const requestId = getRequestId(request);
  try {
    const actor = requireHiringActor(await getActor(), requestId);
    const { interviewId } = await context.params;
    const body = await readHiringJsonBody(request, { allowEmpty: true });
    const key = requireHiringIdempotencyKey(request, body);
    const input = stripClientRequestId(body);
    const cancelled = await cancelInterview(actor, interviewId, input, {
      idempotencyKey: key,
      scopeKey: `POST /api/v1/hiring/interviews/${interviewId}/cancel`,
      requestId,
    });
    return hiringJsonResponse({ data: cancelled }, requestId);
  } catch (error) {
    return hiringErrorResponse(error, requestId);
  }
}
