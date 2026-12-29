"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";

import { authActionClient, permissionActionClient } from "@/lib/safe-action";
import { upsertWorkflowDefinition } from "@/lib/workflow/definitions";
import { act } from "@/lib/workflow/engine";

const workflowActionSchema = z.enum(["APPROVE", "REJECT", "RETURN"], {
  error: "validation.invalidStatus",
});

const decideWorkflowTaskSchema = z.object({
  instanceId: z.string().trim().min(1).max(64),
  taskId: z.string().trim().min(1).max(64),
  action: workflowActionSchema,
  comment: z.string().trim().max(2000).optional(),
});

export const decideWorkflowTaskAction = authActionClient
  .inputSchema(decideWorkflowTaskSchema)
  .action(async ({ parsedInput, ctx }) => {
    const comment = parsedInput.comment?.trim();
    const instance = await act(
      ctx.actor,
      parsedInput.taskId,
      parsedInput.action,
      comment && comment.length > 0 ? comment : undefined,
      { instanceId: parsedInput.instanceId },
    );
    revalidatePath("/approvals");
    revalidatePath(`/approvals/${parsedInput.instanceId}`);
    revalidatePath("/people");
    return { ok: true as const, status: instance.status };
  });

const saveWorkflowDefinitionSchema = z.object({
  type: z.string().trim().min(1, "validation.required").max(64),
  config: z.unknown(),
});

export const saveWorkflowDefinitionAction = permissionActionClient(
  "hris.workflow.config",
)
  .inputSchema(saveWorkflowDefinitionSchema)
  .action(async ({ parsedInput, ctx }) => {
    const created = await upsertWorkflowDefinition(ctx.actor, {
      type: parsedInput.type,
      config: parsedInput.config,
    });
    revalidatePath("/admin/workflows");
    revalidatePath("/approvals");
    return {
      ok: true as const,
      id: created.id,
      version: created.version,
    };
  });
