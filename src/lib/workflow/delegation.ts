import type { Prisma } from "@/generated/prisma/client";
import { writeAudit } from "@/lib/audit/write";
import type { ActorContext } from "@/lib/identity/actor-core";
import { can, requirePermission } from "@/lib/identity/authorize";
import { getPlatformPrisma } from "@/lib/platform/db";
import { domainError } from "@/lib/platform/errors";
import {
  assertWorkflowWritable,
  requireWorkflowActor,
  workflowError,
} from "@/lib/workflow/errors";
export type CreateDelegationInput = {
  delegateUserId: string;
  startsAt: Date | string;
  endsAt: Date | string;
  reason: string;
};
function parseTimestamp(value: unknown, field: string): Date {
  const parsed =
    value instanceof Date
      ? value
      : typeof value === "string" && value.trim().length > 0
        ? new Date(value)
        : null;
  if (!parsed || Number.isNaN(parsed.getTime())) {
    throw domainError("VALIDATION_FAILED", { [field]: "must_be_a_date" });
  }
  return parsed;
}
function serializeDelegation(row: {
  id: string;
  delegatorUserId: string;
  delegateUserId: string;
  startsAt: Date;
  endsAt: Date;
  reason: string;
  active: boolean;
}) {
  return {
    id: row.id,
    delegatorUserId: row.delegatorUserId,
    delegateUserId: row.delegateUserId,
    startsAt: row.startsAt.toISOString(),
    endsAt: row.endsAt.toISOString(),
    reason: row.reason,
    active: row.active,
  };
}
export async function createDelegation(
  actor: ActorContext,
  input: CreateDelegationInput,
  tx?: Prisma.TransactionClient,
) {
  requireWorkflowActor(actor);
  assertWorkflowWritable(actor);
  requirePermission(actor, "hris.workflow.delegate", {
    tenantId: actor.tenantId,
  });
  if (!input || typeof input !== "object") {
    throw domainError("VALIDATION_FAILED", { input: "must_be_an_object" });
  }
  const delegateUserId =
    typeof input.delegateUserId === "string" ? input.delegateUserId.trim() : "";
  const reason = typeof input.reason === "string" ? input.reason.trim() : "";
  const fields: Record<string, string> = {};
  if (!delegateUserId) fields.delegateUserId = "must_not_be_empty";
  if (!reason) fields.reason = "must_not_be_empty";
  if (Object.keys(fields).length > 0) {
    throw domainError("VALIDATION_FAILED", fields);
  }
  const startsAt = parseTimestamp(input.startsAt, "startsAt");
  const endsAt = parseTimestamp(input.endsAt, "endsAt");
  if (endsAt.getTime() <= startsAt.getTime()) {
    throw domainError("VALIDATION_FAILED", {
      endsAt: "must_be_after_starts_at",
    });
  }
  if (delegateUserId === actor.userId) {
    throw domainError("VALIDATION_FAILED", {
      delegateUserId: "cannot_delegate_to_self",
    });
  }
  const now = new Date();
  const run = async (db: Prisma.TransactionClient) => {
    const delegate = await db.user.findFirst({
      where: {
        id: delegateUserId,
        tenantId: actor.tenantId,
        status: "ACTIVE",
      },
      select: { id: true },
    });
    if (!delegate) {
      throw domainError("VALIDATION_FAILED", {
        delegateUserId: "not_active_in_tenant",
      });
    }
    const overlapping = await db.workflowDelegation.findFirst({
      where: {
        tenantId: actor.tenantId,
        delegatorUserId: actor.userId,
        active: true,
        AND: [
          { startsAt: { lt: endsAt } },
          { endsAt: { gt: startsAt } },
          { endsAt: { gt: now } },
        ],
      },
      select: { id: true },
    });
    if (overlapping) {
      throw workflowError("DELEGATION_CONFLICT", 409, {
        delegateUserId: "delegation_overlap",
      });
    }
    const created = await db.workflowDelegation.create({
      data: {
        tenantId: actor.tenantId,
        delegatorUserId: actor.userId,
        delegateUserId,
        startsAt,
        endsAt,
        reason,
        active: true,
      },
    });
    await writeAudit(db, {
      ctx: actor,
      tenantId: actor.tenantId,
      action: "WORKFLOW_DELEGATION_CREATED",
      entityType: "WorkflowDelegation",
      entityId: created.id,
      after: serializeDelegation(created),
    });
    return created;
  };
  if (tx) return run(tx);
  return getPlatformPrisma().$transaction(run);
}
export async function endDelegation(
  actor: ActorContext,
  delegationId: string,
  tx?: Prisma.TransactionClient,
) {
  requireWorkflowActor(actor);
  assertWorkflowWritable(actor);
  if (typeof delegationId !== "string" || delegationId.trim().length === 0) {
    throw domainError("NOT_FOUND");
  }
  const run = async (db: Prisma.TransactionClient) => {
    const delegation = await db.workflowDelegation.findFirst({
      where: { id: delegationId, tenantId: actor.tenantId },
    });
    if (!delegation) throw domainError("NOT_FOUND");
    const allowed =
      delegation.delegatorUserId === actor.userId ||
      can(actor, "hris.workflow.delegate", {
        tenantId: actor.tenantId,
      });
    if (!allowed) {
      throw workflowError(
        "FORBIDDEN_SCOPE",
        403,
        undefined,
        "Not allowed to end this delegation.",
      );
    }
    if (!delegation.active) {
      throw domainError("CONFLICT_STATE");
    }
    const updated = await db.workflowDelegation.update({
      where: { id: delegation.id },
      data: { active: false },
    });
    await writeAudit(db, {
      ctx: actor,
      tenantId: actor.tenantId,
      action: "WORKFLOW_DELEGATION_ENDED",
      entityType: "WorkflowDelegation",
      entityId: delegation.id,
      before: serializeDelegation(delegation),
      after: serializeDelegation(updated),
    });
    return updated;
  };
  if (tx) return run(tx);
  return getPlatformPrisma().$transaction(run);
}
export async function findActiveDelegation(
  db: Prisma.TransactionClient,
  input: {
    tenantId: string;
    delegatorUserId: string;
    delegateUserId: string;
    now: Date;
  },
): Promise<string | null> {
  const row = await db.workflowDelegation.findFirst({
    where: {
      tenantId: input.tenantId,
      delegatorUserId: input.delegatorUserId,
      delegateUserId: input.delegateUserId,
      active: true,
      startsAt: { lte: input.now },
      endsAt: { gt: input.now },
    },
    select: { id: true },
  });
  return row?.id ?? null;
}
export async function getActiveDelegatorsFor(
  db: Prisma.TransactionClient,
  input: { tenantId: string; delegateUserId: string; now: Date },
): Promise<string[]> {
  const rows = await db.workflowDelegation.findMany({
    where: {
      tenantId: input.tenantId,
      delegateUserId: input.delegateUserId,
      active: true,
      startsAt: { lte: input.now },
      endsAt: { gt: input.now },
    },
    select: { delegatorUserId: true },
  });
  return [...new Set(rows.map((row) => row.delegatorUserId))].sort();
}
