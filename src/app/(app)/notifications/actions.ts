"use server";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import {
  markAllNotificationsRead,
  markNotificationRead,
} from "@/lib/notifications/queries";
import { DomainError } from "@/lib/platform/errors";
import { ActionError, authActionClient } from "@/lib/safe-action";

const markNotificationReadSchema = z.object({
  notificationId: z.string().trim().min(1),
});

function mapNotificationError(error: unknown): never {
  if (error instanceof DomainError) {
    switch (error.code) {
      case "UNAUTHORIZED":
        throw new ActionError("errors.unauthorized");
      case "FORBIDDEN_SCOPE":
        throw new ActionError("errors.forbidden");
      case "NOT_FOUND":
        throw new ActionError("errors.notFound");
      case "CONFLICT_STATE":
        throw new ActionError("errors.conflictState");
      case "VALIDATION_FAILED":
        throw new ActionError("errors.validationFailed");
      default:
        throw new ActionError("errors.unexpected");
    }
  }
  throw error;
}

function revalidateNotificationPaths() {
  revalidatePath("/notifications");
  revalidatePath("/", "layout");
}

export const markNotificationReadAction = authActionClient
  .inputSchema(markNotificationReadSchema)
  .action(async ({ parsedInput, ctx }) => {
    try {
      await markNotificationRead(ctx.actor, parsedInput.notificationId);
    } catch (error) {
      mapNotificationError(error);
    }
    revalidateNotificationPaths();
    return { ok: true as const };
  });

export const markAllNotificationsReadAction = authActionClient.action(
  async ({ ctx }) => {
    let updated = 0;
    try {
      const result = await markAllNotificationsRead(ctx.actor);
      updated = result.updated;
    } catch (error) {
      mapNotificationError(error);
    }
    revalidateNotificationPaths();
    return { ok: true as const, updated };
  },
);
