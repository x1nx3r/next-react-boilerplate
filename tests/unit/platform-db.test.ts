import "dotenv/config";
import { ulid } from "ulid";
import { afterAll, afterEach, beforeAll, describe, expect, it } from "vitest";
import type { Prisma } from "@/generated/prisma/client";
import * as jobsRoute from "@/app/api/internal/jobs/run/route";
import { listAuditEvents, writeAudit } from "@/lib/audit";
import { getPlatformPrisma } from "@/lib/platform/db";
import { DomainError } from "@/lib/platform/errors";
import {
  getConsumersForEvent,
  registerConsumer,
  resetConsumers,
} from "@/lib/platform/events/registry";
import {
  cleanupExpiredIdempotencyKeys,
  hashRequest,
  withIdempotency,
} from "@/lib/platform/idempotency";
import {
  getRegisteredJobNames,
  registerJob,
  resetJobs,
  runDueJobs,
} from "@/lib/platform/jobs";
import {
  dispatchEvents,
  enqueueEvent,
  type EventType,
} from "@/lib/platform/outbox";

const DB_TEST_TIMEOUT = 20_000;
/** Replaces unrelated built-in handlers with no-ops so job-runner tests do
 * not process other parallel test files' committed rows on the shared DB. */
function stubJobsExcept(namesToKeep: string[]): void {
  for (const name of getRegisteredJobNames()) {
    if (!namesToKeep.includes(name)) {
      registerJob(name, () => ({ skipped: true }));
    }
  }
}

process.env.DATABASE_URL ??=
  "postgresql://postgres:postgres@127.0.0.1:5432/next_boilerplate?schema=public";
const prisma = getPlatformPrisma();

const runMarker = ulid();
let groupId: string;
let tenantId: string;
let otherTenantId: string;
const createdJobRunIds = new Set<string>();
const seededAuditBaseline: { STC: number; TCN: number } = { STC: 0, TCN: 0 };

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

async function captureError(promise: Promise<unknown>): Promise<unknown> {
  try {
    await promise;
  } catch (error) {
    return error;
  }
  throw new Error("Expected an error to be thrown.");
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

async function seededAuditCount(code: "STC" | "TCN"): Promise<number> {
  return prisma.auditEvent.count({ where: { tenant: { code } } });
}
function trackJobRuns(summary: { jobs: Array<{ jobRunId: string }> }): void {
  for (const job of summary.jobs) createdJobRunIds.add(job.jobRunId);
}

beforeAll(async () => {
  seededAuditBaseline.STC = await seededAuditCount("STC");
  seededAuditBaseline.TCN = await seededAuditCount("TCN");
  const group = await prisma.group.create({
    data: { code: `TEST-GROUP-${runMarker}`, name: "W0.3 test group" },
  });
  groupId = group.id;
  const tenant = await prisma.tenant.create({
    data: {
      groupId: group.id,
      code: `TEST-TENANT-${runMarker}`,
      name: "W0.3 test tenant",
    },
  });
  tenantId = tenant.id;
  const otherTenant = await prisma.tenant.create({
    data: {
      groupId: group.id,
      code: `TEST-TENANT-OTHER-${runMarker}`,
      name: "W0.3 test tenant (other)",
    },
  });
  otherTenantId = otherTenant.id;
});

afterEach(async () => {
  resetConsumers();
  resetJobs();
  await prisma.eventDelivery.deleteMany({
    where: { event: { tenantId: { in: [tenantId, otherTenantId] } } },
  });
  await prisma.domainEvent.deleteMany({
    where: { tenantId: { in: [tenantId, otherTenantId] } },
  });
  await prisma.idempotencyKey.deleteMany({
    where: { tenantId: { in: [tenantId, otherTenantId] } },
  });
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
  await prisma.eventDelivery.deleteMany({
    where: { event: { tenantId: { in: [tenantId, otherTenantId] } } },
  });
  await prisma.domainEvent.deleteMany({
    where: { tenantId: { in: [tenantId, otherTenantId] } },
  });
  await prisma.idempotencyKey.deleteMany({
    where: { tenantId: { in: [tenantId, otherTenantId] } },
  });
  if (createdJobRunIds.size > 0) {
    await prisma.jobRun.deleteMany({
      where: { id: { in: [...createdJobRunIds] } },
    });
  }
  // Audit rows are append-only, so audit fixtures run in rolled-back
  // transactions; nothing should remain attached to the throwaway tenants.
  const strayAuditRows = await prisma.auditEvent.count({
    where: { tenantId: { in: [tenantId, otherTenantId] } },
  });
  if (strayAuditRows !== 0) {
    throw new Error(
      `Expected rollback-only audit fixtures, found ${strayAuditRows} persisted audit rows.`,
    );
  }
  await prisma.tenant.delete({ where: { id: otherTenantId } });
  await prisma.tenant.delete({ where: { id: tenantId } });
  await prisma.group.delete({ where: { id: groupId } });

  // Seeded tenants must never accumulate test audit events.
  const stcAfter = await seededAuditCount("STC");
  const tcnAfter = await seededAuditCount("TCN");
  if (
    stcAfter !== seededAuditBaseline.STC ||
    tcnAfter !== seededAuditBaseline.TCN
  ) {
    throw new Error(
      `Seeded audit counts changed: STC ${seededAuditBaseline.STC}->${stcAfter}, TCN ${seededAuditBaseline.TCN}->${tcnAfter}`,
    );
  }
  await prisma.$disconnect();
});

describe("idempotency", () => {
  it(
    "accepts the documented ctx-based withIdempotency signature",
    async () => {
      const key = `idem-ctx-${ulid()}`;
      const scopeKey = "POST /api/v1/leaves";
      const requestHash = hashRequest({ days: 2 });
      let calls = 0;
      const handler = async () => {
        calls += 1;
        return { status: 201, body: { leaveId: "leave-ctx-1" } };
      };
      const ctx = { tenantId, userId: "user-ctx", requestId: "req_ctx" };

      const first = await withIdempotency(
        ctx,
        scopeKey,
        key,
        requestHash,
        handler,
      );
      expect(first).toEqual({
        replayed: false,
        status: 201,
        body: { leaveId: "leave-ctx-1" },
      });
      const replay = await withIdempotency(
        ctx,
        scopeKey,
        key,
        requestHash,
        handler,
      );
      expect(replay).toEqual({
        replayed: true,
        status: 201,
        body: { leaveId: "leave-ctx-1" },
      });
      expect(calls).toBe(1);

      const conflict = await captureDomainError(
        withIdempotency(ctx, scopeKey, key, hashRequest({ days: 3 }), handler),
      );
      expect(conflict.code).toBe("IDEMPOTENCY_CONFLICT");
      expect(conflict.httpStatus).toBe(409);
    },
    DB_TEST_TIMEOUT,
  );

  it(
    "replays a stored response for the same hash and rejects a different hash",
    async () => {
      const key = `idem-${ulid()}`;
      const scopeKey = "POST /api/v1/test";
      const requestHash = hashRequest({ amount: 100, note: "a" });
      let calls = 0;
      const handler = async () => {
        calls += 1;
        return { status: 201, body: { id: "entity-1", ok: true } };
      };

      const first = await withIdempotency(
        prisma,
        { tenantId, scopeKey, key, requestHash },
        handler,
      );
      expect(first).toEqual({
        replayed: false,
        status: 201,
        body: { id: "entity-1", ok: true },
      });
      expect(calls).toBe(1);

      const row = await prisma.idempotencyKey.findUniqueOrThrow({
        where: { tenantId_scopeKey_key: { tenantId, scopeKey, key } },
      });
      expect(row.requestHash).toBe(requestHash);
      expect(row.responseStatus).toBe(201);
      expect(row.responseBody).toEqual({ id: "entity-1", ok: true });
      const ttlMs = row.expiresAt.getTime() - row.createdAt.getTime();
      expect(ttlMs).toBeGreaterThan(23.9 * 60 * 60 * 1000);
      expect(ttlMs).toBeLessThanOrEqual(24 * 60 * 60 * 1000 + 5_000);

      const replay = await withIdempotency(
        prisma,
        { tenantId, scopeKey, key, requestHash },
        handler,
      );
      expect(replay).toEqual({
        replayed: true,
        status: 201,
        body: { id: "entity-1", ok: true },
      });
      expect(calls).toBe(1);

      const conflict = await captureDomainError(
        withIdempotency(
          prisma,
          {
            tenantId,
            scopeKey,
            key,
            requestHash: hashRequest({ amount: 999 }),
          },
          handler,
        ),
      );
      expect(conflict.code).toBe("IDEMPOTENCY_CONFLICT");
      expect(conflict.httpStatus).toBe(409);
      expect(calls).toBe(1);
    },
    DB_TEST_TIMEOUT,
  );

  it(
    "runs the handler in a transaction and rolls back state when it fails",
    async () => {
      const key = `idem-fail-${ulid()}`;
      const scopeKey = "test.rollback";
      const tenantBefore = await prisma.tenant.findUniqueOrThrow({
        where: { id: tenantId },
      });

      await expect(
        withIdempotency(
          prisma,
          { tenantId, scopeKey, key, requestHash: hashRequest({ x: 1 }) },
          async (tx) => {
            await tx.tenant.update({
              where: { id: tenantId },
              data: { name: "changed-in-tx" },
            });
            throw new Error("boom");
          },
        ),
      ).rejects.toThrow("boom");

      const row = await prisma.idempotencyKey.findUnique({
        where: { tenantId_scopeKey_key: { tenantId, scopeKey, key } },
      });
      expect(row).toBeNull();
      const tenantAfter = await prisma.tenant.findUniqueOrThrow({
        where: { id: tenantId },
      });
      expect(tenantAfter.name).toBe(tenantBefore.name);
    },
    DB_TEST_TIMEOUT,
  );

  it(
    "handles a concurrent unique violation by replaying the winner",
    async () => {
      const key = `idem-race-${ulid()}`;
      const scopeKey = "test.race";
      const requestHash = hashRequest({ race: true });
      let calls = 0;
      const handler = async () => {
        calls += 1;
        await new Promise((resolve) => setTimeout(resolve, 150));
        return { status: 201, body: { winner: true } };
      };

      const [first, second] = await Promise.all([
        withIdempotency(
          prisma,
          { tenantId, scopeKey, key, requestHash },
          handler,
        ),
        withIdempotency(
          prisma,
          { tenantId, scopeKey, key, requestHash },
          handler,
        ),
      ]);
      const results = [first, second];
      expect(results.filter((result) => !result.replayed)).toHaveLength(1);
      expect(results.filter((result) => result.replayed)).toHaveLength(1);
      expect(calls).toBeGreaterThanOrEqual(1);
      const rows = await prisma.idempotencyKey.findMany({
        where: { tenantId, scopeKey, key },
      });
      expect(rows).toHaveLength(1);
    },
    DB_TEST_TIMEOUT,
  );

  it(
    "returns IDEMPOTENCY_CONFLICT when a concurrent caller uses a different hash",
    async () => {
      const key = `idem-race-conflict-${ulid()}`;
      const scopeKey = "test.race.conflict";
      const hashA = hashRequest({ variant: "a" });
      const hashB = hashRequest({ variant: "b" });
      const slowHandler = async () => {
        await new Promise((resolve) => setTimeout(resolve, 150));
        return { status: 201, body: { variant: "a" } };
      };

      const outcomes = await Promise.allSettled([
        withIdempotency(
          prisma,
          { tenantId, scopeKey, key, requestHash: hashA },
          slowHandler,
        ),
        withIdempotency(
          prisma,
          { tenantId, scopeKey, key, requestHash: hashB },
          slowHandler,
        ),
      ]);
      const rejected = outcomes.find(
        (outcome) => outcome.status === "rejected",
      );
      expect(rejected).toBeDefined();
      if (rejected && rejected.status === "rejected") {
        expect(rejected.reason).toBeInstanceOf(DomainError);
        expect(rejected.reason.code).toBe("IDEMPOTENCY_CONFLICT");
      }
      const fulfilled = outcomes.find(
        (outcome) => outcome.status === "fulfilled",
      );
      expect(fulfilled).toBeDefined();
      const rows = await prisma.idempotencyKey.findMany({
        where: { tenantId, scopeKey, key },
      });
      expect(rows).toHaveLength(1);
    },
    DB_TEST_TIMEOUT,
  );
  it(
    "treats an expired key as fresh and cleanup deletes expired keys",
    async () => {
      const key = `idem-expired-${ulid()}`;
      const scopeKey = "test.expiry";
      const requestHash = hashRequest({ a: 1 });
      const first = await withIdempotency(
        prisma,
        { tenantId, scopeKey, key, requestHash, ttlHours: 1 },
        async () => ({ status: 200, body: { v: 1 } }),
      );
      expect(first.replayed).toBe(false);

      await prisma.idempotencyKey.update({
        where: { tenantId_scopeKey_key: { tenantId, scopeKey, key } },
        data: { expiresAt: new Date(Date.now() - 1_000) },
      });

      let calls = 0;
      const second = await withIdempotency(
        prisma,
        {
          tenantId,
          scopeKey,
          key,
          requestHash: hashRequest({ a: 2 }),
        },
        async () => {
          calls += 1;
          return { status: 200, body: { v: 2 } };
        },
      );
      expect(second).toEqual({
        replayed: false,
        status: 200,
        body: { v: 2 },
      });
      expect(calls).toBe(1);

      const expiredKey = `idem-clean-expired-${ulid()}`;
      const liveKey = `idem-clean-live-${ulid()}`;
      await prisma.idempotencyKey.create({
        data: {
          tenantId,
          scopeKey: "test.cleanup",
          key: expiredKey,
          requestHash,
          responseStatus: 200,
          responseBody: { ok: true },
          expiresAt: new Date(Date.now() - 60_000),
        },
      });
      await prisma.idempotencyKey.create({
        data: {
          tenantId,
          scopeKey: "test.cleanup",
          key: liveKey,
          requestHash,
          responseStatus: 200,
          responseBody: { ok: true },
          expiresAt: new Date(Date.now() + 60_000),
        },
      });

      const deleted = await cleanupExpiredIdempotencyKeys();
      expect(deleted).toBeGreaterThanOrEqual(1);
      expect(
        await prisma.idempotencyKey.findUnique({
          where: {
            tenantId_scopeKey_key: {
              tenantId,
              scopeKey: "test.cleanup",
              key: expiredKey,
            },
          },
        }),
      ).toBeNull();
      expect(
        await prisma.idempotencyKey.findUnique({
          where: {
            tenantId_scopeKey_key: {
              tenantId,
              scopeKey: "test.cleanup",
              key: liveKey,
            },
          },
        }),
      ).not.toBeNull();
    },
    DB_TEST_TIMEOUT,
  );
});

describe("audit", () => {
  it(
    "writeAudit accepts the documented ctx-based input",
    async () => {
      const entityId = `audit-ctx-${ulid()}`;
      await withRollback(async (tx) => {
        const row = await writeAudit(tx, {
          ctx: {
            tenantId,
            userId: "ctx-actor",
            companyIds: [],
            permissions: new Set(["hris.audit.read"]),
            impersonation: null,
            requestId: "req_ctx_audit",
            scopes: [
              {
                scopeType: "COMPANY",
                companyId: null,
                orgUnitId: null,
                effectiveFrom: new Date("2026-01-01T00:00:00.000Z"),
                effectiveTo: null,
              },
            ],
          },
          action: "CONFIG_UPDATED",
          entityType: "config",
          entityId,
          before: { key: "old", value: 1 },
          after: { key: "new", value: 2 },
          reason: "ctx shape",
          sensitive: true,
        });
        const stored = await tx.auditEvent.findUniqueOrThrow({
          where: { id: row.id },
        });
        expect(stored.tenantId).toBe(tenantId);
        expect(stored.actorUserId).toBe("ctx-actor");
        expect(stored.requestId).toBe("req_ctx_audit");
        expect(Array.isArray(stored.actorScope)).toBe(true);
        expect(stored.action).toBe("CONFIG_UPDATED");
        expect(stored.sensitive).toBe(true);
      });
    },
    DB_TEST_TIMEOUT,
  );

  it(
    "writeAudit redacts sensitive fields in before/after snapshots",
    async () => {
      const entityId = `audit-${ulid()}`;
      await withRollback(async (tx) => {
        const row = await writeAudit(tx, {
          tenantId,
          actorUserId: "actor-1",
          actorScope: { scopeType: "TENANT" },
          action: "EMPLOYEE_UPDATED",
          entityType: "employee",
          entityId,
          before: {
            fullName: "Before",
            legalName: "Before Legal",
            phone: "08123456789",
            personalEmail: "before@example.com",
            totalGross: 45000000,
            totalNet: 40000000,
            overallRating: "4.5",
            calibratedRating: "5",
            weightedScore: "4.4",
            comments: "reviewer comment",
            offeredSalary: 25000000,
            nik: "3171000000000001",
            npwp: "123",
            nested: {
              bpjsKesehatanNo: "bpjs-k",
              bpjsTkNo: "bpjs-tk",
              bankAccountNumber: "1234567890",
              bankAccountHolder: "Holder",
              bankName: "BCA",
              baseSalary: 10,
              salary: 20,
              gross: 30,
              net: 40,
              allowances: [{ type: "transport" }],
              deductions: [{ type: "tax" }],
              safe: "keep",
            },
            list: [
              {
                bpjsKesehatanNo: "nested",
                note: "ok",
              },
            ],
          },
          after: { fullName: "After", bank_account_number: "888" },
          reason: "test redaction",
          requestId: "req_audit_1",
          ip: "127.0.0.1",
          userAgent: "vitest",
          sensitive: true,
        });

        const stored = await tx.auditEvent.findUniqueOrThrow({
          where: { id: row.id },
        });
        expect(stored.action).toBe("EMPLOYEE_UPDATED");
        expect(stored.sensitive).toBe(true);
        expect(stored.requestId).toBe("req_audit_1");
        expect(stored.before).toMatchObject({
          fullName: "[REDACTED]",
          legalName: "[REDACTED]",
          phone: "[REDACTED]",
          personalEmail: "[REDACTED]",
          totalGross: "[REDACTED]",
          totalNet: "[REDACTED]",
          overallRating: "[REDACTED]",
          calibratedRating: "[REDACTED]",
          weightedScore: "[REDACTED]",
          comments: "[REDACTED]",
          offeredSalary: "[REDACTED]",
          nik: "[REDACTED]",
          npwp: "[REDACTED]",
          nested: {
            bpjsKesehatanNo: "[REDACTED]",
            bpjsTkNo: "[REDACTED]",
            bankAccountNumber: "[REDACTED]",
            bankAccountHolder: "[REDACTED]",
            bankName: "[REDACTED]",
            baseSalary: "[REDACTED]",
            salary: "[REDACTED]",
            gross: "[REDACTED]",
            net: "[REDACTED]",
            allowances: "[REDACTED]",
            deductions: "[REDACTED]",
            safe: "keep",
          },
          list: [{ bpjsKesehatanNo: "[REDACTED]", note: "ok" }],
        });
        expect(stored.after).toMatchObject({
          fullName: "[REDACTED]",
          bank_account_number: "[REDACTED]",
        });

        const filtered = await listAuditEvents(
          { tenantId, permissions: new Set(["hris.audit.read"]) },
          { actorUserId: "actor-1", action: "EMPLOYEE_UPDATED", entityId },
          tx,
        );
        expect(filtered.data.map((event) => event.id)).toEqual([row.id]);
      });
    },
    DB_TEST_TIMEOUT,
  );

  it(
    "writeAudit rejects actions that are not SCREAMING_SNAKE_CASE",
    async () => {
      const error = await captureDomainError(
        withRollback((tx) =>
          writeAudit(tx, {
            tenantId,
            action: "employee_updated",
            entityType: "employee",
            entityId: `audit-bad-action-${ulid()}`,
          }),
        ),
      );
      expect(error.code).toBe("VALIDATION_FAILED");
      expect(error.fields).toEqual({
        action: "must_be_screaming_snake_case",
      });
    },
    DB_TEST_TIMEOUT,
  );

  it(
    "audit_events trigger rejects UPDATE and DELETE",
    async () => {
      const triggers = await prisma.$queryRaw<
        Array<{ trigger_name: string }>
      >`SELECT DISTINCT trigger_name
        FROM information_schema.triggers
        WHERE event_object_table = 'audit_events'
          AND trigger_name = 'audit_events_no_update_delete'`;
      expect(triggers).toHaveLength(1);

      const updateEntityId = `audit-trigger-update-${ulid()}`;
      const updateError = await captureError(
        prisma.$transaction(async (tx) => {
          const row = await writeAudit(tx, {
            tenantId,
            action: "CONFIG_UPDATED",
            entityType: "config",
            entityId: updateEntityId,
            after: { safe: 1 },
          });
          await tx.auditEvent.update({
            where: { id: row.id },
            data: { reason: "tamper" },
          });
        }),
      );
      expect(String(updateError)).toMatch(/append-only/i);

      const deleteEntityId = `audit-trigger-delete-${ulid()}`;
      const deleteError = await captureError(
        prisma.$transaction(async (tx) => {
          const row = await writeAudit(tx, {
            tenantId,
            action: "CONFIG_UPDATED",
            entityType: "config",
            entityId: deleteEntityId,
            after: { safe: 1 },
          });
          await tx.auditEvent.delete({ where: { id: row.id } });
        }),
      );
      expect(String(deleteError)).toMatch(/append-only/i);

      const persisted = await prisma.auditEvent.count({
        where: { entityId: { in: [updateEntityId, deleteEntityId] } },
      });
      expect(persisted).toBe(0);
    },
    DB_TEST_TIMEOUT,
  );

  it(
    "listAuditEvents requires permission, is tenant scoped and paginates by cursor",
    async () => {
      const entityId = `audit-list-${ulid()}`;
      const base = new Date("2026-01-01T00:00:00.000Z").getTime();
      await withRollback(async (tx) => {
        for (let index = 0; index < 5; index += 1) {
          await tx.auditEvent.create({
            data: {
              tenantId,
              action: "CONFIG_UPDATED",
              entityType: "test_entity",
              entityId,
              occurredAt: new Date(base + index * 60_000),
              reason: `row-${index}`,
            },
          });
        }
        const otherTenantRow = await tx.auditEvent.create({
          data: {
            tenantId: otherTenantId,
            action: "CONFIG_UPDATED",
            entityType: "test_entity",
            entityId,
            occurredAt: new Date(base + 999_999),
            reason: "other-tenant",
          },
        });

        const forbidden = await captureDomainError(
          listAuditEvents(
            { tenantId, permissions: new Set<string>() },
            { entityId },
            tx,
          ),
        );
        expect(forbidden.code).toBe("FORBIDDEN_SCOPE");
        expect(forbidden.httpStatus).toBe(403);

        const actor = {
          tenantId,
          permissions: new Set(["hris.audit.read"]),
        };
        const page1 = await listAuditEvents(
          actor,
          { entityType: "test_entity", entityId, limit: 2 },
          tx,
        );
        expect(page1.data.map((event) => event.reason)).toEqual([
          "row-4",
          "row-3",
        ]);
        expect(page1.nextCursor).toBe(page1.data[1].id);

        const page2 = await listAuditEvents(
          actor,
          {
            entityType: "test_entity",
            entityId,
            limit: 2,
            cursor: page1.nextCursor ?? undefined,
          },
          tx,
        );
        expect(page2.data.map((event) => event.reason)).toEqual([
          "row-2",
          "row-1",
        ]);
        expect(page2.nextCursor).toBe(page2.data[1].id);

        const page3 = await listAuditEvents(
          actor,
          {
            entityType: "test_entity",
            entityId,
            limit: 2,
            cursor: page2.nextCursor ?? undefined,
          },
          tx,
        );
        expect(page3.data.map((event) => event.reason)).toEqual(["row-0"]);
        expect(page3.nextCursor).toBeNull();

        const filtered = await listAuditEvents(
          actor,
          {
            entityId,
            from: new Date(base + 60_000),
            to: new Date(base + 180_000),
          },
          tx,
        );
        expect(filtered.data.map((event) => event.reason)).toEqual([
          "row-3",
          "row-2",
          "row-1",
        ]);

        const crossTenantCursor = await captureDomainError(
          listAuditEvents(actor, { cursor: otherTenantRow.id }, tx),
        );
        expect(crossTenantCursor.code).toBe("VALIDATION_FAILED");
        expect(crossTenantCursor.fields).toEqual({ cursor: "invalid_cursor" });
      });
    },
    DB_TEST_TIMEOUT,
  );
});
describe("outbox and dispatcher", () => {
  it(
    "enqueueEvent always uses the catalogue producer and rejects overrides",
    async () => {
      const eventId = await enqueueEvent(prisma, {
        tenantId,
        eventType: "leave.approved",
        aggregateType: "leave_request",
        aggregateId: "leave-producer-check",
        payload: { producer: "spoofed-producer", leaveRequestId: "leave-1" },
      });
      const row = await prisma.domainEvent.findUniqueOrThrow({
        where: { id: eventId },
      });
      expect(row.payload).toMatchObject({
        producer: "attendance/leave",
        tenantId,
        entityId: "leave-producer-check",
        leaveRequestId: "leave-1",
      });
    },
    DB_TEST_TIMEOUT,
  );

  it(
    "enqueueEvent stores a PENDING event with the base payload envelope",
    async () => {
      const occurredAt = new Date("2026-02-01T10:00:00.000Z");
      const eventId = await enqueueEvent(prisma, {
        tenantId,
        eventType: "employee.created",
        aggregateType: "employee",
        aggregateId: "emp-1",
        payload: {
          employeeId: "emp-1",
          safe: "ok",
          producer: "spoofed-producer",
        },
        correlationId: "corr-1",
        occurredAt,
      });
      expect(eventId).toMatch(/^[0-9A-HJKMNP-TV-Z]{26}$/);

      const row = await prisma.domainEvent.findUniqueOrThrow({
        where: { id: eventId },
      });
      expect(row.status).toBe("PENDING");
      expect(row.eventType).toBe("employee.created");
      expect(row.schemaVersion).toBe(1);
      expect(row.occurredAt.toISOString()).toBe(occurredAt.toISOString());
      expect(row.payload).toMatchObject({
        eventId,
        occurredAt: occurredAt.toISOString(),
        producer: "people",
        tenantId,
        entityId: "emp-1",
        schemaVersion: 1,
        correlationId: "corr-1",
        employeeId: "emp-1",
        safe: "ok",
      });

      const invalid = await captureDomainError(
        enqueueEvent(prisma, {
          tenantId,
          eventType: "not.an.event" as EventType,
          aggregateType: "employee",
          aggregateId: "emp-1",
          payload: {},
        }),
      );
      expect(invalid.code).toBe("VALIDATION_FAILED");
      expect(invalid.fields).toEqual({ eventType: "unknown_event_type" });
    },
    DB_TEST_TIMEOUT,
  );

  it(
    "dispatchEvents delivers once per consumer and dedupes DONE deliveries",
    async () => {
      const seen: string[] = [];
      registerConsumer("employee.created", "c1", (event) => {
        seen.push(`c1:${event.id}`);
      });
      registerConsumer("employee.created", "c2", (event) => {
        seen.push(`c2:${event.id}`);
      });
      const occurredAt = new Date(Date.now() - 60_000);
      const eventId = await enqueueEvent(prisma, {
        tenantId,
        eventType: "employee.created",
        aggregateType: "employee",
        aggregateId: "emp-2",
        payload: { ok: true },
        occurredAt,
      });
      const now = new Date();

      const stats = await dispatchEvents(now);
      expect(stats).toEqual({ processed: 1, delivered: 4, failed: 0 });
      expect(seen.sort()).toEqual([`c1:${eventId}`, `c2:${eventId}`]);

      let event = await prisma.domainEvent.findUniqueOrThrow({
        where: { id: eventId },
        include: { deliveries: true },
      });
      expect(event.status).toBe("DONE");
      expect(event.processedAt?.getTime()).toBe(now.getTime());
      expect(event.deliveries).toHaveLength(4);
      expect(
        event.deliveries.some(
          (delivery) =>
            delivery.consumer === "onboarding" && delivery.status === "DONE",
        ),
      ).toBe(true);
      expect(
        event.deliveries.some(
          (delivery) =>
            delivery.consumer === "identity" && delivery.status === "DONE",
        ),
      ).toBe(true);
      expect(
        event.deliveries.every((delivery) => delivery.status === "DONE"),
      ).toBe(true);

      const secondPass = await dispatchEvents(new Date(now.getTime() + 60_000));
      expect(secondPass).toEqual({ processed: 0, delivered: 0, failed: 0 });

      await prisma.domainEvent.update({
        where: { id: eventId },
        data: {
          status: "PENDING",
          availableAt: new Date(now.getTime() - 1_000),
          processedAt: null,
        },
      });
      const thirdPass = await dispatchEvents(now);
      expect(thirdPass).toEqual({ processed: 1, delivered: 0, failed: 0 });
      expect(seen).toHaveLength(2);
      event = await prisma.domainEvent.findUniqueOrThrow({
        where: { id: eventId },
        include: { deliveries: true },
      });
      expect(event.status).toBe("DONE");
    },
    DB_TEST_TIMEOUT,
  );
  it(
    "dispatchEvents backs off failed deliveries and retries later",
    async () => {
      let attempts = 0;
      let shouldFail = true;
      registerConsumer("leave.approved", "flaky", () => {
        attempts += 1;
        if (shouldFail) throw new Error("transient failure");
      });
      const occurredAt = new Date("2026-03-01T00:00:00.000Z");
      const eventId = await enqueueEvent(prisma, {
        tenantId,
        eventType: "leave.approved",
        aggregateType: "leave_request",
        aggregateId: "leave-1",
        payload: { ok: true },
        occurredAt,
      });
      const firstDispatchAt = new Date(occurredAt.getTime() + 60_000);

      const stats = await dispatchEvents(firstDispatchAt);
      expect(stats).toEqual({ processed: 1, delivered: 0, failed: 1 });

      let event = await prisma.domainEvent.findUniqueOrThrow({
        where: { id: eventId },
        include: { deliveries: true },
      });
      expect(event.status).toBe("PENDING");
      expect(event.attempts).toBe(1);
      expect(event.lastError).toContain("transient failure");
      const expectedAvailableAt = new Date(
        firstDispatchAt.getTime() + 2 ** 1 * 30_000,
      );
      expect(event.availableAt.getTime()).toBe(expectedAvailableAt.getTime());
      expect(event.deliveries).toHaveLength(1);
      expect(event.deliveries[0].status).toBe("FAILED");
      expect(event.deliveries[0].lastError).toContain("transient failure");

      expect(await dispatchEvents(firstDispatchAt)).toEqual({
        processed: 0,
        delivered: 0,
        failed: 0,
      });
      expect(
        await dispatchEvents(new Date(expectedAvailableAt.getTime() - 1)),
      ).toEqual({ processed: 0, delivered: 0, failed: 0 });

      shouldFail = false;
      const retryStats = await dispatchEvents(expectedAvailableAt);
      expect(retryStats).toEqual({ processed: 1, delivered: 1, failed: 0 });
      event = await prisma.domainEvent.findUniqueOrThrow({
        where: { id: eventId },
        include: { deliveries: true },
      });
      expect(event.status).toBe("DONE");
      expect(event.attempts).toBe(1);
      expect(event.lastError).toBeNull();
      expect(event.deliveries[0].status).toBe("DONE");
      expect(attempts).toBe(2);
    },
    DB_TEST_TIMEOUT,
  );

  it(
    "dispatchEvents marks an event FAILED after 5 failed attempts",
    async () => {
      let calls = 0;
      registerConsumer("payroll.finalized", "always-fails", () => {
        calls += 1;
        throw new Error("boom");
      });
      const occurredAt = new Date("2026-04-01T00:00:00.000Z");
      const eventId = await enqueueEvent(prisma, {
        tenantId,
        eventType: "payroll.finalized",
        aggregateType: "payroll_run",
        aggregateId: "run-1",
        payload: {},
        occurredAt,
      });
      let current = new Date(occurredAt.getTime() + 1_000);

      for (let attempt = 1; attempt <= 5; attempt += 1) {
        const stats = await dispatchEvents(current);
        expect(stats.processed).toBe(1);
        expect(stats.failed).toBe(1);
        const event = await prisma.domainEvent.findUniqueOrThrow({
          where: { id: eventId },
        });
        expect(event.attempts).toBe(attempt);
        if (attempt < 5) {
          expect(event.status).toBe("PENDING");
          const expected = new Date(current.getTime() + 2 ** attempt * 30_000);
          expect(event.availableAt.getTime()).toBe(expected.getTime());
          current = event.availableAt;
        } else {
          expect(event.status).toBe("FAILED");
          expect(event.processedAt).not.toBeNull();
        }
      }
      expect(calls).toBe(5);
      expect(
        await dispatchEvents(new Date("2030-01-01T00:00:00.000Z")),
      ).toEqual({ processed: 0, delivered: 0, failed: 0 });
    },
    DB_TEST_TIMEOUT,
  );

  it(
    "isolates handler failures and retries only the unfinished consumer",
    async () => {
      let goodCalls = 0;
      let badCalls = 0;
      let failBad = true;
      registerConsumer("employee.terminated", "good", () => {
        goodCalls += 1;
      });
      registerConsumer("employee.terminated", "bad", () => {
        badCalls += 1;
        if (failBad) throw new Error("bad consumer");
      });
      const occurredAt = new Date("2026-05-01T00:00:00.000Z");
      const eventId = await enqueueEvent(prisma, {
        tenantId,
        eventType: "employee.terminated",
        aggregateType: "employee",
        aggregateId: "emp-9",
        payload: {},
        occurredAt,
      });
      const firstDispatchAt = new Date(occurredAt.getTime() + 1_000);

      const stats = await dispatchEvents(firstDispatchAt);
      expect(stats).toEqual({ processed: 1, delivered: 2, failed: 1 });
      expect(goodCalls).toBe(1);
      expect(badCalls).toBe(1);

      let event = await prisma.domainEvent.findUniqueOrThrow({
        where: { id: eventId },
        include: { deliveries: true },
      });
      expect(event.status).toBe("PENDING");
      expect(
        event.deliveries.find((delivery) => delivery.consumer === "good")
          ?.status,
      ).toBe("DONE");
      expect(
        event.deliveries.find((delivery) => delivery.consumer === "bad")
          ?.status,
      ).toBe("FAILED");

      failBad = false;
      const retryStats = await dispatchEvents(event.availableAt);
      expect(retryStats).toEqual({ processed: 1, delivered: 1, failed: 0 });
      expect(goodCalls).toBe(1);
      expect(badCalls).toBe(2);

      event = await prisma.domainEvent.findUniqueOrThrow({
        where: { id: eventId },
        include: { deliveries: true },
      });
      expect(event.status).toBe("DONE");
      expect(
        event.deliveries.every((delivery) => delivery.status === "DONE"),
      ).toBe(true);
    },
    DB_TEST_TIMEOUT,
  );

  it(
    "marks events with no registered consumers DONE",
    async () => {
      const occurredAt = new Date("2026-06-01T00:00:00.000Z");
      const eventId = await enqueueEvent(prisma, {
        tenantId,
        eventType: "competency.gap.generated",
        aggregateType: "competency_gap",
        aggregateId: "gap-1",
        payload: {},
        occurredAt,
      });
      const stats = await dispatchEvents(
        new Date(occurredAt.getTime() + 1_000),
      );
      expect(stats).toEqual({ processed: 1, delivered: 0, failed: 0 });
      const event = await prisma.domainEvent.findUniqueOrThrow({
        where: { id: eventId },
      });
      expect(event.status).toBe("DONE");

      // registerConsumer on the registry stays isolated per event type
      expect(getConsumersForEvent("competency.gap.generated")).toEqual([]);
    },
    DB_TEST_TIMEOUT,
  );

  it(
    "processes due events in occurredAt order",
    async () => {
      const order: string[] = [];
      registerConsumer("identity.access.changed", "order", (event) => {
        order.push(event.aggregateId);
      });
      const base = new Date("2026-06-15T00:00:00.000Z");
      await enqueueEvent(prisma, {
        tenantId,
        eventType: "identity.access.changed",
        aggregateType: "user",
        aggregateId: "second",
        payload: {},
        occurredAt: new Date(base.getTime() + 60_000),
      });
      await enqueueEvent(prisma, {
        tenantId,
        eventType: "identity.access.changed",
        aggregateType: "user",
        aggregateId: "first",
        payload: {},
        occurredAt: base,
      });
      const stats = await dispatchEvents(new Date(base.getTime() + 120_000));
      expect(stats).toEqual({ processed: 2, delivered: 2, failed: 0 });
      expect(order).toEqual(["first", "second"]);
    },
    DB_TEST_TIMEOUT,
  );
  it(
    "drains at most 50 due events per dispatch in occurredAt order",
    async () => {
      const order: string[] = [];
      registerConsumer("identity.access.changed", "batch-order", (event) => {
        order.push(event.aggregateId);
      });
      const base = new Date("2026-06-20T00:00:00.000Z").getTime();
      for (let index = 0; index < 52; index += 1) {
        await enqueueEvent(prisma, {
          tenantId,
          eventType: "identity.access.changed",
          aggregateType: "user",
          aggregateId: `batch-${index}`,
          payload: { index },
          occurredAt: new Date(base + index * 1_000),
        });
      }
      const now = new Date(base + 1_000_000);
      const firstBatch = await dispatchEvents(now);
      expect(firstBatch).toEqual({ processed: 50, delivered: 50, failed: 0 });
      expect(order).toHaveLength(50);
      expect(order[0]).toBe("batch-0");
      expect(order[49]).toBe("batch-49");
      expect(
        await prisma.domainEvent.count({
          where: { tenantId, status: "PENDING" },
        }),
      ).toBe(2);

      const secondBatch = await dispatchEvents(now);
      expect(secondBatch).toEqual({ processed: 2, delivered: 2, failed: 0 });
      expect(order).toHaveLength(52);
      expect(order[50]).toBe("batch-50");
      expect(order[51]).toBe("batch-51");
      expect(
        await prisma.domainEvent.count({
          where: { tenantId, status: "DONE" },
        }),
      ).toBe(52);
    },
    DB_TEST_TIMEOUT,
  );
});
describe("jobs and internal route", () => {
  it(
    "resetJobs restores the built-in job registry",
    async () => {
      const custom = `test.job.reset.${ulid()}`;
      registerJob(custom, () => ({ ok: true }));
      expect(getRegisteredJobNames()).toEqual(
        expect.arrayContaining([
          "outbox.dispatch",
          "idempotency.cleanup",
          custom,
        ]),
      );
      resetJobs();
      const names = getRegisteredJobNames();
      expect(names).toEqual(
        expect.arrayContaining(["outbox.dispatch", "idempotency.cleanup"]),
      );
      expect(names).not.toContain(custom);
    },
    DB_TEST_TIMEOUT,
  );
  it("job runner route only exports POST and is force-dynamic", () => {
    expect(typeof jobsRoute.POST).toBe("function");
    expect((jobsRoute as Record<string, unknown>).GET).toBeUndefined();
    expect(jobsRoute.dynamic).toBe("force-dynamic");
  });
  it(
    "runDueJobs executes registered jobs and records JobRun rows",
    async () => {
      const jobName = `test.job.${ulid()}`;
      registerJob(jobName, async (now) => ({
        ranAt: now.toISOString(),
        count: 3,
      }));
      stubJobsExcept([jobName]);

      const now = new Date("2026-07-01T00:00:00.000Z");
      const summary = await runDueJobs(now);
      trackJobRuns(summary);

      expect(summary.failed).toBe(0);
      expect(summary.jobs.map((job) => job.jobType)).toEqual(
        expect.arrayContaining([
          "outbox.dispatch",
          "idempotency.cleanup",
          jobName,
        ]),
      );
      const jobSummary = summary.jobs.find((job) => job.jobType === jobName);
      expect(jobSummary).toMatchObject({ status: "SUCCESS", error: null });
      expect(jobSummary?.stats).toEqual({
        ranAt: now.toISOString(),
        count: 3,
      });

      const row = await prisma.jobRun.findUniqueOrThrow({
        where: { id: jobSummary?.jobRunId ?? "" },
      });
      expect(row.jobType).toBe(jobName);
      expect(row.status).toBe("SUCCESS");
      expect(row.stats).toEqual({ ranAt: now.toISOString(), count: 3 });
      expect(row.error).toBeNull();
      expect(row.startedAt).toBeInstanceOf(Date);
      expect(row.finishedAt).toBeInstanceOf(Date);
      expect(row.finishedAt?.getTime()).toBeGreaterThanOrEqual(
        row.startedAt.getTime(),
      );
    },
    DB_TEST_TIMEOUT,
  );

  it(
    "runDueJobs isolates job failures and records FAILED JobRun rows",
    async () => {
      const failName = `test.job.fail.${ulid()}`;
      const okName = `test.job.ok.${ulid()}`;
      registerJob(failName, () => {
        throw new Error("job exploded");
      });
      registerJob(okName, () => ({ ok: true }));
      stubJobsExcept([failName, okName]);

      const summary = await runDueJobs(new Date());
      trackJobRuns(summary);
      expect(summary.failed).toBeGreaterThanOrEqual(1);

      const failedSummary = summary.jobs.find(
        (job) => job.jobType === failName,
      );
      expect(failedSummary?.status).toBe("FAILED");
      expect(failedSummary?.error).toBe("job exploded");
      expect(summary.jobs.find((job) => job.jobType === okName)?.status).toBe(
        "SUCCESS",
      );
      expect(
        summary.jobs.find((job) => job.jobType === "outbox.dispatch")?.status,
      ).toBe("SUCCESS");

      const failedRow = await prisma.jobRun.findUniqueOrThrow({
        where: { id: failedSummary?.jobRunId ?? "" },
      });
      expect(failedRow.status).toBe("FAILED");
      expect(failedRow.error).toBe("job exploded");
      expect(failedRow.finishedAt).not.toBeNull();
    },
    DB_TEST_TIMEOUT,
  );

  it(
    "built-in outbox.dispatch job drains pending events",
    async () => {
      registerConsumer("identity.access.changed", "job-consumer", () => {});
      const occurredAt = new Date("2026-08-01T00:00:00.000Z");
      const eventId = await enqueueEvent(prisma, {
        tenantId,
        eventType: "identity.access.changed",
        aggregateType: "user",
        aggregateId: "user-1",
        payload: {},
        occurredAt,
      });
      stubJobsExcept(["outbox.dispatch"]);
      const summary = await runDueJobs(new Date(occurredAt.getTime() + 1_000));
      trackJobRuns(summary);

      const outboxJob = summary.jobs.find(
        (job) => job.jobType === "outbox.dispatch",
      );
      expect(outboxJob?.status).toBe("SUCCESS");
      expect(outboxJob?.stats).toEqual({
        processed: 1,
        delivered: 1,
        failed: 0,
      });
      const event = await prisma.domainEvent.findUniqueOrThrow({
        where: { id: eventId },
      });
      expect(event.status).toBe("DONE");
    },
    DB_TEST_TIMEOUT,
  );

  it(
    "job runner route fails closed without a matching token",
    async () => {
      const previous = process.env.INTERNAL_JOB_TOKEN;
      try {
        delete process.env.INTERNAL_JOB_TOKEN;
        const disabled = await jobsRoute.POST(
          new Request("http://localhost/api/internal/jobs/run", {
            method: "POST",
          }),
        );
        expect([401, 403]).toContain(disabled.status);
        expect(disabled.headers.get("x-request-id")).toBeTruthy();
        const disabledBody = (await disabled.json()) as {
          error: { code: string; requestId: string };
        };
        expect(["FORBIDDEN_SCOPE", "UNAUTHORIZED"]).toContain(
          disabledBody.error.code,
        );

        process.env.INTERNAL_JOB_TOKEN = `token-${ulid()}`;
        const unauthorized = await jobsRoute.POST(
          new Request("http://localhost/api/internal/jobs/run", {
            method: "POST",
            headers: {
              "x-internal-job-token": "wrong-token",
              "x-request-id": "req_route_test",
            },
          }),
        );
        expect(unauthorized.status).toBe(401);
        expect(unauthorized.headers.get("x-request-id")).toBe("req_route_test");
        const body = (await unauthorized.json()) as {
          error: {
            code: string;
            message: string;
            requestId: string;
          };
        };
        expect(body).toEqual({
          error: {
            code: "UNAUTHORIZED",
            message: expect.any(String),
            requestId: "req_route_test",
          },
        });
      } finally {
        if (previous === undefined) {
          delete process.env.INTERNAL_JOB_TOKEN;
        } else {
          process.env.INTERNAL_JOB_TOKEN = previous;
        }
      }
    },
    DB_TEST_TIMEOUT,
  );

  it(
    "job runner route runs jobs when the token matches",
    async () => {
      const previous = process.env.INTERNAL_JOB_TOKEN;
      const token = `token-${ulid()}`;
      const idempotencyKey = `internal-route-${runMarker}`;
      process.env.INTERNAL_JOB_TOKEN = token;
      try {
        const response = await jobsRoute.POST(
          new Request("http://localhost/api/internal/jobs/run", {
            method: "POST",
            headers: {
              "x-internal-job-token": token,
              "x-request-id": "req_route_ok",
              "idempotency-key": idempotencyKey,
            },
          }),
        );
        expect(response.status).toBe(200);
        expect(response.headers.get("x-request-id")).toBe("req_route_ok");
        const body = (await response.json()) as {
          jobs: Array<{ jobType: string; jobRunId: string }>;
          succeeded: number;
          failed: number;
        };
        expect(body.failed).toBe(0);
        expect(body.succeeded).toBe(body.jobs.length);
        expect(body.jobs.map((job) => job.jobType)).toEqual(
          expect.arrayContaining(["outbox.dispatch", "idempotency.cleanup"]),
        );
        trackJobRuns(body);
      } finally {
        await prisma.idempotencyKey.deleteMany({
          where: {
            scopeKey: "POST /api/internal/jobs/run",
            key: idempotencyKey,
          },
        });
        if (previous === undefined) {
          delete process.env.INTERNAL_JOB_TOKEN;
        } else {
          process.env.INTERNAL_JOB_TOKEN = previous;
        }
      }
    },
    DB_TEST_TIMEOUT,
  );
});
