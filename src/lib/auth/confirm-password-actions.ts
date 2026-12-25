"use server";

import { headers } from "next/headers";

import { auth } from "@/lib/auth/auth";
import { setPasswordConfirmed } from "@/lib/auth/confirm-password";
import { safeNextPath } from "@/lib/auth/safe-next-path";
import { getSession } from "@/lib/auth/session";
import { DomainError } from "@/lib/platform/errors";
import { enforceRateLimit } from "@/lib/platform/rate-limit";

export async function confirmPasswordAction(
  password: string,
  next?: string,
): Promise<
  | { ok: true; next: string }
  | {
      ok: false;
      error:
        | "errors.unauthorized"
        | "errors.incorrectPassword"
        | "errors.RATE_LIMITED";
    }
> {
  const session = await getSession();

  if (!session) {
    return { ok: false, error: "errors.unauthorized" };
  }

  try {
    enforceRateLimit(`auth:confirm-password:${session.user.id}`, {
      limit: 5,
      windowMs: 60_000,
    });
  } catch (error) {
    if (error instanceof DomainError && error.code === "RATE_LIMITED") {
      return { ok: false, error: "errors.RATE_LIMITED" };
    }
    throw error;
  }

  try {
    const result = await auth.api.verifyPassword({
      body: { password },
      headers: await headers(),
    });

    if (!result.status) {
      return { ok: false, error: "errors.incorrectPassword" };
    }
  } catch {
    return { ok: false, error: "errors.incorrectPassword" };
  }

  await setPasswordConfirmed();

  return { ok: true, next: safeNextPath(next) };
}
