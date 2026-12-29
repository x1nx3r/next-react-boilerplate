import "dotenv/config";
import { ulid } from "ulid";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import type { Prisma } from "@/generated/prisma/client";
import type { ActorContext } from "@/lib/identity/actor-core";
import { PermissionError } from "@/lib/identity/authorize";
import {
  createCompany,
  listAdminCompanies,
  setCompanyStatus,
  updateCompany,
} from "@/lib/platform/companies";
import { getPlatformPrisma } from "@/lib/platform/db";
import { DomainError } from "@/lib/platform/errors";

process.env.DATABASE_URL ??=
  "postgresql://postgres:postgres@127.0.0.1:5432/next_boilerplate?schema=public";
const prisma = getPlatformPrisma();
const runMarker = ulid();
let groupId: string;
let tenantId: string;

function makeActor(
  companyIds: string[] = [],
  overrides: Partial<ActorContext> = {},
): ActorContext {
  const now = new Date();
  return {
    userId: `user-company-${runMarker}`,
    tenantId,
    companyIds,
    permissions: new Set(["hris.config.manage"]),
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
    requestId: "req_company_test",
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

beforeAll(async () => {
  const group = await prisma.group.create({
    data: { code: `G-CMP-${runMarker}`, name: "Company Test Group" },
  });
  groupId = group.id;
  const tenant = await prisma.tenant.create({
    data: {
      groupId,
      code: `T-CMP-${runMarker}`,
      name: "Company Test Tenant",
      status: "ACTIVE",
    },
  });
  tenantId = tenant.id;
});

afterAll(async () => {
  await prisma.tenant.deleteMany({ where: { id: tenantId } });
  await prisma.group.deleteMany({ where: { id: groupId } });
});

describe("company administration service", () => {
  it("creates a company with normalized code and currency and audits it", async () => {
    await withRollback(async (tx) => {
      const actor = makeActor();
      const created = await createCompany(
        actor,
        {
          code: " jkt ",
          name: " PT Jakarta ",
          timezone: " Asia/Jakarta ",
          currency: " idr ",
        },
        tx,
      );
      expect(created).toMatchObject({
        tenantId,
        groupId,
        code: "JKT",
        name: "PT Jakarta",
        timezone: "Asia/Jakarta",
        currency: "IDR",
        status: "ACTIVE",
      });
      const audit = await tx.auditEvent.findFirst({
        where: {
          tenantId,
          action: "COMPANY_CREATED",
          entityId: created.id,
        },
      });
      expect(audit).not.toBeNull();
    });
  });

  it("rejects duplicate codes case-insensitively", async () => {
    await withRollback(async (tx) => {
      const actor = makeActor();
      await createCompany(
        actor,
        {
          code: "OPS",
          name: "Operations",
          timezone: "Asia/Jakarta",
          currency: "IDR",
        },
        tx,
      );
      const error = await captureDomainError(
        createCompany(
          actor,
          {
            code: "ops",
            name: "Operations duplicate",
            timezone: "Asia/Jakarta",
            currency: "IDR",
          },
          tx,
        ),
      );
      expect(error.code).toBe("COMPANY_CODE_CONFLICT");
      expect(error.httpStatus).toBe(409);
    });
  });

  it("requires config.manage and blocks read-only impersonation", async () => {
    await withRollback(async (tx) => {
      const withoutPermission = makeActor([], {
        permissions: new Set(["hris.org.manage"]),
      });
      const permissionError = await capturePermissionError(
        createCompany(
          withoutPermission,
          {
            code: "NOPE",
            name: "No Permission",
            timezone: "UTC",
            currency: "USD",
          },
          tx,
        ),
      );
      expect(permissionError.code).toBe("FORBIDDEN_SCOPE");

      const readOnly = makeActor([], {
        impersonation: { actorUserId: "actor-1", mode: "READ_ONLY" },
      });
      const error = await captureDomainError(
        createCompany(
          readOnly,
          {
            code: "RO",
            name: "Read Only",
            timezone: "UTC",
            currency: "USD",
          },
          tx,
        ),
      );
      expect(error.code).toBe("FORBIDDEN_SCOPE");
    });
  });

  it("updates name, timezone and currency while keeping the code", async () => {
    await withRollback(async (tx) => {
      const creator = makeActor();
      const created = await createCompany(
        creator,
        {
          code: "UPD",
          name: "Old Name",
          timezone: "Asia/Jakarta",
          currency: "IDR",
        },
        tx,
      );
      const actor = makeActor([created.id]);
      const updated = await updateCompany(
        actor,
        {
          companyId: created.id,
          name: "New Name",
          timezone: "Asia/Makassar",
          currency: "USD",
        },
        tx,
      );
      expect(updated).toMatchObject({
        code: "UPD",
        name: "New Name",
        timezone: "Asia/Makassar",
        currency: "USD",
      });
      const audit = await tx.auditEvent.findFirst({
        where: { tenantId, action: "COMPANY_UPDATED", entityId: created.id },
      });
      expect(audit).not.toBeNull();
    });
  });

  it("archives, reactivates, and keeps at least one active company", async () => {
    await withRollback(async (tx) => {
      const creator = makeActor();
      const first = await createCompany(
        creator,
        {
          code: "ONE",
          name: "One",
          timezone: "Asia/Jakarta",
          currency: "IDR",
        },
        tx,
      );
      const second = await createCompany(
        creator,
        {
          code: "TWO",
          name: "Two",
          timezone: "Asia/Jakarta",
          currency: "IDR",
        },
        tx,
      );
      const actor = makeActor([first.id, second.id]);
      const archived = await setCompanyStatus(
        actor,
        { companyId: first.id, status: "INACTIVE" },
        tx,
      );
      expect(archived.status).toBe("INACTIVE");

      const lastActiveError = await captureDomainError(
        setCompanyStatus(
          actor,
          { companyId: second.id, status: "INACTIVE" },
          tx,
        ),
      );
      expect(lastActiveError.code).toBe("COMPANY_LAST_ACTIVE");
      expect(lastActiveError.httpStatus).toBe(409);

      const activated = await setCompanyStatus(
        actor,
        { companyId: first.id, status: "ACTIVE" },
        tx,
      );
      expect(activated.status).toBe("ACTIVE");
    });
  });

  it("lists companies for the tenant with usage counts and tenant isolation", async () => {
    await withRollback(async (tx) => {
      const creator = makeActor();
      const created = await createCompany(
        creator,
        {
          code: "CNT",
          name: "Counted",
          timezone: "Asia/Jakarta",
          currency: "IDR",
        },
        tx,
      );
      await tx.organizationUnit.create({
        data: {
          tenantId,
          companyId: created.id,
          type: "DEPARTMENT",
          name: "Ops",
          code: "OPS",
          status: "ACTIVE",
        },
      });
      const actor = makeActor([created.id]);
      const rows = await listAdminCompanies(actor, tx);
      expect(rows).toHaveLength(1);
      expect(rows[0]).toMatchObject({
        id: created.id,
        code: "CNT",
        _count: { employees: 0, organizationUnits: 1 },
      });
    });
  });
});
