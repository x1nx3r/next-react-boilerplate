import { describe, expect, it } from "vitest";
import {
  canEditSystemRolePermissions,
  isProtectedSystemRole,
} from "@/lib/identity/system-roles";

const systemRole = {
  code: "HRIS-ROLE-003",
  kind: "SYSTEM",
  isSystem: true,
  tenantId: null,
};

describe("system role edit policy", () => {
  it("protects the Platform Admin role from edits", () => {
    expect(isProtectedSystemRole({ code: "HRIS-ROLE-001" })).toBe(true);
    expect(isProtectedSystemRole({ code: "HRIS-ROLE-003" })).toBe(false);
    expect(
      canEditSystemRolePermissions(
        { ...systemRole, code: "HRIS-ROLE-001" },
        "PLATFORM_ADMIN",
      ),
    ).toBe(false);
  });

  it("allows only platform admins to edit seeded system roles", () => {
    expect(canEditSystemRolePermissions(systemRole, "PLATFORM_ADMIN")).toBe(
      true,
    );
    expect(canEditSystemRolePermissions(systemRole, "TENANT_ADMIN")).toBe(
      false,
    );
    expect(canEditSystemRolePermissions(systemRole, "HRD")).toBe(false);
    expect(
      canEditSystemRolePermissions(
        { ...systemRole, kind: "TENANT", tenantId: "tenant-1" },
        "PLATFORM_ADMIN",
      ),
    ).toBe(false);
  });
});
