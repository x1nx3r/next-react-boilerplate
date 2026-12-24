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
import { updateInterview } from "@/lib/hiring/interviews";
import { getInterview } from "@/lib/hiring/interview-queries";
export const dynamic = "force-dynamic";
export async function GET(
  request: Request,
  context: { params: Promise<{ interviewId: string }> },
) {
  const requestId = getRequestId(request);
  try {
    const actor = requireHiringActor(await getActor(), requestId);
    const { interviewId } = await context.params;
    const interview = await getInterview(actor, interviewId);
    return hiringJsonResponse({ data: interview }, requestId);
  } catch (error) {
    return hiringErrorResponse(error, requestId);
  }
}
export async function PATCH(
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
    const updated = await updateInterview(actor, interviewId, input, {
      idempotencyKey: key,
      scopeKey: `PATCH /api/v1/hiring/interviews/${interviewId}`,
      requestId,
    });
    return hiringJsonResponse({ data: updated }, requestId);
  } catch (error) {
    return hiringErrorResponse(error, requestId);
  }
}
