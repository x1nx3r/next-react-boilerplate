import type { Prisma } from "@/generated/prisma/client";
import { writeAudit } from "@/lib/audit/write";
import type { ActorContext } from "@/lib/identity/actor-core";
import { assertTenant, requirePermission } from "@/lib/identity/authorize";
import { domainError } from "@/lib/platform/errors";
import {
  assertActorWritable,
  createPositionSchema,
  parseWithSchema,
  requireActorIdentity,
  updatePositionSchema,
  withOptionalTransaction,
  type CreatePositionInput,
  type UpdatePositionInput,
} from "./org-schemas";

type PositionRecord = {
  id: string;
  tenantId: string;
  companyId: string | null;
  title: string;
  orgUnitId: string | null;
  jobFamilyId: string | null;
  levelId: string | null;
  gradeId: string | null;
  status: string;
};

function serializePosition(position: PositionRecord) {
  return {
    positionId: position.id,
    companyId: position.companyId,
    title: position.title,
    orgUnitId: position.orgUnitId,
    jobFamilyId: position.jobFamilyId,
    levelId: position.levelId,
    gradeId: position.gradeId,
    status: position.status,
  };
}

async function assertCompanyInTenant(
  db: Prisma.TransactionClient,
  actor: ActorContext,
  companyId: string | null,
): Promise<void> {
  if (!companyId) return;
  const company = await db.company.findFirst({
    where: { id: companyId, tenantId: actor.tenantId },
    select: { id: true },
  });
  if (!company) {
    throw domainError("TENANT_SCOPE_VIOLATION", {
      companyId: "not_in_tenant",
    });
  }
}

async function assertActiveMaster(
  db: Prisma.TransactionClient,
  tenantId: string,
  masterId: string | null | undefined,
  expectedType: "JOB_FAMILY" | "LEVEL" | "GRADE",
  field: string,
): Promise<void> {
  if (masterId === null || masterId === undefined) return;
  const value = await db.masterValue.findFirst({
    where: {
      id: masterId,
      tenantId,
      type: expectedType,
      active: true,
    },
    select: { id: true },
  });
  if (!value) {
    throw domainError("VALIDATION_FAILED", { [field]: "invalid_master_value" });
  }
}

async function assertOrgUnitReference(
  db: Prisma.TransactionClient,
  tenantId: string,
  companyId: string | null,
  orgUnitId: string | null | undefined,
): Promise<void> {
  if (orgUnitId === null || orgUnitId === undefined) return;
  const unit = await db.organizationUnit.findFirst({
    where: {
      id: orgUnitId,
      tenantId,
      ...(companyId ? { companyId } : {}),
    },
    select: { id: true },
  });
  if (!unit) {
    throw domainError("VALIDATION_FAILED", { orgUnitId: "invalid_org_unit" });
  }
}

export async function createPosition(
  actor: ActorContext,
  input: CreatePositionInput,
  tx?: Prisma.TransactionClient,
) {
  requireActorIdentity(actor);
  assertActorWritable(actor);
  const data = parseWithSchema(createPositionSchema, input);
  const companyId = data.companyId ?? null;
  requirePermission(actor, "hris.position.manage", {
    tenantId: actor.tenantId,
    companyId,
  });
  const run = async (db: Prisma.TransactionClient) => {
    await assertCompanyInTenant(db, actor, companyId);
    await assertOrgUnitReference(db, actor.tenantId, companyId, data.orgUnitId);
    await assertActiveMaster(
      db,
      actor.tenantId,
      data.jobFamilyId,
      "JOB_FAMILY",
      "jobFamilyId",
    );
    await assertActiveMaster(
      db,
      actor.tenantId,
      data.levelId,
      "LEVEL",
      "levelId",
    );
    await assertActiveMaster(
      db,
      actor.tenantId,
      data.gradeId,
      "GRADE",
      "gradeId",
    );
    const created = await db.position.create({
      data: {
        tenantId: actor.tenantId,
        companyId,
        title: data.title,
        orgUnitId: data.orgUnitId ?? null,
        jobFamilyId: data.jobFamilyId ?? null,
        levelId: data.levelId ?? null,
        gradeId: data.gradeId ?? null,
        status: data.status ?? "ACTIVE",
      },
    });
    await writeAudit(db, {
      ctx: actor,
      tenantId: actor.tenantId,
      companyId: created.companyId,
      action: "POSITION_CREATED",
      entityType: "Position",
      entityId: created.id,
      after: serializePosition(created),
    });
    return created;
  };
  return withOptionalTransaction(tx, run);
}

export async function updatePosition(
  actor: ActorContext,
  positionId: string,
  patch: UpdatePositionInput,
  tx?: Prisma.TransactionClient,
) {
  requireActorIdentity(actor);
  assertActorWritable(actor);
  if (typeof positionId !== "string" || positionId.length === 0) {
    throw domainError("VALIDATION_FAILED", { positionId: "must_not_be_empty" });
  }
  const data = parseWithSchema(updatePositionSchema, patch);
  if (Object.keys(data).length === 0) {
    throw domainError("VALIDATION_FAILED", { input: "must_not_be_empty" });
  }
  const run = async (db: Prisma.TransactionClient) => {
    const existing = await db.position.findUnique({
      where: { id: positionId },
    });
    if (!existing) {
      throw domainError("NOT_FOUND", { positionId: "not_found" });
    }
    assertTenant(actor, existing.tenantId);
    requirePermission(actor, "hris.position.manage", {
      tenantId: existing.tenantId,
      companyId: existing.companyId,
    });
    if (data.orgUnitId !== undefined) {
      await assertOrgUnitReference(
        db,
        existing.tenantId,
        existing.companyId,
        data.orgUnitId,
      );
    }
    if (data.jobFamilyId !== undefined) {
      await assertActiveMaster(
        db,
        existing.tenantId,
        data.jobFamilyId,
        "JOB_FAMILY",
        "jobFamilyId",
      );
    }
    if (data.levelId !== undefined) {
      await assertActiveMaster(
        db,
        existing.tenantId,
        data.levelId,
        "LEVEL",
        "levelId",
      );
    }
    if (data.gradeId !== undefined) {
      await assertActiveMaster(
        db,
        existing.tenantId,
        data.gradeId,
        "GRADE",
        "gradeId",
      );
    }
    const updated = await db.position.update({
      where: { id: existing.id },
      data: {
        ...(data.title !== undefined ? { title: data.title } : {}),
        ...(data.orgUnitId !== undefined ? { orgUnitId: data.orgUnitId } : {}),
        ...(data.jobFamilyId !== undefined
          ? { jobFamilyId: data.jobFamilyId }
          : {}),
        ...(data.levelId !== undefined ? { levelId: data.levelId } : {}),
        ...(data.gradeId !== undefined ? { gradeId: data.gradeId } : {}),
        ...(data.status !== undefined ? { status: data.status } : {}),
      },
    });
    await writeAudit(db, {
      ctx: actor,
      tenantId: existing.tenantId,
      companyId: existing.companyId,
      action: "POSITION_UPDATED",
      entityType: "Position",
      entityId: existing.id,
      before: serializePosition(existing),
      after: serializePosition(updated),
    });
    return updated;
  };
  return withOptionalTransaction(tx, run);
}
