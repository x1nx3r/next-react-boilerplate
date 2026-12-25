import { domainError } from "@/lib/platform/errors";

/**
 * Builds a hiring DomainError with its module HTTP status and default message
 * from the shared error registry (including W4.B hiring codes).
 */
export function hiringError(
  code: string,
  fields?: Record<string, string>,
  message?: string,
) {
  return domainError(code, fields, message);
}
