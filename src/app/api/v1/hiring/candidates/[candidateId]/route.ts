import { getActor } from "@/lib/identity/actor";
import { getRequestId } from "@/lib/platform/errors";
import {
  hiringErrorResponse,
  hiringJsonResponse,
  requireHiringActor,
} from "@/lib/hiring/http";
import { getCandidate } from "@/lib/hiring/candidate-queries";
export const dynamic = "force-dynamic";
export async function GET(
  request: Request,
  context: { params: Promise<{ candidateId: string }> },
) {
  const requestId = getRequestId(request);
  try {
    const actor = requireHiringActor(await getActor(), requestId);
    const { candidateId } = await context.params;
    const candidate = await getCandidate(actor, candidateId);
    return hiringJsonResponse({ data: candidate }, requestId);
  } catch (error) {
    return hiringErrorResponse(error, requestId);
  }
}
