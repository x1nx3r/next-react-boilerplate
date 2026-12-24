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
import { submitScorecard } from "@/lib/hiring/interviews";
export const dynamic = "force-dynamic";
export async function POST(
  request: Request,
  context: { params: Promise<{ interviewId: string }> },
) {
  const requestId = getRequestId(request);
  try {
    const actor = requireHiringActor(await getActor(), requestId);
    const { interviewId } = await context.params;
    const body = await readHiringJsonBody(request);
    const key = requireHiringIdempotencyKey(request, body);
    const input = stripClientRequestId(body);
    const scorecard = await submitScorecard(actor, interviewId, input, {
      idempotencyKey: key,
      scopeKey: `POST /api/v1/hiring/interviews/${interviewId}/scorecard`,
      requestId,
    });
    return hiringJsonResponse({ data: scorecard }, requestId, 201);
  } catch (error) {
    return hiringErrorResponse(error, requestId);
  }
}
