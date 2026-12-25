import { moduleError } from "@/lib/platform/errors";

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
) {
  return moduleError(code, httpStatus, fields, message);
}

export function isUniqueViolation(error: unknown): boolean {
  return (
    typeof error === "object" &&
    error !== null &&
    (error as { code?: unknown }).code === "P2002"
  );
}
