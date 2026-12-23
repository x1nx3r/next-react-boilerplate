import "dotenv/config";
import { mkdtempSync, rmSync } from "node:fs";
import os from "node:os";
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
import type { Prisma } from "@/generated/prisma/client";
import type { ActorContext } from "@/lib/identity/actor-core";
import { getPlatformPrisma } from "@/lib/platform/db";
import { DomainError } from "@/lib/platform/errors";
import * as importRoute from "@/app/api/v1/employees/import/route";
import { startEmployeeImport } from "@/lib/people/import";
import { serializeCsvRow } from "@/lib/people/import-csv";

process.env.DATABASE_URL ??=
  "postgresql://postgres:postgres@127.0.0.1:5432/next_boilerplate?schema=public";
const uploadDir = mkdtempSync(
  path.join(os.tmpdir(), "hris-people-import-idem-"),
);
process.env.UPLOAD_DIR = uploadDir;

const state = vi.hoisted(() => ({
  actor: null as unknown,
  tx: null as unknown,
  responses: new Map<string, { hash: string; body: unknown }>(),
}));

vi.mock("@/lib/identity/actor", () => ({
  getActor: async () => state.actor,
}));

vi.mock("@/lib/platform/idempotency", async (importOriginal) => {
  const actual =
    await importOriginal<typeof import("@/lib/platform/idempotency")>();
  return {
    ...actual,
    withIdempotency: async (
      _client: unknown,
      params: {
        tenantId: string;
        scopeKey: string;
        key: string;
        requestHash: string;
      },
      handler: (tx: Prisma.TransactionClient) => Promise<unknown>,
    ) => {
      const mapKey = `${params.tenantId}:${params.scopeKey}:${params.key}`;
      const existing = state.responses.get(mapKey);
      if (existing) {
        if (existing.hash !== params.requestHash) {
          throw new DomainError("IDEMPOTENCY_CONFLICT");
        }
        return { replayed: true, status: 201, body: existing.body };
      }
      if (!state.tx) throw new Error("idempotency test tx is not set");
      const result = await handler(state.tx as Prisma.TransactionClient);
      if (
        result &&
        typeof result === "object" &&
        "body" in (result as Record<string, unknown>)
      ) {
        const wrapped = result as { status?: number; body: unknown };
        state.responses.set(mapKey, {
          hash: params.requestHash,
          body: wrapped.body,
        });
        return {
          replayed: false,
          status: wrapped.status ?? 200,
          body: wrapped.body,
        };
      }
      state.responses.set(mapKey, {
        hash: params.requestHash,
        body: result,
      });
      return { replayed: false, status: 200, body: result };
    },
  };
});

const DB_TEST_TIMEOUT = 20_000;
const prisma = getPlatformPrisma();
const runMarker = ulid();
const PAST = new Date("2020-01-01T00:00:00.000Z");
let groupId: string;
let tenantId: string;
let companyId: string;
let orgUnitId: string;
let userId: string;
let roleId: string;
let scopeId: string;
const orgUnitCode = `ENG-${runMarker}`;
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

async function seededAuditCount(code: "STC" | "TCN"): Promise<number> {
  return prisma.auditEvent.count({ where: { tenant: { code } } });
}

function actorFixture(): ActorContext {
  return {
    userId,
    tenantId,
    companyIds: [companyId],
    permissions: new Set(["hris.bulk.import"]),
    scopes: [
      {
        id: scopeId,
        scopeType: "COMPANY",
        companyId,
        orgUnitId: null,
        effectiveFrom: PAST,
        effectiveTo: null,
      },
    ],
    impersonation: null,
    requestId: "req_people_import_idem",
  };
}

const HEADER = [
  "legalName",
  "personalEmail",
  "startDate",
  "employmentTypeCode",
  "orgUnitCode",
  "positionTitle",
];
function csv(legalName = "Idem Person"): string {
  const row = [
    legalName,
    `idem-${ulid()}@example.com`,
    "2026-01-15",
    "FULL_TIME",
    orgUnitCode,
    "Software Engineer",
  ];
  return `${serializeCsvRow(HEADER)}\n${serializeCsvRow(row)}\n`;
}

beforeAll(async () => {
  seededAuditBaseline.STC = await seededAuditCount("STC");
  seededAuditBaseline.TCN = await seededAuditCount("TCN");
  const group = await prisma.group.create({
    data: { code: `TEST-IMPID-GROUP-${runMarker}`, name: "W1.5 idem test" },
  });
  groupId = group.id;
  const tenant = await prisma.tenant.create({
    data: {
      groupId,
      code: `TEST-IMPID-TENANT-${runMarker}`,
      name: "W1.5 idem tenant",
      defaultTimezone: "Asia/Jakarta",
    },
  });
  tenantId = tenant.id;
  const company = await prisma.company.create({
    data: { tenantId, groupId, code: `A-${runMarker}`, name: "Company A" },
  });
  companyId = company.id;
  const orgUnit = await prisma.organizationUnit.create({
    data: {
      tenantId,
      companyId,
      type: "DEPARTMENT",
      name: "Engineering",
      code: orgUnitCode,
      status: "ACTIVE",
    },
  });
  orgUnitId = orgUnit.id;
  await prisma.position.create({
    data: {
      tenantId,
      companyId,
      title: "Software Engineer",
      orgUnitId,
      status: "ACTIVE",
    },
  });
  await prisma.masterValue.create({
    data: {
      tenantId,
      type: "EMPLOYMENT_TYPE",
      code: "FULL_TIME",
      name: "Full Time",
      active: true,
    },
  });
  await prisma.employeeCodeTemplate.create({
    data: {
      tenantId,
      prefix: "TST-",
      sequenceLength: 5,
      yearFlag: false,
      resetPolicy: "NEVER",
      nextSequence: 1,
      active: true,
    },
  });
  const permission = await prisma.permission.findFirst({
    where: { key: "hris.bulk.import" },
  });
  if (!permission)
    throw new Error("Seeded permission hris.bulk.import missing.");
  const user = await prisma.user.create({
    data: {
      name: "Idem Requester",
      email: `idem-req-${runMarker}@example.com`,
      tenantId,
      status: "ACTIVE",
      accountType: "HRD",
    },
  });
  userId = user.id;
  const role = await prisma.role.create({
    data: {
      tenantId,
      code: `TEST-IDEM-ROLE-${runMarker}`,
      name: "Idem role",
      kind: "TENANT",
      isSystem: false,
    },
  });
  roleId = role.id;
  await prisma.rolePermission.create({
    data: { roleId, permissionId: permission.id },
  });
  await prisma.userRole.create({
    data: {
      userId,
      roleId,
      effectiveFrom: PAST,
      effectiveTo: null,
    },
  });
  const scope = await prisma.accessScope.create({
    data: {
      userId,
      scopeType: "COMPANY",
      companyId,
      effectiveFrom: PAST,
      effectiveTo: null,
    },
  });
  scopeId = scope.id;
});

afterEach(() => {
  state.actor = null;
  state.tx = null;
  state.responses.clear();
});

afterAll(async () => {
  const strayAuditRows = await prisma.auditEvent.count({ where: { tenantId } });
  if (strayAuditRows !== 0) {
    throw new Error(
      `Expected rollback-only idempotency audits, found ${strayAuditRows} rows.`,
    );
  }
  await prisma.importJob.deleteMany({ where: { tenantId } });
  await prisma.idempotencyKey.deleteMany({ where: { tenantId } });
  await prisma.accessScope.deleteMany({ where: { userId } });
  await prisma.userRole.deleteMany({ where: { userId } });
  await prisma.role.deleteMany({ where: { tenantId } });
  await prisma.user.deleteMany({ where: { tenantId } });
  await prisma.numberSequence.deleteMany({ where: { tenantId } });
  await prisma.employeeCodeTemplate.deleteMany({ where: { tenantId } });
  await prisma.masterValue.deleteMany({ where: { tenantId } });
  await prisma.position.deleteMany({ where: { tenantId } });
  await prisma.organizationUnit.deleteMany({ where: { tenantId } });
  await prisma.company.deleteMany({ where: { tenantId } });
  await prisma.tenant.deleteMany({ where: { id: tenantId } });
  await prisma.group.delete({ where: { id: groupId } });
  rmSync(uploadDir, { recursive: true, force: true });
  const stcAfter = await seededAuditCount("STC");
  const tcnAfter = await seededAuditCount("TCN");
  if (
    stcAfter !== seededAuditBaseline.STC ||
    tcnAfter !== seededAuditBaseline.TCN
  ) {
    throw new Error("Seeded audit counts changed during idempotency tests.");
  }
  await prisma.$disconnect();
});

describe("import idempotency", () => {
  it(
    "replays the same job for the same clientRequestId and rejects a changed payload",
    async () => {
      await withRollback(async (tx) => {
        state.tx = tx;
        const actor = actorFixture();
        const key = `import-key-${ulid()}`;
        const bytes = Buffer.from(csv(), "utf8");
        const first = await startEmployeeImport(actor, {
          bytes,
          fileName: "employees.csv",
          mode: "CREATE",
          clientRequestId: key,
        });
        const second = await startEmployeeImport(actor, {
          bytes,
          fileName: "employees.csv",
          mode: "CREATE",
          clientRequestId: key,
        });
        expect(second).toBe(first);
        const jobs = await tx.importJob.findMany({ where: { tenantId } });
        expect(jobs).toHaveLength(1);
        const audits = await tx.auditEvent.count({
          where: { tenantId, action: "BULK_IMPORT_STARTED" },
        });
        expect(audits).toBe(1);
        let conflict: unknown;
        try {
          await startEmployeeImport(actor, {
            bytes: Buffer.from(csv("Other Person"), "utf8"),
            fileName: "employees.csv",
            mode: "CREATE",
            clientRequestId: key,
          });
        } catch (error) {
          conflict = error;
        }
        expect(conflict).toBeInstanceOf(DomainError);
        expect((conflict as DomainError).code).toBe("IDEMPOTENCY_CONFLICT");
      });
    },
    DB_TEST_TIMEOUT,
  );

  it(
    "requires Idempotency-Key on the multipart route and replays through it",
    async () => {
      await withRollback(async (tx) => {
        state.tx = tx;
        state.actor = actorFixture();
        const url = "http://localhost/api/v1/employees/import";
        const content = csv();
        const makeRequest = (key?: string) => {
          const form = new FormData();
          form.append(
            "file",
            new File([content], "employees.csv", { type: "text/csv" }),
          );
          form.append("mode", "CREATE");
          return new Request(url, {
            method: "POST",
            body: form,
            headers: key ? { "Idempotency-Key": key } : undefined,
          });
        };
        const missing = await importRoute.POST(makeRequest());
        expect(missing.status).toBe(422);
        const missingBody = (await missing.json()) as {
          error: { code: string; requestId: string };
        };
        expect(missingBody.error.code).toBe("VALIDATION_FAILED");
        expect(missing.headers.get("X-Request-Id")).toBeTruthy();
        expect(missingBody.error.requestId).toBeTruthy();

        const key = `route-key-${ulid()}`;
        const created = await importRoute.POST(makeRequest(key));
        expect(created.status).toBe(201);
        const createdBody = (await created.json()) as {
          data: { jobId: string; status: string };
        };
        expect(createdBody.data.status).toBe("QUEUED");
        const replayed = await importRoute.POST(makeRequest(key));
        expect(replayed.status).toBe(201);
        const replayedBody = (await replayed.json()) as {
          data: { jobId: string };
        };
        expect(replayedBody.data.jobId).toBe(createdBody.data.jobId);
        const jobs = await tx.importJob.findMany({ where: { tenantId } });
        expect(jobs).toHaveLength(1);

        const listed = await importRoute.GET(new Request(url));
        expect(listed.status).toBe(200);
        const listedBody = (await listed.json()) as {
          data: Array<{ id: string; jobId: string }>;
          nextCursor: string | null;
        };
        expect(Array.isArray(listedBody.data)).toBe(true);
        expect(listedBody.nextCursor).toBeNull();
      });
    },
    DB_TEST_TIMEOUT,
  );
});
