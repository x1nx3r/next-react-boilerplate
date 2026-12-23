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
import { listMasterValues } from "@/lib/people/org-queries";
import { upsertMasterValue } from "@/lib/people/masters";
import {
  parseWithSchema,
  requireIdempotencyKey,
  upsertMasterValueSchema,
} from "@/lib/people/org-schemas";
export const dynamic = "force-dynamic";
export async function GET(request: Request) {
  const requestId = getRequestId(request);
  try {
    const actor = {
      ...requireRouteActor(await getActor()),
      requestId,
    };
    requirePermission(actor, "hris.master.read", {
      tenantId: actor.tenantId,
    });
    const url = new URL(request.url);
    const type = url.searchParams.get("type") ?? undefined;
    const activeParam = url.searchParams.get("active");
    const values = await listMasterValues(actor, {
      type,
      active:
        activeParam === "true"
          ? true
          : activeParam === "false"
            ? false
            : undefined,
    });
    return jsonResponse({ data: values, nextCursor: null }, requestId);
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
    requirePermission(actor, "hris.master.manage", {
      tenantId: actor.tenantId,
    });
    const body = await readJsonBody(request);
    const key = requireIdempotencyKey(request, body);
    const input = parseWithSchema(upsertMasterValueSchema, body);
    const result = await withIdempotency(
      getPlatformPrisma(),
      {
        tenantId: actor.tenantId,
        scopeKey: "POST /api/v1/job-definitions",
        key,
        requestHash: hashRequest(body),
      },
      async (tx) => {
        const value = await upsertMasterValue(actor, input, tx);
        return { status: 201, body: { data: value } };
      },
    );
    return jsonResponse(result.body, requestId, result.status);
  } catch (error) {
    return errorResponse(error, requestId);
  }
}
