import { NextResponse } from "next/server";
import {
  domainError,
  moduleError as platformModuleError,
  toErrorResponse,
} from "@/lib/platform/errors";
import type { ActorContext } from "@/lib/identity/actor-core";
import { PermissionError } from "@/lib/identity/authorize";
import { assertSafeJsonObjectKeys } from "@/lib/platform/request-body";

/**
 * Builds a DomainError with a module-specific HTTP status. The shared
 * error table only covers global codes; module codes carry their own status.
 */
export function moduleError(
  code: string,
  httpStatus: number,
  fields?: Record<string, string>,
  message?: string,
) {
  return platformModuleError(code, httpStatus, fields, message);
}

export function mapErrorForResponse(error: unknown): unknown {
  if (error instanceof PermissionError) {
    return platformModuleError(
      error.code,
      error.status,
      undefined,
      error.message,
    );
  }
  return error;
}

export function requireRouteActor(actor: ActorContext | null): ActorContext {
  if (!actor) throw domainError("UNAUTHORIZED");
  return actor;
}

export function errorResponse(error: unknown, requestId: string): NextResponse {
  return toErrorResponse(mapErrorForResponse(error), requestId);
}

export function jsonResponse(
  body: unknown,
  requestId: string,
  status = 200,
): NextResponse {
  return NextResponse.json(body, {
    status,
    headers: { "X-Request-Id": requestId },
  });
}

export async function readJsonBody(
  request: Request,
  options: { allowPrototypeKeys?: boolean } = {},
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
  if (!options.allowPrototypeKeys) assertSafeJsonObjectKeys(record);
  return record;
}
