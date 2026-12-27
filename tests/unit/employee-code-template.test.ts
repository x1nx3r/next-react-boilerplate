import "dotenv/config";
import { ulid } from "ulid";
import { afterAll, afterEach, beforeAll, describe, expect, it } from "vitest";
import type { Prisma } from "@/generated/prisma/client";
import type { ActorContext } from "@/lib/identity/actor-core";
import { PermissionError } from "@/lib/identity/authorize";
import {
  getActiveEmployeeCodeTemplate,
  listEmployeeCodeTemplates,
  nextEmployeeCode,
  upsertEmployeeCodeTemplate,
} from "@/lib/people/numbering";
import { getPlatformPrisma } from "@/lib/platform/db";
import { DomainError } from "@/lib/platform/errors";

process.env.DATABASE_URL ??=
  "postgresql://postgres:postgres@127.0.0.1:5432/next_boilerplate?schema=public";

const DB_TEST_TIMEOUT = 20_000;
const prisma = getPlatformPrisma();
const runMarker = ulid();
let groupId: string;
let tenantId: string;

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
      { timeout: DB_TEST_TIMEOUT },
    );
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

function makeActor(
  userId: string,
  overrides: Partial<ActorContext> = {},
): ActorContext {
  const now = new Date();
  return {
    userId,
    tenantId,
    companyIds: [],
    permissions: new Set(["hris.numbering.configure"]),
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
    requestId: "req_numbering_test",
    ...overrides,
  };
}

function jsonYear(): number {
  return Number(
    new Intl.DateTimeFormat("en-US", {
      timeZone: "UTC",
      year: "numeric",
    }).format(new Date()),
  );
}

beforeAll(async () => {
  const group = await prisma.group.create({
    data: { code: `TEST-ECT-GROUP-${runMarker}`, name: "ECT test group" },
  });
  groupId = group.id;
  const tenant = await prisma.tenant.create({
    data: {
      groupId: group.id,
      code: `TEST-ECT-TENANT-${runMarker}`,
      name: "ECT test tenant",
      defaultTimezone: "UTC",
    },
  });
  tenantId = tenant.id;
});

afterEach(async () => {
  await prisma.employeeCodeTemplate.deleteMany({ where: { tenantId } });
  await prisma.numberSequence.deleteMany({ where: { tenantId } });
});

afterAll(async () => {
  const strayAuditRows = await prisma.auditEvent.count({ where: { tenantId } });
  if (strayAuditRows !== 0) {
    throw new Error(`Expected no audit rows, found ${strayAuditRows}`);
  }
  await prisma.employeeCodeTemplate.deleteMany({ where: { tenantId } });
  await prisma.numberSequence.deleteMany({ where: { tenantId } });
  await prisma.tenant.delete({ where: { id: tenantId } });
  await prisma.group.delete({ where: { id: groupId } });
  await prisma.$disconnect();
});

describe("employee code template management", () => {
  it(
    "creates the active template, lists it and audits before/after",
    async () => {
      await withRollback(async (tx) => {
        const actor = makeActor(`admin-${ulid()}`);
        const before = await getActiveEmployeeCodeTemplate(actor, tx);
        expect(before).toBeNull();
        const created = await upsertEmployeeCodeTemplate(
          actor,
          {
            prefix: "EMP-",
            sequenceLength: 4,
            yearFlag: true,
            resetPolicy: "YEARLY",
            startSequence: 7,
          },
          tx,
        );
        expect(created.tenantId).toBe(tenantId);
        expect(created.prefix).toBe("EMP-");
        expect(created.sequenceLength).toBe(4);
        expect(created.yearFlag).toBe(true);
        expect(created.resetPolicy).toBe("YEARLY");
        expect(created.nextSequence).toBe(7);
        expect(created.active).toBe(true);
        const active = await getActiveEmployeeCodeTemplate(actor, tx);
        expect(active?.id).toBe(created.id);
        const listed = await listEmployeeCodeTemplates(actor, {}, tx);
        expect(listed.map((row) => row.id)).toEqual([created.id]);
        const audit = await tx.auditEvent.findFirstOrThrow({
          where: {
            tenantId,
            action: "EMPLOYEE_CODE_TEMPLATE_UPDATED",
            entityId: created.id,
          },
        });
        expect(audit.entityType).toBe("EmployeeCodeTemplate");
        expect(audit.before).toBeNull();
        expect((audit.after as { prefix: string }).prefix).toBe("EMP-");
      });
    },
    DB_TEST_TIMEOUT,
  );

  it(
    "updates the active row in place, preserves omitted start sequence and audits diff",
    async () => {
      await withRollback(async (tx) => {
        const actor = makeActor(`admin-${ulid()}`);
        const created = await upsertEmployeeCodeTemplate(
          actor,
          {
            prefix: "EMP-",
            sequenceLength: 5,
            yearFlag: false,
            resetPolicy: "NEVER",
            nextSequence: 12,
          },
          tx,
        );
        const updated = await upsertEmployeeCodeTemplate(
          actor,
          {
            prefix: "STF-",
            sequenceLength: 3,
            yearFlag: true,
            resetPolicy: "YEARLY",
          },
          tx,
        );
        expect(updated.id).toBe(created.id);
        expect(updated.prefix).toBe("STF-");
        expect(updated.sequenceLength).toBe(3);
        expect(updated.yearFlag).toBe(true);
        expect(updated.resetPolicy).toBe("YEARLY");
        expect(updated.nextSequence).toBe(12);
        const all = await tx.employeeCodeTemplate.findMany({
          where: { tenantId },
        });
        expect(all).toHaveLength(1);
        expect(all[0]?.active).toBe(true);
        const audits = await tx.auditEvent.findMany({
          where: {
            tenantId,
            action: "EMPLOYEE_CODE_TEMPLATE_UPDATED",
            entityId: created.id,
          },
        });
        expect(audits).toHaveLength(2);
        const updateAudit = audits.find((audit) => audit.before !== null);
        expect(updateAudit).toBeTruthy();
        expect((updateAudit?.before as { prefix: string }).prefix).toBe("EMP-");
        expect((updateAudit?.after as { prefix: string }).prefix).toBe("STF-");

        const bumped = await upsertEmployeeCodeTemplate(
          actor,
          { prefix: "STF-", startSequence: 30 },
          tx,
        );
        expect(bumped.nextSequence).toBe(30);
        const conflict = await captureDomainError(
          upsertEmployeeCodeTemplate(
            actor,
            { startSequence: 10, nextSequence: 11 },
            tx,
          ),
        );
        expect(conflict.code).toBe("VALIDATION_FAILED");
      });
    },
    DB_TEST_TIMEOUT,
  );

  it(
    "validates every template field and rejects malformed updates",
    async () => {
      await withRollback(async (tx) => {
        const actor = makeActor(`admin-${ulid()}`);
        const invalidInputs = [
          [{ sequenceLength: 4 }],
          [{ prefix: "-BAD", sequenceLength: 4 }],
          [{ prefix: "A".repeat(33), sequenceLength: 4 }],
          [{ prefix: "EMP-", sequenceLength: 0 }],
          [{ prefix: "EMP-", sequenceLength: 11 }],
          [{ prefix: "EMP-", sequenceLength: 2.5 }],
          [
            {
              prefix: "EMP-",
              sequenceLength: 4,
              startSequence: 0,
            },
          ],
          [
            {
              prefix: "EMP-",
              sequenceLength: 4,
              resetPolicy: "MONTHLY",
            },
          ],
          [
            {
              prefix: "EMP-",
              sequenceLength: 4,
              yearFlag: "yes",
            },
          ],
        ] as const;
        for (const [input] of invalidInputs) {
          const error = await captureDomainError(
            upsertEmployeeCodeTemplate(actor, input as never, tx),
          );
          expect(error.code).toBe("VALIDATION_FAILED");
          expect(error.httpStatus).toBe(422);
        }
        const count = await tx.employeeCodeTemplate.count({
          where: { tenantId },
        });
        expect(count).toBe(0);
      });
    },
    DB_TEST_TIMEOUT,
  );

  it(
    "denies callers without hris.numbering.configure and read-only impersonation",
    async () => {
      await withRollback(async (tx) => {
        const actor = makeActor(`admin-${ulid()}`);
        const unauthorized = makeActor(`user-${ulid()}`, {
          permissions: new Set(["hris.employee.read"]),
        });
        const readDenied = await capturePermissionError(
          listEmployeeCodeTemplates(unauthorized, {}, tx),
        );
        expect(readDenied.code).toBe("FORBIDDEN_SCOPE");
        expect(readDenied.httpStatus).toBe(403);
        const writeDenied = await capturePermissionError(
          upsertEmployeeCodeTemplate(
            unauthorized,
            { prefix: "EMP-", sequenceLength: 4 },
            tx,
          ),
        );
        expect(writeDenied.code).toBe("FORBIDDEN_SCOPE");
        const readOnly = makeActor(`impersonated-${ulid()}`, {
          impersonation: {
            actorUserId: `actor-${ulid()}`,
            mode: "READ_ONLY",
          },
        });
        const impersonationDenied = await captureDomainError(
          upsertEmployeeCodeTemplate(
            readOnly,
            { prefix: "EMP-", sequenceLength: 4 },
            tx,
          ),
        );
        expect(impersonationDenied.code).toBe("FORBIDDEN_SCOPE");
        expect(await getActiveEmployeeCodeTemplate(actor, tx)).toBeNull();
      });
    },
    DB_TEST_TIMEOUT,
  );

  it(
    "generates codes from the updated template and respects YEARLY reset keys",
    async () => {
      await withRollback(async (tx) => {
        const actor = makeActor(`admin-${ulid()}`);
        const year = jsonYear();
        const created = await upsertEmployeeCodeTemplate(
          actor,
          {
            prefix: "EMP-",
            sequenceLength: 4,
            yearFlag: true,
            resetPolicy: "YEARLY",
            startSequence: 3,
          },
          tx,
        );
        const first = await nextEmployeeCode(tx, tenantId);
        expect(first).toBe(`EMP-0003-${year}`);
        const rows = await tx.numberSequence.findMany({ where: { tenantId } });
        expect(rows).toHaveLength(1);
        expect(rows[0]?.key).toBe(`${created.id}:${year}`);
        expect(rows[0]?.nextValue).toBe(3);

        await tx.numberSequence.deleteMany({ where: { tenantId } });
        const updated = await upsertEmployeeCodeTemplate(
          actor,
          {
            prefix: "STF-",
            sequenceLength: 2,
            yearFlag: false,
            resetPolicy: "NEVER",
            nextSequence: 9,
          },
          tx,
        );
        expect(updated.id).toBe(created.id);
        const never = await nextEmployeeCode(tx, tenantId);
        expect(never).toBe("STF-09");
        const neverRows = await tx.numberSequence.findMany({
          where: { tenantId },
        });
        expect(neverRows[0]?.key).toBe(updated.id);
        expect(neverRows[0]?.nextValue).toBe(9);
      });
    },
    DB_TEST_TIMEOUT,
  );

  it(
    "starts a fresh per-year counter from the template sequence instead of reusing prior year",
    async () => {
      await withRollback(async (tx) => {
        const actor = makeActor(`admin-${ulid()}`);
        const year = jsonYear();
        const created = await upsertEmployeeCodeTemplate(
          actor,
          {
            prefix: "EMP-",
            sequenceLength: 3,
            yearFlag: true,
            resetPolicy: "YEARLY",
            nextSequence: 2,
          },
          tx,
        );
        await tx.numberSequence.create({
          data: {
            tenantId,
            key: `${created.id}:${year - 1}`,
            nextValue: 99,
          },
        });
        const code = await nextEmployeeCode(tx, tenantId);
        expect(code).toBe(`EMP-002-${year}`);
        const rows = await tx.numberSequence.findMany({
          where: { tenantId },
        });
        expect(
          rows.find((row) => row.key === `${created.id}:${year - 1}`)
            ?.nextValue,
        ).toBe(99);
        expect(
          rows.find((row) => row.key === `${created.id}:${year}`)?.nextValue,
        ).toBe(2);
      });
    },
    DB_TEST_TIMEOUT,
  );
});
