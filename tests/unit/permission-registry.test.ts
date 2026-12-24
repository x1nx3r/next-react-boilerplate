import { describe, expect, it } from "vitest";
import {
  ALL_PERMISSION_KEYS,
  LEAVE_HR_HEAD_ROLE,
  PERMISSION_REGISTRY,
  SYSTEM_ROLE_SEEDS,
  permissionKeysForRole,
  validateRolePresets,
} from "@/lib/identity/permission-registry";

describe("permission token registry", () => {
  it("has unique canonical tokens with module, action and label", () => {
    expect(new Set(ALL_PERMISSION_KEYS).size).toBe(ALL_PERMISSION_KEYS.length);
    expect(ALL_PERMISSION_KEYS.length).toBeGreaterThan(0);
    for (const permission of PERMISSION_REGISTRY) {
      expect(permission.key.startsWith("hris.")).toBe(true);
      expect(permission.module.length).toBeGreaterThan(0);
      expect(permission.action.length).toBeGreaterThan(0);
      expect(permission.label.length).toBeGreaterThan(0);
    }
  });

  it("seeds the 11 canonical HRIS roles", () => {
    expect(SYSTEM_ROLE_SEEDS.map((role) => role.code)).toEqual([
      "HRIS-ROLE-001",
      "HRIS-ROLE-002",
      "HRIS-ROLE-003",
      "HRIS-ROLE-004",
      "HRIS-ROLE-005",
      "HRIS-ROLE-006",
      "HRIS-ROLE-007",
      "HRIS-ROLE-008",
      "HRIS-ROLE-009",
      "HRIS-ROLE-010",
      "HRIS-ROLE-011",
    ]);
    for (const role of SYSTEM_ROLE_SEEDS) {
      expect(role.permissions.length).toBeGreaterThan(0);
      expect(role.name.length).toBeGreaterThan(0);
    }
  });

  it("only grants tokens that exist in the registry", () => {
    expect(validateRolePresets()).toEqual([]);
  });

  it("grants every token to Platform Admin", () => {
    expect(permissionKeysForRole("HRIS-ROLE-001").sort()).toEqual(
      [...ALL_PERMISSION_KEYS].sort(),
    );
  });

  it("gives Employee self-service tokens and Payroll its Owner tier", () => {
    expect(permissionKeysForRole("HRIS-ROLE-008")).toContain("hris.self.read");
    expect(permissionKeysForRole("HRIS-ROLE-008")).not.toContain(
      "hris.employee.update",
    );
    const payroll = permissionKeysForRole("HRIS-ROLE-004");
    for (const token of [
      "hris.payroll.run.execute",
      "hris.payroll.run.verify",
      "hris.payroll.run.approve",
      "hris.payroll.finalize",
      "hris.payroll.paid",
      "hris.payroll.adjust",
    ]) {
      expect(payroll).toContain(token);
    }
  });

  it("gives HRD the performance configuration and approval tokens", () => {
    const hrd = permissionKeysForRole("HRIS-ROLE-003");
    for (const token of [
      "hris.performance.cycle.read",
      "hris.performance.cycle.manage",
      "hris.competency.framework.manage",
      "hris.competency.mapping.manage",
      "hris.competency.gap.read",
      "hris.developmentplan.manage",
      "hris.developmentplan.approve",
      "hris.careerpath.manage",
      "hris.talent.review",
    ]) {
      expect(hrd).toContain(token);
    }
  });
  it("defines the LEAVE_HR_HEAD tenant role with leave approve", () => {
    expect(LEAVE_HR_HEAD_ROLE.code).toBe("LEAVE_HR_HEAD");
    expect(LEAVE_HR_HEAD_ROLE.permissions).toEqual(["hris.leave.approve"]);
    expect(ALL_PERMISSION_KEYS).toContain("hris.leave.approve");
  });
});
