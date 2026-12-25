import { redactSensitiveFields } from "@/lib/platform/redaction";

const SAFE_CODE_PATTERN = /^[A-Z][A-Z0-9_]{1,63}$/;

export type SafeErrorDetails = {
  name: string;
  code?: string;
  requestId?: string;
  [key: string]: unknown;
};

function safeErrorCode(error: unknown): string | undefined {
  if (!error || typeof error !== "object") return undefined;
  const code = (error as { code?: unknown }).code;
  if (typeof code === "string" && SAFE_CODE_PATTERN.test(code)) return code;
  return undefined;
}

/**
 * Builds a PII-free description of an unexpected error. Only the error class
 * name and a safe domain-style code are included: free-form messages, stacks,
 * causes, Prisma meta objects and arbitrary error properties are never dumped.
 */
export function describeUnexpectedError(
  error: unknown,
  context?: Record<string, unknown>,
): SafeErrorDetails {
  const redactedContext = context
    ? (redactSensitiveFields(context) as Record<string, unknown>)
    : {};
  const name =
    error instanceof Error && error.name
      ? error.name
      : typeof error === "string"
        ? "Error"
        : "UnknownError";
  const details: SafeErrorDetails = {
    ...redactedContext,
    name,
  };
  const code = safeErrorCode(error);
  if (code) details.code = code;
  return details;
}

/** Logs an unexpected error with redacted, non-PII details only. */
export function logUnexpectedError(
  scope: string,
  error: unknown,
  context?: Record<string, unknown>,
): void {
  console.error(
    `[${scope}] unexpected error`,
    describeUnexpectedError(error, context),
  );
}
