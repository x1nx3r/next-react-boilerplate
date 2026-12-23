import { getActor } from "@/lib/identity/actor";
import { requirePermission } from "@/lib/identity/authorize";
import {
  employeeErrorResponse,
  requireEmployeeRouteActor,
} from "@/lib/people/employee-http";
import { downloadExportJob } from "@/lib/people/export";
import { getRequestId } from "@/lib/platform/errors";

export const dynamic = "force-dynamic";

export async function GET(
  request: Request,
  context: { params: Promise<{ jobId: string }> },
) {
  const requestId = getRequestId(request);
  try {
    const actor = requireEmployeeRouteActor(await getActor(), requestId);
    requirePermission(actor, "hris.bulk.export", {
      tenantId: actor.tenantId,
    });
    const { jobId } = await context.params;
    const download = await downloadExportJob(actor, jobId);
    return new Response(download.bytes as unknown as BodyInit, {
      status: 200,
      headers: {
        "Content-Type": download.contentType,
        "Content-Disposition": `attachment; filename="${download.fileName}"`,
        "Cache-Control": "no-store",
        "X-Request-Id": requestId,
      },
    });
  } catch (error) {
    return employeeErrorResponse(error, requestId);
  }
}
