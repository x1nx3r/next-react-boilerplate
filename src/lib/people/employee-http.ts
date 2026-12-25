import { NextResponse } from "next/server";
import type { ActorContext } from "@/lib/identity/actor-core";
import { domainError, toErrorResponse } from "@/lib/platform/errors";
import { assertSafeJsonObjectKeys } from "@/lib/platform/request-body";
import { assertSameOriginRequest } from "@/lib/platform/request-origin";

export function requireEmployeeRouteActor(
  actor: ActorContext | null,
  requestId: string,
): ActorContext {
  if (!actor) throw domainError("UNAUTHORIZED");
  return { ...actor, requestId };
}

export async function readEmployeeJsonBody(
  request: Request,
): Promise<Record<string, unknown>> {
  let parsed: unknown;
  try {
    parsed = await request.json();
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

export function requireEmployeeIdempotencyKey(
  request: Request,
  body: Record<string, unknown>,
): string {
  assertSameOriginRequest(request);
  const header = request.headers.get("idempotency-key")?.trim();
  const bodyKey =
    typeof body.client_request_id === "string"
      ? body.client_request_id.trim()
      : "";
  const key = header && header.length > 0 ? header : bodyKey;
  if (!key) {
    throw domainError("VALIDATION_FAILED", {
      idempotencyKey: "required",
      client_request_id: "required",
    });
  }
  return key;
}

export function stripClientRequestId(
  body: Record<string, unknown>,
): Record<string, unknown> {
  if (!Object.prototype.hasOwnProperty.call(body, "client_request_id")) {
    return body;
  }
  const rest = { ...body };
  delete rest.client_request_id;
  return rest;
}

export function employeeJsonResponse(
  body: unknown,
  requestId: string,
  status = 200,
): NextResponse {
  return NextResponse.json(body, {
    status,
    headers: { "X-Request-Id": requestId },
  });
}

export function employeeErrorResponse(
  error: unknown,
  requestId: string,
): NextResponse {
  return toErrorResponse(error, requestId);
}
