import { z } from "zod";
import { WorkflowType } from "@/generated/prisma/client";
import type { Prisma } from "@/generated/prisma/client";
import { writeAudit } from "@/lib/audit/write";
import type { ActorContext } from "@/lib/identity/actor-core";
import { requirePermission } from "@/lib/identity/authorize";
import { getPlatformPrisma } from "@/lib/platform/db";
import { domainError } from "@/lib/platform/errors";
import { toJsonValue } from "@/lib/platform/json";
import {
  assertWorkflowWritable,
  requireWorkflowActor,
} from "@/lib/workflow/errors";
const STEP_MODES = ["SEQUENTIAL", "PARALLEL"] as const;
const APPROVER_SOURCES = ["MANAGER", "ROLE", "USER"] as const;
const stepSchema = z
  .strictObject({
    key: z.string().trim().min(1, "must_not_be_empty"),
    mode: z.enum(STEP_MODES, { error: "invalid_step_mode" }),
    approverSource: z.enum(APPROVER_SOURCES, {
      error: "invalid_approver_source",
    }),
    roleCode: z.string().trim().min(1, "must_not_be_empty").optional(),
    userId: z.string().trim().min(1, "must_not_be_empty").optional(),
    assigneeStrategy: z
      .enum(["ANY"], { error: "invalid_assignee_strategy" })
      .default("ANY"),
    slaHours: z.number().positive("must_be_positive").optional(),
    escalateAfterHours: z.number().positive("must_be_positive").optional(),
    escalationRoleCode: z
      .string()
      .trim()
      .min(1, "must_not_be_empty")
      .optional(),
  })
  .superRefine((step, ctx) => {
    if (step.approverSource === "ROLE" && !step.roleCode) {
      ctx.addIssue({
        code: "custom",
        path: ["roleCode"],
        message: "required_for_role_source",
      });
    }
    if (step.approverSource === "USER" && !step.userId) {
      ctx.addIssue({
        code: "custom",
        path: ["userId"],
        message: "required_for_user_source",
      });
    }
  });
const configSchema = z
  .strictObject({
    steps: z.array(stepSchema),
    allowSelfApproval: z.boolean().default(false),
    scopeCompanyId: z.string().trim().min(1, "must_not_be_empty").optional(),
  })
  .superRefine((config, ctx) => {
    const seen = new Map<string, number>();
    config.steps.forEach((step, index) => {
      const previous = seen.get(step.key);
      if (previous !== undefined) {
        ctx.addIssue({
          code: "custom",
          path: ["steps", index, "key"],
          message: "duplicate_step_key",
        });
      } else {
        seen.set(step.key, index);
      }
    });
  });
export type WorkflowStepMode = (typeof STEP_MODES)[number];
export type WorkflowApproverSource = (typeof APPROVER_SOURCES)[number];
export type WorkflowStepConfig = z.output<typeof stepSchema>;
export type WorkflowDefinitionConfig = z.output<typeof configSchema>;
export function isWorkflowType(value: unknown): value is WorkflowType {
  return (
    typeof value === "string" &&
    (Object.values(WorkflowType) as string[]).includes(value)
  );
}
/** Parses and validates a WorkflowDefinition.config document. */
export function parseWorkflowDefinitionConfig(
  input: unknown,
): WorkflowDefinitionConfig {
  const result = configSchema.safeParse(input);
  if (!result.success) {
    const fields: Record<string, string> = {};
    for (const issue of result.error.issues) {
      const path = issue.path.length > 0 ? issue.path.join(".") : "config";
      if (!fields[path]) fields[path] = issue.message || "invalid_value";
    }
    throw domainError("VALIDATION_FAILED", fields);
  }
  return result.data;
}
function scopeCompanyOf(config: unknown): string | null {
  if (!config || typeof config !== "object" || Array.isArray(config)) {
    return null;
  }
  const value = (config as Record<string, unknown>).scopeCompanyId;
  return typeof value === "string" && value.trim().length > 0
    ? value.trim()
    : null;
}
export async function getActiveDefinition(
  type: string,
  tenantId: string,
  tx?: Prisma.TransactionClient,
  companyId?: string | null,
) {
  if (!isWorkflowType(type)) return null;
  const db = tx ?? getPlatformPrisma();
  const rows = await db.workflowDefinition.findMany({
    where: { tenantId, type, active: true },
    orderBy: [{ version: "desc" }, { createdAt: "desc" }],
  });
  if (rows.length === 0) return null;
  if (companyId) {
    const scoped = rows.find((row) => scopeCompanyOf(row.config) === companyId);
    if (scoped) return scoped;
  }
  const generic = rows.find((row) => scopeCompanyOf(row.config) === null);
  if (generic) return generic;
  return companyId ? null : (rows[0] ?? null);
}
export type UpsertWorkflowDefinitionInput = {
  type: string;
  config: unknown;
};
export async function upsertWorkflowDefinition(
  actor: ActorContext,
  input: UpsertWorkflowDefinitionInput,
  tx?: Prisma.TransactionClient,
) {
  requireWorkflowActor(actor);
  assertWorkflowWritable(actor);
  requirePermission(actor, "hris.workflow.config", {
    tenantId: actor.tenantId,
  });
  if (!isWorkflowType(input?.type)) {
    throw domainError("VALIDATION_FAILED", {
      type: "invalid_workflow_type",
    });
  }
  const type = input.type;
  const config = parseWorkflowDefinitionConfig(input.config);
  const run = async (db: Prisma.TransactionClient) => {
    const previousActive = await db.workflowDefinition.findFirst({
      where: { tenantId: actor.tenantId, type, active: true },
      orderBy: [{ version: "desc" }, { createdAt: "desc" }],
    });
    const latest = await db.workflowDefinition.findFirst({
      where: { tenantId: actor.tenantId, type },
      orderBy: [{ version: "desc" }],
      select: { version: true },
    });
    const nextVersion = (latest?.version ?? 0) + 1;
    if (previousActive) {
      await db.workflowDefinition.updateMany({
        where: { tenantId: actor.tenantId, type, active: true },
        data: { active: false },
      });
    }
    const created = await db.workflowDefinition.create({
      data: {
        tenantId: actor.tenantId,
        type,
        version: nextVersion,
        config: toJsonValue(config),
        active: true,
      },
    });
    await writeAudit(db, {
      ctx: actor,
      tenantId: actor.tenantId,
      action: "WORKFLOW_DEFINITION_UPDATED",
      entityType: "WorkflowDefinition",
      entityId: created.id,
      before: previousActive
        ? {
            id: previousActive.id,
            version: previousActive.version,
            active: previousActive.active,
          }
        : null,
      after: {
        id: created.id,
        type,
        version: created.version,
        active: created.active,
        config,
      },
    });
    return created;
  };
  if (tx) return run(tx);
  return getPlatformPrisma().$transaction(run);
}
