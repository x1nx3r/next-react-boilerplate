import { NextResponse } from "next/server";
import { ulid } from "ulid";

export const ERROR_HTTP_STATUS: Record<string, number> = {
  UNAUTHORIZED: 401,
  SESSION_REVOKED: 401,
  FORBIDDEN_SCOPE: 403,
  TENANT_SCOPE_VIOLATION: 403,
  FIELD_RESTRICTED: 403,
  VALIDATION_FAILED: 422,
  NOT_FOUND: 404,
  CONFLICT_STATE: 409,
  IDEMPOTENCY_CONFLICT: 409,
  RATE_LIMITED: 429,
  AUDIT_UNAVAILABLE: 503,
  INTERNAL_ERROR: 500,
};

export const DEFAULT_ERROR_MESSAGES: Record<string, string> = {
  UNAUTHORIZED: "Authentication is required.",
  SESSION_REVOKED: "Session has been revoked.",
  FORBIDDEN_SCOPE: "Role or data scope does not cover this resource.",
  TENANT_SCOPE_VIOLATION: "Resource belongs to another tenant.",
  FIELD_RESTRICTED: "One or more fields are outside the caller's field scope.",
  VALIDATION_FAILED: "Input validation failed.",
  NOT_FOUND: "Resource was not found.",
  CONFLICT_STATE: "State transition is not allowed.",
  IDEMPOTENCY_CONFLICT:
    "The idempotency key was reused with a different request payload.",
  RATE_LIMITED: "Too many requests.",
  AUDIT_UNAVAILABLE: "Audit logging is unavailable.",
  INTERNAL_ERROR: "Internal server error.",
};

export type ErrorFields = Record<string, string>;

export function statusForErrorCode(code: string): number {
  return ERROR_HTTP_STATUS[code] ?? 400;
}

export class DomainError extends Error {
  readonly code: string;
  readonly httpStatus: number;
  readonly fields?: ErrorFields;

  constructor(code: string, fields?: ErrorFields, message?: string) {
    super(message ?? DEFAULT_ERROR_MESSAGES[code] ?? code);
    this.name = "DomainError";
    this.code = code;
    this.httpStatus = statusForErrorCode(code);
    if (fields && Object.keys(fields).length > 0) {
      this.fields = fields;
    }
  }
}

export function domainError(
  code: string,
  fields?: ErrorFields,
  message?: string,
): DomainError {
  return new DomainError(code, fields, message);
}

export function getRequestId(request?: Request): string {
  const header = request?.headers.get("x-request-id")?.trim();
  if (header) return header;
  return `req_${ulid()}`;
}

export function toErrorResponse(err: unknown, requestId: string): NextResponse {
  if (err instanceof DomainError) {
    const error: {
      code: string;
      message: string;
      requestId: string;
      fields?: ErrorFields;
    } = {
      code: err.code,
      message: err.message,
      requestId,
    };
    if (err.fields) error.fields = err.fields;
    return NextResponse.json(
      { error },
      {
        status: err.httpStatus,
        headers: { "X-Request-Id": requestId },
      },
    );
  }

  console.error("[platform] unhandled error", { requestId, err });
  return NextResponse.json(
    {
      error: {
        code: "INTERNAL_ERROR",
        message: DEFAULT_ERROR_MESSAGES.INTERNAL_ERROR,
        requestId,
      },
    },
    {
      status: 500,
      headers: { "X-Request-Id": requestId },
    },
  );
}
