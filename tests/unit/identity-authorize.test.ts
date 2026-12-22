import { describe, expect, it } from "vitest";
import {
  PermissionError,
  assertTenant,
  can,
  hasAll,
  hasAny,
  requirePermission,
  type AuthorizeActor,
  type PermissionErrorCode,
} from "@/lib/identity/authorize";
import {
  permissionKeysForRole,
  validateRolePresets,
} from "@/lib/identity/permission-registry";

function actor(
  permissions: string[] = [],
  overrides: Partial<AuthorizeActor> = {},
): AuthorizeActor {
  return {
    tenantId: "tenant-stc",
    companyIds: ["company-stc"],
    permissions: new Set(permissions),
    ...overrides,
  };
}

function expectPermissionError(
  fn: () => unknown,
  code: PermissionErrorCode,
): PermissionError {
  try {
    fn();
  } catch (error) {
    expect(error).toBeInstanceOf(PermissionError);
    const permissionError = error as PermissionError;
    expect(permissionError.code).toBe(code);
    expect(permissionError.status).toBe(403);
    expect(permissionError.httpStatus).toBe(403);
    return permissionError;
  }
  throw new Error(`Expected PermissionError(${code})`);
}

describe("can", () => {
  it("allows a known token held by the actor", () => {
    const subject = actor(["hris.employee.read"]);
    expect(can(subject, "hris.employee.read")).toBe(true);
    expect(can(subject, "hris.employee.update")).toBe(false);
  });

  it("denies unknown tokens even when present in the permission set", () => {
    const subject = actor(["hris.not.a.real.token"]);
    expect(can(subject, "hris.not.a.real.token")).toBe(false);
    expect(can(subject, "not-a-token")).toBe(false);
  });

  it("fails closed for missing actors or permission sets", () => {
    expect(can(null, "hris.employee.read")).toBe(false);
    expect(can(undefined, "hris.employee.read")).toBe(false);
    expect(
      can(
        { tenantId: "tenant-stc" } as unknown as AuthorizeActor,
        "hris.employee.read",
      ),
    ).toBe(false);
    expect(
      can(
        { permissions: null } as unknown as AuthorizeActor,
        "hris.employee.read",
      ),
    ).toBe(false);
  });

  it("accepts array permissions for navigation-style users", () => {
    const navUser = { permissions: ["hris.identity.user.read"] };
    expect(can(navUser, "hris.identity.user.read")).toBe(true);
    expect(can(navUser, "hris.identity.role.read")).toBe(false);
  });

  it("checks tenant and company scope when a resource is supplied", () => {
    const subject = actor(["hris.employee.read"], {
      companyIds: ["company-stc"],
    });
    expect(
      can(subject, "hris.employee.read", {
        tenantId: "tenant-stc",
        companyId: "company-stc",
      }),
    ).toBe(true);
    expect(can(subject, "hris.employee.read", { tenantId: "tenant-tcn" })).toBe(
      false,
    );
    expect(
      can(subject, "hris.employee.read", {
        tenantId: "tenant-stc",
        companyId: "company-tcn",
      }),
    ).toBe(false);
    expect(
      can(
        actor(["hris.employee.read"], { companyIds: [] }),
        "hris.employee.read",
        {
          companyId: "company-stc",
        },
      ),
    ).toBe(false);
    expect(
      can(
        actor(["hris.employee.read"], { tenantId: null }),
        "hris.employee.read",
        {
          tenantId: "tenant-stc",
        },
      ),
    ).toBe(false);
  });
});

describe("requirePermission", () => {
  it("returns for an allowed token", () => {
    expect(() =>
      requirePermission(
        actor(["hris.identity.role.read"]),
        "hris.identity.role.read",
      ),
    ).not.toThrow();
  });

  it("throws FORBIDDEN_SCOPE for a denied or unknown token", () => {
    expectPermissionError(
      () => requirePermission(actor([]), "hris.employee.read"),
      "FORBIDDEN_SCOPE",
    );
    expectPermissionError(
      () =>
        requirePermission(
          actor(["hris.not.a.real.token"]),
          "hris.not.a.real.token",
        ),
      "FORBIDDEN_SCOPE",
    );
  });

  it("fails closed when the actor is missing", () => {
    expectPermissionError(
      () => requirePermission(null, "hris.employee.read"),
      "FORBIDDEN_SCOPE",
    );
  });

  it("throws TENANT_SCOPE_VIOLATION for a cross-tenant resource", () => {
    const subject = actor(["hris.employee.read"]);
    expectPermissionError(
      () =>
        requirePermission(subject, "hris.employee.read", {
          tenantId: "tenant-tcn",
        }),
      "TENANT_SCOPE_VIOLATION",
    );
    expectPermissionError(
      () =>
        requirePermission(
          actor(["hris.employee.read"], { tenantId: null }),
          "hris.employee.read",
          {
            tenantId: "tenant-stc",
          },
        ),
      "TENANT_SCOPE_VIOLATION",
    );
  });

  it("prefers the tenant violation before checking the token", () => {
    expectPermissionError(
      () =>
        requirePermission(actor([]), "hris.employee.read", {
          tenantId: "tenant-tcn",
        }),
      "TENANT_SCOPE_VIOLATION",
    );
  });

  it("throws FORBIDDEN_SCOPE for a company outside actor scope", () => {
    expectPermissionError(
      () =>
        requirePermission(actor(["hris.employee.read"]), "hris.employee.read", {
          tenantId: "tenant-stc",
          companyId: "company-tcn",
        }),
      "FORBIDDEN_SCOPE",
    );
  });
});

describe("assertTenant", () => {
  it("accepts the actor tenant and rejects anything else", () => {
    const subject = actor(["hris.employee.read"]);
    expect(() => assertTenant(subject, "tenant-stc")).not.toThrow();
    expectPermissionError(
      () => assertTenant(subject, "tenant-tcn"),
      "TENANT_SCOPE_VIOLATION",
    );
    expectPermissionError(
      () => assertTenant(subject, null),
      "TENANT_SCOPE_VIOLATION",
    );
    expectPermissionError(
      () => assertTenant(actor([], { tenantId: "" }), "tenant-stc"),
      "TENANT_SCOPE_VIOLATION",
    );
    expectPermissionError(
      () => assertTenant(null, "tenant-stc"),
      "TENANT_SCOPE_VIOLATION",
    );
  });
});

describe("hasAll / hasAny", () => {
  const subject = actor([
    "hris.employee.read",
    "hris.self.read",
    "hris.identity.user.read",
  ]);

  it("checks all tokens for hasAll and any token for hasAny", () => {
    expect(hasAll(subject, ["hris.employee.read", "hris.self.read"])).toBe(
      true,
    );
    expect(hasAll(subject, ["hris.employee.read", "hris.salary.view"])).toBe(
      false,
    );
    expect(hasAny(subject, ["hris.salary.view", "hris.self.read"])).toBe(true);
    expect(hasAny(subject, ["hris.salary.view", "hris.statutory.view"])).toBe(
      false,
    );
  });

  it("fails closed for empty token lists and missing actors", () => {
    expect(hasAll(subject, [])).toBe(false);
    expect(hasAny(subject, [])).toBe(false);
    expect(hasAll(null, ["hris.employee.read"])).toBe(false);
    expect(hasAny(null, ["hris.employee.read"])).toBe(false);
  });

  it("applies the optional resource scope", () => {
    expect(
      hasAll(subject, ["hris.employee.read"], { tenantId: "tenant-stc" }),
    ).toBe(true);
    expect(
      hasAny(subject, ["hris.employee.read"], { tenantId: "tenant-tcn" }),
    ).toBe(false);
  });
});

describe("role presets", () => {
  const roleActor = (code: string) => actor(permissionKeysForRole(code));

  it("keeps every seeded role token inside the canonical registry", () => {
    expect(validateRolePresets()).toEqual([]);
  });

  it("Platform Admin holds every registry token", () => {
    const platform = roleActor("HRIS-ROLE-001");
    expect(can(platform, "hris.identity.role.manage")).toBe(true);
    expect(can(platform, "hris.employee.purge")).toBe(true);
    expect(can(platform, "hris.salary.view")).toBe(true);
    expect(can(platform, "hris.statutory.view")).toBe(true);
    expect(can(platform, "hris.performance.cycle.manage")).toBe(true);
  });

  it("Employee is self-service with own payslip read only", () => {
    const employee = roleActor("HRIS-ROLE-008");
    expect(can(employee, "hris.self.read")).toBe(true);
    expect(can(employee, "hris.self.update")).toBe(true);
    expect(can(employee, "hris.payroll.payslip.read")).toBe(true);
    expect(can(employee, "hris.employee.read")).toBe(false);
    expect(can(employee, "hris.salary.view")).toBe(false);
    expect(can(employee, "hris.statutory.view")).toBe(false);
  });

  it("Manager can read staff and approve leave but not unmask pay", () => {
    const manager = roleActor("HRIS-ROLE-007");
    expect(can(manager, "hris.employee.read")).toBe(true);
    expect(can(manager, "hris.leave.approve")).toBe(true);
    expect(can(manager, "hris.payroll.payslip.read")).toBe(true);
    expect(can(manager, "hris.salary.view")).toBe(false);
    expect(can(manager, "hris.statutory.view")).toBe(false);
    expect(can(manager, "hris.identity.user.read")).toBe(false);
  });

  it("HRD can unmask statutory and salary fields but cannot manage roles", () => {
    const hr = roleActor("HRIS-ROLE-003");
    expect(can(hr, "hris.employee.update")).toBe(true);
    expect(can(hr, "hris.statutory.view")).toBe(true);
    expect(can(hr, "hris.salary.view")).toBe(true);
    expect(can(hr, "hris.identity.role.manage")).toBe(false);
  });

  it("Payroll and Finance keep identity admin separate", () => {
    const payroll = roleActor("HRIS-ROLE-004");
    const finance = roleActor("HRIS-ROLE-009");
    expect(can(payroll, "hris.statutory.view")).toBe(true);
    expect(can(payroll, "hris.salary.view")).toBe(true);
    expect(can(payroll, "hris.identity.user.read")).toBe(false);
    expect(can(finance, "hris.payroll.finance.signoff")).toBe(true);
    expect(can(finance, "hris.identity.user.read")).toBe(true);
    expect(can(finance, "hris.identity.user.manage")).toBe(false);
  });

  it("Tenant Admin reads identity and roles without field-unmask tokens", () => {
    const tenantAdmin = roleActor("HRIS-ROLE-002");
    expect(can(tenantAdmin, "hris.identity.user.read")).toBe(true);
    expect(can(tenantAdmin, "hris.identity.role.read")).toBe(true);
    expect(can(tenantAdmin, "hris.identity.role.manage")).toBe(true);
    expect(can(tenantAdmin, "hris.salary.view")).toBe(false);
    expect(can(tenantAdmin, "hris.statutory.view")).toBe(false);
  });

  it("keeps Recruiter, Hiring Manager, Attendance Admin and Auditor scoped", () => {
    const recruiter = roleActor("HRIS-ROLE-005");
    expect(can(recruiter, "hris.hiring.offer.manage")).toBe(true);
    expect(can(recruiter, "hris.employee.read")).toBe(false);

    const hiringManager = roleActor("HRIS-ROLE-006");
    expect(can(hiringManager, "hris.hiring.vacancy.read")).toBe(true);
    expect(can(hiringManager, "hris.hiring.offer.manage")).toBe(false);

    const attendance = roleActor("HRIS-ROLE-010");
    expect(can(attendance, "hris.attendance.site.manage")).toBe(true);
    expect(can(attendance, "hris.identity.user.manage")).toBe(false);

    const auditor = roleActor("HRIS-ROLE-011");
    expect(can(auditor, "hris.audit.read")).toBe(true);
    expect(can(auditor, "hris.employee.read")).toBe(true);
    expect(can(auditor, "hris.employee.update")).toBe(false);
    expect(can(auditor, "hris.salary.view")).toBe(false);
  });
});
