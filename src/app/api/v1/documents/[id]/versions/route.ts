import { getActor } from "@/lib/identity/actor";
import { addDocumentVersion } from "@/lib/documents/documents";
import {
  errorResponse,
  jsonResponse,
  requireRouteActor,
} from "@/lib/documents/http";
import { parseUploadRequest } from "@/lib/documents/upload-request";
import { getRequestId } from "@/lib/platform/errors";

export const dynamic = "force-dynamic";

export async function POST(
  request: Request,
  context: { params: Promise<{ id: string }> },
) {
  const requestId = getRequestId(request);
  try {
    const actor = {
      ...requireRouteActor(await getActor()),
      requestId,
    };
    const { id } = await context.params;
    const upload = await parseUploadRequest(request);
    const version = await addDocumentVersion(actor, id, {
      fileName: upload.fileName,
      mimeType: upload.mimeType,
      bytes: upload.bytes,
    });
    return jsonResponse({ data: version }, requestId, 201);
  } catch (error) {
    return errorResponse(error, requestId);
  }
}
