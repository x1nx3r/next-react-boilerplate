import { getActor } from "@/lib/identity/actor";
import { getRequestId } from "@/lib/platform/errors";
import {
  reportingErrorResponse,
  reportingJsonResponse,
  requireReportingRouteActor,
} from "@/lib/reporting/http";
import { listReportCatalog } from "@/lib/reporting/queries";
export const dynamic = "force-dynamic";
export async function GET(request: Request) {
  const requestId = getRequestId(request);
  try {
    const actor = requireReportingRouteActor(await getActor(), requestId);
    const catalog = listReportCatalog(actor);
    return reportingJsonResponse({ data: catalog }, requestId);
  } catch (error) {
    return reportingErrorResponse(error, requestId);
  }
}
