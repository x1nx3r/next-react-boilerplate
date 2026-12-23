import { getActor } from "@/lib/identity/actor";
import { createDownloadToken } from "@/lib/documents/download";
import {
  errorResponse,
  jsonResponse,
  requireRouteActor,
} from "@/lib/documents/http";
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
    const token = await createDownloadToken(actor, id);
    return jsonResponse({ data: token }, requestId);
  } catch (error) {
    return errorResponse(error, requestId);
  }
}
