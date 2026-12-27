import "dotenv/config";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { ulid } from "ulid";
import {
  afterAll,
  afterEach,
  beforeAll,
  describe,
  expect,
  it,
  vi,
} from "vitest";
import type { Prisma, PrismaClient } from "@/generated/prisma/client";
import { WorkflowType } from "@/generated/prisma/client";
import { applyApprovedCorrection } from "@/lib/attendance/correction-event";
import { reserveLeaveBalance } from "@/lib/attendance/leave-balances";
import { projectLeaveCancellation } from "@/lib/attendance/leave-request-completion";
import { addDocumentVersion, createDocument } from "@/lib/documents/documents";
import { getStorage } from "@/lib/documents/storage";
import type { ActorContext } from "@/lib/identity/actor-core";
import { getPlatformPrisma } from "@/lib/platform/db";
import {
  resetConsumers,
  registerConsumer,
} from "@/lib/platform/events/registry";
import {
  getRegisteredJobNames,
  registerJob,
  resetJobs,
  runDueJobs,
} from "@/lib/platform/jobs";
import { dispatchEvents, enqueueEvent } from "@/lib/platform/outbox";
import { runExportProcessJob as runPeopleExportProcessJob } from "@/lib/people/export";
import { runExportProcessJob as runReportingExportProcessJob } from "@/lib/reporting/export";
import { startWorkflow } from "@/lib/workflow/engine";
import {
  finalizeApprovedInstanceInNewTransaction,
  getCompletionHandler,
  registerCompletionHandler,
} from "@/lib/workflow/completion";

vi.mock("@/lib/audit/write", () => ({
  writeAudit: async () => ({ id: "w8c-audit-stub" }),
}));

process.env.DATABASE_URL ??=
  "postgresql://postgres:postgres@127.0.0.1:5432/next_boilerplate?schema=public";
const uploadDir = mkdtempSync(path.join(tmpdir(), "w8c-integrity-"));
process.env.UPLOAD_DIR = uploadDir;
const prisma = getPlatformPrisma();
const DB_TEST_TIMEOUT = 30_000;
const runMarker = ulid();
const past = new Date("2020-01-01T00:00:00.000Z");
let groupId: string;
let tenantId: string;
let companyId: string;
const createdJobRunIds = new Set<string>();

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function deferred(): { promise: Promise<void>; resolve: () => void } {
  let resolve!: () => void;
  const promise = new Promise<void>((settle) => {
    resolve = settle;
  });
  return { promise, resolve };
}
class RollbackProbeSignal extends Error {}
/** Runs a probe in a transaction and always rolls back so shared dev DB
 * rows (queued jobs, outbox leases, audit) never leak to other test files. */
async function withRollbackProbe<T>(
  fn: (tx: Prisma.TransactionClient) => Promise<T>,
): Promise<T> {
  let result!: T;
  try {
    await prisma.$transaction(
      async (tx) => {
        result = await fn(tx);
        throw new RollbackProbeSignal();
      },
      { maxWait: 10_000, timeout: DB_TEST_TIMEOUT },
    );
  } catch (error) {
    if (!(error instanceof RollbackProbeSignal)) throw error;
  }
  return result;
}

function makeActor(overrides: Partial<ActorContext> = {}): ActorContext {
  return {
    userId: "user-w8c",
    tenantId,
    companyIds: [companyId],
    permissions: new Set([
      "hris.config.manage",
      "hris.document.read",
      "hris.document.upload",
      "hris.document.manage",
      "hris.attendance.correction.approve",
      "hris.attendance.read",
    ]),
    scopes: [
      {
        scopeType: "TENANT",
        companyId: null,
        orgUnitId: null,
        effectiveFrom: past,
        effectiveTo: null,
      },
    ],
    impersonation: null,
    requestId: "req_w8c_integrity",
    ...overrides,
  };
}

async function createEmployeeRecord() {
  const person = await prisma.person.create({
    data: { tenantId, legalName: `W8C Person ${ulid()}` },
  });
  const employee = await prisma.employee.create({
    data: {
      tenantId,
      personId: person.id,
      employeeCode: `W8C-${ulid()}`,
      companyId,
      statusEffectiveAt: new Date(),
    },
  });
  return { person, employee };
}

async function createLeaveTypeRecord() {
  return prisma.leaveType.create({
    data: {
      tenantId,
      code: `W8C-LT-${ulid()}`,
      name: "W8C Annual Leave",
      unit: "DAY",
      accrualMethod: "MONTHLY",
      annualQuota: "12",
      eligibleEmploymentTypes: ["FULL_TIME"],
    },
  });
}

async function seedExportRequester(
  db: Prisma.TransactionClient | PrismaClient,
  permissions: string[],
) {
  const user = await db.user.create({
    data: {
      tenantId,
      name: `W8C Export ${ulid()}`,
      email: `w8c-export-${ulid()}@example.com`,
      status: "ACTIVE",
      accountType: "HRD",
    },
  });
  const perms = await db.permission.findMany({
    where: { key: { in: permissions } },
  });
  expect(perms).toHaveLength(permissions.length);
  const role = await db.role.create({
    data: {
      tenantId,
      code: `W8C-ROLE-${ulid()}`,
      name: "W8C export role",
      kind: "TENANT",
      isSystem: false,
    },
  });
  await db.rolePermission.createMany({
    data: perms.map((permission) => ({
      roleId: role.id,
      permissionId: permission.id,
    })),
  });
  await db.userRole.create({
    data: {
      userId: user.id,
      roleId: role.id,
      effectiveFrom: past,
      effectiveTo: null,
    },
  });
  await db.accessScope.create({
    data: {
      userId: user.id,
      scopeType: "COMPANY",
      companyId,
      effectiveFrom: past,
      effectiveTo: null,
    },
  });
  return user;
}

function wrapReportJobSelection(db: Prisma.TransactionClient | PrismaClient) {
  let arrived = 0;
  let releaseAll: (() => void) | null = null;
  const gate = new Promise<void>((resolve) => {
    releaseAll = resolve;
  });
  const proxy = new Proxy(db, {
    get(target, prop, receiver) {
      if (prop === "reportExportJob") {
        const delegate = target.reportExportJob;
        return new Proxy(delegate, {
          get(inner, key) {
            const value = Reflect.get(inner as object, key, inner);
            if (key === "findMany") {
              const findMany = value as (args: unknown) => Promise<unknown>;
              return async (args: { where?: unknown }) => {
                const scoped = {
                  ...args,
                  where: { AND: [args.where ?? {}, { tenantId }] },
                };
                const result = await findMany.call(inner, scoped);
                arrived += 1;
                if (arrived >= 2) releaseAll?.();
                await gate;
                return result;
              };
            }
            return typeof value === "function" ? value.bind(inner) : value;
          },
        });
      }
      const value = Reflect.get(target, prop, receiver);
      return typeof value === "function" ? value.bind(target) : value;
    },
  });
  return proxy as unknown as Prisma.TransactionClient;
}

beforeAll(async () => {
  const group = await prisma.group.create({
    data: { code: `W8C-G-${runMarker}`, name: "W8C integrity group" },
  });
  groupId = group.id;
  const tenant = await prisma.tenant.create({
    data: {
      groupId,
      code: `W8C-T-${runMarker}`,
      name: "W8C integrity tenant",
      defaultTimezone: "Asia/Jakarta",
      status: "ACTIVE",
    },
  });
  tenantId = tenant.id;
  const company = await prisma.company.create({
    data: {
      tenantId,
      groupId,
      code: `W8C-C-${runMarker}`,
      name: "W8C integrity company",
      timezone: "Asia/Jakarta",
      status: "ACTIVE",
    },
  });
  companyId = company.id;
});

afterEach(async () => {
  resetConsumers();
  resetJobs();
  await prisma.notificationMessage.deleteMany({ where: { tenantId } });
  await prisma.notificationTemplate.deleteMany({ where: { tenantId } });
  await prisma.eventDelivery.deleteMany({
    where: { event: { tenantId } },
  });
  await prisma.domainEvent.deleteMany({ where: { tenantId } });
  await prisma.approvalAction.deleteMany({ where: { tenantId } });
  await prisma.workflowTask.deleteMany({ where: { tenantId } });
  await prisma.workflowInstance.deleteMany({ where: { tenantId } });
  await prisma.workflowDefinition.deleteMany({ where: { tenantId } });
  await prisma.attendanceDay.deleteMany({ where: { tenantId } });
  await prisma.attendanceEvent.deleteMany({ where: { tenantId } });
  await prisma.attendanceCorrection.deleteMany({ where: { tenantId } });
  await prisma.attendanceException.deleteMany({ where: { tenantId } });
  await prisma.leaveRequest.deleteMany({ where: { tenantId } });
  await prisma.leaveBalanceLedger.deleteMany({ where: { tenantId } });
  await prisma.leaveBalance.deleteMany({ where: { tenantId } });
  await prisma.leaveType.deleteMany({ where: { tenantId } });
  await prisma.documentVersion.deleteMany({ where: { tenantId } });
  await prisma.document.deleteMany({ where: { tenantId } });
  await prisma.documentType.deleteMany({ where: { tenantId } });
  await prisma.reportExportJob.deleteMany({ where: { tenantId } });
  await prisma.idempotencyKey.deleteMany({ where: { tenantId } });
  await prisma.accessScope.deleteMany({ where: { user: { tenantId } } });
  await prisma.userRole.deleteMany({ where: { user: { tenantId } } });
  const roles = await prisma.role.findMany({
    where: { tenantId },
    select: { id: true },
  });
  if (roles.length > 0) {
    await prisma.rolePermission.deleteMany({
      where: { roleId: { in: roles.map((role) => role.id) } },
    });
  }
  await prisma.role.deleteMany({ where: { tenantId } });
  await prisma.user.deleteMany({ where: { tenantId } });
  await prisma.employee.deleteMany({ where: { tenantId } });
  await prisma.person.deleteMany({ where: { tenantId } });
  await prisma.configEntry.deleteMany({ where: { tenantId } });
  if (createdJobRunIds.size > 0) {
    await prisma.jobRun.deleteMany({
      where: { id: { in: [...createdJobRunIds] } },
    });
    createdJobRunIds.clear();
  }
});

afterAll(async () => {
  resetConsumers();
  resetJobs();
  try {
    const strayAuditRows = await prisma.auditEvent.count({
      where: { tenantId },
    });
    if (strayAuditRows !== 0) {
      throw new Error(
        `Expected mocked audit writes, found ${strayAuditRows} audit rows.`,
      );
    }
  } finally {
    await prisma.auditEvent.deleteMany({ where: { tenantId } });
    await prisma.idempotencyKey.deleteMany({ where: { tenantId } });
    await prisma.company.deleteMany({ where: { tenantId } });
    await prisma.tenant.deleteMany({ where: { id: tenantId } });
    await prisma.group.deleteMany({ where: { id: groupId } });
    rmSync(uploadDir, { recursive: true, force: true });
  }
});

describe("W8.C data integrity and concurrency probes", () => {
  it(
    "runs a workflow completion handler once under concurrent finalize calls",
    async () => {
      const instance = await prisma.workflowInstance.create({
        data: {
          tenantId,
          type: WorkflowType.ONBOARDING_WAIVER,
          entityType: "W8C",
          entityId: `entity-${ulid()}`,
          status: "APPROVED",
          requestedBy: "user-w8c",
        },
      });
      const original = getCompletionHandler(WorkflowType.ONBOARDING_WAIVER);
      let calls = 0;
      registerCompletionHandler(WorkflowType.ONBOARDING_WAIVER, async () => {
        calls += 1;
        await sleep(150);
      });
      try {
        const actor = makeActor();
        const now = new Date();
        const results = await Promise.all([
          finalizeApprovedInstanceInNewTransaction(actor, instance, now, true),
          finalizeApprovedInstanceInNewTransaction(actor, instance, now, true),
        ]);
        expect(calls).toBe(1);
        for (const result of results) {
          expect(result.status).toBe("COMPLETED");
        }
        const actions = await prisma.approvalAction.count({
          where: { instanceId: instance.id, action: "COMPLETE" },
        });
        expect(actions).toBe(1);
        const updated = await prisma.workflowInstance.findUniqueOrThrow({
          where: { id: instance.id },
        });
        expect(updated.status).toBe("COMPLETED");
        expect(updated.completedAt).not.toBeNull();
      } finally {
        if (original) {
          registerCompletionHandler(WorkflowType.ONBOARDING_WAIVER, original);
        }
      }
    },
    DB_TEST_TIMEOUT,
  );

  it(
    "does not complete or run a handler for an already-cancelled instance",
    async () => {
      const instance = await prisma.workflowInstance.create({
        data: {
          tenantId,
          type: WorkflowType.ONBOARDING_WAIVER,
          entityType: "W8C",
          entityId: `entity-${ulid()}`,
          status: "CANCELLED",
          cancelledAt: new Date(),
          requestedBy: "user-w8c",
        },
      });
      const original = getCompletionHandler(WorkflowType.ONBOARDING_WAIVER);
      let calls = 0;
      registerCompletionHandler(WorkflowType.ONBOARDING_WAIVER, async () => {
        calls += 1;
      });
      try {
        const stale = { ...instance, status: "APPROVED" as const };
        const result = await finalizeApprovedInstanceInNewTransaction(
          makeActor(),
          stale,
          new Date(),
          true,
        );
        expect(calls).toBe(0);
        expect(result.status).toBe("CANCELLED");
        expect(
          await prisma.approvalAction.count({
            where: { instanceId: instance.id },
          }),
        ).toBe(0);
      } finally {
        if (original) {
          registerCompletionHandler(WorkflowType.ONBOARDING_WAIVER, original);
        }
      }
    },
    DB_TEST_TIMEOUT,
  );

  it(
    "serializes same-key startWorkflow transactions without duplicate instances",
    async () => {
      await prisma.workflowDefinition.create({
        data: {
          tenantId,
          type: WorkflowType.ONBOARDING_WAIVER,
          version: 1,
          config: { steps: [], allowSelfApproval: false },
          active: true,
        },
      });
      const key = `w8c-start-${runMarker}`;
      const input = {
        type: "ONBOARDING_WAIVER",
        entityType: "W8C",
        entityId: `entity-${ulid()}`,
        payload: { marker: "w8c" },
      };
      const start = () =>
        prisma.$transaction((tx) =>
          startWorkflow(makeActor(), input, { tx, idempotencyKey: key }),
        );
      const [first, second] = await Promise.all([start(), start()]);
      expect(first.id).toBe(second.id);
      expect(
        await prisma.workflowInstance.count({
          where: { tenantId, type: WorkflowType.ONBOARDING_WAIVER },
        }),
      ).toBe(1);
      expect(
        await prisma.idempotencyKey.count({ where: { tenantId, key } }),
      ).toBe(1);
    },
    DB_TEST_TIMEOUT,
  );

  it(
    "serializes concurrent leave balance reserves without stale-version loss",
    async () => {
      const { employee } = await createEmployeeRecord();
      const leaveType = await createLeaveTypeRecord();
      const balance = await prisma.leaveBalance.create({
        data: {
          tenantId,
          employeeId: employee.id,
          leaveTypeId: leaveType.id,
          periodYear: 2099,
          opening: "10",
        },
      });
      let reads = 0;
      let releaseAll: (() => void) | null = null;
      const readGate = new Promise<void>((resolve) => {
        releaseAll = resolve;
      });
      const wrapTx = (tx: Prisma.TransactionClient): Prisma.TransactionClient =>
        new Proxy(tx, {
          get(target, prop, receiver) {
            if (prop === "leaveBalance") {
              const delegate = target.leaveBalance;
              return new Proxy(delegate, {
                get(inner, key) {
                  const value = Reflect.get(inner as object, key, inner);
                  if (key === "findUnique") {
                    return async (args: unknown) => {
                      const result = await (
                        value as (args: unknown) => Promise<unknown>
                      ).call(inner, args);
                      reads += 1;
                      if (reads >= 2) releaseAll?.();
                      await readGate;
                      return result;
                    };
                  }
                  return typeof value === "function"
                    ? value.bind(inner)
                    : value;
                },
              });
            }
            const value = Reflect.get(target, prop, receiver);
            return typeof value === "function" ? value.bind(target) : value;
          },
        }) as Prisma.TransactionClient;
      const reserve = (referenceId: string) =>
        prisma.$transaction((tx) =>
          reserveLeaveBalance(wrapTx(tx), {
            balanceId: balance.id,
            days: 3,
            reason: "W8C race reserve",
            referenceType: "W8C_RACE",
            referenceId,
          }),
        );
      await Promise.all([reserve("race-a"), reserve("race-b")]);
      const updated = await prisma.leaveBalance.findUniqueOrThrow({
        where: { id: balance.id },
      });
      expect(Number(updated.pending)).toBe(6);
      expect(updated.version).toBe(2);
      expect(
        await prisma.leaveBalanceLedger.count({
          where: { balanceId: balance.id },
        }),
      ).toBe(2);
    },
    DB_TEST_TIMEOUT,
  );

  it(
    "cancels a leave request once when two cancellations race",
    async () => {
      const { employee } = await createEmployeeRecord();
      const leaveType = await createLeaveTypeRecord();
      const balance = await prisma.leaveBalance.create({
        data: {
          tenantId,
          employeeId: employee.id,
          leaveTypeId: leaveType.id,
          periodYear: 2099,
          opening: "10",
          pending: "5",
        },
      });
      const request = await prisma.leaveRequest.create({
        data: {
          tenantId,
          employeeId: employee.id,
          leaveTypeId: leaveType.id,
          startDate: new Date("2099-01-01T00:00:00.000Z"),
          endDate: new Date("2099-01-05T00:00:00.000Z"),
          daysRequested: "5",
          reason: "W8C cancel race",
          status: "SUBMITTED",
          requestedBy: "user-w8c",
        },
      });
      const actor = makeActor();
      const payload = { allocations: [{ periodYear: 2099, days: 5 }] };
      const cancel = () =>
        prisma.$transaction(async (tx) => {
          const row = await tx.leaveRequest.findUniqueOrThrow({
            where: { id: request.id },
            include: { leaveType: true },
          });
          return projectLeaveCancellation(tx, {
            request: row,
            actor,
            companyId,
            reason: "W8C race cancel",
            payload,
            now: new Date(),
          });
        });
      const [first, second] = await Promise.all([cancel(), cancel()]);
      expect(first.status).toBe("CANCELLED");
      expect(second.status).toBe("CANCELLED");
      const finalBalance = await prisma.leaveBalance.findUniqueOrThrow({
        where: { id: balance.id },
      });
      expect(Number(finalBalance.pending)).toBe(0);
      const releases = await prisma.leaveBalanceLedger.findMany({
        where: { balanceId: balance.id, bucket: "RELEASE" },
      });
      expect(releases).toHaveLength(1);
      expect(Number(releases[0]?.delta)).toBe(-5);
      const stored = await prisma.leaveRequest.findUniqueOrThrow({
        where: { id: request.id },
      });
      expect(stored.status).toBe("CANCELLED");
    },
    DB_TEST_TIMEOUT,
  );

  it(
    "serializes concurrent document version uploads without version or file loss",
    async () => {
      const { employee } = await createEmployeeRecord();
      await prisma.documentType.create({
        data: {
          tenantId,
          code: `W8C-DOC-${runMarker}`,
          name: "W8C document",
          sensitive: false,
          active: true,
        },
      });
      const actor = makeActor();
      const document = await createDocument(actor, {
        fileName: "base.pdf",
        mimeType: "application/pdf",
        bytes: Buffer.from("%PDF-1.4 base"),
        documentTypeCode: `W8C-DOC-${runMarker}`,
        entityType: "EMPLOYEE",
        entityId: employee.id,
        companyId,
      });
      const storage = getStorage();
      const originalPut = storage.put.bind(storage);
      let activePuts = 0;
      let maxPuts = 0;
      storage.put = async (key, bytes) => {
        activePuts += 1;
        maxPuts = Math.max(maxPuts, activePuts);
        try {
          await sleep(150);
          await originalPut(key, bytes);
        } finally {
          activePuts -= 1;
        }
      };
      try {
        const [versionA, versionB] = await Promise.all([
          addDocumentVersion(actor, document.id, {
            fileName: "next-a.pdf",
            mimeType: "application/pdf",
            bytes: Buffer.from("%PDF-1.4 a"),
          }),
          addDocumentVersion(actor, document.id, {
            fileName: "next-b.pdf",
            mimeType: "application/pdf",
            bytes: Buffer.from("%PDF-1.4 b"),
          }),
        ]);
        expect(maxPuts).toBe(1);
        expect(
          [versionA.versionNumber, versionB.versionNumber].sort(
            (a, b) => a - b,
          ),
        ).toEqual([2, 3]);
        const stored = await prisma.document.findUniqueOrThrow({
          where: { id: document.id },
          include: { versions: { orderBy: { versionNumber: "asc" } } },
        });
        expect(stored.versions.map((version) => version.versionNumber)).toEqual(
          [1, 2, 3],
        );
        expect(stored.currentVersionId).toBe(
          stored.versions.find((version) => version.versionNumber === 3)?.id,
        );
        for (const version of [versionA, versionB]) {
          const bytes = await storage.get(version.storageKey);
          expect(bytes.length).toBeGreaterThan(0);
        }
      } finally {
        storage.put = originalPut;
      }
    },
    DB_TEST_TIMEOUT,
  );

  it(
    "applies an approved attendance correction once under concurrent completion",
    async () => {
      const { employee } = await createEmployeeRecord();
      const correction = await prisma.attendanceCorrection.create({
        data: {
          tenantId,
          employeeId: employee.id,
          workDate: new Date("2026-06-15T00:00:00.000Z"),
          correctionType: "MISSING_IN",
          proposedTime: new Date("2026-06-15T01:00:00.000Z"),
          reason: "forgot to punch",
          status: "PENDING",
          requestedBy: "user-w8c",
        },
      });
      const actor = makeActor();
      const payload = {
        proposedTime: "2026-06-15T01:00:00.000Z",
        eventType: "CLOCK_IN",
        correctsEventId: null,
        workDate: "2026-06-15",
      };
      const paused = deferred();
      const release = deferred();
      let pausedOnce = false;
      const wrapTx = (tx: Prisma.TransactionClient): Prisma.TransactionClient =>
        new Proxy(tx, {
          get(target, prop, receiver) {
            if (prop === "attendanceEvent") {
              const delegate = target.attendanceEvent;
              return new Proxy(delegate, {
                get(inner, key) {
                  const value = Reflect.get(inner as object, key, inner);
                  if (key === "findFirst" && !pausedOnce) {
                    pausedOnce = true;
                    return async (args: unknown) => {
                      const result = await (
                        value as (args: unknown) => Promise<unknown>
                      ).call(inner, args);
                      paused.resolve();
                      await release.promise;
                      return result;
                    };
                  }
                  return typeof value === "function"
                    ? value.bind(inner)
                    : value;
                },
              });
            }
            const value = Reflect.get(target, prop, receiver);
            return typeof value === "function" ? value.bind(target) : value;
          },
        }) as Prisma.TransactionClient;
      const first = prisma.$transaction((tx) =>
        applyApprovedCorrection(wrapTx(tx), {
          correction,
          actor,
          completedAt: new Date(),
          payload,
        }),
      );
      await paused.promise;
      const second = prisma.$transaction((tx) =>
        applyApprovedCorrection(tx, {
          correction,
          actor,
          completedAt: new Date(),
          payload,
        }),
      );
      await sleep(150);
      release.resolve();
      await Promise.all([first, second]);
      expect(
        await prisma.attendanceEvent.count({
          where: { tenantId, employeeId: employee.id, sourceType: "ADMIN" },
        }),
      ).toBe(1);
      expect(
        await prisma.domainEvent.count({
          where: { tenantId, eventType: "attendance.exception.approved" },
        }),
      ).toBe(1);
      const day = await prisma.attendanceDay.findFirst({
        where: { tenantId, employeeId: employee.id },
      });
      expect(day).not.toBeNull();
    },
    DB_TEST_TIMEOUT,
  );

  it(
    "claims a queued reporting export once when two processors race",
    async () => {
      await withRollbackProbe(async (tx) => {
        const user = await seedExportRequester(tx, [
          "hris.report.export",
          "hris.report.view",
          "hris.export",
          "hris.employee.read",
        ]);
        const job = await tx.reportExportJob.create({
          data: {
            tenantId,
            requestedBy: user.id,
            reportKey: "employee.directory",
            format: "XLSX",
            filters: { __requestedCompanyIds: [companyId] },
            origin: "REPORTING",
            status: "QUEUED",
          },
        });
        const base = getStorage();
        let puts = 0;
        const storage = {
          put: async (key: string, bytes: Uint8Array) => {
            puts += 1;
            await base.put(key, bytes);
          },
          get: base.get.bind(base),
          delete: base.delete.bind(base),
        };
        const db = wrapReportJobSelection(tx);
        const now = new Date();
        const [first, second] = await Promise.all([
          runReportingExportProcessJob(now, { tx: db, storage }),
          runReportingExportProcessJob(now, { tx: db, storage }),
        ]);
        const processed = [...first.jobs, ...second.jobs].filter(
          (entry) => entry.jobId === job.id,
        );
        expect(processed).toHaveLength(1);
        expect(processed[0]?.status).toBe("DONE");
        expect(puts).toBe(1);
        const stored = await tx.reportExportJob.findUniqueOrThrow({
          where: { id: job.id },
        });
        expect(stored.status).toBe("DONE");
      });
    },
    DB_TEST_TIMEOUT,
  );

  it(
    "reclaims a stale RUNNING export lease after a processor crash",
    async () => {
      await withRollbackProbe(async (tx) => {
        const user = await seedExportRequester(tx, [
          "hris.report.export",
          "hris.report.view",
          "hris.export",
          "hris.employee.read",
        ]);
        const now = new Date();
        const staleAt = new Date(now.getTime() - 60 * 60 * 1000);
        const job = await tx.reportExportJob.create({
          data: {
            tenantId,
            requestedBy: user.id,
            reportKey: "employee.directory",
            format: "XLSX",
            filters: { __requestedCompanyIds: [companyId] },
            origin: "REPORTING",
            status: "RUNNING",
            startedAt: staleAt,
            updatedAt: staleAt,
          },
        });
        const base = getStorage();
        let puts = 0;
        const storage = {
          put: async (key: string, bytes: Uint8Array) => {
            puts += 1;
            await base.put(key, bytes);
          },
          get: base.get.bind(base),
          delete: base.delete.bind(base),
        };
        const result = await runReportingExportProcessJob(now, {
          tx,
          storage,
        });
        expect(
          result.jobs.find((entry) => entry.jobId === job.id)?.status,
        ).toBe("DONE");
        expect(puts).toBe(1);
        const stored = await tx.reportExportJob.findUniqueOrThrow({
          where: { id: job.id },
        });
        expect(stored.status).toBe("DONE");
      });
    },
    DB_TEST_TIMEOUT,
  );

  it(
    "claims a queued legacy people export once when two processors race",
    async () => {
      await withRollbackProbe(async (tx) => {
        const user = await seedExportRequester(tx, [
          "hris.bulk.export",
          "hris.employee.read",
        ]);
        const job = await tx.reportExportJob.create({
          data: {
            tenantId,
            requestedBy: user.id,
            reportKey: "employee.directory",
            format: "XLSX",
            filters: { __requestedCompanyIds: [companyId] },
            origin: "PEOPLE_EXPORT",
            status: "QUEUED",
          },
        });
        const base = getStorage();
        let puts = 0;
        const storage = {
          put: async (key: string, bytes: Uint8Array) => {
            puts += 1;
            await base.put(key, bytes);
          },
          get: base.get.bind(base),
          delete: base.delete.bind(base),
        };
        const db = wrapReportJobSelection(tx);
        const now = new Date();
        const [first, second] = await Promise.all([
          runPeopleExportProcessJob(now, { tx: db, storage }),
          runPeopleExportProcessJob(now, { tx: db, storage }),
        ]);
        const processed = [...first.jobs, ...second.jobs].filter(
          (entry) => entry.jobId === job.id,
        );
        expect(processed).toHaveLength(1);
        expect(processed[0]?.status).toBe("DONE");
        expect(puts).toBe(1);
        const stored = await tx.reportExportJob.findUniqueOrThrow({
          where: { id: job.id },
        });
        expect(stored.status).toBe("DONE");
      });
    },
    DB_TEST_TIMEOUT,
  );

  it(
    "outbox dispatcher only processes rows it claimed and never a peer's PROCESSING row",
    async () => {
      await withRollbackProbe(async (tx) => {
        const seen: string[] = [];
        registerConsumer("identity.access.changed", "w8c-claim", (event) => {
          seen.push(event.aggregateId);
        });
        const occurredAt = new Date(Date.now() - 120_000);
        const firstEvent = await enqueueEvent(tx, {
          tenantId,
          eventType: "identity.access.changed",
          aggregateType: "user",
          aggregateId: "claim-first",
          payload: {},
          occurredAt,
        });
        const secondEvent = await enqueueEvent(tx, {
          tenantId,
          eventType: "identity.access.changed",
          aggregateType: "user",
          aggregateId: "claim-second",
          payload: {},
          occurredAt: new Date(occurredAt.getTime() + 1_000),
        });
        const now = new Date(occurredAt.getTime() + 60_000);
        const selected = deferred();
        const release = deferred();
        let paused = false;
        const db = new Proxy(tx, {
          get(target, prop, receiver) {
            if (prop === "domainEvent") {
              const delegate = target.domainEvent;
              return new Proxy(delegate, {
                get(inner, key) {
                  const value = Reflect.get(inner as object, key, inner);
                  if (key === "findMany") {
                    const findMany = value as (
                      args: unknown,
                    ) => Promise<unknown>;
                    return async (args: { where?: unknown }) => {
                      const scoped = {
                        ...args,
                        where: { AND: [args.where ?? {}, { tenantId }] },
                      };
                      if (!paused) {
                        paused = true;
                        const result = await findMany.call(inner, scoped);
                        selected.resolve();
                        await release.promise;
                        return result;
                      }
                      return findMany.call(inner, scoped);
                    };
                  }
                  return typeof value === "function"
                    ? value.bind(inner)
                    : value;
                },
              });
            }
            const value = Reflect.get(target, prop, receiver);
            return typeof value === "function" ? value.bind(target) : value;
          },
        }) as unknown as PrismaClient;
        const dispatch = dispatchEvents(now, { db });
        await selected.promise;
        await tx.domainEvent.update({
          where: { id: firstEvent },
          data: {
            status: "PROCESSING",
            availableAt: new Date(now.getTime() + 60_000),
          },
        });
        release.resolve();
        const stats = await dispatch;
        expect(seen).toEqual(["claim-second"]);
        expect(stats).toEqual({ processed: 1, delivered: 1, failed: 0 });
        const peerRow = await tx.domainEvent.findUniqueOrThrow({
          where: { id: firstEvent },
        });
        expect(peerRow.status).toBe("PROCESSING");
        const doneRow = await tx.domainEvent.findUniqueOrThrow({
          where: { id: secondEvent },
        });
        expect(doneRow.status).toBe("DONE");
      });
    },
    DB_TEST_TIMEOUT,
  );

  it(
    "outbox dispatcher reclaims an expired PROCESSING lease and skips an active one",
    async () => {
      await withRollbackProbe(async (tx) => {
        let delivered = 0;
        registerConsumer("identity.access.changed", "w8c-lease", () => {
          delivered += 1;
        });
        const occurredAt = new Date(Date.now() - 120_000);
        const now = new Date();
        const staleId = await enqueueEvent(tx, {
          tenantId,
          eventType: "identity.access.changed",
          aggregateType: "user",
          aggregateId: "lease-stale",
          payload: {},
          occurredAt,
        });
        const activeId = await enqueueEvent(tx, {
          tenantId,
          eventType: "identity.access.changed",
          aggregateType: "user",
          aggregateId: "lease-active",
          payload: {},
          occurredAt: new Date(occurredAt.getTime() + 1_000),
        });
        await tx.domainEvent.update({
          where: { id: staleId },
          data: {
            status: "PROCESSING",
            availableAt: new Date(now.getTime() - 1_000),
          },
        });
        await tx.domainEvent.update({
          where: { id: activeId },
          data: {
            status: "PROCESSING",
            availableAt: new Date(now.getTime() + 60_000),
          },
        });
        const stats = await dispatchEvents(now, {
          db: tx as unknown as PrismaClient,
        });
        expect(stats).toEqual({ processed: 1, delivered: 1, failed: 0 });
        expect(delivered).toBe(1);
        const stale = await tx.domainEvent.findUniqueOrThrow({
          where: { id: staleId },
        });
        expect(stale.status).toBe("DONE");
        const active = await tx.domainEvent.findUniqueOrThrow({
          where: { id: activeId },
        });
        expect(active.status).toBe("PROCESSING");
      });
    },
    DB_TEST_TIMEOUT,
  );

  it(
    "serializes overlapping job runner invocations per job name",
    async () => {
      let active = 0;
      let maxActive = 0;
      let calls = 0;
      const customJob = `test.w8c.serial.${runMarker}`;
      for (const name of getRegisteredJobNames()) {
        if (name !== customJob) registerJob(name, () => ({ skipped: true }));
      }
      registerJob(customJob, async () => {
        active += 1;
        calls += 1;
        maxActive = Math.max(maxActive, active);
        await sleep(120);
        active -= 1;
        return { calls };
      });
      const [first, second] = await Promise.all([
        runDueJobs(new Date()),
        runDueJobs(new Date()),
      ]);
      for (const summary of [first, second]) {
        for (const job of summary.jobs) createdJobRunIds.add(job.jobRunId);
      }
      expect(calls).toBe(2);
      expect(maxActive).toBe(1);
    },
    DB_TEST_TIMEOUT,
  );
});
