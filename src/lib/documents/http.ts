import { NextResponse } from "next/server";
import {
  DomainError,
  domainError,
  toErrorResponse,
} from "@/lib/platform/errors";
import type { ActorContext } from "@/lib/identity/actor-core";
import { PermissionError } from "@/lib/identity/authorize";

/**
 * Builds a DomainError with a module-specific HTTP status. The shared
 * error table only covers global codes; module codes carry their own status.
 */
export function moduleError(
  code: string,
  httpStatus: number,
  fields?: Record<string, string>,
  message?: string,
): DomainError {
  const error = new DomainError(code, fields, message);
  (error as { httpStatus: number }).httpStatus = httpStatus;
  return error;
}

export function mapErrorForResponse(error: unknown): unknown {
  if (error instanceof PermissionError) {
    return domainError(error.code, undefined, error.message);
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
  return parsed as Record<string, unknown>;
}
