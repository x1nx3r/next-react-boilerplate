import { getActor } from "@/lib/identity/actor";
import { getRequestId } from "@/lib/platform/errors";
import {
  hiringErrorResponse,
  hiringJsonResponse,
  requireHiringActor,
} from "@/lib/hiring/http";
import { getApplication } from "@/lib/hiring/application-queries";
export const dynamic = "force-dynamic";
export async function GET(
  request: Request,
  context: { params: Promise<{ applicationId: string }> },
) {
  const requestId = getRequestId(request);
  try {
    const actor = requireHiringActor(await getActor(), requestId);
    const { applicationId } = await context.params;
    const application = await getApplication(actor, applicationId);
    return hiringJsonResponse({ data: application }, requestId);
  } catch (error) {
    return hiringErrorResponse(error, requestId);
  }
}
