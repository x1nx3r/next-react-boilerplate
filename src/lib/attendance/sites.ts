import type { Prisma, WorkSite } from "@/generated/prisma/client";
import { writeAudit } from "@/lib/audit/write";
import type { ActorContext } from "@/lib/identity/actor-core";
import { assertTenant, requirePermission } from "@/lib/identity/authorize";
import { domainError } from "@/lib/platform/errors";
import { geofenceValidationErrors, isValidTimezone } from "./rules";
import {
  assertActorWritable,
  attendanceError,
  parseWithSchema,
  requireActorIdentity,
  updateSiteSchema,
  createSiteSchema,
  withOptionalTransaction,
  type CreateSiteInput,
  type UpdateSiteInput,
} from "./schemas";
import { decimalToNumber, serializeSite } from "./serialize";

const DEFAULT_TIMEZONE = "Asia/Jakarta";
const DEFAULT_RADIUS_M = 150;

async function assertCompanyInTenant(
  db: Prisma.TransactionClient,
  tenantId: string,
  companyId: string,
): Promise<void> {
  const company = await db.company.findFirst({
    where: { id: companyId, tenantId },
    select: { id: true },
  });
  if (!company) {
    throw domainError("TENANT_SCOPE_VIOLATION", {
      companyId: "not_in_tenant",
    });
  }
}

function assertGeofenceValid(input: {
  latitude: number | null;
  longitude: number | null;
  radiusM: number;
}): void {
  const errors = geofenceValidationErrors(input);
  if (Object.keys(errors).length > 0) {
    throw domainError("VALIDATION_FAILED", errors);
  }
}

function assertTimezoneValid(timezone: string): void {
  if (!isValidTimezone(timezone)) {
    throw domainError("VALIDATION_FAILED", { timezone: "invalid_timezone" });
  }
}

async function assertSiteNotInUse(
  db: Prisma.TransactionClient,
  existing: WorkSite,
): Promise<void> {
  const count = await db.attendanceEvent.count({
    where: { tenantId: existing.tenantId, siteId: existing.id },
  });
  if (count > 0) {
    throw attendanceError("SITE_IN_USE", 409, { siteId: "in_use" });
  }
}

export async function createSite(
  actor: ActorContext,
  input: CreateSiteInput,
  tx?: Prisma.TransactionClient,
) {
  requireActorIdentity(actor);
  assertActorWritable(actor);
  const data = parseWithSchema(createSiteSchema, input);
  requirePermission(actor, "hris.attendance.site.manage", {
    tenantId: actor.tenantId,
    companyId: data.companyId,
  });
  const timezone = data.timezone ?? DEFAULT_TIMEZONE;
  const radiusM = data.radiusM ?? DEFAULT_RADIUS_M;
  const latitude = data.latitude ?? null;
  const longitude = data.longitude ?? null;
  assertTimezoneValid(timezone);
  assertGeofenceValid({ latitude, longitude, radiusM });
  const run = async (db: Prisma.TransactionClient) => {
    await assertCompanyInTenant(db, actor.tenantId, data.companyId);
    const created = await db.workSite.create({
      data: {
        tenantId: actor.tenantId,
        companyId: data.companyId,
        name: data.name,
        address: data.address ?? null,
        timezone,
        latitude,
        longitude,
        radiusM,
        active: data.active ?? true,
      },
    });
    await writeAudit(db, {
      ctx: actor,
      tenantId: actor.tenantId,
      companyId: created.companyId,
      action: "SITE_CREATED",
      entityType: "WorkSite",
      entityId: created.id,
      after: serializeSite(created),
    });
    return serializeSite(created);
  };
  return withOptionalTransaction(tx, run);
}

export async function updateSite(
  actor: ActorContext,
  siteId: string,
  patch: UpdateSiteInput,
  tx?: Prisma.TransactionClient,
) {
  requireActorIdentity(actor);
  assertActorWritable(actor);
  if (typeof siteId !== "string" || siteId.length === 0) {
    throw domainError("VALIDATION_FAILED", { siteId: "must_not_be_empty" });
  }
  const data = parseWithSchema(updateSiteSchema, patch);
  if (Object.keys(data).length === 0) {
    throw domainError("VALIDATION_FAILED", { input: "must_not_be_empty" });
  }
  const run = async (db: Prisma.TransactionClient) => {
    const existing = await db.workSite.findUnique({ where: { id: siteId } });
    if (!existing) {
      throw domainError("NOT_FOUND", { siteId: "not_found" });
    }
    assertTenant(actor, existing.tenantId);
    requirePermission(actor, "hris.attendance.site.manage", {
      tenantId: existing.tenantId,
      companyId: existing.companyId,
    });
    if (data.companyId !== undefined && data.companyId !== existing.companyId) {
      requirePermission(actor, "hris.attendance.site.manage", {
        tenantId: existing.tenantId,
        companyId: data.companyId,
      });
      await assertCompanyInTenant(db, existing.tenantId, data.companyId);
    }
    const latitude =
      data.latitude !== undefined
        ? data.latitude
        : decimalToNumber(existing.latitude);
    const longitude =
      data.longitude !== undefined
        ? data.longitude
        : decimalToNumber(existing.longitude);
    const radiusM = data.radiusM ?? existing.radiusM;
    const timezone = data.timezone ?? existing.timezone;
    assertTimezoneValid(timezone);
    assertGeofenceValid({ latitude, longitude, radiusM });
    if (data.active === false && existing.active) {
      await assertSiteNotInUse(db, existing);
    }
    const updated = await db.workSite.update({
      where: { id: existing.id },
      data: {
        ...(data.companyId !== undefined ? { companyId: data.companyId } : {}),
        ...(data.name !== undefined ? { name: data.name } : {}),
        ...(data.address !== undefined ? { address: data.address } : {}),
        ...(data.timezone !== undefined ? { timezone: data.timezone } : {}),
        ...(data.latitude !== undefined ? { latitude: data.latitude } : {}),
        ...(data.longitude !== undefined ? { longitude: data.longitude } : {}),
        ...(data.radiusM !== undefined ? { radiusM: data.radiusM } : {}),
        ...(data.active !== undefined ? { active: data.active } : {}),
      },
    });
    await writeAudit(db, {
      ctx: actor,
      tenantId: existing.tenantId,
      companyId: updated.companyId,
      action: "SITE_UPDATED",
      entityType: "WorkSite",
      entityId: existing.id,
      before: serializeSite(existing),
      after: serializeSite(updated),
    });
    return serializeSite(updated);
  };
  return withOptionalTransaction(tx, run);
}

export async function archiveSite(
  actor: ActorContext,
  siteId: string,
  tx?: Prisma.TransactionClient,
) {
  requireActorIdentity(actor);
  assertActorWritable(actor);
  if (typeof siteId !== "string" || siteId.length === 0) {
    throw domainError("VALIDATION_FAILED", { siteId: "must_not_be_empty" });
  }
  const run = async (db: Prisma.TransactionClient) => {
    const existing = await db.workSite.findUnique({ where: { id: siteId } });
    if (!existing) {
      throw domainError("NOT_FOUND", { siteId: "not_found" });
    }
    assertTenant(actor, existing.tenantId);
    requirePermission(actor, "hris.attendance.site.manage", {
      tenantId: existing.tenantId,
      companyId: existing.companyId,
    });
    if (existing.active) {
      await assertSiteNotInUse(db, existing);
    }
    const updated = await db.workSite.update({
      where: { id: existing.id },
      data: { active: false },
    });
    await writeAudit(db, {
      ctx: actor,
      tenantId: existing.tenantId,
      companyId: existing.companyId,
      action: "SITE_ARCHIVED",
      entityType: "WorkSite",
      entityId: existing.id,
      before: serializeSite(existing),
      after: serializeSite(updated),
    });
    return serializeSite(updated);
  };
  return withOptionalTransaction(tx, run);
}
