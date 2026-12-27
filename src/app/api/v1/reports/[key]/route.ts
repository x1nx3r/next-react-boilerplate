import { getActor } from "@/lib/identity/actor";
import { getRequestId } from "@/lib/platform/errors";
import {
  parseReportFiltersFromQuery,
  parseReportPaginationFromQuery,
  reportingErrorResponse,
  reportingJsonResponse,
  requireReportingRouteActor,
} from "@/lib/reporting/http";
import { runReport } from "@/lib/reporting/queries";
export const dynamic = "force-dynamic";
export async function GET(
  request: Request,
  context: { params: Promise<{ key: string }> },
) {
  const requestId = getRequestId(request);
  try {
    const actor = requireReportingRouteActor(await getActor(), requestId);
    const { key } = await context.params;
    const filters = parseReportFiltersFromQuery(request);
    const pagination = parseReportPaginationFromQuery(request);
    const result = await runReport(actor, key, filters, { pagination });
    return reportingJsonResponse({ data: result }, requestId);
  } catch (error) {
    return reportingErrorResponse(error, requestId);
  }
}
