import { DomainError } from "@/lib/platform/errors";

/**
 * Module-specific error codes carry their own HTTP status. The platform error
 * table only covers global codes, so commands use this helper for people
 * codes such as EMPLOYEE_DUPLICATE (409) or EMPLOYEE_CODE_CONFLICT (409).
 */
export function employeeModuleError(
  code: string,
  httpStatus: number,
  fields?: Record<string, string>,
  message?: string,
): DomainError {
  const error = new DomainError(code, fields, message);
  (error as { httpStatus: number }).httpStatus = httpStatus;
  return error;
}
