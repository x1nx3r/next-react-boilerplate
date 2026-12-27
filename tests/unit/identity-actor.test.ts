import { describe, expect, it } from "vitest";
import {
  canHoldSession,
  hasPermission,
  isEffective,
  resolveCompanyIds,
  resolveCompanyWideIds,
  resolvePermissionSet,
  sessionDenialReason,
  type ActorScope,
  type RoleAssignmentInput,
} from "@/lib/identity/actor-core";

const now = new Date("2026-06-01T12:00:00.000Z");
const past = new Date("2025-01-01T00:00:00.000Z");
const future = new Date("2027-01-01T00:00:00.000Z");

function assignment(
  code: string,
  keys: string[],
  overrides: Partial<RoleAssignmentInput> = {},
): RoleAssignmentInput {
  return {
    effectiveFrom: past,
    effectiveTo: null,
    role: {
      code,
      tenantId: null,
      permissions: keys.map((key) => ({ permission: { key } })),
    },
    ...overrides,
  };
}

function scope(
  scopeType: ActorScope["scopeType"],
  overrides: Partial<ActorScope> = {},
): ActorScope {
  return {
    scopeType,
    companyId: null,
    orgUnitId: null,
    effectiveFrom: past,
    effectiveTo: null,
    ...overrides,
  };
}

describe("isEffective", () => {
  it("accepts windows covering now", () => {
    expect(isEffective({ effectiveFrom: past, effectiveTo: null }, now)).toBe(
      true,
    );
    expect(isEffective({ effectiveFrom: past, effectiveTo: future }, now)).toBe(
      true,
    );
  });

  it("rejects expired and future windows", () => {
    expect(isEffective({ effectiveFrom: past, effectiveTo: past }, now)).toBe(
      false,
    );
    expect(isEffective({ effectiveFrom: future, effectiveTo: null }, now)).toBe(
      false,
    );
  });
});

describe("resolvePermissionSet", () => {
  it("unions effective roles and ignores expired assignments", () => {
    const permissions = resolvePermissionSet({
      userTenantId: "tenant-stc",
      now,
      assignments: [
        assignment("HRIS-ROLE-007", [
          "hris.employee.read",
          "hris.leave.approve",
        ]),
        assignment("HRIS-ROLE-008", ["hris.self.read"], {
          effectiveFrom: past,
          effectiveTo: past,
        }),
        assignment("HRIS-ROLE-009", ["hris.payroll.finance.signoff"], {
          effectiveFrom: future,
        }),
      ],
    });
    expect(permissions).toEqual(
      new Set(["hris.employee.read", "hris.leave.approve"]),
    );
  });

  it("allows system roles and matching tenant roles only", () => {
    const permissions = resolvePermissionSet({
      userTenantId: "tenant-stc",
      now,
      assignments: [
        assignment("SYS", ["hris.self.read"], {
          role: {
            code: "SYS",
            tenantId: null,
            permissions: [{ permission: { key: "hris.self.read" } }],
          },
        }),
        assignment("TENANT-ROLE", ["hris.leave.approve"], {
          role: {
            code: "LEAVE_HR_HEAD",
            tenantId: "tenant-stc",
            permissions: [{ permission: { key: "hris.leave.approve" } }],
          },
        }),
        assignment("OTHER-TENANT", ["hris.export"], {
          role: {
            code: "OTHER",
            tenantId: "tenant-tcn",
            permissions: [{ permission: { key: "hris.export" } }],
          },
        }),
      ],
    });
    expect(permissions).toEqual(
      new Set(["hris.self.read", "hris.leave.approve"]),
    );
  });

  it("returns an empty set when nothing matches (fail closed)", () => {
    const permissions = resolvePermissionSet({
      userTenantId: "tenant-stc",
      now,
      assignments: [],
    });
    expect(permissions.size).toBe(0);
  });
});

describe("resolveCompanyIds", () => {
  it("collects direct company scopes and deduplicates", () => {
    const ids = resolveCompanyIds({
      now,
      tenantCompanyIds: ["stc"],
      scopes: [
        scope("OWN", { companyId: "stc" }),
        scope("COMPANY", { companyId: "stc" }),
        scope("COMPANY", { companyId: "tcn" }),
      ],
    });
    expect(ids).toEqual(["stc", "tcn"]);
  });

  it("expands TENANT and GROUP scopes", () => {
    const ids = resolveCompanyIds({
      now,
      tenantCompanyIds: ["stc"],
      groupCompanyIds: ["stc", "tcn", "tcl"],
      scopes: [scope("GROUP")],
    });
    expect(ids).toEqual(["stc", "tcl", "tcn"]);

    const tenantIds = resolveCompanyIds({
      now,
      tenantCompanyIds: ["stc", "stc-two"],
      scopes: [scope("TENANT")],
    });
    expect(tenantIds).toEqual(["stc", "stc-two"]);
  });

  it("ignores expired scopes", () => {
    const ids = resolveCompanyIds({
      now,
      tenantCompanyIds: ["stc"],
      scopes: [scope("COMPANY", { companyId: "stc", effectiveTo: past })],
    });
    expect(ids).toEqual([]);
  });
});

describe("resolveCompanyWideIds", () => {
  it("excludes narrow scopes from company-wide coverage", () => {
    const ids = resolveCompanyWideIds({
      now,
      companyIds: ["stc"],
      scopes: [
        scope("OWN", { companyId: "stc" }),
        scope("DIRECT_REPORTS", { companyId: "stc" }),
        scope("DEPARTMENT", { companyId: "stc", orgUnitId: "dept-1" }),
      ],
    });
    expect(ids).toEqual([]);
  });

  it("includes effective COMPANY, TENANT and GROUP scopes", () => {
    expect(
      resolveCompanyWideIds({
        now,
        companyIds: ["stc", "tcn"],
        scopes: [scope("COMPANY", { companyId: "stc" })],
      }),
    ).toEqual(["stc"]);
    expect(
      resolveCompanyWideIds({
        now,
        companyIds: ["stc", "tcn"],
        scopes: [scope("TENANT")],
      }),
    ).toEqual(["stc", "tcn"]);
    expect(
      resolveCompanyWideIds({
        now,
        companyIds: ["stc", "tcn", "tcl"],
        scopes: [scope("GROUP")],
      }),
    ).toEqual(["stc", "tcl", "tcn"]);
  });

  it("ignores expired and future scopes", () => {
    expect(
      resolveCompanyWideIds({
        now,
        companyIds: ["stc"],
        scopes: [
          scope("COMPANY", { companyId: "stc", effectiveTo: past }),
          scope("TENANT", { effectiveFrom: future }),
        ],
      }),
    ).toEqual([]);
  });
});

describe("session status gate", () => {
  it("allows only ACTIVE users to hold a session", () => {
    expect(canHoldSession("ACTIVE")).toBe(true);
    expect(canHoldSession("PENDING_ACTIVATION")).toBe(false);
    expect(canHoldSession("SUSPENDED")).toBe(false);
    expect(canHoldSession("REVOKED")).toBe(false);
    expect(canHoldSession("pending")).toBe(false);
  });

  it("maps denial reasons for non-active statuses", () => {
    expect(sessionDenialReason("ACTIVE")).toBeNull();
    expect(sessionDenialReason("PENDING_ACTIVATION")).toBe("ACCOUNT_PENDING");
    expect(sessionDenialReason("SUSPENDED")).toBe("ACCOUNT_SUSPENDED");
    expect(sessionDenialReason("REVOKED")).toBe("ACCOUNT_REVOKED");
    expect(sessionDenialReason("anything-else")).toBe("ACCOUNT_INACTIVE");
  });
});

describe("hasPermission", () => {
  it("checks the effective set and denies absent tokens", () => {
    const actor = {
      permissions: new Set(["hris.employee.read"]),
    };
    expect(hasPermission(actor, "hris.employee.read")).toBe(true);
    expect(hasPermission(actor, "hris.employee.update")).toBe(false);
  });
});
