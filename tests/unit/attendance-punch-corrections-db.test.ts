import "dotenv/config";
import { linkUserToEmployeeByEmail } from "./identity-fixture";
import { ulid } from "ulid";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import type { Prisma } from "@/generated/prisma/client";
import type { ActorContext } from "@/lib/identity/actor-core";
import { PermissionError } from "@/lib/identity/authorize";
import { getPlatformPrisma } from "@/lib/platform/db";
import { DomainError } from "@/lib/platform/errors";
import {
  checkIn,
  checkOut,
  ingestAttendanceEvents,
  manualEvent,
} from "@/lib/attendance/events";
import {
  bulkAdminCorrection,
  createCorrection,
  decideCorrection,
} from "@/lib/attendance/corrections";
import { runAttendanceMissingPunchJob } from "@/lib/attendance/missing-punch";
import { act, cancelWorkflow, resubmit } from "@/lib/workflow/engine";
import {
  getAttendanceCorrection,
  listAttendanceDays,
  listAttendanceEvents,
  listAttendanceCorrections,
} from "@/lib/attendance/queries";
import { localDateTimeToUtc } from "@/lib/attendance/time";
import { getWorkDayStatus } from "@/lib/attendance/day";
import {
  resolveWfhPolicy,
  setEmployeeWfhPolicy,
} from "@/lib/attendance/employee-policies";

process.env.DATABASE_URL ??=
  "postgresql://postgres:postgres@127.0.0.1:5432/next_boilerplate?schema=public";
const prisma = getPlatformPrisma();
const runMarker = ulid();
const TZ = "Asia/Jakarta";
const WORK_DATE = "2026-12-24";
const NEXT_DATE = "2026-12-25";
const AT_0800 = localDateTimeToUtc(WORK_DATE, 8 * 60, TZ);
const AT_0816 = localDateTimeToUtc(WORK_DATE, 8 * 60 + 16, TZ);
const AT_1700 = localDateTimeToUtc(WORK_DATE, 17 * 60, TZ);
const AT_1800 = localDateTimeToUtc(WORK_DATE, 18 * 60, TZ);
const CORRECTION_NOW = new Date("2026-12-25T02:00:00.000Z");

let groupId = "";
let tenantId = "";
let companyAId: string;
let companyBId: string;
let siteId: string;
let dayShiftId: string;
let nightShiftId: string;
let employee1Id: string;
let employee1UserId: string;
let employee2Id: string;
let managerUserId: string;
let employee3Id: string;
let attendancePhotoDocumentTypeId = "";
let seededStcBaseline: string | null = null;
let seededTcnBaseline: string | null = null;
let stcEmployeeId = "";

function makeActor(overrides: Partial<ActorContext> = {}): ActorContext {
  return {
    userId: employee1UserId,
    tenantId,
    companyIds: [companyAId, companyBId],
    permissions: new Set([
      "hris.attendance.read",
      "hris.attendance.correction.approve",
      "hris.attendance.correction.admin",
      "hris.attendance.event.ingest",
    ]),
    scopes: [
      {
        scopeType: "TENANT",
        companyId: null,
        orgUnitId: null,
        effectiveFrom: new Date("2020-01-01T00:00:00.000Z"),
        effectiveTo: null,
      },
    ],
    impersonation: null,
    requestId: "req_attendance_db_test",
    ...overrides,
  };
}

function ownEmployeeActor(): ActorContext {
  return makeActor({
    userId: employee1UserId,
    permissions: new Set(["hris.attendance.read"]),
    scopes: [
      {
        scopeType: "OWN",
        companyId: companyAId,
        orgUnitId: null,
        effectiveFrom: new Date("2020-01-01T00:00:00.000Z"),
        effectiveTo: null,
      },
    ],
  });
}

function managerActor(): ActorContext {
  return makeActor({
    userId: managerUserId,
    permissions: new Set([
      "hris.attendance.read",
      "hris.attendance.correction.approve",
    ]),
    scopes: [
      {
        scopeType: "DIRECT_REPORTS",
        companyId: companyAId,
        orgUnitId: null,
        effectiveFrom: new Date("2020-01-01T00:00:00.000Z"),
        effectiveTo: null,
      },
    ],
  });
}

function adminActor(): ActorContext {
  return makeActor({ userId: `admin-${runMarker}` });
}

class RollbackSignal extends Error {}

async function withRollback<T>(
  fn: (tx: Prisma.TransactionClient) => Promise<T>,
): Promise<T> {
  let result: T | undefined;
  try {
    await prisma.$transaction(
      async (tx) => {
        result = await fn(tx);
        throw new RollbackSignal();
      },
      { timeout: 60_000 },
    );
  } catch (error) {
    if (!(error instanceof RollbackSignal)) throw error;
  }
  return result as T;
}

async function purgeCommittedTenantRows(): Promise<void> {
  await prisma.$transaction(async (tx) => {
    await tx.$executeRawUnsafe("SET LOCAL session_replication_role = replica");
    await tx.auditEvent.deleteMany({ where: { tenantId } });
    await tx.eventDelivery.deleteMany({
      where: { event: { tenantId } },
    });
    await tx.domainEvent.deleteMany({ where: { tenantId } });
    await tx.notificationMessage.deleteMany({ where: { tenantId } });
    await tx.attendanceCorrection.deleteMany({ where: { tenantId } });
    await tx.attendanceException.deleteMany({ where: { tenantId } });
    await tx.attendanceDay.deleteMany({ where: { tenantId } });
    await tx.attendanceEvent.deleteMany({ where: { tenantId } });
    await tx.approvalAction.deleteMany({ where: { tenantId } });
    await tx.workflowTask.deleteMany({ where: { tenantId } });
    await tx.workflowInstance.deleteMany({ where: { tenantId } });
    await tx.idempotencyKey.deleteMany({ where: { tenantId } });
    await tx.documentVersion.deleteMany({ where: { tenantId } });
    await tx.document.deleteMany({ where: { tenantId } });
  });
}

async function createCorrectionAttachment(
  db: Pick<Prisma.TransactionClient, "document" | "documentVersion">,
  options: {
    employeeId?: string;
    mimeType?: string;
    entityType?: string;
    createdBy?: string;
  } = {},
): Promise<string> {
  const documentId = ulid();
  await db.document.create({
    data: {
      id: documentId,
      tenantId,
      companyId: companyAId,
      documentTypeId: attendancePhotoDocumentTypeId,
      entityType: options.entityType ?? "EMPLOYEE",
      entityId: options.employeeId ?? employee1Id,
      title: "Attendance correction photo",
      createdBy: options.createdBy ?? employee1UserId,
    },
  });
  const version = await db.documentVersion.create({
    data: {
      tenantId,
      documentId,
      versionNumber: 1,
      storageKey: `tests/${documentId}/v1-photo`,
      fileName: "photo.png",
      mimeType: options.mimeType ?? "image/png",
      sizeBytes: 8,
      checksumSha256: "test-checksum",
      status: "CURRENT",
      uploadedBy: employee1UserId,
    },
  });
  await db.document.update({
    where: { id: documentId },
    data: { currentVersionId: version.id },
  });
  return documentId;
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

async function seededCounts(code: string): Promise<string | null> {
  const tenant = await prisma.tenant.findUnique({
    where: { code },
    select: { id: true },
  });
  if (!tenant) return null;
  const [
    auditEvents,
    attendanceEvents,
    attendanceDays,
    attendanceExceptions,
    attendanceCorrections,
    workSchedules,
    employees,
    persons,
    domainEvents,
    notificationMessages,
  ] = await Promise.all([
    prisma.auditEvent.count({ where: { tenantId: tenant.id } }),
    prisma.attendanceEvent.count({ where: { tenantId: tenant.id } }),
    prisma.attendanceDay.count({ where: { tenantId: tenant.id } }),
    prisma.attendanceException.count({ where: { tenantId: tenant.id } }),
    prisma.attendanceCorrection.count({ where: { tenantId: tenant.id } }),
    prisma.workSchedule.count({ where: { tenantId: tenant.id } }),
    prisma.employee.count({ where: { tenantId: tenant.id } }),
    prisma.person.count({ where: { tenantId: tenant.id } }),
    prisma.domainEvent.count({ where: { tenantId: tenant.id } }),
    prisma.notificationMessage.count({ where: { tenantId: tenant.id } }),
  ]);
  return JSON.stringify({
    auditEvents,
    attendanceEvents,
    attendanceDays,
    attendanceExceptions,
    attendanceCorrections,
    workSchedules,
    employees,
    persons,
    domainEvents,
    notificationMessages,
  });
}

async function createPersonEmployee(input: {
  code: string;
  email: string;
  name: string;
}): Promise<{ personId: string; employeeId: string }> {
  const person = await prisma.person.create({
    data: {
      tenantId,
      legalName: input.name,
      personalEmail: input.email,
    },
  });
  const employee = await prisma.employee.create({
    data: {
      tenantId,
      personId: person.id,
      employeeCode: input.code,
      companyId: companyAId,
      status: "ACTIVE",
      statusEffectiveAt: new Date("2020-01-01T00:00:00.000Z"),
    },
  });
  return { personId: person.id, employeeId: employee.id };
}

beforeAll(async () => {
  seededStcBaseline = await seededCounts("STC");
  seededTcnBaseline = await seededCounts("TCN");
  const stcEmployee = await prisma.employee.findFirst({
    where: { tenant: { code: "STC" } },
    select: { id: true },
  });
  stcEmployeeId = stcEmployee?.id ?? "";

  const group = await prisma.group.create({
    data: { code: `TEST-ATT23-G-${runMarker}`, name: "W2.2/2.3 test" },
  });
  groupId = group.id;
  const tenant = await prisma.tenant.create({
    data: {
      groupId,
      code: `TEST-ATT23-T-${runMarker}`,
      name: "W2.2/2.3 test tenant",
      defaultTimezone: TZ,
      status: "INACTIVE",
    },
  });
  tenantId = tenant.id;
  const compA = await prisma.company.create({
    data: {
      tenantId,
      groupId,
      code: `A-${runMarker}`,
      name: "Company A",
      timezone: TZ,
    },
  });
  companyAId = compA.id;
  const compB = await prisma.company.create({
    data: {
      tenantId,
      groupId,
      code: `B-${runMarker}`,
      name: "Company B",
      timezone: TZ,
    },
  });
  companyBId = compB.id;

  const configs = [
    { area: "ATTENDANCE" as const, key: "photo_required", value: false },
    { area: "ATTENDANCE" as const, key: "wfh_enabled", value: true },
    {
      area: "ATTENDANCE" as const,
      key: "wfh_monthly_quota_days",
      value: 1,
    },
    {
      area: "ATTENDANCE" as const,
      key: "correction_window_days",
      value: 7,
    },
    { area: "ATTENDANCE" as const, key: "holidays", value: [] as string[] },
    {
      area: "EMPLOYMENT" as const,
      key: "working_week",
      value: [1, 2, 3, 4, 5, 6, 7],
    },
  ];
  for (const config of configs) {
    await prisma.configEntry.create({
      data: {
        tenantId,
        companyId: null,
        area: config.area,
        key: config.key,
        value: config.value,
        effectiveFrom: new Date("2020-01-01T00:00:00.000Z"),
        createdBy: "test",
      },
    });
  }
  const attendancePhotoDocumentType = await prisma.documentType.create({
    data: {
      tenantId,
      code: "ATTENDANCE_PHOTO",
      name: "Attendance Photo",
    },
  });
  attendancePhotoDocumentTypeId = attendancePhotoDocumentType.id;
  await prisma.notificationTemplate.create({
    data: {
      tenantId,
      code: "attendance.correction_required",
      channel: "IN_APP",
      locale: "en",
      subject: "Attendance correction required",
      body: "Please correct attendance for {{work_date}}.",
    },
  });

  const site = await prisma.workSite.create({
    data: {
      tenantId,
      companyId: companyAId,
      name: "HQ",
      timezone: TZ,
      latitude: -6.3047,
      longitude: 107.3,
      radiusM: 150,
      active: true,
    },
  });
  siteId = site.id;
  const dayShift = await prisma.shift.create({
    data: {
      tenantId,
      companyId: companyAId,
      code: `DAY-${runMarker}`,
      name: "Day Shift",
      startMinute: 8 * 60,
      endMinute: 17 * 60,
      crossesMidnight: false,
      breakMinutes: 60,
      lateToleranceMinutes: 0,
      active: true,
    },
  });
  dayShiftId = dayShift.id;
  const nightShift = await prisma.shift.create({
    data: {
      tenantId,
      companyId: companyAId,
      code: `NIGHT-${runMarker}`,
      name: "Night Shift",
      startMinute: 20 * 60,
      endMinute: 5 * 60,
      crossesMidnight: true,
      breakMinutes: 60,
      lateToleranceMinutes: 0,
      active: true,
    },
  });
  nightShiftId = nightShift.id;

  const emp1Email = `emp1-${runMarker}@example.com`;
  const emp1 = await createPersonEmployee({
    code: `E1-${runMarker}`,
    email: emp1Email,
    name: "Employee One",
  });
  employee1Id = emp1.employeeId;
  const user1 = await prisma.user.create({
    data: {
      tenantId,
      email: emp1Email,
      name: "Employee One",
      status: "ACTIVE",
      accountType: "EMPLOYEE",
    },
  });
  employee1UserId = user1.id;
  await linkUserToEmployeeByEmail(prisma, {
    userId: user1.id,
    tenantId,
    email: emp1Email,
    employeeId: emp1.employeeId,
  });

  const emp2Email = `mgr-${runMarker}@example.com`;
  const emp2 = await createPersonEmployee({
    code: `M1-${runMarker}`,
    email: emp2Email,
    name: "Manager One",
  });
  employee2Id = emp2.employeeId;
  const user2 = await prisma.user.create({
    data: {
      tenantId,
      email: emp2Email,
      name: "Manager One",
      status: "ACTIVE",
      accountType: "MANAGER",
    },
  });
  managerUserId = user2.id;
  await linkUserToEmployeeByEmail(prisma, {
    userId: user2.id,
    tenantId,
    email: emp2Email,
    employeeId: emp2.employeeId,
  });

  const emp3 = await createPersonEmployee({
    code: `E3-${runMarker}`,
    email: `emp3-${runMarker}@example.com`,
    name: "Employee Three",
  });
  employee3Id = emp3.employeeId;

  await prisma.reportingAssignment.create({
    data: {
      tenantId,
      employeeId: employee1Id,
      managerEmployeeId: employee2Id,
      type: "PRIMARY",
      effectiveFrom: new Date("2020-01-01T00:00:00.000Z"),
    },
  });
  await prisma.workSchedule.create({
    data: {
      tenantId,
      companyId: companyAId,
      scopeType: "EMPLOYEE",
      employeeId: employee1Id,
      shiftId: dayShiftId,
      effectiveFrom: new Date("2020-01-01T00:00:00.000Z"),
      workDays: [1, 2, 3, 4, 5, 6, 7],
      active: true,
    },
  });
  await prisma.workflowDefinition.create({
    data: {
      tenantId,
      type: "ATTENDANCE_CORRECTION",
      version: 1,
      active: true,
      config: {
        steps: [
          {
            key: "manager",
            mode: "SEQUENTIAL",
            approverSource: "USER",
            userId: managerUserId,
          },
        ],
        allowSelfApproval: false,
      },
    },
  });
}, 60_000);

afterAll(async () => {
  try {
    await prisma.$transaction(async (tx) => {
      await tx.$executeRawUnsafe(
        "SET LOCAL session_replication_role = replica",
      );
      await tx.auditEvent.deleteMany({ where: { tenantId } });
      await tx.eventDelivery.deleteMany({
        where: { event: { tenantId } },
      });
      await tx.domainEvent.deleteMany({ where: { tenantId } });
      await tx.notificationMessage.deleteMany({ where: { tenantId } });
      await tx.notificationTemplate.deleteMany({ where: { tenantId } });
      await tx.attendanceCorrection.deleteMany({ where: { tenantId } });
      await tx.attendanceException.deleteMany({ where: { tenantId } });
      await tx.attendanceDay.deleteMany({ where: { tenantId } });
      await tx.attendanceEvent.deleteMany({ where: { tenantId } });
      await tx.approvalAction.deleteMany({ where: { tenantId } });
      await tx.workflowTask.deleteMany({ where: { tenantId } });
      await tx.workflowInstance.deleteMany({ where: { tenantId } });
      await tx.workflowDefinition.deleteMany({ where: { tenantId } });
      await tx.configEntry.deleteMany({ where: { tenantId } });
      await tx.idempotencyKey.deleteMany({ where: { tenantId } });
      await tx.documentVersion.deleteMany({ where: { tenantId } });
      await tx.document.deleteMany({ where: { tenantId } });
      await tx.documentType.deleteMany({ where: { tenantId } });
      await tx.reportingAssignment.deleteMany({ where: { tenantId } });
      await tx.workSchedule.deleteMany({ where: { tenantId } });
      await tx.workSite.deleteMany({ where: { tenantId } });
      await tx.shift.deleteMany({ where: { tenantId } });
      await tx.identityLink.deleteMany({ where: { tenantId } });
      await tx.employee.deleteMany({ where: { tenantId } });
      await tx.person.deleteMany({ where: { tenantId } });
      await tx.user.deleteMany({ where: { tenantId } });
      await tx.company.deleteMany({ where: { tenantId } });
      await tx.tenant.deleteMany({ where: { id: tenantId } });
      await tx.group.deleteMany({ where: { id: groupId } });
    });
  } finally {
    const [tenantLeft, groupLeft, auditLeft] = await Promise.all([
      prisma.tenant.count({ where: { id: tenantId } }),
      prisma.group.count({ where: { id: groupId } }),
      prisma.auditEvent.count({ where: { tenantId } }),
    ]);
    if (tenantLeft !== 0 || groupLeft !== 0 || auditLeft !== 0) {
      throw new Error(
        `Attendance test cleanup left fixtures behind (tenant=${tenantLeft}, group=${groupLeft}, audit=${auditLeft}).`,
      );
    }
    const stcAfter = await seededCounts("STC");
    const tcnAfter = await seededCounts("TCN");
    if (stcAfter !== seededStcBaseline || tcnAfter !== seededTcnBaseline) {
      throw new Error("Seeded STC/TCN row counts changed.");
    }
    await prisma.$disconnect();
  }
});

describe("W2.2 punch events and day computation", () => {
  it("checks in and out inside the geofence -> event + PRESENT day + audits", async () => {
    await withRollback(async (tx) => {
      const actor = ownEmployeeActor();
      const inside = await checkIn(
        actor,
        {
          workMode: "WFO",
          latitude: -6.3048,
          longitude: 107.3001,
          accuracyM: 15,
        },
        { tx, now: AT_0800, key: `ci-${runMarker}` },
      );
      expect(inside.event.sourceType).toBe("MOBILE");
      expect(inside.event.normalizedStatus).toBe("VALID");
      expect(inside.event.geofenceResult).toBe("INSIDE");
      expect(inside.event.siteId).toBe(siteId);
      expect(inside.day.dayStatus).toBe("PRESENT");
      expect(inside.day.clockInAt).toBe(AT_0800.toISOString());

      const out = await checkOut(
        actor,
        {
          workMode: "WFO",
          latitude: -6.3047,
          longitude: 107.3,
          accuracyM: 5,
        },
        { tx, now: AT_1700, key: `co-${runMarker}` },
      );
      expect(out.day.dayStatus).toBe("PRESENT");
      expect(out.day.workedMinutes).toBe(480);
      expect(out.day.clockOutAt).toBe(AT_1700.toISOString());

      const audit = await tx.auditEvent.findFirst({
        where: { tenantId, action: "ATTENDANCE_CHECKED_IN" },
      });
      expect(audit).not.toBeNull();
    });
  });

  it("applies employee WFH overrides with weekly quota reset and precedence over company disable", async () => {
    await withRollback(async (tx) => {
      const actor = ownEmployeeActor();
      const policyAdmin = makeActor({
        permissions: new Set([
          ...makeActor().permissions,
          "hris.attendance.policy.manage",
        ]),
      });
      await tx.configEntry.create({
        data: {
          tenantId,
          companyId: companyAId,
          area: "ATTENDANCE",
          key: "wfh_enabled",
          value: false,
          effectiveFrom: new Date("2020-01-01T00:00:00.000Z"),
          createdBy: "test",
        },
      });
      const saved = await setEmployeeWfhPolicy(
        policyAdmin,
        {
          employeeId: employee1Id,
          effectiveFrom: "2026-12-01",
          wfhEnabled: true,
          quotaPeriod: "WEEKLY",
          quotaDays: 1,
          reason: "Approved weekly WFH exception",
        },
        { tx },
      );
      expect(saved.quotaPeriod).toBe("WEEKLY");
      expect(saved.quotaDays).toBe(1);

      const resolved = await resolveWfhPolicy(
        tx,
        { id: employee1Id, tenantId, companyId: companyAId },
        WORK_DATE,
      );
      expect(resolved).toMatchObject({
        enabled: true,
        quotaPeriod: "WEEKLY",
        quotaDays: 1,
        source: "EMPLOYEE",
      });

      const first = await checkIn(
        actor,
        { workMode: "WFH" },
        { tx, now: AT_0800, key: `wfh-week-1-${runMarker}` },
      );
      expect(first.event.workMode).toBe("WFH");

      const friday = localDateTimeToUtc(NEXT_DATE, 8 * 60, TZ);
      const blocked = await captureDomainError(
        checkIn(
          actor,
          { workMode: "WFH" },
          { tx, now: friday, key: `wfh-week-2-${runMarker}` },
        ),
      );
      expect(blocked.code).toBe("WFH_QUOTA_EXCEEDED");
      expect(blocked.fields?.period).toBe("weekly");

      const nextMonday = localDateTimeToUtc("2026-12-28", 8 * 60, TZ);
      const nextWeek = await checkIn(
        actor,
        { workMode: "WFH" },
        { tx, now: nextMonday, key: `wfh-week-3-${runMarker}` },
      );
      expect(nextWeek.event.workMode).toBe("WFH");
    });
  });

  it("rejects punches outside the geofence and without a configured geofence", async () => {
    await withRollback(async (tx) => {
      const actor = ownEmployeeActor();
      const before = await tx.attendanceEvent.count({ where: { tenantId } });
      const outside = await captureDomainError(
        checkIn(
          actor,
          {
            workMode: "WFO",
            latitude: -6.32,
            longitude: 107.3,
            accuracyM: 0,
          },
          { tx, now: AT_0800, key: `out-${runMarker}` },
        ),
      );
      expect(outside.code).toBe("OUTSIDE_GEOFENCE");
      expect(outside.httpStatus).toBe(422);
      expect(outside.fields?.distanceM).toBeDefined();
      expect(await tx.attendanceEvent.count({ where: { tenantId } })).toBe(
        before,
      );

      await tx.workSite.update({
        where: { id: siteId },
        data: { latitude: null, longitude: null },
      });
      const noGeofence = await captureDomainError(
        checkIn(
          actor,
          {
            workMode: "WFO",
            latitude: -6.3047,
            longitude: 107.3,
          },
          { tx, now: AT_0800, key: `nogeo-${runMarker}` },
        ),
      );
      expect(noGeofence.code).toBe("GEOFENCE_NOT_CONFIGURED");
    });
  });

  it("requires an open check-in and enforces the photo flag", async () => {
    await withRollback(async (tx) => {
      const actor = ownEmployeeActor();
      const noOpen = await captureDomainError(
        checkOut(
          actor,
          {
            workMode: "WFO",
            latitude: -6.3047,
            longitude: 107.3,
          },
          { tx, now: AT_1700, key: `noopen-${runMarker}` },
        ),
      );
      expect(noOpen.code).toBe("NO_OPEN_CHECK_IN");
      expect(noOpen.httpStatus).toBe(409);

      await tx.configEntry.create({
        data: {
          tenantId,
          companyId: null,
          area: "ATTENDANCE",
          key: "photo_required",
          value: true,
          effectiveFrom: new Date(Date.now() - 1_000),
          createdBy: "test",
        },
      });
      const missingPhoto = await captureDomainError(
        checkIn(
          actor,
          {
            workMode: "WFO",
            latitude: -6.3047,
            longitude: 107.3,
          },
          { tx, now: AT_0800, key: `photo-${runMarker}` },
        ),
      );
      expect(missingPhoto.code).toBe("CAMERA_PERMISSION_REQUIRED");
    });
  });

  it("enforces WFH config, monthly quota and idempotent replays", async () => {
    await withRollback(async (tx) => {
      const actor = ownEmployeeActor();
      const first = await checkIn(
        actor,
        { workMode: "WFH" },
        { tx, now: AT_0800, key: `wfh-1-${runMarker}` },
      );
      expect(first.event.workMode).toBe("WFH");
      expect(first.event.geofenceResult).toBe("NOT_APPLICABLE");
      const replay = await checkIn(
        actor,
        { workMode: "WFH" },
        { tx, now: AT_0800, key: `wfh-1-${runMarker}` },
      );
      expect(replay.event.id).toBe(first.event.id);
      expect(
        await tx.attendanceEvent.count({
          where: { tenantId, employeeId: employee1Id },
        }),
      ).toBe(1);
      const out = await checkOut(
        actor,
        { workMode: "WFH" },
        { tx, now: AT_1700, key: `wfh-out-${runMarker}` },
      );
      expect(out.event.id).not.toBe(first.event.id);

      const nextDay = localDateTimeToUtc(NEXT_DATE, 8 * 60, TZ);
      const exceeded = await captureDomainError(
        checkIn(
          actor,
          { workMode: "WFH" },
          { tx, now: nextDay, key: `wfh-2-${runMarker}` },
        ),
      );
      expect(exceeded.code).toBe("WFH_QUOTA_EXCEEDED");

      await tx.configEntry.create({
        data: {
          tenantId,
          companyId: null,
          area: "ATTENDANCE",
          key: "wfh_enabled",
          value: false,
          effectiveFrom: new Date(Date.now() - 1_000),
          createdBy: "test",
        },
      });
      const disabled = await captureDomainError(
        checkIn(
          actor,
          { workMode: "WFH" },
          { tx, now: nextDay, key: `wfh-3-${runMarker}` },
        ),
      );
      expect(disabled.code).toBe("WFH_NOT_ELIGIBLE");
    });
  });

  it("computes late minutes and attributes overnight punches to the shift start date", async () => {
    await withRollback(async (tx) => {
      const actor = ownEmployeeActor();
      const late = await checkIn(
        actor,
        { workMode: "WFO", latitude: -6.3047, longitude: 107.3 },
        { tx, now: AT_0816, key: `late-${runMarker}` },
      );
      expect(late.day.dayStatus).toBe("LATE");
      expect(late.day.lateMinutes).toBe(16);
      const out = await checkOut(
        actor,
        { workMode: "WFO", latitude: -6.3047, longitude: 107.3 },
        { tx, now: AT_1700, key: `late-out-${runMarker}` },
      );
      expect(out.day.dayStatus).toBe("LATE");
      expect(out.day.lateMinutes).toBe(16);
    });
    await withRollback(async (tx) => {
      await tx.workSchedule.updateMany({
        where: { tenantId, employeeId: employee1Id },
        data: { shiftId: nightShiftId },
      });
      const actor = ownEmployeeActor();
      const nightIn = localDateTimeToUtc(WORK_DATE, 20 * 60 + 10, TZ);
      const nightOut = localDateTimeToUtc(NEXT_DATE, 5 * 60, TZ);
      const morning = await checkIn(
        actor,
        { workMode: "WFO", latitude: -6.3047, longitude: 107.3 },
        { tx, now: nightIn, key: `night-in-${runMarker}` },
      );
      expect(morning.day.workDate).toBe(WORK_DATE);
      const done = await checkOut(
        actor,
        { workMode: "WFO", latitude: -6.3047, longitude: 107.3 },
        { tx, now: nightOut, key: `night-out-${runMarker}` },
      );
      expect(done.day.workDate).toBe(WORK_DATE);
      expect(done.day.lateMinutes).toBe(10);
      expect(done.day.workedMinutes).toBe(470);
      expect(done.day.dayStatus).toBe("LATE");
    });
  });

  it("forbids punches on non-working days and classifies the reason", async () => {
    await withRollback(async (tx) => {
      const actor = ownEmployeeActor();
      await tx.workSchedule.updateMany({
        where: { tenantId, employeeId: employee1Id },
        data: { workDays: [1, 2, 3, 5, 6, 7] },
      });
      const weekly = await getWorkDayStatus(tx, {
        tenantId,
        employeeId: employee1Id,
        workDate: WORK_DATE,
      });
      expect(weekly).toEqual({
        isWorkingDay: false,
        nonWorkingKind: "WEEKLY_OFF",
        leaveTypeName: null,
      });

      const blockedIn = await captureDomainError(
        checkIn(
          actor,
          { workMode: "WFO", latitude: -6.3047, longitude: 107.3 },
          { tx, now: AT_0800, key: `nonworking-in-${runMarker}` },
        ),
      );
      expect(blockedIn.code).toBe("NON_WORKING_DAY");
      expect(blockedIn.httpStatus).toBe(422);
      const blockedOut = await captureDomainError(
        checkOut(
          actor,
          { workMode: "WFO", latitude: -6.3047, longitude: 107.3 },
          { tx, now: AT_1700, key: `nonworking-out-${runMarker}` },
        ),
      );
      expect(blockedOut.code).toBe("NON_WORKING_DAY");
      expect(
        await tx.attendanceEvent.count({
          where: { tenantId, employeeId: employee1Id },
        }),
      ).toBe(0);

      await tx.configEntry.create({
        data: {
          tenantId,
          companyId: companyAId,
          area: "ATTENDANCE",
          key: "holidays",
          value: [WORK_DATE],
          effectiveFrom: new Date("2020-01-01T00:00:00.000Z"),
          createdBy: "test",
        },
      });
      const holiday = await getWorkDayStatus(tx, {
        tenantId,
        employeeId: employee1Id,
        workDate: WORK_DATE,
      });
      expect(holiday?.nonWorkingKind).toBe("PUBLIC_HOLIDAY");

      const leaveType = await tx.leaveType.create({
        data: {
          tenantId,
          code: `LT-${runMarker}`,
          name: "Annual Leave",
          unit: "DAY",
          accrualMethod: "ANNUAL_GRANT",
        },
      });
      await tx.leaveRequest.create({
        data: {
          tenantId,
          employeeId: employee1Id,
          leaveTypeId: leaveType.id,
          startDate: new Date(`${WORK_DATE}T00:00:00.000Z`),
          endDate: new Date(`${WORK_DATE}T00:00:00.000Z`),
          daysRequested: 1,
          reason: "Non-working classification test",
          status: "APPROVED",
          requestedBy: employee1UserId,
        },
      });
      const leave = await getWorkDayStatus(tx, {
        tenantId,
        employeeId: employee1Id,
        workDate: WORK_DATE,
      });
      expect(leave).toEqual({
        isWorkingDay: false,
        nonWorkingKind: "LEAVE",
        leaveTypeName: "Annual Leave",
      });
    });
  });

  it("ingests events with per-item dedup and quarantines unknown devices and invalid rows", async () => {
    await withRollback(async (tx) => {
      await tx.configEntry.create({
        data: {
          tenantId,
          companyId: null,
          area: "ATTENDANCE",
          key: "device_registry",
          value: ["dev-ok"],
          effectiveFrom: new Date(Date.now() - 1_000),
          createdBy: "test",
        },
      });
      const actor = adminActor();
      const validItem = {
        event_id: `evt-ok-${runMarker}`,
        employeeId: employee1Id,
        eventType: "CLOCK_IN",
        sourceType: "IMPORT",
        occurredAt: AT_0800.toISOString(),
      };
      const result = await ingestAttendanceEvents(
        actor,
        {
          events: [
            validItem,
            validItem,
            { event_id: `evt-bad-${runMarker}`, employeeId: employee1Id },
            {
              event_id: `evt-dev-${runMarker}`,
              employeeId: employee1Id,
              eventType: "CLOCK_IN",
              sourceType: "BIOMETRIC",
              occurredAt: AT_0800.toISOString(),
              deviceId: "unknown-device",
            },
          ],
        },
        { tx },
      );
      expect(result.accepted).toBe(2);
      expect(result.quarantined).toHaveLength(2);
      expect(result.quarantined.map((row) => row.code)).toContain(
        "DEVICE_NOT_REGISTERED",
      );
      expect(result.quarantined.map((row) => row.code)).toContain(
        "VALIDATION_FAILED",
      );
      expect(
        await tx.attendanceEvent.count({
          where: { tenantId, employeeId: employee1Id },
        }),
      ).toBe(1);
      const day = await tx.attendanceDay.findUnique({
        where: {
          employeeId_workDate: {
            employeeId: employee1Id,
            workDate: new Date(`${WORK_DATE}T00:00:00.000Z`),
          },
        },
      });
      expect(day).not.toBeNull();
    });
  });

  it("quarantines device events when device_registry config is absent", async () => {
    await withRollback(async (tx) => {
      const result = await ingestAttendanceEvents(
        adminActor(),
        {
          events: [
            {
              event_id: `evt-nodevcfg-${runMarker}`,
              employeeId: employee1Id,
              eventType: "CLOCK_IN",
              sourceType: "BIOMETRIC",
              occurredAt: AT_0800.toISOString(),
              deviceId: "some-device",
            },
          ],
        },
        { tx },
      );
      expect(result.accepted).toBe(0);
      expect(result.quarantined).toHaveLength(1);
      expect(result.quarantined[0].code).toBe("DEVICE_NOT_REGISTERED");
    });
  });

  it("skips INACTIVE tenants in the missing-punch job", async () => {
    await withRollback(async (tx) => {
      await tx.tenant.updateMany({
        where: { id: { not: tenantId }, status: "ACTIVE" },
        data: { status: "INACTIVE" },
      });
      const actor = ownEmployeeActor();
      await checkIn(
        actor,
        { workMode: "WFO", latitude: -6.3047, longitude: 107.3 },
        { tx, now: AT_0800, key: `inactive-tenant-${runMarker}` },
      );
      const result = await runAttendanceMissingPunchJob(AT_1800, { tx });
      expect(result.created).toBe(0);
      expect(
        await tx.attendanceException.count({
          where: { tenantId, employeeId: employee1Id },
        }),
      ).toBe(0);
    });
  });

  it("runs the missing-punch job idempotently and notifies employee + manager", async () => {
    await withRollback(async (tx) => {
      await tx.tenant.update({
        where: { id: tenantId },
        data: { status: "ACTIVE" },
      });
      await tx.tenant.updateMany({
        where: { id: { not: tenantId }, status: "ACTIVE" },
        data: { status: "INACTIVE" },
      });
      const actor = ownEmployeeActor();
      await checkIn(
        actor,
        { workMode: "WFO", latitude: -6.3047, longitude: 107.3 },
        { tx, now: AT_0800, key: `missing-${runMarker}` },
      );
      const now = AT_1800;
      const first = await runAttendanceMissingPunchJob(now, { tx });
      expect(first.created).toBe(1);
      const second = await runAttendanceMissingPunchJob(now, { tx });
      expect(second.created).toBe(0);
      const exceptions = await tx.attendanceException.findMany({
        where: { tenantId, employeeId: employee1Id },
      });
      expect(exceptions).toHaveLength(1);
      expect(exceptions[0].type).toBe("MISSING_OUT");
      expect(exceptions[0].status).toBe("OPEN");
      const day = await tx.attendanceDay.findUnique({
        where: {
          employeeId_workDate: {
            employeeId: employee1Id,
            workDate: new Date(`${WORK_DATE}T00:00:00.000Z`),
          },
        },
      });
      expect(day?.dayStatus).toBe("EXCEPTION");
      const messages = await tx.notificationMessage.findMany({
        where: {
          tenantId,
          templateCode: "attendance.correction_required",
        },
      });
      expect(messages.length).toBe(2);
      expect(new Set(messages.map((row) => row.userId))).toEqual(
        new Set([employee1UserId, managerUserId]),
      );
    });
  });

  it("filters attendance event history with site-timezone day boundaries", async () => {
    await withRollback(async (tx) => {
      const beforeDay = new Date("2026-12-23T16:59:59.000Z");
      const localMidnight = new Date("2026-12-23T17:00:00.000Z");
      const inDayEarly = new Date("2026-12-23T18:00:00.000Z");
      const inDayLate = new Date("2026-12-24T01:00:00.000Z");
      const nextDay = new Date("2026-12-24T17:00:00.000Z");
      const rows = [
        { occurredAt: beforeDay, eventType: "CLOCK_OUT" as const },
        { occurredAt: localMidnight, eventType: "CLOCK_IN" as const },
        { occurredAt: inDayEarly, eventType: "CLOCK_OUT" as const },
        { occurredAt: inDayLate, eventType: "CLOCK_IN" as const },
        { occurredAt: nextDay, eventType: "CLOCK_OUT" as const },
      ];
      for (const row of rows) {
        await tx.attendanceEvent.create({
          data: {
            tenantId,
            employeeId: employee1Id,
            eventType: row.eventType,
            sourceType: "IMPORT",
            occurredAt: row.occurredAt,
            normalizedStatus: "VALID",
          },
        });
      }
      const own = await listAttendanceEvents(
        ownEmployeeActor(),
        { from: WORK_DATE, to: WORK_DATE },
        tx,
      );
      expect(own.data.map((row) => row.occurredAt).sort()).toEqual([
        localMidnight.toISOString(),
        inDayEarly.toISOString(),
        inDayLate.toISOString(),
      ]);
      const scoped = await listAttendanceEvents(
        adminActor(),
        { from: WORK_DATE, to: WORK_DATE },
        tx,
      );
      expect(scoped.data.map((row) => row.occurredAt).sort()).toEqual([
        localMidnight.toISOString(),
        inDayEarly.toISOString(),
        inDayLate.toISOString(),
      ]);
    });
  });

  it("defaults attendance history end date to site-local today", async () => {
    await withRollback(async (tx) => {
      const event = await tx.attendanceEvent.create({
        data: {
          tenantId,
          employeeId: employee1Id,
          eventType: "CLOCK_IN",
          sourceType: "IMPORT",
          occurredAt: new Date("2026-12-24T17:30:00.000Z"),
          normalizedStatus: "VALID",
        },
      });
      const listed = await listAttendanceEvents(
        ownEmployeeActor(),
        { now: new Date("2026-12-24T18:00:00.000Z") },
        tx,
      );
      expect(listed.data.map((row) => row.id)).toContain(event.id);
    });
  });

  it("enforces attendance history scope, cross-tenant isolation and range limits", async () => {
    await withRollback(async (tx) => {
      const actor = ownEmployeeActor();
      await checkIn(
        actor,
        { workMode: "WFO", latitude: -6.3047, longitude: 107.3 },
        { tx, now: AT_0800, key: `hist-${runMarker}` },
      );
      const own = await listAttendanceDays(
        actor,
        { from: WORK_DATE, to: WORK_DATE },
        tx,
      );
      expect(own.data).toHaveLength(1);
      const ownEvents = await listAttendanceEvents(
        actor,
        { from: WORK_DATE, to: WORK_DATE },
        tx,
      );
      expect(ownEvents.data).toHaveLength(1);

      const forbidden = await capturePermissionError(
        listAttendanceDays(
          actor,
          { employeeId: employee3Id, from: WORK_DATE, to: WORK_DATE },
          tx,
        ),
      );
      expect(forbidden.code).toBe("FORBIDDEN_SCOPE");

      if (stcEmployeeId) {
        const tenantError = await capturePermissionError(
          listAttendanceDays(
            adminActor(),
            { employeeId: stcEmployeeId, from: WORK_DATE, to: WORK_DATE },
            tx,
          ),
        );
        expect(tenantError.code).toBe("TENANT_SCOPE_VIOLATION");
      }

      const tooLarge = await captureDomainError(
        listAttendanceDays(actor, { from: "2025-01-01", to: "2026-12-31" }, tx),
      );
      expect(tooLarge.code).toBe("RANGE_TOO_LARGE");
      expect(tooLarge.httpStatus).toBe(422);
    });
  });
});

describe("W2.3 attendance corrections", () => {
  it("submits corrections with window, duplicate and exception linking rules", async () => {
    await withRollback(async (tx) => {
      const employeeActor = ownEmployeeActor();
      const attachmentDocumentId = await createCorrectionAttachment(tx);
      await checkIn(
        employeeActor,
        { workMode: "WFO", latitude: -6.3047, longitude: 107.3 },
        { tx, now: AT_0800, key: `corr-in-${runMarker}` },
      );
      const exception = await tx.attendanceException.create({
        data: {
          tenantId,
          employeeId: employee1Id,
          workDate: new Date(`${WORK_DATE}T00:00:00.000Z`),
          type: "MISSING_OUT",
          status: "OPEN",
        },
      });
      const correction = await createCorrection(
        employeeActor,
        {
          workDate: WORK_DATE,
          correctionType: "MISSING_OUT",
          proposedTime: AT_1700.toISOString(),
          reason: "Forgot to check out",
          attachmentDocumentId,
        },
        { tx, now: CORRECTION_NOW },
      );
      expect(correction.status).toBe("PENDING");
      expect(correction.exceptionId).toBe(exception.id);
      expect(correction.workflowInstanceId).not.toBeNull();
      const updatedException = await tx.attendanceException.findUnique({
        where: { id: exception.id },
      });
      expect(updatedException?.status).toBe("PENDING");
      const instance = await tx.workflowInstance.findUnique({
        where: { id: correction.workflowInstanceId ?? "" },
      });
      expect(instance?.type).toBe("ATTENDANCE_CORRECTION");
      const task = await tx.workflowTask.findFirst({
        where: { instanceId: instance?.id ?? "" },
      });
      expect(task?.assigneeUserId).toBe(managerUserId);

      const duplicate = await captureDomainError(
        createCorrection(
          employeeActor,
          {
            workDate: WORK_DATE,
            correctionType: "MISSING_OUT",
            proposedTime: AT_1700.toISOString(),
            reason: "Again",
            attachmentDocumentId,
          },
          { tx, now: CORRECTION_NOW },
        ),
      );
      expect(duplicate.code).toBe("CORRECTION_ALREADY_EXISTS");
      expect(duplicate.httpStatus).toBe(409);

      const expired = await captureDomainError(
        createCorrection(
          employeeActor,
          {
            workDate: "2026-01-01",
            correctionType: "WRONG_TIME",
            proposedTime: AT_0800.toISOString(),
            reason: "Too old",
            attachmentDocumentId,
          },
          { tx, now: CORRECTION_NOW },
        ),
      );
      expect(expired.code).toBe("CORRECTION_WINDOW_EXPIRED");
    });
  });

  it("rejects correction proposed times that fall on another date than the work date", async () => {
    await withRollback(async (tx) => {
      const employeeActor = ownEmployeeActor();
      const attachmentDocumentId = await createCorrectionAttachment(tx);
      const wrongDateProposed = localDateTimeToUtc(
        NEXT_DATE,
        8 * 60,
        TZ,
      ).toISOString();
      const error = await captureDomainError(
        createCorrection(
          employeeActor,
          {
            workDate: WORK_DATE,
            correctionType: "MISSING_IN",
            proposedTime: wrongDateProposed,
            reason: "Wrong proposed date",
            attachmentDocumentId,
          },
          { tx, now: CORRECTION_NOW },
        ),
      );
      expect(error.code).toBe("VALIDATION_FAILED");
      expect(error.httpStatus).toBe(422);
      expect(error.fields?.proposedTime).toBe("must_match_work_date");
    });
  });

  it("approves corrections non-destructively, recomputes the day, audits and enqueues the event", async () => {
    await withRollback(async (tx) => {
      const employeeActor = ownEmployeeActor();
      const attachmentDocumentId = await createCorrectionAttachment(tx);
      const checkin = await checkIn(
        employeeActor,
        { workMode: "WFO", latitude: -6.3047, longitude: 107.3 },
        { tx, now: AT_0800, key: `approve-in-${runMarker}` },
      );
      await checkOut(
        employeeActor,
        { workMode: "WFO", latitude: -6.3047, longitude: 107.3 },
        { tx, now: AT_1700, key: `approve-out-${runMarker}` },
      );
      const original = await tx.attendanceEvent.findUnique({
        where: { id: checkin.event.id },
      });
      expect(original).not.toBeNull();
      const correction = await createCorrection(
        employeeActor,
        {
          workDate: WORK_DATE,
          correctionType: "WRONG_TIME",
          proposedTime: localDateTimeToUtc(
            WORK_DATE,
            7 * 60 + 55,
            TZ,
          ).toISOString(),
          reason: "I actually arrived earlier",
          attachmentDocumentId,
          correctsEventId: checkin.event.id,
        },
        { tx, now: CORRECTION_NOW },
      );
      const decided = await decideCorrection(
        managerActor(),
        correction.id,
        { action: "APPROVE" },
        { tx, now: CORRECTION_NOW },
      );
      expect(decided.status).toBe("APPROVED");
      const corrections = await tx.attendanceCorrection.findUnique({
        where: { id: correction.id },
      });
      expect(corrections?.status).toBe("APPROVED");
      expect(corrections?.decidedBy).toBe(managerUserId);

      const adminEvents = await tx.attendanceEvent.findMany({
        where: {
          tenantId,
          employeeId: employee1Id,
          sourceType: "ADMIN",
        },
      });
      expect(adminEvents).toHaveLength(1);
      expect(adminEvents[0].eventType).toBe("CLOCK_IN");
      expect(adminEvents[0].correctsEventId).toBe(checkin.event.id);
      expect(adminEvents[0].occurredAt.toISOString()).toBe(
        localDateTimeToUtc(WORK_DATE, 7 * 60 + 55, TZ).toISOString(),
      );
      expect(adminEvents[0].photoDocumentId).toBe(attachmentDocumentId);
      const originalAfter = await tx.attendanceEvent.findUnique({
        where: { id: checkin.event.id },
      });
      expect(originalAfter?.occurredAt.toISOString()).toBe(
        original?.occurredAt.toISOString(),
      );
      expect(originalAfter?.sourceType).toBe("MOBILE");
      expect(originalAfter?.correctsEventId).toBeNull();

      const day = await tx.attendanceDay.findUnique({
        where: {
          employeeId_workDate: {
            employeeId: employee1Id,
            workDate: new Date(`${WORK_DATE}T00:00:00.000Z`),
          },
        },
      });
      expect(day?.clockInAt?.toISOString()).toBe(
        localDateTimeToUtc(WORK_DATE, 7 * 60 + 55, TZ).toISOString(),
      );
      expect(day?.dayStatus).toBe("PRESENT");
      expect(day?.lateMinutes).toBe(0);

      const domainEvent = await tx.domainEvent.findFirst({
        where: {
          tenantId,
          eventType: "attendance.exception.approved",
          aggregateId: correction.id,
        },
      });
      expect(domainEvent).not.toBeNull();
      const audit = await tx.auditEvent.findFirst({
        where: {
          tenantId,
          action: "ATTENDANCE_CORRECTED",
          entityId: correction.id,
        },
      });
      expect(audit).not.toBeNull();
    });
  });

  it("preserves the original punch photo when a correction replaces the event time", async () => {
    await withRollback(async (tx) => {
      const employeeActor = ownEmployeeActor();
      const originalPhotoDocumentId = await createCorrectionAttachment(tx);
      const correctionAttachmentDocumentId =
        await createCorrectionAttachment(tx);
      const checkin = await checkIn(
        employeeActor,
        { workMode: "WFO", latitude: -6.3047, longitude: 107.3 },
        { tx, now: AT_0800, key: `photo-in-${runMarker}` },
      );
      await tx.attendanceEvent.update({
        where: { id: checkin.event.id },
        data: { photoDocumentId: originalPhotoDocumentId },
      });
      const correction = await createCorrection(
        employeeActor,
        {
          workDate: WORK_DATE,
          correctionType: "WRONG_TIME",
          proposedTime: localDateTimeToUtc(
            WORK_DATE,
            7 * 60 + 55,
            TZ,
          ).toISOString(),
          reason: "Earlier arrival",
          attachmentDocumentId: correctionAttachmentDocumentId,
          correctsEventId: checkin.event.id,
        },
        { tx, now: CORRECTION_NOW },
      );
      await decideCorrection(
        managerActor(),
        correction.id,
        { action: "APPROVE" },
        { tx, now: CORRECTION_NOW },
      );
      const adminEvent = await tx.attendanceEvent.findFirstOrThrow({
        where: {
          tenantId,
          employeeId: employee1Id,
          sourceType: "ADMIN",
          idempotencyKey: `correction:${correction.id}`,
        },
      });
      expect(adminEvent.correctsEventId).toBe(checkin.event.id);
      expect(adminEvent.photoDocumentId).toBe(originalPhotoDocumentId);
      expect(adminEvent.photoDocumentId).not.toBe(
        correctionAttachmentDocumentId,
      );
    });
  });

  it("requires hris.attendance.correction.approve on the generic workflow act path", async () => {
    await withRollback(async (tx) => {
      const employeeActor = ownEmployeeActor();
      const attachmentDocumentId = await createCorrectionAttachment(tx);
      const correction = await createCorrection(
        employeeActor,
        {
          workDate: WORK_DATE,
          correctionType: "MISSING_IN",
          proposedTime: AT_0800.toISOString(),
          reason: "Generic permission probe",
          attachmentDocumentId,
        },
        { tx, now: CORRECTION_NOW },
      );
      const task = await tx.workflowTask.findFirstOrThrow({
        where: {
          instanceId: correction.workflowInstanceId ?? "",
          status: "PENDING",
        },
      });
      const zeroPermissionAssignee = makeActor({
        userId: managerUserId,
        permissions: new Set<string>(),
      });
      const denied = await captureDomainError(
        act(zeroPermissionAssignee, task.id, "APPROVE", undefined, {
          tx,
          now: CORRECTION_NOW,
        }),
      );
      expect(denied.code).toBe("FORBIDDEN_SCOPE");
      expect(denied.httpStatus).toBe(403);
      expect(
        (
          await tx.attendanceCorrection.findUnique({
            where: { id: correction.id },
          })
        )?.status,
      ).toBe("PENDING");
      expect(
        await tx.attendanceEvent.count({
          where: { tenantId, employeeId: employee1Id, sourceType: "ADMIN" },
        }),
      ).toBe(0);
      const stillPending = await tx.workflowTask.findUniqueOrThrow({
        where: { id: task.id },
      });
      expect(stillPending.status).toBe("PENDING");
    });
  });

  it("serializes concurrent generic approvals on one task", async () => {
    const employeeActor = ownEmployeeActor();
    const manager = managerActor();
    const attachmentDocumentId = await createCorrectionAttachment(prisma);
    const correction = await createCorrection(
      employeeActor,
      {
        workDate: WORK_DATE,
        correctionType: "MISSING_IN",
        proposedTime: AT_0800.toISOString(),
        reason: "Concurrent generic approval",
        attachmentDocumentId,
      },
      { now: CORRECTION_NOW },
    );
    try {
      const task = await prisma.workflowTask.findFirstOrThrow({
        where: {
          instanceId: correction.workflowInstanceId ?? "",
          status: "PENDING",
        },
      });
      const settled = await Promise.allSettled([
        act(manager, task.id, "APPROVE", undefined, { now: CORRECTION_NOW }),
        act(manager, task.id, "APPROVE", undefined, { now: CORRECTION_NOW }),
      ]);
      const fulfilled = settled.filter((item) => item.status === "fulfilled");
      const rejected = settled.filter((item) => item.status === "rejected");
      expect(fulfilled).toHaveLength(1);
      expect(rejected).toHaveLength(1);
      if (rejected[0]?.status === "rejected") {
        const reason = rejected[0].reason;
        expect(reason).toBeInstanceOf(DomainError);
        if (reason instanceof DomainError) {
          expect(reason.code).toBe("CONFLICT_STATE");
          expect(reason.httpStatus).toBe(409);
        }
      }
      const instanceId = correction.workflowInstanceId ?? "";
      expect(
        await prisma.approvalAction.count({
          where: { instanceId, action: "APPROVE" },
        }),
      ).toBe(1);
      expect(
        await prisma.attendanceEvent.count({
          where: {
            tenantId,
            employeeId: employee1Id,
            sourceType: "ADMIN",
            eventType: "CLOCK_IN",
            occurredAt: AT_0800,
          },
        }),
      ).toBe(1);
      expect(
        await prisma.attendanceCorrection.findUnique({
          where: { id: correction.id },
        }),
      ).toMatchObject({ status: "APPROVED" });
      expect(
        await prisma.auditEvent.count({
          where: {
            tenantId,
            entityType: "WorkflowInstance",
            entityId: instanceId,
            action: "WORKFLOW_TRANSITIONED",
          },
        }),
      ).toBe(3);
    } finally {
      await purgeCommittedTenantRows();
    }
  });

  it("projects generic workflow cancel, reject and return onto corrections and exceptions", async () => {
    await withRollback(async (tx) => {
      const employeeActor = ownEmployeeActor();
      const manager = managerActor();
      const attachmentDocumentId = await createCorrectionAttachment(tx);
      const workDateValue = new Date(`${WORK_DATE}T00:00:00.000Z`);

      const exc1 = await tx.attendanceException.create({
        data: {
          tenantId,
          employeeId: employee1Id,
          workDate: workDateValue,
          type: "MISSING_IN",
          status: "OPEN",
        },
      });
      const c1 = await createCorrection(
        employeeActor,
        {
          workDate: WORK_DATE,
          correctionType: "MISSING_IN",
          proposedTime: AT_0800.toISOString(),
          reason: "Cancel me",
          attachmentDocumentId,
        },
        { tx, now: CORRECTION_NOW },
      );
      expect(c1.exceptionId).toBe(exc1.id);
      const cancelled = await cancelWorkflow(
        employeeActor,
        c1.workflowInstanceId ?? "",
        "No longer needed",
        { tx },
      );
      expect(cancelled.status).toBe("CANCELLED");
      expect(
        (await tx.attendanceCorrection.findUnique({ where: { id: c1.id } }))
          ?.status,
      ).toBe("CANCELLED");
      expect(
        (await tx.attendanceException.findUnique({ where: { id: exc1.id } }))
          ?.status,
      ).toBe("CANCELLED");

      const exc2 = await tx.attendanceException.create({
        data: {
          tenantId,
          employeeId: employee1Id,
          workDate: workDateValue,
          type: "MISSING_IN",
          status: "OPEN",
        },
      });
      const c2 = await createCorrection(
        employeeActor,
        {
          workDate: WORK_DATE,
          correctionType: "MISSING_IN",
          proposedTime: AT_0800.toISOString(),
          reason: "Reject me",
          attachmentDocumentId,
        },
        { tx, now: CORRECTION_NOW },
      );
      expect(c2.exceptionId).toBe(exc2.id);
      const rejectedTask = await tx.workflowTask.findFirst({
        where: { instanceId: c2.workflowInstanceId ?? "", status: "PENDING" },
      });
      const rejected = await act(
        manager,
        rejectedTask?.id ?? "",
        "REJECT",
        "Invalid",
        { tx },
      );
      expect(rejected.status).toBe("REJECTED");
      expect(
        (await tx.attendanceCorrection.findUnique({ where: { id: c2.id } }))
          ?.status,
      ).toBe("REJECTED");
      expect(
        (await tx.attendanceException.findUnique({ where: { id: exc2.id } }))
          ?.status,
      ).toBe("REJECTED");

      const exc3 = await tx.attendanceException.create({
        data: {
          tenantId,
          employeeId: employee1Id,
          workDate: workDateValue,
          type: "MISSING_OUT",
          status: "OPEN",
        },
      });
      const c3 = await createCorrection(
        employeeActor,
        {
          workDate: WORK_DATE,
          correctionType: "MISSING_OUT",
          proposedTime: AT_1700.toISOString(),
          reason: "Return me",
          attachmentDocumentId,
        },
        { tx, now: CORRECTION_NOW },
      );
      expect(c3.exceptionId).toBe(exc3.id);
      const returnedTask = await tx.workflowTask.findFirst({
        where: { instanceId: c3.workflowInstanceId ?? "", status: "PENDING" },
      });
      const returned = await act(
        manager,
        returnedTask?.id ?? "",
        "RETURN",
        "Add detail",
        { tx },
      );
      expect(returned.status).toBe("RETURNED");
      expect(
        (await tx.attendanceCorrection.findUnique({ where: { id: c3.id } }))
          ?.status,
      ).toBe("RETURNED");
      expect(
        (await tx.attendanceException.findUnique({ where: { id: exc3.id } }))
          ?.status,
      ).toBe("OPEN");
      const resubmitted = await resubmit(
        employeeActor,
        c3.workflowInstanceId ?? "",
        undefined,
        { tx },
      );
      expect(resubmitted.status).toBe("IN_REVIEW");
      expect(
        (await tx.attendanceCorrection.findUnique({ where: { id: c3.id } }))
          ?.status,
      ).toBe("PENDING");
      expect(
        (await tx.attendanceException.findUnique({ where: { id: exc3.id } }))
          ?.status,
      ).toBe("PENDING");
      const approvedAfterResubmit = await decideCorrection(
        manager,
        c3.id,
        { action: "APPROVE" },
        { tx, now: CORRECTION_NOW },
      );
      expect(approvedAfterResubmit.status).toBe("APPROVED");
    });
  });

  it("serializes concurrent duplicate corrections with an advisory lock", async () => {
    const employeeActor = ownEmployeeActor();
    const attachmentDocumentId = await createCorrectionAttachment(prisma);
    const input = {
      workDate: WORK_DATE,
      correctionType: "MISSING_OUT" as const,
      proposedTime: AT_1700.toISOString(),
      reason: "Concurrent duplicate",
      attachmentDocumentId,
    };
    try {
      const settled = await Promise.allSettled([
        createCorrection(employeeActor, input, { now: CORRECTION_NOW }),
        createCorrection(employeeActor, input, { now: CORRECTION_NOW }),
      ]);
      const fulfilled = settled.filter((item) => item.status === "fulfilled");
      const rejected = settled.filter((item) => item.status === "rejected");
      expect(fulfilled).toHaveLength(1);
      expect(rejected).toHaveLength(1);
      if (rejected[0]?.status === "rejected") {
        const reason = rejected[0].reason;
        expect(reason).toBeInstanceOf(DomainError);
        if (reason instanceof DomainError) {
          expect(reason.code).toBe("CORRECTION_ALREADY_EXISTS");
          expect(reason.httpStatus).toBe(409);
        }
      }
      expect(
        await prisma.attendanceCorrection.count({
          where: {
            tenantId,
            employeeId: employee1Id,
            workDate: new Date(`${WORK_DATE}T00:00:00.000Z`),
            correctionType: "MISSING_OUT",
            status: "PENDING",
          },
        }),
      ).toBe(1);
      expect(
        await prisma.workflowInstance.count({
          where: { tenantId, type: "ATTENDANCE_CORRECTION" },
        }),
      ).toBe(1);
    } finally {
      await purgeCommittedTenantRows();
    }
  });

  it("requires a valid JPEG or PNG photo attachment for correction requests", async () => {
    await withRollback(async (tx) => {
      const employeeActor = ownEmployeeActor();
      const baseInput = {
        workDate: WORK_DATE,
        correctionType: "MISSING_IN" as const,
        proposedTime: AT_0800.toISOString(),
        reason: "Evidence required",
      };
      const missing = await captureDomainError(
        createCorrection(employeeActor, baseInput, { tx, now: CORRECTION_NOW }),
      );
      expect(missing.code).toBe("CORRECTION_PHOTO_REQUIRED");
      expect(missing.httpStatus).toBe(422);

      const pdfDocumentId = await createCorrectionAttachment(tx, {
        mimeType: "application/pdf",
      });
      const wrongMime = await captureDomainError(
        createCorrection(
          employeeActor,
          { ...baseInput, attachmentDocumentId: pdfDocumentId },
          { tx, now: CORRECTION_NOW },
        ),
      );
      expect(wrongMime.code).toBe("CORRECTION_PHOTO_INVALID");
      expect(wrongMime.httpStatus).toBe(422);
      expect(wrongMime.fields?.attachmentDocumentId).toBe("invalid_mime_type");

      const otherEmployeeDocumentId = await createCorrectionAttachment(tx, {
        employeeId: employee2Id,
      });
      const wrongOwner = await captureDomainError(
        createCorrection(
          employeeActor,
          { ...baseInput, attachmentDocumentId: otherEmployeeDocumentId },
          { tx, now: CORRECTION_NOW },
        ),
      );
      expect(wrongOwner.code).toBe("CORRECTION_PHOTO_INVALID");
      expect(wrongOwner.fields?.attachmentDocumentId).toBe("invalid");

      const attachmentDocumentId = await createCorrectionAttachment(tx);
      const created = await createCorrection(
        employeeActor,
        { ...baseInput, attachmentDocumentId },
        { tx, now: CORRECTION_NOW },
      );
      expect(created.attachmentDocumentId).toBe(attachmentDocumentId);
    });
  });

  it("handles duplicate ADMIN correction events idempotently in approval and bulk", async () => {
    await withRollback(async (tx) => {
      const admin = adminActor();
      const attachmentDocumentId = await createCorrectionAttachment(tx);
      await manualEvent(
        admin,
        {
          employeeId: employee1Id,
          eventType: "CLOCK_IN",
          occurredAt: AT_0800.toISOString(),
          workMode: "WFO",
          reason: "Seed admin event",
        },
        { tx, now: AT_0800 },
      );
      const correction = await createCorrection(
        ownEmployeeActor(),
        {
          workDate: WORK_DATE,
          correctionType: "MISSING_IN",
          proposedTime: AT_0800.toISOString(),
          reason: "Duplicate admin event",
          attachmentDocumentId,
        },
        { tx, now: CORRECTION_NOW },
      );
      const approved = await decideCorrection(
        managerActor(),
        correction.id,
        { action: "APPROVE" },
        { tx, now: CORRECTION_NOW },
      );
      expect(approved.status).toBe("APPROVED");
      expect(
        await tx.attendanceEvent.count({
          where: {
            tenantId,
            employeeId: employee1Id,
            sourceType: "ADMIN",
            eventType: "CLOCK_IN",
            occurredAt: AT_0800,
          },
        }),
      ).toBe(1);

      const row = {
        employeeId: employee1Id,
        workDate: WORK_DATE,
        correctionType: "MISSING_OUT",
        proposedTime: AT_1700.toISOString(),
      };
      const bulk = await bulkAdminCorrection(
        admin,
        { reason: "Duplicate rows", rows: [row, row] },
        { tx, now: CORRECTION_NOW },
      );
      expect(bulk.applied).toBe(2);
      expect(bulk.failed).toBe(0);
      expect(
        await tx.attendanceEvent.count({
          where: {
            tenantId,
            employeeId: employee1Id,
            sourceType: "ADMIN",
            eventType: "CLOCK_OUT",
            occurredAt: AT_1700,
          },
        }),
      ).toBe(1);
    });
  });

  it("rejects corrections with comment required, self-approval guard, and supports return/reject", async () => {
    await withRollback(async (tx) => {
      const employeeActor = ownEmployeeActor();
      const manager = managerActor();
      const attachmentDocumentId = await createCorrectionAttachment(tx);
      const createFor = async (proposedTime: Date) =>
        createCorrection(
          employeeActor,
          {
            workDate: WORK_DATE,
            correctionType: "MISSING_IN",
            proposedTime: proposedTime.toISOString(),
            reason: "Missing punch",
            attachmentDocumentId,
          },
          { tx, now: CORRECTION_NOW },
        );
      const c1 = await createFor(AT_0800);
      const selfApprove = await captureDomainError(
        decideCorrection(
          makeActor({
            userId: employeeActor.userId,
            permissions: new Set([
              "hris.attendance.correction.approve",
              "hris.attendance.read",
            ]),
          }),
          c1.id,
          { action: "APPROVE" },
          { tx, now: CORRECTION_NOW },
        ),
      );
      expect(selfApprove.code).toBe("SELF_APPROVAL_FORBIDDEN");
      expect(selfApprove.httpStatus).toBe(403);

      const noComment = await captureDomainError(
        decideCorrection(
          manager,
          c1.id,
          { action: "REJECT" },
          { tx, now: CORRECTION_NOW },
        ),
      );
      expect(noComment.code).toBe("COMMENT_REQUIRED");
      const rejected = await decideCorrection(
        manager,
        c1.id,
        { action: "REJECT", comment: "Not valid" },
        { tx, now: CORRECTION_NOW },
      );
      expect(rejected.status).toBe("REJECTED");

      const c2 = await createCorrection(
        employeeActor,
        {
          workDate: WORK_DATE,
          correctionType: "MISSING_OUT",
          proposedTime: AT_1700.toISOString(),
          reason: "Missing out",
          attachmentDocumentId,
        },
        { tx, now: CORRECTION_NOW },
      );
      const returned = await decideCorrection(
        manager,
        c2.id,
        { action: "RETURN", comment: "Please add detail" },
        { tx, now: CORRECTION_NOW },
      );
      expect(returned.status).toBe("RETURNED");
      const instance = await tx.workflowInstance.findUnique({
        where: { id: c2.workflowInstanceId ?? "" },
      });
      expect(instance?.status).toBe("RETURNED");
    });
  });

  it("supports admin bulk corrections with dryRun, per-row isolation, batch limits and audits", async () => {
    await withRollback(async (tx) => {
      const admin = adminActor();
      const validRow = {
        employeeId: employee1Id,
        workDate: WORK_DATE,
        correctionType: "MISSING_IN",
        proposedTime: AT_0800.toISOString(),
      };
      const invalidRow = {
        employeeId: `missing-${runMarker}`,
        workDate: WORK_DATE,
        correctionType: "MISSING_IN",
        proposedTime: AT_0800.toISOString(),
      };
      const dryRun = await bulkAdminCorrection(
        admin,
        { reason: "Batch fix", dryRun: true, rows: [validRow, invalidRow] },
        { tx, now: CORRECTION_NOW },
      );
      expect(dryRun.dryRun).toBe(true);
      expect(dryRun.batchId).toBeNull();
      expect(dryRun.results[0].status).toBe("VALID");
      expect(dryRun.results[1].status).toBe("INVALID");
      expect(dryRun.results[1].errorCode).toBe("NOT_FOUND");
      expect(await tx.attendanceCorrection.count({ where: { tenantId } })).toBe(
        0,
      );

      const applied = await bulkAdminCorrection(
        admin,
        { reason: "Batch fix", rows: [validRow, invalidRow] },
        { tx, now: CORRECTION_NOW },
      );
      expect(applied.batchId).not.toBeNull();
      expect(applied.applied).toBe(1);
      expect(applied.failed).toBe(1);
      expect(applied.results[0].status).toBe("APPLIED");
      expect(applied.results[1].status).toBe("FAILED");
      expect(applied.results[1].errorCode).toBe("NOT_FOUND");
      const corrections = await tx.attendanceCorrection.findMany({
        where: { tenantId, batchId: applied.batchId },
      });
      expect(corrections).toHaveLength(1);
      expect(corrections[0].status).toBe("APPROVED");
      const event = await tx.attendanceEvent.findFirst({
        where: { tenantId, sourceType: "ADMIN" },
      });
      expect(event).not.toBeNull();
      const batchAudit = await tx.auditEvent.findFirst({
        where: {
          tenantId,
          action: "ATTENDANCE_CORRECTION_BATCH",
          entityId: applied.batchId ?? "",
        },
      });
      expect(batchAudit).not.toBeNull();

      const tooLarge = await captureDomainError(
        bulkAdminCorrection(
          admin,
          {
            reason: "Too many",
            rows: Array.from({ length: 201 }, () => validRow),
          },
          { tx, now: CORRECTION_NOW },
        ),
      );
      expect(tooLarge.code).toBe("BATCH_LIMIT_EXCEEDED");
      const noReason = await captureDomainError(
        bulkAdminCorrection(
          admin,
          { reason: " ", rows: [validRow] },
          { tx, now: CORRECTION_NOW },
        ),
      );
      expect(noReason.code).toBe("REASON_REQUIRED");
    });
  });

  it("rejects duplicate manual events with a clean conflict", async () => {
    await withRollback(async (tx) => {
      const admin = adminActor();
      const input = {
        employeeId: employee1Id,
        eventType: "CLOCK_IN" as const,
        occurredAt: AT_0800.toISOString(),
        workMode: "WFO" as const,
        reason: "Manual punch",
      };
      await manualEvent(admin, input, {
        tx,
        now: AT_0800,
        key: `manual-dup-1-${runMarker}`,
      });
      const duplicate = await captureDomainError(
        manualEvent(admin, input, {
          tx,
          now: AT_0800,
          key: `manual-dup-2-${runMarker}`,
        }),
      );
      expect(duplicate.code).toBe("CONFLICT_STATE");
      expect(duplicate.httpStatus).toBe(409);
      expect(
        await tx.attendanceEvent.count({
          where: {
            tenantId,
            employeeId: employee1Id,
            sourceType: "ADMIN",
            eventType: "CLOCK_IN",
            occurredAt: AT_0800,
          },
        }),
      ).toBe(1);
    });
  });

  it("handles concurrent ingestion of the same event tuple without 500s", async () => {
    const admin = adminActor();
    const inputFor = (eventId: string) => ({
      events: [
        {
          event_id: eventId,
          employeeId: employee1Id,
          eventType: "CLOCK_IN",
          sourceType: "IMPORT",
          occurredAt: AT_0800.toISOString(),
        },
      ],
    });
    try {
      const settled = await Promise.allSettled([
        ingestAttendanceEvents(admin, inputFor(`race-a-${runMarker}`), {
          now: AT_0800,
        }),
        ingestAttendanceEvents(admin, inputFor(`race-b-${runMarker}`), {
          now: AT_0800,
        }),
      ]);
      const results = settled.map((item) =>
        item.status === "fulfilled" ? item.value : null,
      );
      expect(results.every((result) => result !== null)).toBe(true);
      for (const result of results) {
        expect(result?.accepted).toBeGreaterThanOrEqual(1);
        expect(result?.quarantined).toHaveLength(0);
      }
      expect(
        await prisma.attendanceEvent.count({
          where: {
            tenantId,
            employeeId: employee1Id,
            eventType: "CLOCK_IN",
            occurredAt: AT_0800,
            sourceType: "IMPORT",
          },
        }),
      ).toBe(1);
    } finally {
      await purgeCommittedTenantRows();
    }
  });

  it("handles concurrent distinct events for the same day without day upsert 500s", async () => {
    const admin = adminActor();
    const inputFor = (
      eventId: string,
      eventType: "CLOCK_IN" | "CLOCK_OUT",
      occurredAt: Date,
    ) => ({
      events: [
        {
          event_id: eventId,
          employeeId: employee1Id,
          eventType,
          sourceType: "IMPORT" as const,
          occurredAt: occurredAt.toISOString(),
        },
      ],
    });
    try {
      const settled = await Promise.allSettled([
        ingestAttendanceEvents(
          admin,
          inputFor(`race-day-a-${runMarker}`, "CLOCK_IN", AT_0800),
          { now: AT_1700 },
        ),
        ingestAttendanceEvents(
          admin,
          inputFor(`race-day-b-${runMarker}`, "CLOCK_OUT", AT_1700),
          { now: AT_1700 },
        ),
      ]);
      const results = settled.map((item) =>
        item.status === "fulfilled" ? item.value : null,
      );
      expect(results.every((result) => result !== null)).toBe(true);
      for (const result of results) {
        expect(result?.quarantined).toHaveLength(0);
      }
      const day = await prisma.attendanceDay.findUnique({
        where: {
          employeeId_workDate: {
            employeeId: employee1Id,
            workDate: new Date(`${WORK_DATE}T00:00:00.000Z`),
          },
        },
      });
      expect(day?.dayStatus).toBe("PRESENT");
      expect(day?.clockInAt?.toISOString()).toBe(AT_0800.toISOString());
      expect(day?.clockOutAt?.toISOString()).toBe(AT_1700.toISOString());
    } finally {
      await purgeCommittedTenantRows();
    }
  });

  it("handles concurrent check-in requests without raw P2002 errors", async () => {
    const actor = ownEmployeeActor();
    const input = {
      workMode: "WFO" as const,
      latitude: -6.3047,
      longitude: 107.3,
    };
    const key = `race-checkin-${runMarker}`;
    try {
      const [first, second] = await Promise.all([
        checkIn(actor, input, { now: AT_0800, key }),
        checkIn(actor, input, { now: AT_0800, key }),
      ]);
      expect(first.event.id).toBe(second.event.id);
      expect(
        await prisma.attendanceEvent.count({
          where: {
            tenantId,
            employeeId: employee1Id,
            eventType: "CLOCK_IN",
            occurredAt: AT_0800,
            sourceType: "MOBILE",
          },
        }),
      ).toBe(1);
    } finally {
      await purgeCommittedTenantRows();
    }
  });

  it("maps concurrent distinct-key duplicate check-ins to a clean conflict", async () => {
    const actor = ownEmployeeActor();
    const input = {
      workMode: "WFO" as const,
      latitude: -6.3047,
      longitude: 107.3,
    };
    try {
      const settled = await Promise.allSettled([
        checkIn(actor, input, {
          now: AT_0800,
          key: `race-checkin-a-${runMarker}`,
        }),
        checkIn(actor, input, {
          now: AT_0800,
          key: `race-checkin-b-${runMarker}`,
        }),
      ]);
      const fulfilled = settled.filter((item) => item.status === "fulfilled");
      const rejected = settled.filter((item) => item.status === "rejected");
      expect(fulfilled).toHaveLength(1);
      expect(rejected).toHaveLength(1);
      if (rejected[0]?.status === "rejected") {
        const reason = rejected[0].reason;
        expect(reason).toBeInstanceOf(DomainError);
        if (reason instanceof DomainError) {
          expect(reason.code).toBe("CONFLICT_STATE");
          expect(reason.httpStatus).toBe(409);
        }
      }
    } finally {
      await purgeCommittedTenantRows();
    }
  });

  it("supports manual events, cross-tenant protection and list/detail queries", async () => {
    await withRollback(async (tx) => {
      const admin = adminActor();
      const manual = await manualEvent(
        admin,
        {
          employeeId: employee1Id,
          eventType: "CLOCK_IN",
          occurredAt: AT_0800.toISOString(),
          workMode: "WFO",
          reason: "Manual punch",
        },
        { tx, now: AT_0800, key: `manual-${runMarker}` },
      );
      expect(manual.event.sourceType).toBe("ADMIN");
      expect(manual.day.dayStatus).toBe("PRESENT");

      const corrections = await listAttendanceCorrections(
        admin,
        { employeeId: employee1Id, from: WORK_DATE, to: WORK_DATE },
        tx,
      );
      expect(corrections.data).toEqual([]);

      const employeeActor = ownEmployeeActor();
      const attachmentDocumentId = await createCorrectionAttachment(tx);
      const correction = await createCorrection(
        employeeActor,
        {
          workDate: WORK_DATE,
          correctionType: "MISSING_OUT",
          proposedTime: AT_1700.toISOString(),
          reason: "Need correction",
          attachmentDocumentId,
        },
        { tx, now: CORRECTION_NOW },
      );
      const detail = await getAttendanceCorrection(admin, correction.id, tx);
      expect(detail.id).toBe(correction.id);
      const listed = await listAttendanceCorrections(
        admin,
        { employeeId: employee1Id, from: WORK_DATE, to: WORK_DATE },
        tx,
      );
      expect(listed.data).toHaveLength(1);

      const forbidden = await capturePermissionError(
        createCorrection(
          ownEmployeeActor(),
          {
            employeeId: employee3Id,
            workDate: WORK_DATE,
            correctionType: "MISSING_IN",
            proposedTime: AT_0800.toISOString(),
            reason: "Not mine",
          },
          { tx, now: CORRECTION_NOW },
        ),
      );
      expect(forbidden.code).toBe("FORBIDDEN_SCOPE");

      if (stcEmployeeId) {
        const tenantError = await capturePermissionError(
          manualEvent(
            admin,
            {
              employeeId: stcEmployeeId,
              eventType: "CLOCK_IN",
              occurredAt: AT_0800.toISOString(),
            },
            { tx, now: AT_0800 },
          ),
        );
        expect(tenantError.code).toBe("TENANT_SCOPE_VIOLATION");
      }
    });
  });
});
