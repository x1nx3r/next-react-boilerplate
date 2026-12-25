import { getActor } from "@/lib/identity/actor";
import { domainError, getRequestId } from "@/lib/platform/errors";
import {
  enforceActorRateLimit,
  enforceTokenRateLimit,
} from "@/lib/platform/rate-limit";
import { verifyExportDownloadToken } from "@/lib/reporting/download";
import {
  reportingErrorResponse,
  reportingJsonResponse,
  requireReportingRouteActor,
} from "@/lib/reporting/http";
import {
  createExportDownloadToken,
  downloadExportArtifactByToken,
  downloadExportJob,
} from "@/lib/reporting/export";
export const dynamic = "force-dynamic";
export async function GET(
  request: Request,
  context: { params: Promise<{ id: string }> },
) {
  const requestId = getRequestId(request);
  try {
    const { id } = await context.params;
    const url = new URL(request.url);
    const token = url.searchParams.get("token");
    if (token) {
      // Verify signature/expiry and job binding before touching a rate-limit
      // bucket, then limit per token so invalid-token spray cannot deny valid
      // downloads.
      const payload = verifyExportDownloadToken(token);
      if (payload.exportJobId !== id.trim()) {
        throw domainError("NOT_FOUND");
      }
      enforceTokenRateLimit(token, "exports:download");
      const download = await downloadExportArtifactByToken(token, {
        expectedJobId: id,
      });
      const disposition = `attachment; filename="${download.fileName}"; filename*=UTF-8''${encodeURIComponent(download.fileName)}`;
      return new Response(download.bytes as unknown as BodyInit, {
        status: 200,
        headers: {
          "Content-Type": download.contentType,
          "Content-Disposition": disposition,
          "Content-Length": String(download.bytes.byteLength),
          "Cache-Control": "private, no-store",
          "X-Request-Id": requestId,
        },
      });
    }
    const actor = requireReportingRouteActor(await getActor(), requestId);
    enforceActorRateLimit(actor, "exports:download");
    const accept = request.headers.get("accept") ?? "";
    const wantsRaw =
      url.searchParams.get("download") === "1" ||
      accept.includes("text/csv") ||
      accept.includes("text/html");
    if (wantsRaw) {
      const download = await downloadExportJob(actor, id);
      const disposition = `attachment; filename="${download.fileName}"; filename*=UTF-8''${encodeURIComponent(download.fileName)}`;
      return new Response(download.bytes as unknown as BodyInit, {
        status: 200,
        headers: {
          "Content-Type": download.contentType,
          "Content-Disposition": disposition,
          "Content-Length": String(download.bytes.byteLength),
          "Cache-Control": "private, no-store",
          "X-Request-Id": requestId,
        },
      });
    }
    const issued = await createExportDownloadToken(actor, id);
    return reportingJsonResponse({ data: issued }, requestId);
  } catch (error) {
    return reportingErrorResponse(error, requestId);
  }
}
