import { getActor } from "@/lib/identity/actor";
import { getRequestId } from "@/lib/platform/errors";
import {
  hiringErrorResponse,
  hiringJsonResponse,
  requireHiringActor,
} from "@/lib/hiring/http";
import { getPipeline } from "@/lib/hiring/vacancy-queries";
export const dynamic = "force-dynamic";
export async function GET(
  request: Request,
  context: { params: Promise<{ vacancyId: string }> },
) {
  const requestId = getRequestId(request);
  try {
    const actor = requireHiringActor(await getActor(), requestId);
    const { vacancyId } = await context.params;
    const pipeline = await getPipeline(actor, vacancyId);
    return hiringJsonResponse({ data: pipeline }, requestId);
  } catch (error) {
    return hiringErrorResponse(error, requestId);
  }
}
