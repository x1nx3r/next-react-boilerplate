import { authorizeDownloadFile } from "@/lib/documents/download";
import { sanitizeFileName } from "@/lib/documents/documents";
import { errorResponse } from "@/lib/documents/http";
import { getStorage } from "@/lib/documents/storage";
import { assertInternalAccountType } from "@/lib/identity/actor-core";
import { getSession } from "@/lib/identity/session";
import { getRequestId } from "@/lib/platform/errors";

export const dynamic = "force-dynamic";

export async function GET(
  request: Request,
  context: { params: Promise<{ token: string }> },
) {
  const requestId = getRequestId(request);
  try {
    const session = await getSession();
    assertInternalAccountType(session?.user.accountType);
    const { token } = await context.params;
    const { version } = await authorizeDownloadFile(token, requestId);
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
