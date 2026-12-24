import type { ActorContext } from "@/lib/identity/actor-core";
import {
  hasAny,
  requirePermission,
  type AuthorizeResource,
} from "@/lib/identity/authorize";
import { DomainError, domainError } from "@/lib/platform/errors";
const LEAVE_MESSAGES: Record<string, string> = {
  DUPLICATE_LEAVE_TYPE: "A leave type with this code already exists.",
  REASON_REQUIRED: "A reason is required for this leave balance change.",
  INSUFFICIENT_LEAVE_BALANCE: "Available leave balance is insufficient.",
};
/** Builds a leave DomainError with its module-specific HTTP status. */
export function leaveError(
  code: string,
  httpStatus: number,
  fields?: Record<string, string>,
  message?: string,
): DomainError {
  const error = new DomainError(code, fields, message ?? LEAVE_MESSAGES[code]);
  (error as { httpStatus: number }).httpStatus = httpStatus;
  return error;
}
/** Allows any of the listed tokens, throwing the standard error otherwise. */
export function requireLeavePermission(
  actor: ActorContext,
  tokens: readonly string[],
  resource?: AuthorizeResource | null,
): void {
  if (hasAny(actor, tokens, resource)) return;
  requirePermission(actor, tokens[0], resource);
}
export function assertLeaveWritable(actor: ActorContext): void {
  if (actor.impersonation?.mode === "READ_ONLY") {
    throw domainError(
      "FORBIDDEN_SCOPE",
      undefined,
      "Read-only impersonation cannot modify leave records.",
    );
  }
}
