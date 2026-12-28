import { z } from "zod";

export const ACCOUNT_TYPES = [
  "PLATFORM_ADMIN",
  "TENANT_ADMIN",
  "HRD",
  "PAYROLL",
  "RECRUITER",
  "HIRING_MANAGER",
  "MANAGER",
  "EMPLOYEE",
  "FINANCE",
  "ATTENDANCE_ADMIN",
  "AUDITOR",
  "CANDIDATE",
] as const;

export const USER_STATUSES = [
  "PENDING_ACTIVATION",
  "ACTIVE",
  "SUSPENDED",
  "REVOKED",
] as const;

export const USER_ACTION_STATUSES = ["ACTIVE", "SUSPENDED", "REVOKED"] as const;

export const SCOPE_TYPES = [
  "OWN",
  "DIRECT_REPORTS",
  "DEPARTMENT",
  "COMPANY",
  "TENANT",
  "GROUP",
] as const;

export const IMPERSONATION_MODES = ["READ_ONLY", "READ_WRITE"] as const;

export type AccountTypeValue = (typeof ACCOUNT_TYPES)[number];
export type UserStatusValue = (typeof USER_STATUSES)[number];
export type ScopeTypeValue = (typeof SCOPE_TYPES)[number];
export type ImpersonationModeValue = (typeof IMPERSONATION_MODES)[number];

export const SELF_ESCALATION_FORBIDDEN = "SELF_ESCALATION_FORBIDDEN";
export const SEPARATION_OF_DUTIES_VIOLATION = "SEPARATION_OF_DUTIES_VIOLATION";

export const MAX_IMPERSONATION_MINUTES = 60;
export const MIN_IMPERSONATION_MINUTES = 1;
export const CUSTOM_ROLE_CODE_PATTERN = /^CUSTOM_[A-Z0-9_]{2,48}$/;

export function isCustomRoleCode(code: string): boolean {
  return CUSTOM_ROLE_CODE_PATTERN.test(code.trim());
}

/**
 * Self role assignment is an escalation path: nobody may grant themselves a
 * role, regardless of how many permissions they already hold.
 */
export function isSelfRoleAssignment(
  actorUserId: string,
  targetUserId: string,
): boolean {
  return actorUserId === targetUserId;
}

/**
 * Returns the permissions a role edit would add that the actor does not
 * already hold, when the actor holds the role being edited. An empty list
 * means the edit does not escalate the actor's own effective permissions.
 */
export function selfRoleEscalation(input: {
  actorHoldsRole: boolean;
  actorPermissions: readonly string[];
  currentPermissionKeys: readonly string[];
  requestedPermissionKeys: readonly string[];
}): string[] {
  if (!input.actorHoldsRole) return [];
  const actorPermissions = new Set(input.actorPermissions);
  const current = new Set(input.currentPermissionKeys);
  return [
    ...new Set(
      input.requestedPermissionKeys.filter(
        (key) => !current.has(key) && !actorPermissions.has(key),
      ),
    ),
  ];
}

const requiredId = z.string().trim().min(1, "validation.required");
const optionalText = (max: number) =>
  z
    .string()
    .trim()
    .max(max, "validation.maxLength")
    .optional()
    .or(z.literal(""));
const optionalDate = z
  .string()
  .trim()
  .max(40, "validation.maxLength")
  .optional()
  .or(z.literal(""));

const nameField = z
  .string()
  .trim()
  .min(2, "validation.nameLength")
  .max(120, "validation.nameLength");

export const createUserSchema = z.object({
  employeeId: optionalText(64),
  name: nameField,
  email: z.email("validation.email"),
  accountType: z.enum(ACCOUNT_TYPES, {
    error: "validation.invalidAccountType",
  }),
  companyIds: z.array(requiredId).max(50).optional(),
  roleIds: z.array(requiredId).max(50).optional(),
  initialPassword: z
    .union([
      z.literal(""),
      z
        .string()
        .min(8, "validation.passwordLength")
        .max(128, "validation.passwordLength"),
    ])
    .optional(),
});
export type CreateUserInput = z.infer<typeof createUserSchema>;

export const createInvitationSchema = z.object({
  userId: requiredId,
});
export type CreateInvitationInput = z.infer<typeof createInvitationSchema>;

export const acceptInvitationSchema = z.object({
  token: z
    .string()
    .trim()
    .min(1, "validation.required")
    .max(256, "validation.maxLength"),
  password: z
    .string()
    .min(8, "validation.passwordLength")
    .max(128, "validation.passwordLength"),
});
export type AcceptInvitationInput = z.infer<typeof acceptInvitationSchema>;

export const updateUserSchema = z.object({
  userId: requiredId,
  name: nameField,
  email: z.email("validation.email"),
  accountType: z.enum(ACCOUNT_TYPES, {
    error: "validation.invalidAccountType",
  }),
  jobTitle: optionalText(120),
});
export type UpdateUserInput = z.infer<typeof updateUserSchema>;

export const setUserStatusSchema = z.object({
  userId: requiredId,
  status: z.enum(USER_ACTION_STATUSES, { error: "validation.invalidStatus" }),
});
export type SetUserStatusInput = z.infer<typeof setUserStatusSchema>;

export const assignUserRoleSchema = z.object({
  userId: requiredId,
  roleId: requiredId,
  companyId: optionalText(64),
  effectiveFrom: optionalDate,
  effectiveTo: optionalDate,
});
export type AssignUserRoleInput = z.infer<typeof assignUserRoleSchema>;

export const revokeUserRoleSchema = z.object({
  userRoleId: requiredId,
  effectiveTo: optionalDate,
});
export type RevokeUserRoleInput = z.infer<typeof revokeUserRoleSchema>;

export const roleCodeSchema = z
  .string()
  .trim()
  .min(4, "validation.roleCode")
  .max(55, "validation.roleCode")
  .refine(isCustomRoleCode, "validation.roleCode");

export const createTenantRoleSchema = z.object({
  code: roleCodeSchema,
  name: nameField,
  description: optionalText(500),
  permissionKeys: z
    .array(requiredId)
    .min(1, "validation.permissionsRequired")
    .max(200),
});
export type CreateTenantRoleInput = z.infer<typeof createTenantRoleSchema>;

export const updateTenantRoleSchema = z.object({
  roleId: requiredId,
  name: nameField,
  description: optionalText(500),
  permissionKeys: z
    .array(requiredId)
    .min(1, "validation.permissionsRequired")
    .max(200),
});
export type UpdateTenantRoleInput = z.infer<typeof updateTenantRoleSchema>;

export const deleteTenantRoleSchema = z.object({
  roleId: requiredId,
});

/** Client-side shape for the shared create/edit role form. */
export const roleFormSchema = z.object({
  code: z.string().trim().max(55, "validation.roleCode").optional(),
  name: nameField,
  description: optionalText(500),
  permissionKeys: z
    .array(requiredId)
    .min(1, "validation.permissionsRequired")
    .max(200),
});
export type RoleFormInput = z.infer<typeof roleFormSchema>;

export const accessScopeFieldsSchema = z.object({
  scopeType: z.enum(SCOPE_TYPES, { error: "validation.invalidScopeType" }),
  companyId: optionalText(64),
  orgUnitId: optionalText(64),
  effectiveFrom: optionalDate,
  effectiveTo: optionalDate,
});
export type AccessScopeFieldsInput = z.infer<typeof accessScopeFieldsSchema>;

export const createAccessScopeSchema = accessScopeFieldsSchema.extend({
  userId: requiredId,
});
export type CreateAccessScopeInput = z.infer<typeof createAccessScopeSchema>;

export const updateAccessScopeSchema = accessScopeFieldsSchema.extend({
  scopeId: requiredId,
});
export type UpdateAccessScopeInput = z.infer<typeof updateAccessScopeSchema>;

export const startImpersonationSchema = z.object({
  targetUserId: requiredId,
  reason: z
    .string()
    .trim()
    .min(5, "validation.reasonLength")
    .max(500, "validation.reasonLength"),
  mode: z
    .enum(IMPERSONATION_MODES, { error: "validation.invalidImpersonationMode" })
    .optional(),
  durationMinutes: z
    .number("validation.durationRange")
    .int("validation.durationRange")
    .min(MIN_IMPERSONATION_MINUTES, "validation.durationRange")
    .max(MAX_IMPERSONATION_MINUTES, "validation.durationRange"),
});
export type StartImpersonationInput = z.infer<typeof startImpersonationSchema>;

export const stopImpersonationSchema = z.object({
  sessionId: requiredId,
});

export const endMyImpersonationSchema = z.object({
  sessionId: requiredId,
});

export const purgeEmployeeSchema = z.object({
  confirm: z.literal(true, { error: "validation.confirmRequired" }),
  reason: optionalText(500),
});
export type PurgeEmployeeInput = z.infer<typeof purgeEmployeeSchema>;

export const purgeEmployeeActionSchema = purgeEmployeeSchema.extend({
  employeeId: requiredId,
});
export type PurgeEmployeeActionInput = z.infer<
  typeof purgeEmployeeActionSchema
>;

export const resetUserMfaSchema = z.object({
  userId: requiredId,
  reason: optionalText(500),
});
export type ResetUserMfaInput = z.infer<typeof resetUserMfaSchema>;

export const IDENTITY_PROVIDERS = ["PASSWORD", "GOOGLE", "SAML"] as const;
export type IdentityProviderValue = (typeof IDENTITY_PROVIDERS)[number];

export const relinkIdentityLinkSchema = z.object({
  userId: requiredId,
  employeeId: requiredId,
  reason: z
    .string()
    .trim()
    .min(1, "validation.required")
    .max(500, "validation.maxLength"),
  provider: z
    .enum(IDENTITY_PROVIDERS, { error: "validation.invalid" })
    .optional(),
});
export type RelinkIdentityLinkInput = z.infer<typeof relinkIdentityLinkSchema>;

export type NormalizedWindow =
  | { ok: true; effectiveFrom: Date; effectiveTo: Date | null }
  | { ok: false; error: "validation.effectiveWindow" };

export function parseDateValue(value: string | null | undefined): Date | null {
  const trimmed = value?.trim();
  if (!trimmed) return null;
  const normalized = /^\d{4}-\d{2}-\d{2}$/.test(trimmed)
    ? `${trimmed}T00:00:00.000Z`
    : trimmed;
  const date = new Date(normalized);
  if (Number.isNaN(date.getTime())) return null;
  return date;
}

/**
 * Resolves an effective-dated window. Missing effectiveFrom defaults to now;
 * effectiveTo is exclusive and must be strictly later than effectiveFrom.
 */
export function normalizeEffectiveDates(
  input: { effectiveFrom?: string | null; effectiveTo?: string | null },
  now: Date = new Date(),
): NormalizedWindow {
  const fromRaw = input.effectiveFrom?.trim();
  const effectiveFrom = fromRaw ? parseDateValue(fromRaw) : now;
  if (!effectiveFrom) return { ok: false, error: "validation.effectiveWindow" };
  const toRaw = input.effectiveTo?.trim();
  const effectiveTo = toRaw ? parseDateValue(toRaw) : null;
  if (toRaw && !effectiveTo) {
    return { ok: false, error: "validation.effectiveWindow" };
  }
  if (effectiveTo && effectiveTo.getTime() <= effectiveFrom.getTime()) {
    return { ok: false, error: "validation.effectiveWindow" };
  }
  return { ok: true, effectiveFrom, effectiveTo };
}

/**
 * Enforces which optional target columns each scope type accepts.
 * - TENANT/GROUP cover a whole boundary and take no company/org unit.
 * - DEPARTMENT requires an org unit subtree.
 * - COMPANY/OWN/DIRECT_REPORTS may narrow to a company but take no org unit.
 */
export function validateScopeTarget(input: {
  scopeType: ScopeTypeValue;
  companyId?: string | null;
  orgUnitId?: string | null;
}): string | null {
  const companyId = input.companyId?.trim() || null;
  const orgUnitId = input.orgUnitId?.trim() || null;
  switch (input.scopeType) {
    case "TENANT":
    case "GROUP":
      if (companyId || orgUnitId) return "validation.scopeTarget";
      return null;
    case "DEPARTMENT":
      if (!orgUnitId) return "validation.scopeTarget";
      return null;
    case "COMPANY":
    case "OWN":
    case "DIRECT_REPORTS":
      if (orgUnitId) return "validation.scopeTarget";
      return null;
  }
}

export function computeImpersonationExpiry(
  startedAt: Date,
  durationMinutes: number,
): Date {
  return new Date(startedAt.getTime() + durationMinutes * 60_000);
}

export type UserListFilters = {
  search: string;
  status?: UserStatusValue;
  accountType?: AccountTypeValue;
};

const USER_STATUS_SET = new Set<string>(USER_STATUSES);
const ACCOUNT_TYPE_SET = new Set<string>(ACCOUNT_TYPES);

/** Normalises list filters, dropping unknown enum values instead of failing. */
export function normalizeUserListFilters(input: {
  search?: string | null;
  status?: string | null;
  accountType?: string | null;
}): UserListFilters {
  const search = (input.search ?? "").trim().slice(0, 120);
  const status = input.status?.trim() ?? "";
  const accountType = input.accountType?.trim() ?? "";
  return {
    search,
    ...(USER_STATUS_SET.has(status)
      ? { status: status as UserStatusValue }
      : {}),
    ...(ACCOUNT_TYPE_SET.has(accountType)
      ? { accountType: accountType as AccountTypeValue }
      : {}),
  };
}

export type AuditQuery = {
  actorUserId: string;
  action: string;
  entityType: string;
  entityId: string;
  from: Date | null;
  to: Date | null;
  cursor: string | null;
  history: string[];
};

function firstParam(value: string | string[] | undefined): string {
  if (Array.isArray(value)) return (value[0] ?? "").trim();
  return (value ?? "").trim();
}

export function parseAuditSearchParams(
  input: Record<string, string | string[] | undefined>,
): AuditQuery {
  const fromRaw = firstParam(input.from);
  const toRaw = firstParam(input.to);
  const from = fromRaw ? parseDateValue(fromRaw) : null;
  const to = toRaw ? parseDateValue(toRaw) : null;
  return {
    actorUserId: firstParam(input.actorUserId).slice(0, 64),
    action: firstParam(input.action).slice(0, 120),
    entityType: firstParam(input.entityType).slice(0, 120),
    entityId: firstParam(input.entityId).slice(0, 120),
    from,
    to,
    cursor: firstParam(input.cursor).slice(0, 64) || null,
    history: parseCursorHistory(firstParam(input.history)),
  };
}

export const CURSOR_HISTORY_ROOT = "_";

/** Cursor stack encoding; an empty string marks the first page (no cursor). */
export function parseCursorHistory(value?: string | null): string[] {
  if (!value) return [];
  return value
    .split(",")
    .map((entry) => entry.trim())
    .filter((entry) => entry.length > 0)
    .map((entry) => (entry === CURSOR_HISTORY_ROOT ? "" : entry))
    .slice(-50);
}

export function encodeCursorHistory(history: readonly string[]): string {
  return history
    .map((entry) => (entry === "" ? CURSOR_HISTORY_ROOT : entry))
    .join(",");
}

export function pushCursorHistory(
  history: readonly string[],
  currentCursor: string | null,
): string[] {
  return [...history, currentCursor ?? ""];
}

export function popCursorHistory(history: readonly string[]): {
  history: string[];
  cursor: string | null;
} {
  if (history.length === 0) return { history: [], cursor: null };
  const last = history[history.length - 1];
  return {
    history: history.slice(0, -1),
    cursor: last === "" ? null : last,
  };
}

export type PermissionLike = {
  key: string;
  module: string;
  label: string;
};

export function groupPermissionsByModule<T extends PermissionLike>(
  permissions: readonly T[],
): { module: string; permissions: T[] }[] {
  const byModule = new Map<string, T[]>();
  for (const permission of permissions) {
    const list = byModule.get(permission.module);
    if (list) list.push(permission);
    else byModule.set(permission.module, [permission]);
  }
  return [...byModule.entries()]
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([module, list]) => ({
      module,
      permissions: [...list].sort((a, b) => a.key.localeCompare(b.key)),
    }));
}
