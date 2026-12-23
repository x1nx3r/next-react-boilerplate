import type { Prisma } from "@/generated/prisma/client";
import { EmploymentStatus, type MasterValue } from "@/generated/prisma/client";
import { writeAudit } from "@/lib/audit/write";
import type { ActorContext } from "@/lib/identity/actor-core";
import { assertTenant, requirePermission } from "@/lib/identity/authorize";
import { domainError } from "@/lib/platform/errors";
import {
  assertActorWritable,
  parseWithSchema,
  peopleError,
  requireActorIdentity,
  updateMasterValueSchema,
  upsertMasterValueSchema,
  withOptionalTransaction,
  type MasterTypeValue,
  type UpdateMasterValueInput,
  type UpsertMasterValueInput,
} from "./org-schemas";

const EMPLOYMENT_STATUS_CODES = new Set<string>(
  Object.values(EmploymentStatus),
);
function serializeMasterValue(value: MasterValue) {
  return {
    masterValueId: value.id,
    type: value.type,
    code: value.code,
    name: value.name,
    rank: value.rank,
    description: value.description,
    parentId: value.parentId,
    active: value.active,
  };
}

async function assertParentReference(
  db: Prisma.TransactionClient,
  tenantId: string,
  type: MasterTypeValue,
  parentId: string | null | undefined,
  selfId?: string,
): Promise<void> {
  if (parentId === null || parentId === undefined) return;
  const seen = new Set<string>();
  let currentId: string | null | undefined = parentId;
  let first = true;
  while (currentId) {
    if (selfId && currentId === selfId) {
      throw domainError("VALIDATION_FAILED", { parentId: "invalid_parent" });
    }
    if (seen.has(currentId)) {
      throw domainError("VALIDATION_FAILED", { parentId: "invalid_parent" });
    }
    seen.add(currentId);
    const node: { id: string; parentId: string | null } | null =
      await db.masterValue.findFirst({
        where: { id: currentId, tenantId, type },
        select: { id: true, parentId: true },
      });
    if (!node) {
      if (first) {
        throw domainError("VALIDATION_FAILED", { parentId: "invalid_parent" });
      }
      break;
    }
    first = false;
    currentId = node.parentId;
  }
}

async function assertMasterNotInUse(
  db: Prisma.TransactionClient,
  value: MasterValue,
): Promise<void> {
  let inUse = false;
  if (value.type === "EMPLOYMENT_TYPE") {
    const count = await db.employment.count({
      where: {
        tenantId: value.tenantId,
        employmentTypeId: value.id,
        status: { notIn: ["TERMINATED", "ARCHIVED"] },
      },
    });
    inUse = count > 0;
  } else if (value.type === "EMPLOYMENT_STATUS") {
    if (
      value.code !== "TERMINATED" &&
      value.code !== "ARCHIVED" &&
      EMPLOYMENT_STATUS_CODES.has(value.code)
    ) {
      const count = await db.employment.count({
        where: {
          tenantId: value.tenantId,
          status: value.code as EmploymentStatus,
        },
      });
      inUse = count > 0;
    }
  } else if (value.type === "JOB_FAMILY") {
    const count = await db.position.count({
      where: {
        tenantId: value.tenantId,
        jobFamilyId: value.id,
        status: { not: "ARCHIVED" },
      },
    });
    inUse = count > 0;
  } else if (value.type === "LEVEL") {
    const count = await db.position.count({
      where: {
        tenantId: value.tenantId,
        levelId: value.id,
        status: { not: "ARCHIVED" },
      },
    });
    inUse = count > 0;
  } else if (value.type === "GRADE") {
    const count = await db.position.count({
      where: {
        tenantId: value.tenantId,
        gradeId: value.id,
        status: { not: "ARCHIVED" },
      },
    });
    inUse = count > 0;
  }
  if (inUse) {
    throw peopleError("MASTER_IN_USE", 409, { id: "in_use" });
  }
}

async function archiveMasterRecord(
  db: Prisma.TransactionClient,
  actor: ActorContext,
  existing: MasterValue,
) {
  await assertMasterNotInUse(db, existing);
  const updated = await db.masterValue.update({
    where: { id: existing.id },
    data: { active: false },
  });
  await writeAudit(db, {
    ctx: actor,
    tenantId: existing.tenantId,
    companyId: null,
    action: "MASTER_VALUE_UPDATED",
    entityType: "MasterValue",
    entityId: existing.id,
    before: serializeMasterValue(existing),
    after: serializeMasterValue(updated),
  });
  return updated;
}

export async function upsertMasterValue(
  actor: ActorContext,
  input: UpsertMasterValueInput,
  tx?: Prisma.TransactionClient,
) {
  requireActorIdentity(actor);
  assertActorWritable(actor);
  const data = parseWithSchema(upsertMasterValueSchema, input);
  requirePermission(actor, "hris.master.manage", {
    tenantId: actor.tenantId,
  });
  const run = async (db: Prisma.TransactionClient) => {
    const existing = await db.masterValue.findUnique({
      where: {
        tenantId_type_code: {
          tenantId: actor.tenantId,
          type: data.type,
          code: data.code,
        },
      },
    });
    const parentId =
      data.parentId === undefined
        ? (existing?.parentId ?? null)
        : data.parentId;
    await assertParentReference(
      db,
      actor.tenantId,
      data.type,
      parentId,
      existing?.id,
    );
    const name = data.name;
    const rank = data.rank === undefined ? (existing?.rank ?? null) : data.rank;
    const description =
      data.description === undefined
        ? (existing?.description ?? null)
        : data.description;
    const active =
      data.active === undefined ? (existing?.active ?? true) : data.active;
    if (existing && existing.active && active === false) {
      await assertMasterNotInUse(db, existing);
    }
    const saved = await db.masterValue.upsert({
      where: {
        tenantId_type_code: {
          tenantId: actor.tenantId,
          type: data.type,
          code: data.code,
        },
      },
      create: {
        tenantId: actor.tenantId,
        type: data.type,
        code: data.code,
        name,
        rank,
        description,
        parentId,
        active,
      },
      update: {
        name,
        rank,
        description,
        parentId,
        active,
      },
    });
    await writeAudit(db, {
      ctx: actor,
      tenantId: actor.tenantId,
      companyId: null,
      action: "MASTER_VALUE_UPDATED",
      entityType: "MasterValue",
      entityId: saved.id,
      before: existing ? serializeMasterValue(existing) : undefined,
      after: serializeMasterValue(saved),
    });
    return saved;
  };
  return withOptionalTransaction(tx, run);
}

export async function updateMasterValue(
  actor: ActorContext,
  masterValueId: string,
  patch: UpdateMasterValueInput,
  tx?: Prisma.TransactionClient,
) {
  requireActorIdentity(actor);
  assertActorWritable(actor);
  if (typeof masterValueId !== "string" || masterValueId.length === 0) {
    throw domainError("VALIDATION_FAILED", {
      masterValueId: "must_not_be_empty",
    });
  }
  const data = parseWithSchema(updateMasterValueSchema, patch);
  if (Object.keys(data).length === 0) {
    throw domainError("VALIDATION_FAILED", { input: "must_not_be_empty" });
  }
  const run = async (db: Prisma.TransactionClient) => {
    const existing = await db.masterValue.findUnique({
      where: { id: masterValueId },
    });
    if (!existing) {
      throw domainError("NOT_FOUND", { masterValueId: "not_found" });
    }
    assertTenant(actor, existing.tenantId);
    requirePermission(actor, "hris.master.manage", {
      tenantId: existing.tenantId,
    });
    if (data.active === false) {
      return archiveMasterRecord(db, actor, existing);
    }
    const parentId =
      data.parentId === undefined ? existing.parentId : data.parentId;
    if (data.parentId !== undefined) {
      await assertParentReference(
        db,
        existing.tenantId,
        existing.type,
        parentId,
        existing.id,
      );
    }
    const updated = await db.masterValue.update({
      where: { id: existing.id },
      data: {
        ...(data.name !== undefined ? { name: data.name } : {}),
        ...(data.rank !== undefined ? { rank: data.rank } : {}),
        ...(data.description !== undefined
          ? { description: data.description }
          : {}),
        ...(data.parentId !== undefined ? { parentId: data.parentId } : {}),
        ...(data.active !== undefined ? { active: data.active } : {}),
      },
    });
    await writeAudit(db, {
      ctx: actor,
      tenantId: existing.tenantId,
      companyId: null,
      action: "MASTER_VALUE_UPDATED",
      entityType: "MasterValue",
      entityId: existing.id,
      before: serializeMasterValue(existing),
      after: serializeMasterValue(updated),
    });
    return updated;
  };
  return withOptionalTransaction(tx, run);
}

export async function archiveMasterValue(
  actor: ActorContext,
  masterValueId: string,
  tx?: Prisma.TransactionClient,
) {
  requireActorIdentity(actor);
  assertActorWritable(actor);
  if (typeof masterValueId !== "string" || masterValueId.length === 0) {
    throw domainError("VALIDATION_FAILED", {
      masterValueId: "must_not_be_empty",
    });
  }
  const run = async (db: Prisma.TransactionClient) => {
    const existing = await db.masterValue.findUnique({
      where: { id: masterValueId },
    });
    if (!existing) {
      throw domainError("NOT_FOUND", { masterValueId: "not_found" });
    }
    assertTenant(actor, existing.tenantId);
    requirePermission(actor, "hris.master.manage", {
      tenantId: existing.tenantId,
    });
    return archiveMasterRecord(db, actor, existing);
  };
  return withOptionalTransaction(tx, run);
}
