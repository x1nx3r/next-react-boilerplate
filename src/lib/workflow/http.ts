import { NextResponse } from "next/server";
import type { Prisma } from "@/generated/prisma/client";
import type { ActorContext } from "@/lib/identity/actor-core";
import { getPlatformPrisma } from "@/lib/platform/db";
import { domainError, toErrorResponse } from "@/lib/platform/errors";
import { assertSafeJsonObjectKeys } from "@/lib/platform/request-body";
import { assertSameOriginRequest } from "@/lib/platform/request-origin";
import { hashRequest, withIdempotency } from "@/lib/platform/idempotency";
export function requireWorkflowRouteActor(
  actor: ActorContext | null,
  requestId: string,
): ActorContext {
  if (!actor) throw domainError("UNAUTHORIZED");
  return { ...actor, requestId };
}
export function workflowErrorResponse(
  error: unknown,
  requestId: string,
): NextResponse {
  return toErrorResponse(error, requestId);
}
export function workflowJsonResponse(
  body: unknown,
  requestId: string,
  status = 200,
): NextResponse {
  return NextResponse.json(body, {
    status,
    headers: { "X-Request-Id": requestId },
  });
}
export async function readWorkflowJsonBody(
  request: Request,
): Promise<Record<string, unknown>> {
  const text = await request.text();
  if (text.trim().length === 0) return {};
  let parsed: unknown;
  try {
    parsed = JSON.parse(text);
  } catch {
    throw domainError("VALIDATION_FAILED", { body: "invalid_json" });
  }
  if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) {
    throw domainError("VALIDATION_FAILED", { body: "invalid_json" });
  }
  const record = parsed as Record<string, unknown>;
  assertSafeJsonObjectKeys(record);
  return record;
}
export function requireWorkflowIdempotencyKey(
  request: Request,
  body: Record<string, unknown>,
): string {
  assertSameOriginRequest(request);
  const header = request.headers.get("idempotency-key")?.trim();
  const bodyKey =
    typeof body.client_request_id === "string"
      ? body.client_request_id.trim()
      : "";
  const key = header || bodyKey;
  if (!key) {
    throw domainError("VALIDATION_FAILED", {
      idempotencyKey: "required",
    });
  }
  return key;
}
export async function runIdempotentWorkflowRoute<T>(
  actor: ActorContext,
  request: Request,
  body: Record<string, unknown>,
  scopeKey: string,
  run: (tx: Prisma.TransactionClient) => Promise<T>,
  status = 200,
): Promise<{ status: number; body: T; replayed: boolean }> {
  const key = requireWorkflowIdempotencyKey(request, body);
  const requestBody: Record<string, unknown> = { ...body };
  delete requestBody.client_request_id;
  const requestHash = hashRequest({
    actorUserId: actor.userId,
    body: requestBody,
  });
  return withIdempotency(
    getPlatformPrisma(),
    {
      tenantId: actor.tenantId,
      scopeKey,
      key,
      requestHash,
    },
    async (tx) => ({ status, body: await run(tx) }),
  );
}
