import { moduleError } from "@/lib/platform/errors";

/**
 * Module-specific error codes carry their own HTTP status. The platform error
 * registry holds status/message mappings for people codes such as
 * EMPLOYEE_DUPLICATE (409) or EMPLOYEE_CODE_CONFLICT (409).
 */
export function employeeModuleError(
  code: string,
  httpStatus: number,
  fields?: Record<string, string>,
  message?: string,
) {
  return moduleError(code, httpStatus, fields, message);
}
