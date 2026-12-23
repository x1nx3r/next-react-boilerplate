import "dotenv/config";
import { ulid } from "ulid";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import type { Prisma } from "@/generated/prisma/client";
import type { ActorContext } from "@/lib/identity/actor-core";
import { PermissionError } from "@/lib/identity/authorize";
import { getPlatformPrisma } from "@/lib/platform/db";
import { DomainError } from "@/lib/platform/errors";
import {
  archiveMasterValue,
  updateMasterValue,
  upsertMasterValue,
} from "@/lib/people/masters";
import {
  buildOrgTree,
  getOrgTree,
  listMasterValues,
  listPositions,
} from "@/lib/people/org-queries";
import {
  computeSubtreeHeight,
  computeUnitDepth,
  createOrgUnit,
  updateOrgUnit,
  wouldCreateCycle,
} from "@/lib/people/organization";
import { createPosition, updatePosition } from "@/lib/people/positions";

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
    userId: `user-org-${runMarker}`,
    tenantId,
    companyIds: [companyAId, companyBId],
    permissions: new Set([
      "hris.org.read",
      "hris.org.manage",
      "hris.position.read",
      "hris.position.manage",
      "hris.master.read",
      "hris.master.manage",
      "hris.employee.read",
      "hris.assignment.manage",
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
    requestId: "req_people_org_test",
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
  options: {
    companyId?: string;
    orgUnitId?: string | null;
    positionId?: string | null;
    employmentTypeId?: string | null;
    status?: "ACTIVE" | "TERMINATED" | "PROBATION";
  } = {},
) {
  const person = await tx.person.create({
    data: { tenantId, legalName: `Person ${ulid()}` },
  });
  const companyId = options.companyId ?? companyAId;
  const employee = await tx.employee.create({
    data: {
      tenantId,
      personId: person.id,
      employeeCode: `EMP-${ulid()}`,
      companyId,
      status: options.status ?? "ACTIVE",
      statusEffectiveAt: new Date(),
    },
  });
  const employment = await tx.employment.create({
    data: {
      tenantId,
      employeeId: employee.id,
      companyId,
      orgUnitId: options.orgUnitId ?? null,
      positionId: options.positionId ?? null,
      employmentTypeId: options.employmentTypeId ?? null,
      startDate: new Date("2024-01-01T00:00:00.000Z"),
      status: options.status ?? "ACTIVE",
      statusEffectiveAt: new Date(),
    },
  });
  return { employee, employment, person };
}

async function seededCounts(code: string): Promise<string | null> {
  const tenant = await prisma.tenant.findUnique({
    where: { code },
    select: { id: true },
  });
  if (!tenant) return null;
  const [
    auditEvents,
    organizationUnits,
    positions,
    masterValues,
    reportingAssignments,
    employees,
  ] = await Promise.all([
    prisma.auditEvent.count({ where: { tenantId: tenant.id } }),
    prisma.organizationUnit.count({ where: { tenantId: tenant.id } }),
    prisma.position.count({ where: { tenantId: tenant.id } }),
    prisma.masterValue.count({ where: { tenantId: tenant.id } }),
    prisma.reportingAssignment.count({ where: { tenantId: tenant.id } }),
    prisma.employee.count({ where: { tenantId: tenant.id } }),
  ]);
  return JSON.stringify({
    auditEvents,
    organizationUnits,
    positions,
    masterValues,
    reportingAssignments,
    employees,
  });
}

beforeAll(async () => {
  seededStcBaseline = await seededCounts("STC");
  seededTcnBaseline = await seededCounts("TCN");
  const group = await prisma.group.create({
    data: { code: `TEST-ORG-GROUP-${runMarker}`, name: "W1.2 org test" },
  });
  groupId = group.id;
  const tenant = await prisma.tenant.create({
    data: {
      groupId: group.id,
      code: `TEST-ORG-TENANT-${runMarker}`,
      name: "W1.2 org test tenant",
    },
  });
  tenantId = tenant.id;
  const companyA = await prisma.company.create({
    data: { tenantId, groupId, code: `OA-${runMarker}`, name: "Company A" },
  });
  companyAId = companyA.id;
  const companyB = await prisma.company.create({
    data: { tenantId, groupId, code: `OB-${runMarker}`, name: "Company B" },
  });
  companyBId = companyB.id;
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
  await prisma.employment.deleteMany({ where: { tenantId } });
  await prisma.employee.deleteMany({ where: { tenantId } });
  await prisma.person.deleteMany({ where: { tenantId } });
  await prisma.position.deleteMany({ where: { tenantId } });
  await prisma.masterValue.deleteMany({ where: { tenantId } });
  await prisma.organizationUnit.deleteMany({ where: { tenantId } });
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

describe("org helpers", () => {
  const edges = [
    { id: "root", parentId: null },
    { id: "dept", parentId: "root" },
    { id: "team", parentId: "dept" },
    { id: "other", parentId: null },
  ];

  it("detects self, descendant and cyclic reparenting", () => {
    expect(wouldCreateCycle("root", null, edges)).toBe(false);
    expect(wouldCreateCycle("root", "other", edges)).toBe(false);
    expect(wouldCreateCycle("root", "root", edges)).toBe(true);
    expect(wouldCreateCycle("root", "dept", edges)).toBe(true);
    expect(wouldCreateCycle("root", "team", edges)).toBe(true);
    expect(wouldCreateCycle("team", "dept", edges)).toBe(false);
    expect(wouldCreateCycle("dept", "team", edges)).toBe(true);
  });

  it("computes depth and subtree height", () => {
    expect(computeUnitDepth("root", edges)).toBe(1);
    expect(computeUnitDepth("dept", edges)).toBe(2);
    expect(computeUnitDepth("team", edges)).toBe(3);
    expect(computeUnitDepth("missing", edges)).toBe(0);
    expect(computeSubtreeHeight("root", edges)).toBe(2);
    expect(computeSubtreeHeight("team", edges)).toBe(0);
  });

  it("assembles nested nodes with occupancy and promotes orphans", () => {
    const tree = buildOrgTree(
      [
        {
          id: "root",
          parentId: null,
          type: "DIVISION",
          name: "Engineering",
          code: "ENG",
          status: "ACTIVE",
        },
        {
          id: "dept",
          parentId: "root",
          type: "DEPARTMENT",
          name: "Platform",
          code: "PLATFORM",
          status: "ACTIVE",
        },
      ],
      new Map([["root", 2]]),
    );
    expect(tree).toHaveLength(1);
    expect(tree[0].orgUnitId).toBe("root");
    expect(tree[0].occupancyCount).toBe(2);
    expect(tree[0].children).toHaveLength(1);
    expect(tree[0].children[0].orgUnitId).toBe("dept");
    expect(tree[0].children[0].occupancyCount).toBe(0);
    const filtered = buildOrgTree(
      [
        {
          id: "dept",
          parentId: "missing-parent",
          type: "DEPARTMENT",
          name: "Platform",
          code: "PLATFORM",
          status: "ACTIVE",
        },
      ],
      new Map(),
    );
    expect(filtered).toHaveLength(1);
    expect(filtered[0].code).toBe("PLATFORM");
  });
});

describe("organization units", () => {
  it("creates a unit and writes ORG_UNIT_CREATED audit", async () => {
    await withRollback(async (tx) => {
      const actor = makeActor();
      const unit = await createOrgUnit(
        actor,
        {
          companyId: companyAId,
          type: "DIVISION",
          name: "Operations",
          code: `OPS-${ulid()}`,
        },
        tx,
      );
      expect(unit.status).toBe("ACTIVE");
      expect(unit.parentId).toBeNull();
      const audit = await tx.auditEvent.findFirst({
        where: { tenantId, entityId: unit.id, action: "ORG_UNIT_CREATED" },
      });
      expect(audit).not.toBeNull();
      expect((audit?.after as { code?: string }).code).toBe(unit.code);
    });
  });

  it("rejects duplicate code per tenant+company with 409", async () => {
    await withRollback(async (tx) => {
      const actor = makeActor();
      const code = `DUP-${ulid()}`;
      await createOrgUnit(
        actor,
        { companyId: companyAId, type: "DIVISION", name: "A", code },
        tx,
      );
      const error = await captureDomainError(
        createOrgUnit(
          actor,
          { companyId: companyAId, type: "TEAM", name: "B", code },
          tx,
        ),
      );
      expect(error.code).toBe("ORG_UNIT_CODE_CONFLICT");
      expect(error.httpStatus).toBe(409);
      const otherCompany = await createOrgUnit(
        actor,
        { companyId: companyBId, type: "TEAM", name: "B", code },
        tx,
      );
      expect(otherCompany.code).toBe(code);
    });
  });

  it("rejects a parent from another company", async () => {
    await withRollback(async (tx) => {
      const actor = makeActor();
      const parent = await createOrgUnit(
        actor,
        {
          companyId: companyAId,
          type: "DIVISION",
          name: "Parent",
          code: `P-${ulid()}`,
        },
        tx,
      );
      const error = await captureDomainError(
        createOrgUnit(
          actor,
          {
            companyId: companyBId,
            parentId: parent.id,
            type: "DEPARTMENT",
            name: "Child",
            code: `C-${ulid()}`,
          },
          tx,
        ),
      );
      expect(error.code).toBe("VALIDATION_FAILED");
      expect(error.httpStatus).toBe(422);
      expect(error.fields?.parentId).toBeDefined();
    });
  });

  it("enforces ORGANIZATION.max_org_depth (default 5)", async () => {
    await withRollback(async (tx) => {
      const actor = makeActor();
      let parentId: string | null = null;
      let deepestId = "";
      for (let depth = 1; depth <= 5; depth += 1) {
        const unit = await createOrgUnit(
          actor,
          {
            companyId: companyAId,
            parentId,
            type: depth === 1 ? "DIVISION" : "DEPARTMENT",
            name: `Level ${depth}`,
            code: `LVL-${depth}-${ulid()}`,
          },
          tx,
        );
        parentId = unit.id;
        deepestId = unit.id;
      }
      const error = await captureDomainError(
        createOrgUnit(
          actor,
          {
            companyId: companyAId,
            parentId: deepestId,
            type: "TEAM",
            name: "Level 6",
            code: `LVL-6-${ulid()}`,
          },
          tx,
        ),
      );
      expect(error.code).toBe("ORG_DEPTH_EXCEEDED");
      expect(error.httpStatus).toBe(422);
    });
  });

  it("detects reparent cycles and audits updates", async () => {
    await withRollback(async (tx) => {
      const actor = makeActor();
      const root = await createOrgUnit(
        actor,
        {
          companyId: companyAId,
          type: "DIVISION",
          name: "Root",
          code: `R-${ulid()}`,
        },
        tx,
      );
      const dept = await createOrgUnit(
        actor,
        {
          companyId: companyAId,
          parentId: root.id,
          type: "DEPARTMENT",
          name: "Dept",
          code: `D-${ulid()}`,
        },
        tx,
      );
      const team = await createOrgUnit(
        actor,
        {
          companyId: companyAId,
          parentId: dept.id,
          type: "TEAM",
          name: "Team",
          code: `T-${ulid()}`,
        },
        tx,
      );
      const cycleError = await captureDomainError(
        updateOrgUnit(actor, root.id, { parentId: team.id }, tx),
      );
      expect(cycleError.code).toBe("ORG_CYCLE_DETECTED");
      expect(cycleError.httpStatus).toBe(409);
      const selfError = await captureDomainError(
        updateOrgUnit(actor, root.id, { parentId: root.id }, tx),
      );
      expect(selfError.code).toBe("ORG_CYCLE_DETECTED");
      const moved = await updateOrgUnit(
        actor,
        team.id,
        { parentId: root.id },
        tx,
      );
      expect(moved.parentId).toBe(root.id);
      const audit = await tx.auditEvent.findFirst({
        where: { tenantId, entityId: team.id, action: "ORG_UNIT_UPDATED" },
      });
      expect(audit).not.toBeNull();
      expect((audit?.before as { parentId?: string }).parentId).toBe(dept.id);
      expect((audit?.after as { parentId?: string }).parentId).toBe(root.id);
    });
  });

  it("archives a unit while preserving employment references", async () => {
    await withRollback(async (tx) => {
      const actor = makeActor();
      const unit = await createOrgUnit(
        actor,
        {
          companyId: companyAId,
          type: "TEAM",
          name: "Keep History",
          code: `H-${ulid()}`,
        },
        tx,
      );
      const fixture = await createEmployeeFixture(tx, { orgUnitId: unit.id });
      const archived = await updateOrgUnit(
        actor,
        unit.id,
        { status: "ARCHIVED" },
        tx,
      );
      expect(archived.status).toBe("ARCHIVED");
      const employment = await tx.employment.findUnique({
        where: { id: fixture.employment.id },
      });
      expect(employment?.orgUnitId).toBe(unit.id);
    });
  });

  it("scopes the org tree by company and counts active occupancy", async () => {
    await withRollback(async (tx) => {
      const actor = makeActor();
      const unitA = await createOrgUnit(
        actor,
        {
          companyId: companyAId,
          type: "DIVISION",
          name: "Company A Root",
          code: `AR-${ulid()}`,
        },
        tx,
      );
      const unitB = await createOrgUnit(
        actor,
        {
          companyId: companyBId,
          type: "DIVISION",
          name: "Company B Root",
          code: `BR-${ulid()}`,
        },
        tx,
      );
      await createEmployeeFixture(tx, {
        companyId: companyAId,
        orgUnitId: unitA.id,
        status: "ACTIVE",
      });
      await createEmployeeFixture(tx, {
        companyId: companyAId,
        orgUnitId: unitA.id,
        status: "PROBATION",
      });
      await createEmployeeFixture(tx, {
        companyId: companyAId,
        orgUnitId: unitA.id,
        status: "TERMINATED",
      });
      const scopedActor = makeActor({ companyIds: [companyAId] });
      const tree = await getOrgTree(scopedActor, {}, tx);
      expect(tree.map((node) => node.orgUnitId)).toEqual([unitA.id]);
      expect(tree[0].occupancyCount).toBe(2);
      const rootTree = await getOrgTree(
        scopedActor,
        { rootUnitId: unitA.id },
        tx,
      );
      expect(rootTree).toHaveLength(1);
      const typeTree = await getOrgTree(scopedActor, { type: "DIVISION" }, tx);
      expect(typeTree.every((node) => node.type === "DIVISION")).toBe(true);
      const missingRoot = await captureDomainError(
        getOrgTree(scopedActor, { rootUnitId: unitB.id }, tx),
      );
      expect(missingRoot.code).toBe("NOT_FOUND");
      const denied = await capturePermissionError(
        getOrgTree(makeActor({ permissions: new Set() }), {}, tx),
      );
      expect(denied.code).toBe("FORBIDDEN_SCOPE");
    });
  });
});

describe("positions", () => {
  it("validates master references and audits create/update", async () => {
    await withRollback(async (tx) => {
      const actor = makeActor();
      const jobFamily = await upsertMasterValue(
        actor,
        { type: "JOB_FAMILY", code: `JF-${ulid()}`, name: "Engineering" },
        tx,
      );
      const level = await upsertMasterValue(
        actor,
        { type: "LEVEL", code: `L-${ulid()}`, name: "L1", rank: 1 },
        tx,
      );
      const grade = await upsertMasterValue(
        actor,
        { type: "GRADE", code: `G-${ulid()}`, name: "G1", rank: 1 },
        tx,
      );
      const unit = await createOrgUnit(
        actor,
        {
          companyId: companyAId,
          type: "TEAM",
          name: "Platform",
          code: `PL-${ulid()}`,
        },
        tx,
      );
      const wrongType = await captureDomainError(
        createPosition(
          actor,
          {
            companyId: companyAId,
            title: "Bad Ref",
            orgUnitId: unit.id,
            jobFamilyId: level.id,
          },
          tx,
        ),
      );
      expect(wrongType.code).toBe("VALIDATION_FAILED");
      expect(wrongType.httpStatus).toBe(422);
      expect(wrongType.fields?.jobFamilyId).toBeDefined();
      const wrongOrgUnit = await captureDomainError(
        createPosition(
          actor,
          {
            companyId: companyBId,
            title: "Bad Unit",
            orgUnitId: unit.id,
          },
          tx,
        ),
      );
      expect(wrongOrgUnit.code).toBe("VALIDATION_FAILED");
      const position = await createPosition(
        actor,
        {
          companyId: companyAId,
          title: "Software Engineer",
          orgUnitId: unit.id,
          jobFamilyId: jobFamily.id,
          levelId: level.id,
          gradeId: grade.id,
        },
        tx,
      );
      expect(position.status).toBe("ACTIVE");
      const createdAudit = await tx.auditEvent.findFirst({
        where: { tenantId, entityId: position.id, action: "POSITION_CREATED" },
      });
      expect(createdAudit).not.toBeNull();
      const fixture = await createEmployeeFixture(tx, {
        companyId: companyAId,
        orgUnitId: unit.id,
        positionId: position.id,
      });
      expect(fixture.employment.positionId).toBe(position.id);
      const listed = await listPositions(actor, { companyId: companyAId }, tx);
      const row = listed.find((item) => item.positionId === position.id);
      expect(row?.occupancyCount).toBe(1);
      const archived = await updatePosition(
        actor,
        position.id,
        { status: "ARCHIVED" },
        tx,
      );
      expect(archived.status).toBe("ARCHIVED");
      const updatedAudit = await tx.auditEvent.findFirst({
        where: { tenantId, entityId: position.id, action: "POSITION_UPDATED" },
      });
      expect(updatedAudit).not.toBeNull();
    });
  });

  it("rejects inactive master values and scopes position lists", async () => {
    await withRollback(async (tx) => {
      const actor = makeActor();
      const archivedLevel = await upsertMasterValue(
        actor,
        {
          type: "LEVEL",
          code: `LOFF-${ulid()}`,
          name: "Old Level",
          active: false,
        },
        tx,
      );
      const noRefs = await captureDomainError(
        createPosition(
          actor,
          {
            companyId: companyAId,
            title: "No Level",
            levelId: archivedLevel.id,
          },
          tx,
        ),
      );
      expect(noRefs.code).toBe("VALIDATION_FAILED");
      expect(noRefs.fields?.levelId).toBeDefined();
      const posB = await createPosition(
        actor,
        { companyId: companyBId, title: "Only B" },
        tx,
      );
      const posA = await createPosition(
        actor,
        { companyId: companyAId, title: "Only A" },
        tx,
      );
      const scoped = makeActor({ companyIds: [companyAId] });
      const list = await listPositions(scoped, {}, tx);
      expect(list.some((item) => item.positionId === posA.id)).toBe(true);
      expect(list.some((item) => item.positionId === posB.id)).toBe(false);
      const forbidden = await capturePermissionError(
        listPositions(scoped, { companyId: companyBId }, tx),
      );
      expect(forbidden.code).toBe("FORBIDDEN_SCOPE");
    });
  });
});

describe("master values", () => {
  it("upserts by tenant+type+code and audits every write", async () => {
    await withRollback(async (tx) => {
      const actor = makeActor();
      const code = `JF-${ulid()}`;
      const created = await upsertMasterValue(
        actor,
        { type: "JOB_FAMILY", code, name: "Engineering", rank: 1 },
        tx,
      );
      const updated = await upsertMasterValue(
        actor,
        { type: "JOB_FAMILY", code, name: "Engineering Updated", rank: 2 },
        tx,
      );
      expect(updated.id).toBe(created.id);
      expect(updated.name).toBe("Engineering Updated");
      const rows = await tx.masterValue.findMany({
        where: { tenantId, type: "JOB_FAMILY", code },
      });
      expect(rows).toHaveLength(1);
      const audits = await tx.auditEvent.findMany({
        where: {
          tenantId,
          entityId: created.id,
          action: "MASTER_VALUE_UPDATED",
        },
        orderBy: { occurredAt: "asc" },
      });
      expect(audits).toHaveLength(2);
      const parent = await upsertMasterValue(
        actor,
        { type: "LEVEL", code: `L1-${ulid()}`, name: "L1" },
        tx,
      );
      const child = await upsertMasterValue(
        actor,
        {
          type: "LEVEL",
          code: `L2-${ulid()}`,
          name: "L2",
          parentId: parent.id,
        },
        tx,
      );
      expect(child.parentId).toBe(parent.id);
      const wrongParent = await captureDomainError(
        upsertMasterValue(
          actor,
          {
            type: "LEVEL",
            code: `L3-${ulid()}`,
            name: "L3",
            parentId: created.id,
          },
          tx,
        ),
      );
      expect(wrongParent.code).toBe("VALIDATION_FAILED");
      expect(wrongParent.fields?.parentId).toBeDefined();
      const renamed = await updateMasterValue(
        actor,
        child.id,
        { name: "Level Two" },
        tx,
      );
      expect(renamed.name).toBe("Level Two");
    });
  });

  it("requires a whitelisted type when listing master values", async () => {
    await withRollback(async (tx) => {
      const actor = makeActor();
      const missing = await captureDomainError(listMasterValues(actor, {}, tx));
      expect(missing.code).toBe("VALIDATION_FAILED");
      const invalid = await captureDomainError(
        listMasterValues(actor, { type: "UNKNOWN" }, tx),
      );
      expect(invalid.code).toBe("VALIDATION_FAILED");
      const created = await upsertMasterValue(
        actor,
        { type: "GRADE", code: `G-${ulid()}`, name: "G1" },
        tx,
      );
      const values = await listMasterValues(actor, { type: "GRADE" }, tx);
      expect(values.some((value) => value.id === created.id)).toBe(true);
      expect(values.every((value) => value.type === "GRADE")).toBe(true);
    });
  });

  it("refuses to archive a master value in use by an active position", async () => {
    await withRollback(async (tx) => {
      const actor = makeActor();
      const jobFamily = await upsertMasterValue(
        actor,
        { type: "JOB_FAMILY", code: `JF-${ulid()}`, name: "In Use" },
        tx,
      );
      const position = await createPosition(
        actor,
        {
          companyId: companyAId,
          title: "Occupied Family",
          jobFamilyId: jobFamily.id,
        },
        tx,
      );
      const error = await captureDomainError(
        archiveMasterValue(actor, jobFamily.id, tx),
      );
      expect(error.code).toBe("MASTER_IN_USE");
      expect(error.httpStatus).toBe(409);
      await updatePosition(actor, position.id, { status: "ARCHIVED" }, tx);
      const archived = await archiveMasterValue(actor, jobFamily.id, tx);
      expect(archived.active).toBe(false);
    });
  });

  it("archives an EMPLOYMENT_STATUS master whose code is not an enum value", async () => {
    await withRollback(async (tx) => {
      const actor = makeActor();
      const custom = await upsertMasterValue(
        actor,
        {
          type: "EMPLOYMENT_STATUS",
          code: `CONTRACTOR-${ulid()}`,
          name: "Contractor",
        },
        tx,
      );
      const archived = await archiveMasterValue(actor, custom.id, tx);
      expect(archived.active).toBe(false);
    });
  });

  it("refuses to archive an employment status in use by an active employment", async () => {
    await withRollback(async (tx) => {
      const actor = makeActor();
      const status = await upsertMasterValue(
        actor,
        { type: "EMPLOYMENT_STATUS", code: "ACTIVE", name: "Active" },
        tx,
      );
      await createEmployeeFixture(tx, { status: "ACTIVE" });
      const error = await captureDomainError(
        archiveMasterValue(actor, status.id, tx),
      );
      expect(error.code).toBe("MASTER_IN_USE");
      expect(error.httpStatus).toBe(409);
    });
  });

  it("refuses to archive an employment type in use by an active employment", async () => {
    await withRollback(async (tx) => {
      const actor = makeActor();
      const employmentType = await upsertMasterValue(
        actor,
        { type: "EMPLOYMENT_TYPE", code: `FT-${ulid()}`, name: "Full Time" },
        tx,
      );
      await createEmployeeFixture(tx, {
        employmentTypeId: employmentType.id,
        status: "ACTIVE",
      });
      const error = await captureDomainError(
        archiveMasterValue(actor, employmentType.id, tx),
      );
      expect(error.code).toBe("MASTER_IN_USE");
      expect(error.httpStatus).toBe(409);
    });
  });
});
