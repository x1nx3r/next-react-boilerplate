import { getActor } from "@/lib/identity/actor";
import { archiveDocument } from "@/lib/documents/documents";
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
    const document = await archiveDocument(actor, id);
    return jsonResponse({ data: document }, requestId);
  } catch (error) {
    return errorResponse(error, requestId);
  }
}
