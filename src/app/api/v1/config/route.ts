import { getActor } from "@/lib/identity/actor";
import { requirePermission } from "@/lib/identity/authorize";
import {
  getConfig,
  isConfigArea,
  listConfig,
  setConfig,
} from "@/lib/platform/config";
import { getPlatformPrisma } from "@/lib/platform/db";
import { domainError, getRequestId } from "@/lib/platform/errors";
import {
  hashRequest,
  requireMutationIdempotencyKey,
  withIdempotency,
} from "@/lib/platform/idempotency";
import { readJsonObject } from "@/lib/platform/request-body";
import {
  errorResponse,
  jsonResponse,
  requireRouteActor,
} from "@/lib/documents/http";

export const dynamic = "force-dynamic";

function parseLimit(value: string | null): number | undefined {
  if (!value || !/^\d+$/.test(value)) return undefined;
  const parsed = Number(value);
  return Number.isFinite(parsed) && parsed > 0 ? parsed : undefined;
}

export async function GET(request: Request) {
  const requestId = getRequestId(request);
  try {
    const actor = {
      ...requireRouteActor(await getActor()),
      requestId,
    };
    const url = new URL(request.url);
    const area = url.searchParams.get("area") ?? undefined;
    const key = url.searchParams.get("key") ?? undefined;
    const companyIdParam = url.searchParams.get("companyId");
    const companyId =
      companyIdParam && companyIdParam.length > 0 ? companyIdParam : null;
    if (area && key) {
      requirePermission(actor, "hris.config.manage", {
        tenantId: actor.tenantId,
        companyId,
      });
      if (!isConfigArea(area)) {
        throw domainError("VALIDATION_FAILED", { area: "invalid_config_area" });
      }
      const value = await getConfig(actor.tenantId, companyId, area, key);
      if (value === null) {
        throw domainError(
          "NOT_FOUND",
          { config: `${area}.${key}` },
          `Unknown configuration key ${area}.${key}.`,
        );
      }
      return jsonResponse({ data: { area, key, companyId, value } }, requestId);
    }
    const result = await listConfig(actor, {
      area: area ?? undefined,
      key,
      companyId: companyIdParam ? companyId : undefined,
      limit: parseLimit(url.searchParams.get("limit")),
      cursor: url.searchParams.get("cursor") ?? undefined,
    });
    return jsonResponse(
      { data: result.data, nextCursor: result.nextCursor },
      requestId,
    );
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
    const body = await readJsonObject(request);
    const idempotencyKey = requireMutationIdempotencyKey(request, body);
    const payload = { ...body };
    delete payload.client_request_id;
    if (!("value" in payload)) {
      throw domainError("VALIDATION_FAILED", { value: "must_not_be_empty" });
    }
    const configFields: Record<string, string> = {};
    if (typeof payload.area !== "string" || payload.area.length === 0) {
      configFields.area = "must_not_be_empty";
    }
    if (typeof payload.key !== "string" || payload.key.length === 0) {
      configFields.key = "must_not_be_empty";
    }
    if (Object.keys(configFields).length > 0) {
      throw domainError("VALIDATION_FAILED", configFields);
    }
    const areaInput = payload.area as string;
    const keyInput = payload.key as string;
    const result = await withIdempotency(
      getPlatformPrisma(),
      {
        tenantId: actor.tenantId,
        scopeKey: "POST /api/v1/config",
        key: idempotencyKey,
        requestHash: hashRequest({
          actorUserId: actor.userId,
          payload,
        }),
      },
      async (tx) => ({
        status: 201,
        body: {
          data: await setConfig(
            actor,
            {
              area: areaInput,
              key: keyInput,
              value: payload.value,
              companyId:
                typeof payload.companyId === "string" &&
                payload.companyId.length > 0
                  ? payload.companyId
                  : null,
              effectiveFrom:
                typeof payload.effectiveFrom === "string"
                  ? payload.effectiveFrom
                  : undefined,
              reason:
                typeof payload.reason === "string" ? payload.reason : null,
            },
            tx,
          ),
        },
      }),
    );
    return jsonResponse(result.body, requestId, result.status);
  } catch (error) {
    return errorResponse(error, requestId);
  }
}
