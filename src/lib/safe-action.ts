import "server-only";
import { createSafeActionClient } from "next-safe-action";
import { getActor } from "@/lib/identity/actor";
import { PermissionError, requirePermission } from "@/lib/identity/authorize";
import { DomainError, type ErrorFields } from "@/lib/platform/errors";
import { logUnexpectedError } from "@/lib/platform/logging";

export class ActionError extends Error {
  constructor(
    public code: string,
    public fields?: ErrorFields,
  ) {
    super(code);
    this.name = "ActionError";
  }
}

/**
 * Maps a DomainError code to the client translation key. Permission and
 * session codes collapse to their generic keys; every registered code maps to
 * `errors.<CODE>` so known domain failures never fall through as unexpected.
 */
export function actionKeyForDomainCode(code: string): string {
  switch (code) {
    case "UNAUTHORIZED":
    case "SESSION_REVOKED":
      return "errors.unauthorized";
    case "FORBIDDEN_SCOPE":
    case "TENANT_SCOPE_VIOLATION":
    case "FIELD_RESTRICTED":
      return "errors.forbidden";
    default:
      return code ? `errors.${code}` : "errors.unexpected";
  }
}

/** Converts supported server errors into an ActionError, or null if unknown. */
export function normalizeActionError(error: unknown): ActionError | null {
  if (error instanceof ActionError) return error;
  if (error instanceof PermissionError) {
    return new ActionError("errors.forbidden");
  }
  if (error instanceof DomainError) {
    return new ActionError(actionKeyForDomainCode(error.code), error.fields);
  }
  return null;
}

/** Throws an ActionError for supported errors; unknown errors are rethrown. */
export function toActionError(error: unknown): never {
  const mapped = normalizeActionError(error);
  if (mapped) throw mapped;
  throw error;
}

export const actionClient = createSafeActionClient({
  handleServerError(error) {
    const mapped = normalizeActionError(error);
    if (mapped) return mapped.code;
    logUnexpectedError("safe-action", error);
    return "errors.unexpected";
  },
});

/** Resolves an ActorContext; rejects any request without an active session. */
export const authActionClient = actionClient.use(async ({ next }) => {
  try {
    const actor = await getActor();
    if (!actor) {
      throw new ActionError("errors.unauthorized");
    }
    return next({ ctx: { actor } });
  } catch (error) {
    toActionError(error);
  }
});

/** Permission gate backed by the shared authorization engine. */
export function permissionActionClient(permission: string) {
  return authActionClient.use(async ({ next, ctx }) => {
    try {
      requirePermission(ctx.actor, permission);
    } catch (error) {
      toActionError(error);
    }
    return next({ ctx });
  });
}
