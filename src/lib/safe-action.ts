import "server-only";
import { createSafeActionClient } from "next-safe-action";
import { getActor } from "@/lib/identity/actor";
import { hasPermission, type ActorContext } from "@/lib/identity/actor-core";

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
    console.error(error);
    return "errors.unexpected";
  },
});

/** Resolves an ActorContext; rejects any request without an active session. */
export const authActionClient = actionClient.use(async ({ next }) => {
  const actor = await getActor();
  if (!actor) {
    throw new ActionError("errors.unauthorized");
  }
  return next({ ctx: { actor } });
});

/**
 * Temporary permission gate until W0.2 replaces it with the real
 * authorization engine. It checks the canonical permission token against the
 * actor's effective permission set.
 */
export function permissionActionClient(permission: string) {
  return authActionClient.use(async ({ next, ctx }) => {
    if (!hasPermission(ctx.actor, permission)) {
      throw new ActionError("errors.forbidden");
    }
    return next({ ctx });
  });
}

export function canActor(
  actor: Pick<ActorContext, "permissions">,
  permission: string,
) {
  return hasPermission(actor, permission);
}
