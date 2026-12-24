import { DomainError } from "@/lib/platform/errors";

/**
 * Module-specific onboarding errors carry their own HTTP status alongside the
 * platform error envelope (e.g. ONBOARDING_INCOMPLETE -> 409).
 */
export function onboardingError(
  code: string,
  httpStatus: number,
  fields?: Record<string, string>,
  message?: string,
): DomainError {
  const error = new DomainError(code, fields, message);
  (error as { httpStatus: number }).httpStatus = httpStatus;
  return error;
}
