import "server-only";
import { createSafeActionClient } from "next-safe-action";
import { getActor } from "@/lib/identity/actor";
import { PermissionError, requirePermission } from "@/lib/identity/authorize";
import { redactForAudit } from "@/lib/identity/mask";

export class ActionError extends Error {
  constructor(public code: string) {
    super(code);
    this.name = "ActionError";
  }
}

export const actionClient = createSafeActionClient({
  handleServerError(error) {
    if (error instanceof ActionError) {
      return error.code;
    }
    console.error(
      redactForAudit({
        name: error instanceof Error ? error.name : "UnknownError",
        message: error instanceof Error ? error.message : String(error),
      }),
    );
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
    if (error instanceof PermissionError && error.code === "FORBIDDEN_SCOPE") {
      throw new ActionError("errors.forbidden");
    }
    throw error;
  }
});

/** Permission gate backed by the shared authorization engine. */
export function permissionActionClient(permission: string) {
  return authActionClient.use(async ({ next, ctx }) => {
    try {
      requirePermission(ctx.actor, permission);
    } catch (error) {
      if (
        error instanceof PermissionError &&
        error.code === "FORBIDDEN_SCOPE"
      ) {
        throw new ActionError("errors.forbidden");
      }
      throw error;
    }
    return next({ ctx });
  });
}
