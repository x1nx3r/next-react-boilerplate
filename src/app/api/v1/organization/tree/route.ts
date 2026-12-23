import { getActor } from "@/lib/identity/actor";
import { requirePermission } from "@/lib/identity/authorize";
import {
  errorResponse,
  jsonResponse,
  requireRouteActor,
} from "@/lib/documents/http";
import { getRequestId } from "@/lib/platform/errors";
import { getOrgTree } from "@/lib/people/org-queries";
export const dynamic = "force-dynamic";
export async function GET(request: Request) {
  const requestId = getRequestId(request);
  try {
    const actor = {
      ...requireRouteActor(await getActor()),
      requestId,
    };
    requirePermission(actor, "hris.org.read", { tenantId: actor.tenantId });
    const url = new URL(request.url);
    const rootUnitId = url.searchParams.get("rootUnitId") ?? undefined;
    const type = url.searchParams.get("type") ?? undefined;
    const tree = await getOrgTree(actor, {
      rootUnitId: rootUnitId && rootUnitId.length > 0 ? rootUnitId : undefined,
      type: type && type.length > 0 ? type : undefined,
    });
    return jsonResponse({ data: tree }, requestId);
  } catch (error) {
    return errorResponse(error, requestId);
  }
}
