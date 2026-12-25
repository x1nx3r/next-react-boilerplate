import type { ActorContext } from "@/lib/identity/actor-core";
import { domainError, moduleError } from "@/lib/platform/errors";
/** Builds a workflow DomainError with its module-specific HTTP status. */
export function workflowError(
  code: string,
  httpStatus: number,
  fields?: Record<string, string>,
  message?: string,
) {
  return moduleError(code, httpStatus, fields, message);
}
export function requireWorkflowActor(actor: ActorContext): void {
  if (
    !actor ||
    typeof actor.userId !== "string" ||
    actor.userId.length === 0 ||
    typeof actor.tenantId !== "string" ||
    actor.tenantId.length === 0
  ) {
    throw domainError("UNAUTHORIZED");
  }
}
export function assertWorkflowWritable(actor: ActorContext): void {
  if (actor.impersonation?.mode === "READ_ONLY") {
    throw domainError(
      "FORBIDDEN_SCOPE",
      undefined,
      "Read-only impersonation cannot modify records.",
    );
  }
}
