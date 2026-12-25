import { getActor } from "@/lib/identity/actor";
import { getRequestId } from "@/lib/platform/errors";
import {
  reportingErrorResponse,
  reportingJsonResponse,
  requireReportingRouteActor,
} from "@/lib/reporting/http";
import { getExportJob } from "@/lib/reporting/export";
export const dynamic = "force-dynamic";
export async function GET(
  request: Request,
  context: { params: Promise<{ id: string }> },
) {
  const requestId = getRequestId(request);
  try {
    const actor = requireReportingRouteActor(await getActor(), requestId);
    const { id } = await context.params;
    const job = await getExportJob(actor, id);
    return reportingJsonResponse({ data: job }, requestId);
  } catch (error) {
    return reportingErrorResponse(error, requestId);
  }
}
