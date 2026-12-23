import type {
  Prisma,
  WorkflowInstance,
  WorkflowType,
} from "@/generated/prisma/client";
import type { ActorContext } from "@/lib/identity/actor-core";
export type CompletionHandlerContext = {
  instance: WorkflowInstance;
  actor: ActorContext;
  tenantId: string;
  companyId: string | null;
  payload: unknown;
  completedAt: Date;
};
export type CompletionHandler = (
  tx: Prisma.TransactionClient,
  context: CompletionHandlerContext,
) => Promise<void> | void;
const handlers = new Map<WorkflowType, CompletionHandler>();
/** Registers the completion handler run when a workflow type is approved. */
export function registerCompletionHandler(
  type: WorkflowType,
  handler: CompletionHandler,
): void {
  if (typeof handler !== "function") {
    throw new Error("Completion handler must be a function.");
  }
  handlers.set(type, handler);
}
export function getCompletionHandler(
  type: WorkflowType,
): CompletionHandler | undefined {
  return handlers.get(type);
}
