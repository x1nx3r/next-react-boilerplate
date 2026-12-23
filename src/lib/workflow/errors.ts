import type { ActorContext } from "@/lib/identity/actor-core";
import { DomainError, domainError } from "@/lib/platform/errors";
const MODULE_MESSAGES: Record<string, string> = {
  WORKFLOW_TYPE_UNDEFINED: "Workflow type has no active definition.",
  SELF_APPROVAL_FORBIDDEN: "The requester cannot approve their own workflow.",
  COMMENT_REQUIRED: "A comment is required for this action.",
  DELEGATION_CONFLICT: "An active delegation already covers this window.",
};
/** Builds a workflow DomainError with its module-specific HTTP status. */
export function workflowError(
  code: string,
  httpStatus: number,
  fields?: Record<string, string>,
  message?: string,
): DomainError {
  const error = new DomainError(code, fields, message ?? MODULE_MESSAGES[code]);
  (error as { httpStatus: number }).httpStatus = httpStatus;
  return error;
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
