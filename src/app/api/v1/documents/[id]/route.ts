import { getActor } from "@/lib/identity/actor";
import { getDocument } from "@/lib/documents/documents";
import {
  errorResponse,
  jsonResponse,
  requireRouteActor,
} from "@/lib/documents/http";
import { getRequestId } from "@/lib/platform/errors";

export const dynamic = "force-dynamic";

export async function GET(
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
    const document = await getDocument(actor, id);
    return jsonResponse({ data: document }, requestId);
  } catch (error) {
    return errorResponse(error, requestId);
  }
}
