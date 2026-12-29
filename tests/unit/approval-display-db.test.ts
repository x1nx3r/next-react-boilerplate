import "dotenv/config";
import { ulid } from "ulid";
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import type { Prisma } from "@/generated/prisma/client";
import type { ActorContext } from "@/lib/identity/actor-core";
import { getPlatformPrisma } from "@/lib/platform/db";
import { getApprovalDisplayDirectory } from "@/components/attendance/queries";

vi.mock("server-only", () => ({}));

process.env.DATABASE_URL ??=
  "postgresql://postgres:postgres@127.0.0.1:5432/next_boilerplate?schema=public";
const prisma = getPlatformPrisma();
const runMarker = ulid();
let groupId: string;
let tenantId: string;
let companyId: string;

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

function makeActor(): ActorContext {
  const now = new Date();
  return {
    userId: "actor-1",
    tenantId,
    companyIds: [companyId],
    permissions: new Set(["hris.leave.approve"]),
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
    requestId: "req_approval_display",
  };
}

beforeAll(async () => {
  const group = await prisma.group.create({
    data: { code: `G-AD-${runMarker}`, name: "Approval Display Group" },
  });
  groupId = group.id;
  const tenant = await prisma.tenant.create({
    data: {
      groupId,
      code: `T-AD-${runMarker}`,
      name: "Approval Display Tenant",
      status: "ACTIVE",
    },
  });
  tenantId = tenant.id;
  const company = await prisma.company.create({
    data: {
      tenantId,
      groupId,
      code: `C-AD-${runMarker}`,
      name: "Approval Display Company",
      timezone: "Asia/Jakarta",
    },
  });
  companyId = company.id;
});

afterAll(async () => {
  await prisma.company.deleteMany({ where: { tenantId } });
  await prisma.tenant.deleteMany({ where: { id: tenantId } });
  await prisma.group.deleteMany({ where: { id: groupId } });
});

describe("approval display directory", () => {
  it("resolves user and employee labels within the actor tenant", async () => {
    await withRollback(async (tx) => {
      const user = await tx.user.create({
        data: {
          tenantId,
          email: `platform-${runMarker}@stc.com`,
          name: "Platform Admin",
          status: "ACTIVE",
        },
      });
      const person = await tx.person.create({
        data: {
          tenantId,
          legalName: "Muhammad Mega Nugraha",
          preferredName: "Mega",
        },
      });
      const employee = await tx.employee.create({
        data: {
          tenantId,
          personId: person.id,
          employeeCode: `STC-${runMarker.slice(-5)}`,
          companyId,
          status: "ACTIVE",
          statusEffectiveAt: new Date("2026-01-01T00:00:00.000Z"),
        },
      });
      const directory = await getApprovalDisplayDirectory(
        makeActor(),
        {
          userIds: [user.id, "missing-user"],
          employeeIds: [employee.id, "missing-employee"],
        },
        tx,
      );
      expect(directory.users.get(user.id)).toBe(
        `Platform Admin (platform-${runMarker}@stc.com)`,
      );
      expect(directory.employees.get(employee.id)).toBe(
        `Mega (${employee.employeeCode})`,
      );
      expect(directory.users.has("missing-user")).toBe(false);
      expect(directory.employees.has("missing-employee")).toBe(false);
    });
  });
});
