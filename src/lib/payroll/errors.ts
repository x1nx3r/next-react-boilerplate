import { DomainError } from "@/lib/platform/errors";

/**
 * Module-specific payroll error codes carry their own HTTP status. Global
 * codes (CONFLICT_STATE, VALIDATION_FAILED, NOT_FOUND, FORBIDDEN_SCOPE,
 * TENANT_SCOPE_VIOLATION) use the platform table.
 */
export function payrollModuleError(
  code: string,
  httpStatus: number,
  fields?: Record<string, string>,
  message?: string,
): DomainError {
  const error = new DomainError(code, fields, message);
  (error as { httpStatus: number }).httpStatus = httpStatus;
  return error;
}

export function isUniqueViolation(error: unknown): boolean {
  return (
    typeof error === "object" &&
    error !== null &&
    (error as { code?: unknown }).code === "P2002"
  );
}
