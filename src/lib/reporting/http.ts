import { NextResponse } from "next/server";
import type { ActorContext } from "@/lib/identity/actor-core";
import { PermissionError } from "@/lib/identity/authorize";
import { domainError, toErrorResponse } from "@/lib/platform/errors";
import { assertSafeJsonObjectKeys } from "@/lib/platform/request-body";
import { assertSameOriginRequest } from "@/lib/platform/request-origin";
export function requireReportingRouteActor(
  actor: ActorContext | null,
  requestId: string,
): ActorContext {
  if (!actor) throw domainError("UNAUTHORIZED");
  return { ...actor, requestId };
}
export function reportingErrorResponse(
  error: unknown,
  requestId: string,
): NextResponse {
  const mapped =
    error instanceof PermissionError
      ? domainError(error.code, undefined, error.message)
      : error;
  return toErrorResponse(mapped, requestId);
}
export function reportingJsonResponse(
  body: unknown,
  requestId: string,
  status = 200,
): NextResponse {
  return NextResponse.json(body, {
    status,
    headers: { "X-Request-Id": requestId },
  });
}
export async function readReportingJsonBody(
  request: Request,
  options: { allowEmpty?: boolean } = {},
): Promise<Record<string, unknown>> {
  const text = await request.text();
  if (text.trim().length === 0) {
    if (options.allowEmpty) return {};
    throw domainError("VALIDATION_FAILED", { body: "required" });
  }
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
export function requireReportingIdempotencyKey(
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
export function stripReportingClientRequestId(
  body: Record<string, unknown>,
): Record<string, unknown> {
  if (!Object.prototype.hasOwnProperty.call(body, "client_request_id")) {
    return body;
  }
  const rest = { ...body };
  delete rest.client_request_id;
  return rest;
}
export function parseReportFiltersFromQuery(
  request: Request,
): Record<string, unknown> {
  const url = new URL(request.url);
  const filters: Record<string, unknown> = {};
  for (const [key, value] of url.searchParams.entries()) {
    if (key === "page" || key === "pageSize") continue;
    if (key === "filters") {
      let parsed: unknown;
      try {
        parsed = JSON.parse(value);
      } catch {
        throw domainError("VALIDATION_FAILED", { filters: "invalid_json" });
      }
      if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) {
        throw domainError("VALIDATION_FAILED", {
          filters: "must_be_an_object",
        });
      }
      for (const [nestedKey, nestedValue] of Object.entries(
        parsed as Record<string, unknown>,
      )) {
        filters[nestedKey] = nestedValue;
      }
      continue;
    }
    filters[key] = value;
  }
  return filters;
}
export function parseReportPaginationFromQuery(request: Request): {
  limit?: number;
  offset?: number;
} {
  const url = new URL(request.url);
  const pageRaw = url.searchParams.get("page");
  const pageSizeRaw = url.searchParams.get("pageSize");
  let page = 1;
  if (pageRaw !== null && pageRaw.trim().length > 0) {
    if (!/^\d+$/.test(pageRaw.trim())) {
      throw domainError("VALIDATION_FAILED", { page: "invalid_integer" });
    }
    page = Number(pageRaw.trim());
    if (!Number.isSafeInteger(page) || page < 1) {
      throw domainError("VALIDATION_FAILED", { page: "invalid_page" });
    }
  }
  let limit: number | undefined;
  if (pageSizeRaw !== null && pageSizeRaw.trim().length > 0) {
    if (!/^\d+$/.test(pageSizeRaw.trim())) {
      throw domainError("VALIDATION_FAILED", { pageSize: "invalid_integer" });
    }
    limit = Number(pageSizeRaw.trim());
    if (!Number.isSafeInteger(limit) || limit < 1) {
      throw domainError("VALIDATION_FAILED", { pageSize: "invalid_page" });
    }
  }
  if (!limit && page === 1) return {};
  const effectiveLimit = limit ?? 50;
  return {
    ...(limit ? { limit } : {}),
    offset: (page - 1) * effectiveLimit,
  };
}
export function parseLimitQuery(value: string | null): number | undefined {
  if (!value || !/^\d+$/.test(value)) return undefined;
  const parsed = Number(value);
  return Number.isFinite(parsed) && parsed > 0 ? parsed : undefined;
}
