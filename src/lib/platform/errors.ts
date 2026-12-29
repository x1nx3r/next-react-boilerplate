import { NextResponse } from "next/server";
import { logUnexpectedError } from "@/lib/platform/logging";

export type ErrorFields = Record<string, string>;

export type ErrorDefinition = {
  status: number;
  message: string;
};

/**
 * Canonical registry for global and module-specific error codes
 * (docs/hris/00-build-spec.md §2.4). Status and default messages live in one
 * place so DomainError construction, route responses and action mapping agree.
 */
export const ERROR_REGISTRY: Readonly<Record<string, ErrorDefinition>> = {
  // Global codes (00-build-spec §2.4)
  UNAUTHORIZED: { status: 401, message: "Authentication is required." },
  SESSION_REVOKED: { status: 401, message: "Session has been revoked." },
  FORBIDDEN_SCOPE: {
    status: 403,
    message: "Role or data scope does not cover this resource.",
  },
  TENANT_SCOPE_VIOLATION: {
    status: 403,
    message: "Resource belongs to another tenant.",
  },
  FIELD_RESTRICTED: {
    status: 403,
    message: "One or more fields are outside the caller's field scope.",
  },
  VALIDATION_FAILED: { status: 422, message: "Input validation failed." },
  NOT_FOUND: { status: 404, message: "Resource was not found." },
  CONFLICT_STATE: { status: 409, message: "State transition is not allowed." },
  COMPANY_CODE_CONFLICT: {
    status: 409,
    message: "A company with this code already exists.",
  },
  COMPANY_LAST_ACTIVE: {
    status: 409,
    message: "At least one active company is required.",
  },
  PURGE_BLOCKED: {
    status: 409,
    message: "Purge is blocked by a legal hold or active dependency.",
  },
  STEP_UP_REQUIRED: {
    status: 403,
    message: "Recent password confirmation is required.",
  },
  IDEMPOTENCY_CONFLICT: {
    status: 409,
    message: "The idempotency key was reused with a different request payload.",
  },
  RATE_LIMITED: { status: 429, message: "Too many requests." },
  AUDIT_UNAVAILABLE: { status: 503, message: "Audit logging is unavailable." },
  INTERNAL_ERROR: { status: 500, message: "Internal server error." },
  // Performance (docs/hris/14)
  WEIGHT_CONFIG_INVALID: {
    status: 422,
    message: "Weights must be positive numbers summing to 100.",
  },
  SCORE_OUT_OF_RANGE: {
    status: 422,
    message: "Score is outside the active rating scale.",
  },
  ASSESSMENT_WINDOW_CLOSED: {
    status: 409,
    message: "The assessment window is not open.",
  },
  CALIBRATION_NOT_ENABLED: {
    status: 409,
    message: "Calibration is not enabled for this cycle.",
  },
  // Attendance & leave
  ACTIVE_EMPLOYMENT_EXISTS: {
    status: 409,
    message: "Employee has an active employment record.",
  },
  APPROVAL_REQUIRED: {
    status: 409,
    message: "Approval is required before this action.",
  },
  BATCH_LIMIT_EXCEEDED: {
    status: 422,
    message: "The request exceeds the allowed batch size.",
  },
  CAMERA_PERMISSION_REQUIRED: {
    status: 422,
    message: "A camera photo is required for this attendance punch.",
  },
  CORRECTION_ALREADY_EXISTS: {
    status: 409,
    message: "A correction already exists for this attendance record.",
  },
  CORRECTION_WINDOW_EXPIRED: {
    status: 422,
    message: "The attendance correction window has expired.",
  },
  DUPLICATE_LEAVE_TYPE: {
    status: 409,
    message: "A leave type with this code already exists.",
  },
  LEAVE_OVERLAP: {
    status: 409,
    message: "An existing leave request overlaps these dates.",
  },
  OVERRIDE_FORBIDDEN: {
    status: 403,
    message: "Leave override permission and a reason are required.",
  },
  ATTACHMENT_REQUIRED: {
    status: 422,
    message: "An attachment is required for this leave request.",
  },
  LEAVE_TYPE_INACTIVE: {
    status: 422,
    message: "The leave type is inactive.",
  },
  LEAVE_TYPE_NOT_ELIGIBLE: {
    status: 422,
    message: "The leave type is not eligible for the employment type.",
  },
  NO_WORKING_DAYS: {
    status: 422,
    message: "The selected range contains no working days.",
  },
  BACKDATING_NOT_ALLOWED: {
    status: 422,
    message: "Backdated leave requests are not allowed.",
  },
  EMPLOYMENT_INACTIVE: { status: 409, message: "Employment is not active." },
  GEOFENCE_NOT_CONFIGURED: {
    status: 422,
    message: "No geofence is configured for this site.",
  },
  INSUFFICIENT_LEAVE_BALANCE: {
    status: 422,
    message: "Available leave balance is insufficient.",
  },
  NO_OPEN_CHECK_IN: { status: 409, message: "No open check-in was found." },
  OUTSIDE_GEOFENCE: {
    status: 422,
    message: "Punch location is outside the site geofence.",
  },
  RANGE_TOO_LARGE: {
    status: 422,
    message: "The requested date range is too large.",
  },
  REASON_REQUIRED: { status: 422, message: "A reason is required." },
  SCHEDULE_OVERLAP: {
    status: 409,
    message: "Schedule overlaps an existing schedule.",
  },
  SHIFT_CODE_CONFLICT: {
    status: 409,
    message: "A shift with this code already exists.",
  },
  SHIFT_IN_USE: {
    status: 409,
    message: "The shift is in use and cannot be archived.",
  },
  SITE_IN_USE: {
    status: 409,
    message: "The site is in use and cannot be archived.",
  },
  WFH_NOT_ELIGIBLE: {
    status: 422,
    message: "Employee is not eligible for work from home.",
  },
  WFH_QUOTA_EXCEEDED: {
    status: 422,
    message: "Monthly work-from-home quota is exhausted.",
  },
  // People & onboarding
  ASSIGNMENT_CONFLICT: {
    status: 409,
    message: "A conflicting reporting assignment already exists.",
  },
  EFFECTIVE_DATE_INVALID: {
    status: 422,
    message: "Effective date is outside the allowed window.",
  },
  EMPLOYEE_CODE_CONFLICT: {
    status: 409,
    message: "Could not allocate a unique employee code. Try again.",
  },
  EMPLOYEE_CODE_TEMPLATE_MISSING: {
    status: 422,
    message: "No active employee code template is configured.",
  },
  EMPLOYEE_DUPLICATE: {
    status: 409,
    message: "An employee with this contact already exists.",
  },
  EVENT_DOCUMENT_REQUIRED: {
    status: 422,
    message: "A supporting document is required for this event type.",
  },
  IDENTITY_ALREADY_REGISTERED: {
    status: 409,
    message: "This identity is already registered.",
  },
  INVITATION_INVALID: {
    status: 410,
    message: "This invitation link is invalid or has expired.",
  },
  USER_NOT_INVITABLE: {
    status: 409,
    message: "Only active or pending accounts can receive an invitation link.",
  },
  IMPORT_FORMAT_UNSUPPORTED: {
    status: 422,
    message: "The import file format is not supported.",
  },
  MANAGER_INACTIVE: {
    status: 409,
    message: "The selected manager is not active.",
  },
  MASTER_IN_USE: {
    status: 409,
    message: "The master value is in use and cannot be archived.",
  },
  ONBOARDING_INCOMPLETE: {
    status: 409,
    message: "Required onboarding tasks are incomplete.",
  },
  ORG_CYCLE_DETECTED: {
    status: 409,
    message: "Organization hierarchy would contain a cycle.",
  },
  ORG_DEPTH_EXCEEDED: {
    status: 422,
    message: "Organization hierarchy exceeds the maximum depth.",
  },
  ORG_UNIT_CODE_CONFLICT: {
    status: 409,
    message: "An organization unit with this code already exists.",
  },
  SELF_MANAGER_INVALID: {
    status: 422,
    message: "An employee cannot be their own manager.",
  },
  // Exports
  EXPORT_EXPIRED: { status: 410, message: "Export artifact has expired." },
  EXPORT_FORMAT_UNSUPPORTED: {
    status: 422,
    message: "Only XLSX exports are supported.",
  },
  // Reporting (docs/hris/15)
  REPORT_NOT_FOUND: { status: 404, message: "Report was not found." },
  FILTER_NOT_ALLOWED: {
    status: 422,
    message: "One or more report filters are not allowed.",
  },
  REPORT_VIEW_CONFLICT: {
    status: 409,
    message: "A saved view with this name already exists.",
  },
  EXPORT_NOT_READY: {
    status: 409,
    message: "Export artifact is not ready.",
  },
  // Documents
  DOCUMENT_TYPE_NOT_ALLOWED: {
    status: 422,
    message: "The document type is not allowed for this record.",
  },
  URL_EXPIRED: { status: 403, message: "The download URL has expired." },
  // Payroll
  ADJUSTMENT_ALREADY_EXISTS: {
    status: 409,
    message: "An open adjustment already exists for this employee and run.",
  },
  AMOUNT_MISMATCH: {
    status: 422,
    message: "The paid amount does not match the run net total.",
  },
  COMPENSATION_EFFECTIVE_DATE_CONFLICT: {
    status: 409,
    message: "A compensation record already exists for this employee and date.",
  },
  FINANCE_APPROVAL_REQUIRED: {
    status: 422,
    message: "Finance sign-off is required before this action.",
  },
  INPUT_DATA_MISSING: {
    status: 422,
    message: "Some employees are missing compensation or employment inputs.",
  },
  SELF_APPROVAL_FORBIDDEN: {
    status: 403,
    message: "The requester cannot approve their own request.",
  },
  SEPARATION_OF_DUTIES_VIOLATION: {
    status: 422,
    message: "The same actor cannot perform conflicting steps.",
  },
  // Workflow
  COMMENT_REQUIRED: {
    status: 422,
    message: "A comment is required for this action.",
  },
  DELEGATION_CONFLICT: {
    status: 409,
    message: "An active delegation already covers this window.",
  },
  WORKFLOW_TYPE_UNDEFINED: {
    status: 422,
    message: "Workflow type has no active definition.",
  },
  // Hiring
  PIPELINE_CONFIG_INVALID: {
    status: 422,
    message: "Vacancy pipeline or scorecard configuration is invalid.",
  },
  VACANCY_CLOSED: {
    status: 409,
    message: "Vacancy is not open for applications.",
  },
  DUPLICATE_APPLICATION: {
    status: 409,
    message: "An active application already exists for this vacancy.",
  },
  STAGE_TRANSITION_INVALID: {
    status: 409,
    message: "Application stage transition is not allowed.",
  },
  SCORECARD_INCOMPLETE: {
    status: 422,
    message: "All scorecard criteria must be scored.",
  },
  TEMPLATE_NOT_FOUND: {
    status: 404,
    message: "Offer template was not found.",
  },
  CHANNEL_DISABLED: {
    status: 422,
    message: "Delivery channel is not enabled.",
  },
  IDENTITY_AMBIGUOUS: {
    status: 409,
    message:
      "The candidate matches multiple or conflicting existing identities.",
  },
};

export const ERROR_HTTP_STATUS: Record<string, number> = Object.fromEntries(
  Object.entries(ERROR_REGISTRY).map(([code, definition]) => [
    code,
    definition.status,
  ]),
);

export const DEFAULT_ERROR_MESSAGES: Record<string, string> =
  Object.fromEntries(
    Object.entries(ERROR_REGISTRY).map(([code, definition]) => [
      code,
      definition.message,
    ]),
  );

export function statusForErrorCode(code: string): number {
  return ERROR_REGISTRY[code]?.status ?? 400;
}

export function messageForErrorCode(code: string): string {
  return ERROR_REGISTRY[code]?.message ?? code;
}

export type PermissionErrorCode = "FORBIDDEN_SCOPE" | "TENANT_SCOPE_VIOLATION";

/**
 * Typed authorization failure with the HTTP 403 semantics from the HRIS
 * error-code table (docs/hris/00-build-spec.md §2.4).
 */
export class PermissionError extends Error {
  readonly code: PermissionErrorCode;
  readonly status = 403 as const;
  readonly httpStatus = 403 as const;

  constructor(code: PermissionErrorCode, message?: string) {
    super(message ?? code);
    this.name = "PermissionError";
    this.code = code;
  }
}

export class DomainError extends Error {
  readonly code: string;
  readonly httpStatus: number;
  readonly fields?: ErrorFields;

  constructor(
    code: string,
    fields?: ErrorFields,
    message?: string,
    httpStatus?: number,
  ) {
    super(message ?? messageForErrorCode(code));
    this.name = "DomainError";
    this.code = code;
    this.httpStatus = httpStatus ?? statusForErrorCode(code);
    if (fields && Object.keys(fields).length > 0) {
      this.fields = fields;
    }
  }
}

export function domainError(
  code: string,
  fields?: ErrorFields,
  message?: string,
  httpStatus?: number,
): DomainError {
  return new DomainError(code, fields, message, httpStatus);
}

/**
 * Shared construction helper for module codes that need an explicit status
 * (or a status override) without casting the readonly DomainError property.
 */
export function moduleError(
  code: string,
  httpStatus: number,
  fields?: ErrorFields,
  message?: string,
): DomainError {
  return new DomainError(code, fields, message, httpStatus);
}

/** Converts supported error types into the DomainError response shape. */
export function toDomainError(error: unknown): DomainError | null {
  if (error instanceof DomainError) return error;
  if (error instanceof PermissionError) {
    return new DomainError(error.code, undefined, error.message);
  }
  return null;
}

export { getRequestId } from "@/lib/platform/request-id";

export function toErrorResponse(err: unknown, requestId: string): NextResponse {
  const domain = toDomainError(err);
  if (domain) {
    const error: {
      code: string;
      message: string;
      requestId: string;
      fields?: ErrorFields;
    } = {
      code: domain.code,
      message: domain.message,
      requestId,
    };
    if (domain.fields) error.fields = domain.fields;
    return NextResponse.json(
      { error },
      {
        status: domain.httpStatus,
        headers: { "X-Request-Id": requestId },
      },
    );
  }

  logUnexpectedError("platform", err, { requestId });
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
