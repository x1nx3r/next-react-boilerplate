import "dotenv/config";
import { ulid } from "ulid";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import type { Prisma } from "@/generated/prisma/client";
import type { ActorContext } from "@/lib/identity/actor-core";
import { PermissionError } from "@/lib/identity/authorize";
import { getPlatformPrisma } from "@/lib/platform/db";
import { DomainError } from "@/lib/platform/errors";
import {
  getSchedule,
  getShift,
  getSite,
  listSchedules,
  listShifts,
  listSites,
} from "@/lib/attendance/queries";
import { changeSchedule, createSchedule } from "@/lib/attendance/schedules";
import { findScheduleForDate } from "@/lib/attendance/context";
import { addDaysToDateOnly, localDateString } from "@/lib/attendance/time";
import {
  createShift,
  updateShift,
  archiveShift,
} from "@/lib/attendance/shifts";
import { createSite, updateSite, archiveSite } from "@/lib/attendance/sites";

process.env.DATABASE_URL ??=
  "postgresql://postgres:postgres@127.0.0.1:5432/next_boilerplate?schema=public";
const prisma = getPlatformPrisma();
const runMarker = ulid();
let groupId: string;
let tenantId: string;
let companyAId: string;
let companyBId: string;
let seededStcBaseline: string | null = null;
let seededTcnBaseline: string | null = null;

function makeActor(overrides: Partial<ActorContext> = {}): ActorContext {
  const now = new Date();
  return {
    userId: `user-attendance-${runMarker}`,
    tenantId,
    companyIds: [companyAId, companyBId],
    permissions: new Set([
      "hris.attendance.read",
      "hris.attendance.site.manage",
      "hris.attendance.schedule.manage",
    ]),
    scopes: [
      {
        scopeType: "TENANT",
        companyId: null,
        orgUnitId: null,
        effectiveFrom: new Date(now.getTime() - 60_000),
        effectiveTo: null,
      },
    ],
    impersonation: null,
    requestId: "req_attendance_test",
    ...overrides,
  };
}

class RollbackSignal extends Error {}

async function withRollback<T>(
  fn: (tx: Prisma.TransactionClient) => Promise<T>,
): Promise<T> {
  let result: T | undefined;
  try {
    await prisma.$transaction(async (tx) => {
      result = await fn(tx);
      throw new RollbackSignal();
    });
  } catch (error) {
    if (!(error instanceof RollbackSignal)) throw error;
  }
  return result as T;
}

async function captureDomainError(
  promise: Promise<unknown>,
): Promise<DomainError> {
  try {
    await promise;
  } catch (error) {
    if (error instanceof DomainError) return error;
    throw error;
  }
  throw new Error("Expected a DomainError to be thrown.");
}

async function capturePermissionError(
  promise: Promise<unknown>,
): Promise<PermissionError> {
  try {
    await promise;
  } catch (error) {
    if (error instanceof PermissionError) return error;
    throw error;
  }
  throw new Error("Expected a PermissionError to be thrown.");
}

async function createEmployeeFixture(
  tx: Prisma.TransactionClient,
  companyId: string = companyAId,
) {
  const person = await tx.person.create({
    data: { tenantId, legalName: `Attendance Person ${ulid()}` },
  });
  return tx.employee.create({
    data: {
      tenantId,
      personId: person.id,
      employeeCode: `ATT-${ulid()}`,
      companyId,
      status: "ACTIVE",
      statusEffectiveAt: new Date(),
    },
  });
}

const COMPANY_TZ = "Asia/Jakarta";

function futureDay(offset: number): string {
  return addDaysToDateOnly(localDateString(new Date(), COMPANY_TZ), offset);
}

function utcDate(dateOnly: string): Date {
  return new Date(`${dateOnly}T00:00:00.000Z`);
}

async function setEmploymentOrgUnit(
  tx: Prisma.TransactionClient,
  employeeId: string,
  companyId: string,
  orgUnitId: string | null,
) {
  await tx.employment.create({
    data: {
      tenantId,
      employeeId,
      companyId,
      orgUnitId,
      startDate: new Date("2020-01-01T00:00:00.000Z"),
      status: "ACTIVE",
      statusEffectiveAt: new Date("2020-01-01T00:00:00.000Z"),
    },
  });
}

async function createOrgUnit(
  tx: Prisma.TransactionClient,
  input: {
    companyId: string;
    type: "DIVISION" | "DEPARTMENT" | "TEAM";
    parentId?: string | null;
  },
) {
  const code = `${input.type.slice(0, 3)}-${ulid()}`;
  return tx.organizationUnit.create({
    data: {
      tenantId,
      companyId: input.companyId,
      parentId: input.parentId ?? null,
      type: input.type,
      code,
      name: `Unit ${code}`,
    },
  });
}

async function seededCounts(code: string): Promise<string | null> {
  const tenant = await prisma.tenant.findUnique({
    where: { code },
    select: { id: true },
  });
  if (!tenant) return null;
  const [
    auditEvents,
    workSites,
    shifts,
    workSchedules,
    attendanceEvents,
    employees,
    persons,
  ] = await Promise.all([
    prisma.auditEvent.count({ where: { tenantId: tenant.id } }),
    prisma.workSite.count({ where: { tenantId: tenant.id } }),
    prisma.shift.count({ where: { tenantId: tenant.id } }),
    prisma.workSchedule.count({ where: { tenantId: tenant.id } }),
    prisma.attendanceEvent.count({ where: { tenantId: tenant.id } }),
    prisma.employee.count({ where: { tenantId: tenant.id } }),
    prisma.person.count({ where: { tenantId: tenant.id } }),
  ]);
  return JSON.stringify({
    auditEvents,
    workSites,
    shifts,
    workSchedules,
    attendanceEvents,
    employees,
    persons,
  });
}

beforeAll(async () => {
  seededStcBaseline = await seededCounts("STC");
  seededTcnBaseline = await seededCounts("TCN");
  const group = await prisma.group.create({
    data: { code: `TEST-ATT-GROUP-${runMarker}`, name: "W2.1 attendance test" },
  });
  groupId = group.id;
  const tenant = await prisma.tenant.create({
    data: {
      groupId: group.id,
      code: `TEST-ATT-TENANT-${runMarker}`,
      name: "W2.1 attendance test tenant",
    },
  });
  tenantId = tenant.id;
  const compA = await prisma.company.create({
    data: { tenantId, groupId, code: `AA-${runMarker}`, name: "Company A" },
  });
  companyAId = compA.id;
  const compB = await prisma.company.create({
    data: { tenantId, groupId, code: `AB-${runMarker}`, name: "Company B" },
  });
  companyBId = compB.id;
});

afterAll(async () => {
  const strayAuditRows = await prisma.auditEvent.count({
    where: { tenantId },
  });
  if (strayAuditRows !== 0) {
    throw new Error(
      `Expected rollback-only audit fixtures, found ${strayAuditRows} persisted audit rows.`,
    );
  }
  await prisma.attendanceEvent.deleteMany({ where: { tenantId } });
  await prisma.workSchedule.deleteMany({ where: { tenantId } });
  await prisma.workSite.deleteMany({ where: { tenantId } });
  await prisma.shift.deleteMany({ where: { tenantId } });
  await prisma.employee.deleteMany({ where: { tenantId } });
  await prisma.person.deleteMany({ where: { tenantId } });
  await prisma.company.deleteMany({ where: { tenantId } });
  await prisma.tenant.delete({ where: { id: tenantId } });
  await prisma.group.delete({ where: { id: groupId } });
  const stcAfter = await seededCounts("STC");
  const tcnAfter = await seededCounts("TCN");
  if (stcAfter !== seededStcBaseline || tcnAfter !== seededTcnBaseline) {
    throw new Error("Seeded STC/TCN row counts changed.");
  }
  await prisma.$disconnect();
});

describe("work sites and geofences", () => {
  it("creates, validates, updates and soft-archives sites with audits", async () => {
    await withRollback(async (tx) => {
      const actor = makeActor();
      const site = await createSite(
        actor,
        {
          companyId: companyAId,
          name: "Site A",
          address: "Karawang",
          timezone: "Asia/Jakarta",
          latitude: -6.3047,
          longitude: 107.3,
          radiusM: 150,
        },
        tx,
      );
      expect(site.companyId).toBe(companyAId);
      expect(site.active).toBe(true);
      expect(site.latitude).toBeCloseTo(-6.3047, 4);
      const createdAudit = await tx.auditEvent.findFirst({
        where: { tenantId, entityId: site.id, action: "SITE_CREATED" },
      });
      expect(createdAudit).not.toBeNull();

      const badLatitude = await captureDomainError(
        createSite(
          actor,
          {
            companyId: companyAId,
            name: "Bad",
            latitude: 95,
            longitude: 107.3,
            radiusM: 10,
          },
          tx,
        ),
      );
      expect(badLatitude.code).toBe("VALIDATION_FAILED");
      expect(badLatitude.httpStatus).toBe(422);
      expect(badLatitude.fields?.latitude).toBeDefined();

      const badRadius = await captureDomainError(
        createSite(
          actor,
          {
            companyId: companyAId,
            name: "Bad Radius",
            radiusM: 0,
          },
          tx,
        ),
      );
      expect(badRadius.code).toBe("VALIDATION_FAILED");
      expect(badRadius.fields?.radiusM).toBeDefined();

      const halfGeofence = await captureDomainError(
        createSite(
          actor,
          {
            companyId: companyAId,
            name: "Half",
            latitude: -6.3,
            radiusM: 10,
          },
          tx,
        ),
      );
      expect(halfGeofence.code).toBe("VALIDATION_FAILED");

      const badTimezone = await captureDomainError(
        createSite(
          actor,
          {
            companyId: companyAId,
            name: "Bad Timezone",
            timezone: "Mars/Olympus",
          },
          tx,
        ),
      );
      expect(badTimezone.code).toBe("VALIDATION_FAILED");
      expect(badTimezone.fields?.timezone).toBeDefined();

      const updated = await updateSite(
        actor,
        site.id,
        { name: "Site A Renamed", radiusM: 200 },
        tx,
      );
      expect(updated.name).toBe("Site A Renamed");
      expect(updated.radiusM).toBe(200);
      const updatedAudit = await tx.auditEvent.findFirst({
        where: { tenantId, entityId: site.id, action: "SITE_UPDATED" },
      });
      expect(updatedAudit).not.toBeNull();

      const unfenced = await createSite(
        actor,
        { companyId: companyAId, name: "No Geofence" },
        tx,
      );
      const invalidPartialUpdate = await captureDomainError(
        updateSite(actor, unfenced.id, { latitude: -6.3 }, tx),
      );
      expect(invalidPartialUpdate.code).toBe("VALIDATION_FAILED");

      const archived = await archiveSite(actor, unfenced.id, tx);
      expect(archived.active).toBe(false);
      expect(
        await tx.workSite.findUnique({ where: { id: unfenced.id } }),
      ).not.toBeNull();
      const archivedAudit = await tx.auditEvent.findFirst({
        where: { tenantId, entityId: unfenced.id, action: "SITE_ARCHIVED" },
      });
      expect(archivedAudit).not.toBeNull();

      const employee = await createEmployeeFixture(tx, companyAId);
      await tx.attendanceEvent.create({
        data: {
          tenantId,
          employeeId: employee.id,
          eventType: "CLOCK_IN",
          sourceType: "MOBILE",
          occurredAt: new Date(),
          siteId: site.id,
        },
      });
      const inUse = await captureDomainError(archiveSite(actor, site.id, tx));
      expect(inUse.code).toBe("SITE_IN_USE");
      expect(inUse.httpStatus).toBe(409);
      const inUseUpdate = await captureDomainError(
        updateSite(actor, site.id, { active: false }, tx),
      );
      expect(inUseUpdate.code).toBe("SITE_IN_USE");
      const renamedInUse = await updateSite(
        actor,
        site.id,
        { name: "Still Editable" },
        tx,
      );
      expect(renamedInUse.name).toBe("Still Editable");
    });
  });

  it("enforces tenant, company and permission scope on site queries", async () => {
    await withRollback(async (tx) => {
      const actor = makeActor();
      const scoped = makeActor({ companyIds: [companyAId] });
      const siteA = await createSite(
        actor,
        { companyId: companyAId, name: "Scope A" },
        tx,
      );
      const siteB = await createSite(
        actor,
        { companyId: companyBId, name: "Scope B" },
        tx,
      );
      const listedScoped = await listSites(scoped, {}, tx);
      expect(listedScoped.some((site) => site.id === siteA.id)).toBe(true);
      expect(listedScoped.some((site) => site.id === siteB.id)).toBe(false);
      const filtered = await listSites(actor, { companyId: companyBId }, tx);
      expect(filtered.every((site) => site.companyId === companyBId)).toBe(
        true,
      );
      const deniedCreate = await capturePermissionError(
        createSite(scoped, { companyId: companyBId, name: "Denied" }, tx),
      );
      expect(deniedCreate.code).toBe("FORBIDDEN_SCOPE");
      const deniedRead = await capturePermissionError(
        getSite(scoped, siteB.id, tx),
      );
      expect(deniedRead.code).toBe("FORBIDDEN_SCOPE");
      const otherTenant = makeActor({ tenantId: `other-${runMarker}` });
      const crossTenant = await capturePermissionError(
        getSite(otherTenant, siteA.id, tx),
      );
      expect(crossTenant.code).toBe("TENANT_SCOPE_VIOLATION");
      const noPermission = makeActor({ permissions: new Set() });
      const deniedCreatePerm = await capturePermissionError(
        createSite(
          noPermission,
          { companyId: companyAId, name: "No Perm" },
          tx,
        ),
      );
      expect(deniedCreatePerm.code).toBe("FORBIDDEN_SCOPE");
      const deniedList = await capturePermissionError(
        listSites(noPermission, {}, tx),
      );
      expect(deniedList.code).toBe("FORBIDDEN_SCOPE");
      const missing = await captureDomainError(
        getSite(actor, `missing-${runMarker}`, tx),
      );
      expect(missing.code).toBe("NOT_FOUND");
    });
  });
});

describe("shifts", () => {
  it("creates, validates, updates and archives shifts with audits", async () => {
    await withRollback(async (tx) => {
      const actor = makeActor();
      const shift = await createShift(
        actor,
        {
          code: `DAY-${runMarker}`,
          name: "Day Shift",
          companyId: companyAId,
          startMinute: 8 * 60,
          endMinute: 17 * 60,
          breakMinutes: 60,
          lateToleranceMinutes: 5,
        },
        tx,
      );
      expect(shift.active).toBe(true);
      expect(shift.crossesMidnight).toBe(false);
      const createdAudit = await tx.auditEvent.findFirst({
        where: { tenantId, entityId: shift.id, action: "SHIFT_CREATED" },
      });
      expect(createdAudit).not.toBeNull();

      const duplicate = await captureDomainError(
        createShift(
          actor,
          {
            code: `DAY-${runMarker}`,
            name: "Duplicate",
            startMinute: 480,
            endMinute: 1020,
          },
          tx,
        ),
      );
      expect(duplicate.code).toBe("SHIFT_CODE_CONFLICT");
      expect(duplicate.httpStatus).toBe(409);

      const badWindow = await captureDomainError(
        createShift(
          actor,
          {
            code: `BAD-${runMarker}`,
            name: "Bad",
            startMinute: 1020,
            endMinute: 480,
          },
          tx,
        ),
      );
      expect(badWindow.code).toBe("VALIDATION_FAILED");

      const badMidnight = await captureDomainError(
        createShift(
          actor,
          {
            code: `BADM-${runMarker}`,
            name: "Bad Midnight",
            startMinute: 480,
            endMinute: 1020,
            crossesMidnight: true,
          },
          tx,
        ),
      );
      expect(badMidnight.code).toBe("VALIDATION_FAILED");
      expect(badMidnight.fields?.crossesMidnight).toBeDefined();

      const night = await createShift(
        actor,
        {
          code: `NIGHT-${runMarker}`,
          name: "Night",
          startMinute: 20 * 60,
          endMinute: 5 * 60,
          crossesMidnight: true,
        },
        tx,
      );
      expect(night.crossesMidnight).toBe(true);
      expect(night.companyId).toBeNull();

      const updated = await updateShift(
        actor,
        shift.id,
        { name: "Day Renamed", lateToleranceMinutes: 10 },
        tx,
      );
      expect(updated.name).toBe("Day Renamed");
      expect(updated.lateToleranceMinutes).toBe(10);
      const updatedAudit = await tx.auditEvent.findFirst({
        where: { tenantId, entityId: shift.id, action: "SHIFT_UPDATED" },
      });
      expect(updatedAudit).not.toBeNull();

      const schedule = await createSchedule(
        actor,
        {
          companyId: companyAId,
          scopeType: "COMPANY",
          shiftId: shift.id,
          effectiveFrom: futureDay(1),
          effectiveTo: futureDay(10),
          workDays: [1, 2, 3, 4, 5],
        },
        tx,
      );
      const inUse = await captureDomainError(
        updateShift(actor, shift.id, { active: false }, tx),
      );
      expect(inUse.code).toBe("SHIFT_IN_USE");
      expect(inUse.httpStatus).toBe(409);
      const archiveInUse = await captureDomainError(
        archiveShift(actor, shift.id, tx),
      );
      expect(archiveInUse.code).toBe("SHIFT_IN_USE");
      await tx.workSchedule.update({
        where: { id: schedule.id },
        data: { effectiveTo: new Date("2020-01-01T00:00:00.000Z") },
      });
      const archived = await archiveShift(actor, shift.id, tx);
      expect(archived.active).toBe(false);
      const archivedAudit = await tx.auditEvent.findFirst({
        where: { tenantId, entityId: shift.id, action: "SHIFT_ARCHIVED" },
      });
      expect(archivedAudit).not.toBeNull();
    });
  });

  it("scopes shift lists by company and rejects out-of-scope writes", async () => {
    await withRollback(async (tx) => {
      const actor = makeActor();
      const scoped = makeActor({ companyIds: [companyAId] });
      const shiftA = await createShift(
        actor,
        {
          code: `SA-${runMarker}`,
          name: "Shift A",
          companyId: companyAId,
          startMinute: 480,
          endMinute: 1020,
        },
        tx,
      );
      const shiftB = await createShift(
        actor,
        {
          code: `SB-${runMarker}`,
          name: "Shift B",
          companyId: companyBId,
          startMinute: 480,
          endMinute: 1020,
        },
        tx,
      );
      const listed = await listShifts(scoped, {}, tx);
      expect(listed.some((shift) => shift.id === shiftA.id)).toBe(true);
      expect(listed.some((shift) => shift.id === shiftB.id)).toBe(false);
      const denied = await capturePermissionError(
        updateShift(scoped, shiftB.id, { name: "Denied" }, tx),
      );
      expect(denied.code).toBe("FORBIDDEN_SCOPE");
      const deniedCreate = await capturePermissionError(
        createShift(
          scoped,
          {
            code: `DENY-${runMarker}`,
            name: "Denied",
            companyId: companyBId,
            startMinute: 480,
            endMinute: 1020,
          },
          tx,
        ),
      );
      expect(deniedCreate.code).toBe("FORBIDDEN_SCOPE");
      const fetched = await getShift(actor, shiftA.id, tx);
      expect(fetched.code).toBe(shiftA.code);
    });
  });
});

describe("work schedules", () => {
  it("creates scoped schedules, validates targets and blocks same-scope overlaps", async () => {
    await withRollback(async (tx) => {
      const actor = makeActor();
      const employee = await createEmployeeFixture(tx, companyAId);
      const shift = await createShift(
        actor,
        {
          code: `SCH-${runMarker}`,
          name: "Schedule Shift",
          companyId: companyAId,
          startMinute: 480,
          endMinute: 1020,
        },
        tx,
      );
      const division = await createOrgUnit(tx, {
        companyId: companyAId,
        type: "DIVISION",
      });
      const department = await createOrgUnit(tx, {
        companyId: companyAId,
        type: "DEPARTMENT",
        parentId: division.id,
      });
      const otherCompanyUnit = await createOrgUnit(tx, {
        companyId: companyBId,
        type: "DEPARTMENT",
      });
      const from = futureDay(1);
      const to = futureDay(30);
      const first = await createSchedule(
        actor,
        {
          companyId: companyAId,
          scopeType: "COMPANY",
          effectiveFrom: from,
          effectiveTo: to,
          shiftId: shift.id,
          workDays: [5, 1, 2, 3, 4],
        },
        tx,
      );
      expect(first.companyId).toBe(companyAId);
      expect(first.scopeType).toBe("COMPANY");
      expect(first.employeeId).toBeNull();
      expect(first.orgUnitIds).toEqual([]);
      expect(first.workDays).toEqual([1, 2, 3, 4, 5]);
      expect(first.effectiveFrom).toBe(from);
      expect(first.effectiveTo).toBe(to);
      const createdAudit = await tx.auditEvent.findFirst({
        where: { tenantId, entityId: first.id, action: "SCHEDULE_CREATED" },
      });
      expect(createdAudit).not.toBeNull();

      const overlap = await captureDomainError(
        createSchedule(
          actor,
          {
            companyId: companyAId,
            scopeType: "COMPANY",
            effectiveFrom: futureDay(15),
            effectiveTo: futureDay(45),
            workDays: [1, 2, 3, 4, 5],
          },
          tx,
        ),
      );
      expect(overlap.code).toBe("SCHEDULE_OVERLAP");
      expect(overlap.httpStatus).toBe(409);

      // An org-unit schedule may overlap company-wide: precedence resolves it.
      const orgSchedule = await createSchedule(
        actor,
        {
          companyId: companyAId,
          scopeType: "ORG_UNIT",
          orgUnitIds: [department.id, division.id],
          effectiveFrom: from,
          effectiveTo: to,
          workDays: [1, 2, 3, 4, 5],
        },
        tx,
      );
      expect(orgSchedule.scopeType).toBe("ORG_UNIT");
      expect(new Set(orgSchedule.orgUnitIds)).toEqual(
        new Set([department.id, division.id]),
      );
      expect(orgSchedule.orgUnits).toHaveLength(2);

      const orgOverlap = await captureDomainError(
        createSchedule(
          actor,
          {
            companyId: companyAId,
            scopeType: "ORG_UNIT",
            orgUnitIds: [department.id],
            effectiveFrom: futureDay(5),
            workDays: [1],
          },
          tx,
        ),
      );
      expect(orgOverlap.code).toBe("SCHEDULE_OVERLAP");

      const employeeSchedule = await createSchedule(
        actor,
        {
          companyId: companyAId,
          scopeType: "EMPLOYEE",
          employeeId: employee.id,
          effectiveFrom: from,
          workDays: [1, 2, 3, 4, 5],
        },
        tx,
      );
      expect(employeeSchedule.employeeId).toBe(employee.id);
      const employeeOverlap = await captureDomainError(
        createSchedule(
          actor,
          {
            companyId: companyAId,
            scopeType: "EMPLOYEE",
            employeeId: employee.id,
            effectiveFrom: futureDay(10),
            workDays: [1],
          },
          tx,
        ),
      );
      expect(employeeOverlap.code).toBe("SCHEDULE_OVERLAP");

      const futureChange = await changeSchedule(
        actor,
        employeeSchedule.id,
        {
          scopeType: "COMPANY",
          shiftId: null,
          effectiveFrom: futureDay(40),
          effectiveTo: futureDay(60),
          workDays: [6, 7],
        },
        tx,
      );
      expect(futureChange.companyId).toBe(companyAId);
      expect(futureChange.scopeType).toBe("COMPANY");
      expect(futureChange.shiftId).toBeNull();
      expect(futureChange.effectiveFrom).toBe(futureDay(40));
      const endDated = await tx.workSchedule.findUniqueOrThrow({
        where: { id: employeeSchedule.id },
      });
      expect(endDated.effectiveTo?.toISOString().slice(0, 10)).toBe(
        futureDay(39),
      );
      const changeAudit = await tx.auditEvent.findFirst({
        where: {
          tenantId,
          entityId: futureChange.id,
          action: "SCHEDULE_CHANGED",
        },
      });
      expect(changeAudit).not.toBeNull();
      const endDatedAudit = await tx.auditEvent.findFirst({
        where: {
          tenantId,
          entityId: employeeSchedule.id,
          action: "SCHEDULE_END_DATED",
        },
      });
      expect(endDatedAudit).not.toBeNull();

      const pastChange = await captureDomainError(
        changeSchedule(
          actor,
          futureChange.id,
          {
            scopeType: "COMPANY",
            effectiveFrom: futureDay(0),
            workDays: [1],
          },
          tx,
        ),
      );
      expect(pastChange.code).toBe("VALIDATION_FAILED");
      const sameStartChange = await captureDomainError(
        changeSchedule(
          actor,
          futureChange.id,
          {
            scopeType: "COMPANY",
            effectiveFrom: futureDay(40),
            workDays: [1],
          },
          tx,
        ),
      );
      expect(sameStartChange.code).toBe("VALIDATION_FAILED");

      const badPeriod = await captureDomainError(
        createSchedule(
          actor,
          {
            companyId: companyAId,
            scopeType: "COMPANY",
            effectiveFrom: futureDay(80),
            effectiveTo: futureDay(70),
            workDays: [1],
          },
          tx,
        ),
      );
      expect(badPeriod.code).toBe("VALIDATION_FAILED");
      const emptyDays = await captureDomainError(
        createSchedule(
          actor,
          {
            companyId: companyAId,
            scopeType: "COMPANY",
            effectiveFrom: futureDay(80),
            workDays: [],
          },
          tx,
        ),
      );
      expect(emptyDays.code).toBe("VALIDATION_FAILED");
      const duplicateDays = await captureDomainError(
        createSchedule(
          actor,
          {
            companyId: companyAId,
            scopeType: "COMPANY",
            effectiveFrom: futureDay(80),
            workDays: [1, 1],
          },
          tx,
        ),
      );
      expect(duplicateDays.code).toBe("VALIDATION_FAILED");
      const badShift = await captureDomainError(
        createSchedule(
          actor,
          {
            companyId: companyAId,
            scopeType: "COMPANY",
            shiftId: `missing-${runMarker}`,
            effectiveFrom: futureDay(80),
            workDays: [1],
          },
          tx,
        ),
      );
      expect(badShift.code).toBe("VALIDATION_FAILED");
      const badScope = await captureDomainError(
        createSchedule(
          actor,
          {
            companyId: companyAId,
            scopeType: "ORG_UNIT",
            orgUnitIds: [otherCompanyUnit.id],
            effectiveFrom: futureDay(80),
            workDays: [1],
          },
          tx,
        ),
      );
      expect(badScope.code).toBe("VALIDATION_FAILED");
      const pastCreate = await captureDomainError(
        createSchedule(
          actor,
          {
            companyId: companyAId,
            scopeType: "COMPANY",
            effectiveFrom: futureDay(-1),
            workDays: [1],
          },
          tx,
        ),
      );
      expect(pastCreate.code).toBe("VALIDATION_FAILED");
    });
  });

  it("resolves employee > deepest org unit > company and applies future-dated changes", async () => {
    await withRollback(async (tx) => {
      const actor = makeActor();
      const division = await createOrgUnit(tx, {
        companyId: companyAId,
        type: "DIVISION",
      });
      const department = await createOrgUnit(tx, {
        companyId: companyAId,
        type: "DEPARTMENT",
        parentId: division.id,
      });
      const team = await createOrgUnit(tx, {
        companyId: companyAId,
        type: "TEAM",
        parentId: department.id,
      });
      const otherDivision = await createOrgUnit(tx, {
        companyId: companyAId,
        type: "DIVISION",
      });
      const empTeam = await createEmployeeFixture(tx, companyAId);
      await setEmploymentOrgUnit(tx, empTeam.id, companyAId, team.id);
      const empDept = await createEmployeeFixture(tx, companyAId);
      await setEmploymentOrgUnit(tx, empDept.id, companyAId, department.id);
      const empDiv = await createEmployeeFixture(tx, companyAId);
      await setEmploymentOrgUnit(tx, empDiv.id, companyAId, division.id);
      const empCompany = await createEmployeeFixture(tx, companyAId);

      const shiftCompany = await createShift(
        actor,
        {
          code: `CO-${runMarker}`,
          name: "Company Shift",
          companyId: companyAId,
          startMinute: 480,
          endMinute: 1020,
        },
        tx,
      );
      const shiftDivision = await createShift(
        actor,
        {
          code: `DV-${runMarker}`,
          name: "Division Shift",
          companyId: companyAId,
          startMinute: 480,
          endMinute: 1020,
        },
        tx,
      );
      const shiftDepartment = await createShift(
        actor,
        {
          code: `DP-${runMarker}`,
          name: "Department Shift",
          companyId: companyAId,
          startMinute: 480,
          endMinute: 1020,
        },
        tx,
      );
      const shiftEmployee = await createShift(
        actor,
        {
          code: `EM-${runMarker}`,
          name: "Employee Shift",
          companyId: companyAId,
          startMinute: 480,
          endMinute: 1020,
        },
        tx,
      );
      const shiftFuture = await createShift(
        actor,
        {
          code: `FU-${runMarker}`,
          name: "Future Shift",
          companyId: companyAId,
          startMinute: 480,
          endMinute: 1020,
        },
        tx,
      );
      const start = futureDay(1);
      await createSchedule(
        actor,
        {
          companyId: companyAId,
          scopeType: "COMPANY",
          shiftId: shiftCompany.id,
          effectiveFrom: start,
          workDays: [1, 2, 3, 4, 5],
        },
        tx,
      );
      await createSchedule(
        actor,
        {
          companyId: companyAId,
          scopeType: "ORG_UNIT",
          orgUnitIds: [division.id, otherDivision.id],
          shiftId: shiftDivision.id,
          effectiveFrom: start,
          workDays: [1, 2, 3, 4, 5],
        },
        tx,
      );
      const departmentSchedule = await createSchedule(
        actor,
        {
          companyId: companyAId,
          scopeType: "ORG_UNIT",
          orgUnitIds: [department.id],
          shiftId: shiftDepartment.id,
          effectiveFrom: start,
          workDays: [1, 2, 3, 4, 5],
        },
        tx,
      );
      await createSchedule(
        actor,
        {
          companyId: companyAId,
          scopeType: "EMPLOYEE",
          employeeId: empTeam.id,
          shiftId: shiftEmployee.id,
          effectiveFrom: start,
          workDays: [1, 2, 3, 4, 5],
        },
        tx,
      );

      const resolve = (employeeId: string, day: string) =>
        findScheduleForDate(tx, employeeId, tenantId, utcDate(day));

      expect((await resolve(empTeam.id, start))?.shiftId).toBe(
        shiftEmployee.id,
      );
      expect((await resolve(empDept.id, start))?.shiftId).toBe(
        shiftDepartment.id,
      );
      expect((await resolve(empDiv.id, start))?.shiftId).toBe(shiftDivision.id);
      expect((await resolve(empCompany.id, start))?.shiftId).toBe(
        shiftCompany.id,
      );
      expect(await resolve(empTeam.id, futureDay(0))).toBeNull();

      const changed = await changeSchedule(
        actor,
        departmentSchedule.id,
        {
          scopeType: "ORG_UNIT",
          orgUnitIds: [department.id],
          shiftId: shiftFuture.id,
          effectiveFrom: futureDay(20),
          workDays: [1, 2, 3, 4, 5],
        },
        tx,
      );
      expect(changed.effectiveFrom).toBe(futureDay(20));
      expect((await resolve(empDept.id, futureDay(10)))?.shiftId).toBe(
        shiftDepartment.id,
      );
      expect((await resolve(empDept.id, futureDay(20)))?.shiftId).toBe(
        shiftFuture.id,
      );
      // Employee overrides remain highest precedence across future changes.
      expect((await resolve(empTeam.id, futureDay(20)))?.shiftId).toBe(
        shiftEmployee.id,
      );
    });
  });

  it("applies company scope to schedule queries and writes", async () => {
    await withRollback(async (tx) => {
      const actor = makeActor();
      const scoped = makeActor({ companyIds: [companyAId] });
      const employeeA = await createEmployeeFixture(tx, companyAId);
      const employeeB = await createEmployeeFixture(tx, companyBId);
      const unitA = await createOrgUnit(tx, {
        companyId: companyAId,
        type: "DEPARTMENT",
      });
      const scheduleA = await createSchedule(
        actor,
        {
          companyId: companyAId,
          scopeType: "ORG_UNIT",
          orgUnitIds: [unitA.id],
          effectiveFrom: futureDay(1),
          effectiveTo: futureDay(30),
          workDays: [1, 2, 3, 4, 5],
        },
        tx,
      );
      const employeeSchedule = await createSchedule(
        actor,
        {
          companyId: companyAId,
          scopeType: "EMPLOYEE",
          employeeId: employeeA.id,
          effectiveFrom: futureDay(1),
          effectiveTo: futureDay(30),
          workDays: [1, 2, 3, 4, 5],
        },
        tx,
      );
      const scheduleB = await createSchedule(
        actor,
        {
          companyId: companyBId,
          scopeType: "COMPANY",
          effectiveFrom: futureDay(1),
          effectiveTo: futureDay(30),
          workDays: [1, 2, 3, 4, 5],
        },
        tx,
      );
      const listedScoped = await listSchedules(scoped, {}, tx);
      expect(listedScoped.some((row) => row.id === scheduleA.id)).toBe(true);
      expect(listedScoped.some((row) => row.id === employeeSchedule.id)).toBe(
        true,
      );
      expect(listedScoped.some((row) => row.id === scheduleB.id)).toBe(false);
      const filtered = await listSchedules(
        actor,
        { employeeId: employeeA.id },
        tx,
      );
      expect(filtered).toHaveLength(1);
      expect(filtered[0]?.id).toBe(employeeSchedule.id);
      const byScope = await listSchedules(
        actor,
        { companyId: companyAId, scopeType: "ORG_UNIT" },
        tx,
      );
      expect(byScope).toHaveLength(1);
      expect(byScope[0]?.id).toBe(scheduleA.id);
      const byUnit = await listSchedules(actor, { orgUnitId: unitA.id }, tx);
      expect(byUnit).toHaveLength(1);
      expect(byUnit[0]?.id).toBe(scheduleA.id);

      const deniedRead = await capturePermissionError(
        getSchedule(scoped, scheduleB.id, tx),
      );
      expect(deniedRead.code).toBe("FORBIDDEN_SCOPE");
      const deniedCreate = await capturePermissionError(
        createSchedule(
          scoped,
          {
            companyId: companyBId,
            scopeType: "EMPLOYEE",
            employeeId: employeeB.id,
            effectiveFrom: futureDay(1),
            workDays: [1],
          },
          tx,
        ),
      );
      expect(deniedCreate.code).toBe("FORBIDDEN_SCOPE");
      const noPermission = makeActor({ permissions: new Set() });
      const deniedChange = await capturePermissionError(
        changeSchedule(
          noPermission,
          scheduleA.id,
          {
            scopeType: "COMPANY",
            effectiveFrom: futureDay(10),
            workDays: [1],
          },
          tx,
        ),
      );
      expect(deniedChange.code).toBe("FORBIDDEN_SCOPE");
      const otherTenant = makeActor({ tenantId: `other-${runMarker}` });
      const crossTenant = await capturePermissionError(
        changeSchedule(
          otherTenant,
          scheduleA.id,
          {
            scopeType: "COMPANY",
            effectiveFrom: futureDay(10),
            workDays: [1],
          },
          tx,
        ),
      );
      expect(crossTenant.code).toBe("TENANT_SCOPE_VIOLATION");
      const fetched = await getSchedule(actor, scheduleA.id, tx);
      expect(fetched.id).toBe(scheduleA.id);
      expect(fetched.orgUnitIds).toEqual([unitA.id]);
    });
  });
});
