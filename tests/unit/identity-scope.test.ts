import { describe, expect, it, vi } from "vitest";
import { PermissionError } from "@/lib/identity/authorize";
import {
  assertEmployeeInScope,
  buildEmployeeScopeWhere,
  collectOrgSubtreeIds,
  employeeScopeWhere,
  getAllowedTenantIds,
  getDirectReportEmployeeIds,
  getOrgSubtreeIds,
  resolveActorEmployeeId,
  scopeMatches,
  type ScopeActor,
  type ScopeDb,
} from "@/lib/identity/scope";
import type { ActorScope, ScopeTypeValue } from "@/lib/identity/actor-core";

const PAST = new Date("2020-01-01T00:00:00.000Z");
const FUTURE = new Date("2099-01-01T00:00:00.000Z");

function makeScope(
  scopeType: ScopeTypeValue,
  overrides: Partial<ActorScope> = {},
): ActorScope {
  return {
    scopeType,
    companyId: "company-1",
    orgUnitId: null,
    effectiveFrom: PAST,
    effectiveTo: null,
    ...overrides,
  };
}

function makeActor(overrides: Partial<ScopeActor> = {}): ScopeActor {
  return {
    userId: "user-1",
    tenantId: "tenant-1",
    companyIds: ["company-1"],
    scopes: [makeScope("OWN")],
    ...overrides,
  };
}

function fakeDb(overrides: Record<string, unknown> = {}): ScopeDb {
  return {
    user: { findUnique: vi.fn() },
    employee: { findFirst: vi.fn() },
    reportingAssignment: { findMany: vi.fn() },
    organizationUnit: { findUnique: vi.fn(), findMany: vi.fn() },
    company: { findMany: vi.fn() },
    ...overrides,
  } as unknown as ScopeDb;
}

describe("collectOrgSubtreeIds", () => {
  const units = [
    { id: "root", parentId: null },
    { id: "dept", parentId: "root" },
    { id: "team", parentId: "dept" },
    { id: "other", parentId: null },
    { id: "other-team", parentId: "other" },
  ];

  it("returns the root and all descendants", () => {
    expect(collectOrgSubtreeIds("root", units)).toEqual([
      "root",
      "dept",
      "team",
    ]);
    expect(collectOrgSubtreeIds("dept", units)).toEqual(["dept", "team"]);
    expect(collectOrgSubtreeIds("team", units)).toEqual(["team"]);
  });

  it("fails closed for an unknown root and survives cycles", () => {
    expect(collectOrgSubtreeIds("missing", units)).toEqual([]);
    expect(
      collectOrgSubtreeIds("a", [
        { id: "a", parentId: "b" },
        { id: "b", parentId: "a" },
      ]),
    ).toEqual(["a", "b"]);
  });
});

describe("getAllowedTenantIds", () => {
  it("fails closed without actor, tenant or effective scopes", async () => {
    expect(await getAllowedTenantIds(null)).toEqual([]);
    expect(
      await getAllowedTenantIds(makeActor({ tenantId: "", scopes: [] })),
    ).toEqual([]);
    expect(await getAllowedTenantIds(makeActor({ scopes: [] }))).toEqual([]);
    expect(
      await getAllowedTenantIds(
        makeActor({ scopes: [makeScope("TENANT", { effectiveTo: PAST })] }),
      ),
    ).toEqual([]);
  });
  it("binds non-group scopes to the home tenant", async () => {
    const companyFindMany = vi.fn();
    const db = fakeDb({ company: { findMany: companyFindMany } });
    expect(
      await getAllowedTenantIds(
        makeActor({ scopes: [makeScope("TENANT", { companyId: null })] }),
        db,
      ),
    ).toEqual(["tenant-1"]);
    expect(companyFindMany).not.toHaveBeenCalled();
  });
  it("includes every tenant that owns a group company for GROUP scope", async () => {
    const companyFindMany = vi
      .fn()
      .mockResolvedValue([
        { tenantId: "tenant-1" },
        { tenantId: "tenant-2" },
        { tenantId: "tenant-2" },
      ]);
    const db = fakeDb({ company: { findMany: companyFindMany } });
    expect(
      await getAllowedTenantIds(
        makeActor({
          companyIds: ["company-1", "company-2"],
          scopes: [makeScope("GROUP", { companyId: null })],
        }),
        db,
      ),
    ).toEqual(["tenant-1", "tenant-2"]);
  });
});
describe("buildEmployeeScopeWhere", () => {
  it("always includes tenantId and fails closed for missing tenant", () => {
    expect(buildEmployeeScopeWhere({ tenantId: null, branches: [] })).toEqual({
      id: { in: [] },
    });
    expect(buildEmployeeScopeWhere({ tenantId: "", branches: [] })).toEqual({
      id: { in: [] },
    });
    expect(
      buildEmployeeScopeWhere({ tenantId: "tenant-1", branches: [] }),
    ).toEqual({ tenantId: "tenant-1", id: { in: [] } });
  });

  it("builds OWN, direct report, department and company branches", () => {
    expect(
      buildEmployeeScopeWhere({
        tenantId: "tenant-1",
        branches: [{ kind: "employee", employeeId: "emp-self" }],
      }),
    ).toEqual({
      AND: [{ tenantId: "tenant-1" }, { OR: [{ id: "emp-self" }] }],
    });

    expect(
      buildEmployeeScopeWhere({
        tenantId: "tenant-1",
        branches: [
          { kind: "employees", employeeIds: ["emp-a", "emp-b"] },
          {
            kind: "department",
            orgUnitIds: ["root", "team"],
            companyId: "company-1",
          },
          { kind: "companies", companyIds: ["company-1"] },
        ],
      }),
    ).toEqual({
      AND: [
        { tenantId: "tenant-1" },
        {
          OR: [
            { id: { in: ["emp-a", "emp-b"] } },
            {
              employment: {
                is: {
                  orgUnitId: { in: ["root", "team"] },
                  tenantId: "tenant-1",
                  companyId: "company-1",
                },
              },
            },
            { companyId: { in: ["company-1"] } },
          ],
        },
      ],
    });
  });

  it("ignores empty branches and fails closed when none remain", () => {
    expect(
      buildEmployeeScopeWhere({
        tenantId: "tenant-1",
        branches: [
          { kind: "employees", employeeIds: [] },
          { kind: "companies", companyIds: [] },
          { kind: "department", orgUnitIds: [] },
        ],
      }),
    ).toEqual({ tenantId: "tenant-1", id: { in: [] } });
  });
});

describe("resolveActorEmployeeId", () => {
  it("matches Person.personalEmail case-insensitively within the tenant", async () => {
    const userFindUnique = vi.fn().mockResolvedValue({
      email: "Employee@Example.com",
      tenantId: "tenant-1",
    });
    const employeeFindFirst = vi.fn().mockResolvedValue({ id: "emp-1" });
    const db = fakeDb({
      user: { findUnique: userFindUnique },
      employee: { findFirst: employeeFindFirst },
    });

    const id = await resolveActorEmployeeId(
      { userId: "user-1", tenantId: "tenant-1" },
      db,
    );

    expect(id).toBe("emp-1");
    expect(userFindUnique).toHaveBeenCalledWith({
      where: { id: "user-1" },
      select: { email: true, tenantId: true },
    });
    expect(employeeFindFirst).toHaveBeenCalledWith({
      where: {
        tenantId: "tenant-1",
        person: {
          tenantId: "tenant-1",
          personalEmail: {
            equals: "Employee@Example.com",
            mode: "insensitive",
          },
        },
      },
      select: { id: true },
      orderBy: { createdAt: "asc" },
    });
  });

  it("returns null for missing user, cross-tenant user or missing actor", async () => {
    const employeeFindFirst = vi.fn();
    const db = fakeDb({
      user: { findUnique: vi.fn().mockResolvedValue(null) },
      employee: { findFirst: employeeFindFirst },
    });
    expect(
      await resolveActorEmployeeId(
        { userId: "user-1", tenantId: "tenant-1" },
        db,
      ),
    ).toBeNull();
    expect(employeeFindFirst).not.toHaveBeenCalled();

    const otherTenantDb = fakeDb({
      user: {
        findUnique: vi
          .fn()
          .mockResolvedValue({ email: "a@example.com", tenantId: "tenant-2" }),
      },
      employee: { findFirst: employeeFindFirst },
    });
    expect(
      await resolveActorEmployeeId(
        { userId: "user-1", tenantId: "tenant-1" },
        otherTenantDb,
      ),
    ).toBeNull();
    expect(employeeFindFirst).not.toHaveBeenCalled();
    expect(await resolveActorEmployeeId(null, db)).toBeNull();
  });
});

describe("getDirectReportEmployeeIds", () => {
  it("returns deduplicated active PRIMARY direct reports", async () => {
    const userFindUnique = vi.fn().mockResolvedValue({
      email: "manager@example.com",
      tenantId: "tenant-1",
    });
    const employeeFindFirst = vi.fn().mockResolvedValue({ id: "emp-mgr" });
    const reportingFindMany = vi
      .fn()
      .mockResolvedValue([
        { employeeId: "emp-a" },
        { employeeId: "emp-b" },
        { employeeId: "emp-a" },
      ]);
    const db = fakeDb({
      user: { findUnique: userFindUnique },
      employee: { findFirst: employeeFindFirst },
      reportingAssignment: { findMany: reportingFindMany },
    });

    const ids = await getDirectReportEmployeeIds(
      { userId: "user-mgr", tenantId: "tenant-1" },
      db,
    );

    expect(ids).toEqual(["emp-a", "emp-b"]);
    expect(reportingFindMany).toHaveBeenCalledWith(
      expect.objectContaining({
        where: expect.objectContaining({
          tenantId: "tenant-1",
          managerEmployeeId: "emp-mgr",
          type: "PRIMARY",
          effectiveFrom: { lte: expect.any(Date) },
          OR: [
            { effectiveTo: null },
            { effectiveTo: { gt: expect.any(Date) } },
          ],
        }),
        select: { employeeId: true },
      }),
    );
  });

  it("returns an empty list when the actor has no employee record", async () => {
    const reportingFindMany = vi.fn();
    const db = fakeDb({
      user: { findUnique: vi.fn().mockResolvedValue(null) },
      reportingAssignment: { findMany: reportingFindMany },
    });
    expect(
      await getDirectReportEmployeeIds(
        { userId: "user-1", tenantId: "tenant-1" },
        db,
      ),
    ).toEqual([]);
    expect(reportingFindMany).not.toHaveBeenCalled();
  });
});

describe("getOrgSubtreeIds", () => {
  it("loads tenant org units and returns the subtree", async () => {
    const orgFindUnique = vi.fn().mockResolvedValue({ tenantId: "tenant-1" });
    const orgFindMany = vi.fn().mockResolvedValue([
      { id: "root", parentId: null },
      { id: "child", parentId: "root" },
      { id: "other", parentId: null },
    ]);
    const db = fakeDb({
      organizationUnit: { findUnique: orgFindUnique, findMany: orgFindMany },
    });

    const ids = await getOrgSubtreeIds("root", db);
    expect(ids).toEqual(["root", "child"]);
    expect(orgFindMany).toHaveBeenCalledWith({
      where: { tenantId: "tenant-1" },
      select: { id: true, parentId: true },
    });
  });

  it("returns empty for a missing org unit or empty id", async () => {
    const orgFindMany = vi.fn();
    const db = fakeDb({
      organizationUnit: {
        findUnique: vi.fn().mockResolvedValue(null),
        findMany: orgFindMany,
      },
    });
    expect(await getOrgSubtreeIds("missing", db)).toEqual([]);
    expect(await getOrgSubtreeIds("", db)).toEqual([]);
    expect(orgFindMany).not.toHaveBeenCalled();
  });
});

describe("employeeScopeWhere", () => {
  it("fails closed without an actor, tenant or effective scope", async () => {
    expect(await employeeScopeWhere(null)).toEqual({ id: { in: [] } });
    expect(
      await employeeScopeWhere(makeActor({ tenantId: "", scopes: [] })),
    ).toEqual({ id: { in: [] } });
    expect(await employeeScopeWhere(makeActor({ scopes: [] }))).toEqual({
      tenantId: "tenant-1",
      id: { in: [] },
    });
    expect(
      await employeeScopeWhere(
        makeActor({ scopes: [makeScope("OWN", { effectiveTo: PAST })] }),
      ),
    ).toEqual({ tenantId: "tenant-1", id: { in: [] } });
    expect(
      await employeeScopeWhere(
        makeActor({ scopes: [makeScope("OWN", { effectiveFrom: FUTURE })] }),
      ),
    ).toEqual({ tenantId: "tenant-1", id: { in: [] } });
  });

  it("resolves OWN to the actor's own employee id", async () => {
    const userFindUnique = vi.fn().mockResolvedValue({
      email: "employee@example.com",
      tenantId: "tenant-1",
    });
    const employeeFindFirst = vi.fn().mockResolvedValue({ id: "emp-self" });
    const db = fakeDb({
      user: { findUnique: userFindUnique },
      employee: { findFirst: employeeFindFirst },
    });

    const where = await employeeScopeWhere(
      makeActor({ scopes: [makeScope("OWN")] }),
      db,
    );
    expect(where).toEqual({
      AND: [{ tenantId: "tenant-1" }, { OR: [{ id: "emp-self" }] }],
    });
  });

  it("fails closed when OWN cannot resolve the actor employee", async () => {
    const db = fakeDb({
      user: { findUnique: vi.fn().mockResolvedValue(null) },
    });
    expect(
      await employeeScopeWhere(makeActor({ scopes: [makeScope("OWN")] }), db),
    ).toEqual({ tenantId: "tenant-1", id: { in: [] } });
  });

  it("resolves DIRECT_REPORTS from active PRIMARY assignments", async () => {
    const db = fakeDb({
      user: {
        findUnique: vi.fn().mockResolvedValue({
          email: "manager@example.com",
          tenantId: "tenant-1",
        }),
      },
      employee: { findFirst: vi.fn().mockResolvedValue({ id: "emp-mgr" }) },
      reportingAssignment: {
        findMany: vi
          .fn()
          .mockResolvedValue([
            { employeeId: "emp-a" },
            { employeeId: "emp-b" },
          ]),
      },
    });

    const where = await employeeScopeWhere(
      makeActor({ scopes: [makeScope("DIRECT_REPORTS")] }),
      db,
    );
    expect(where).toEqual({
      AND: [
        { tenantId: "tenant-1" },
        { OR: [{ id: { in: ["emp-a", "emp-b"] } }] },
      ],
    });
  });

  it("resolves DEPARTMENT to the Employment org-unit subtree and company", async () => {
    const db = fakeDb({
      organizationUnit: {
        findUnique: vi.fn().mockResolvedValue({ tenantId: "tenant-1" }),
        findMany: vi.fn().mockResolvedValue([
          { id: "root", parentId: null },
          { id: "child", parentId: "root" },
          { id: "other", parentId: null },
        ]),
      },
    });

    const where = await employeeScopeWhere(
      makeActor({
        scopes: [
          makeScope("DEPARTMENT", {
            orgUnitId: "root",
            companyId: "company-1",
          }),
        ],
      }),
      db,
    );
    expect(where).toEqual({
      AND: [
        { tenantId: "tenant-1" },
        {
          OR: [
            {
              employment: {
                is: {
                  orgUnitId: { in: ["root", "child"] },
                  tenantId: "tenant-1",
                  companyId: "company-1",
                },
              },
            },
          ],
        },
      ],
    });
  });

  it("resolves COMPANY/TENANT/GROUP to the allowed company ids", async () => {
    const companyScope = await employeeScopeWhere(
      makeActor({
        companyIds: ["company-1", "company-2"],
        scopes: [makeScope("COMPANY", { companyId: "company-1" })],
      }),
    );
    expect(companyScope).toEqual({
      AND: [
        { tenantId: "tenant-1" },
        {
          OR: [{ companyId: { in: ["company-1"] }, tenantId: "tenant-1" }],
        },
      ],
    });

    const tenantScope = await employeeScopeWhere(
      makeActor({
        companyIds: ["company-1", "company-2"],
        scopes: [makeScope("TENANT", { companyId: null })],
      }),
    );
    expect(tenantScope).toEqual({
      AND: [
        { tenantId: "tenant-1" },
        {
          OR: [
            {
              companyId: { in: ["company-1", "company-2"] },
              tenantId: "tenant-1",
            },
          ],
        },
      ],
    });

    const companyFindMany = vi
      .fn()
      .mockResolvedValue([
        { tenantId: "tenant-1" },
        { tenantId: "tenant-2" },
        { tenantId: "tenant-3" },
      ]);
    const groupDb = fakeDb({ company: { findMany: companyFindMany } });
    const groupScope = await employeeScopeWhere(
      makeActor({
        companyIds: ["company-1", "company-9"],
        scopes: [makeScope("GROUP", { companyId: null })],
      }),
      groupDb,
    );
    expect(groupScope).toEqual({
      AND: [
        { tenantId: { in: ["tenant-1", "tenant-2", "tenant-3"] } },
        { OR: [{ companyId: { in: ["company-1", "company-9"] } }] },
      ],
    });
    expect(companyFindMany).toHaveBeenCalledWith({
      where: { id: { in: ["company-1", "company-9"] } },
      select: { tenantId: true },
    });
  });

  it("OR-combines multiple effective scopes", async () => {
    const db = fakeDb({
      user: {
        findUnique: vi.fn().mockResolvedValue({
          email: "employee@example.com",
          tenantId: "tenant-1",
        }),
      },
      employee: { findFirst: vi.fn().mockResolvedValue({ id: "emp-self" }) },
    });

    const where = await employeeScopeWhere(
      makeActor({
        scopes: [
          makeScope("OWN"),
          makeScope("COMPANY", { companyId: "company-1" }),
        ],
      }),
      db,
    );
    expect(where).toEqual({
      AND: [
        { tenantId: "tenant-1" },
        {
          OR: [
            { id: "emp-self" },
            { companyId: { in: ["company-1"] }, tenantId: "tenant-1" },
          ],
        },
      ],
    });
  });
});

describe("assertEmployeeInScope", () => {
  it("resolves when the employee is inside the scoped query", async () => {
    const userFindUnique = vi.fn().mockResolvedValue({
      email: "employee@example.com",
      tenantId: "tenant-1",
    });
    const employeeFindFirst = vi
      .fn()
      .mockResolvedValueOnce({ id: "emp-self" })
      .mockResolvedValueOnce({ id: "emp-self" });
    const db = fakeDb({
      user: { findUnique: userFindUnique },
      employee: { findFirst: employeeFindFirst },
    });

    await expect(
      assertEmployeeInScope(makeActor(), "emp-self", db),
    ).resolves.toBeUndefined();
  });

  it("throws FORBIDDEN_SCOPE when the employee is outside scope", async () => {
    const db = fakeDb({
      user: {
        findUnique: vi.fn().mockResolvedValue({
          email: "employee@example.com",
          tenantId: "tenant-1",
        }),
      },
      employee: {
        findFirst: vi
          .fn()
          .mockResolvedValueOnce({ id: "emp-self" })
          .mockResolvedValueOnce(null),
      },
    });

    try {
      await assertEmployeeInScope(makeActor(), "emp-other", db);
      throw new Error("Expected FORBIDDEN_SCOPE");
    } catch (error) {
      expect(error).toBeInstanceOf(PermissionError);
      expect((error as PermissionError).code).toBe("FORBIDDEN_SCOPE");
      expect((error as PermissionError).status).toBe(403);
    }
  });

  it("throws FORBIDDEN_SCOPE for missing actor or employee id", async () => {
    await expect(assertEmployeeInScope(null, "emp-1")).rejects.toBeInstanceOf(
      PermissionError,
    );
    await expect(assertEmployeeInScope(makeActor(), "")).rejects.toBeInstanceOf(
      PermissionError,
    );
  });
});

describe("scopeMatches", () => {
  it("matches company, tenant and group scope targets", () => {
    const companyActor = makeActor({
      companyIds: ["company-1"],
      scopes: [makeScope("COMPANY", { companyId: "company-1" })],
    });
    expect(scopeMatches(companyActor, { companyId: "company-1" })).toBe(true);
    expect(scopeMatches(companyActor, { companyId: "company-2" })).toBe(false);
    expect(
      scopeMatches(companyActor, {
        tenantId: "tenant-1",
        companyId: "company-1",
      }),
    ).toBe(true);
    expect(
      scopeMatches(companyActor, {
        tenantId: "tenant-2",
        companyId: "company-1",
      }),
    ).toBe(false);

    const tenantActor = makeActor({
      companyIds: ["company-1", "company-2"],
      scopes: [makeScope("TENANT", { companyId: null })],
    });
    expect(scopeMatches(tenantActor, {})).toBe(true);
    expect(scopeMatches(tenantActor, { companyId: "company-2" })).toBe(true);
    expect(scopeMatches(tenantActor, { tenantId: "tenant-2" })).toBe(false);

    const groupActor = makeActor({
      companyIds: ["company-1", "company-2"],
      scopes: [makeScope("GROUP", { companyId: null })],
    });
    expect(
      scopeMatches(groupActor, {
        tenantId: "tenant-2",
        companyId: "company-2",
      }),
    ).toBe(true);
    expect(
      scopeMatches(groupActor, {
        tenantId: "tenant-2",
        companyId: "company-9",
      }),
    ).toBe(false);
    expect(scopeMatches(groupActor, { tenantId: "tenant-2" })).toBe(false);
    expect(scopeMatches(groupActor, { tenantId: "tenant-1" })).toBe(true);
    expect(
      scopeMatches(
        { ...groupActor, allowedTenantIds: ["tenant-1", "tenant-2"] },
        { tenantId: "tenant-2" },
      ),
    ).toBe(true);
  });

  it("matches DEPARTMENT org units by exact node only", () => {
    const deptActor = makeActor({
      scopes: [
        makeScope("DEPARTMENT", { orgUnitId: "root", companyId: "company-1" }),
      ],
    });
    expect(scopeMatches(deptActor, { orgUnitId: "root" })).toBe(true);
    expect(
      scopeMatches(deptActor, { orgUnitId: "root", companyId: "company-1" }),
    ).toBe(true);
    expect(scopeMatches(deptActor, { orgUnitId: "child" })).toBe(false);
    expect(scopeMatches(deptActor, { companyId: "company-1" })).toBe(false);
  });

  it("does not cover non-employee resources with OWN or DIRECT_REPORTS", () => {
    expect(
      scopeMatches(makeActor({ scopes: [makeScope("OWN")] }), {
        companyId: "company-1",
      }),
    ).toBe(false);
    expect(
      scopeMatches(makeActor({ scopes: [makeScope("DIRECT_REPORTS")] }), {
        orgUnitId: "root",
      }),
    ).toBe(false);
  });

  it("fails closed for missing actor, missing or expired scopes", () => {
    expect(scopeMatches(null, {})).toBe(false);
    expect(scopeMatches(makeActor({ scopes: [] }), {})).toBe(false);
    expect(
      scopeMatches(
        makeActor({ scopes: [makeScope("TENANT", { effectiveTo: PAST })] }),
        {},
      ),
    ).toBe(false);
  });
});
