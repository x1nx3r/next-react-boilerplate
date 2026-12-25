import { authorizeDownloadFile } from "@/lib/documents/download";
import { sanitizeFileName } from "@/lib/documents/documents";
import { errorResponse } from "@/lib/documents/http";
import { getStorage } from "@/lib/documents/storage";
import { assertInternalAccountType } from "@/lib/identity/actor-core";
import { getSession } from "@/lib/identity/session";
import { getRequestId } from "@/lib/platform/errors";
import { isExportDownloadTokenCandidate } from "@/lib/reporting/download";
import {
  authorizeExportDownloadToken,
  completeAuthorizedExportDownload,
} from "@/lib/reporting/export";
import { enforceTokenRateLimit } from "@/lib/platform/rate-limit";
export const dynamic = "force-dynamic";
export async function GET(
  request: Request,
  context: { params: Promise<{ token: string }> },
) {
  const requestId = getRequestId(request);
  try {
    const { token } = await context.params;
    if (isExportDownloadTokenCandidate(token)) {
      // Authorize HMAC/expiry/tenant/permission/current-scope before touching
      // a rate-limit bucket, then limit per token so invalid-token spray
      // cannot deny other valid downloads.
      const authorized = await authorizeExportDownloadToken(token);
      enforceTokenRateLimit(token, "files:download");
      const download = await completeAuthorizedExportDownload(authorized);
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
    const session = await getSession();
    assertInternalAccountType(session?.user.accountType);
    const { version } = await authorizeDownloadFile(token, requestId);
    enforceTokenRateLimit(token, "files:download");
    const bytes = await getStorage().get(version.storageKey);
    const safeName = sanitizeFileName(version.fileName);
    const disposition = `attachment; filename="${safeName}"; filename*=UTF-8''${encodeURIComponent(safeName)}`;
    return new Response(new Uint8Array(bytes), {
      status: 200,
      headers: {
        "Content-Type": version.mimeType,
        "Content-Disposition": disposition,
        "Content-Length": String(bytes.byteLength),
        "Cache-Control": "private, no-store",
        "X-Request-Id": requestId,
      },
    });
  } catch (error) {
    return errorResponse(error, requestId);
  }
}
