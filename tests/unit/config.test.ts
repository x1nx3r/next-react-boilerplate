import "dotenv/config";
import { ulid } from "ulid";
import { afterAll, afterEach, beforeAll, describe, expect, it } from "vitest";
import type { Prisma } from "@/generated/prisma/client";
import type { ActorContext } from "@/lib/identity/actor-core";
import { PermissionError } from "@/lib/identity/authorize";
import {
  DEFAULT_CONFIG,
  getConfig,
  getConfigValue,
  invalidateConfigCache,
  listConfig,
  requireConfig,
  setConfig,
} from "@/lib/platform/config";
import { getPlatformPrisma } from "@/lib/platform/db";
import { DomainError } from "@/lib/platform/errors";

process.env.DATABASE_URL ??=
  "postgresql://postgres:postgres@127.0.0.1:5432/next_boilerplate?schema=public";

const DB_TEST_TIMEOUT = 20_000;
const prisma = getPlatformPrisma();
const runMarker = ulid();
let groupId: string;
let tenantId: string;
let companyAId: string;
let companyBId: string;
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

async function seededAuditCount(code: "STC" | "TCN"): Promise<number> {
  return prisma.auditEvent.count({ where: { tenant: { code } } });
}

function makeActor(overrides: Partial<ActorContext> = {}): ActorContext {
  const now = new Date();
  return {
    userId: "user-config-test",
    tenantId,
    companyIds: [companyAId, companyBId],
    permissions: new Set([
      "hris.config.manage",
      "hris.document.read",
      "hris.document.upload",
      "hris.document.manage",
      "hris.notification.template.manage",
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
    requestId: "req_config_test",
    ...overrides,
  };
}

beforeAll(async () => {
  seededAuditBaseline.STC = await seededAuditCount("STC");
  seededAuditBaseline.TCN = await seededAuditCount("TCN");
  const group = await prisma.group.create({
    data: { code: `TEST-CFG-GROUP-${runMarker}`, name: "W0.5 config test" },
  });
  groupId = group.id;
  const tenant = await prisma.tenant.create({
    data: {
      groupId: group.id,
      code: `TEST-CFG-TENANT-${runMarker}`,
      name: "W0.5 config test tenant",
    },
  });
  tenantId = tenant.id;
  const companyA = await prisma.company.create({
    data: {
      tenantId,
      groupId,
      code: `A-${runMarker}`,
      name: "Company A",
    },
  });
  companyAId = companyA.id;
  const companyB = await prisma.company.create({
    data: {
      tenantId,
      groupId,
      code: `B-${runMarker}`,
      name: "Company B",
    },
  });
  companyBId = companyB.id;
});

afterEach(() => {
  invalidateConfigCache();
});

afterAll(async () => {
  invalidateConfigCache();
  const strayAuditRows = await prisma.auditEvent.count({ where: { tenantId } });
  if (strayAuditRows !== 0) {
    throw new Error(
      `Expected rollback-only audit fixtures, found ${strayAuditRows} persisted audit rows.`,
    );
  }
  await prisma.configEntry.deleteMany({ where: { tenantId } });
  await prisma.company.deleteMany({ where: { tenantId } });
  await prisma.tenant.delete({ where: { id: tenantId } });
  await prisma.group.delete({ where: { id: groupId } });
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

describe("DEFAULT_CONFIG", () => {
  it("covers every documented area and key", () => {
    expect(DEFAULT_CONFIG.ORGANIZATION?.max_org_depth).toBe(5);
    expect(DEFAULT_CONFIG.EMPLOYMENT?.probation_default_days).toBe(90);
    expect(DEFAULT_CONFIG.EMPLOYMENT?.contract_alert_window).toEqual({
      amount: 30,
      unit: "DAYS",
    });
    expect(DEFAULT_CONFIG.ATTENDANCE?.geofence_radius_m).toBe(150);
    expect(DEFAULT_CONFIG.LEAVE?.carry_forward_expiry).toBe("03-31");
    expect(DEFAULT_CONFIG.PAYROLL?.proration_method).toBe("WORKING_DAYS");
    expect(DEFAULT_CONFIG.HIRING?.offer_expiry_days).toBe(7);
    expect(DEFAULT_CONFIG.PERFORMANCE?.default_weights).toEqual({
      kpi: 70,
      competency: 30,
    });
    expect(DEFAULT_CONFIG.NOTIFICATION?.email_enabled).toBe(false);
    expect(DEFAULT_CONFIG.DOCUMENTS?.max_upload_mb).toBe(10);
    expect(DEFAULT_CONFIG.DOCUMENTS?.export_retention_hours).toBe(24);
  });
});

describe("config resolution", () => {
  it(
    "falls back to DEFAULT_CONFIG and returns null/throws for unknown keys",
    async () => {
      await withRollback(async (tx) => {
        const value = await getConfig<number>(
          tenantId,
          null,
          "ORGANIZATION",
          "max_org_depth",
          tx,
        );
        expect(value).toBe(5);
        const viaHelper = await getConfigValue<number>(
          tenantId,
          null,
          "ORGANIZATION",
          "max_org_depth",
          tx,
        );
        expect(viaHelper).toBe(5);
        const required = await requireConfig<number>(
          tenantId,
          null,
          "DOCUMENTS",
          "max_upload_mb",
          tx,
        );
        expect(required).toBe(10);
        expect(
          await getConfig(tenantId, null, "DOCUMENTS", "does_not_exist", tx),
        ).toBeNull();
        expect(
          await getConfigValue(
            tenantId,
            null,
            "DOCUMENTS",
            "does_not_exist",
            tx,
          ),
        ).toBeNull();
        const error = await captureError(
          requireConfig(tenantId, null, "DOCUMENTS", "does_not_exist", tx),
        );
        expect(error).toBeInstanceOf(DomainError);
        expect((error as DomainError).code).toBe("NOT_FOUND");
      });
    },
    DB_TEST_TIMEOUT,
  );

  it(
    "prefers company entries over tenant entries and respects effectiveFrom",
    async () => {
      const actor = makeActor();
      await withRollback(async (tx) => {
        await setConfig(
          actor,
          { area: "ORGANIZATION", key: "max_org_depth", value: 6 },
          tx,
        );
        await setConfig(
          actor,
          {
            area: "ORGANIZATION",
            key: "max_org_depth",
            value: 8,
            companyId: companyAId,
          },
          tx,
        );
        expect(
          await getConfig<number>(
            tenantId,
            companyAId,
            "ORGANIZATION",
            "max_org_depth",
            tx,
          ),
        ).toBe(8);
        expect(
          await getConfig<number>(
            tenantId,
            companyBId,
            "ORGANIZATION",
            "max_org_depth",
            tx,
          ),
        ).toBe(6);
        expect(
          await getConfig<number>(
            tenantId,
            null,
            "ORGANIZATION",
            "max_org_depth",
            tx,
          ),
        ).toBe(6);
        const future = new Date(Date.now() + 24 * 60 * 60 * 1000);
        await setConfig(
          actor,
          {
            area: "ORGANIZATION",
            key: "max_org_depth",
            value: 9,
            companyId: companyAId,
            effectiveFrom: future,
          },
          tx,
        );
        expect(
          await getConfig<number>(
            tenantId,
            companyAId,
            "ORGANIZATION",
            "max_org_depth",
            tx,
          ),
        ).toBe(8);
      });
    },
    DB_TEST_TIMEOUT,
  );

  it(
    "invalidates the cache when a new value is written",
    async () => {
      const actor = makeActor();
      const before = await getConfig<number>(
        tenantId,
        null,
        "ORGANIZATION",
        "max_org_depth",
      );
      expect(before).toBe(5);
      await withRollback(async (tx) => {
        await setConfig(
          actor,
          { area: "ORGANIZATION", key: "max_org_depth", value: 12 },
          tx,
        );
        const after = await getConfig<number>(
          tenantId,
          null,
          "ORGANIZATION",
          "max_org_depth",
          tx,
        );
        expect(after).toBe(12);
      });
      const afterRollback = await getConfig<number>(
        tenantId,
        null,
        "ORGANIZATION",
        "max_org_depth",
      );
      expect(afterRollback).toBe(5);
    },
    DB_TEST_TIMEOUT,
  );

  it(
    "never caches values read through a caller-provided transaction",
    async () => {
      const before = await getConfig<number>(
        tenantId,
        null,
        "ORGANIZATION",
        "max_org_depth",
      );
      expect(before).toBe(5);
      let inTx: number | null = null;
      await withRollback(async (tx) => {
        await tx.configEntry.create({
          data: {
            tenantId,
            area: "ORGANIZATION",
            key: "max_org_depth",
            value: 77,
            effectiveFrom: new Date("2000-01-01T00:00:00.000Z"),
            createdBy: "user-config-test",
          },
        });
        inTx = await getConfig<number>(
          tenantId,
          null,
          "ORGANIZATION",
          "max_org_depth",
          tx,
        );
        expect(inTx).toBe(77);
      });
      expect(inTx).toBe(77);
      const afterRollback = await getConfig<number>(
        tenantId,
        null,
        "ORGANIZATION",
        "max_org_depth",
      );
      expect(afterRollback).toBe(5);
    },
    DB_TEST_TIMEOUT,
  );
});
describe("setConfig", () => {
  it(
    "validates known key types, unknown keys and requires reason for new keys",
    async () => {
      const actor = makeActor();
      await withRollback(async (tx) => {
        const typeError = await captureError(
          setConfig(
            actor,
            {
              area: "ORGANIZATION",
              key: "max_org_depth",
              value: "not-a-number",
            },
            tx,
          ),
        );
        expect(typeError).toBeInstanceOf(DomainError);
        expect((typeError as DomainError).code).toBe("VALIDATION_FAILED");

        const workflowError = await captureError(
          setConfig(
            actor,
            {
              area: "WORKFLOW",
              key: "custom_flag",
              value: true,
              reason: "not allowed through config",
            },
            tx,
          ),
        );
        expect(workflowError).toBeInstanceOf(DomainError);
        expect((workflowError as DomainError).code).toBe("VALIDATION_FAILED");

        const unknownError = await captureError(
          setConfig(
            actor,
            {
              area: "DOCUMENTS",
              key: "custom_flag",
              value: true,
            },
            tx,
          ),
        );
        expect(unknownError).toBeInstanceOf(DomainError);
        expect((unknownError as DomainError).code).toBe("VALIDATION_FAILED");

        const entry = await setConfig(
          actor,
          {
            area: "DOCUMENTS",
            key: "custom_flag",
            value: true,
            reason: "documented rollout flag",
          },
          tx,
        );
        expect(entry.key).toBe("custom_flag");
        expect(
          await getConfig<boolean>(
            tenantId,
            null,
            "DOCUMENTS",
            "custom_flag",
            tx,
          ),
        ).toBe(true);
      });
    },
    DB_TEST_TIMEOUT,
  );

  it(
    "writes a versioned row with audit CONFIG_UPDATED and requires permission",
    async () => {
      const actor = makeActor();
      await withRollback(async (tx) => {
        const first = await setConfig(
          actor,
          {
            area: "EMPLOYMENT",
            key: "probation_default_days",
            value: 60,
            reason: "policy update",
          },
          tx,
        );
        const second = await setConfig(
          actor,
          { area: "EMPLOYMENT", key: "probation_default_days", value: 45 },
          tx,
        );
        expect(first.id).not.toBe(second.id);
        const rows = await tx.configEntry.findMany({
          where: {
            tenantId,
            area: "EMPLOYMENT",
            key: "probation_default_days",
          },
        });
        expect(rows).toHaveLength(2);
        const audits = await tx.auditEvent.findMany({
          where: { tenantId, action: "CONFIG_UPDATED" },
        });
        expect(audits).toHaveLength(2);
        expect(audits.map((audit) => audit.entityId)).toContain(second.id);

        const denied = await captureError(
          setConfig(
            makeActor({ permissions: new Set() }),
            { area: "EMPLOYMENT", key: "probation_default_days", value: 30 },
            tx,
          ),
        );
        expect(denied).toBeInstanceOf(PermissionError);
        expect((denied as PermissionError).code).toBe("FORBIDDEN_SCOPE");

        const readOnly = await captureError(
          setConfig(
            makeActor({
              impersonation: { actorUserId: "admin-1", mode: "READ_ONLY" },
            }),
            { area: "EMPLOYMENT", key: "probation_default_days", value: 30 },
            tx,
          ),
        );
        expect(readOnly).toBeInstanceOf(DomainError);
        expect((readOnly as DomainError).code).toBe("FORBIDDEN_SCOPE");
      });
    },
    DB_TEST_TIMEOUT,
  );
});

describe("listConfig", () => {
  it(
    "returns history ordered newest first and gates the permission",
    async () => {
      const actor = makeActor();
      await withRollback(async (tx) => {
        await setConfig(
          actor,
          { area: "LEAVE", key: "allow_backdated", value: false },
          tx,
        );
        await setConfig(
          actor,
          { area: "LEAVE", key: "carry_forward_default_pct", value: 40 },
          tx,
        );
        const listed = await listConfig(actor, { area: "LEAVE" }, tx);
        expect(listed.data.length).toBeGreaterThanOrEqual(2);
        expect(listed.data.map((row) => row.key)).toContain("allow_backdated");
        expect(listed.data.map((row) => row.key)).toContain(
          "carry_forward_default_pct",
        );
        const paged = await listConfig(actor, { area: "LEAVE", limit: 1 }, tx);
        expect(paged.data).toHaveLength(1);
        expect(paged.nextCursor).toBe(paged.data[0]?.id ?? null);
        const denied = await captureError(
          listConfig(makeActor({ permissions: new Set() }), {}, tx),
        );
        expect(denied).toBeInstanceOf(PermissionError);
      });
    },
    DB_TEST_TIMEOUT,
  );
});

describe("attendance policy config permission", () => {
  it(
    "lets hris.attendance.policy.manage read/write ATTENDANCE config only",
    async () => {
      await withRollback(async (tx) => {
        const actor = makeActor({
          permissions: new Set(["hris.attendance.policy.manage"]),
        });
        const saved = await setConfig(
          actor,
          {
            area: "ATTENDANCE",
            key: "late_tolerance_minutes",
            value: 12,
          },
          tx,
        );
        expect(saved.area).toBe("ATTENDANCE");
        const listed = await listConfig(actor, { area: "ATTENDANCE" }, tx);
        expect(listed.data.map((row) => row.key)).toContain(
          "late_tolerance_minutes",
        );
        const otherArea = await captureError(
          setConfig(
            actor,
            { area: "LEAVE", key: "allow_backdated", value: false },
            tx,
          ),
        );
        expect(otherArea).toBeInstanceOf(PermissionError);
        expect((otherArea as PermissionError).code).toBe("FORBIDDEN_SCOPE");
        const anyArea = await captureError(listConfig(actor, {}, tx));
        expect(anyArea).toBeInstanceOf(PermissionError);
      });
    },
    DB_TEST_TIMEOUT,
  );
});
