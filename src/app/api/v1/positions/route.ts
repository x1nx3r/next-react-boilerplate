import { getActor } from "@/lib/identity/actor";
import { requirePermission } from "@/lib/identity/authorize";
import {
  errorResponse,
  jsonResponse,
  readJsonBody,
  requireRouteActor,
} from "@/lib/documents/http";
import { getPlatformPrisma } from "@/lib/platform/db";
import { getRequestId } from "@/lib/platform/errors";
import { hashRequest, withIdempotency } from "@/lib/platform/idempotency";
import { listPositions } from "@/lib/people/org-queries";
import { createPosition } from "@/lib/people/positions";
import {
  createPositionSchema,
  parseWithSchema,
  requireIdempotencyKey,
} from "@/lib/people/org-schemas";
export const dynamic = "force-dynamic";
export async function GET(request: Request) {
  const requestId = getRequestId(request);
  try {
    const actor = {
      ...requireRouteActor(await getActor()),
      requestId,
    };
    requirePermission(actor, "hris.position.read", {
      tenantId: actor.tenantId,
    });
    const url = new URL(request.url);
    const companyId = url.searchParams.get("companyId") ?? undefined;
    const orgUnitId = url.searchParams.get("orgUnitId") ?? undefined;
    const status = url.searchParams.get("status") ?? undefined;
    const positions = await listPositions(actor, {
      companyId: companyId && companyId.length > 0 ? companyId : undefined,
      orgUnitId: orgUnitId && orgUnitId.length > 0 ? orgUnitId : undefined,
      status: status && status.length > 0 ? status : undefined,
    });
    return jsonResponse({ data: positions, nextCursor: null }, requestId);
  } catch (error) {
    return errorResponse(error, requestId);
  }
}
export async function POST(request: Request) {
  const requestId = getRequestId(request);
  try {
    const actor = {
      ...requireRouteActor(await getActor()),
      requestId,
    };
    requirePermission(actor, "hris.position.manage", {
      tenantId: actor.tenantId,
    });
    const body = await readJsonBody(request);
    const key = requireIdempotencyKey(request, body);
    const input = parseWithSchema(createPositionSchema, body);
    const result = await withIdempotency(
      getPlatformPrisma(),
      {
        tenantId: actor.tenantId,
        scopeKey: "POST /api/v1/positions",
        key,
        requestHash: hashRequest(body),
      },
      async (tx) => {
        const position = await createPosition(actor, input, tx);
        return { status: 201, body: { data: position } };
      },
    );
    return jsonResponse(result.body, requestId, result.status);
  } catch (error) {
    return errorResponse(error, requestId);
  }
}
