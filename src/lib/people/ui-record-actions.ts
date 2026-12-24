"use server";
import { revalidatePath } from "next/cache";
import { ulid } from "ulid";
import { z } from "zod";
import { PermissionError } from "@/lib/identity/authorize";
import {
  completeOnboardingTask,
  generateOnboardingTasks,
  waiveOnboardingTask,
} from "@/lib/onboarding/tasks";
import {
  cancelEmploymentEvent,
  createEmploymentEvent,
} from "@/lib/people/employment-events";
import type { CreateEmploymentEventInput } from "@/lib/people/employment-event-schemas";
import { employmentEventPayloadSchema } from "@/lib/people/ui-record-helpers";
import { DomainError } from "@/lib/platform/errors";
import {
  ActionError,
  authActionClient,
  permissionActionClient,
} from "@/lib/safe-action";

type ActionFailure = {
  ok: false;
  code: string;
  fields?: Record<string, string>;
};

function failureFromError(error: unknown): ActionFailure {
  if (error instanceof DomainError) {
    return {
      ok: false,
      code: error.code,
      ...(error.fields ? { fields: error.fields } : {}),
    };
  }
  if (error instanceof PermissionError) {
    return { ok: false, code: error.code };
  }
  if (error instanceof ActionError) {
    return { ok: false, code: error.code };
  }
  throw error;
}

const idString = z.string().trim().min(1).max(64);

const createEmploymentEventActionSchema = z.object({
  employeeId: idString,
  event: employmentEventPayloadSchema,
});

const cancelEmploymentEventActionSchema = z.object({
  employeeId: idString,
  eventId: idString,
  reason: z.string().trim().max(1000, "validation.max").optional(),
});

const completeOnboardingTaskActionSchema = z.object({
  employeeId: idString,
  taskId: idString,
  evidenceDocumentId: z
    .string()
    .trim()
    .max(64, "validation.max")
    .nullable()
    .optional(),
});

const waiveOnboardingTaskActionSchema = z.object({
  employeeId: idString,
  taskId: idString,
  reason: z
    .string()
    .trim()
    .min(1, "validation.required")
    .max(1000, "validation.max"),
});

const generateOnboardingTasksActionSchema = z.object({
  employeeId: idString,
});

export const createEmploymentEventAction = permissionActionClient(
  "hris.event.create",
)
  .inputSchema(createEmploymentEventActionSchema)
  .action(async ({ parsedInput, ctx }) => {
    try {
      const result = await createEmploymentEvent(
        ctx.actor,
        parsedInput.employeeId,
        parsedInput.event as CreateEmploymentEventInput,
        {
          idempotencyKey: `ui_${ulid()}`,
          scopeKey: `UI POST /people/${parsedInput.employeeId}/events`,
        },
      );
      revalidatePath(`/people/${parsedInput.employeeId}`);
      revalidatePath("/people");
      return {
        ok: true as const,
        eventId: result.eventId,
        status: result.status,
      };
    } catch (error) {
      return failureFromError(error);
    }
  });

export const cancelEmploymentEventAction = permissionActionClient(
  "hris.event.create",
)
  .inputSchema(cancelEmploymentEventActionSchema)
  .action(async ({ parsedInput, ctx }) => {
    try {
      const result = await cancelEmploymentEvent(
        ctx.actor,
        parsedInput.employeeId,
        parsedInput.eventId,
        parsedInput.reason ? { reason: parsedInput.reason } : {},
        {
          idempotencyKey: `ui_${ulid()}`,
          scopeKey: `UI POST /people/${parsedInput.employeeId}/events/${parsedInput.eventId}/cancel`,
        },
      );
      revalidatePath(`/people/${parsedInput.employeeId}`);
      revalidatePath("/people");
      return {
        ok: true as const,
        eventId: result.eventId,
        status: result.status,
      };
    } catch (error) {
      return failureFromError(error);
    }
  });

export const completeOnboardingTaskAction = authActionClient
  .inputSchema(completeOnboardingTaskActionSchema)
  .action(async ({ parsedInput, ctx }) => {
    try {
      const task = await completeOnboardingTask(
        ctx.actor,
        parsedInput.employeeId,
        parsedInput.taskId,
        parsedInput.evidenceDocumentId
          ? { evidenceDocumentId: parsedInput.evidenceDocumentId }
          : {},
      );
      revalidatePath(`/people/${parsedInput.employeeId}`);
      return { ok: true as const, taskId: task.id, status: task.status };
    } catch (error) {
      return failureFromError(error);
    }
  });

export const waiveOnboardingTaskAction = authActionClient
  .inputSchema(waiveOnboardingTaskActionSchema)
  .action(async ({ parsedInput, ctx }) => {
    try {
      const task = await waiveOnboardingTask(
        ctx.actor,
        parsedInput.employeeId,
        parsedInput.taskId,
        { reason: parsedInput.reason },
      );
      revalidatePath(`/people/${parsedInput.employeeId}`);
      return { ok: true as const, taskId: task.id, status: task.status };
    } catch (error) {
      return failureFromError(error);
    }
  });

export const generateOnboardingTasksAction = authActionClient
  .inputSchema(generateOnboardingTasksActionSchema)
  .action(async ({ parsedInput, ctx }) => {
    try {
      const result = await generateOnboardingTasks(
        ctx.actor,
        parsedInput.employeeId,
      );
      revalidatePath(`/people/${parsedInput.employeeId}`);
      return { ok: true as const, created: result.created };
    } catch (error) {
      return failureFromError(error);
    }
  });
