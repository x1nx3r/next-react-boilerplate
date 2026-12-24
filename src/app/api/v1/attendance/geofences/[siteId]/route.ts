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
import { readOptionalJsonBody } from "@/lib/attendance/http";
import { getSite } from "@/lib/attendance/queries";
import {
  parseWithSchema,
  requireIdempotencyKey,
  updateSiteSchema,
} from "@/lib/attendance/schemas";
import { archiveSite, updateSite } from "@/lib/attendance/sites";
export const dynamic = "force-dynamic";
export async function GET(
  request: Request,
  context: { params: Promise<{ siteId: string }> },
) {
  const requestId = getRequestId(request);
  try {
    const actor = {
      ...requireRouteActor(await getActor()),
      requestId,
    };
    requirePermission(actor, "hris.attendance.read", {
      tenantId: actor.tenantId,
    });
    const { siteId } = await context.params;
    const site = await getSite(actor, siteId);
    return jsonResponse({ data: site }, requestId);
  } catch (error) {
    return errorResponse(error, requestId);
  }
}
export async function PATCH(
  request: Request,
  context: { params: Promise<{ siteId: string }> },
) {
  const requestId = getRequestId(request);
  try {
    const actor = {
      ...requireRouteActor(await getActor()),
      requestId,
    };
    requirePermission(actor, "hris.attendance.site.manage", {
      tenantId: actor.tenantId,
    });
    const { siteId } = await context.params;
    const body = await readJsonBody(request);
    const key = requireIdempotencyKey(request, body);
    const input = parseWithSchema(updateSiteSchema, body);
    const result = await withIdempotency(
      getPlatformPrisma(),
      {
        tenantId: actor.tenantId,
        scopeKey: `PATCH /api/v1/attendance/geofences/${siteId}`,
        key,
        requestHash: hashRequest(body),
      },
      async (tx) => {
        const site = await updateSite(actor, siteId, input, tx);
        return { status: 200, body: { data: site } };
      },
    );
    return jsonResponse(result.body, requestId, result.status);
  } catch (error) {
    return errorResponse(error, requestId);
  }
}
export async function DELETE(
  request: Request,
  context: { params: Promise<{ siteId: string }> },
) {
  const requestId = getRequestId(request);
  try {
    const actor = {
      ...requireRouteActor(await getActor()),
      requestId,
    };
    requirePermission(actor, "hris.attendance.site.manage", {
      tenantId: actor.tenantId,
    });
    const { siteId } = await context.params;
    const body = await readOptionalJsonBody(request);
    const key = requireIdempotencyKey(request, body);
    const result = await withIdempotency(
      getPlatformPrisma(),
      {
        tenantId: actor.tenantId,
        scopeKey: `DELETE /api/v1/attendance/geofences/${siteId}`,
        key,
        requestHash: hashRequest(body),
      },
      async (tx) => {
        const site = await archiveSite(actor, siteId, tx);
        return { status: 200, body: { data: site } };
      },
    );
    return jsonResponse(result.body, requestId, result.status);
  } catch (error) {
    return errorResponse(error, requestId);
  }
}
