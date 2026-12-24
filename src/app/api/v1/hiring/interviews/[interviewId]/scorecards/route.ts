import { getActor } from "@/lib/identity/actor";
import { getRequestId } from "@/lib/platform/errors";
import {
  hiringErrorResponse,
  hiringJsonResponse,
  requireHiringActor,
} from "@/lib/hiring/http";
import { listInterviewScorecards } from "@/lib/hiring/interview-queries";
export const dynamic = "force-dynamic";
export async function GET(
  request: Request,
  context: { params: Promise<{ interviewId: string }> },
) {
  const requestId = getRequestId(request);
  try {
    const actor = requireHiringActor(await getActor(), requestId);
    const { interviewId } = await context.params;
    const result = await listInterviewScorecards(actor, interviewId);
    return hiringJsonResponse(result, requestId);
  } catch (error) {
    return hiringErrorResponse(error, requestId);
  }
}
