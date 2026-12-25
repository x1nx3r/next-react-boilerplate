import { getActor } from "@/lib/identity/actor";
import { requirePermission } from "@/lib/identity/authorize";
import { notify } from "@/lib/notifications/notify";
import { listNotifications } from "@/lib/notifications/queries";
import {
  errorResponse,
  jsonResponse,
  readJsonBody,
  requireRouteActor,
} from "@/lib/documents/http";
import { getPlatformPrisma } from "@/lib/platform/db";
import { domainError, getRequestId } from "@/lib/platform/errors";
import {
  hashRequest,
  requireMutationIdempotencyKey,
  withIdempotency,
} from "@/lib/platform/idempotency";
import { enforceActorRateLimit } from "@/lib/platform/rate-limit";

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
    const result = await listNotifications(actor, {
      unreadOnly: url.searchParams.get("unreadOnly") === "true",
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
    if (actor.impersonation?.mode === "READ_ONLY") {
      throw domainError(
        "FORBIDDEN_SCOPE",
        undefined,
        "Read-only impersonation cannot send notifications.",
      );
    }
    requirePermission(actor, "hris.notification.template.manage", {
      tenantId: actor.tenantId,
    });
    enforceActorRateLimit(actor, "notifications:send");
    const body = await readJsonBody(request);
    const idempotencyKey = requireMutationIdempotencyKey(request, body);
    const payload = { ...body };
    delete payload.client_request_id;
    const templateCode =
      typeof payload.templateCode === "string"
        ? payload.templateCode.trim()
        : "";
    if (!templateCode) {
      throw domainError("VALIDATION_FAILED", {
        templateCode: "must_not_be_empty",
      });
    }
    if (
      !Array.isArray(payload.userIds) ||
      payload.userIds.length === 0 ||
      payload.userIds.some((id) => typeof id !== "string" || id.length === 0)
    ) {
      throw domainError("VALIDATION_FAILED", {
        userIds: "must_not_be_empty",
      });
    }
    if (
      payload.variables !== undefined &&
      (payload.variables === null ||
        typeof payload.variables !== "object" ||
        Array.isArray(payload.variables))
    ) {
      throw domainError("VALIDATION_FAILED", {
        variables: "must_be_an_object",
      });
    }
    const rawChannels = payload.channels;
    if (rawChannels !== undefined && !Array.isArray(rawChannels)) {
      throw domainError("VALIDATION_FAILED", {
        channels: "must_be_an_array",
      });
    }
    const channels = Array.isArray(rawChannels)
      ? rawChannels.filter(
          (channel): channel is "IN_APP" | "EMAIL" =>
            channel === "IN_APP" || channel === "EMAIL",
        )
      : undefined;
    if (
      Array.isArray(rawChannels) &&
      channels &&
      channels.length !== rawChannels.length
    ) {
      throw domainError("VALIDATION_FAILED", { channels: "not_allowed" });
    }
    const notifyInput = {
      tenantId: actor.tenantId,
      userIds: payload.userIds as string[],
      templateCode,
      variables:
        payload.variables && typeof payload.variables === "object"
          ? (payload.variables as Record<string, unknown>)
          : {},
      channels,
      locale: typeof payload.locale === "string" ? payload.locale : undefined,
    };
    const result = await withIdempotency(
      getPlatformPrisma(),
      {
        tenantId: actor.tenantId,
        scopeKey: "POST /api/v1/notifications",
        key: idempotencyKey,
        requestHash: hashRequest({ actorUserId: actor.userId, payload }),
      },
      async (tx) => ({
        status: 200,
        body: { data: await notify(notifyInput, tx) },
      }),
    );
    return jsonResponse(result.body, requestId, result.status);
  } catch (error) {
    return errorResponse(error, requestId);
  }
}
