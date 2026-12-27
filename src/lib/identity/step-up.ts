import { domainError } from "@/lib/platform/errors";

/**
 * Sensitive identity actions (for example MFA factor reset) require a recent
 * password confirmation cookie. The auth module is imported lazily so pure
 * services stay importable in tests that mock `@/lib/auth/confirm-password`.
 */
export async function requireRecentPasswordConfirmation(): Promise<void> {
  const { hasRecentPasswordConfirmation } =
    await import("@/lib/auth/confirm-password");
  if (!(await hasRecentPasswordConfirmation())) {
    throw domainError("STEP_UP_REQUIRED");
  }
}
