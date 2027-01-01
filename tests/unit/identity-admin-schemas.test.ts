import { describe, expect, it } from "vitest";
import {
  IMPERSONATION_MODES,
  MAX_IMPERSONATION_MINUTES,
  SEPARATION_OF_DUTIES_VIOLATION,
  SELF_ESCALATION_FORBIDDEN,
  assignUserRoleSchema,
  computeImpersonationExpiry,
  createAccessScopeSchema,
  createTenantRoleSchema,
  createUserSchema,
  encodeCursorHistory,
  groupPermissionsByModule,
  isCustomRoleCode,
  isSelfRoleAssignment,
  normalizeEffectiveDates,
  normalizeUserListFilters,
  parseAuditSearchParams,
  parseCursorHistory,
  popCursorHistory,
  pushCursorHistory,
  roleCodeSchema,
  roleFormSchema,
  selfRoleEscalation,
  setUserStatusSchema,
  startImpersonationSchema,
  updateAccessScopeSchema,
  updateUserSchema,
  validateScopeTarget,
} from "@/lib/identity/schemas";

describe("identity user schemas", () => {
  it("accepts a valid provisioning payload", () => {
    const result = createUserSchema.safeParse({
      employeeId: "",
      name: "Ayu Lestari",
      email: "ayu@example.com",
      accountType: "HRD",
      companyIds: ["company-1"],
      roleIds: ["role-1"],
      initialPassword: "password123",
    });
    expect(result.success).toBe(true);
  });

  it("rejects unknown account types and weak passwords", () => {
    const badType = createUserSchema.safeParse({
      name: "Ayu Lestari",
      email: "ayu@example.com",
      accountType: "SUPERUSER",
    });
    expect(badType.success).toBe(false);
    const shortPassword = createUserSchema.safeParse({
      name: "Ayu Lestari",
      email: "ayu@example.com",
      accountType: "HRD",
      initialPassword: "short",
    });
    expect(shortPassword.success).toBe(false);
    const badEmail = createUserSchema.safeParse({
      name: "Ayu Lestari",
      email: "not-an-email",
      accountType: "HRD",
    });
    expect(badEmail.success).toBe(false);
  });

  it("only allows ACTIVE, SUSPENDED or REVOKED status actions", () => {
    expect(
      setUserStatusSchema.safeParse({ userId: "u1", status: "ACTIVE" }).success,
    ).toBe(true);
    expect(
      setUserStatusSchema.safeParse({ userId: "u1", status: "SUSPENDED" })
        .success,
    ).toBe(true);
    expect(
      setUserStatusSchema.safeParse({ userId: "u1", status: "REVOKED" })
        .success,
    ).toBe(true);
    expect(
      setUserStatusSchema.safeParse({
        userId: "u1",
        status: "PENDING_ACTIVATION",
      }).success,
    ).toBe(false);
  });

  it("validates user edit input", () => {
    expect(
      updateUserSchema.safeParse({
        userId: "u1",
        name: "Ayu Lestari",
        email: "ayu@example.com",
        accountType: "MANAGER",
        jobTitle: "Engineering Manager",
      }).success,
    ).toBe(true);
    expect(
      assignUserRoleSchema.safeParse({
        userId: "u1",
        roleId: "r1",
        companyId: "",
        effectiveFrom: "2026-01-01",
        effectiveTo: "",
      }).success,
    ).toBe(true);
  });

  it("normalises list filters and drops unknown values", () => {
    expect(
      normalizeUserListFilters({
        search: "  ayu  ",
        status: "ACTIVE",
        accountType: "HRD",
      }),
    ).toEqual({ search: "ayu", status: "ACTIVE", accountType: "HRD" });
    expect(
      normalizeUserListFilters({
        search: "  ",
        status: "BOGUS",
        accountType: "ALSO_BOGUS",
      }),
    ).toEqual({ search: "" });
  });

  it("normalises typed user column filters and the sort allowlist", () => {
    expect(
      normalizeUserListFilters({
        search: " ayu ",
        email: " a@example.com ",
        name: " Ayu ",
        statuses: ["ACTIVE", "BOGUS", "ACTIVE"],
        accountTypes: ["HRD", "NOPE"],
        roleIds: ["role-1", "bad id", "role-1"],
        sort: "name:desc",
      }),
    ).toEqual({
      search: "ayu",
      email: "a@example.com",
      name: "Ayu",
      statuses: ["ACTIVE"],
      accountTypes: ["HRD"],
      roleIds: ["role-1"],
      sort: { field: "name", direction: "desc" },
    });
    expect(normalizeUserListFilters({ sort: "password:asc" })).toEqual({
      search: "",
    });
    expect(normalizeUserListFilters({ sort: "email:sideways" })).toEqual({
      search: "",
    });
    expect(normalizeUserListFilters({ cursor: " abc ", limit: "20" })).toEqual({
      search: "",
      cursor: "abc",
      limit: 20,
    });
    expect(normalizeUserListFilters({ limit: "500" })).toEqual({
      search: "",
      limit: 100,
    });
    expect(normalizeUserListFilters({ cursor: "", limit: "bad" })).toEqual({
      search: "",
    });
  });
});

describe("custom role schemas", () => {
  it("requires the CUSTOM_ prefix and uppercase code", () => {
    expect(isCustomRoleCode("CUSTOM_AUDITOR")).toBe(true);
    expect(isCustomRoleCode("CUSTOM_HR_HEAD_2")).toBe(true);
    expect(isCustomRoleCode("AUDITOR")).toBe(false);
    expect(isCustomRoleCode("CUSTOM_lower")).toBe(false);
    expect(isCustomRoleCode("CUSTOM_a")).toBe(false);
    expect(roleCodeSchema.safeParse("CUSTOM_OPS").success).toBe(true);
    expect(roleCodeSchema.safeParse("LEAVE_HR_HEAD").success).toBe(false);
  });

  it("requires at least one permission on create and form payloads", () => {
    const base = {
      code: "CUSTOM_OPS",
      name: "Custom Ops",
      description: "",
    };
    expect(
      createTenantRoleSchema.safeParse({
        ...base,
        permissionKeys: ["hris.audit.read"],
      }).success,
    ).toBe(true);
    expect(
      createTenantRoleSchema.safeParse({ ...base, permissionKeys: [] }).success,
    ).toBe(false);
    expect(
      roleFormSchema.safeParse({
        code: "CUSTOM_OPS",
        name: "Custom Ops",
        description: "",
        permissionKeys: [],
      }).success,
    ).toBe(false);
  });
});

describe("effective-dated helpers", () => {
  const now = new Date("2026-06-01T12:00:00.000Z");

  it("defaults effectiveFrom to now and keeps open-ended effectiveTo", () => {
    const window = normalizeEffectiveDates({}, now);
    expect(window).toEqual({
      ok: true,
      effectiveFrom: now,
      effectiveTo: null,
    });
  });

  it("parses date-only input as UTC midnight", () => {
    const window = normalizeEffectiveDates(
      { effectiveFrom: "2026-06-02", effectiveTo: "2026-07-01" },
      now,
    );
    expect(window.ok).toBe(true);
    if (window.ok) {
      expect(window.effectiveFrom.toISOString()).toBe(
        "2026-06-02T00:00:00.000Z",
      );
      expect(window.effectiveTo?.toISOString()).toBe(
        "2026-07-01T00:00:00.000Z",
      );
    }
  });

  it("rejects invalid dates and end dates not after the start", () => {
    expect(
      normalizeEffectiveDates({ effectiveFrom: "not-a-date" }, now),
    ).toEqual({ ok: false, error: "validation.effectiveWindow" });
    expect(
      normalizeEffectiveDates(
        { effectiveFrom: "2026-06-01", effectiveTo: "2026-06-01" },
        now,
      ),
    ).toEqual({ ok: false, error: "validation.effectiveWindow" });
    expect(
      normalizeEffectiveDates(
        { effectiveFrom: "2026-06-02", effectiveTo: "2026-06-01" },
        now,
      ),
    ).toEqual({ ok: false, error: "validation.effectiveWindow" });
  });
});

describe("access scope schemas and target validation", () => {
  it("enforces which targets each scope type accepts", () => {
    expect(validateScopeTarget({ scopeType: "TENANT", companyId: "c1" })).toBe(
      "validation.scopeTarget",
    );
    expect(validateScopeTarget({ scopeType: "GROUP", orgUnitId: "o1" })).toBe(
      "validation.scopeTarget",
    );
    expect(
      validateScopeTarget({
        scopeType: "TENANT",
        companyId: "",
        orgUnitId: "",
      }),
    ).toBeNull();
    expect(validateScopeTarget({ scopeType: "DEPARTMENT" })).toBe(
      "validation.scopeTarget",
    );
    expect(
      validateScopeTarget({ scopeType: "DEPARTMENT", orgUnitId: "o1" }),
    ).toBeNull();
    expect(validateScopeTarget({ scopeType: "COMPANY", orgUnitId: "o1" })).toBe(
      "validation.scopeTarget",
    );
    expect(
      validateScopeTarget({ scopeType: "COMPANY", companyId: "c1" }),
    ).toBeNull();
    expect(
      validateScopeTarget({ scopeType: "OWN", companyId: "c1" }),
    ).toBeNull();
    expect(
      validateScopeTarget({ scopeType: "DIRECT_REPORTS", companyId: "c1" }),
    ).toBeNull();
  });

  it("requires user/scope ids on the action schemas", () => {
    expect(
      createAccessScopeSchema.safeParse({
        userId: "u1",
        scopeType: "COMPANY",
        companyId: "c1",
        orgUnitId: "",
        effectiveFrom: "2026-06-01",
        effectiveTo: "",
      }).success,
    ).toBe(true);
    expect(
      createAccessScopeSchema.safeParse({
        scopeType: "COMPANY",
      }).success,
    ).toBe(false);
    expect(
      updateAccessScopeSchema.safeParse({
        scopeId: "s1",
        scopeType: "TENANT",
      }).success,
    ).toBe(true);
  });
});

describe("impersonation helpers and schema", () => {
  it("defaults mode to READ_ONLY and caps duration at 60 minutes", () => {
    const parsed = startImpersonationSchema.safeParse({
      targetUserId: "u2",
      reason: "Investigating a support ticket",
      durationMinutes: 30,
    });
    expect(parsed.success).toBe(true);
    if (parsed.success) {
      expect(parsed.data.mode).toBeUndefined();
    }
    expect(
      startImpersonationSchema.safeParse({
        targetUserId: "u2",
        reason: "Investigating a support ticket",
        mode: IMPERSONATION_MODES[0],
        durationMinutes: MAX_IMPERSONATION_MINUTES,
      }).success,
    ).toBe(true);
    expect(
      startImpersonationSchema.safeParse({
        targetUserId: "u2",
        reason: "Investigating a support ticket",
        durationMinutes: 61,
      }).success,
    ).toBe(false);
    expect(
      startImpersonationSchema.safeParse({
        targetUserId: "u2",
        reason: "Investigating a support ticket",
        durationMinutes: 0,
      }).success,
    ).toBe(false);
    expect(
      startImpersonationSchema.safeParse({
        targetUserId: "u2",
        reason: "no",
        durationMinutes: 15,
      }).success,
    ).toBe(false);
    expect(
      startImpersonationSchema.safeParse({
        targetUserId: "u2",
        reason: "Investigating a support ticket",
        mode: "ADMIN",
        durationMinutes: 15,
      }).success,
    ).toBe(false);
  });

  it("computes expiry from the start time", () => {
    const start = new Date("2026-06-01T12:00:00.000Z");
    expect(computeImpersonationExpiry(start, 60).toISOString()).toBe(
      "2026-06-01T13:00:00.000Z",
    );
  });

  it("forbids self role assignment and names the SoD code", () => {
    expect(isSelfRoleAssignment("u1", "u1")).toBe(true);
    expect(isSelfRoleAssignment("u1", "u2")).toBe(false);
    expect(SELF_ESCALATION_FORBIDDEN).toBe("SELF_ESCALATION_FORBIDDEN");
    expect(SEPARATION_OF_DUTIES_VIOLATION).toBe(
      "SEPARATION_OF_DUTIES_VIOLATION",
    );
  });
});

describe("audit cursor and filter helpers", () => {
  it("parses search params with array values, dates and history", () => {
    const query = parseAuditSearchParams({
      actorUserId: [" user-1 ", "user-2"],
      action: " IDENTITY_USER_CREATED ",
      entityType: "User",
      entityId: "u1",
      from: "2026-06-01",
      to: "not-a-date",
      cursor: "evt-9",
      history: "evt-1,,evt-2",
    });
    expect(query.actorUserId).toBe("user-1");
    expect(query.action).toBe("IDENTITY_USER_CREATED");
    expect(query.entityType).toBe("User");
    expect(query.entityId).toBe("u1");
    expect(query.from?.toISOString()).toBe("2026-06-01T00:00:00.000Z");
    expect(query.to).toBeNull();
    expect(query.cursor).toBe("evt-9");
    expect(query.history).toEqual(["evt-1", "evt-2"]);
  });

  it("pushes and pops a cursor stack with a non-empty root sentinel", () => {
    let history: string[] = [];
    expect(pushCursorHistory(history, null)).toEqual([""]);
    expect(encodeCursorHistory([""])).toBe("_");
    expect(parseCursorHistory("_")).toEqual([""]);
    history = pushCursorHistory([""], "evt-2");
    expect(history).toEqual(["", "evt-2"]);
    expect(encodeCursorHistory(history)).toBe("_,evt-2");
    expect(parseCursorHistory("_,evt-2")).toEqual(["", "evt-2"]);
    expect(parseCursorHistory(",evt-2")).toEqual(["evt-2"]);
    const popped = popCursorHistory(history);
    expect(popped).toEqual({ history: [""], cursor: "evt-2" });
    const backToStart = popCursorHistory(popped.history);
    expect(backToStart).toEqual({ history: [], cursor: null });
    expect(popCursorHistory([])).toEqual({ history: [], cursor: null });
  });
});

describe("selfRoleEscalation", () => {
  it("returns nothing when the actor does not hold the edited role", () => {
    expect(
      selfRoleEscalation({
        actorHoldsRole: false,
        actorPermissions: ["hris.identity.role.manage"],
        currentPermissionKeys: ["hris.leave.approve"],
        requestedPermissionKeys: ["hris.identity.impersonate"],
      }),
    ).toEqual([]);
  });

  it("returns newly added permissions the actor does not hold", () => {
    expect(
      selfRoleEscalation({
        actorHoldsRole: true,
        actorPermissions: ["hris.identity.role.manage", "hris.leave.approve"],
        currentPermissionKeys: ["hris.leave.approve"],
        requestedPermissionKeys: [
          "hris.leave.approve",
          "hris.identity.impersonate",
          "hris.export",
        ],
      }),
    ).toEqual(["hris.identity.impersonate", "hris.export"]);
  });

  it("allows adding permissions the actor already holds or keeping existing", () => {
    expect(
      selfRoleEscalation({
        actorHoldsRole: true,
        actorPermissions: [
          "hris.identity.role.manage",
          "hris.leave.approve",
          "hris.identity.user.read",
        ],
        currentPermissionKeys: ["hris.leave.approve"],
        requestedPermissionKeys: [
          "hris.leave.approve",
          "hris.identity.user.read",
        ],
      }),
    ).toEqual([]);
  });
});

describe("groupPermissionsByModule", () => {
  it("groups by module and sorts modules and keys", () => {
    const grouped = groupPermissionsByModule([
      { key: "hris.identity.user.read", module: "identity", label: "read" },
      { key: "hris.audit.read", module: "audit", label: "audit" },
      { key: "hris.identity.role.read", module: "identity", label: "roles" },
    ]);
    expect(grouped.map((group) => group.module)).toEqual(["audit", "identity"]);
    expect(grouped[1].permissions.map((permission) => permission.key)).toEqual([
      "hris.identity.role.read",
      "hris.identity.user.read",
    ]);
  });
});
